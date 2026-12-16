"""
Claims intake triage agent (demo, fake data).

Pipeline for every incoming document:
  1. INTAKE AGENT (Claude)   classify the document and pull out claim fields, each with a verbatim quote
  2. GROUNDING CHECK (code)  every quote must be found in the document, or the field is marked unverified
  3. RULES ENGINE (code)     missing info, duplicates, red-flag score, route, and how much autonomy the agent gets
  4. HAND-OFF AGENT (Claude) adjuster summary, next actions, and an outreach draft when the route needs one
  5. WRITE-BACK (mock)       build the claim-system payload; auto-write only when the route is low risk,
                             otherwise queue it for a human to approve
Then a shadow test compares every route to an answer key written before the run.

Why the split: the model reads, code decides. Routing rules are plain code a claims lead can read and change,
and every decision has a reason and an audit trail.

Usage:
  python triage.py                       # uses Claude Code headless (`claude -p`), no API key needed
  python triage.py --backend api         # uses the Anthropic API (needs ANTHROPIC_API_KEY)
Only the Python standard library is used.
"""
import argparse, concurrent.futures as cf, datetime as dt, json, os, re, shutil, subprocess, sys, tempfile, time, urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REQUIRED_FROI = ["employee_name", "employer_name", "policy_number", "date_of_injury", "body_part", "description"]
LABEL = {
    "employee_name": "employee name", "employer_name": "employer name", "policy_number": "policy number",
    "date_of_injury": "date of injury", "body_part": "body part injured", "description": "how the injury happened",
}
SIU_THRESHOLD = 4
LATE_REPORT_DAYS = 30
DEMO_TTD_RATE = 2 / 3  # placeholder benefit rate; a real build plugs in the state's rate table and max/min caps

# Each route: who owns it and how much the agent may do on its own.
#   AUTO      agent completes the step and logs it; humans spot-check
#   RECOMMEND agent prepares a recommendation; a human approves before anything is written
#   HUMAN     agent only assembles the file; a human decides everything
ROUTES = {
    "FAST_TRACK_MED_ONLY": ("Medical-only fast track", "AUTO"),
    "ATTACH_TO_CLAIM":     ("Index to existing claim", "AUTO"),
    "DUPLICATE":           ("Merge as duplicate notice", "AUTO"),
    "HOLD_MISSING_INFO":   ("Hold, request missing info", "AUTO"),
    "LOST_TIME_ADJUSTER":  ("Lost-time adjuster", "RECOMMEND"),
    "SIU_REVIEW":          ("Special investigations (SIU) review", "RECOMMEND"),
    "LITIGATION":          ("Litigation unit", "HUMAN"),
    "LARGE_LOSS":          ("Large-loss supervisor, alert now", "HUMAN"),
    "MANUAL_REVIEW":       ("Manual review queue", "HUMAN"),
}


# ---------------------------------------------------------------- model calls
def call_claude(prompt, backend, model):
    t0 = time.time()
    if backend == "api":
        body = json.dumps({"model": model, "max_tokens": 2000, "messages": [{"role": "user", "content": prompt}]}).encode()
        req = urllib.request.Request("https://api.anthropic.com/v1/messages", data=body, headers={
            "x-api-key": os.environ["ANTHROPIC_API_KEY"], "anthropic-version": "2023-06-01", "content-type": "application/json"})
        with urllib.request.urlopen(req, timeout=180) as r:
            out = json.load(r)
        text = "".join(b.get("text", "") for b in out["content"])
    else:
        exe = shutil.which("claude") or shutil.which("claude.cmd") or "claude"
        with tempfile.TemporaryDirectory() as tmp:  # empty folder: no project files or settings leak into the run
            p = subprocess.run([exe, "-p", "--output-format", "json", "--model", model, "--max-turns", "1"],
                               input=prompt, capture_output=True, text=True, encoding="utf-8", cwd=tmp, timeout=300)
        out = json.loads(p.stdout)
        if out.get("is_error") or out.get("subtype") not in (None, "success"):
            raise RuntimeError(f"claude -p failed: {p.stdout[:300]} {p.stderr[:300]}")
        text = out["result"]
    return parse_json(text), round(time.time() - t0, 1)


def parse_json(text):
    m = re.search(r"\{.*\}", text, re.S)
    if not m:
        raise ValueError("no JSON in model reply: " + text[:200])
    return json.loads(m.group(0))


def ask(prompt, backend, model, tries=2):
    last = None
    for _ in range(tries):
        try:
            return call_claude(prompt, backend, model)
        except Exception as e:  # one retry, then fail loudly
            last = e
    raise last


# ---------------------------------------------------------------- deterministic checks
def norm(s):
    return re.sub(r"[^a-z0-9$.]+", " ", (s or "").lower()).strip()


def grounding(doc, fields):
    """Every filled field must carry a quote that really appears in the document."""
    d = norm(doc)
    verified, unverified = [], []
    for k, f in fields.items():
        if f.get("value") in (None, "", "unknown"):
            continue
        (verified if f.get("evidence") and norm(f["evidence"]) in d else unverified).append(k)
    return verified, unverified


def to_date(v):
    try:
        return dt.date.fromisoformat(str(v)[:10])
    except Exception:
        return None


def val(fields, k):
    v = (fields.get(k) or {}).get("value")
    return None if v in (None, "", "unknown") else v


def decide(doc_id, ex, seen):
    """Rules engine. Returns route, reasons, missing items, SIU score breakdown, extras."""
    f, flags = ex["fields"], {r["code"] for r in ex.get("red_flags", [])}
    reasons, missing, extras = [], [], {}
    t = ex["doc_type"]

    if t == "ATTORNEY_LETTER" or "ATTORNEY_INVOLVED" in flags:
        reasons.append("Attorney representation: claimant is represented, all contact goes through counsel.")
        if val(f, "claim_number"):
            reasons.append(f"Matched to claim {val(f, 'claim_number')}.")
        return "LITIGATION", reasons, missing, None, extras

    if t in ("MEDICAL_RECORD", "WAGE_STATEMENT"):
        if val(f, "claim_number"):
            reasons.append(f"{t.replace('_', ' ').title()} with claim number {val(f, 'claim_number')}: index it to that claim.")
            return "ATTACH_TO_CLAIM", reasons, missing, None, extras
        reasons.append("Supporting document with no claim number: a person must find the claim.")
        return "MANUAL_REVIEW", reasons, missing, None, extras

    if t != "FIRST_REPORT_OF_INJURY":
        reasons.append("Not a recognised claims document.")
        return "MANUAL_REVIEW", reasons, missing, None, extras

    # duplicate notice: same worker + same injury date as an earlier document in this batch
    key = (norm(val(f, "employee_name")), val(f, "date_of_injury"))
    if all(key) and key in seen:
        reasons.append(f"Same worker and injury date as {seen[key]}: merge, do not open a second claim.")
        extras["duplicate_of"] = seen[key]
        return "DUPLICATE", reasons, missing, None, extras
    if all(key):
        seen[key] = doc_id

    if "SEVERE_INJURY" in flags or val(f, "hospitalized") == "yes":
        reasons.append("Severe injury or hospital admission: large-loss supervisor is alerted right away.")
        return "LARGE_LOSS", reasons, missing, None, extras

    # SIU score: each red flag adds points; the threshold sends it to investigators as a recommendation, not a denial
    siu = []
    doi, rep = to_date(val(f, "date_of_injury")), to_date(val(f, "date_reported"))
    if doi and rep:
        lag = (rep - doi).days
        extras["report_lag_days"] = lag
        if lag > LATE_REPORT_DAYS:
            siu.append([f"Reported {lag} days after injury (over {LATE_REPORT_DAYS})", 2])
        if doi.weekday() == 4 and rep.weekday() == 0:
            siu.append(["Friday injury first reported on a Monday", 1])
    if "TERMINATION_OR_DISCIPLINE_NEAR_REPORT" in flags:
        siu.append(["Reported near termination or discipline", 3])
    w = (val(f, "witness") or "").lower()
    if not w or w in ("none", "n/a", "no"):
        siu.append(["No witness", 1])
    if "VAGUE_MECHANISM" in flags:
        siu.append(["Unclear how or when it happened", 1])
    score = sum(p for _, p in siu)
    if score >= SIU_THRESHOLD:
        reasons.append(f"Red-flag score {score} (threshold {SIU_THRESHOLD}): recommend SIU review before any payment.")
        return "SIU_REVIEW", reasons, missing, {"score": score, "items": siu}, extras

    missing = [LABEL[k] for k in REQUIRED_FROI if not val(f, k)]
    if missing:
        reasons.append("Cannot set up the claim yet. Missing: " + ", ".join(missing) + ".")
        return "HOLD_MISSING_INFO", reasons, missing, {"score": score, "items": siu}, extras

    if val(f, "lost_time") == "yes":
        reasons.append("Worker is off work: needs a lost-time adjuster and an indemnity reserve.")
        aww = re.sub(r"[^0-9.]", "", str(val(f, "average_weekly_wage") or ""))
        weeks = re.sub(r"[^0-9]", "", str(val(f, "weeks_off_work") or ""))
        if aww and weeks:
            rate = round(float(aww) * DEMO_TTD_RATE, 2)
            extras["reserve_estimate"] = {
                "weekly_rate": rate, "weeks": int(weeks), "indemnity": round(rate * int(weeks), 2),
                "basis": "Demo formula: 2/3 of average weekly wage x weeks off. A real build uses the state's rate table."}
        return "LOST_TIME_ADJUSTER", reasons, missing, {"score": score, "items": siu}, extras

    reasons.append("Complete report, no lost time, no red flags over threshold: medical-only fast track.")
    return "FAST_TRACK_MED_ONLY", reasons, missing, {"score": score, "items": siu}, extras


# ---------------------------------------------------------------- pipeline
def run(args):
    claims = sorted((HERE / "claims").glob("*.txt"))
    expected = json.loads((HERE / "expected.json").read_text())
    intake_tpl = (HERE / "prompts" / "intake.md").read_text(encoding="utf-8")
    notes_tpl = (HERE / "prompts" / "notes.md").read_text(encoding="utf-8")
    docs = {p.stem: p.read_text(encoding="utf-8") for p in claims}
    started = time.time()

    print(f"Step 1  intake agent on {len(docs)} documents ({args.model}, {args.workers} at a time)")
    with cf.ThreadPoolExecutor(args.workers) as pool:
        futs = {k: pool.submit(ask, intake_tpl.replace("{{DOCUMENT}}", d), args.backend, args.model) for k, d in docs.items()}
        intake = {k: f.result() for k, f in futs.items()}

    print("Step 2-3  grounding check + rules engine")
    seen, results = {}, {}
    for k in sorted(docs):  # in arrival order, so duplicates point at the earlier document
        ex, secs = intake[k]
        ok, bad = grounding(docs[k], ex["fields"])
        route, reasons, missing, siu, extras = decide(k, ex, seen)
        if bad and ROUTES[route][1] == "AUTO":
            reasons.append("Some fields could not be matched to the document: a person checks them before write-back.")
        results[k] = dict(id=k, document=docs[k], intake=ex, intake_seconds=secs, verified=ok, unverified=bad,
                          route=route, route_label=ROUTES[route][0], autonomy="RECOMMEND" if bad and ROUTES[route][1] == "AUTO" else ROUTES[route][1],
                          reasons=reasons, missing=missing, siu=siu, **extras)

    print("Step 4  hand-off agent")
    def handoff(r):
        p = (notes_tpl.replace("{{ROUTE}}", r["route"]).replace("{{REASONS}}", " ".join(r["reasons"]))
             .replace("{{MISSING}}", ", ".join(r["missing"]) or "none").replace("{{FIELDS}}", json.dumps(r["intake"]["fields"]))
             .replace("{{DOCUMENT}}", r["document"]))
        return ask(p, args.backend, args.model)
    with cf.ThreadPoolExecutor(args.workers) as pool:
        futs = {k: pool.submit(handoff, r) for k, r in results.items()}
        for k, fut in futs.items():
            results[k]["handoff"], results[k]["handoff_seconds"] = fut.result()

    print("Step 5  write-back payloads + audit trail + shadow test")
    now = dt.datetime.now().replace(microsecond=0).isoformat()
    for k, r in results.items():
        f = r["intake"]["fields"]
        r["write_back"] = {
            "target": "claims system (mock)",
            "status": "WRITTEN" if r["autonomy"] == "AUTO" else "WAITING_FOR_HUMAN_APPROVAL",
            "payload": {"source_doc": k, "doc_type": r["intake"]["doc_type"], "route": r["route"],
                        **{n: val(f, n) for n in ("claim_number", "policy_number", "employee_name", "employer_name",
                                                   "date_of_injury", "body_part", "injury_type", "lost_time")}}}
        r["audit"] = [
            {"step": "intake_agent", "model": args.model, "seconds": r["intake_seconds"], "doc_type": r["intake"]["doc_type"]},
            {"step": "grounding_check", "verified": len(r["verified"]), "unverified": r["unverified"]},
            {"step": "rules_engine", "route": r["route"], "autonomy": r["autonomy"], "reasons": r["reasons"]},
            {"step": "handoff_agent", "model": args.model, "seconds": r["handoff_seconds"]},
            {"step": "write_back", "status": r["write_back"]["status"]}]
        exp = expected.get(k, {})
        r["expected"] = exp
        r["doc_type_match"] = exp.get("doc_type") == r["intake"]["doc_type"]
        r["route_match"] = exp.get("route") == r["route"]

    rs = list(results.values())
    filled = sum(len(r["verified"]) + len(r["unverified"]) for r in rs)
    summary = {
        "run_at": now, "model": args.model, "backend": args.backend, "documents": len(rs),
        "doc_type_correct": sum(r["doc_type_match"] for r in rs), "route_correct": sum(r["route_match"] for r in rs),
        "fields_filled": filled, "fields_verified": sum(len(r["verified"]) for r in rs),
        "auto": sum(r["autonomy"] == "AUTO" for r in rs), "recommend": sum(r["autonomy"] == "RECOMMEND" for r in rs),
        "human": sum(r["autonomy"] == "HUMAN" for r in rs),
        "avg_seconds_per_doc": round(sum(r["intake_seconds"] + r["handoff_seconds"] for r in rs) / len(rs), 1),
        "wall_clock_seconds": round(time.time() - started, 1),
    }
    out = {"summary": summary, "results": [results[k] for k in sorted(results)]}
    Path(args.out).write_text(json.dumps(out, indent=1), encoding="utf-8")

    print()
    for r in out["results"]:
        mark = "OK  " if r["route_match"] else "MISS"
        print(f"{mark} {r['id']}  {r['intake']['doc_type']:<24} -> {r['route']:<20} [{r['autonomy']}]")
    s = summary
    print(f"\nShadow test: routes {s['route_correct']}/{s['documents']}, doc types {s['doc_type_correct']}/{s['documents']}, "
          f"fields grounded {s['fields_verified']}/{s['fields_filled']}, {s['wall_clock_seconds']}s total")
    print("Saved", args.out)


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--backend", choices=["claude-code", "api"], default="claude-code")
    ap.add_argument("--model", default="claude-sonnet-5-5")
    ap.add_argument("--workers", type=int, default=5)
    ap.add_argument("--out", default=str(HERE / "results.json"))
    run(ap.parse_args())

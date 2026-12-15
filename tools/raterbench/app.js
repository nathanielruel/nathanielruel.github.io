// RaterBench UI. Plain JS, no build step, works from file:// or any static host.
(function () {
  "use strict";
  const S = window.RBStats;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;"}[c]));
  const PREFS = [[-2, "A much better"], [-1, "A better"], [0, "About the same"], [1, "B better"], [2, "B much better"]];
  const prefName = v => (PREFS.find(p => p[0] === v) || [, "–"])[1];

  let tasks = window.RB_TASKS;
  const storeKey = () => "raterbench:" + tasks.name;
  let mine = load();
  let draft = null;
  let cur = 0;
  let imported = [];

  function load() { try { return JSON.parse(localStorage.getItem(storeKey()) || "{}"); } catch { return {}; } }
  function save() { localStorage.setItem(storeKey(), JSON.stringify(mine)); }
  const item = () => tasks.items[cur];

  // ---------------------------------------------------------------- tabs
  document.querySelectorAll("nav button").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  function showTab(t) {
    document.querySelectorAll("nav button").forEach(b => b.classList.toggle("on", b.dataset.tab === t));
    document.querySelectorAll(".tab").forEach(s => s.classList.toggle("on", s.id === "tab-" + t));
    if (t === "agree") renderAgreement();
    if (t === "data") renderData();
  }

  // ---------------------------------------------------------------- rate
  function blankDraft() {
    const prev = mine[item().id];
    return prev ? JSON.parse(JSON.stringify(prev)) : {a: {}, b: {}, pref: null, why: ""};
  }

  function renderList() {
    $("itemlist").innerHTML = tasks.items.map((it, i) => {
      const done = mine[it.id];
      const gold = it.gold ? '<span class="goldtag" title="calibration item with an answer key">gold</span>' : "";
      return `<button class="li ${i === cur ? "on" : ""} ${done ? "done" : ""}" data-i="${i}">
        <span class="dot"></span><span class="lid">${esc(it.id)}</span><span class="lcat">${esc(it.category || "")}</span>${gold}</button>`;
    }).join("");
    $("itemlist").querySelectorAll(".li").forEach(b => b.onclick = () => go(+b.dataset.i));
    const n = Object.keys(mine).filter(id => tasks.items.some(it => it.id === id)).length;
    $("progress").innerHTML = `<span>${n}/${tasks.items.length} rated</span><div class="bar"><i style="width:${100 * n / tasks.items.length}%"></i></div>`;
  }

  function scoreGrid(side) {
    return tasks.dimensions.map(d => {
      const v = draft[side][d.id];
      const btns = [1, 2, 3, 4, 5].map(n => `<button class="sb ${v === n ? "on s" + n : ""}" data-side="${side}" data-dim="${d.id}" data-v="${n}">${n}</button>`).join("");
      return `<div class="srow"><span class="sname" title="${esc(d.hint)}">${esc(d.name)}</span><span class="sbtns">${btns}</span></div>`;
    }).join("");
  }

  function renderItem() {
    const it = item();
    $("guidelines").innerHTML = `<b>Guidelines.</b> ${esc(tasks.guidelines)}`;
    $("cat").textContent = it.category || "";
    $("prompt").textContent = it.prompt;
    $("respA").textContent = it.a;
    $("respB").textContent = it.b;
    $("scoresA").innerHTML = scoreGrid("a");
    $("scoresB").innerHTML = scoreGrid("b");
    $("prefrow").innerHTML = PREFS.map(([v, name]) =>
      `<button class="pb ${draft.pref === v ? "on" : ""}" data-v="${v}">${name}</button>`).join("");
    $("why").value = draft.why || "";
    document.querySelectorAll(".sb").forEach(b => b.onclick = () => {
      draft[b.dataset.side][b.dataset.dim] = +b.dataset.v; renderItem();
    });
    document.querySelectorAll(".pb").forEach(b => b.onclick = () => { draft.pref = +b.dataset.v; renderItem(); });
    renderQC();
    renderCalib(mine[it.id] && it.gold ? mine[it.id] : null);
    renderList();
  }

  $("why").addEventListener("input", e => { draft.why = e.target.value; renderQC(); });

  function renderQC() {
    const issues = S.qualityChecks(draft, item(), tasks.dimensions);
    $("qc").innerHTML = issues.length
      ? issues.map(i => `<div class="qi ${i.level}">${i.level === "block" ? "●" : "▲"} ${esc(i.text)}</div>`).join("")
      : `<div class="qi ok">✓ Ready to submit</div>`;
    $("submit").disabled = issues.some(i => i.level === "block");
    return issues;
  }

  function renderCalib(r) {
    const it = item();
    if (!r || !it.gold) { $("calib").innerHTML = ""; return; }
    const off = Math.abs(r.pref - it.gold.pref);
    const cls = off === 0 ? "match" : off === 1 ? "close" : "miss";
    const head = off === 0 ? "Matches the answer key" : off === 1 ? "Close to the answer key" : "Differs from the answer key";
    $("calib").innerHTML = `<div class="cal ${cls}"><b>Calibration: ${head}.</b> You said <i>${prefName(r.pref)}</i>; key says <i>${prefName(it.gold.pref)}</i>. ${esc(it.gold.why)}</div>`;
  }

  function submit() {
    const issues = renderQC();
    if (issues.some(i => i.level === "block")) return;
    mine[item().id] = {...JSON.parse(JSON.stringify(draft)), at: new Date().toISOString()};
    save();
    if (item().gold) { renderItem(); return; } // stay to show calibration feedback
    const nextUnrated = tasks.items.findIndex((it, i) => i > cur && !mine[it.id]);
    go(nextUnrated >= 0 ? nextUnrated : Math.min(cur + 1, tasks.items.length - 1));
  }

  function go(i) { cur = Math.max(0, Math.min(tasks.items.length - 1, i)); draft = blankDraft(); renderItem(); }
  $("submit").onclick = submit;
  $("prev").onclick = () => go(cur - 1);
  $("next").onclick = () => go(cur + 1);
  document.addEventListener("keydown", e => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); submit(); }
    if (e.target.tagName === "TEXTAREA" || e.target.tagName === "SELECT") return;
    if (e.key === "ArrowRight") go(cur + 1);
    if (e.key === "ArrowLeft") go(cur - 1);
  });

  // ---------------------------------------------------------------- agreement
  function allRaters() {
    const list = [];
    if (Object.keys(mine).length) list.push({rater: "You", ratings: mine});
    const gold = {};
    tasks.items.filter(it => it.gold).forEach(it => gold[it.id] = {a: {}, b: {}, pref: it.gold.pref, why: it.gold.why});
    if (Object.keys(gold).length) list.push({rater: "Answer key (gold items)", ratings: gold});
    return list.concat(window.RB_SAMPLE_RATERS || [], window.RB_LLM_RATERS || [], imported);
  }

  function fillPickers() {
    const rs = allRaters();
    const opts = rs.map((r, i) => `<option value="${i}">${esc(r.rater)}</option>`).join("");
    const keep1 = $("r1").value, keep2 = $("r2").value;
    $("r1").innerHTML = opts; $("r2").innerHTML = opts;
    const llm = rs.map(r => /llm/i.test(r.rater)).lastIndexOf(true);
    const first = rs.findIndex(r => /sample rater 1/i.test(r.rater));
    $("r1").value = keep1 && keep1 < rs.length ? keep1 : String(Math.max(0, first));
    $("r2").value = keep2 && keep2 < rs.length ? keep2 : String(llm >= 0 ? llm : Math.min(1, rs.length - 1));
  }
  $("r1").onchange = $("r2").onchange = () => renderAgreement(true);

  const fmtK = k => k === null || k === undefined || Number.isNaN(k) ? "–" : k.toFixed(2);
  const pct = x => x == null ? "–" : Math.round(100 * x) + "%";
  const kcls = k => k == null ? "" : k >= 0.8 ? "k4" : k >= 0.6 ? "k3" : k >= 0.4 ? "k2" : "k1";

  function renderAgreement(keepPickers) {
    if (!keepPickers) fillPickers();
    const rs = allRaters();
    const r1 = rs[+$("r1").value], r2 = rs[+$("r2").value];
    if (!r1 || !r2) return;
    const c = S.compareRaters(r1, r2, tasks.dimensions);
    const dimCards = tasks.dimensions.map(d => {
      const m = c.dims[d.id];
      if (!m.n) return "";
      return `<div class="card"><div class="k">${esc(d.name)}</div><div class="v ${kcls(m.kappa)}">${fmtK(m.kappa)}</div>
        <div class="sub">κ ${S.label(m.kappa)} · exact ${pct(m.exact)} · within 1: ${pct(m.within1)}</div></div>`;
    }).join("");
    $("agreeCards").innerHTML = `<div class="card wide"><div class="k">Overall preference</div><div class="v ${kcls(c.pref.kappa)}">${fmtK(c.pref.kappa)}</div>
      <div class="sub">κ ${S.label(c.pref.kappa)} · same winner ${pct(c.pref.sameWinner)} · ${c.pref.n} shared items${c.pref.n < 5 ? ' · <b class="k1">too few items to trust</b>' : ""}</div></div>` + dimCards;

    // confusion matrix
    const M = c.pref.matrix, max = Math.max(1, ...M.flat());
    const short = ["A≫", "A>", "=", "B>", "B≫"];
    let t = `<table class="cm"><tr><th class="corner">${esc(r1.rater)} ↓ / ${esc(r2.rater)} →</th>${short.map(s => `<th>${s}</th>`).join("")}</tr>`;
    M.forEach((row, i) => {
      t += `<tr><th>${short[i]}</th>` + row.map((v, j) =>
        `<td class="${i === j ? "diag" : ""}" style="--a:${v / max}">${v || ""}</td>`).join("") + "</tr>";
    });
    $("confusion").innerHTML = t + "</table>";

    // pairwise
    let p = `<table class="pairs"><tr><th></th>${rs.map(r => `<th>${esc(short_(r.rater))}</th>`).join("")}</tr>`;
    rs.forEach((a, i) => {
      p += `<tr><th>${esc(short_(a.rater))}</th>` + rs.map((b, j) => {
        if (i === j) return `<td class="self">–</td>`;
        const pr = S.compareRaters(a, b, tasks.dimensions).pref;
        if (pr.n < 3) return `<td class="self" title="only ${pr.n} shared items">n&lt;3</td>`;
        return `<td class="${kcls(pr.kappa)}" title="${pr.n} shared items">${fmtK(pr.kappa)}</td>`;
      }).join("") + "</tr>";
    });
    $("pairs").innerHTML = p + "</table>";

    // adjudication queue
    const byId = Object.fromEntries(tasks.items.map(it => [it.id, it]));
    $("disagree").innerHTML = c.disagreements.length ? c.disagreements.map(d => {
      const it = byId[d.id] || {prompt: "(item not in this task set)"};
      return `<div class="dis ${d.flip ? "flip" : ""}">
        <div class="dhead"><b>${esc(d.id)}</b> ${it.category ? `<span class="cat">${esc(it.category)}</span>` : ""}
          ${d.flip ? '<span class="fliptag">opposite winners</span>' : ""}<span class="gap">gap ${d.gap}</span></div>
        <div class="dprompt">${esc(it.prompt)}</div>
        <div class="dcols">
          <div><b>${esc(r1.rater)}</b>: ${prefName(d.p1)}<div class="dwhy">${esc(r1.ratings[d.id].why || "")}</div></div>
          <div><b>${esc(r2.rater)}</b>: ${prefName(d.p2)}<div class="dwhy">${esc(r2.ratings[d.id].why || "")}</div></div>
        </div></div>`;
    }).join("") : `<p class="muted">No disagreements on shared items.</p>`;
  }
  function short_(n) { return n.replace("Sample rater ", "S").replace("Answer key (gold items)", "Key").replace(/^LLM judge, (\w+).*/, "LLM $1").replace(/^LLM judge.*/, "LLM"); }

  // ---------------------------------------------------------------- data
  function jsonl() {
    return tasks.items.filter(it => mine[it.id]).map(it => JSON.stringify({
      id: it.id, prompt: it.prompt, response_a: it.a, response_b: it.b,
      scores_a: mine[it.id].a, scores_b: mine[it.id].b, preference: mine[it.id].pref,
      preferred: mine[it.id].pref < 0 ? "a" : mine[it.id].pref > 0 ? "b" : "tie",
      rationale: mine[it.id].why, rated_at: mine[it.id].at})).join("\n");
  }
  function download(name, text) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([text], {type: "application/json"}));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
  function renderData() { $("dataPreview").textContent = jsonl() || "(no ratings yet: rate a few items on the Rate tab)"; }
  $("exportJsonl").onclick = () => download("ratings.jsonl", jsonl());
  $("exportRater").onclick = () => download("rater.json", JSON.stringify({rater: "My ratings", ratings: mine}, null, 1));
  $("clearMine").onclick = () => { if (confirm("Delete all of your ratings in this browser?")) { mine = {}; save(); go(0); renderData(); } };
  $("importRater").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const r = JSON.parse(await f.text()); if (!r.ratings) throw 0; r.rater = r.rater || f.name; imported.push(r); showTab("agree"); }
    catch { alert("That file is not a RaterBench rater file."); }
  };
  $("importTasks").onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { const t = JSON.parse(await f.text()); if (!t.items || !t.dimensions) throw 0; tasks = t; mine = load(); go(0); showTab("rate"); }
    catch { alert("That file is not a task set (needs dimensions and items)."); }
  };

  // deep link: #agree opens the agreement tab, #item=t05 opens an item
  go(0);
  const h = location.hash;
  if (h.startsWith("#item=")) { const i = tasks.items.findIndex(it => it.id === h.slice(6)); if (i >= 0) go(i); }
  if (h === "#agree") showTab("agree");
  if (h === "#data") showTab("data");
})();

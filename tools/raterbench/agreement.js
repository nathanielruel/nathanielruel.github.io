// Agreement statistics for RaterBench. No dependencies; works in the browser and in Node (for tests).
(function (root) {
  "use strict";

  // Quadratic-weighted Cohen's kappa for two raters on an ordinal scale.
  // a, b: equal-length arrays of category values; cats: the ordered list of possible values.
  function weightedKappa(a, b, cats) {
    const k = cats.length, n = a.length;
    if (!n) return null;
    const idx = new Map(cats.map((c, i) => [c, i]));
    const O = Array.from({length: k}, () => new Array(k).fill(0));
    for (let i = 0; i < n; i++) O[idx.get(a[i])][idx.get(b[i])]++;
    const rows = O.map(r => r.reduce((s, x) => s + x, 0));
    const cols = cats.map((_, j) => O.reduce((s, r) => s + r[j], 0));
    let num = 0, den = 0;
    for (let i = 0; i < k; i++) for (let j = 0; j < k; j++) {
      const w = k > 1 ? ((i - j) ** 2) / ((k - 1) ** 2) : 0;
      num += w * O[i][j];
      den += w * rows[i] * cols[j] / n;
    }
    if (den === 0) return num === 0 ? 1 : 0; // both raters used one identical value throughout
    return 1 - num / den;
  }

  function exactRate(a, b) { return a.length ? a.filter((x, i) => x === b[i]).length / a.length : null; }
  function within1Rate(a, b) { return a.length ? a.filter((x, i) => Math.abs(x - b[i]) <= 1).length / a.length : null; }

  function confusion(a, b, cats) {
    const idx = new Map(cats.map((c, i) => [c, i]));
    const M = Array.from({length: cats.length}, () => new Array(cats.length).fill(0));
    a.forEach((x, i) => M[idx.get(x)][idx.get(b[i])]++);
    return M;
  }

  function label(kappa) {
    if (kappa === null || Number.isNaN(kappa)) return "n/a";
    if (kappa < 0.2) return "slight";
    if (kappa < 0.4) return "fair";
    if (kappa < 0.6) return "moderate";
    if (kappa < 0.8) return "substantial";
    return "near-perfect";
  }

  // Compare two rater files ({ratings: {itemId: {a:{dim:score}, b:{dim:score}, pref, why}}}) over shared items.
  function compareRaters(r1, r2, dims) {
    const shared = Object.keys(r1.ratings).filter(id => r2.ratings[id]);
    const out = {items: shared.length, dims: {}, pref: null, disagreements: []};
    const scale = [1, 2, 3, 4, 5], prefScale = [-2, -1, 0, 1, 2];
    for (const d of dims) {
      const x = [], y = [];
      for (const id of shared) for (const side of ["a", "b"]) {
        const v1 = r1.ratings[id][side]?.[d.id], v2 = r2.ratings[id][side]?.[d.id];
        if (v1 != null && v2 != null) { x.push(v1); y.push(v2); }
      }
      out.dims[d.id] = {n: x.length, kappa: weightedKappa(x, y, scale), exact: exactRate(x, y), within1: within1Rate(x, y)};
    }
    const px = [], py = [], pid = [];
    for (const id of shared) {
      const p1 = r1.ratings[id].pref, p2 = r2.ratings[id].pref;
      if (p1 != null && p2 != null) { px.push(p1); py.push(p2); pid.push(id); }
    }
    out.pref = {n: px.length, kappa: weightedKappa(px, py, prefScale), exact: exactRate(px, py),
                sameWinner: px.length ? px.filter((v, i) => Math.sign(v) === Math.sign(py[i])).length / px.length : null,
                matrix: confusion(px, py, prefScale)};
    for (let i = 0; i < pid.length; i++) {
      let gap = Math.abs(px[i] - py[i]) * 2;
      for (const d of dims) for (const side of ["a", "b"]) {
        const v1 = r1.ratings[pid[i]][side]?.[d.id], v2 = r2.ratings[pid[i]][side]?.[d.id];
        if (v1 != null && v2 != null) gap += Math.abs(v1 - v2) / 2;
      }
      const flip = Math.sign(px[i]) !== Math.sign(py[i]) && px[i] !== 0 && py[i] !== 0;
      if (gap > 0) out.disagreements.push({id: pid[i], gap: Math.round(gap * 10) / 10, flip, p1: px[i], p2: py[i]});
    }
    out.disagreements.sort((u, v) => (v.flip - u.flip) || (v.gap - u.gap));
    return out;
  }

  // Rater self-checks run before a rating is accepted.
  const STOP = new Set("the a an and or but of to in on for with is are was were be it this that its as at by from b a's b's response answer user".split(" "));
  function qualityChecks(rating, item, dims) {
    const issues = [];
    const missing = [];
    for (const side of ["a", "b"]) for (const d of dims) if (rating[side]?.[d.id] == null) missing.push(`${side.toUpperCase()} ${d.name}`);
    if (missing.length) issues.push({level: "block", text: `Score every dimension (${missing.length} missing).`});
    if (rating.pref == null) issues.push({level: "block", text: "Pick which response is better overall."});
    const why = (rating.why || "").trim();
    const words = why.split(/\s+/).filter(Boolean);
    if (words.length < 8) issues.push({level: "block", text: `Rationale needs at least 8 words (has ${words.length}).`});
    if (!missing.length && rating.pref != null) {
      const sum = s => dims.reduce((t, d) => t + rating[s][d.id], 0);
      const diff = sum("b") - sum("a");
      if (rating.pref < 0 && diff >= 3) issues.push({level: "warn", text: "You preferred A, but B scored higher on your own dimensions. Check one of them."});
      if (rating.pref > 0 && diff <= -3) issues.push({level: "warn", text: "You preferred B, but A scored higher on your own dimensions. Check one of them."});
      if (rating.pref === 0 && Math.abs(diff) >= 4) issues.push({level: "warn", text: "You called it a tie, but your scores clearly favour one side."});
    }
    if (words.length >= 8 && item) {
      const tokens = s => new Set((s.toLowerCase().match(/[a-z0-9$.%']+/g) || []).filter(t => !STOP.has(t) && t.length > 2));
      const text = tokens(item.a + " " + item.b + " " + item.prompt);
      const hits = [...tokens(why)].filter(t => text.has(t));
      if (hits.length < 2) issues.push({level: "warn", text: "Rationale looks generic. Quote or name the specific claim that decided it."});
    }
    return issues;
  }

  const api = {weightedKappa, exactRate, within1Rate, confusion, label, compareRaters, qualityChecks};
  if (typeof module !== "undefined" && module.exports) module.exports = api; else root.RBStats = api;
})(typeof window !== "undefined" ? window : globalThis);

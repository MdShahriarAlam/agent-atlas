// Live calculators, mini-simulations and what-if toggles shown inside lesson steps.
// CALC_STEPS maps lesson id → step `short` label → widget name(s). A widget is either a calculator
// ({ title, inputs, out }) whose output recomputes on every input, or a custom one ({ title, mount }).
(() => {
const fx = (x, d = 3) => Number.isFinite(x) ? (Math.abs(x) >= 1e5 ? x.toExponential(2) : +x.toFixed(d) + '') : '—';
const pc = (x, d = 1) => Number.isFinite(x) ? (x * 100).toFixed(d) + '%' : '—';
const int = x => Number.isFinite(x) ? Math.round(x).toLocaleString('en-US') : '—';
const nums = s => String(s).split(/[,\s]+/).filter(Boolean).map(Number).filter(Number.isFinite);
const logit = q => Math.log(q / (1 - q));
const bar = (x, cls = '') => `<span class="cbar ${cls}"><i style="width:${Math.max(0, Math.min(1, x)) * 100}%"></i></span>`;
const row = (k, v, extra = '') => `<tr><th>${k}</th><td>${v}</td><td>${extra}</td></tr>`;
const tbl = rows => `<table class="cout">${rows.join('')}</table>`;
const verdict = (ok, yes, no) => `<p class="cverdict ${ok ? 'good' : 'bad'}">${ok ? yes : no}</p>`;

const W = {
  passk: { title: 'pass@k vs pass^k', inputs: [['p', 'per-attempt success p', 0, 1, 0.01, 0.25], ['k', 'attempts k', 1, 50, 1, 5]],
    out: ({ p, k }) => { const at = 1 - (1 - p) ** k, hat = p ** k;
      return tbl([row('pass@k (any succeeds)', pc(at), bar(at, 'res')), row('pass^k (all succeed)', pc(hat), bar(hat, 'hot'))]) +
        `<p class="cnote">Capability rises with k; reliability falls. At p = ${p}, each extra try multiplies pass^k by ${p}.</p>`; } },
  verifier: { title: 'Verifier-selected accuracy', inputs: [['p', 'generator success p', 0.01, 0.99, 0.01, 0.25], ['q', 'accepts correct (q)', 0.5, 1, 0.01, 0.95], ['r', 'accepts wrong (r)', 0, 0.5, 0.01, 0.1], ['k', 'attempts k', 1, 100, 1, 10]],
    out: ({ p, q, r, k }) => { const a = p * q + (1 - p) * r, Pk = p * q / a * (1 - (1 - a) ** k) + (1 - a) ** (k - 1) * p * (1 - q), lim = p * q / a;
      return tbl([row('oracle pass@k', pc(1 - (1 - p) ** k), bar(1 - (1 - p) ** k, 'res')), row('verifier picks', pc(Pk), bar(Pk, 'hs')), row('limit as k → ∞', pc(lim), bar(lim))]) +
        `<p class="cnote">The ceiling is the verifier's precision pq / (pq + (1 − p)r). More samples can't pass it.</p>`; } },
  alert: { title: 'Monitor alert precision', inputs: [['b', 'unsafe base rate', 0.001, 0.2, 0.001, 0.01], ['tpr', 'catches unsafe (TPR)', 0.5, 1, 0.01, 0.9], ['fpr', 'flags safe (FPR)', 0, 0.2, 0.001, 0.01], ['n', 'decisions', 100, 100000, 100, 10000]],
    out: ({ b, tpr, fpr, n }) => { const t = n * b * tpr, f = n * (1 - b) * fpr, prec = t / (t + f);
      return tbl([row('true alerts', int(t)), row('false alerts', int(f)), row('precision', pc(prec), bar(prec, prec < 0.5 ? 'hot' : 'res'))]) +
        verdict(prec >= 0.5, 'Most alerts are real.', 'Reviewers see more false alarms than real ones: lower the FPR before adding reviewers.'); } },
  horizon: { title: 'Reliable time horizon', inputs: [['h', '50% horizon (min)', 1, 2000, 1, 240], ['beta', 'slope β (logits / doubling)', 0.1, 2, 0.05, 0.6], ['q', 'required reliability q', 0.5, 0.99, 0.01, 0.8]],
    out: ({ h, beta, q }) => { const div = 2 ** (logit(q) / beta), hq = h / div;
      return tbl([row('divisor 2^(logit(q)/β)', fx(div, 2)), row(`h${Math.round(q * 100)}`, fx(hq, 1) + ' min', bar(hq / h, 'hs'))]) +
        `<p class="cnote">Asking for ${pc(q, 0)} reliability shrinks a ${h}-minute horizon to ${fx(hq, 1)} minutes.</p>`; } },
  compound: { title: 'Steps compound', inputs: [['p', 'per-step success p', 0.5, 1, 0.005, 0.95], ['n', 'steps n', 1, 100, 1, 20], ['c', 'reviewer catches (c)', 0, 1, 0.05, 0]],
    out: ({ p, n, c }) => { const pe = p + (1 - p) * c, s = pe ** n;
      return tbl([row('effective per-step', pc(pe)), row('whole job succeeds', pc(s), bar(s, s < 0.5 ? 'hot' : 'res'))]); } },
  onpath: { title: 'Staying on the demonstrated path', inputs: [['eps', 'per-step deviation ε', 0, 0.1, 0.001, 0.01], ['T', 'episode length T', 1, 200, 1, 30]],
    out: ({ eps, T }) => { const s = (1 - eps) ** T;
      return tbl([row('episodes fully on-path', pc(s), bar(s, 'res')), row('leave the data somewhere', pc(1 - s), bar(1 - s, 'hot'))]) +
        `<p class="cnote">Behaviour cloning's cost can grow like T²ε; DAgger brings it toward Tε.</p>`; } },
  cost: { title: 'Does the agent pay for itself?', inputs: [['W', 'wage $/h', 10, 300, 5, 60], ['th', 'human hours', 0.1, 20, 0.1, 2], ['tr', 'review hours', 0, 5, 0.05, 0.25], ['ca', 'agent cost $', 0, 200, 1, 8], ['a', 'acceptance rate', 0, 1, 0.01, 0.21]],
    out: ({ W, th, tr, ca, a }) => { const lhs = ca + W * tr, rhs = a * W * th, total = lhs + (1 - a) * W * th;
      return tbl([row('agent + review', '$' + fx(lhs, 2)), row('expected human work saved', '$' + fx(rhs, 2)), row('cost with agent', '$' + fx(total, 2)), row('cost without', '$' + fx(W * th, 2))]) +
        verdict(lhs < rhs, 'The agent pays for itself.', 'Cheaper to do it by hand.'); } },
  watch: { title: 'Check afterwards (H1) or watch and steer (H3)?', inputs: [['p', 'agent success p', 0, 1, 0.01, 0.4], ['c', 'check minutes c', 0, 30, 0.5, 3], ['w', 'watch minutes w', 0, 60, 0.5, 3], ['i', 'intervene minutes i', 0, 30, 0.5, 4], ['q', 'rescue chance q', 0, 1, 0.05, 0.7], ['r', 'redo minutes r', 1, 240, 1, 20]],
    out: ({ p, c, w, i, q, r }) => { const h1 = c + (1 - p) * r, h3 = w + (1 - p) * (i + (1 - q) * r);
      return tbl([row('H1 human minutes', fx(h1, 1), bar(h1 / Math.max(h1, h3))), row('H3 human minutes', fx(h3, 1), bar(h3 / Math.max(h1, h3), 'hs'))]) +
        verdict(h3 < h1, 'Watching and steering saves time.', 'Let it run and check afterwards.'); } },
  grpo: { title: 'Group-relative advantages', inputs: [['R', 'group rewards', null, null, null, '1, 0, 0, 0']],
    out: ({ R }) => { const r = nums(R); if (r.length < 2) return '<p class="cnote">Enter at least two rewards.</p>';
      const m = r.reduce((a, b) => a + b, 0) / r.length, sd = Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / r.length);
      return `<table class="cout"><tr><th>rollout</th><th>R</th><th>GRPO (R − R̄)/σ</th><th>DrGRPO R − R̄</th></tr>${r.map((x, j) =>
        `<tr><td>τ${j + 1}</td><td>${x}</td><td>${sd ? fx((x - m) / sd, 2) : '0'}</td><td>${fx(x - m, 3)}</td></tr>`).join('')}</table>` +
        `<p class="cnote">Mean ${fx(m, 3)}, σ ${fx(sd, 3)}.${sd ? '' : ' All rewards equal: every advantage is zero, so this group teaches nothing.'}</p>`; } },
  degenerate: { title: 'How often is a group wasted?', inputs: [['p', 'task success p', 0, 1, 0.01, 0.1], ['G', 'group size G', 2, 64, 1, 8], ['B', 'informative groups needed', 1, 512, 1, 64]],
    out: ({ p, G, B }) => { const d = p ** G + (1 - p) ** G;
      return tbl([row('degenerate groups', pc(d), bar(d, 'hot')), row('rollouts for B useful groups', int(B * G / (1 - d)))]) +
        `<p class="cnote">p^G + (1 − p)^G. Tasks near 50% success waste the least.</p>`; } },
  bandit: { title: 'A baseline in the two-armed bandit', inputs: [['p', 'p(A) = σ(θ)', 0.01, 0.99, 0.01, 0.25], ['b', 'baseline b', -1, 2, 0.05, 0.5]],
    out: ({ p, b }) => { const gA = (1 - b) * (1 - p), gB = (0 - b) * (-p), mean = p * gA + (1 - p) * gB, v = p * gA ** 2 + (1 - p) * gB ** 2 - mean ** 2;
      const bs = p * (1 - p) ** 2 / (p * (1 - p) ** 2 + (1 - p) * p ** 2);
      return tbl([row('gradient if A sampled', fx(gA)), row('gradient if B sampled', fx(gB)), row('expected gradient', fx(mean, 4)), row('variance', fx(v, 4)), row('variance-minimising b*', fx(bs, 3))]) +
        `<p class="cnote">Move b: the mean never changes, only the variance. b* zeroes it.</p>`; } },
  gae: { title: 'TD errors and GAE', inputs: [['V', 'values V(h_t)…', null, null, null, '0.3, 0.6, 0.4'], ['R', 'final reward', 0, 1, 1, 0], ['lam', 'λ', 0, 1, 0.05, 0.5]],
    out: ({ V, R, lam }) => { const v = nums(V); if (!v.length) return '';
      const d = v.map((x, t) => (t === v.length - 1 ? R : 0) + (v[t + 1] ?? 0) - x), A = []; let acc = 0;
      for (let t = v.length - 1; t >= 0; t--) { acc = d[t] + lam * acc; A[t] = acc; }
      return `<table class="cout"><tr><th>t</th><th>V</th><th>δ</th><th>Â (GAE)</th></tr>${v.map((x, t) => `<tr><td>${t}</td><td>${x}</td><td>${fx(d[t])}</td><td>${fx(A[t])}</td></tr>`).join('')}</table>` +
        `<p class="cnote">λ = 0 trusts the critic (δ only); λ = 1 sums to R − V.</p>`; } },
  seqratio: { title: 'Per-token drift compounds', inputs: [['rho', 'per-token ratio', 0.9, 1.1, 0.005, 1.05], ['T', 'tokens / actions', 1, 500, 1, 100]],
    out: ({ rho, T }) => tbl([row('sequence ratio ρ^T', fx(rho ** T, 3))]) + `<p class="cnote">A ${fx(Math.abs(rho - 1) * 100, 1)}% per-token drift becomes ×${fx(rho ** T, 2)} at the sequence level.</p>` },
  ppo: { title: 'PPO clipping, one token', inputs: [['rho', 'ratio ρ', 0, 3, 0.05, 1.5], ['A', 'advantage Â', -2, 2, 0.1, 1], ['eps', 'ε', 0.05, 0.5, 0.05, 0.2]],
    out: ({ rho, A, eps }) => { const c = Math.min(Math.max(rho, 1 - eps), 1 + eps), raw = rho * A, cl = c * A, m = Math.min(raw, cl), flows = raw <= cl;
      return tbl([row('raw ρÂ', fx(raw)), row('clipped clip(ρ)Â', fx(cl)), row('PPO term min(…)', fx(m)), row('CISPO weight sg(clip ρ)', fx(c))]) +
        verdict(flows, 'Gradient flows (the raw branch is the minimum).', 'No gradient: the clipped branch is the minimum.'); } },
  kv: { title: 'KV-cache memory', inputs: [['L', 'layers', 1, 128, 1, 32], ['H', 'KV heads', 1, 64, 1, 8], ['d', 'head dim', 32, 256, 32, 128], ['B', 'bytes / value', 1, 4, 1, 2], ['T', 'tokens per trace', 1024, 262144, 1024, 32768], ['n', 'parallel traces', 1, 256, 1, 16]],
    out: ({ L, H, d, B, T, n }) => { const per = 2 * L * H * d * B;
      return tbl([row('per token', fx(per / 1024, 1) + ' KB'), row('per trace', fx(per * T / 2 ** 30, 2) + ' GB'), row('all traces', fx(per * T * n / 2 ** 30, 1) + ' GB')]) +
        `<p class="cnote">An 80 GB GPU also has to hold the weights.</p>`; } },
  puct: { title: 'Which child does PUCT pick?', inputs: [['c', 'exploration c', 0, 5, 0.1, 1], ['N', 'parent visits N(s)', 1, 400, 1, 9], ['qC', 'Q of child C', 0, 1, 0.01, 0.55]],
    out: ({ c, N, qC }) => { const ch = [['A', 0.6, 4, 0.6], ['B', 0.25, 3, 0.4], ['C', 0.15, 2, qC]].map(([n, P, Na, Q]) => [n, P, Na, Q, Q + c * P * Math.sqrt(N) / (1 + Na)]);
      const top = ch.reduce((a, b) => b[4] > a[4] ? b : a);
      return `<table class="cout"><tr><th></th><th>P</th><th>N</th><th>Q</th><th>score</th></tr>${ch.map(r => `<tr class="${r === top ? 'win' : ''}"><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td><td>${fx(r[3], 2)}</td><td>${fx(r[4], 2)}</td></tr>`).join('')}</table>` +
        `<p class="cnote">Selects <b>${top[0]}</b>. Raise c to explore low-visit children; the prior P scales the bonus.</p>`; } },
  bm25: { title: 'One BM25 term', inputs: [['N', 'documents N', 10, 1e6, 10, 1000], ['nt', 'docs with term n_t', 1, 1e5, 1, 5], ['f', 'term count in doc f', 0, 20, 1, 1], ['dl', 'doc length', 10, 2000, 10, 100], ['avg', 'avg length', 10, 2000, 10, 120], ['k1', 'k₁', 0.5, 3, 0.1, 1.2], ['b', 'b', 0, 1, 0.05, 0.75]],
    out: ({ N, nt, f, dl, avg, k1, b }) => { const idf = Math.log(1 + (N - nt + 0.5) / (nt + 0.5)), tf = f * (k1 + 1) / (f + k1 * (1 - b + b * dl / avg));
      return tbl([row('IDF', fx(idf)), row('TF factor (saturates at k₁ + 1)', fx(tf)), row('contribution', fx(idf * tf))]); } },
  ragcost: { title: 'Input tokens of a long run', inputs: [['P', 'fixed prompt P', 100, 20000, 100, 2000], ['a', 'tokens added per turn a', 50, 10000, 50, 1500], ['T', 'turns T', 1, 200, 1, 30]],
    out: ({ P, a, T }) => { const inp = T * P + a * T * (T - 1) / 2, fin = P + T * a;
      return tbl([row('input tokens processed', int(inp)), row('final context', int(fin)), row('re-reading share', pc(1 - fin / inp), bar(1 - fin / inp, 'hot'))]) +
        `<p class="cnote">Quadratic in turns. Prompt caching discounts the repeated prefix; compaction caps it.</p>`; } },
  ci: { title: 'How wide is the error bar?', inputs: [['n', 'tasks n', 10, 5000, 10, 500], ['p', 'success rate p', 0.01, 0.99, 0.01, 0.5]],
    out: ({ n, p }) => { const se = Math.sqrt(p * (1 - p) / n);
      return tbl([row('standard error', fx(se * 100, 2) + ' pp'), row('95% CI', `${pc(p)} ± ${fx(1.96 * se * 100, 1)} pp`)]) + `<p class="cnote">A gap smaller than the half-width is noise for a single run.</p>`; } },
  samplesize: { title: 'Tasks needed to detect a gap', inputs: [['d', 'true gap Δ', 0.01, 0.3, 0.005, 0.05], ['p', 'success near p', 0.05, 0.95, 0.01, 0.5], ['rho', 'paired correlation ρ', 0, 0.95, 0.05, 0]],
    out: ({ d, p, rho }) => { const n = (1.96 + 0.84) ** 2 * 2 * p * (1 - p) * (1 - rho) / d ** 2;
      return tbl([row('tasks per agent (α 0.05, power 0.8)', int(Math.ceil(n)))]) + `<p class="cnote">Pairing on the same tasks multiplies the need by (1 − ρ).</p>`; } },
  kappa: { title: 'Judge agreement, chance-corrected', inputs: [['po', 'raw agreement', 0.5, 1, 0.01, 0.85], ['qj', 'judge says pass', 0, 1, 0.01, 0.8], ['qh', 'human says pass', 0, 1, 0.01, 0.8]],
    out: ({ po, qj, qh }) => { const pe = qj * qh + (1 - qj) * (1 - qh), k = (po - pe) / (1 - pe);
      return tbl([row('chance agreement', pc(pe)), row("Cohen's κ", fx(k, 2), bar(k, k < 0.6 ? 'hot' : 'res'))]); } },
  judge: { title: 'Correcting a judged success rate', inputs: [['s', 'true success s', 0, 1, 0.01, 0.5], ['tpr', 'judge TPR', 0.5, 1, 0.01, 0.92], ['fpr', 'judge FPR', 0, 0.6, 0.01, 0.25]],
    out: ({ s, tpr, fpr }) => { const m = tpr * s + fpr * (1 - s);
      return tbl([row('measured rate m', pc(m)), row('corrected (m − FPR)/(TPR − FPR)', pc((m - fpr) / (tpr - fpr)))]) +
        `<p class="cnote">Agents that fail plausibly get a higher FPR, and can outrank better agents on raw judged scores.</p>`; } },
  lora: { title: 'LoRA parameters for one matrix', inputs: [['r', 'rank r', 1, 256, 1, 16], ['din', 'd_in', 64, 16384, 64, 4096], ['dout', 'd_out', 64, 16384, 64, 4096]],
    out: ({ r, din, dout }) => tbl([row('trainable r(d_in + d_out)', int(r * (din + dout))), row('full matrix', int(din * dout)), row('fraction', pc(r * (din + dout) / (din * dout), 2))]) },
  checkpoint: { title: 'How often to checkpoint', inputs: [['C', 'checkpoint cost (s)', 0.1, 120, 0.1, 5], ['M', 'mean time between failures (s)', 60, 86400, 60, 3600]],
    out: ({ C, M }) => { const t = Math.sqrt(2 * C * M); return tbl([row("Young's τ* ≈ √(2CM)", fx(t, 1) + ' s'), row('overhead C/τ + τ/(2M)', pc(C / t + t / (2 * M), 2))]); } },
  retries: { title: 'Retries with backoff', inputs: [['p', 'per-attempt failure p', 0, 0.9, 0.01, 0.1], ['n', 'max attempts n', 1, 10, 1, 3], ['w0', 'first wait (s)', 0.1, 10, 0.1, 0.5], ['b', 'backoff factor', 1, 4, 0.5, 2]],
    out: ({ p, n, w0, b }) => { let wait = 0; for (let k = 1; k < n; k++) wait += w0 * b ** (k - 1);
      return tbl([row('P(success)', pc(1 - p ** n, 2)), row('expected attempts', fx((1 - p ** n) / (1 - p || 1e-9), 2)), row('waiting if all retries used', fx(wait, 1) + ' s')]); } },
  rare: { title: 'Will you ever see a rare failure?', inputs: [['q', 'share of runs q', 0.0001, 0.1, 0.0001, 0.001], ['n', 'runs n', 1, 100000, 1, 100], ['delta', 'acceptable miss chance', 0.01, 0.5, 0.01, 0.05]],
    out: ({ q, n, delta }) => tbl([row('P(see at least one)', pc(1 - (1 - q) ** n), bar(1 - (1 - q) ** n, 'res')), row('expected count', fx(n * q, 2)), row(`runs for ${pc(1 - delta, 0)} chance`, int(Math.ceil(Math.log(delta) / Math.log(1 - q))))]) },
  wilson: { title: 'Earned autonomy: Wilson bounds', inputs: [['k', 'successes k', 0, 2000, 1, 148], ['n', 'audited runs n', 1, 2000, 1, 150]],
    out: ({ k, n }) => { k = Math.min(k, n); const z = 1.96, ph = k / n, c = ph + z * z / (2 * n), s = z * Math.sqrt(ph * (1 - ph) / n + z * z / (4 * n * n)), dn = 1 + z * z / n, lo = (c - s) / dn, hi = (c + s) / dn;
      const lv = [[5, 0.97, 400], [4, 0.93, 150], [3, 0.85, 50], [2, 0.7, 20]].find(([, bar, mn]) => lo >= bar && n >= mn);
      return tbl([row('success rate', pc(ph)), row('Wilson 95% interval', `${pc(lo)} – ${pc(hi)}`)]) + `<p class="cverdict good">Qualifies for level ${lv ? lv[0] : 1}${lv ? '' : ' (suggest only)'}.</p>`; } },
};

/* ---------- Mini-simulations ---------- */
W.numbersearch = { title: 'Number Search: sample a group', mount(el) {
  el.innerHTML = `<div class="cin"><label>policy sharpness <input type="range" min="0" max="1" step="0.05" value="0.5" data-s></label><button class="cbtn" data-go>Sample 4 rollouts</button></div><div data-out></div>`;
  const run = () => {
    const sharp = +el.querySelector('[data-s]').value, hidden = 1 + Math.floor(Math.random() * 16), rows = [];
    for (let j = 0; j < 4; j++) {
      let lo = 1, hi = 16, gs = [], ok = false;
      for (let t = 0; t < 4 && !ok; t++) {
        const mid = Math.floor((lo + hi) / 2), g = Math.random() < sharp ? mid : lo + Math.floor(Math.random() * (hi - lo + 1));
        gs.push(g); if (g === hidden) ok = true; else if (g < hidden) lo = g + 1; else hi = g - 1;
      }
      rows.push({ gs, r: ok ? 1 : 0 });
    }
    const m = rows.reduce((a, x) => a + x.r, 0) / 4, sd = Math.sqrt(rows.reduce((a, x) => a + (x.r - m) ** 2, 0) / 4);
    el.querySelector('[data-out]').innerHTML = `<p class="cnote">Hidden number: <b>${hidden}</b></p><table class="cout"><tr><th></th><th>guesses</th><th>R</th><th>Â</th></tr>${rows.map((x, j) =>
      `<tr><td>τ${j + 1}</td><td>${x.gs.join(' → ')}</td><td>${x.r}</td><td>${sd ? fx((x.r - m) / sd, 2) : '0'}</td></tr>`).join('')}</table>` +
      `<p class="cnote">${sd ? 'Winners are pushed up, losers down.' : 'All rewards equal: zero advantage, nothing learned.'} Sharpness 1 is binary search, which always wins in 4 guesses.</p>`;
  };
  el.querySelector('[data-go]').onclick = run; run();
} };

W.mask = { title: 'Which tokens carry the loss?', mount(el) {
  const segs = [['sys', '<|im_start|>system You are a coding agent.<|im_end|>'], ['user', '<|im_start|>user Fix the float test.<|im_end|>'], ['head', '<|im_start|>assistant'],
    ['say', 'Run the tests first. <tool_call>bash("pytest")</tool_call>'], ['eot', '<|im_end|>'], ['tool', '<|im_start|>tool 3 failed, 41 passed<|im_end|>'], ['head', '<|im_start|>assistant'], ['say', 'The test compares floats. Fix it.'], ['eot', '<|im_end|>']];
  el.innerHTML = `<div class="cin chk"><label><input type="checkbox" data-o="tool"> train on tool output</label><label><input type="checkbox" data-o="head"> train role header</label><label><input type="checkbox" data-o="eot" checked> train end-of-turn</label></div><div data-out></div>`;
  const draw = () => {
    const on = Object.fromEntries([...el.querySelectorAll('[data-o]')].map(i => [i.dataset.o, i.checked]));
    const train = t => t === 'say' || on[t];
    const ntok = s => s.split(/\s+|(?=<)/).filter(Boolean).length;
    const tot = segs.reduce((a, [, s]) => a + ntok(s), 0), tr = segs.reduce((a, [t, s]) => a + (train(t) ? ntok(s) : 0), 0);
    const warn = [on.tool && 'The model learns to write tool results itself: it will hallucinate "44 passed".', on.head && 'It learns to open new assistant turns and may run past its own turn.', !on.eot && 'It never learns to stop after </tool_call>.'].filter(Boolean);
    el.querySelector('[data-out]').innerHTML = `<p class="tokens">${segs.map(([t, s]) => `<span class="tk ${train(t) ? 'on' : ''}">${s.replace(/</g, '&lt;')}</span>`).join(' ')}</p>` +
      `<p class="cnote">${tr} of ${tot} tokens carry the loss (${pc(tr / tot, 0)}).</p>` + (warn.length ? warn.map(w => `<p class="cverdict bad">${w}</p>`).join('') : '<p class="cverdict good">Assistant content plus its end-of-turn token: the standard mask.</p>');
  };
  el.oninput = draw; draw();
} };

W.frontier = { title: 'Frontier: DFS, BFS, best-first', mount(el) {
  const kids = { A: ['B', 'C'], B: ['D', 'E'], C: ['F', 'G'] }, val = { A: 0, B: 0.4, C: 0.7, D: 0.2, E: 0.5, F: 0.9, G: 0.3 };
  el.innerHTML = `<div class="cin"><label>order <select data-m><option value="dfs">DFS (stack)</option><option value="bfs">BFS (queue)</option><option value="best">best-first (value)</option></select></label><button class="cbtn" data-step>Expand next</button><button class="cbtn" data-reset>Reset</button></div><div data-out></div>`;
  let fr, seen;
  const reset = () => { fr = ['A']; seen = []; draw(); };
  const step = () => {
    if (!fr.length) return;
    const m = el.querySelector('[data-m]').value;
    let n;
    if (m === 'dfs') n = fr.pop(); else if (m === 'bfs') n = fr.shift();
    else { fr.sort((a, b) => val[a] - val[b]); n = fr.pop(); }
    seen.push(n);
    const ch = kids[n] || [];
    fr.push(...(m === 'dfs' ? [...ch].reverse() : ch));
    draw();
  };
  const draw = () => {
    el.querySelector('[data-out]').innerHTML = `<pre class="tree">        A
      /   \\
     B     C        values: B .4  C .7
    / \\   / \\               D .2  E .5
   D   E F   G              F .9  G .3</pre>` +
      tbl([row('visited', seen.join(' → ') || '—'), row('frontier', fr.join(', ') || 'empty')]);
  };
  el.querySelector('[data-step]').onclick = step; el.querySelector('[data-reset]').onclick = reset;
  el.querySelector('[data-m]').onchange = reset; reset();
} };

/* ---------- What-if: which defenses stop which incidents ---------- */
W.whatif = { title: 'What if these defenses were in place?', mount(el) {
  const D = { approval: 'Approval in the harness', token: 'Scoped, short-lived tokens', egress: 'Default-deny egress', state: 'Isolated state per run', gate: 'Pre-execution gate', training: 'Safety training + misuse monitoring' };
  const I = [['OpenClaw inbox', 'deleted emails after "stop"', ['approval', 'gate']], ['PocketOS', 'staging fix deleted production', ['token', 'gate']],
    ['EchoLeak', 'email exfiltrated private docs', ['egress']], ['Cline', 'poisoned cache → npm publish', ['state', 'token']], ['Gambit', 'agents stole card data', ['training']]];
  el.innerHTML = `<div class="cin chk">${Object.entries(D).map(([k, v]) => `<label><input type="checkbox" data-d="${k}"> ${v}</label>`).join('')}</div><div data-out></div>`;
  const draw = () => {
    const on = new Set([...el.querySelectorAll('[data-d]:checked')].map(i => i.dataset.d));
    const rows = I.map(([n, what, stop]) => { const by = stop.filter(s => on.has(s)); return `<tr class="${by.length ? 'win' : 'lose'}"><td>${n}</td><td>${what}</td><td>${by.length ? 'Stopped by ' + by.map(s => D[s].toLowerCase()).join(', ') : 'Happens'}</td></tr>`; });
    const n = I.filter(([, , s]) => s.some(x => on.has(x))).length;
    el.querySelector('[data-out]').innerHTML = `<table class="cout">${rows.join('')}</table><p class="cnote">${n} of ${I.length} incidents stopped. None of these rely on the model choosing well.</p>`;
  };
  el.oninput = draw; draw();
} };

// Normal tail via erfc (Abramowitz–Stegun 7.1.26, error < 1.5e-7): enough for the two test widgets below.
const erfc = x => { const t = 1 / (1 + 0.3275911 * x); return ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x); };
Object.assign(W, {
  vote: { title: 'Does majority vote find the right answer?', inputs: [['p0', 'share of samples that are correct', 0.05, 0.9, 0.01, 0.4], ['p1', 'share giving the most popular wrong answer', 0, 0.9, 0.01, 0.2], ['n', 'votes N', 1, 99, 2, 9]],
    out: ({ p0, p1, n }) => { p1 = Math.min(p1, 1 - p0); const rest = (1 - p0 - p1) / 3, cum = [p0, p0 + p1, p0 + p1 + rest, p0 + p1 + 2 * rest];
      let h = 12345; const rnd = () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      let win = 0; const T = 4000;
      for (let t = 0; t < T; t++) { const c = [0, 0, 0, 0, 0]; for (let i = 0; i < n; i++) { const u = rnd(); c[u < cum[0] ? 0 : u < cum[1] ? 1 : u < cum[2] ? 2 : u < cum[3] ? 3 : 4]++; }
        const m = Math.max(...c), tied = c.filter(x => x === m).length; if (c[0] === m) win += 1 / tied; }
      return tbl([row('one sample', pc(p0), bar(p0)), row(`plurality of ${n}`, pc(win / T), bar(win / T, 'res'))]) +
        verdict(p0 > Math.max(p1, rest), 'The correct answer is the most common one, so more votes converge on it. The closer the top wrong answer, the slower.', 'A wrong answer is at least as common as the right one: more votes make the result worse, not better.') +
        `<p class="cnote">Simulated over ${T.toLocaleString('en-US')} rounds; the remaining ${pc(Math.max(0, 1 - p0 - p1), 0)} of samples scatter over three other wrong answers.</p>`; } },
  spend: { title: 'More samples, or a better verifier?', inputs: [['p', 'generator success p', 0.01, 0.99, 0.01, 0.3], ['q', 'accepts correct (q)', 0.5, 1, 0.01, 0.85], ['r', 'accepts wrong (r)', 0, 0.5, 0.01, 0.15], ['k', 'attempt cap k', 1, 100, 1, 4]],
    out: ({ p, q, r, k }) => { const a = p * q + (1 - p) * r, cov = 1 - (1 - p) ** k, Pk = a ? p * q / a * (1 - (1 - a) ** k) + (1 - a) ** (k - 1) * p * (1 - q) : p, lim = a ? p * q / a : p, att = a ? (1 - (1 - a) ** k) / a : k;
      return tbl([row('pass@k (oracle)', pc(cov), bar(cov, 'res')), row('selected accuracy', pc(Pk), bar(Pk, 'hs')), row('ceiling (precision)', pc(lim), bar(lim)), row('selector debt', pc(cov - Pk)), row('expected attempts', fx(att, 2))]) +
        verdict(lim - Pk > 0.03, `Still ${pc(lim - Pk)} below the ceiling: a larger cap helps, and early stopping keeps the cost near ${fx(a ? 1 / a : k, 1)} attempts.`, 'Already at the ceiling: more samples buy nothing. Lower r (the false-positive rate) to move it.'); } },
  treecost: { title: 'Whole attempts or step-by-step search?', inputs: [['L', 'steps in the task', 1, 30, 1, 8], ['p', 'policy right per step', 0.3, 0.99, 0.01, 0.75], ['c', 'step checker accuracy', 0.5, 1, 0.01, 1]],
    out: ({ L, p, c }) => { const whole = p ** L, bon = L / whole, acc = p * c / (p * c + (1 - p) * (1 - c)), per = 1 / (p * c + (1 - p) * (1 - c)), tree = L * per, ok = acc ** L;
      return tbl([row('one whole attempt succeeds', pc(whole), bar(whole, 'hot')), row('best-of-N: step calls per success', int(bon)), row('checked search: step calls', int(tree)), row('checked search: final answer right', pc(ok), bar(ok, 'res'))]) +
        `<p class="cnote">Retrying each step until the checker accepts it costs about ${fx(bon / tree, 1)}× fewer calls here. A noisy checker accepts wrong steps, and those errors compound over ${L} steps.</p>`; } },
  makespan: { title: 'How much can parallel workers save?', inputs: [['W', 'total work (s)', 10, 2000, 5, 120], ['S', 'critical path (s)', 5, 2000, 5, 90], ['P', 'workers', 1, 32, 1, 4], ['c', 'coordination (s)', 0, 300, 1, 25]],
    out: ({ W, S, P, c }) => { S = Math.min(S, W); const lo = Math.max(W / P, S) + c, hi = W / P + S + c;
      return tbl([row('serial', fx(W, 0) + ' s'), row('best possible makespan', fx(lo, 0) + ' s', bar(lo / W, 'res')), row('greedy scheduler, at worst', fx(hi, 0) + ' s', bar(hi / W, 'hs')), row('best speed-up', fx(W / lo, 2) + '×')]) +
        verdict(S / W <= 0.5 && lo < W, 'The task graph is wide: workers shorten the run.', lo >= W ? 'Slower than one agent: coordination costs more than parallelism saves.' : `The critical path is ${pc(S / W, 0)} of the work, so extra workers mostly add cost.`); } },
  paired: { title: 'Is the gap real? A paired test', inputs: [['b', 'tasks only A solves', 0, 300, 1, 30], ['c', 'tasks only B solves', 0, 300, 1, 15], ['n', 'tasks n', 10, 5000, 10, 500]],
    out: ({ b, c, n }) => { const chi = b + c ? (b - c) ** 2 / (b + c) : 0, pv = erfc(Math.sqrt(chi / 2));
      return tbl([row('gap', pc((b - c) / n)), row('McNemar χ²', fx(chi, 2)), row('p-value', fx(pv, 3), bar(1 - pv, pv < 0.05 ? 'res' : 'hot'))]) +
        verdict(pv < 0.05, 'Unlikely to be noise at the 5% level.', 'Could easily be noise: only the tasks where the agents disagree carry information.'); } },
  ztest: { title: 'Two success rates: is the difference real?', inputs: [['x1', 'successes, group 1', 0, 2000, 1, 132], ['n1', 'runs, group 1', 1, 2000, 1, 265], ['x2', 'successes, group 2', 0, 2000, 1, 69], ['n2', 'runs, group 2', 1, 2000, 1, 219]],
    out: ({ x1, n1, x2, n2 }) => { x1 = Math.min(x1, n1); x2 = Math.min(x2, n2); const p1 = x1 / n1, p2 = x2 / n2, ph = (x1 + x2) / (n1 + n2), se = Math.sqrt(ph * (1 - ph) * (1 / n1 + 1 / n2)), z = se ? (p1 - p2) / se : 0, pv = erfc(Math.abs(z) / Math.SQRT2);
      return tbl([row('rates', `${pc(p1)} vs ${pc(p2)}`), row('standard error', fx(se, 3)), row('z', fx(z, 2)), row('two-sided p', pv < 0.001 ? '< 0.001' : fx(pv, 3))]) +
        `<p class="cnote">The test assumes independent runs. Repeated rollouts of the same task are correlated, so the real evidence is weaker than z suggests.</p>`; } },
  cachecost: { title: 'What does prompt caching save?', inputs: [['P', 'fixed prefix P (tokens)', 500, 50000, 500, 6000], ['d', 'new tokens per call Δ', 100, 20000, 100, 5000], ['T', 'calls T', 1, 200, 1, 40], ['price', 'input $ per 1M tokens', 0.1, 30, 0.1, 5], ['ratio', 'cached price ÷ regular', 0.02, 1, 0.01, 0.1]],
    out: ({ P, d, T, price, ratio }) => { let full = 0, cached = 0; for (let t = 1; t <= T; t++) { const old = t === 1 ? 0 : P + (t - 2) * d, fresh = t === 1 ? P : d; full += old + fresh; cached += old * ratio + fresh; }
      return tbl([row('input tokens read', int(full)), row('cost without caching', '$' + fx(full * price / 1e6, 2), bar(1, 'hot')), row('cost with an append-only cache', '$' + fx(cached * price / 1e6, 2), bar(cached / full, 'res')), row('saving', pc(1 - cached / full))]) +
        `<p class="cnote">Assumes every call extends the previous prompt exactly. One edit near the start invalidates everything after it, and writes may carry a small premium.</p>`; } },
  cuacost: { title: 'Prefill tokens of a computer-use run', inputs: [['N', 'steps N', 5, 1000, 5, 300], ['S', 'fixed prefix S', 500, 20000, 500, 5000], ['I', 'tokens per screenshot I', 200, 5000, 100, 1200], ['k', 'screenshots kept k', 1, 50, 1, 10], ['h', 'text per past step h', 20, 2000, 10, 150]],
    out: ({ N, S, I, k, h }) => { const win = N * S + N * Math.min(k, N) * I + h * N * N / 2, all = N * S + I * N * (N + 1) / 2 + h * N * N / 2;
      return tbl([row(`window of ${k} screenshots`, fx(win / 1e6, 2) + 'M', bar(win / all, 'res')), row('keep every screenshot', fx(all / 1e6, 2) + 'M', bar(1, 'hot')), row('saved by the window', pc(1 - win / all))]); } },
  sidefx: { title: 'Will search trigger a real side effect?', inputs: [['q', 'share of expansions that change state', 0.01, 0.5, 0.01, 0.1], ['n', 'expansions', 1, 200, 1, 20]],
    out: ({ q, n }) => { const any = 1 - (1 - q) ** n;
      return tbl([row('at least one state change', pc(any), bar(any, 'hot')), row('expected state changes', fx(n * q, 1))]) +
        `<p class="cnote">Each one may be an order placed or a message sent that Back cannot undo. Search over read-only actions, and run the one state-changing action once, after the search.</p>`; } },
  teamk: { title: 'Two attempts that fail together', inputs: [['p', 'single-agent success p', 0.05, 0.95, 0.01, 0.53], ['rho', 'correlation of failures ρ', 0, 1, 0.01, 0.6]],
    out: ({ p, rho }) => { const ind = 1 - (1 - p) ** 2, corr = ind - rho * p * (1 - p);
      return tbl([row('one agent', pc(p), bar(p)), row('two, independent', pc(ind), bar(ind, 'res')), row('two, correlated', pc(corr), bar(corr, 'hs'))]) +
        `<p class="cnote">At ρ = 1 the second attempt adds nothing. A team that communicates must beat the independent number to justify itself.</p>`; } },
});

window.CALCS = W;
window.CALC_STEPS = {
  l01: { Cost: 'ragcost', Evidence: 'passk', Compound: 'compound' },
  t07: { Cost: 'cuacost', Irreversible: 'sidefx', Imagine: 'compound' },
  t05: { Breadth: 'passk', 'team@k': 'teamk' },
  t02: { 'Base rate': 'alert' },
  l05: { Horizon: 'compound' },
  t03: { Prices: 'cachecost' },
  t01: { Growth: 'ragcost', Cache: 'cachecost', Compound: 'compound' },
  l03: { Growth: 'ragcost', 'KV size': 'kv', Cache: 'cachecost' },
  l08: { Mask: 'mask', Compounding: 'onpath', 'Hand off': 'degenerate' },
  l09: { 'The game': 'numbersearch', Bandit: 'bandit', GRPO: 'grpo', Degenerate: 'degenerate' },
  l11: { 'TD + GAE': 'gae', Explodes: 'seqratio', Clip: 'ppo', 'Dead groups': 'degenerate' },
  l12: { 'KV cache': 'kv' },
  l13: { Threats: 'whatif', Alerts: 'alert' },
  l17: { Horizon: 'horizon' },
  l18: { 'Team@k': 'passk' },
  l20: { 'pass@k': 'passk', Cap: 'verifier', Vote: 'vote', Budget: 'spend' },
  l21: { Frontier: 'frontier', PUCT: 'puct', Partial: 'treecost', 'Side effects': 'sidefx', Horizon: 'compound', Schedule: 'makespan' },
  l22: { 'Rung 4': 'passk', Scale: 'rare', Reliability: 'passk' },
  t08: { BM25: 'bm25', 'O(T²)': 'ragcost' },
  t09: { Calibrate: 'kappa', 'pass@k': 'passk', 'Error bars': 'ci', 'Sample size': 'samplesize', 'pass^k': 'passk', Paired: 'paired' },
  t10: { LoRA: 'lora', DAgger: 'onpath' },
  t11: { Baseline: 'bandit', 'Dead groups': 'degenerate', GRPO: 'grpo', 'Clip cases': 'ppo', Sequences: 'seqratio' },
  t12: { Sparse: 'degenerate' },
  t13: { 'Crash cost': 'checkpoint', Retries: 'retries', Rare: 'rare', Alerts: 'alert', 'z-test': 'ztest' },
  t14: { Precision: 'alert', Redesign: 'whatif' },
  t16: { 'pass@k': 'passk', Ceiling: 'verifier', PUCT: 'puct', Vote: 'vote', Tree: 'treecost', 'Side effects': 'sidefx', Imagine: 'compound', Split: 'makespan', 'Next 10×': 'spend' },
  t15: { Horizon: 'horizon', Compound: 'compound', 'Judge flip': 'judge', 'Watch?': 'watch', Gate: 'alert', Cost: 'cost', Autonomy: 'wilson' },
};

// Render the widget(s) for a step into the panel. Inputs are range sliders paired with a number box.
window.mountCalcs = (root, lessonId, short) => {
  const name = window.CALC_STEPS[lessonId]?.[short], w = name && W[name];
  if (!w) return;
  const box = document.createElement('section');
  box.className = 'calc'; box.setAttribute('aria-label', 'Try it: ' + w.title);
  box.innerHTML = `<h3 class="calc-h">${icon('sliders')}Try it: ${w.title}</h3><div class="calc-body"></div>`;
  root.append(box);
  const body = box.querySelector('.calc-body');
  if (w.mount) return w.mount(body);
  body.innerHTML = `<div class="cin">${w.inputs.map(([k, label, min, max, step, v]) => min === null
    ? `<label class="wide">${label}<input type="text" data-k="${k}" value="${v}"></label>`
    : `<label>${label}<span class="pair"><input type="range" min="${min}" max="${max}" step="${step}" value="${v}" data-k="${k}" aria-label="${label}"><input type="number" min="${min}" max="${max}" step="${step}" value="${v}" data-n="${k}" aria-label="${label} value"></span></label>`).join('')}</div><div class="cres" aria-live="polite"></div>`;
  const calc = () => {
    const v = {};
    for (const i of body.querySelectorAll('[data-k]')) v[i.dataset.k] = i.type === 'text' ? i.value : +i.value;
    body.querySelector('.cres').innerHTML = w.out(v);
  };
  body.addEventListener('input', e => {
    const t = e.target, k = t.dataset.k || t.dataset.n;
    if (t.dataset.n) { const r = body.querySelector(`[data-k="${k}"]`); if (t.value !== '') r.value = t.value; }
    else if (t.type === 'range') body.querySelector(`[data-n="${k}"]`).value = t.value;
    calc();
    // mirror the headline results into the strip above the diagram
    const rows = [...body.querySelectorAll('.cres .cout tr')].map(tr => [tr.children[0]?.textContent, tr.children[1]?.textContent]).filter(r => r[0] && r[1]);
    if (rows.length) window.liveMetrics?.(rows.slice(0, 4));
  });
  calc();
};
})();

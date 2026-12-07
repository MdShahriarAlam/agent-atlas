// Study features around the lessons: review, flashcards, exam, learning paths, concept map, text view,
// notes, progress backup, shareable results, cross-lesson links, keyboard help and offline support.
// Loaded before app.js; functions read app.js globals (L, $, esc, cur, ...) only when called.
(() => {
const S = {
  get: (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } },
  set: (k, v) => localStorage.setItem(k, JSON.stringify(v)),
};
const DAY = 864e5, GAPS = [0, 1, 3, 7, 21, 60]; // days until the next review, by box
const strip = h => String(h || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const byId = id => L.find(l => l.id === id);
const doneSet = () => new Set(S.get('atlas-done', []));
const download = (name, text, type) => {
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([text], { type })), download: name });
  a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
};

/* ---------- Spaced repetition of missed quiz questions ---------- */
window.recordAnswer = (lid, k, ok) => {
  const s = S.get('atlas-srs', {}), id = `${lid}:${k}`, e = s[id];
  if (!ok) s[id] = { box: 0, due: Date.now(), miss: (e?.miss || 0) + 1 };
  else if (e) { e.box = Math.min(e.box + 1, GAPS.length - 1); e.due = Date.now() + GAPS[e.box] * DAY; }
  else return; // questions answered right first time never enter the queue
  S.set('atlas-srs', s);
};
const due = () => Object.entries(S.get('atlas-srs', {})).filter(([, e]) => e.due <= Date.now()).map(([id]) => id);
const qOf = id => { const [lid, k] = id.split(':'); const l = byId(lid); return l?.quiz?.[+k] && { l, q: l.quiz[+k], k: +k }; };

/* ---------- Learning paths ---------- */
const PATHS = [
  ['Agent foundations', 'The loop, tools, context and memory.', ['l01', 't01', 'l02', 't02', 'l03', 't03', 'l04', 't04']],
  ['Planning, search and multi-agent', 'Decompose, search, delegate.', ['l05', 't05', 'l20', 'l21', 't16', 'l18']],
  ['Coding and computer-use agents', 'Repositories, GUIs and the SDKs that run them.', ['l06', 't06', 'l07', 't07', 'l14']],
  ['Training agents: SFT and RL', 'From recorded runs to policy gradients and the systems behind them.', ['l08', 't10', 'l09', 't11', 'l11', 't12', 'l12']],
  ['Deep research and retrieval', 'Search, citations and synthesis.', ['l10', 't08']],
  ['Evaluation and trust', 'Measuring agents and deciding how much to rely on them.', ['t09', 'l22', 'l17']],
  ['Safety and operations', 'Sandboxes, credentials, workflows and monitoring.', ['l13', 't14', 'l15', 't13']],
  ['Agents and people', 'Collaboration, real work and the arithmetic of delegating.', ['l17', 'l19', 't15', 'l18']],
];

/* ---------- Page shell ---------- */
const ui = {}; // per-page transient state
const back = () => cur ? `#/${cur.lesson.id}/${cur.i + 1}` : `#/${L[0].id}/1`;
const page = (title, body, sub = '') => {
  $('page').innerHTML = `<div class="page-inner"><a class="back" href="${back()}">← Back to lessons</a><h1>${title}</h1>${sub ? `<p class="summary">${sub}</p>` : ''}${body}</div>`;
  document.title = `${strip(title)} · AI Agents`;
};
// Options are stored with the answer mostly in slot B, so show them in a fixed per-question shuffled order.
window.qOrder = q => {
  let h = 2166136261; for (const ch of q.q) h = Math.imul(h ^ ch.charCodeAt(0), 16777619); // FNV-1a seed
  const rnd = () => { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; // mulberry32
  const idx = q.options.map((_, k) => k);
  for (let i = idx.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]]; }
  return idx;
};
const optHTML = (q, pick) => `<div class="options">${window.qOrder(q).map((k, pos) =>
  `<button data-popt="${k}" class="opt${pick !== undefined && k === q.answer ? ' right' : ''}${pick !== undefined && k === pick && k !== q.answer ? ' wrong' : ''}"${pick !== undefined ? ' disabled' : ''}><b>${'ABCD'[pos]}</b><span>${q.options[k]}</span></button>`).join('')}</div>` +
  (pick !== undefined ? `<div class="key ${pick === q.answer ? 'good' : 'bad'}"><span class="key-icon">${pick === q.answer ? '✓' : '✗'}</span><div><strong>${pick === q.answer ? 'Correct' : 'Not quite'}</strong><p>${q.why}</p></div></div>` : '');

const P = {};
P.review = () => {
  const st = ui.review ||= { ids: shuffle(due()), i: 0, picks: [] };
  const all = Object.keys(S.get('atlas-srs', {}));
  if (!st.ids.length) {
    const next = Object.values(S.get('atlas-srs', {})).map(e => e.due).filter(d => d > Date.now()).sort()[0];
    return page('Review', `<div class="card-box"><p>Nothing due right now.</p><p class="cnote">${all.length} question${all.length === 1 ? '' : 's'} in your review queue. ${next ? `Next one is due ${new Date(next).toLocaleDateString()}.` : 'Miss a quiz question and it will come back here.'}</p>${all.length ? '<div class="btns"><button class="primary" data-act="practise">Practise all anyway</button></div>' : ''}</div>`,
      'Quiz questions you missed come back after 1, 3, 7, 21 and 60 days.');
  }
  if (st.i >= st.ids.length) {
    const ok = st.picks.filter((p, i) => p === qOf(st.ids[i]).q.answer).length;
    ui.review = null;
    return page('Review', `<div class="card-box"><h2>${ok} / ${st.ids.length} right</h2><p class="cnote">Right answers move to a longer gap; misses come back tomorrow.</p><div class="btns"><a class="primary" href="#/paths">Choose what to study next</a></div></div>`);
  }
  const { l, q } = qOf(st.ids[st.i]);
  page('Review', `<div class="card-box"><p class="step-no">${st.i + 1} / ${st.ids.length} · <a href="#/${l.id}/1">${l.code} ${esc(l.title)}</a></p><h2 class="quiz-q">${q.q}</h2>${optHTML(q, st.picks[st.i])}${st.picks[st.i] !== undefined ? '<div class="btns"><button class="primary" data-act="rnext">Next →</button></div>' : ''}</div>`);
};
P.exam = () => {
  const st = ui.exam;
  if (!st) {
    return page('Final exam', `<div class="card-box"><label class="row">Questions <select data-ex="n"><option>10</option><option selected>20</option><option>40</option></select></label>
      <label class="row">Scope <select data-ex="scope"><option value="all">Whole course</option>${PATHS.map(([t], i) => `<option value="${i}">${esc(t)}</option>`).join('')}</select></label>
      <div class="btns"><button class="primary" data-act="exstart">Start</button></div></div>`, 'Questions drawn at random from every quiz in scope. Misses join your review queue.');
  }
  if (st.i >= st.qs.length) {
    const by = {};
    st.qs.forEach(([lid, k], i) => { const r = by[lid] ||= [0, 0]; r[1]++; if (st.picks[i] === byId(lid).quiz[k].answer) r[0]++; });
    const score = Object.values(by).reduce((a, r) => a + r[0], 0);
    return page('Final exam: results', `<div class="card-box"><h2>${score} / ${st.qs.length} (${Math.round(score / st.qs.length * 100)}%)</h2>
      <table class="cout"><tr><th>Lesson</th><th>Score</th><th></th></tr>${Object.entries(by).sort((a, b) => a[1][0] / a[1][1] - b[1][0] / b[1][1]).map(([lid, [ok, n]]) =>
        `<tr class="${ok === n ? 'win' : 'lose'}"><td><a href="#/${lid}/1">${byId(lid).code} ${esc(byId(lid).title)}</a></td><td>${ok} / ${n}</td><td>${ok < n ? `<a href="#/text/${lid}">revise</a>` : ''}</td></tr>`).join('')}</table>
      <div class="btns"><button data-act="exagain">New exam</button><a class="primary" href="#/review">Review misses</a></div></div>`);
  }
  const [lid, k] = st.qs[st.i], l = byId(lid), q = l.quiz[k];
  page('Final exam', `<div class="card-box"><p class="step-no">${st.i + 1} / ${st.qs.length} · ${l.code}</p><h2 class="quiz-q">${q.q}</h2>${optHTML(q, st.picks[st.i])}${st.picks[st.i] !== undefined ? `<div class="btns"><button class="primary" data-act="exnext">${st.i + 1 < st.qs.length ? 'Next →' : 'See results →'}</button></div>` : ''}</div>`);
};
P.flash = deck => {
  deck ||= 'all';
  const st = ui.flash?.deck === deck ? ui.flash : (ui.flash = { deck, i: 0, flip: false, cards: shuffle((deck === 'all' ? L : [byId(deck)].filter(Boolean)).flatMap(l => [
    ...Object.entries(l.glossary || {}).map(([t, d]) => [l.code, t, d]),
    ...l.steps.filter(s => s.key).map(s => [l.code, s.title, strip(s.key)]),
  ])) });
  const c = st.cards[st.i];
  page('Flashcards', `<label class="row">Deck <select data-act="deck"><option value="all">All lessons (${L.length})</option>${L.map(l => `<option value="${l.id}"${l.id === deck ? ' selected' : ''}>${l.code} ${esc(l.title)}</option>`).join('')}</select></label>
    ${c ? `<button class="flash${st.flip ? ' flipped' : ''}" data-act="flip" aria-label="Flip card"><small>${c[0]} · ${st.flip ? 'answer' : 'prompt'}</small><span>${esc(st.flip ? c[2] : c[1])}</span></button>
    <div class="btns"><button data-act="fprev">← Prev</button><button class="primary" data-act="flip">${st.flip ? 'Show prompt' : 'Show answer'} <kbd>Space</kbd></button><button data-act="fnext">Next →</button></div>
    <p class="cnote">${st.i + 1} / ${st.cards.length} · glossary terms and key ideas · <kbd>←</kbd><kbd>→</kbd> to move</p>` : '<p>No cards in this deck.</p>'}`);
};
P.paths = () => {
  const d = doneSet();
  page('Learning paths', `<div class="paths">${PATHS.map(([t, sub, ids]) => {
    const n = ids.filter(id => d.has(id)).length, next = ids.find(id => !d.has(id)) || ids[0];
    return `<section class="card-box path"><h2>${esc(t)}</h2><p class="cnote">${esc(sub)}</p><div class="bar"><i style="width:${n / ids.length * 100}%"></i></div><p class="cnote">${n} / ${ids.length} done</p>
      <ol>${ids.map(id => { const l = byId(id); return `<li class="${d.has(id) ? 'got' : ''}"><a href="#/${id}/1"><b>${l.code}</b> ${esc(l.title)}</a></li>`; }).join('')}</ol>
      <div class="btns"><a class="primary" href="#/${next}/1">${n ? 'Continue' : 'Start'}: ${byId(next).code}</a></div></section>`;
  }).join('')}</div>`, 'Ordered tracks through the course. A lesson counts as done once you reach its last step.');
};
P.map = () => {
  const G = mapGraph(), d = doneSet();
  const edges = G.edges.map(([a, b, w, terms]) => `<line x1="${G.pos[a][0]}" y1="${G.pos[a][1]}" x2="${G.pos[b][0]}" y2="${G.pos[b][1]}" stroke-width="${Math.min(1 + w * 0.6, 4)}" data-a="${a}" data-b="${b}"><title>${esc(L[a].code)} – ${esc(L[b].code)}: ${esc(terms.slice(0, 6).join(', '))}</title></line>`).join('');
  const nodes = L.map((l, i) => `<a href="#/${l.id}/1" class="mnode ${l.track === 'Lectures' ? 'm-lec' : 'm-top'}${d.has(l.id) ? ' done' : ''}" data-i="${i}" aria-label="${l.code} ${esc(l.title)}"><circle cx="${G.pos[i][0]}" cy="${G.pos[i][1]}" r="17"/><text x="${G.pos[i][0]}" y="${G.pos[i][1] + 4}">${l.code}</text><title>${l.code} · ${esc(l.title)}</title></a>`).join('');
  page('Concept map', `<div class="map-wrap"><svg class="cmap" viewBox="0 0 900 620" role="img" aria-label="Lessons linked by shared concepts"><g class="medges">${edges}</g>${nodes}</svg>
    <p class="cnote"><span class="lg m-lec"></span> lecture <span class="lg m-top"></span> topic <span class="lg m-done"></span> done · hover a line to see the shared terms, a circle to light up its neighbours, click to open the lesson.</p></div>`,
    'Lessons are linked when they share glossary terms or mention each other\'s key terms.');
  const svgEl = $('page').querySelector('.cmap');
  svgEl.addEventListener('mouseover', e => { const n = e.target.closest('.mnode'); if (!n) return; const i = n.dataset.i;
    svgEl.classList.add('focus'); svgEl.querySelectorAll('line').forEach(x => x.classList.toggle('hl', x.dataset.a === i || x.dataset.b === i)); });
  svgEl.addEventListener('mouseout', () => { svgEl.classList.remove('focus'); svgEl.querySelectorAll('line.hl').forEach(x => x.classList.remove('hl')); });
};
let graph;
function mapGraph() {
  if (graph) return graph;
  const norm = t => t.toLowerCase().replace(/\s*\(.*\)/, '').trim();
  const T = L.map(l => new Set(Object.keys(l.glossary || {}).map(norm)));
  const txt = L.map(l => l.steps.map(s => strip(s.text) + ' ' + strip(s.key)).join(' ').toLowerCase());
  const cand = [];
  for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) {
    const shared = [...T[i]].filter(x => T[j].has(x));
    const ment = [...T[i]].filter(t => t.length > 3 && txt[j].includes(t)).concat([...T[j]].filter(t => t.length > 3 && txt[i].includes(t)));
    const w = shared.length + Math.floor(ment.length / 3);
    if (w) cand.push([i, j, w, [...new Set([...shared, ...ment])]]);
  }
  // keep each lesson's four strongest links so the map stays readable
  const keep = new Set();
  L.forEach((_, i) => cand.filter(e => e[0] === i || e[1] === i).sort((a, b) => b[2] - a[2]).slice(0, 4).forEach(e => keep.add(e)));
  const edges = [...keep];
  // simple force layout, deterministic start on a circle in course order
  const n = L.length, pos = L.map((_, i) => [Math.cos(i / n * 2 * Math.PI) * 250, Math.sin(i / n * 2 * Math.PI) * 220]);
  for (let it = 0; it < 400; it++) {
    const F = pos.map(() => [0, 0]), cool = 1 - it / 400;
    for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
      const dx = pos[a][0] - pos[b][0], dy = pos[a][1] - pos[b][1], d2 = dx * dx + dy * dy + 0.01, f = 4000 / d2;
      F[a][0] += dx * f; F[a][1] += dy * f; F[b][0] -= dx * f; F[b][1] -= dy * f;
    }
    for (const [a, b, w] of edges) {
      const dx = pos[b][0] - pos[a][0], dy = pos[b][1] - pos[a][1], f = 0.004 * Math.min(w, 4);
      F[a][0] += dx * f; F[a][1] += dy * f; F[b][0] -= dx * f; F[b][1] -= dy * f;
    }
    pos.forEach((p, i) => { p[0] += Math.max(-12, Math.min(12, F[i][0] - p[0] * 0.01)) * cool; p[1] += Math.max(-12, Math.min(12, F[i][1] - p[1] * 0.01)) * cool; });
  }
  const xs = pos.map(p => p[0]), ys = pos.map(p => p[1]), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const fit = pos.map(([x, y]) => [Math.round(40 + (x - x0) / (x1 - x0 || 1) * 820), Math.round(36 + (y - y0) / (y1 - y0 || 1) * 548)]);
  return graph = { edges, pos: fit };
}
P.text = id => {
  const l = byId(id) || L[0];
  page(`${l.code} · ${esc(l.title)}`, `<div class="text-tools"><button class="cbtn" onclick="print()">🖶 Print or save as PDF</button><a class="cbtn" href="#/${l.id}/1">Open the animated lesson</a></div>
    ${l.steps.map((s, i) => `<section class="tstep"><h2><span class="step-no">${i + 1}.</span> ${esc(s.title)} <span class="tag ${s.tag}">${s.tag}</span></h2>
      <div class="body">${s.text}</div>
      ${s.flows?.length ? `<ol class="tflows">${s.flows.map(fl => `<li>${esc(captionOf(l, fl))}</li>`).join('')}</ol>` : ''}
      ${s.key ? `<div class="key"><span class="key-icon">✦</span><div><strong>Key idea</strong><p>${s.key}</p></div></div>` : ''}
      ${s.deep ? `<div class="deep tdeep"><b>Deep dive</b>${s.deep}</div>` : ''}</section>`).join('')}
    ${Object.keys(l.glossary || {}).length ? `<section class="tstep"><h2>Glossary</h2><dl class="gloss">${Object.entries(l.glossary).map(([t, d]) => `<dt>${esc(t)}</dt><dd>${esc(d)}</dd>`).join('')}</dl></section>` : ''}
    ${l.quiz?.length ? `<section class="tstep"><h2>Quiz</h2><ol>${l.quiz.map(q => `<li><p>${q.q}</p><ol type="A">${window.qOrder(q).map(k => `<li>${q.options[k]}</li>`).join('')}</ol><details><summary>Answer</summary><p><b>${'ABCD'[window.qOrder(q).indexOf(q.answer)]}.</b> ${q.why}</p></details></li>`).join('')}</ol></section>` : ''}`,
    esc(l.summary));
  linkLessons([$('page')], l.code);
};
P.notes = () => {
  const N = S.get('atlas-notes', {}), keys = Object.keys(N).filter(k => N[k].trim());
  const groups = {};
  keys.forEach(k => { const [lid] = k.split('/'); (groups[lid] ||= []).push(k); });
  page('My notes', keys.length ? `<div class="text-tools"><button class="cbtn" data-act="mdexport">⬇ Download as Markdown</button></div>${Object.entries(groups).map(([lid, ks]) => {
    const l = byId(lid); if (!l) return '';
    return `<section class="card-box"><h2><a href="#/${lid}/1">${l.code} ${esc(l.title)}</a></h2>${ks.sort().map(k => { const s = k.split('/')[1];
      return `<div class="noteitem"><a href="#/${lid}/${s === 'explain' ? l.steps.length : s}">${s === 'explain' ? 'Explain it back' : `Step ${s}: ${esc(l.steps[s - 1]?.title || '')}`}</a><p>${esc(N[k]).replace(/\n/g, '<br>')}</p></div>`; }).join('')}</section>`;
  }).join('')}` : '<div class="card-box"><p>No notes yet. Open any lesson step and use <b>✎ My note</b> under the explanation.</p></div>', 'Notes are saved in this browser. Back them up from Progress.');
};
P.progress = () => {
  const d = doneSet(), best = S.get('atlas-quiz', {}), srs = S.get('atlas-srs', {}), N = S.get('atlas-notes', {});
  const qs = Object.entries(best), pts = qs.reduce((a, [id, s]) => a + s, 0), max = qs.reduce((a, [id]) => a + (byId(id)?.quiz.length || 0), 0);
  page('Progress and backup', `<div class="stats"><div><b>${d.size} / ${L.length}</b><span>lessons done</span></div><div><b>${qs.length}</b><span>quizzes taken</span></div><div><b>${max ? Math.round(pts / max * 100) : 0}%</b><span>best quiz scores</span></div><div><b>${due().length} / ${Object.keys(srs).length}</b><span>reviews due</span></div><div><b>${Object.values(N).filter(x => x.trim()).length}</b><span>notes</span></div></div>
    <section class="card-box"><h2>Move your progress</h2><p class="cnote">Progress lives in this browser only. Export it to a file, then import it on another device.</p>
    <div class="btns"><button data-act="export">⬇ Export progress</button><label class="filebtn">⬆ Import progress<input type="file" accept="application/json,.json" data-act="import" hidden></label></div><p class="cnote" data-msg></p></section>
    <section class="card-box"><h2>Offline</h2><p class="cnote">Lessons you've opened already work offline once this site has loaded online. The course notes (about 5.7 MB) can be saved for offline reading too.</p>
    <div class="btns"><button data-act="offline">Save all notes for offline</button></div><p class="cnote" data-off></p></section>`);
};
P.result = arg => {
  const [lid, sc] = (arg || '').split('/'), l = byId(lid), [s, n] = (sc || '').split('-').map(Number);
  if (!l || !(n > 0)) return page('Result', '<p>This result link is incomplete.</p>');
  page('Quiz result', `<div class="card-box share"><p class="step-no">${l.track} · ${l.code}</p><h2>${esc(l.title)}</h2><p class="big">${Math.min(s, n)} / ${n}</p><p class="cnote">${esc(l.summary)}</p>
    <div class="btns"><a href="#/${l.id}/1">Take the lesson</a><a class="primary" href="#/${l.id}/quiz">Try the quiz →</a></div></div>`);
};

window.showPage = (name, arg) => { (P[name] || P.paths)(arg && decodeURIComponent(arg)); };

/* ---------- Page interactions ---------- */
document.addEventListener('click', e => {
  if (!document.body.classList.contains('page-mode')) return;
  const o = e.target.closest('[data-popt]'), a = e.target.closest('[data-act]');
  const name = location.hash.match(/^#\/(\w+)/)?.[1];
  if (o && !o.disabled) {
    const pick = +o.dataset.popt;
    if (name === 'review') { const st = ui.review, it = qOf(st.ids[st.i]); st.picks[st.i] = pick; window.recordAnswer(it.l.id, it.k, pick === it.q.answer); P.review(); }
    if (name === 'exam') { const st = ui.exam, [lid, k] = st.qs[st.i]; st.picks[st.i] = pick; window.recordAnswer(lid, k, pick === byId(lid).quiz[k].answer); P.exam(); }
    return;
  }
  if (!a || a.tagName === 'SELECT' || a.tagName === 'INPUT') return;
  const act = a.dataset.act;
  if (act === 'rnext') { ui.review.i++; P.review(); }
  if (act === 'practise') { ui.review = { ids: shuffle(Object.keys(S.get('atlas-srs', {}))), i: 0, picks: [] }; P.review(); }
  if (act === 'exstart') {
    const n = +$('page').querySelector('[data-ex="n"]').value, sc = $('page').querySelector('[data-ex="scope"]').value;
    const ids = sc === 'all' ? L.map(l => l.id) : PATHS[+sc][2];
    const pool = shuffle(ids.flatMap(id => byId(id).quiz.map((q, k) => [id, k])));
    ui.exam = { qs: pool.slice(0, n), i: 0, picks: [] }; P.exam();
  }
  if (act === 'exnext') { ui.exam.i++; P.exam(); }
  if (act === 'exagain') { ui.exam = null; P.exam(); }
  if (act === 'flip') { ui.flash.flip = !ui.flash.flip; P.flash(ui.flash.deck); }
  if (act === 'fnext' || act === 'fprev') { const st = ui.flash; st.i = (st.i + (act === 'fnext' ? 1 : -1) + st.cards.length) % st.cards.length; st.flip = false; P.flash(st.deck); }
  if (act === 'mdexport') {
    const N = S.get('atlas-notes', {});
    const md = L.map(l => { const ks = Object.keys(N).filter(k => k.startsWith(l.id + '/') && N[k].trim()).sort(); return ks.length ? `## ${l.code} ${l.title}\n\n` + ks.map(k => { const s = k.split('/')[1]; return `### ${s === 'explain' ? 'Explain it back' : `Step ${s}: ${l.steps[s - 1]?.title || ''}`}\n\n${N[k].trim()}\n`; }).join('\n') : ''; }).filter(Boolean).join('\n');
    download('ai-agents-notes.md', `# My notes: AI Agents\n\n${md}`, 'text/markdown');
  }
  if (act === 'export') {
    const data = { app: 'ai-agents', version: 1, exported: new Date().toISOString(), data: Object.fromEntries(['atlas-done', 'atlas-quiz', 'atlas-srs', 'atlas-notes'].map(k => [k, S.get(k, null)])) };
    download(`ai-agents-progress-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(data, null, 1), 'application/json');
  }
  if (act === 'offline') {
    const msg = $('page').querySelector('[data-off]');
    if (!navigator.serviceWorker?.controller) { msg.textContent = 'Offline support starts after the page has loaded once from the live site. Reload and try again.'; return; }
    let n = 0; msg.textContent = 'Saving…';
    Promise.all(window.NOTES.map(p => fetch(`notes/${p.split('/').map(encodeURIComponent).join('/')}.md`).then(() => { msg.textContent = `Saved ${++n} / ${window.NOTES.length} notes…`; }).catch(() => {})))
      .then(() => { msg.textContent = `Saved ${n} notes for offline reading.`; });
  }
});
document.addEventListener('change', e => {
  if (!document.body.classList.contains('page-mode')) return;
  const t = e.target;
  if (t.dataset.act === 'deck') { ui.flash = null; location.hash = `#/flash/${t.value}`; }
  if (t.dataset.act === 'import' && t.files[0]) {
    const msg = $('page').querySelector('[data-msg]');
    t.files[0].text().then(txt => {
      const j = JSON.parse(txt);
      if (j.app !== 'ai-agents' || !j.data) throw new Error('not a progress file');
      // merge rather than overwrite: union of done lessons and notes, best of quiz scores
      const d = new Set([...S.get('atlas-done', []), ...(j.data['atlas-done'] || [])]); S.set('atlas-done', [...d]);
      const q = S.get('atlas-quiz', {}); for (const [k, v] of Object.entries(j.data['atlas-quiz'] || {})) q[k] = Math.max(q[k] ?? -1, v); S.set('atlas-quiz', q);
      S.set('atlas-srs', { ...(j.data['atlas-srs'] || {}), ...S.get('atlas-srs', {}) });
      S.set('atlas-notes', { ...(j.data['atlas-notes'] || {}), ...S.get('atlas-notes', {}) });
      msg.textContent = 'Imported and merged. Reloading…'; setTimeout(() => location.reload(), 700);
    }).catch(err => { msg.textContent = `Couldn't import: ${err.message}.`; });
  }
});
addEventListener('keydown', e => {
  if (e.key === '?' && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); help(); return; }
  if (!location.hash.startsWith('#/flash') || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName) || !ui.flash) return;
  if (e.key === ' ' && e.target.tagName !== 'BUTTON') { e.preventDefault(); ui.flash.flip = !ui.flash.flip; P.flash(ui.flash.deck); }
  if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') { const st = ui.flash; st.i = (st.i + (e.key === 'ArrowRight' ? 1 : -1) + st.cards.length) % st.cards.length; st.flip = false; P.flash(st.deck); }
});

/* ---------- Keyboard help ---------- */
function help() {
  let d = document.getElementById('help');
  if (!d) {
    d = Object.assign(document.createElement('dialog'), { id: 'help' });
    d.innerHTML = `<h2>Keyboard shortcuts</h2><table class="cout">${[['← →', 'previous / next step'], ['[ ]', 'previous / next message'], ['Space', 'pause or play (flip a flashcard)'], ['R', 'replay the step'], ['Tab', 'move through objects; Enter opens one'], ['Ctrl K', 'search'], ['Esc', 'close menus and panels'], ['?', 'this help']].map(([k, v]) => `<tr><th><kbd>${k}</kbd></th><td>${v}</td></tr>`).join('')}</table><form method="dialog"><div class="btns"><button class="primary">Close</button></div></form>`;
    document.body.append(d);
  }
  d.open ? d.close() : d.showModal();
}

/* ---------- Hooks called from app.js ---------- */
function linkLessons(roots, self) {
  const codes = new Map(L.map(l => [l.code, l.id]));
  for (const root of roots) {
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: n => n.parentElement.closest('a, code, .formula, button, h1') ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    const ns = []; while (w.nextNode()) ns.push(w.currentNode);
    for (let node of ns) {
      let m;
      while (node && (m = /\b([LT]\d{2})\b/.exec(node.data))) {
        const id = codes.get(m[1]), after = node.splitText(m.index);
        node = after.splitText(m[1].length);
        if (!id || m[1] === self) continue;
        const a = Object.assign(document.createElement('a'), { href: `#/${id}/1`, className: 'xref', title: byId(id).title });
        after.replaceWith(a); a.append(after);
      }
    }
  }
}
window.afterRender = (lesson, i) => {
  const panel = $('panel'), step = lesson.steps[i];
  panel.tabIndex = -1;
  const anchor = panel.querySelector('.note-link') || panel.querySelector('.panel-foot');
  const slot = document.createElement('div');
  anchor.before(slot);
  window.mountCalcs?.(slot, lesson.id, step.short);
  linkLessons(panel.querySelectorAll('.body, .key p, .deep > div'), lesson.code);
  const N = S.get('atlas-notes', {}), key = `${lesson.id}/${i + 1}`;
  const note = Object.assign(document.createElement('details'), { className: 'mynote', open: !!N[key] });
  note.innerHTML = `<summary>✎ My note${N[key] ? ' <small>saved</small>' : ''}</summary><textarea rows="3" placeholder="Write what you want to remember from this step…" aria-label="My note for this step">${esc(N[key] || '')}</textarea><a href="#/notes" class="cnote">All my notes →</a>`;
  note.querySelector('textarea').oninput = e => { const all = S.get('atlas-notes', {}); all[key] = e.target.value; S.set('atlas-notes', all); };
  anchor.before(note);
  $('chips').insertAdjacentHTML('beforeend', `<a class="chip text" href="#/text/${lesson.id}" title="All steps on one page, printable">≡ Text view</a>`);
};
window.quizExtras = (lesson, score, n) => {
  const pick = lesson.learn[Math.floor(Math.random() * lesson.learn.length)], step = lesson.steps[pick[1]];
  const N = S.get('atlas-notes', {}), key = `${lesson.id}/explain`;
  const url = `${location.origin}${location.pathname}#/result/${lesson.id}/${score}-${n}`;
  return `<section class="explain"><h3>Explain it back</h3><p>In a sentence or two, in your own words: <b>${esc(pick[0])}</b></p>
    <textarea rows="3" data-explain="${key}" aria-label="Your explanation">${esc(N[key] || '')}</textarea>
    <details><summary>Compare with the lesson</summary><div class="key"><span class="key-icon">✦</span><div><strong>${esc(step.title)}</strong><p>${step.key || strip(step.text).slice(0, 300)}</p></div></div></details></section>
    <p class="share-row"><button class="cbtn" data-share="${esc(url)}">🔗 Copy a link to this result</button> <a class="cbtn" href="#/flash/${lesson.id}">Flashcards</a>${score < n ? ' <a class="cbtn" href="#/review">Review misses</a>' : ''}</p>`;
};
document.addEventListener('input', e => {
  const k = e.target.dataset?.explain;
  if (k) { const all = S.get('atlas-notes', {}); all[k] = e.target.value; S.set('atlas-notes', all); }
});
document.addEventListener('click', e => {
  const b = e.target.closest('[data-share]');
  if (b) navigator.clipboard?.writeText(b.dataset.share).then(() => { b.textContent = '✓ Link copied'; }, () => prompt('Copy this link:', b.dataset.share));
});
window.drawerExtras = () => {
  const n = due().length;
  return `<details open class="study"><summary><span class="folder" aria-hidden="true"></span>Study<small></small></summary><ul>
    <li><a href="#/paths">🧭 Learning paths</a></li><li><a href="#/review">↻ Review${n ? ` <small class="due">${n} due</small>` : ''}</a></li>
    <li><a href="#/flash">🂠 Flashcards</a></li><li><a href="#/exam">✎ Final exam</a></li><li><a href="#/map">◎ Concept map</a></li>
    <li><a href="#/notes">✐ My notes</a></li><li><a href="#/progress">⇅ Progress and backup</a></li><li><a href="#" data-help>⌨ Shortcuts <kbd>?</kbd></a></li></ul></details>`;
};
document.addEventListener('click', e => { if (e.target.closest('[data-help]')) { e.preventDefault(); help(); } });
window.linkLessons = linkLessons;

/* ---------- Offline: service worker (skipped on localhost so development never serves stale files) ---------- */
if ('serviceWorker' in navigator && !/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => {});
})();

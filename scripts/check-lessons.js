#!/usr/bin/env node
// Validates every lesson file the same way app.js does at load time, plus a few things it can't:
// note headings exist, quizzes have 4 options and 8 questions, and calculator mappings point at real steps.
// Usage: node scripts/check-lessons.js   (exit code 1 on any problem)
const fs = require('fs'), vm = require('vm'), path = require('path');
const root = path.join(__dirname, '..');
const ctx = { window: {} }; vm.createContext(ctx);
const run = f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
run('notes/manifest.js');
for (const f of fs.readdirSync(path.join(root, 'lessons')).sort()) run('lessons/' + f);
run('calc.js');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let bad = 0;
const A = (ok, msg) => { if (!ok) { bad++; console.log('FAIL', msg); } };
const L = ctx.window.LESSONS;
A(new Set(L.map(l => l.id)).size === L.length, 'duplicate lesson ids');
for (const l of L) {
  A(html.includes(`lessons/${l.id}.js`), `${l.id}: not loaded by index.html`);
  l.steps.forEach((s, i) => {
    const at = `${l.id} step ${i + 1}`;
    const ids = [...(s.show || []), ...(s.hide || []), ...Object.keys(s.state || {}), ...Object.keys(s.callouts || {}), ...(s.flows || []).flatMap(f => f.slice(0, 2))];
    for (const id of ids) A(l.nodes[id] || l.zones?.[id], `${at}: unknown id "${id}"`);
    A(s.short, `${at}: no short label`);
    const shown = new Set();
    for (const t of l.steps.slice(0, i + 1)) { (t.show || []).forEach(x => shown.add(x)); (t.hide || []).forEach(x => shown.delete(x)); }
    for (const id of Object.keys(s.callouts || {})) A(l.nodes[id], `${at}: callout on a zone ("${id}") is never drawn`);
    for (const id of [...(s.flows || []).flatMap(f => f.slice(0, 2)), ...Object.keys(s.callouts || {})]) A(shown.has(id), `${at}: "${id}" used before it is shown`);
    for (const fl of s.flows || []) { A(['req', 'res', 'hs'].includes(fl[2]), `${at}: bad flow kind`); A(fl[4], `${at}: a message has no caption`); A(fl[0] !== fl[1], `${at}: a message goes from "${fl[0]}" to itself`); }
  });
  A(!l.noteSections || l.noteSections.length === l.steps.length, `${l.id}: noteSections ${l.noteSections?.length} vs ${l.steps.length} steps`);
  A(ctx.window.NOTES.includes(l.notePath), `${l.id}: notePath not in notes/manifest.js`);
  const md = fs.readFileSync(path.join(root, 'notes', l.notePath + '.md'), 'utf8').split(/\r?\n/);
  for (const h of new Set(l.noteSections || [])) A(md.some(x => /^#{2,4} /.test(x) && x.replace(/^#+ /, '').trim() === h), `${l.id}: heading "${h}" not in its note`);
  A(l.quiz?.length === 8, `${l.id}: ${l.quiz?.length} quiz questions (want 8)`);
  for (const q of l.quiz || []) A(q.options.length === 4 && q.options[q.answer] !== undefined && q.why, `${l.id}: bad quiz item "${q.q.slice(0, 50)}"`);
}
for (const [lid, m] of Object.entries(ctx.window.CALC_STEPS)) {
  const l = L.find(x => x.id === lid);
  A(l, `calc: unknown lesson ${lid}`);
  for (const [short, w] of Object.entries(m)) { A(l?.steps.some(s => s.short === short), `calc: ${lid} has no step "${short}"`); A(ctx.window.CALCS[w], `calc: unknown widget "${w}"`); }
}
const steps = L.reduce((a, l) => a + l.steps.length, 0), qs = L.reduce((a, l) => a + l.quiz.length, 0);
console.log(`${L.length} lessons, ${steps} steps, ${qs} quiz questions, ${Object.values(ctx.window.CALC_STEPS).reduce((a, m) => a + Object.keys(m).length, 0)} calculator steps`);
console.log(bad ? `${bad} problem(s)` : 'all checks passed');
process.exit(bad ? 1 : 0);

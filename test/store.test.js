import test from 'node:test'; import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
const { store, today, valid, Plan } = await import('../js/store.js');
const t = today(), on = async (day, f) => { const real = Date.now; Date.now = () => real() + (day - t) * 864e5; try { return f(); } finally { Date.now = real; } };
const known = () => true;

test('a right answer moves up only when the question was due', () => { store.reset(); store.record(1, true); store.record(1, true); assert.equal(store.s.q[1].s, 1); assert.equal(store.s.q[1].due, t + 1); });
test('two right days clear a missed question; a guess puts it back', async () => {
  store.reset(); store.record(1, false); store.record(1, true); assert.equal(store.s.q[1].wrong, 1); await on(t + 1, () => store.record(1, true)); assert.equal(store.s.q[1].wrong, 0); await on(t + 1, () => store.unguess(1)); assert.equal(store.s.q[1].wrong, 1); assert.equal(store.s.q[1].s, 1);
});
test('only missed questions are pulled in before the exam, on different days', async () => {
  store.reset(); store.s.exam = t + 6; for (let n = 1; n <= 8; n++) { store.record(n, n > 4); }
  await on(t + 1, () => { for (let n = 1; n <= 8; n++) store.record(n, true); }); await on(t + 3, () => { for (let n = 1; n <= 8; n++) store.record(n, true); });
  const due = n => store.s.q[n].due; for (let n = 5; n <= 8; n++) assert.ok(due(n) >= store.s.exam); for (let n = 1; n <= 4; n++) assert.ok(due(n) < store.s.exam + 1);
});
test('a second tab is merged before writing, and a held exam object survives', () => {
  store.reset(); const run = store.s.running = { id: 5, list: [1, 2], ans: {}, flag: {}, i: 0, end: 9 }; store.save(); const other = JSON.parse(mem.get('noc-progress-v1')); other.q[9] = { s: 1, due: t + 1, ok: 1, bad: 0, last: 1, first: t }; mem.set('noc-progress-v1', JSON.stringify(other));
  store.record(1, true); assert.ok(store.s.q[9] && store.s.q[1]); assert.equal(store.s.running, run);
});
test('backups are checked in full', () => {
  store.reset(); store.record(3, true, { ans: ['A'] }); const ok = store.export(); assert.ok(valid(JSON.parse(ok))); const bad = f => { const v = JSON.parse(ok); f(v); return JSON.stringify(v); }; const before = JSON.stringify(store.s);
  for (const f of [v => { v.q[3].bad = '<img src=x>'; }, v => { v.exams = [{ at: 1, total: '<b>', right: 0, dom: {} }]; }, v => { v.running = { list: [] }; }, v => { v.days = { x: 1 }; }, v => { v.lab = { 'a b"': {} }; }, v => { v.exam = null; }]) assert.throws(() => store.import(bad(f), known));
  assert.equal(JSON.stringify(store.s), before); store.import(ok, n => n !== 3); assert.deepEqual(store.s.q, {});
});
test('damaged progress is kept aside, not overwritten', () => { mem.set('noc-progress-v1', '{"v":1,"q":'); store.load(); assert.equal(mem.get('noc-progress-v1-damaged'), '{"v":1,"q":'); store.reset(); });
test('stage 2 starts the day after stage 1 ends', async () => {
  store.reset(); const bank = { questions: [{ n: 1, p: 1, c: 0 }, { n: 2, c: 0 }, { n: 3, c: 0 }], concepts: [{ id: 0, q: [1, 2, 3], lab: [] }] }, plan = new Plan(bank); assert.equal(plan.now.need, 1); store.record(1, true); assert.equal(plan.now.need, 0); assert.equal(plan.now.tickets.length, 0); await on(t + 1, () => { assert.equal(plan.now.stage, 2); assert.ok(plan.now.need > 0); });
});
const big = () => { const questions = [], concepts = []; for (let c = 0; c < 48; c++) { const q = []; for (let k = 0; k < 10; k++) { const n = c * 10 + k + 1; questions.push({ n, c, ...(c < 30 && k < 5 ? { p: 1 } : {}) }); q.push(n); } concepts.push({ id: c, q, lab: [] }); } return new Plan({ questions, concepts }); };
test('falling behind never asks for an impossible day', async () => {
  for (const [away, pace] of [[0, 99], [10, 99], [15, 99], [20, 99], [0, 6]]) { store.reset(); const plan = big(); let max = 0;
    for (let d = away; d < 30; d++) await on(t + d, () => { const n = plan.now; max = Math.max(max, n.need); n.tickets.flatMap(x => x.q).slice(0, Math.min(pace, n.need)).forEach(q => store.record(q, true)); }); assert.ok(max <= 40, `${away}/${pace}: ${max}`); if (pace === 99) assert.equal(plan.pri.filter(n => store.s.q[n]).length, 150, `away ${away}`); }
});
test('due questions: missed first, then priority', () => { store.reset(); const plan = big(); for (const n of [10, 1, 480]) store.record(n, true); store.record(9, false); for (const r of Object.values(store.s.q)) r.due = t; assert.deepEqual(plan.due(), [9, 1, 10, 480]); });
test('moving the exam earlier pulls missed questions in', () => { store.reset(); store.record(4, false); store.s.q[4].due = t + 15; store.setExam(t + 12); assert.ok(store.s.q[4].due < t + 12); store.setExam(t); assert.equal(store.s.q[4].due, t); });
test('a reset or restore can be undone', () => { store.reset(); store.record(7, true); store.reset(); assert.deepEqual(store.s.q, {}); store.undo(store.replaced[0].at); assert.ok(store.s.q[7]); });
test('a mistyped exam year is refused, and one already stored does not cost any progress', () => {
  store.reset(); store.record(5, true); const e = store.s.exam; assert.equal(store.setExam(6000000), false); assert.equal(store.s.exam, e);
  const v = JSON.parse(store.export()); v.exam = 6000000; mem.set('noc-progress-v1', JSON.stringify(v)); store.load(); assert.ok(store.s.q[5]); assert.equal(store.s.exam, t + 30);
});
test('an empty state never replaces the undo copy', () => { store.reset(); store.record(7, true); mem.delete('noc-progress-v1-replaced'); store.record(7, true); store.reset(); store.reset(); assert.deepEqual(store.replaced.map(x => x.q), [1]); });
test('answers are judged again when the key changes', () => { store.reset(); store.record(1, true, { ans: ['A'] }); store.record(2, true, { ans: ['B'] }); assert.equal(store.recheck((n, a) => a[0] === (n === 1 ? 'D' : 'B')), 1); assert.equal(store.s.q[1].last, 0); assert.equal(store.s.q[1].due, t); assert.equal(store.s.q[2].last, 1); });
test('undo never loses the state it replaces', async () => {
  mem.delete('noc-progress-v1-replaced'); store.reset(); mem.delete('noc-progress-v1-replaced'); for (const n of [1, 2, 3]) store.record(n, true); store.reset(); await on(t + 1, () => { store.record(9, true); store.lab('hsrp', { done: 1 }); });
  const at = store.replaced[0].at; assert.ok(store.undo(at)); assert.equal(Object.keys(store.s.q).length, 3); assert.equal(store.replaced.length, 1); assert.equal(store.replaced[0].lab, 1); store.undo(store.replaced[0].at); assert.ok(store.s.q[9] && store.s.lab.hsrp); assert.equal(store.replaced[0].q, 3);
});
test('a backup with an odd date is repaired', () => { store.reset(); const v = JSON.parse(store.export()); v.exam = 6000000; store.import(JSON.stringify(v), known); assert.equal(store.s.exam, t + 30); });
test('the first version\'s undo copy and a running exam are kept', () => {
  mem.clear(); store.load(); store.reset(); const v = JSON.parse(store.export()); v.q = { 5: { s: 1, due: t, ok: 1, bad: 0, last: 1, first: t } }; mem.set('noc-progress-v1-before', JSON.stringify(v)); store.load(); store.load(); assert.deepEqual(store.replaced.map(x => x.q), [1]);
  store.s.running = { id: 5, list: [1], ans: { 1: ['A'] }, flag: {}, i: 0, end: 9 }; store.save(); assert.ok(store.reset()); assert.equal(store.replaced[0].running, true); store.undo(store.replaced[0].at); assert.deepEqual(store.s.running.ans, { 1: ['A'] });
});
test('with storage full nothing is reset, and saving gives up old copies first', () => {
  mem.clear(); store.load(); store.reset(); store.record(1, true); store.reset(); store.record(2, true); const set = localStorage.setItem; let room = 0;
  localStorage.setItem = (k, x) => { if (/replaced/.test(k) && x.length > room) throw Error('full'); set(k, x); }; try { assert.equal(store.reset(), false); assert.ok(store.s.q[2]); assert.equal(store.replaced.length, 1); } finally { localStorage.setItem = set; }
  let n = 0; localStorage.setItem = (k, x) => { if (!/replaced/.test(k) && !n++) throw Error('full'); set(k, x); }; try { store.record(3, true); } finally { localStorage.setItem = set; } assert.ok(JSON.parse(mem.get('noc-progress-v1')).q[3]); assert.equal(store.replaced.length, 0);
});

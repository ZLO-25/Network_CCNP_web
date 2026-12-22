import test from 'node:test'; import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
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

import test from 'node:test'; import assert from 'node:assert/strict';
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
const { store, today, valid, Plan } = await import('../js/store.js'); const { shift, label, ready } = await import('../js/today.js'); const { LABS } = await import('../js/labs.js'); const { explain } = await import('../js/explain.js');
const t = today(), on = async (day, f) => { const real = Date.now; Date.now = () => real() + (day - t) * 864e5; try { return f(); } finally { Date.now = real; } };
// 48 tickets with 10 questions; the first 30 have 5 priority ones, the others 3 typical ones. Labs sit in every second ticket.
const bank = () => { const questions = [], concepts = []; for (let c = 0; c < 48; c++) { const q = []; for (let k = 0; k < 10; k++) { const n = c * 10 + k + 1; questions.push({ n, c, ...(c < 30 ? k < 5 ? { p: k + 1 } : {} : k < 3 ? { lead: k + 1 } : {}) }); q.push(n); } concepts.push({ id: c, name: 'T' + c, pts: 100 / 48, q, dev: ['r1'], cheat: [['a', 'b'], ['c', 'd'], ['e', 'f']], lab: c % 2 ? [] : LABS[c / 2] ? [LABS[c / 2].id] : [] }); } return { questions, concepts }; };
const make = () => { store.reset(); store.reset(); const b = bank(); return { bank: b, plan: new Plan(b) }; };
const keys = c => shift(c).steps.map(s => s.k + (s.done ? '+' : ''));

test('day one is a ticket step and its lab, and next always leads somewhere', () => {
  const c = make(); assert.deepEqual(keys(c), ['ticket', 'lab']); assert.equal(shift(c).next.go, '#/t/0'); assert.ok(shift(c).min > 5); assert.match(label(shift(c).next), /T0/);
  for (const n of [1, 2, 3, 4, 5]) store.record(n, true); assert.equal(shift(c).next.go, '#/t/1');
  while (shift(c).next?.k === 'ticket') c.plan.now.tickets[0].q.forEach(n => store.record(n, true)); assert.equal(shift(c).next.k, 'lab'); store.lab(LABS[0].id, { done: Date.now(), secs: 9, helped: false }); assert.equal(shift(c).next, null); assert.equal(shift(c).min, 0); assert.deepEqual(keys(c), ['ticket+', 'lab+']);
});
test('a skipped step leaves the list for today only', async () => {
  const c = make(); while (shift(c).next?.k === 'ticket') c.plan.now.tickets[0].q.forEach(n => store.record(n, true)); store.skip('lab'); assert.equal(shift(c).next, null); assert.ok(valid(JSON.parse(store.export()))); await on(t + 1, () => { assert.ok(!store.skipped('lab')); assert.ok(shift(c).steps.some(s => s.k === 'lab' && !s.off)); });
});
test('recall cards start the day after a ticket, twenty a day, and come back later', async () => {
  const c = make(); for (let n = 1; n <= 300; n++) if (n % 10 === 1) store.record(n, true); assert.equal(c.plan.cardsLeft, 0);
  await on(t + 1, () => { assert.equal(c.plan.cardsLeft, 20); assert.equal(shift(c).steps[0].k, 'cards'); const first = c.plan.dueCards()[0].k; store.card(first, false); assert.equal(c.plan.cardsLeft, 20); assert.equal(c.plan.dueCards()[0].k, first); store.card(first, true); assert.equal(c.plan.cardsLeft, 19); while (c.plan.cardsLeft) store.card(c.plan.dueCards()[0].k, true); assert.equal(shift(c).steps[0].done, true); assert.ok(valid(JSON.parse(store.export()))); });
  await on(t + 2, () => { assert.ok(c.plan.dueCards().slice(0, 20).every(x => store.s.cards[x.k])); });
});
test('a faster pace ends stage 1 sooner; the plan is never slowed down by it', () => {
  const c = make(), slow = c.plan.now; store.setPace(30); const fast = c.plan.now; assert.equal(fast.quota, 30); assert.equal(fast.need, 30); assert.ok(fast.eta < slow.eta); assert.equal(fast.eta, t + 4); store.setPace(1); assert.equal(c.plan.now.quota, slow.quota);
});
test('stage 2 begins with the typical questions of concepts not seen yet', async () => {
  const c = make(); for (const n of c.plan.pri) store.record(n, true); await on(t + 1, () => { const n = c.plan.now; assert.equal(n.stage, 2); assert.ok(n.tickets.flatMap(x => x.q).slice(0, 10).every(q => c.plan.byN.get(q).lead)); assert.equal(n.leadLeft, 54); });
});
test('coverage counts half after one right answer and in full after two days', async () => {
  const c = make(); assert.equal(c.plan.points, 0); for (const n of c.plan.key(c.bank.concepts[0])) store.record(n, true); assert.equal(c.plan.known(c.bank.concepts[0]), .5); await on(t + 1, () => { for (const n of c.plan.key(c.bank.concepts[0])) store.record(n, true); assert.equal(c.plan.known(c.bank.concepts[0]), 1); }); assert.ok(Math.abs(c.plan.points - 100 / 48) < 1e-9);
});
test('progress saved by the first version still loads, and time estimates follow the real speed', () => {
  const old = { v: 1, start: t - 3, exam: t + 27, q: { 1: { s: 2, due: t, ok: 2, bad: 0, first: t - 3, last: 1, at: 1, ans: ['A'], pw: 0, day: t - 1 } }, lab: { acl: { done: 5, secs: 9, helped: true } }, exams: [], days: { [t - 1]: { n: 4, ok: 3 } }, zh: false, running: null };
  assert.ok(valid(old)); mem.set('noc-progress-v1', JSON.stringify(old)); store.load(); assert.equal(store.s.q[1].s, 2); assert.equal(store.s.zh, false); assert.deepEqual(store.s.cards, {}); const c = { bank: bank() }; c.plan = new Plan(c.bank); assert.ok(shift(c).next); assert.equal(c.plan.speed, 70); for (let i = 0; i < 40; i++) store.spend(30); assert.equal(c.plan.speed, 38);
});
test('damaged new fields are refused', () => { make(); store.card('0.1', true); const ok = JSON.parse(store.export()); assert.ok(valid(ok)); for (const f of [v => { v.cards['x'] = { s: 1, due: 1, bad: 0 }; }, v => { v.cards['0.1'].s = 9; }, v => { v.pace = 'a'; }, v => { v.skip = { day: 1, k: ['<b>'.repeat(9)] }; }, v => { v.days[t].qs = 'x'; }]) { const v = structuredClone(ok); f(v); assert.ok(!valid(v)); } });
test('two full mock exams at 85% mean ready', () => { make(); store.s.exams = [{ total: 100, right: 86 }, { total: 30, right: 10 }, { total: 100, right: 85 }]; assert.ok(ready()); store.s.exams.push({ total: 100, right: 84 }); assert.ok(!ready()); });
test('every command in every lab solution is explained', () => { const miss = LABS.flatMap(l => l.solution.flatMap(([, x]) => x.split('\n').map(s => s.trim()).filter(s => s && !explain(s)).map(s => l.id + ': ' + s))); assert.deepEqual(miss, []); });
test('a clock that is set back does not spoil the progress', () => {
  const c = make(); store.record(1, true); store.spend(-9000); assert.ok(valid(JSON.parse(store.export()))); const bad = JSON.parse(store.export()); bad.days[t].qs = -5; mem.set('noc-progress-v1', JSON.stringify(bad)); store.load(); assert.equal(Object.keys(store.s.q).length, 1); assert.equal(c.plan.speed, 70);
});
test('reviews have a daily limit: key questions first, bonus ones only fill up; questions missed today stay in', async () => {
  const c = make(); for (let n = 1; n <= 150; n++) store.record(n, true); const key = n => !c.plan.bonus(n);
  await on(t + 1, () => {
    const l = c.plan.batch(); assert.equal(l.length, 60); assert.ok(l.every(key)); l.slice(0, 20).forEach(n => store.record(n, true)); assert.equal(c.plan.batch().length, 40); store.record(l[20], false); assert.equal(c.plan.batch().length, 40); assert.ok(c.plan.batch().includes(l[20]));
    l.slice(20).forEach(n => store.record(n, true)); assert.equal(c.plan.batch().length, 0); assert.equal(c.plan.due().length, 90); const r = shift(c).steps.find(s => s.k === 'review'); assert.ok(r.done); assert.match(r.s, /60 題已完成，另外 90 題不急/); assert.notEqual(shift(c).next.k, 'review');
  });
  await on(t + 2, () => { const l = c.plan.batch(); assert.equal(l.length, 40); assert.equal(l.filter(key).length, 16); });
});
test('a bonus question that is right the first time rests four days; a missed one comes back at once', async () => {
  const c = make(); store.record(6, true, { bonus: c.plan.bonus(6) }); store.record(7, false, { bonus: true }); store.record(1, true, { bonus: c.plan.bonus(1) }); assert.equal(store.s.q[6].due, t + 4); assert.equal(store.s.q[7].due, t); assert.equal(store.s.q[1].due, t + 1); store.unguess(6); assert.equal(store.s.q[6].due, t + 1);
});
test('the last four days bring a mock exam even when priority questions are left', async () => {
  const c = make(); store.record(1, true); await on(t + 27, () => { assert.equal(c.plan.now.stage, 1); const e = shift(c).steps.find(s => s.k === 'exam'); assert.equal(e.num, 100); });
});
test('the day the priority questions are finished ends there', () => {
  const c = make(); for (const n of c.plan.pri) store.record(n, true); const s = shift(c); assert.equal(c.plan.now.stage, 2); assert.ok(s.steps.find(x => x.k === 'ticket').done); assert.ok(!s.steps.some(x => x.k === 'exam')); assert.ok(c.plan.now.eta <= t + Math.ceil(54 / c.plan.now.auto));
});
test('on the exam day only reviews are left, and later the page says that the date has passed', async () => {
  const c = make(); store.record(1, true); await on(t + 30, () => { assert.deepEqual(keys(c), ['review']); assert.ok(!c.plan.now.past); }); await on(t + 31, () => assert.ok(c.plan.now.past));
});
test('the day the last question is answered does not swap the short mock exam for the full one', async () => {
  const c = make(); for (const n of c.plan.pri) store.record(n, true); await on(t + 20, () => { const l = c.plan.rest; l.slice(0, -1).forEach(n => { store.record(n, true); store.s.q[n].first--; }); const e = () => shift(c).steps.find(s => s.k === 'exam')?.num; assert.equal(e(), 30); store.record(l.at(-1), true); assert.equal(e(), 30); assert.ok(shift(c).steps.find(s => s.k === 'ticket').done); });
});

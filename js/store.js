// Study progress. Lives in this browser only.
const KEY = 'noc-progress-v1', GAPS = [1, 2, 4, 8, 15];
export const today = (t = Date.now()) => { const d = new Date(t); return Math.floor((t - d.getTimezoneOffset() * 6e4) / 864e5); };
export const dayToDate = n => new Date(n * 864e5).toISOString().slice(0, 10), dateToDay = s => Math.floor(Date.parse(s) / 864e5);
const fresh = () => ({ v: 1, start: today(), exam: today() + 30, q: {}, lab: {}, exams: [], days: {}, zh: true, running: null, cards: {}, pace: 0, skip: null });
let S = null, last = null, warned = false; const read = () => { try { return localStorage.getItem(KEY); } catch { return null; } };
const FAR = 730; // an exam date further away than this is a typing error
export const repair = v => { const t = today(); if (v && typeof v === 'object') { if (int(v.start) && v.start > t + 1) v.start = t; if (int(v.exam) && v.exam > t + FAR) v.exam = t + 30;
  // A wrong time estimate is not worth losing the progress for.
  if (obj(v.days)) for (const d of Object.values(v.days)) if (obj(d) && ['qs', 'qn'].some(k => typeof d[k] === 'number' && !int(d[k]))) { delete d.qs; delete d.qn; } } return v; };
// Before a restore or a reset, the current state joins the last three that were replaced. An empty state is not worth keeping.
const OLD = KEY + '-replaced', olds = () => { let l = null; try { l = JSON.parse(localStorage.getItem(OLD)); } catch { /* none */ } return Array.isArray(l) ? l.filter(x => int(x?.at) && valid(x.s)) : []; };
// Returns false when even one copy does not fit; the older copies then stay as they were.
const keepOlds = l => { if (!l.length) { try { localStorage.removeItem(OLD); } catch { /* storage is blocked */ } return true; } for (let k = Math.min(3, l.length); k; k--) try { localStorage.setItem(OLD, JSON.stringify(l.slice(0, k))); return true; } catch { /* no room: keep fewer */ } return false; };
const aside = (l = olds()) => { if (S && (Object.keys(S.q).length || Object.keys(S.lab).length || S.exams.length || S.running || Object.keys(S.cards).length)) l = [{ at: Date.now(), s: S }, ...l]; return keepOlds(l); };
export const store = {
  onFail: null, onSync: null,
  load() { last = read(); let v = null; try { v = JSON.parse(last); } catch { /* handled below */ } repair(v); this.legacy(); if (last && !valid(v)) { try { localStorage.setItem(KEY + '-damaged', last); } catch { /* no room for a copy */ } v = null; } S = { ...fresh(), ...v }; return S; },
  get s() { return S || this.load(); },
  save() { const t = JSON.stringify(S); try { localStorage.setItem(KEY, t); last = t; } catch { const l = olds(); if (l.length) { keepOlds(l.slice(0, -1)); if (olds().length < l.length) return this.save(); } if (!warned) { warned = true; this.onFail?.(); } } },
  // Another tab may have written since: take its version first, but keep the exam object that a view may be holding.
  sync() { const t = read(); if (!S || !t || t === last) return false; let v; try { v = JSON.parse(t); } catch { return false; } if (!valid(v)) return false; const run = S.running; last = t; S = { ...fresh(), ...v }; if (run && S.running?.id === run.id) S.running = Object.assign(run, S.running); return true; },
  // ok: true | false. A question moves up one step only when it was new or due. A bonus question that is right the first time
  // comes back after four days instead of one, so that it does not crowd out the reviews that matter more.
  record(n, ok, { ans = null, bonus = false } = {}) {
    this.sync(); const t = today(), isNew = !S.q[n], r = S.q[n] ||= { s: 0, due: 0, ok: 0, bad: 0, first: t }; ok ? r.ok++ : r.bad++; r.last = ok ? 1 : 0; r.at = Date.now(); r.ans = ans; r.pw = r.wrong || 0;
    if (!ok) { r.s = 0; r.due = t; r.wrong = 1; } else if (isNew || r.due <= t) { r.s = isNew && bonus ? 3 : Math.min(r.s + 1, 5); r.due = t + GAPS[r.s - 1]; if (r.s >= 2) r.wrong = 0; }
    // A question that was ever missed comes back once more in the last four days, spread out.
    if (r.bad && r.due >= S.exam) { const d = lastLook(n); if (d > t) r.due = d; }
    r.day = t; const d = day(t); d.n++; if (ok) d.ok++; this.save();
  },
  // One recall card ("ticket.row"). Same steps as the questions: 1, 2, 4, 8, 15 days.
  card(k, ok) {
    this.sync(); const t = today(), isNew = !S.cards[k], r = S.cards[k] ||= { s: 0, due: 0, bad: 0 };
    if (!ok) { r.bad++; r.s = 0; r.due = t; } else if (isNew || r.due <= t) { r.s = Math.min(r.s + 1, 5); r.due = t + GAPS[r.s - 1]; }
    r.day = t; const d = day(t); d.c = (d.c || 0) + (ok ? 1 : 0); this.save();
  },
  // Seconds spent on a question, explanation included. Used only to estimate how long today will take.
  spend(sec) { this.sync(); const d = day(today()); d.qs = (d.qs || 0) + Math.max(0, Math.round(sec) || 0); d.qn = (d.qn || 0) + 1; this.save(); },
  setPace(n) { this.sync(); S.pace = n; this.save(); },
  // Leaves one step of today's list out, until tomorrow.
  skip(k) { this.sync(); const t = today(); if (S.skip?.day !== t) S.skip = { day: t, k: [] }; if (!S.skip.k.includes(k)) S.skip.k.push(k); this.save(); },
  skipped(k) { return S.skip?.day === today() && S.skip.k.includes(k); },
  // A new exam date moves the last look at missed questions with it.
  setExam(d) { const t = today(); if (!(d >= t && d <= t + FAR)) return false; this.sync(); S.exam = d; if (S.start > d) S.start = t; for (const [n, r] of Object.entries(S.q)) if (r.bad && r.due >= d) r.due = Math.max(t, lastLook(+n)); this.save(); return true; },
  // After a corrected answer key, saved answers are judged again: right(n, answer)
  recheck(right) { let k = 0; for (const [n, r] of Object.entries(S.q)) { if (!r.ans) continue; const ok = right(+n, r.ans); if (ok === null || ok === !!r.last) continue; k++; if (ok) { r.last = 1; continue; } Object.assign(r, { last: 0, s: 0, wrong: 1, due: today(), bad: r.bad + 1, ok: Math.max(0, r.ok - 1) }); } if (k) this.save(); return k; },
  unguess(n) { this.sync(); const r = S.q[n]; if (r) { r.s = 1; r.due = today() + 1; r.wrong = r.pw || 0; this.save(); } },
  lab(id, v) { this.sync(); S.lab[id] = { ...S.lab[id], ...v }; this.save(); },
  export() { return JSON.stringify(S, null, 1); },
  import(text, known) { const v = repair(JSON.parse(text)); if (!valid(v)) throw Error('format'); for (const n of Object.keys(v.q)) if (!known(+n)) delete v.q[n]; if (v.running && !v.running.list.every(known)) v.running = null; if (!aside()) return false; S = { ...fresh(), ...v }; this.save(); return true; },
  // reset, import and undo return false, and change nothing, when the current state cannot be kept.
  reset() { if (!aside()) return false; S = fresh(); this.save(); return true; },
  // The undo copy of the first version joins the list.
  legacy() { const K = KEY + '-before'; try { const v = JSON.parse(localStorage.getItem(K)); if (valid(repair(v)) && !keepOlds([{ at: v.start * 864e5, s: v }, ...olds()].sort((a, b) => b.at - a.at))) return; localStorage.removeItem(K); } catch { /* none */ } },
  get replaced() { return olds().map(x => ({ at: x.at, q: Object.keys(x.s.q).length, lab: Object.values(x.s.lab || {}).filter(l => l.done).length, exams: (x.s.exams || []).length, running: !!x.s.running })); },
  // Swaps the state replaced at that moment with the current one.
  undo(at) { const l = olds(), x = l.find(o => o.at === at); if (!x) return false; if (!aside(l.filter(o => o !== x))) return false; S = { ...fresh(), ...repair(x.s) }; this.save(); return true; },
};
const day = t => S.days[t] ||= { n: 0, ok: 0 };
const lastLook = n => S.exam - 1 - n % 4;
globalThis.addEventListener?.('storage', e => { if (e.key === KEY && store.sync()) store.onSync?.(); });

// Only a file with the exact shape this site writes is accepted.
const int = (x, a = 0, b = 1e15) => Number.isInteger(x) && x >= a && x <= b, obj = x => !!x && typeof x === 'object' && !Array.isArray(x), opt = (x, f) => x === undefined || x === null || f(x), each = (o, f) => obj(o) && Object.entries(o).every(([k, x]) => f(x, k));
const strs = x => Array.isArray(x) && x.length <= 20 && x.every(y => typeof y === 'string' && y.length < 12), answer = x => strs(x) || each(x, strs), qn = k => /^\d{1,4}$/.test(k), flag = x => x === 0 || x === 1;
export const valid = v => obj(v) && v.v === 1 && int(v.start, 0, 99999) && int(v.exam, 0, 99999) && opt(v.zh, x => typeof x === 'boolean')
  && each(v.q, (r, k) => qn(k) && obj(r) && int(r.s, 0, 5) && int(r.due) && int(r.ok) && int(r.bad) && flag(r.last) && int(r.first) && opt(r.at, int) && opt(r.day, int) && opt(r.wrong, flag) && opt(r.pw, flag) && opt(r.ans, answer))
  && opt(v.lab, o => each(o, (r, k) => /^[a-z0-9-]{1,30}$/.test(k) && obj(r) && opt(r.done, int) && opt(r.secs, int) && opt(r.helped, x => typeof x === 'boolean')))
  && opt(v.days, o => each(o, (r, k) => /^\d{1,6}$/.test(k) && obj(r) && int(r.n) && int(r.ok) && ['c', 'qs', 'qn'].every(x => opt(r[x], int))))
  && opt(v.cards, o => each(o, (r, k) => /^\d{1,3}\.\d{1,2}$/.test(k) && obj(r) && int(r.s, 0, 5) && int(r.due) && int(r.bad) && opt(r.day, int)))
  && opt(v.pace, x => int(x, 0, 60)) && opt(v.skip, o => obj(o) && int(o.day) && Array.isArray(o.k) && o.k.length <= 20 && o.k.every(x => typeof x === 'string' && x.length < 20))
  && opt(v.exams, a => Array.isArray(a) && a.every(x => obj(x) && int(x.at) && int(x.total, 1, 1000) && int(x.right, 0, x.total) && opt(x.miss, m => Array.isArray(m) && m.length <= 1000 && m.every(n => int(n, 1, 9999))) && each(x.dom, (d, k) => /^[1-6]$/.test(k) && Array.isArray(d) && d.length === 2 && int(d[1], 1, 1000) && int(d[0], 0, d[1]))))
  && opt(v.running, r => obj(r) && opt(r.id, int) && Array.isArray(r.list) && r.list.length > 0 && r.list.every(n => int(n, 1, 9999)) && int(r.i, 0, r.list.length - 1) && int(r.end) && each(r.ans, (x, k) => qn(k) && answer(x)) && each(r.flag, (x, k) => qn(k) && typeof x === 'boolean'));

// ---------- Plan ----------
// Stage 1: the priority questions, spread over the first half. Stage 2: typical questions of the remaining concepts, then
// the rest, up to 4 days before the exam. Then mock exams. A chosen pace (questions a day) makes all of it end sooner.
const MAX = 40; // new questions a day
export const CARDS = 20; // recall cards a day
export class Plan {
  constructor(bank) {
    this.bank = bank; this.byN = new Map(bank.questions.map(q => [q.n, q])); this.core = bank.questions.filter(q => q.c >= 0);
    this.pri = bank.concepts.flatMap(c => c.q.filter(n => this.byN.get(n).p)); this.rest = bank.concepts.flatMap(c => c.q.filter(n => !this.byN.get(n).p));
    this.lead = this.rest.filter(n => this.byN.get(n).lead);
    // What to take first in stage 2: a concept that was never seen is worth more than extra questions on a known one.
    this.second = [...bank.concepts.map(c => [c, c.q.filter(n => this.byN.get(n).lead)]), ...bank.concepts.map(c => [c, c.q])];
  }
  bonus(n) { const q = this.byN.get(n); return !q?.p && !q?.lead; }
  state(n) { const r = store.s.q[n]; return !r ? 'new' : !r.last ? 'bad' : r.due <= today() ? 'due' : 'ok'; }
  due() { const t = today(); return Object.entries(store.s.q).filter(([n, r]) => r.due <= t && this.byN.has(+n)).sort((a, b) => a[1].last - b[1].last || this.bonus(+a[0]) - this.bonus(+b[0]) || a[1].due - b[1].due).map(([n]) => +n); }
  // What is left of today's reviews. Questions that carry points (key ones, and missed ones; in the last days any that was ever missed) come first, up to 60 a day;
  // other bonus questions only fill the day up to 40, so that they never pile up. Questions answered wrong today always stay in.
  batch() {
    const t = today(), Q = store.s.q, l = this.due(), old = l.filter(n => Q[n].day !== t), last = store.s.exam - t <= 4, must = n => !this.bonus(n) || !!Q[n].wrong || (last && Q[n].bad > 0), seen = this.reviewed, share = Math.max(40, Math.min(60, old.filter(must).length + seen));
    const take = new Set([...old.filter(must), ...old.filter(n => !must(n))].slice(0, Math.max(0, share - seen))); return l.filter(n => Q[n].day === t || take.has(n));
  }
  // Older questions already answered today.
  get reviewed() { const t = today(); return Object.values(store.s.q).filter(r => r.day === t && r.first < t).length; }
  get now() {
    const s = store.s, t = today(), total = Math.max(1, s.exam - s.start), left = Math.max(0, s.exam - t), done = n => s.q[n], doneToday = l => l.filter(n => s.q[n]?.first === t).length, pace = s.pace || 0;
    const end1 = s.start + Math.max(1, Math.round(total * .5)), end2 = Math.max(end1 + 1, s.exam - 4);
    const p = this.pri.filter(n => !done(n)), r = this.rest.filter(n => !done(n)); const stage = p.length ? 1 : (r.length || doneToday(this.rest)) && t < end2 ? 2 : 3;
    const list = stage === 1 ? p : stage === 2 ? r : []; const did = stage === 1 ? doneToday(this.pri) : stage === 2 ? doneToday(this.rest) : 0;
    // The day stage 1 ends is done: stage 2 starts the next day.
    const p1 = stage === 2 ? doneToday(this.pri) : 0, rest = t < end1 ? p1 : 0, all = list.length + did, over = d => Math.ceil(all / Math.max(1, d - t));
    // Behind schedule, priority questions may run into the second half; bonus questions are capped and the lowest ranked ones are left out.
    const auto = stage === 1 ? Math.min(MAX, over(end1), Math.max(30, over(end2))) : Math.min(MAX, over(end2));
    const quota = rest ? rest + did : !list.length ? did : Math.min(all, Math.max(auto, pace)), need = rest ? 0 : Math.min(list.length, Math.max(0, quota - did - (rest ? 0 : p1)));
    const skip = stage === 2 ? Math.min(r.length, Math.max(0, all - Math.max(MAX, pace) * (end2 - t))) : 0;
    // Take whole tickets in order until today's quota is met.
    const want = new Set(list), got = new Map(); let n = 0;
    for (const [c, l] of stage === 2 ? this.second : this.bank.concepts.map(c => [c, c.q])) { if (n >= need) break; const q = l.filter(x => want.has(x)); if (!q.length) continue; const take = q.slice(0, Math.max(2, need - n)); take.forEach(x => want.delete(x)); if (got.has(c)) got.get(c).push(...take); else got.set(c, take); n += take.length; }
    const tickets = [...got].map(([c, q]) => ({ c, q }));
    // The day on which the current list (priority, or typical questions) is finished at today's speed.
    const goal = stage === 1 ? p : stage === 2 ? this.lead.filter(n => !done(n)) : [], eta = goal.length && quota ? t + Math.ceil(Math.max(0, goal.length - need) / Math.max(1, auto, pace)) : null;
    return { day: Math.min(total, t - s.start + 1), total, left, past: t > s.exam, stage, rest: rest > 0, quota, auto, did: did + p1, need, tickets, eta, due: this.due(), batch: this.batch(), mock: left > 0 && left <= 4, priDone: this.pri.length - p.length, restDone: this.rest.length - r.length, leadLeft: this.lead.filter(n => !done(n)).length, skip, late: left > 0 && stage === 1 && over(end1) > Math.ceil(this.pri.length / (end1 - s.start)) + 3 };
  }
  // The questions that stand for a concept: its priority ones, or three typical ones outside the top 32.
  key(c) { for (const k of ['p', 'lead']) { const l = c.q.filter(n => this.byN.get(n)[k]); if (l.length) return l; } return c.q; }
  ticket(c) { // open | work | done
    const l = this.key(c), st = l.map(n => this.state(n)); const good = st.filter(x => x === 'ok' || x === 'due').length;
    return { good, total: l.length, bad: st.filter(x => x === 'bad').length, due: c.q.filter(n => this.state(n) === 'due').length, state: good === l.length ? 'done' : st.every(x => x === 'new') ? 'open' : 'work' };
  }
  // What to ask next in a ticket: open key questions, then the other open ones, then everything again.
  round(c) { const open = l => l.filter(n => this.state(n) !== 'ok'), a = open(this.key(c)), b = open(c.q); return a.length ? a : b.length ? b : c.q; }
  // Share of a concept that is known: right once counts half, right on two different days counts in full.
  known(c) { const l = this.key(c); return l.reduce((a, n) => { const r = store.s.q[n]; return a + (!r || !r.last ? 0 : r.s >= 2 ? 1 : .5); }, 0) / l.length; }
  // Points out of 100, weighted like the ticket ranking. An estimate of coverage, not a score forecast.
  get points() { return this.bank.concepts.reduce((a, c) => a + c.pts * this.known(c), 0); }
  // Recall cards. A ticket hands out its cards from the day after its first question.
  cards() { const t = today(), old = c => c.q.some(n => store.s.q[n]?.first < t); return this.bank.concepts.flatMap(c => { const on = old(c); return c.cheat.map((r, i) => ({ k: c.id + '.' + i, c, r })).filter(x => store.s.cards[x.k] || on); }); }
  dueCards() { const t = today(), S = store.s.cards; return this.cards().filter(x => !S[x.k] || S[x.k].due <= t).sort((a, b) => (S[a.k] ? 0 : 1) - (S[b.k] ? 0 : 1)); }
  get cardsLeft() { return Math.min(this.dueCards().length, Math.max(0, CARDS - (store.s.days[today()]?.c || 0))); }
  // Average seconds for one question over the last days; starts at 70 until there is enough data.
  get speed() { const t = today(); let s = 700, n = 10; for (let d = t - 6; d <= t; d++) { const x = store.s.days[d]; if (x?.qn) { s += x.qs; n += x.qn; } } return Math.min(150, Math.max(20, s / n)); }
}
export const sev = i => i < 10 ? 'P1' : i < 20 ? 'P2' : i < 32 ? 'P3' : 'P4';

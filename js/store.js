// Study progress. Lives in this browser only.
const KEY = 'noc-progress-v1', GAPS = [1, 2, 4, 8, 15];
export const today = (t = Date.now()) => { const d = new Date(t); return Math.floor((t - d.getTimezoneOffset() * 6e4) / 864e5); };
export const dayToDate = n => new Date(n * 864e5).toISOString().slice(0, 10), dateToDay = s => Math.floor(Date.parse(s) / 864e5);
const fresh = () => ({ v: 1, start: today(), exam: today() + 30, q: {}, lab: {}, exams: [], days: {}, zh: true, running: null });
let S = null;
export const store = {
  load() { try { S = JSON.parse(localStorage.getItem(KEY)); } catch { S = null; } if (!valid(S)) S = fresh(); S = { ...fresh(), ...S }; return S; },
  get s() { return S || this.load(); },
  save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* storage full or blocked: keep going in memory */ } },
  // ok: true | false; guess: right by luck, so it comes back tomorrow
  record(n, ok, { guess = false, ans = null } = {}) {
    const r = S.q[n] ||= { s: 0, due: 0, ok: 0, bad: 0, first: today() }, t = today(); ok ? r.ok++ : r.bad++; r.last = ok ? 1 : 0; r.at = Date.now(); r.ans = ans;
    const already = r.day === t && r.s > 0; if (!ok) { r.s = 0; r.due = t; r.wrong = 1; } else if (guess) { r.s = Math.min(r.s, 1) || 1; r.due = t + 1; } else if (!already || r.due <= t) { r.s = Math.min(r.s + 1, 5); r.due = t + GAPS[r.s - 1]; if (r.s >= 2) r.wrong = 0; }
    if (r.due >= S.exam && S.exam > t + 1) r.due = S.exam - 1; r.day = t;
    const d = S.days[t] ||= { n: 0, ok: 0 }; d.n++; if (ok) d.ok++; this.save();
  },
  unguess(n) { const r = S.q[n]; if (r) { r.s = 1; r.due = today() + 1; this.save(); } },
  lab(id, v) { S.lab[id] = { ...S.lab[id], ...v }; this.save(); },
  export() { return JSON.stringify(S, null, 1); },
  import(text) { const v = JSON.parse(text); if (!valid(v)) throw Error('format'); S = { ...fresh(), ...v }; this.save(); },
  reset() { S = fresh(); this.save(); },
};
const valid = v => !!v && v.v === 1 && v.q && typeof v.q === 'object' && !Array.isArray(v.q) && Number.isInteger(v.start) && Number.isInteger(v.exam) && Object.entries(v.q).every(([k, r]) => /^\d+$/.test(k) && r && Number.isInteger(r.s) && r.s >= 0 && r.s <= 5 && Number.isFinite(r.due));

// ---------- Plan ----------
// Stage 1: the priority questions, spread over the first half. Stage 2: the rest, up to 4 days before the exam. Then mock exams.
export class Plan {
  constructor(bank) {
    this.bank = bank; this.byN = new Map(bank.questions.map(q => [q.n, q])); this.core = bank.questions.filter(q => q.c >= 0);
    this.pri = bank.concepts.flatMap(c => c.q.filter(n => this.byN.get(n).p)); this.rest = bank.concepts.flatMap(c => c.q.filter(n => !this.byN.get(n).p));
  }
  state(n) { const r = store.s.q[n]; return !r ? 'new' : !r.last ? 'bad' : r.due <= today() ? 'due' : 'ok'; }
  due() { const t = today(); return Object.entries(store.s.q).filter(([n, r]) => r.due <= t && this.byN.has(+n)).sort((a, b) => a[1].last - b[1].last || a[1].due - b[1].due).map(([n]) => +n); }
  get now() {
    const s = store.s, t = today(), total = Math.max(1, s.exam - s.start), left = Math.max(0, s.exam - t), done = n => s.q[n], doneToday = l => l.filter(n => s.q[n]?.first === t).length;
    const end1 = s.start + Math.max(1, Math.round(total * .5)), end2 = Math.max(end1 + 1, s.exam - 4);
    const p = this.pri.filter(n => !done(n)), r = this.rest.filter(n => !done(n)); const stage = p.length ? 1 : r.length && t < end2 ? 2 : 3;
    const list = stage === 1 ? p : stage === 2 ? r : [], end = stage === 1 ? end1 : end2, did = stage === 1 ? doneToday(this.pri) : stage === 2 ? doneToday(this.rest) : 0;
    const quota = list.length ? Math.ceil((list.length + did) / Math.max(1, end - t)) : 0, need = Math.max(0, quota - did);
    // Take whole tickets in order until today's quota is met.
    const tickets = []; let n = 0; for (const c of this.bank.concepts) { if (n >= need) break; const q = c.q.filter(x => list.includes(x)); if (q.length) { const take = q.slice(0, Math.max(2, need - n)); tickets.push({ c, q: take }); n += take.length; } }
    return { day: Math.min(total, t - s.start + 1), total, left, stage, quota, did, need, tickets, due: this.due(), mock: left > 0 && left <= 4, priDone: this.pri.length - p.length, restDone: this.rest.length - r.length, late: t >= end1 && p.length > 0 };
  }
  ticket(c) { // open | work | done
    const want = c.q.filter(n => this.byN.get(n).p), l = want.length ? want : c.q, st = l.map(n => this.state(n)); const good = st.filter(x => x === 'ok' || x === 'due').length;
    return { good, total: l.length, bad: st.filter(x => x === 'bad').length, due: c.q.filter(n => this.state(n) === 'due').length, state: good === l.length ? 'done' : st.every(x => x === 'new') ? 'open' : 'work' };
  }
}
export const sev = i => i < 10 ? 'P1' : i < 20 ? 'P2' : i < 32 ? 'P3' : 'P4';

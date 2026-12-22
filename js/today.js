// Today's shift: one ordered list of steps. The first open step is what every "next" button on the site leads to.
import { store, today } from './store.js';
import { LABS, labById } from './labs.js';
import { esc } from './ui.js';

const FEW = 5; // fewer recall cards than this are not worth a step of their own
// Which lab comes next: undone ones of tickets already begun or planned for today, then (when the days run out) any, then those finished with help.
function pickLab(ctx, { left, tickets }) {
  const L = store.s.lab, undone = LABS.filter(l => !L[l.id]?.done), begun = c => ctx.plan.ticket(c).state !== 'open' || tickets.some(x => x.c === c), t = today();
  const from = f => ctx.bank.concepts.filter(f).flatMap(c => c.lab).find(id => !L[id]?.done);
  const id = from(begun) || (undone.length >= left - 4 ? from(() => true) : null) || LABS.find(l => L[l.id]?.done && L[l.id].helped && today(L[l.id].done) < t)?.id;
  return id ? labById[id] : null;
}
export function shift(ctx) {
  const n = ctx.plan.now, s = store.s, t = today(), sec = ctx.plan.speed, days = s.days[t] || {}, out = [], add = x => out.push({ min: 0, done: false, ...x, off: !x.done && !!x.skip && store.skipped(x.k) });
  const cards = ctx.plan.cardsLeft, seen = ctx.plan.reviewed, later = n.due.length - n.batch.length;
  if (cards >= FEW || days.c) add({ k: 'cards', t: '速記暖身', s: cards ? `${cards} 張重點卡` : `${days.c} 張已完成`, go: '#/cards/go', min: cards * 9 / 60, done: !cards, skip: 1 });
  if (n.batch.length || seen) add({ k: 'review', t: '複習到期題', s: n.batch.length ? `${n.batch.length} 題${later ? `（另外 ${later} 題不急）` : ''}` : `${seen} 題已完成${later ? `，另外 ${later} 題不急` : ''}`, go: '#/run/due', min: n.batch.length * sec / 60, done: !n.batch.length });
  // On the exam day itself, and after it, only reviews are left.
  if (n.left && (n.need || n.did)) { const c = n.tickets[0]; add({ k: 'ticket', t: '處理工單', s: n.need ? `今天 ${n.did}/${n.quota} 題` : `今天的 ${n.did} 題新題已完成`, go: c ? '#/t/' + c.c.id : '#/tickets', min: n.need * sec / 60 + n.tickets.length, done: !n.need, c: c?.c, num: c?.q.length }); }
  const did = LABS.filter(l => s.lab[l.id]?.done && today(s.lab[l.id].done) === t), lab = did.length || !n.left ? null : pickLab(ctx, n);
  if (did.length) add({ k: 'lab', t: '動手做 LAB', s: did[0].title, done: true });
  else if (lab) add({ k: 'lab', t: '動手做 LAB', s: `${lab.title}${s.lab[lab.id]?.done ? '（這次不看解答）' : ''}`, go: '#/lab/' + lab.id, min: lab.min, skip: 1 });
  // Mock exams: every five days a short one in stage 2; at the end full ones, daily in the last four days.
  const E = s.exams, last = E.at(-1), ago = last ? t - today(last.at) : 999, full = n.stage === 3 || n.mock, on = n.mock || n.stage > 1 && !n.rest;
  if (ago === 0 && on) add({ k: 'exam', t: '模擬考', s: `答對率 ${Math.round(last.right / last.total * 100)}%`, done: true });
  else if (n.left > 0 && on && ago >= (full ? n.left <= 4 ? 1 : 2 : 5)) add({ k: 'exam', t: '模擬考', s: full ? '完整版 100 題' : '快速版 30 題，找出弱點', go: '#/exam', min: full ? 120 : 36, num: full ? 100 : 30, skip: 1 });
  const next = s.running ? { k: 'run', t: '回到進行中的模擬考', s: '', go: '#/exam', min: 0 } : out.find(x => !x.done && !x.off) || null;
  return { now: n, steps: out, next, min: out.filter(x => !x.done && !x.off).reduce((a, x) => a + x.min, 0) };
}
export const mins = m => m < 1 ? '不到 1 分鐘' : `約 ${Math.round(m)} 分鐘`;
export const label = x => x.k === 'ticket' ? `工單「${x.c?.name || ''}」${x.num} 題` : x.k === 'lab' ? `LAB「${x.s}」` : x.k === 'run' ? x.t : `${x.t} ${x.s}`;
// The main button at the end of every activity. Enter presses it. With main = false it is a second choice.
export function nextButton(ctx, main = true) { const x = shift(ctx).next, how = main ? 'class="btn pri" data-enter' : 'class="btn"'; return x ? `<a ${how} href="${x.go}">下一步：${esc(label(x))}</a>` : `<a ${how} href="#/map">今天的值班完成，回首頁</a>`; }
// Two full mock exams in a row at 85% or better.
export const ready = () => { const F = store.s.exams.filter(e => e.total >= 100).slice(-2); return F.length === 2 && F.every(e => e.right / e.total >= .85); };

// Runs a queue of questions. A wrong answer comes back a few questions later.
import { el, $, portStrip } from '../ui.js';
import { question } from '../quiz.js';
import { store } from '../store.js';
export function session(host, ctx, list, { onEnd, onStep, onShow, onAnswer, strip = true, start = 0 }) {
  const Q = list.map(n => ({ n, first: true })); let i = start, right = 0, done = 0, node = null, graded = false, t0 = 0; const wrong = new Set();
  // Time on one question, reading included. A long break does not count.
  const clock = () => { if (graded && t0) store.spend(Math.min(240, (Date.now() - t0) / 1000)); t0 = 0; };
  const box = el(`<div class="sess">${strip ? '<div class="strip"></div>' : ''}<div class="card"></div></div>`); host.replaceChildren(box);
  const paint = () => { if (strip) $(box, '.strip').innerHTML = portStrip(list.map(n => ({ n, st: ctx.plan.state(n) })), list.indexOf(Q[i]?.n)); onStep?.(Q[i]?.n); ctx.refresh(); };
  function show() {
    clock(); graded = false; t0 = Date.now();
    if (i >= Q.length) { ctx.keys = null; node = null; paint(); return onEnd?.({ done, right, wrong: [...wrong] }, $(box, '.card')); }
    const it = Q[i], q = ctx.plan.byN.get(it.n); node = question(q, { bank: ctx.bank, nextLabel: i === Q.length - 1 ? '完成' : '下一題',
      onGrade: (ok, a) => { graded = true; onAnswer?.(q, ok); store.record(q.n, ok, { ans: a, bonus: ctx.plan.bonus(q.n) }); done++; if (ok) right++; else { wrong.add(q.n); const at = Math.min(Q.length, i + 4); if (!Q.slice(i + 1).some(x => x.n === q.n)) Q.splice(at, 0, { n: q.n }); const b = node && $(node, '[data-next]'); if (b) b.textContent = '下一題'; } paint(); },
      onGuess: () => { store.unguess(q.n); }, onNext: () => { i++; show(); } });
    $(box, '.card').replaceChildren(node); ctx.keys = e => node?.key(e); paint(); onShow?.(q); (host.closest('.scroll') || host).scrollTo?.({ top: 0 });
  }
  if (strip) $(box, '.strip').onclick = e => { const b = e.target.closest('[data-i]'); if (b) jump(list[+b.dataset.i]); };
  // Brings one question to the front of the queue; the others keep their turn.
  function jump(n) { if (graded) i++; else if (Q[i]?.n === n) return; const k = Q.findIndex((x, j) => j >= i && x.n === n); Q.splice(i, 0, k >= 0 ? Q.splice(k, 1)[0] : { n }); show(); }
  show(); return { jump, leave: clock };
}

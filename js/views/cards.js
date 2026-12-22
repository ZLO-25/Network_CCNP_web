// Recall cards: one key point at a time, answer from memory, then check. Two to ten seconds each.
import { $, $$, esc } from '../ui.js';
import { store, sev, CARDS } from '../store.js';
import { nextButton } from '../today.js';
import { recall, uncover } from './ticket.js';

export function cardsView(v, ctx, arg) { arg === 'go' ? run(v, ctx) : home(v, ctx); }
let hide = true, level = 'P1';
function home(v, ctx) {
  const all = ctx.bank.concepts.reduce((a, c) => a + c.cheat.length, 0), left = ctx.plan.cardsLeft, due = ctx.plan.dueCards().length, held = Object.values(store.s.cards).filter(r => r.s >= 2).length;
  v.innerHTML = `<div class="page"><h1>速記</h1><p class="lead">${all} 張卡片涵蓋所有工單的重點。做過工單後，隔天起會自動發卡，每天最多 ${CARDS} 張。已記牢 ${held} 張。</p>
    <section class="cta"><div><b>${left ? `今天 ${left} 張，約 ${Math.max(1, Math.round(left * 9 / 60))} 分鐘` : due ? '今天的份量已完成' : '目前沒有要複習的卡片'}</b><p>先在心裡說出答案，再翻面對照。</p></div>${left ? '<a class="btn pri" data-enter href="#/cards/go">開始</a>' : due ? '<a class="btn" href="#/cards/go">再多做一輪</a>' : ''}</section>
    <div class="ph2"><h2>重點總表</h2><div class="seg2" role="group" aria-label="優先等級">${['P1', 'P2', 'P3', 'P4'].map(k => `<button data-l="${k}">${k}</button>`).join('')}</div><button class="btn sm" data-cover></button></div><div class="sheets"></div></div>`;
  const draw = () => { $$(v, '[data-l]').forEach(b => b.setAttribute('aria-pressed', b.dataset.l === level)); $(v, '[data-cover]').textContent = hide ? '全部顯示' : '遮住答案'; $(v, '.sheets').innerHTML = ctx.bank.concepts.filter(c => sev(c.id) === level).map(c => `<section class="sheet"><a href="#/t/${c.id}">${esc(c.name)}</a>${recall(c, hide)}</section>`).join(''); };
  v.onclick = e => { if (uncover(e)) return; const l = e.target.closest('[data-l]'); if (l) { level = l.dataset.l; draw(); } else if (e.target.closest('[data-cover]')) { hide = !hide; draw(); } }; ctx.leave = () => { v.onclick = null; }; draw();
}
function run(v, ctx) {
  const Q = ctx.plan.dueCards().slice(0, ctx.plan.cardsLeft || CARDS), total = Q.length; let i = 0, open = false, good = 0; const missed = new Set();
  if (!total) { v.innerHTML = `<div class="empty"><p>目前沒有要複習的卡片。</p>${nextButton(ctx)}</div>`; return; }
  const show = () => {
    ctx.refresh();
    if (i >= Q.length) { ctx.keys = null; v.innerHTML = `<div class="page narrow"><div class="flash end"><h2>速記完成</h2><p>${total} 張，其中 ${total - missed.size} 張一次就記得。${missed.size ? '忘記的卡片明天會再出現。' : ''}</p><div class="btns">${nextButton(ctx)}<a class="btn" href="#/cards">看重點總表</a></div></div></div>`; return; }
    const { c, r } = Q[i]; v.innerHTML = `<div class="page narrow"><div class="fbar"><progress max="${total}" value="${good}"></progress><b>${good}/${total}</b></div><section class="flash"><p class="from"><span class="sev ${sev(c.id)}">${sev(c.id)}</span>${esc(c.name)}</p><h1>${esc(r[0])}</h1><div class="back" aria-live="polite">${open ? `<p>${esc(r[1])}</p>` : '<p class="hint">先在心裡說出答案</p>'}</div><div class="btns">${open ? '<button class="btn" data-no>忘了（1）</button><button class="btn pri" data-yes>記得（2）</button>' : '<button class="btn pri" data-flip>翻面（空白鍵）</button>'}</div></section></div>`;
  };
  const flip = () => { open = true; show(); }, mark = ok => { const x = Q[i]; store.card(x.k, ok); if (ok) good++; else { missed.add(x.k); Q.splice(Math.min(Q.length, i + 4), 0, x); } i++; open = false; show(); };
  const act = e => { if (e.target.closest('[data-flip]')) flip(); else if (e.target.closest('[data-yes]')) mark(true); else if (e.target.closest('[data-no]')) mark(false); }; v.onclick = act; ctx.leave = () => { v.onclick = null; };
  ctx.keys = e => { if (e.ctrlKey || e.metaKey || e.altKey || e.repeat || ((e.key === ' ' || e.key === 'Enter') && e.target.closest('button,a'))) return; if (!open && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); flip(); } else if (open && (e.key === '1' || e.key === 'ArrowLeft')) mark(false); else if (open && (e.key === '2' || e.key === 'ArrowRight' || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); mark(true); } }; show();
}

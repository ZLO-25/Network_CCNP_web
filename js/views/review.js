import { $, esc } from '../ui.js';
import { store } from '../store.js';
import { session } from './session.js';
const strip = h => h.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
export const plain = strip;
export function reviewView(v, ctx) {
  const due = ctx.plan.due(), n = ctx.plan.batch().length, bad = Object.entries(store.s.q).filter(([n, r]) => r.wrong && ctx.plan.byN.has(+n)).sort((a, b) => b[1].bad - a[1].bad).map(([n]) => +n);
  v.innerHTML = `<div class="page"><h1>複習</h1><section class="cta"><div><b>${due.length} 題到期${n < due.length ? `，今天先做 ${n} 題` : ''}</b><p>答對的題目會在 1、2、4、8、15 天後再出現。答錯的題目當天就會再考。</p></div>${due.length ? '<a class="btn pri" href="#/run/due">開始複習</a>' : ''}</section><h2>錯題本</h2>${bad.length ? `<p class="lead">連續答對兩個不同天，題目就會離開錯題本。</p><a class="btn" href="#/run/wrong">重做全部 ${bad.length} 題</a><div class="rows">${bad.map(k => { const q = ctx.plan.byN.get(k), r = store.s.q[k]; return `<a class="row" href="#/run/${k}"><b>Q${k}</b><span>${esc(strip(q.en).slice(0, 130))}</span><small>錯 ${r.bad} 次</small></a>`; }).join('')}</div>` : '<p class="hint">目前沒有錯題。</p>'}</div>`;
}
export function runView(v, ctx, arg) {
  const list = arg === 'due' ? ctx.plan.batch() : arg === 'wrong' ? Object.entries(store.s.q).filter(([n, r]) => r.wrong && ctx.plan.byN.has(+n)).map(([n]) => +n) : arg.split(',').map(Number).filter(n => ctx.plan.byN.has(n));
  if (!list.length) { v.innerHTML = '<div class="empty"><p>沒有需要複習的題目。</p><a class="btn pri" href="#/map">回到拓樸</a></div>'; return; }
  v.innerHTML = '<div class="page narrow"></div>'; session($(v, '.page'), ctx, list, { strip: list.length > 1, onEnd: (r, box) => { box.innerHTML = `<div class="done"><h2>複習完成</h2><p>作答 ${r.done} 次，答對 ${r.right} 次。</p><a class="btn pri" href="#/map">回到拓樸</a><a class="btn" href="#/review">看錯題本</a></div>`; } });
}

import { $, esc } from '../ui.js';
import { store, sev } from '../store.js';
import { session } from './session.js';
import { Scene } from './scene.js';
import { nextButton } from '../today.js';
const strip = h => h.replace(/<[^>]+>/g, ' ').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim();
export const plain = strip;
const missed = ctx => Object.entries(store.s.q).filter(([n, r]) => r.wrong && ctx.plan.byN.has(+n)).sort((a, b) => b[1].bad - a[1].bad).map(([n]) => +n);
export function reviewView(v, ctx) {
  const due = ctx.plan.due(), n = ctx.plan.batch().length, bad = missed(ctx), by = new Map(); for (const k of bad) { const c = ctx.plan.byN.get(k).c; by.set(c, [...(by.get(c) || []), k]); }
  // The concept with the most to win back comes first.
  const G = [...by].map(([c, l]) => [ctx.bank.concepts[c], l]).sort((a, b) => (b[0]?.pts || 0) * b[1].length - (a[0]?.pts || 0) * a[1].length);
  v.innerHTML = `<div class="page"><h1>複習</h1><section class="cta"><div><b>${n ? `今天 ${n} 題` : due.length ? '今天的份量已完成' : '今天沒有要複習的題目'}${n < due.length ? `（另外 ${due.length - n} 題不急）` : ''}</b><p>答對的題目會在 1、2、4、8、15 天後再出現，加分題從第 4 天開始。答錯的題目當天就會再考。</p></div>${n ? '<a class="btn pri" data-enter href="#/run/due">開始複習</a>' : due.length ? '<a class="btn" href="#/run/due">再多做一輪</a>' : ''}</section><h2>錯題本</h2>${bad.length ? `<p class="lead">依觀念分組，最該補的排最上面。在兩個不同天都答對，題目就會離開錯題本。</p><a class="btn" href="#/run/wrong">重做全部 ${bad.length} 題</a>${G.map(([c, l]) => `<section class="grp"><header>${c ? `<span class="sev ${sev(c.id)}">${sev(c.id)}</span><b>${esc(c.name)}</b><a class="btn sm" href="#/t/${c.id}">看觀念</a>` : '<b>選讀：無線</b>'}<a class="btn sm" href="#/run/${l.join(',')}">重做這 ${l.length} 題</a></header><div class="rows">${l.map(k => { const q = ctx.plan.byN.get(k), r = store.s.q[k]; return `<a class="row" href="#/run/${k}"><b>Q${k}</b><span>${esc(strip(q.en).slice(0, 130))}</span><small>錯 ${r.bad} 次</small></a>`; }).join('')}</div></section>`).join('')}` : '<p class="hint">目前沒有錯題。</p>'}</div>`;
}
export function runView(v, ctx, arg) {
  const list = arg === 'due' ? (l => l.length ? l : ctx.plan.due().slice(0, 40))(ctx.plan.batch()) : arg === 'wrong' ? missed(ctx) : arg.split(',').map(Number).filter(n => ctx.plan.byN.has(n));
  if (!list.length) { v.innerHTML = `<div class="empty"><p>沒有需要複習的題目。</p>${nextButton(ctx)}</div>`; return; }
  v.innerHTML = '<section class="scene"><div class="sc"></div></section><section class="wk scroll"><div class="pane"></div></section>'; const map = new Scene($(v, '.sc'), ctx, '複習'), con = q => ctx.bank.concepts[q.c];
  const S = session($(v, '.pane'), ctx, list, { strip: list.length > 1, onShow: () => map.wait(), onAnswer: q => map.answer(q, con(q)), onEnd: (r, box) => { map.wait(); map.text(''); box.innerHTML = `<div class="done"><h2>這一輪完成</h2><p>作答 ${r.done} 次，答對 ${r.right} 次。</p><div class="btns">${nextButton(ctx)}<a class="btn" href="#/review">看錯題本</a></div></div>`; } });
  ctx.leave = () => { S.leave(); map.clear(); };
}

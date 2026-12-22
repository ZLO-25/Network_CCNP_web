import { el, $, $$, esc } from '../ui.js';
import { Canvas } from '../canvas.js';
import { chassis, DEFS } from '../chassis.js';
import { NODES, VIEW } from '../topology-map.js';
import { mapNodes, mapLinks, ticketRow } from './map.js';
import { session } from './session.js';
import { sev, store } from '../store.js';
import { labById } from '../labs.js';

export function ticketList(v, ctx) {
  const G = [['P1', '最高優先', 0, 10], ['P2', '高', 10, 20], ['P3', '中', 20, 32], ['P4', '加分', 32, 99]];
  v.innerHTML = `<div class="page"><h1>工單</h1><p class="lead">${ctx.bank.concepts.length} 張工單就是 ${ctx.bank.concepts.length} 個觀念，依「官方配分 × 題庫出現比例」估算排序。P1 到 P3 涵蓋 ${ctx.plan.pri.length} 題優先題。</p>${G.map(([k, t, a, b]) => `<section><h2><span class="sev ${k}">${k}</span>${t}</h2><div class="grid3">${ctx.bank.concepts.slice(a, b).map(c => ticketRow(ctx, c)).join('')}</div></section>`).join('')}</div>`;
}
const LEDS = { new: 'off', ok: 'up', due: 'blk', bad: 'bad' };
export function ticketView(v, ctx, arg) {
  const c = ctx.bank.concepts[+arg]; if (!c) return ctx.replace('#/tickets'); const dev = NODES.find(n => n.id === c.dev[0]);
  v.innerHTML = `<section class="scene"><div class="cv"></div><div class="step"><div class="btns"><button class="btn sm" data-p aria-label="上一步">上一步</button><button class="btn sm pri" data-n>下一步</button><button class="btn sm" data-r>重播</button><span class="cnt"></span></div><p class="cap" aria-live="polite"></p></div><div class="fp"><div class="fph"><b>${esc(dev.label)}</b><span>每個埠是這張工單的一題。綠：答對。黃：該複習。紅：答錯。點埠可直接作答。</span></div><div class="fps"></div></div></section>
    <section class="wk scroll"><header><span class="sev ${sev(c.id)}">${sev(c.id)}</span><h1>${esc(c.name)}</h1></header><p class="incident">${esc(c.tk)}</p><div class="seg" role="tablist"><button role="tab" data-t="idea">觀念</button><button role="tab" data-t="quiz">題目</button>${c.lab.length ? '<button role="tab" data-t="lab">LAB</button>' : ''}</div><div class="pane"></div></section>`;
  const nodes = mapNodes(ctx, { badges: false }), cv = new Canvas($(v, '.cv'), { view: VIEW, nodes, links: mapLinks(), label: c.name }); cv.focus([...new Set(c.steps.flatMap(s => s[1].split('>')))]);
  let k = 0; const step = i => { k = (i + c.steps.length) % c.steps.length; const s = c.steps[k]; $(v, '.cap').textContent = s[0]; $(v, '.cnt').textContent = `${k + 1} / ${c.steps.length}`; $(v, '[data-p]').disabled = !k; $(v, '[data-n]').textContent = k === c.steps.length - 1 ? '從頭看' : '下一步'; cv.send(s[1].split('>'), s[2], s[3]); };
  $(v, '[data-p]').onclick = () => step(k - 1); $(v, '[data-n]').onclick = () => step(k + 1); $(v, '[data-r]').onclick = () => step(k); ctx.leave = () => cv.clear();
  let cur = null; const front = () => { const P = c.q.map((n, i) => ({ name: String(n), no: i + 1, used: ctx.plan.state(n) !== 'new', led: LEDS[ctx.plan.state(n)], tip: `第 ${i + 1} 題（Q${n}）${ctx.plan.byN.get(n).p ? '・優先題' : ''}` })); while (P.length < 24) P.push({ name: '', no: '', led: 'off' }); const w = 1000, h = 128; $(v, '.fps').innerHTML = `<svg class="faceplate" viewBox="${-w / 2 - 22} ${-h / 2 - 3} ${w + 44} ${h + 6}" role="group" aria-label="題目面板">${DEFS}${chassis({ kind: 'sw', w, h, model: dev.model || '題目面板', ports: P })}</svg>`; $$(v, '.fps .port').forEach(p => { if (!p.dataset.port) return p.classList.add('empty'); p.classList.toggle('cur', +p.dataset.port === cur); p.setAttribute('tabindex', 0); p.setAttribute('role', 'button'); }); };
  const pane = $(v, '.pane'); let S = null;
  const tab = t => { $$(v, '.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t)); S = null; cur = null; ctx.keys = null; $(v, '.incident').hidden = t === 'quiz'; ({ idea, quiz: () => quiz(), lab })[t](); front(); };
  // What the next round asks: open priority questions, then the other open ones, then everything again.
  const round = () => { const open = l => l.filter(n => ctx.plan.state(n) !== 'ok'), a = open(c.q.filter(n => ctx.plan.byN.get(n).p)), b = open(c.q); return a.length ? a : b.length ? b : c.q; };
  function idea() { const n = round().length; pane.innerHTML = `<table class="cheat"><tbody>${c.cheat.map(([a, b]) => `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table><button class="btn pri" data-q>開始作答（${n} 題）</button>`; $(pane, '[data-q]').onclick = () => tab('quiz'); }
  function quiz(one) {
    let list = round(); if (one) list = [one, ...list.filter(n => n !== one)];
    S = session(pane, ctx, list, { strip: false, onStep: n => { cur = n || null; front(); }, onEnd: (r, box) => { const left = c.q.filter(n => ctx.plan.state(n) !== 'ok').length, T = ctx.plan.ticket(c); box.innerHTML = `<div class="done"><h2>${T.state === 'done' ? '工單已解決' : '這一輪完成'}</h2><p>作答 ${r.done} 次，答對 ${r.right} 次。${r.wrong.length ? `答錯過的 ${r.wrong.length} 題會再安排複習。` : ''}</p>${left ? `<button class="btn pri" data-more>繼續剩下的 ${left} 題</button>` : ''}${c.lab.filter(l => !store.s.lab[l]?.done).map(l => `<a class="btn ${left ? '' : 'pri'}" href="#/lab/${l}">動手做：${esc(labById[l].title)}</a>`).join('')}<a class="btn" href="#/t/${(c.id + 1) % ctx.bank.concepts.length}">下一張工單</a></div>`; $(box, '[data-more]')?.addEventListener('click', () => quiz()); } });
  }
  function lab() { pane.innerHTML = c.lab.map(l => `<a class="labc" href="#/lab/${l}"><b>${esc(labById[l].title)}</b><small>${esc(labById[l].en)}・約 ${labById[l].min} 分鐘${store.s.lab[l]?.done ? '・已完成' : ''}</small></a>`).join(''); }
  $(v, '.seg').onclick = e => { const b = e.target.closest('[data-t]'); if (b) tab(b.dataset.t); };
  const jump = e => { const n = +e.target.closest('.port')?.dataset.port; if (!n) return; if (S) S.jump(n); else { tab('quiz'); quiz(n); } }; $(v, '.fps').onclick = jump; $(v, '.fps').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); jump(e); } };
  tab('idea'); step(0);
}

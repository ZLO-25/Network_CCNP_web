import { $, $$, esc } from '../ui.js';
import { chassis, DEFS } from '../chassis.js';
import { NODES } from '../topology-map.js';
import { ticketRow } from './map.js';
import { session } from './session.js';
import { Scene } from './scene.js';
import { sev, store } from '../store.js';
import { labById } from '../labs.js';
import { nextButton } from '../today.js';

export function ticketList(v, ctx) {
  const G = [['P1', '最高優先', 0, 10], ['P2', '高', 10, 20], ['P3', '中', 20, 32], ['P4', '加分', 32, 99]], sum = (a, b) => Math.round(ctx.bank.concepts.slice(a, b).reduce((s, c) => s + c.pts, 0));
  v.innerHTML = `<div class="page"><h1>工單</h1><p class="lead">${ctx.bank.concepts.length} 張工單就是 ${ctx.bank.concepts.length} 個觀念，依「官方配分 × 題庫出現比例」估算排序。由上往下做最划算。</p>${G.map(([k, t, a, b]) => `<section><h2><span class="sev ${k}">${k}</span>${t}<small>約占 ${sum(a, b)} 分考點</small></h2><div class="grid3">${ctx.bank.concepts.slice(a, b).map(c => ticketRow(ctx, c)).join('')}</div></section>`).join('')}</div>`;
}
const LEDS = { new: 'off', ok: 'up', due: 'blk', bad: 'bad' };
// Key points. Covered: think first, then open each answer.
export const recall = (c, cover) => `<table class="cheat ${cover ? 'cover' : ''}"><tbody>${c.cheat.map(([a, b]) => `<tr><th>${esc(a)}</th><td><button class="veil">先想答案，再點開</button><span>${esc(b)}</span></td></tr>`).join('')}</tbody></table>`;
export const uncover = e => { const b = e.target.closest('.veil'); if (b) b.parentElement.classList.add('open'); return !!b; };

export function ticketView(v, ctx, arg) {
  const c = ctx.bank.concepts[+arg]; if (!c) return ctx.replace('#/tickets'); const P = ctx.plan, dev = NODES.find(n => n.id === c.dev[0]);
  v.innerHTML = `<section class="scene"><div class="sc"></div><div class="fp"><div class="fph"><b>${esc(dev.label)}</b><span>每個埠是一題。綠：答對。黃：該複習。紅：答錯。點埠可直接作答。</span></div><div class="fps"></div></div></section>
    <section class="wk scroll"><header><span class="sev ${sev(c.id)}">${sev(c.id)}</span><h1>${esc(c.name)}</h1></header><p class="incident">${esc(c.tk)}</p><div class="seg" role="tablist"><button role="tab" data-t="idea">觀念</button><button role="tab" data-t="quiz">題目</button>${c.lab.length ? '<button role="tab" data-t="lab">LAB</button>' : ''}</div><div class="pane"></div></section>`;
  const map = new Scene($(v, '.sc'), ctx, c.name), pane = $(v, '.pane'); let S = null, cur = null; ctx.leave = () => { S?.leave(); map.clear(); };
  // Today's share of this ticket if the plan has one, otherwise everything still open.
  const list = () => P.now.tickets.find(x => x.c === c)?.q || P.round(c);
  const front = () => { const L = c.q.map((n, i) => ({ name: String(n), no: i + 1, used: P.state(n) !== 'new', led: LEDS[P.state(n)], tip: `第 ${i + 1} 題（Q${n}）${P.byN.get(n).p ? '・優先題' : P.byN.get(n).lead ? '・代表題' : ''}` })); while (L.length < 24) L.push({ name: '', no: '', led: 'off' }); const w = 1000, h = 128; $(v, '.fps').innerHTML = `<svg class="faceplate" viewBox="${-w / 2 - 22} ${-h / 2 - 3} ${w + 44} ${h + 6}" role="group" aria-label="題目面板">${DEFS}${chassis({ kind: 'sw', w, h, model: dev.model || '題目面板', ports: L })}</svg>`; $$(v, '.fps .port').forEach(p => { if (!p.dataset.port) return p.classList.add('empty'); p.classList.toggle('cur', +p.dataset.port === cur); p.setAttribute('tabindex', 0); p.setAttribute('role', 'button'); }); };
  const tab = (t, one) => { S?.leave(); $$(v, '.seg button').forEach(b => b.setAttribute('aria-selected', b.dataset.t === t)); S = null; cur = null; ctx.keys = null; $(v, '.incident').hidden = t === 'quiz'; ({ idea, quiz, lab })[t](one); front(); };
  function idea() {
    const n = list().length, back = P.ticket(c).state !== 'open';
    pane.innerHTML = `<div class="ph2"><h2>重點</h2><button class="btn sm" data-cover>${back ? '全部顯示' : '遮住答案，考考自己'}</button></div>${recall(c, back)}<button class="btn" data-q>開始作答（${n} 題）</button>`;
    const start = $(pane, '[data-q]'), tbl = $(pane, '.cheat'), cv = $(pane, '[data-cover]'); start.onclick = () => tab('quiz'); tbl.onclick = uncover;
    cv.onclick = () => { const on = tbl.classList.toggle('cover'); $$(tbl, '.open').forEach(x => x.classList.remove('open')); cv.textContent = on ? '全部顯示' : '遮住答案，考考自己'; };
    // One main button at a time: first the animation steps, then the questions.
    const w = map.walk(c, last => { start.classList.toggle('pri', last); start.toggleAttribute('data-enter', last); }); ctx.keys = e => { if (e.key === 'ArrowRight') w.move(1); else if (e.key === 'ArrowLeft') w.move(-1); };
  }
  function quiz(one) {
    let Q = list(); if (one) Q = [one, ...Q.filter(n => n !== one)]; map.wait(c);
    S = session(pane, ctx, Q, { strip: false, onStep: n => { cur = n || null; front(); }, onShow: () => map.wait(c), onAnswer: q => map.answer(q, c), onEnd: (r, box) => {
      const T = P.ticket(c), more = c.q.filter(n => P.state(n) !== 'ok').length, labs = c.lab.filter(l => !store.s.lab[l]?.done);
      box.innerHTML = `<div class="done"><h2>${T.state === 'done' ? '工單已解決' : '這一輪完成'}</h2><p>作答 ${r.done} 次，答對 ${r.right} 次。${r.wrong.length ? `答錯過的 ${r.wrong.length} 題會再安排複習。` : ''}</p><div class="btns">${nextButton(ctx)}</div><div class="btns">${labs.map(l => `<a class="btn" href="#/lab/${l}">LAB：${esc(labById[l].title)}</a>`).join('')}${more ? `<button class="btn" data-more>這張再多做 ${list().length} 題</button>` : ''}</div></div>`; $(box, '[data-more]')?.addEventListener('click', () => tab('quiz')); map.walk(c, () => $$(v, '.step [data-enter]').forEach(b => { b.removeAttribute('data-enter'); b.classList.remove('pri'); }));
    } });
  }
  function lab() { map.walk(c); pane.innerHTML = c.lab.map(l => `<a class="labc" href="#/lab/${l}"><b>${esc(labById[l].title)}</b><small>${esc(labById[l].en)}・約 ${labById[l].min} 分鐘${store.s.lab[l]?.done ? '・已完成' : ''}</small></a>`).join(''); }
  $(v, '.seg').onclick = e => { const b = e.target.closest('[data-t]'); if (b) tab(b.dataset.t); };
  const jump = e => { const n = +e.target.closest('.port')?.dataset.port; if (!n) return; if (S) S.jump(n); else tab('quiz', n); }; $(v, '.fps').onclick = jump; $(v, '.fps').onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); jump(e); } };
  tab('idea');
}

import { el, $, $$, esc } from '../ui.js';
import { Canvas } from '../canvas.js';
import { NODES, LINKS, ZONES, VIEW, ABOUT } from '../topology-map.js';
import { store, sev } from '../store.js';
import { LABS, labById } from '../labs.js';

export const ledOf = t => t.state === 'done' ? 'up' : t.bad ? 'bad' : t.state === 'work' ? 'blk' : 'off';
// Map nodes with live state: the badge counts open tickets, the port LEDs show each ticket of that device.
export function mapNodes(ctx, { badges = true } = {}) {
  return NODES.map(n => {
    const C = ctx.bank.concepts.filter(c => c.dev[0] === n.id), T = C.map(c => ctx.plan.ticket(c)); const open = T.filter(t => t.state !== 'done').length, bad = T.some(t => t.bad);
    const wired = LINKS.filter(l => l[0] === n.id || l[1] === n.id).length; const ports = Array.from({ length: n.n || 0 }, (_, i) => ({ name: 'p' + i, used: i < wired, led: i < wired ? 'up' : 'off' }));
    return { ...n, ports, sys: bad ? 'bad' : open ? 'blk' : 'up', ...(badges && open ? { badge: open, tone: bad ? 'bad' : T.some(t => t.state === 'work') ? 'work' : '' } : {}) };
  });
}
export const mapLinks = () => LINKS.map(([a, b, x]) => ({ a, b, dash: x === 1, fat: x === 2 }));
export const ticketRow = (ctx, c, extra = '') => { const t = ctx.plan.ticket(c); return `<a class="tk ${t.state}" href="#/t/${c.id}"><span class="sev ${sev(c.id)}">${sev(c.id)}</span><span class="tn"><b>${esc(c.name)}</b><small>${extra || `${t.good}/${t.total} 題`}</small></span><i class="lamp1 ${ledOf(t)}" title="${{ done: '已解決', work: '處理中', open: '未開始' }[t.state]}"></i></a>`; };

export function mapView(v, ctx) {
  v.innerHTML = `<section class="mapbox"><div class="cv"></div><div class="legend"><span><i class="lamp1 off"></i>未開始</span><span><i class="lamp1 blk"></i>處理中</span><span><i class="lamp1 bad"></i>有答錯</span><span><i class="lamp1 up"></i>已解決</span><span>數字是這台設備的未結工單</span></div></section><aside class="side"></aside>`;
  const side = $(v, '.side'), cv = new Canvas($(v, '.cv'), { view: VIEW, zones: ZONES, nodes: mapNodes(ctx), links: mapLinks(), onNode: id => device(id), label: '公司網路拓樸' });
  const sel = id => { cv.nodes.forEach(n => { n.sel = n.id === id; }); $$(cv.svg, '.node').forEach(e => e.classList.toggle('sel', e.dataset.node === id)); };
  function shift() {
    sel(null); const n = ctx.plan.now, L = LABS.filter(l => store.s.lab[l.id]?.done).length, want = ctx.bank.concepts.filter(c => c.lab.some(x => !store.s.lab[x]?.done)).sort((a, b) => { const f = c => ctx.plan.ticket(c).state === 'open' ? 1 : 0; return f(a) - f(b) || a.id - b.id; })[0], lab = want && labById[want.lab.find(x => !store.s.lab[x]?.done)];
    const meter = (t, a, b) => `<div class="meter"><span>${t}</span><progress max="${b}" value="${a}"></progress><b>${a}/${b}</b></div>`;
    side.innerHTML = `<h2>今天的值班</h2><p class="lead">${n.left <= 0 ? '考試日到了。看過錯題就上場。' : n.stage === 1 ? `第一階段：先拿穩 ${ctx.plan.pri.length} 題優先題。${n.late ? '進度落後，今天的量已調高，優先題會延到後半段繼續做。' : ''}` : n.stage === 2 ? `第二階段：優先題都做過了，繼續加分題。${n.skip ? `以每天最多 40 題計算，排序最低的 ${n.skip} 題會來不及做，可以略過。` : ''}` : n.restDone < ctx.plan.rest.length ? `最後階段：還有 ${ctx.plan.rest.length - n.restDone} 題加分題沒做，考前以複習和模擬考為主。` : '最後階段：模擬考與複習。'}</p>${store.s.running ? '<a class="btn pri" href="#/exam">模擬考進行中，回去作答</a>' : ''}
      <ol class="todo"><li class="${n.due.length ? '' : 'done'}"><div><b>1. 複習到期題</b><small>${n.due.length ? `${n.batch.length} 題${n.batch.length < n.due.length ? `（共 ${n.due.length} 題，分幾天做）` : ''}` : '今天沒有到期的題目'}</small></div>${n.due.length ? '<a class="btn pri" href="#/run/due">開始複習</a>' : ''}</li>
      <li class="${n.stage === 3 || !n.need ? 'done' : ''}"><div><b>2. 處理工單</b><small>${n.stage === 3 ? '新題到此為止' : n.need ? `今天還要做 ${n.need} 題新題` : `今天的 ${n.quota} 題已完成`}</small></div></li>${n.tickets.length ? `<li class="tks">${n.tickets.slice(0, 5).map(t => ticketRow(ctx, t.c, `${t.q.length} 題新題`)).join('')}</li>` : ''}
      ${lab ? `<li><div><b>3. 動手做 LAB</b><small>${esc(lab.title)}，約 ${lab.min} 分鐘</small></div><a class="btn" href="#/lab/${lab.id}">開始</a></li>` : ''}${n.mock || n.stage === 3 ? '<li><div><b>4. 模擬考</b><small>考前四天，每天一次</small></div><a class="btn" href="#/exam">開始</a></li>' : ''}</ol>
      <h3>進度</h3>${meter('優先題', n.priDone, ctx.plan.pri.length)}${meter('加分題', n.restDone, ctx.plan.rest.length)}${meter('LAB', L, LABS.length)}<p class="hint">點拓樸上的任何設備，就會看到它的工單。</p>`;
  }
  function device(id) {
    sel(id); const n = NODES.find(x => x.id === id), main = ctx.bank.concepts.filter(c => c.dev[0] === id), also = ctx.bank.concepts.filter(c => c.dev.slice(1).includes(id));
    side.innerHTML = `<button class="btn sm" data-back>回到今天的值班</button><h2>${esc(n.label)}${n.model ? `<small>${esc(n.model)}</small>` : ''}</h2><p class="lead">${esc(ABOUT[id] || '')}</p>${main.length ? `<h3>這台設備的工單</h3><div class="tks">${main.map(c => ticketRow(ctx, c)).join('')}</div>` : ''}${also.length ? `<h3>相關工單</h3><div class="tks">${also.map(c => ticketRow(ctx, c)).join('')}</div>` : ''}${main.length + also.length ? '' : '<p class="hint">這台設備目前沒有工單。</p>'}`; $(side, '[data-back]').onclick = shift; side.scrollTop = 0;
  }
  shift();
}

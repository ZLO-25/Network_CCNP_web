import { el, $, $$, esc } from '../ui.js';
import { Canvas } from '../canvas.js';
import { NODES, LINKS, ZONES, VIEW, ABOUT } from '../topology-map.js';
import { store, sev, dayToDate } from '../store.js';
import { LABS } from '../labs.js';
import { shift, mins, label, ready } from '../today.js';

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
  const md = d => dayToDate(d).slice(5).replace('-', '/').replace(/^0/, '').replace('/0', '/');
  const ICON = { cards: 'ops', review: 'ops', exam: 'ops', run: 'ops' };
  function home() {
    sel(null); const { now: n, steps, next, min } = shift(ctx), P = ctx.plan, L = LABS.filter(l => store.s.lab[l.id]?.done).length, pts = Math.round(P.points), pace = store.s.pace || 0;
    const stage = n.past ? '考試日已經過了。還要考的話，請到「設定」改日期。' : n.left <= 0 ? '考試日到了。看過錯題就上場。' : n.stage === 1 ? `第一階段：拿穩 ${P.pri.length} 題優先題` : n.stage === 2 ? n.leadLeft ? '第二階段：補齊其餘觀念的代表題' : '第二階段：加分題' : '最後階段：複習與模擬考';
    const extra = P.bank.concepts.find(c => P.ticket(c).state !== 'done') || P.bank.concepts[0];
    side.innerHTML = `<h2>今天的值班</h2><p class="lead">${stage}</p>
      ${ready() ? '<p class="good">完整模擬考已連續兩次 85% 以上，可以把考試提前。</p>' : ''}
      ${next ? `<a class="btn pri go" data-enter href="${next.go}"><b>${next.k === 'run' || steps.some(x => x.done) || n.did ? '繼續' : '開始'}</b><span>${esc(label(next))}</span></a><p class="hint mid">今天還剩${mins(min)}</p>` : `<p class="good">今天的值班完成了。</p><a class="btn go" href="#/t/${extra.id}"><b>還有力氣？</b><span>${esc(extra.name)}</span></a>`}
      <ol class="todo">${steps.map(x => `<li class="${x.done ? 'done' : x.off ? 'off' : x === next ? 'cur' : ''}"><i class="mark"></i><div><b>${x.t}</b><small>${esc(x.s)}${x.done || x.off ? '' : `・${mins(x.min)}`}</small></div>${x.done || x === next ? '' : `<a class="btn sm" href="${x.go}">開始</a>`}${x.skip && !x.done && !x.off ? `<button class="lnk" data-skip="${x.k}">今天略過</button>` : ''}</li>`).join('')}</ol>
      ${n.late ? '<p class="hint">進度落後，今天的量已調高。</p>' : ''}${n.skip ? `<p class="hint">照這個速度，排序最低的 ${n.skip} 題會來不及做，可以略過。</p>` : ''}
      <h3>考點掌握</h3><div class="goal"><b>${pts}<small>／100 分</small></b><div class="track" role="img" aria-label="已掌握 ${pts} 分，建議目標 80 分"><i style="width:${pts}%"></i><u></u></div><small>建議目標 80。答對一次算一半，隔天以後再答對才算全部。這是估算，不是考試分數。</small></div>
      ${n.stage < 3 && n.left > 4 ? `<h3>每天新題</h3><div class="seg2" role="group" aria-label="每天新題數">${[0, 20, 30, 40].filter(x => !x || x > n.auto || x === pace).map(x => `<button data-pace="${x}" aria-pressed="${x === pace}">${x ? x + ' 題' : `照計畫（${n.auto} 題）`}</button>`).join('')}</div>${n.eta ? `<p class="hint">照這個量，${n.stage === 1 ? `${P.pri.length} 題優先題` : '代表題'}在 ${md(n.eta)} 做完。</p>` : ''}` : ''}
      <p class="hint tally">優先題 ${n.priDone}/${P.pri.length}　加分題 ${n.restDone}/${P.rest.length}　LAB ${L}/${LABS.length}</p>`;
    const id = !next ? null : next.k === 'ticket' ? next.c?.dev[0] : next.k === 'lab' ? P.bank.concepts.find(c => '#/lab/' + c.lab.find(l => next.go.endsWith('/' + l)) === next.go)?.dev[0] : ICON[next.k];
    cv.call(id, next?.k === 'ticket' ? '待處理工單' : next?.k === 'lab' ? '動手做 LAB' : '下一步', next ? next.k === 'ticket' ? next.c.name : next.k === 'lab' ? next.s : label(next) : '', () => ctx.go(next.go));
  }
  side.onclick = e => { const p = e.target.closest('[data-pace]'), s = e.target.closest('[data-skip]'); if (p) store.setPace(+p.dataset.pace); else if (s) store.skip(s.dataset.skip); else return; home(); ctx.refresh(); };
  function device(id) {
    sel(id); cv.call(null); const n = NODES.find(x => x.id === id), main = ctx.bank.concepts.filter(c => c.dev[0] === id), also = ctx.bank.concepts.filter(c => c.dev.slice(1).includes(id));
    side.innerHTML = `<button class="btn sm" data-back>回到今天的值班</button><h2>${esc(n.label)}${n.model ? `<small>${esc(n.model)}</small>` : ''}</h2><p class="lead">${esc(ABOUT[id] || '')}</p>${main.length ? `<h3>這台設備的工單</h3><div class="tks">${main.map(c => ticketRow(ctx, c)).join('')}</div>` : ''}${also.length ? `<h3>相關工單</h3><div class="tks">${also.map(c => ticketRow(ctx, c)).join('')}</div>` : ''}${main.length + also.length ? '' : '<p class="hint">這台設備目前沒有工單。</p>'}`; $(side, '[data-back]').onclick = home; side.scrollTop = 0;
  }
  home(); ctx.synced = home;
}

// Draws a topology (company map, ticket scene or lab) and moves packets along it.
import { chassis, DEFS, LED, esc } from './chassis.js';
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const COLOR = { ok: '#0B7A4B', bad: '#C8372D', ctl: '#0B5C7A' };
export class Canvas {
  // nodes: {id,kind,x,y,w,h,label,model,ports}, links: {a,b,style,ea,eb,cut}
  constructor(host, { view, zones = [], nodes, links, onNode, onLink, label }) {
    this.host = host; this.nodes = new Map(nodes.map(n => [n.id, n])); this.links = links; this.zones = zones; this.view = view; this.run = 0;
    host.innerHTML = `<svg class="topo" viewBox="${view.length > 2 ? view.join(' ') : `0 0 ${view[0]} ${view[1]}`}" preserveAspectRatio="xMidYMid meet" role="group" aria-label="${esc(label || 'topology')}">${DEFS}<g class="zones"></g><g class="links"></g><g class="nodes"></g><g class="calls"></g><g class="fx"></g></svg>`;
    this.svg = host.firstElementChild; this.draw();
    const act = e => { const n = e.target.closest('[data-node]'), l = e.target.closest('[data-link]'); if (n && onNode) onNode(n.dataset.node, e); else if (l && onLink) onLink(+l.dataset.link, e); };
    this.svg.addEventListener('click', act); this.svg.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); act(e); } });
    this.pick = { node: !!onNode, link: !!onLink };
    if (onNode || onLink) this.draw();
  }
  draw() {
    const $ = c => this.svg.querySelector('.' + c), P = this.pick || {};
    $('zones').innerHTML = this.zones.map(z => `<rect x="${z.x}" y="${z.y}" width="${z.w}" height="${z.h}" rx="10"/><text x="${z.x + 14}" y="${z.y + 22}">${esc(z.t)}<tspan dx="8" class="en">${esc(z.e)}</tspan></text>`).join('');
    const pairs = new Map(); $('links').innerHTML = this.links.map((l, i) => { const k = [l.a, l.b].sort().join('|'), same = this.links.filter(x => [x.a, x.b].sort().join('|') === k).length, no = pairs.get(k) || 0; pairs.set(k, no + 1); const [p, q] = this.ends(l, same > 1 ? (no - (same - 1) / 2) * 16 : 0); l.p = p; l.q = q;
      const mx = (p[0] + q[0]) / 2, my = (p[1] + q[1]) / 2; const dot = (c, t) => { if (!c) return ''; const x = p[0] + (q[0] - p[0]) * t, y = p[1] + (q[1] - p[1]) * t; return `<circle cx="${x}" cy="${y}" r="5" fill="${LED[c]}" stroke="#fff" stroke-width="1.6"/>`; };
      const len = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, off = same > 1 ? no - (same - 1) / 2 : 0, sx = Math.sign(-(q[1] - p[1]) * off), sy = Math.sign((q[0] - p[0]) * off);
      // A port name sits next to its own light, on the same side of the cable at both ends: beside steep cables, above others.
      const vx = q[0] - p[0], vy = q[1] - p[1], dx = Math.abs(vx), dy = Math.abs(vy), hz = dx > dy * 1.4, flat = dy < 16, t = Math.min(l.ta || l.tb ? hz ? .3 : .24 : .2, (l.ta || l.tb ? hz ? 46 : 34 : 26) / len);
      const tag = (s, u) => { if (!s) return ''; const x = p[0] + vx * u, y = p[1] + vy * u, low = off && sy > 0, fall = vx * vy > 0; let tx, ty, an; if (!hz) { const right = off ? sx > 0 : true; [tx, ty, an] = [right ? 10 : -10, 4, right ? 'start' : 'end']; } else if (flat && len < 160) { const far = u > .5, below = off ? low : far && l.ta; return `<text class="ptag" x="${(far ? q[0] - 12 * Math.sign(vx) : p[0] + 12 * Math.sign(vx)).toFixed(1)}" y="${(y + (below ? 18 : -10)).toFixed(1)}" text-anchor="${far === vx > 0 ? 'end' : 'start'}">${esc(s)}</text>`; } else if (flat) [tx, ty, an] = [0, low ? 18 : -10, 'middle']; else { const right = fall !== !!low; [tx, ty, an] = [right ? 7 : -7, low ? 15 : -6, right ? 'start' : 'end']; } return `<text class="ptag" x="${(x + tx).toFixed(1)}" y="${(y + ty).toFixed(1)}" text-anchor="${an}">${esc(s)}</text>`; };
      return `<g data-link="${i}" class="link ${l.dash ? 'dash' : ''} ${l.cut ? 'cut' : ''} ${l.fat ? 'fat' : ''}" ${P.link ? `tabindex="0" role="button" aria-label="${esc(l.a)} – ${esc(l.b)} ${l.cut ? '線已拔除，按下可插回' : '按下可拔線'}"` : ''}><path class="hit" d="M${p}L${q}"/><path class="wire" d="M${p}L${q}"/>${dot(l.ea, t)}${dot(l.eb, 1 - t)}${tag(l.ta, t)}${tag(l.tb, 1 - t)}${l.cut ? `<g transform="translate(${mx} ${my})"><circle r="11" fill="#fff" stroke="${COLOR.bad}" stroke-width="2"/><path d="M-4-4 4 4M4-4-4 4" stroke="${COLOR.bad}" stroke-width="2.4"/></g>` : ''}</g>`; }).join('');
    $('nodes').innerHTML = [...this.nodes.values()].map(n => `<g data-node="${n.id}" class="node k-${n.kind} ${n.sel ? 'sel' : ''} ${n.dim ? 'dim' : ''}" transform="translate(${n.x} ${n.y})" ${P.node ? `tabindex="0" role="button" aria-label="${esc(n.label)}${n.badge ? '，未結工單 ' + n.badge : ''}"` : ''}><rect class="halo" x="${-(n.w || n.h * 1.24) / 2 - 9}" y="${-n.h / 2 - 9}" width="${(n.w || n.h * 1.24) + 18}" height="${n.h + 18 + 20}" rx="8"/>${chassis(n)}${n.kind === 'cloud' ? `<text class="nl in" y="${n.h * .16}">${esc(n.label)}</text>` : `<text class="nl" y="${n.h / 2 + 17}">${esc(n.label)}</text>`}${n.badge ? `<g transform="translate(${(n.w || n.h * 1.24) / 2 + 2} ${-n.h / 2 - 2})"><rect class="bdg ${n.tone || ''}" x="${-11 - (n.badge > 9 ? 3 : 0)}" y="-10" width="${22 + (n.badge > 9 ? 6 : 0)}" height="20" rx="10"/><text class="bt ${n.tone || ''}" y="4.5">${n.badge}</text></g>` : ''}</g>`).join('');
  }
  ends(l, off) { const a = this.nodes.get(l.a), b = this.nodes.get(l.b), dx = b.x - a.x, dy = b.y - a.y, L = Math.hypot(dx, dy) || 1, ox = -dy / L * off, oy = dx / L * off;
    const edge = (n, x, y, s) => { const hw = (n.w || n.h * 1.24) / 2 + 2, up = s * y < 0, hh = n.h / 2 + (up || n.kind === 'cloud' ? 2 : 22), t = Math.min(x ? hw / Math.abs(x) : 9, y ? hh / Math.abs(y) : 9); return [n.x + s * x * t + ox, n.y + s * y * t + oy].map(v => +v.toFixed(1)); };
    return [edge(a, dx, dy, 1), edge(b, dx, dy, -1)]; }
  focus(ids) { // zoom to these nodes
    if (!ids?.length) { this.svg.setAttribute('viewBox', `0 0 ${this.view[0]} ${this.view[1]}`); return; }
    const N = ids.map(i => this.nodes.get(i)).filter(Boolean); let x0 = Math.min(...N.map(n => n.x - (n.w || 60) / 2)) - 36, x1 = Math.max(...N.map(n => n.x + (n.w || 60) / 2)) + 36, y0 = Math.min(...N.map(n => n.y - n.h / 2)) - 70, y1 = Math.max(...N.map(n => n.y + n.h / 2)) + 60;
    const w = Math.max(520, x1 - x0), h = Math.max(320, y1 - y0); const cx = Math.min(Math.max((x0 + x1) / 2, w / 2), Math.max(w / 2, this.view[0] - w / 2)), cy = Math.min(Math.max((y0 + y1) / 2, h / 2), Math.max(h / 2, this.view[1] - h / 2)); this.svg.setAttribute('viewBox', `${cx - w / 2} ${cy - h / 2} ${w} ${h}`);
  }
  // A speech bubble above one device: the next thing to do. Pressing it runs act.
  call(id, head, text, act) {
    const n = this.nodes.get(id), g = this.svg.querySelector('.calls'); if (!n) { g.innerHTML = ''; return; }
    const wide = t => [...t].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 15 : 8.2), 0), w = Math.max(wide(head), wide(text)) + 30, h = 52, half = m => (m.w || m.h * 1.24) / 2;
    // Above the device if that hides no other device, else below, to its left or to its right.
    const mid = Math.min(Math.max(n.x, w / 2 + 6), this.view[0] - w / 2 - 6), side = half(n) + 24 + w / 2, at = [[mid, n.y - n.h / 2 - 13 - h, 'S'], [mid, n.y + n.h / 2 + 43, 'N'], [n.x - side, n.y - h / 2, 'E'], [n.x + side, n.y - h / 2, 'W']];
    const free = ([x, y]) => x >= w / 2 && x <= this.view[0] - w / 2 && y >= 0 && y + h <= this.view[1] && ![...this.nodes.values()].some(m => m !== n && Math.abs(m.x - x) < half(m) + w / 2 && y < m.y + m.h / 2 + 26 && y + h > m.y - m.h / 2);
    const [x, top, to] = at.find(free) || at[0], tip = n.x - x, a = w / 2, k = (d, p) => d === to ? p : '';
    const box = `M${8 - a} 0${k('N', `H${tip - 9}L${tip} -11L${tip + 9} 0`)}H${a - 8}q8 0 8 8${k('E', `V${h / 2 - 9}L${a + 11} ${h / 2}L${a} ${h / 2 + 9}`)}V${h - 8}q0 8-8 8${k('S', `H${tip + 9}L${tip} ${h + 11}L${tip - 9} ${h}`)}H${8 - a}q-8 0-8-8${k('W', `V${h / 2 + 9}L${-a - 11} ${h / 2}L${-a} ${h / 2 - 9}`)}V8q0-8 8-8z`;
    g.innerHTML = `<rect class="ring" x="${n.x - half(n) - 9}" y="${n.y - n.h / 2 - 9}" width="${half(n) * 2 + 18}" height="${n.h + 38}" rx="8"/><g class="call" tabindex="0" role="button" aria-label="${esc(head)}：${esc(text)}" transform="translate(${x} ${top})"><path d="${box}"/><text class="h" y="20">${esc(head)}</text><text y="40">${esc(text)}</text></g>`;
    const b = g.querySelector('.call'); b.onclick = e => { e.stopPropagation(); act(); }; b.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); act(); } };
  }
  clear() { this.run++; this.svg.querySelector('.fx').innerHTML = ''; this.svg.querySelectorAll('.node.dim,.node.lit').forEach(e => e.classList.remove('dim', 'lit')); }
  // Moves one packet along node ids; resolves when it arrives. kind: ok | bad | ctl
  async send(path, kind = 'ok', label = '', { back = false, dim = true } = {}) {
    this.clear(); const id = this.run, fx = this.svg.querySelector('.fx'), col = COLOR[kind]; const pts = path.map(p => this.nodes.get(p)).filter(Boolean); if (!pts.length) return; const on = new Set(path);
    if (dim) this.svg.querySelectorAll('.node').forEach(e => e.classList.toggle('dim', !on.has(e.dataset.node)));
    const line = pts.map(n => [n.x, n.y]); const mk = pts.length < 2 ? '' : `<path d="M${line.join('L')}" class="trace ${this.wired(path) ? '' : 'tunnel'}" stroke="${col}"/>`;
    const lw = Math.max(30, [...label].reduce((a, c) => a + (c.charCodeAt(0) > 255 ? 13 : 7.6), 18)); const last = line.at(-1);
    fx.innerHTML = `${mk}<g class="pkt"><rect x="${-lw / 2}" y="-13" width="${lw}" height="26" rx="5" fill="${col}"/><text y="4.5">${esc(label)}</text></g>`; const g = fx.querySelector('.pkt'), put = (x, y) => g.setAttribute('transform', `translate(${x} ${y - 34})`);
    const end = () => { put(...last); if (kind === 'bad') fx.insertAdjacentHTML('beforeend', `<g transform="translate(${last[0]} ${last[1]})"><circle r="15" fill="#fff" stroke="${col}" stroke-width="3"/><path d="M-6-6 6 6M6-6-6 6" stroke="${col}" stroke-width="3.4" stroke-linecap="round"/></g>`); };
    const go = back ? [...line, ...line.slice(0, -1).reverse()] : line; if (calm.matches || go.length < 2) { end(); return; }
    const seg = go.slice(1).map((p, i) => Math.hypot(p[0] - go[i][0], p[1] - go[i][1])), tot = seg.reduce((a, b) => a + b, 0), ms = Math.min(3200, 500 + tot * 2.1);
    await new Promise(done => { let t0; const step = t => { if (id !== this.run || !fx.isConnected) return done(); t0 ??= t; let d = Math.min(1, (t - t0) / ms) * tot, i = 0; while (i < seg.length - 1 && d > seg[i]) d -= seg[i++]; const f = seg[i] ? Math.min(1, d / seg[i]) : 1; put(go[i][0] + (go[i + 1][0] - go[i][0]) * f, go[i][1] + (go[i + 1][1] - go[i][1]) * f); if (t - t0 < ms) requestAnimationFrame(step); else { if (!back) end(); done(); } }; requestAnimationFrame(step); });
  }
  wired(path) { return path.every((p, i) => !i || this.links.some(l => (l.a === p && l.b === path[i - 1]) || (l.b === p && l.a === path[i - 1]))); }
}

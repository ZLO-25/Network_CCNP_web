// Hardware drawn as SVG. chassis() returns markup for one device front, centred on 0,0.
// ports: [{ name, short, led: 'up'|'blk'|'err'|'off', used }]
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
export const LED = { up: '#37D67A', blk: '#F5A524', err: '#F5A524', bad: '#FF5A4F', off: '#3A444C' };
export const DEFS = `<defs>
<linearGradient id="gMetal" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4A555E"/><stop offset=".08" stop-color="#343D45"/><stop offset=".9" stop-color="#20272D"/><stop offset="1" stop-color="#14191D"/></linearGradient>
<linearGradient id="gLight" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#F4F6F7"/><stop offset=".12" stop-color="#DDE2E5"/><stop offset=".9" stop-color="#C3CACE"/><stop offset="1" stop-color="#9BA5AB"/></linearGradient>
<linearGradient id="gJack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#05080A"/><stop offset="1" stop-color="#1B2227"/></linearGradient>
<linearGradient id="gSfp" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C6CDD1"/><stop offset="1" stop-color="#7C878E"/></linearGradient>
<linearGradient id="gScreen" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2A7FA3"/><stop offset="1" stop-color="#0B3F57"/></linearGradient>
<pattern id="pVent" width="4" height="4" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.05" fill="#0C1013"/></pattern>
</defs>`;
const rj45 = (x, y, s, p, flip) => { // s = jack width
  const h = s * .82, n = 8, k = flip ? -1 : 1; const pins = s > 14 ? Array.from({ length: n }, (_, i) => `<rect x="${(-s * .3 + i * s * .6 / (n - 1) - s * .018).toFixed(2)}" y="${(-h * .4).toFixed(2)}" width="${(s * .036).toFixed(2)}" height="${(h * .26).toFixed(2)}" fill="#D9A441"/>`).join('') : '';
  const plug = p.used ? `<rect x="${-s * .33}" y="${-h * .3}" width="${s * .66}" height="${h * .72}" rx="${s * .05}" fill="#6FA8C2" stroke="#3F7690" stroke-width="${s * .04}"/><rect x="${-s * .12}" y="${h * .05}" width="${s * .24}" height="${h * .37}" fill="#4C86A0"/>` : '';
  return `<g class="port" data-port="${esc(p.name)}" transform="translate(${x} ${y})"><title>${esc(p.tip || p.name)}</title><rect x="${-s / 2}" y="${-h / 2}" width="${s}" height="${h}" rx="${s * .06}" fill="#8C979E"/><g transform="scale(1 ${k})"><path d="M${-s * .42} ${-h * .42}H${s * .42}V${h * .22}H${s * .2}V${h * .42}H${-s * .2}V${h * .22}H${-s * .42}Z" fill="url(#gJack)"/>${pins}${plug}</g></g>`;
};
const led = (x, y, r, c, name) => `<circle class="led led-${c}" ${name ? `data-led="${esc(name)}"` : ''} cx="${x}" cy="${y}" r="${r}" fill="${LED[c] || LED.off}"/>`;
const sfp = (x, y, w) => `<g transform="translate(${x} ${y})"><rect x="${-w / 2}" y="${-w * .29}" width="${w}" height="${w * .58}" rx="1" fill="url(#gSfp)"/><rect x="${-w * .42}" y="${-w * .2}" width="${w * .84}" height="${w * .4}" fill="#0E1316"/></g>`;

// Switch front: two rows of copper ports, uplink module on the right.
function switchFront(w, h, o) {
  const P = o.ports, cols = Math.ceil(P.length / 2), big = h > 60, left = Math.max(w * .135, h * (big ? .3 : .82)), right = w * (o.uplink === false ? .03 : .15), area = w - left - right, s = Math.min(area / cols * .86, h * .34), step = area / cols; let g = '';
  P.forEach((p, i) => { const c = Math.floor(i / 2), top = i % 2 === 0, x = -w / 2 + left + step * (c + .5), y = top ? -h * .175 : h * .215; g += rj45(x, y, s, p, !top); g += led(x + (top ? -s * .28 : s * .28), -h * .41, big ? 3 : Math.max(.9, h * .032), p.led || 'off', p.name); if (big) g += `<text x="${x + (top ? -s * .05 : -s * .02)}" y="${top ? -h * .385 : h * .47}" class="pn">${esc(p.no ?? i + 1)}</text>`; });
  const ux = w / 2 - right * .52; if (o.uplink !== false) { g += `<rect x="${w / 2 - right + w * .008}" y="${-h * .4}" width="${right - w * .03}" height="${h * .8}" rx="1.5" fill="#171D21" stroke="#4A555E" stroke-width=".6"/>`; for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) g += sfp(ux + a * right * .2 - w * .004, b * h * .18, right * .32); }
  return `${body(w, h)}<text x="${-w / 2 + w * .03}" y="${-h * .12}" class="md" font-size="${h * .15}">${esc(o.model)}</text>${led(-w / 2 + w * .038, h * .14, h * .036, o.sys || 'up', '@sys')}<text x="${-w / 2 + w * .055}" y="${h * .18}" class="tiny" font-size="${h * .1}">SYST</text>${led(-w / 2 + w * .038, h * .3, h * .036, 'up')}<text x="${-w / 2 + w * .055}" y="${h * .34}" class="tiny" font-size="${h * .1}">ACTV</text>${g}`;
}
const body = (w, h, f = 'gMetal') => `<rect x="${-w / 2 - w * .018}" y="${-h * .42}" width="${w * 1.036}" height="${h * .84}" rx="1.5" fill="#5B666E"/><rect x="${-w / 2}" y="${-h / 2}" width="${w}" height="${h}" rx="2.5" fill="url(#${f})" stroke="#0F1417" stroke-width=".7"/>`;
function routerFront(w, h, o) {
  const P = o.ports, s = h * .4, step = s * 1.24, x0 = w * .34 - step * (P.length - .5); let g = ''; P.forEach((p, i) => { const x = x0 + i * step; g += rj45(x, h * .1, s, p); g += led(x, -h * .2, Math.max(1, h * .04), p.led || 'off', p.name); if (h > 60) g += `<text x="${x}" y="${h * .44}" class="pn">0/0/${i}</text>`; });
  return `${body(w, h, 'gLight')}<rect x="${-w / 2 + w * .03}" y="${-h * .32}" width="${w * .2}" height="${h * .64}" fill="url(#pVent)" opacity=".75"/><text x="${-w / 2 + w * .26}" y="${-h * .1}" class="mdl" font-size="${h * .16}">${esc(o.model)}</text>${led(-w / 2 + w * .27, h * .18, h * .045, o.sys || 'up', '@sys')}<text x="${-w / 2 + w * .295}" y="${h * .22}" class="tinyd" font-size="${h * .12}">STAT</text>${g}<rect x="${w * .36}" y="${-h * .3}" width="${w * .11}" height="${h * .6}" rx="1.5" fill="#AEB7BC" stroke="#7F8A91" stroke-width=".7"/><circle cx="${w * .378}" cy="0" r="${h * .035}" fill="#6B757C"/><circle cx="${w * .452}" cy="0" r="${h * .035}" fill="#6B757C"/>`;
}
const serverFront = (w, h, o) => `${body(w, h)}${[0, 1, 2, 3].map(i => `<g transform="translate(${-w * .36 + i * w * .19} 0)"><rect x="${-w * .085}" y="${-h * .33}" width="${w * .17}" height="${h * .66}" rx="1.2" fill="#12171B" stroke="#4A555E" stroke-width=".5"/><rect x="${-w * .07}" y="${-h * .2}" width="${w * .1}" height="${h * .4}" fill="url(#pVent)"/><circle cx="${w * .06}" cy="${-h * .15}" r="${h * .045}" fill="#37D67A"/></g>`).join('')}${led(w * .4, -h * .15, h * .06, o.sys || 'up', '@sys')}<circle cx="${w * .4}" cy="${h * .16}" r="${h * .1}" fill="none" stroke="#8C979E" stroke-width="1"/>`;
const firewallFront = (w, h, o) => `${body(w, h, 'gLight')}<rect x="${-w * .46}" y="${-h * .3}" width="${w * .3}" height="${h * .6}" fill="url(#pVent)" opacity=".7"/>${[0, 1, 2, 3].map(i => rj45(-w * .06 + i * h * .42, h * .06, h * .36, { name: 'fw' + i, used: i < 2 })).join('')}${led(w * .42, 0, h * .06, o.sys || 'up', '@sys')}<rect x="${w * .33}" y="${-h * .3}" width="${w * .04}" height="${h * .6}" fill="#B4473C"/>`;
const pcFront = (h, server) => `<rect x="${-h * .62}" y="${-h * .5}" width="${h * 1.24}" height="${h * .8}" rx="${h * .05}" fill="#20272D"/><rect x="${-h * .56}" y="${-h * .44}" width="${h * 1.12}" height="${h * .66}" fill="url(#gScreen)"/><path d="M${-h * .46} ${-h * .3}h${h * .4}M${-h * .46} ${-h * .17}h${h * .62}M${-h * .46} ${-h * .04}h${h * .3}" stroke="#BFE3F2" stroke-width="${h * .045}" opacity=".75"/><path d="M${-h * .1} ${h * .3}h${h * .2}l${h * .05} ${h * .14}h${-h * .3}z" fill="#5B666E"/><rect x="${-h * .3}" y="${h * .43}" width="${h * .6}" height="${h * .07}" rx="${h * .03}" fill="#39434A"/>`;
const cloudShape = (w, h) => `<path transform="scale(${w / 100} ${h / 56})" d="M-28 24C-46 24-50 4-34-2-36-20-12-28-4-16 4-30 30-24 28-6 46-6 48 24 28 24Z" fill="#FDFEFE" stroke="#7F8F99" stroke-width="1.6"/>`;

export function chassis(o) { // o: { kind, w, h, model, ports, sys }
  const { w, h } = o; o.ports ||= [];
  switch (o.kind) { case 'sw': return switchFront(w, h, o); case 'rt': return routerFront(w, h, o); case 'srv': return serverFront(w, h, o); case 'fw': return firewallFront(w, h, o); case 'cloud': return cloudShape(w, h); case 'ctl': return serverFront(w, h, o); default: return pcFront(h); }
}
export const faceplate = o => `<svg class="faceplate" viewBox="${-o.w / 2 - o.w * .025} ${-o.h / 2 - 3} ${o.w * 1.05} ${o.h + 6}" role="img" aria-label="${esc(o.model)} front panel">${DEFS}${chassis(o)}</svg>`;
export { esc };

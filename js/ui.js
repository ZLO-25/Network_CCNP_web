import { esc } from './chassis.js';
export { esc };
export const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const $ = (r, s) => r.querySelector(s), $$ = (r, s) => [...r.querySelectorAll(s)];
export function toast(text, tone = '') { document.querySelector('.toast')?.remove(); const t = el(`<div class="toast ${tone}" role="status">${esc(text)}</div>`); document.body.append(t); setTimeout(() => t.remove(), 4200); }
export function download(name, text) { const a = el('<a hidden></a>'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' })); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1e4); }
export function zoom(src, alt) { const d = el(`<dialog class="zoom"><button class="btn" data-x>關閉</button><img src="${src}" alt="${esc(alt)}"></dialog>`); d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-x]')) d.close(); }); d.addEventListener('close', () => d.remove()); document.body.append(d); d.showModal(); }
// Question numbers as switch ports. items: [{ n, st: new|ok|due|bad|sel, title }]
export const portStrip = (items, cur) => `<div class="ports" role="list">${items.map((i, k) => `<button class="pt ${i.st} ${k === cur ? 'cur' : ''}" data-i="${k}" role="listitem" title="Q${i.n}${i.title ? '｜' + esc(i.title) : ''}" aria-label="第 ${k + 1} 題 Q${i.n}，${{ new: '還沒做', ok: '答對', due: '該複習', bad: '答錯', ans: '已作答', flag: '已標記' }[i.st] || ''}"><i></i><b>${i.no ?? k + 1}</b></button>`).join('')}</div>`;

// Renders one question. mode 'learn' grades at once and explains; mode 'exam' only collects the answer.
import { el, $, $$, esc, zoom, toast } from './ui.js';
import { image } from './crypto.js';
const DOM = { 1: '架構 Architecture', 2: '虛擬化 Virtualization', 3: '基礎設施 Infrastructure', 4: '網路保證 Network Assurance', 5: '資安 Security', 6: '自動化 Automation' };
export { DOM };
const same = (a, b) => a.length === b.length && [...a].sort().every((x, i) => x === [...b].sort()[i]);
const textOf = (q, id) => q.drag.items.find(i => i.id === id)?.en;
export const isRight = (q, a) => q.ty === 'drag' ? q.drag.targets.every(t => same((a?.[t.id] || []).map(i => textOf(q, i)), q.drag.answer[t.id].map(i => textOf(q, i)))) : same(a || [], q.a);
export const isBlank = (q, a) => !a || (q.ty === 'drag' ? !Object.values(a).some(x => x.length) : !a.length);

// The key points a question tests: rows of its ticket's table, and the whole table on demand.
export const table = (c, only) => `<table class="cheat"><tbody>${c.cheat.map(([a, b], i) => only && !only.includes(i) ? '' : `<tr><th>${esc(a)}</th><td>${esc(b)}</td></tr>`).join('')}</tbody></table>`;

export function question(q, { bank, mode = 'learn', answer = null, reveal = false, onAnswer, onGrade, onNext, onGuess, nextLabel = '下一題' }) {
  // A saved answer may name items that no longer exist after a data update.
  if (answer && q.ty === 'drag') answer = Object.fromEntries(q.drag.targets.map(t => [t.id, (Array.isArray(answer[t.id]) ? answer[t.id] : []).filter(i => q.drag.items.some(x => x.id === i))]));
  // Options are all shown in one font, so that the font gives nothing away.
  const mixed = q.op && ['h', 'z'].some(k => new Set(q.op.map(o => /<code>/.test(o[k] || ''))).size > 1), flat = h => mixed ? h.replace(/<\/?code>/g, '') : h;
  let a = answer ? structuredClone(answer) : q.ty === 'drag' ? {} : [], graded = false, held = null;
  const pics = l => (l || []).map(f => `<button class="pic" data-img="${esc(f)}" aria-label="放大附圖"><span>解密圖片中…</span></button>`).join('');
  const root = el(`<article class="q" tabindex="-1"><header><span class="qn">Q${q.n}</span>${mode === 'learn' ? `<span>${DOM[q.d].split(' ')[0]}</span><span>${esc(q.t.join('、'))}</span>` : ''}${q.p && mode === 'learn' ? '<span class="pri">優先題</span>' : ''}<span class="kind">${{ single: '單選', multi: `複選，選 ${q.a?.length} 項`, drag: '配對' }[q.ty]}</span></header>
    <div class="stem"><div class="en" lang="en">${q.en}</div><div class="zh">${q.zh}</div></div>${q.img?.length ? `<div class="pics">${pics(q.img)}</div>` : ''}<div class="body"></div><footer></footer><section class="exp" hidden></section></article>`);
  const body = $(root, '.body'), foot = $(root, 'footer');
  const shots = r => $$(r, '[data-img]').forEach(async b => { if (b.dataset.on) return; b.dataset.on = 1; try { const u = await image(bank.images[b.dataset.img], b.dataset.img); b.innerHTML = `<img src="${u}" alt="Q${q.n} 附圖">`; b.onclick = e => { e.stopPropagation(); zoom(u, `Q${q.n} 附圖`); }; } catch { delete b.dataset.on; b.innerHTML = '<span>圖片載入失敗，按一下重試</span>'; b.onclick = e => { e.stopPropagation(); shots(r); }; } });

  function drawOptions() {
    body.innerHTML = `<div class="opts" role="${q.ty === 'multi' ? 'group' : 'radiogroup'}">${q.op.map(o => { const on = a.includes(o.k), right = q.a.includes(o.k), cls = graded ? right ? 'right' : on ? 'wrong' : 'rest' : on ? 'on' : ''; return `<div class="opt ${cls}" data-k="${o.k}" role="${q.ty === 'multi' ? 'checkbox' : 'radio'}" aria-checked="${on}" tabindex="${graded ? -1 : 0}"><b>${o.k}</b><div><div class="en" lang="en">${flat(o.h)}</div>${o.z ? `<div class="zh">${flat(o.z)}</div>` : ''}${pics(o.img)}</div>${graded && right ? '<em>正確答案</em>' : graded && on ? '<em>你選的</em>' : graded ? '<em class="more">展開</em>' : ''}</div>`; }).join('')}</div>`; shots(body);
  }
  function pick(k) { if (graded) return; if (q.ty === 'single') a = [k]; else if (a.includes(k)) a = a.filter(x => x !== k); else { a = [...a, k]; if (a.length > q.a.length) a.shift(); } onAnswer?.(a); drawOptions(); buttons(); $(body, `[data-k="${k}"]`)?.focus({ preventScroll: true }); }

  const D = q.drag, slots = t => Math.max(t.slots || 1, 1), used = () => Object.values(a).flat();
  function chip(i, cls = '') { return `<button class="chip ${cls} ${held === i.id ? 'held' : ''}" draggable="${!graded}" data-item="${i.id}"><span class="en" lang="en">${esc(i.en)}</span>${i.zh && i.zh !== i.en ? `<span class="zh">${esc(i.zh)}</span>` : ''}</button>`; }
  function drawDrag() {
    const f = document.activeElement, at = body.contains(f) && ['item', 't'].filter(k => f.dataset[k]).map(k => `[data-${k}="${f.dataset[k]}"]`)[0];
    const byId = id => D.items.find(i => i.id === id), U = used(); const filled = t => { const ok = [...D.answer[t.id]].map(i => textOf(q, i)); return (a[t.id] || []).map(i => { let c = ''; if (graded) { const k = ok.indexOf(textOf(q, i)); c = k >= 0 ? 'right' : 'wrong'; if (k >= 0) ok.splice(k, 1); } return chip(byId(i), c); }).join('') + (graded && ok.length ? ok.map(x => `<span class="chip miss">應為：${esc(x)}</span>`).join('') : ''); };
    const drop = (t, inner = '') => `<div class="drop ${(a[t.id] || []).length ? 'has' : ''}" data-t="${t.id}" tabindex="0" role="button" aria-label="${esc(t.en)}">${filled(t)}${!graded && (a[t.id] || []).length < slots(t) ? `<span class="ph">${inner || `放到這裡${slots(t) > 1 ? `（${slots(t)} 項）` : ''}`}</span>` : ''}</div>`;
    const right = D.template ? `<pre class="tpl">${esc(D.template).replace(/\[\[(t\d+)\]\]/g, (_, t) => drop(D.targets.find(x => x.id === t), '＿＿'))}</pre>` : D.targets.map(t => `<div class="tg"><div class="tt"><span class="en" lang="en">${esc(t.en)}</span>${t.zh && t.zh !== t.en ? `<span class="zh">${esc(t.zh)}</span>` : ''}</div>${drop(t)}</div>`).join('');
    body.innerHTML = `<div class="drag ${D.template ? 'code' : ''} ${graded ? 'over' : ''}"><div class="pool" data-t="" aria-label="可用項目">${D.items.filter(i => !U.includes(i.id)).map(i => chip(i)).join('') || '<span class="ph">都放好了</span>'}</div><div class="tgs">${right}</div></div>${graded ? '' : '<p class="hint">拖曳，或先點項目再點目標。點已放好的項目可以收回。</p>'}`; if (at) $(body, at)?.focus({ preventScroll: true });
  }
  function put(item, t) { if (graded || !item) return; for (const k in a) a[k] = a[k].filter(x => x !== item); if (t) { const T = D.targets.find(x => x.id === t), l = a[t] ||= []; if (l.length >= slots(T)) l.shift(); l.push(item); } held = null; onAnswer?.(a); drawDrag(); buttons(); }
  if (q.ty === 'drag') {
    body.addEventListener('dragstart', e => { const c = e.target.closest('[data-item]'); if (c) { held = c.dataset.item; e.dataTransfer.setData('text/plain', held); e.dataTransfer.effectAllowed = 'move'; } }); body.addEventListener('dragend', () => { if (held) { held = null; drawDrag(); } });
    body.addEventListener('dragover', e => { if (e.target.closest('[data-t]')) e.preventDefault(); }); body.addEventListener('drop', e => { const t = e.target.closest('[data-t]'); if (t) { e.preventDefault(); put(held, t.dataset.t); } });
  }
  const act = e => { if (graded) { const o = e.target.closest('.opt.rest'); if (o && !e.target.closest('.pic')) $(o, '.more').textContent = o.classList.toggle('open') ? '收起' : '展開'; return; } if (q.ty !== 'drag') { const o = e.target.closest('.opt'); if (o) pick(o.dataset.k); return; }
    const c = e.target.closest('[data-item]'), t = e.target.closest('[data-t]'); if (held && t && t.dataset.t && !(c && c.dataset.item === held)) return put(held, t.dataset.t); if (c) { if (t?.dataset.t) return put(c.dataset.item, ''); held = held === c.dataset.item ? null : c.dataset.item; drawDrag(); } };
  body.addEventListener('click', act); body.addEventListener('keydown', e => { if ((e.key === ' ' || (e.key === 'Enter' && q.ty === 'drag')) && e.target.matches('.opt,.drop')) { e.preventDefault(); act(e); } });

  function buttons() {
    if (mode === 'exam') { foot.innerHTML = ''; return; }
    if (!graded) { const need = q.ty === 'drag' ? D.targets.reduce((s, t) => s + D.answer[t.id].length, 0) : q.a.length, have = q.ty === 'drag' ? used().length : a.length; foot.innerHTML = `<button class="btn pri" data-go ${have < need ? 'disabled' : ''}>送出答案</button><button class="btn" data-idk>不知道，直接看解說</button><span class="hint">${q.ty === 'drag' ? '' : '鍵盤：A–H 選，Enter 送出'}</span>`; } else { const ok = isRight(q, a); foot.innerHTML = `<strong class="verdict ${ok ? 'ok' : 'no'}">${ok ? '答對了' : '還沒掌握'}</strong>${onNext ? `<button class="btn pri" data-next>${nextLabel}</button>` : ''}${ok && onGuess ? '<button class="btn" data-guess>剛剛是猜的，明天再考我（G）</button>' : ''}`; }
  }
  function grade(show) {
    graded = true; q.ty === 'drag' ? drawDrag() : drawOptions(); buttons(); let note = '';
    if (q.note) { const letters = q.bank && Array.isArray(q.bank) ? `題庫給的答案是 ${q.bank.join('、')}；本站以原理判定為 ${q.a.join('、')}。` : q.drag?.bank ? '題庫的配對和本站不同。' + D.targets.map(t => `${t.en}：題庫放 ${(q.drag.bank[t.id] || []).map(i => textOf(q, i)).join('、')}`).join('；') + '。' : ''; note = `<p class="warn"><b>${q.bank || q.drag?.bank ? '答案有爭議' : '補充說明'}</b> ${esc(letters)}${esc(q.note)}</p>`; }
    const x = $(root, '.exp'), c = bank.concepts[q.c], ok = isRight(q, a), odd = q.bank || q.drag?.bank; x.hidden = false;
    // The letter is already marked above; with a disputed answer the first line shows what the bank says.
    const why = `<div class="rich">${odd ? q.exp : q.exp.replace(/^<p><b>答案：[A-H](?:、[A-H])*<\/b><\/p>/, '')}</div>${q.key ? `<h3>重點</h3><div class="rich">${q.key}</div>` : ''}`, head = odd ? '題庫原講解' : '為什麼';
    x.innerHTML = `${note}${q.mem || q.key ? `<div class="rich mem"><b>記住</b>${q.mem || q.key}</div>` : ''}${c && q.rows ? `<h3>這題考的重點</h3>${table(c, q.rows)}` : ''}${ok && show ? `<details data-why><summary>${head}（E）</summary>${why}</details>` : `<h3>${head}</h3>${why}`}${c ? `<details><summary>「${esc(c.name)}」的整張重點表</summary>${table(c)}</details>` : ''}${q.src?.length ? `<details data-src><summary>看原題截圖</summary><div class="pics">${pics(q.src)}</div></details>` : ''}<p class="src">考古題 PDF 第 ${esc(q.pg)} 頁</p>`;
    $(x, '[data-src]')?.addEventListener('toggle', () => shots(x)); if (show) { onGrade?.(ok, a); if (!ok) x.scrollIntoView({ block: 'nearest' }); ($(body, '.opt.right') || x).scrollIntoView({ block: 'nearest' }); }
  }
  foot.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; if ('go' in b.dataset) { grade(true); $(foot, '[data-next]')?.focus({ preventScroll: true }); } else if ('idk' in b.dataset) { a = q.ty === 'drag' ? {} : []; grade(true); $(foot, '[data-next]')?.focus({ preventScroll: true }); } else if ('next' in b.dataset) onNext(); else if ('guess' in b.dataset) { onGuess(); toast('已排到明天再考'); if (onNext) onNext(); else b.remove(); } });
  // A–H or 1–8 choose; the same key again, or Enter, submits. After the answer: Enter next, E explanation, G it was a guess.
  root.key = e => {
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return; let k = e.key.toUpperCase(); const press = s => { const b = $(foot, s); if (b) { e.preventDefault(); b.click(); } };
    if (/^[1-8]$/.test(k)) k = 'ABCDEFGH'[k - 1];
    if (!graded && q.ty !== 'drag' && /^[A-H]$/.test(k) && q.op.some(o => o.k === k)) { e.preventDefault(); if (mode === 'learn' && q.ty === 'single' && a[0] === k) press('[data-go]'); else pick(k); }
    else if (e.key === 'Enter' && !e.target.closest('button,a,input,textarea,summary')) press('[data-go]:not([disabled]),[data-next]');
    else if (graded && k === 'E') { const d = $(root, '[data-why]'); if (d) { d.open = !d.open; if (d.open) d.scrollIntoView({ block: 'nearest' }); } }
    else if (graded && k === 'G') press('[data-guess]');
  };
  if (reveal) grade(false); else { q.ty === 'drag' ? drawDrag() : drawOptions(); buttons(); } shots(root); return root;
}

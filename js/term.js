// Console window for one lab: a tab per device, history, Tab completion, live "?" help and paste.
import { el, $, $$, esc } from './ui.js';
export class Term {
  constructor(run, { onRun, onSelect, onBefore }) {
    this.run = run; this.cb = { onRun, onSelect, onBefore }; this.buf = new Map(); this.hi = new Map(); this.draft = new Map(); const D = run.lab.devices.filter(d => !run.locked.has(d.id));
    this.root = el(`<section class="term"><div class="tabs" role="tablist">${D.map(d => `<button role="tab" data-d="${d.id}">${esc(d.label || d.id)}</button>`).join('')}</div><div class="out" role="log" aria-live="polite" tabindex="-1"></div><label class="in"><span></span><input spellcheck="false" autocomplete="off" autocapitalize="off" aria-label="指令"></label></section>`);
    this.out = $(this.root, '.out'); this.inp = $(this.root, 'input'); for (const d of D) this.buf.set(d.id, d.kind === 'pc' ? [`${d.id}  IP ${d.ip}  （可用 ping、traceroute、curl、ssh、telnet、ipconfig）`] : [`${d.id} con0 is now available`, `（輸入 ? 看可用指令，Tab 補完，上下鍵找前一筆）`]);
    $(this.root, '.tabs').onclick = e => { const b = e.target.closest('[data-d]'); if (b) this.open(b.dataset.d); };
    this.out.onclick = () => { if (!String(getSelection())) this.inp.focus(); }; this.inp.onkeydown = e => this.key(e);
    this.inp.onpaste = e => { const t = e.clipboardData.getData('text'); if (/\n/.test(t)) { e.preventDefault(); const l = (this.inp.value + t).replace(/\r/g, '').split('\n'); this.inp.value = ''; const rest = l.pop(), id = this.id; l.forEach(x => { if (this.id !== id) this.open(id); this.enter(x); }); if (rest && this.id !== id) this.open(id); this.inp.value = rest; } };
  }
  get s() { return this.run.session(this.id); }
  open(id, focus = true) { if (this.run.locked.has(id)) return false; if (this.id) this.draft.set(this.id, this.inp.value); this.id = id; this.inp.value = this.draft.get(id) || ''; $$(this.root, '.tabs button').forEach(b => { b.setAttribute('aria-selected', b.dataset.d === id); b.classList.toggle('new', b.classList.contains('new') && b.dataset.d !== id); }); this.paint(); if (focus) this.inp.focus({ preventScroll: true }); this.cb.onSelect?.(id); return true; }
  paint() { this.out.innerHTML = this.buf.get(this.id).slice(-600).map(l => typeof l === 'object' ? `<div class="cmd"><span>${esc(l.p)}</span>${esc(l.c)}</div>` : `<div class="${/^(\*|%)?\w{3}\s+\d+ [\d:.]+: %/.test(l.slice(1)) || /^\*\w{3} /.test(l) ? 'log' : /^%|^\s*\^$/.test(l) ? 'err' : ''}">${esc(l) || '&nbsp;'}</div>`).join(''); this.prompt(); this.out.scrollTop = this.out.scrollHeight; }
  prompt() { $(this.root, '.in span').textContent = this.s.prompt; this.inp.type = this.s.asking?.secret ? 'password' : 'text'; this.inp.placeholder = this.hint?.id === this.id ? this.hint.cmd : ''; }
  add(id, lines) { const b = this.buf.get(id); if (!b) return; b.push(...lines); if (id !== this.id) $(this.root, `.tabs [data-d="${id}"]`)?.classList.add('new'); }
  // Shows a command in the empty prompt; Tab takes it over.
  suggest(id, cmd) { this.hint = { id, cmd }; this.prompt(); }
  enter(line) { this.cb.onBefore?.(this.id, line); const secret = !!this.s.asking?.secret; let r; try { r = this.run.exec(this.id, line); } catch (e) { console.error(e); r = { prompt: this.s.prompt, out: ['% 模擬器處理這行時出錯，設定沒有完成。請換個寫法，或重設 LAB。'], logs: [] }; } this.add(this.id, [{ p: r.prompt, c: secret ? '' : line }, ...r.out]); for (const [d, l] of r.logs) this.add(d, [l]); this.hi.delete(this.id); this.paint(); if (r.keep) this.inp.value = r.keep; this.cb.onRun?.(r, line); }
  log(logs) { for (const [d, l] of logs) this.add(d, [l]); this.paint(); }
  key(e) {
    const v = this.inp.value, H = this.s.hist;
    if (e.key === 'Enter') { e.preventDefault(); this.inp.value = ''; this.enter(v); }
    else if (e.key === 'Tab' && !e.shiftKey && !v && this.inp.placeholder) { e.preventDefault(); this.inp.value = this.inp.placeholder; }
    else if (e.key === 'Tab' && !e.shiftKey && v.trim() && !this.s.asking) { e.preventDefault(); this.inp.value = this.s.complete(v); }
    else if (e.key === '?' && !this.s.asking) { e.preventDefault(); this.add(this.id, [{ p: this.s.prompt, c: v + '?' }, ...this.s.help(v)]); this.paint(); this.inp.value = v; }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); let i = this.hi.get(this.id) ?? H.length; i = Math.max(0, Math.min(H.length, i + (e.key === 'ArrowUp' ? -1 : 1))); this.hi.set(this.id, i); this.inp.value = H[i] || ''; }
    else if (e.ctrlKey && e.key.toLowerCase() === 'z') { e.preventDefault(); if (this.s.d.kind !== 'pc') { this.inp.value = ''; this.enter('end'); } }
    else if (e.ctrlKey && e.key.toLowerCase() === 'c' && !String(getSelection()) && this.inp.selectionStart === this.inp.selectionEnd) { e.preventDefault(); this.inp.value = ''; this.s.asking = null; this.add(this.id, [{ p: this.s.prompt, c: v + '^C' }]); this.paint(); }
  }
}

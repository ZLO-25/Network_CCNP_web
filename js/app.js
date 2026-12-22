import { el, $, $$, esc, toast } from './ui.js';
import { unlock, resume, lock, loadBank } from './crypto.js';
import { store, Plan } from './store.js';
import { isRight } from './quiz.js';
import { mapView } from './views/map.js';
import { ticketView, ticketList } from './views/ticket.js';
import { labList, labView } from './views/lab.js';
import { reviewView, runView } from './views/review.js';
import { examView } from './views/exam.js';
import { bankView } from './views/bank.js';
import { cardsView } from './views/cards.js';
import { shift, mins } from './today.js';
import { settingsView } from './views/settings.js';

const app = $(document, '#app'); const ctx = { bank: null, plan: null, keys: null, leave: null, go: h => { location.hash === h ? route() : location.hash = h; }, refresh: () => bar(), replace: h => location.replace(h), zh: () => {} };
const NAV = [['map', '今天'], ['tickets', '工單'], ['cards', '速記'], ['labs', 'LAB'], ['review', '複習'], ['exam', '模擬考'], ['bank', '題庫'], ['settings', '設定']];
const VIEWS = { map: mapView, tickets: ticketList, t: ticketView, labs: labList, lab: labView, cards: cardsView, review: reviewView, run: runView, exam: examView, bank: bankView, settings: settingsView };

function login(msg = '') {
  app.innerHTML = `<main class="login"><form autocomplete="on"><div class="lamp"><i></i><i></i><i></i><i></i></div><h1>NOC 值班台</h1><p>CCNP ENCOR 350-401</p><label>密碼<input type="password" name="password" autocomplete="current-password" autofocus required></label><label class="ck"><input type="checkbox" name="keep"> 在這台電腦保持登入（7 天沒使用就登出）</label><button class="btn pri">登入</button><p class="err" role="alert">${esc(msg)}</p></form></main>`;
  const f = $(app, 'form'); $(f, 'input').focus(); f.onsubmit = async e => { e.preventDefault(); const b = $(f, 'button'), er = $(f, '.err'); if (!window.crypto?.subtle) { er.textContent = '瀏覽器只允許在 https 網址解密，請用正式網址開啟。'; return; } b.disabled = true; b.textContent = '解密中…'; er.textContent = ''; try { await unlock(f.password.value, f.keep.checked); await start(); } catch (x) { er.textContent = x.message === 'password' ? '密碼不對。大小寫與連字號都要一樣。' : `讀不到題庫檔案（${x.message}）。請檢查網路後重試。`; b.disabled = false; b.textContent = '登入'; f.password.select(); } };
}
async function start() {
  ctx.bank = await loadBank(); store.load(); ctx.plan = new Plan(ctx.bank); store.recheck((n, a) => { const q = ctx.plan.byN.get(n); return q ? isRight(q, a) : null; }); store.save();
  app.innerHTML = `<header class="bar"><a class="brand" href="#/map"><i></i>NOC 值班台</a><nav aria-label="主選單">${NAV.map(([k, t]) => `<a href="#/${k}" data-k="${k}">${t}<em></em></a>`).join('')}</nav><div class="stat"></div><button class="btn sm" data-zh></button><button class="btn sm" data-lock>鎖定</button></header><main id="view" tabindex="-1"></main>`;
  $(app, '[data-lock]').onclick = lock; const z = $(app, '[data-zh]'), zh = ctx.zh = () => { z.textContent = store.s.zh ? '隱藏中文（Z）' : '顯示中文（Z）'; document.body.classList.toggle('no-zh', !store.s.zh); }; zh(); z.onclick = () => { store.sync(); store.s.zh = !store.s.zh; store.save(); zh(); };
  store.onFail = () => toast('瀏覽器存不下進度。請到「設定」下載備份，並清出空間。', 'bad'); store.onSync = () => { zh(); bar(); ctx.synced?.(); };
  route();
}
function bar() {
  const n = ctx.plan.now, set = (k, v) => { const e = $(app, `nav [data-k="${k}"] em`); if (e) e.textContent = v || ''; }; set('review', n.batch.length); set('exam', store.s.running ? '進行中' : '');
  const s = shift(ctx); set('cards', ctx.plan.cardsLeft); $(app, '.stat').innerHTML = `<a href="#/map">${s.next ? `今天還剩 <b>${mins(s.min)}</b>` : '<b>今天完成</b>'}</a><a href="#/settings">距離考試 <b>${n.left}</b> 天</a>`;
}
function route() {
  if (!ctx.bank) return; document.querySelector('.toast')?.remove(); const [, name = 'map', arg] = location.hash.split('/'); ctx.leave?.(); ctx.leave = ctx.keys = ctx.synced = null; $$(document, 'dialog').forEach(d => d.close());
  const v = $(app, '#view'), f = VIEWS[name] || mapView; $$(app, 'nav a').forEach(a => { if (a.dataset.k === ({ t: 'tickets', lab: 'labs', run: 'review' }[name] || name || 'map')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
  v.className = 'v-' + (VIEWS[name] ? name : 'map'); v.innerHTML = ''; v.scrollTop = 0; v.focus({ preventScroll: true }); try { f(v, ctx, decodeURIComponent(arg || '')); } catch (e) { console.error(e); v.innerHTML = '<div class="empty"><p>這一頁載入失敗。</p><a class="btn" href="#/map">回首頁</a></div>'; } bar();
}
addEventListener('hashchange', route); // Holding Enter must not submit an answer and skip its explanation.
addEventListener('keydown', e => { if (e.repeat && e.key === 'Enter' && !e.target.closest('input,textarea')) { e.preventDefault(); e.stopPropagation(); } }, true);
addEventListener('keydown', e => {
  if (!ctx.bank || e.defaultPrevented || e.target.closest('input,textarea,select,dialog')) return; ctx.keys?.(e); if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
  // Enter presses the page's main button, so that a whole shift can be done from the keyboard.
  if (e.key === 'Enter' && !e.target.closest('button,a,summary,[role=button],[role=radio],[role=checkbox]')) { const b = $(app, '#view [data-enter]'); if (b) { e.preventDefault(); b.click(); } } else if (e.key.toUpperCase() === 'Z') $(app, '[data-zh]')?.click();
});
// A link to the page that is already open starts it again (for example the next round of reviews).
addEventListener('click', e => { const a = e.target.closest?.('a[href^="#/"]'); if (a && a.getAttribute('href') === location.hash && !e.ctrlKey && !e.metaKey) { e.preventDefault(); route(); } });
(async () => { try { if (await resume()) { await start(); return; } } catch { /* stored key no longer opens the files */ } login(); })();

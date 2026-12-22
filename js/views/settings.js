import { $, esc, toast, download } from '../ui.js';
import { store, dayToDate, dateToDay, today } from '../store.js';
import { rewrap } from '../crypto.js';
export function settingsView(v, ctx) {
  v.innerHTML = `<div class="page narrow"><h1>設定</h1>
  <section class="box"><h2>考試日期</h2><p>每天的題量會依剩下的天數自動調整。</p><label>考試日 <input type="date" name="exam" value="${dayToDate(store.s.exam)}" min="${dayToDate(today())}"></label></section>
  <section class="box"><h2>備份進度</h2><p>進度只存在這台電腦的這個瀏覽器。清除瀏覽資料前，請先下載備份。</p><div class="btns"><button class="btn" data-ex>下載備份</button><label class="btn">還原備份<input type="file" accept="application/json,.json" hidden data-im></label><button class="btn danger" data-rs>清除全部進度</button></div></section>
  <section class="box"><h2>更換登入密碼</h2><p>這裡會產生新的 <code>key.json</code>。把它上傳到公開 repo 的 <code>content/</code> 資料夾，取代舊檔，新密碼就會生效。</p><form><label>目前密碼<input type="password" name="old" autocomplete="current-password" required></label><label>新密碼（至少 16 個字元）<input type="password" name="new" autocomplete="new-password" minlength="16" required></label><label>再輸入一次新密碼<input type="password" name="two" autocomplete="new-password" required></label><button class="btn pri">產生 key.json</button><p class="err" role="alert"></p></form><p class="hint">如果舊密碼已經外洩，只換密碼不夠：舊的 key.json 還留在 git 歷史裡。做法寫在 data repo 的 README。</p></section>
  <section class="box"><h2>這個網站怎麼排題</h2><ul><li>優先題是依「官方配分 × 題庫出現比例」估算，不是 Cisco 公布的出題率。</li><li>考試範圍以 350-401 v1.2 為準。70 題無線題不在 v1.2 範圍，放在「題庫」的選讀區。</li><li>LAB 是瀏覽器裡的模擬器，只支援 LAB 會用到的指令，不是真的 IOS。</li></ul></section></div>`;
  $(v, '[name=exam]').onchange = e => { const d = dateToDay(e.target.value); if (!(d >= today())) return toast('請選今天以後的日期', 'bad'); store.s.exam = d; if (store.s.start > d) store.s.start = today(); store.save(); ctx.refresh(); toast('考試日期已更新', 'ok'); };
  $(v, '[data-ex]').onclick = () => download(`noc-progress-${dayToDate(today())}.json`, store.export());
  $(v, '[data-im]').onchange = async e => { try { store.import(await e.target.files[0].text()); toast('進度已還原', 'ok'); ctx.go('#/map'); } catch { toast('這不是本站的備份檔，進度沒有變動', 'bad'); } };
  let arm = 0; $(v, '[data-rs]').onclick = e => { if (!arm) { arm = 1; e.target.textContent = '再按一次就會清除，無法復原'; setTimeout(() => { arm = 0; e.target.textContent = '清除全部進度'; }, 5000); return; } store.reset(); toast('進度已清除'); ctx.go('#/map'); };
  $(v, 'form').onsubmit = async e => { e.preventDefault(); const f = e.target, er = $(f, '.err'), b = $(f, 'button'); er.textContent = ''; if (f.new.value !== f.two.value) { er.textContent = '兩次輸入的新密碼不一樣。'; return; } if (f.new.value.trim().length < 16) { er.textContent = '新密碼至少要 16 個字元。'; return; } b.disabled = true; try { download('key.json', await rewrap(f.old.value, f.new.value)); f.reset(); toast('已下載 key.json，上傳後新密碼才會生效', 'ok'); } catch { er.textContent = '目前密碼不對。'; } b.disabled = false; };
}

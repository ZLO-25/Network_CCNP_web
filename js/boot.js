// Starts the app. Right after an update the browser may still hold some old files that do not fit the new ones:
// then every module is fetched again once and the page reloads.
const KEY = 'noc-refetch', seen = new Set();
async function refetch(url) { if (seen.has(url)) return; seen.add(url); const t = await (await fetch(url, { cache: 'reload' })).text(); await Promise.all([...t.matchAll(/(?:from|import)\s*\(?'(\.[^']+\.js)'/g)].map(m => refetch(new URL(m[1], url).href))); }
import('./app.js').then(() => sessionStorage.removeItem(KEY)).catch(async e => {
  console.error(e); const box = document.querySelector('#app');
  if (!sessionStorage.getItem(KEY)) try { sessionStorage.setItem(KEY, '1'); await refetch(new URL('./app.js', import.meta.url).href); location.reload(); return; } catch { /* offline: show the message */ }
  sessionStorage.removeItem(KEY); box.innerHTML = '<main class="login"><p>網站檔案沒有載入完整。請檢查網路，然後按 Ctrl+F5（Mac：Cmd+Shift+R）重新整理。</p></main>';
});

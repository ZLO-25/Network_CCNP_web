// Password -> wrapping key -> data key -> content. Nothing readable exists in this repo without the password.
const b64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0)), to64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const enc = new TextEncoder();
const wrapKey = async (pw, salt, iter, use) => crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, await crypto.subtle.importKey('raw', enc.encode(pw.normalize('NFKC').trim()), 'PBKDF2', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, use);
const importData = raw => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['decrypt']);
let KEY = null, gone = false; // gone: another tab locked the site while this one was loading

async function rawKey(pw) {
  const j = await (await fetch('content/key.json', { cache: 'no-cache' })).json();
  const w = await wrapKey(pw, b64(j.salt), j.iter, ['decrypt']);
  try { return { raw: await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b64(j.iv) }, w, b64(j.wrapped)), iter: j.iter }; } catch { throw Error('password'); }
}
export async function unlock(pw, remember) { const { raw } = await rawKey(pw); KEY = await importData(raw); await save(remember, raw); }
// A new key.json for a new password. The data key stays the same, so no other file changes.
export async function rewrap(oldPw, newPw) {
  const { raw, iter } = await rawKey(oldPw); const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12));
  const w = await wrapKey(newPw, salt, iter, ['encrypt']); const wrapped = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, w, raw);
  return JSON.stringify({ v: 1, kdf: 'PBKDF2-SHA256', iter, salt: to64(salt), iv: to64(iv), wrapped: to64(wrapped) }) + '\n';
}
async function open(url, name) {
  const r = await fetch(url, { cache: 'no-cache' }); if (!r.ok) throw Error(url + ' ' + r.status); const u = new Uint8Array(await r.arrayBuffer());
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: u.subarray(0, 12), additionalData: enc.encode(name) }, KEY, u.subarray(12));
}
export async function loadBank() { const z = await open('content/bank.bin', 'bank'); return new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).json(); }
const urls = new Map();
export function image(id, file) { // -> blob URL
  if (!urls.has(id)) urls.set(id, open(`content/img/${id}.bin`, 'img/' + id).then(b => URL.createObjectURL(new Blob([b], { type: /\.png$/i.test(file) ? 'image/png' : /\.gif$/i.test(file) ? 'image/gif' : 'image/jpeg' }))).catch(e => { urls.delete(id); throw e; }));
  return urls.get(id);
}
// "Remember" keeps a non-extractable CryptoKey until the site was not used for 7 days. Otherwise the data key is stored encrypted, and the key for that copy lives
// only in this tab's sessionStorage, so closing the tab makes the copy useless.
const DAY = 864e5, TAB = 'noc-tab', chan = 'BroadcastChannel' in globalThis ? new BroadcastChannel('noc') : null;
const db = () => new Promise((ok, no) => { const r = indexedDB.open('noc-key', 1); r.onupgradeneeded = () => r.result.createObjectStore('k'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async (mode, f) => { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('k', mode), r = f(t.objectStore('k')); t.oncomplete = () => { d.close(); ok(r?.result); }; t.onerror = () => no(t.error); }); };
const tabKey = (secret, use) => crypto.subtle.importKey('raw', b64(secret), 'AES-GCM', false, use);
async function save(remember, raw) {
  try {
    if (remember) { await tx('readwrite', s => { s.clear(); s.put({ key: KEY, until: Date.now() + 7 * DAY }, 'keep'); }); return; }
    const id = crypto.randomUUID(), secret = to64(crypto.getRandomValues(new Uint8Array(32))), iv = crypto.getRandomValues(new Uint8Array(12)); const box = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await tabKey(secret, ['encrypt']), raw);
    await tx('readwrite', s => { s.delete('keep'); s.put({ iv, box, until: Date.now() + DAY }, id); }); sessionStorage.setItem(TAB, id + '|' + secret);
  } catch { /* private window: ask again next time */ }
}
export async function resume() {
  try {
    const all = await tx('readonly', s => s.getAllKeys()), now = Date.now(), get = k => tx('readonly', s => s.get(k)); let good = null;
    for (const k of all) { const v = await get(k); if (!(v?.until > now)) await tx('readwrite', s => s.delete(k)); else if (k === 'keep') {
        // Read again and extend in one step, so that a lock in another tab is never undone.
        const w = await tx('readwrite', s => { const r = s.get('keep'); r.onsuccess = () => { if (r.result) s.put({ ...r.result, until: now + 7 * DAY }, 'keep'); }; return r; }); good = w?.key || null;
      } }
    if (!good) { const [id, secret] = (sessionStorage.getItem(TAB) || '').split('|'), v = id && all.includes(id) && await get(id); if (!v) return false; good = await importData(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: v.iv }, await tabKey(secret, ['decrypt']), v.box)); }
    if (gone) return false; KEY = good; return true;
  } catch { return false; }
}
const drop = () => { KEY = null; try { sessionStorage.removeItem(TAB); } catch { /* blocked */ } location.hash = ''; location.reload(); };
export async function lock() { try { await tx('readwrite', s => s.clear()); } catch { /* nothing stored */ } chan?.postMessage('lock'); drop(); }
if (chan) chan.onmessage = e => { if (e.data !== 'lock') return; if (KEY) drop(); else gone = true; };

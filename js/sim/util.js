export const ip2n = s => s.split('.').reduce((a, b) => a * 256 + +b, 0);
export const n2ip = n => [24, 16, 8, 0].map(k => Math.floor(n / 2 ** k) % 256).join('.');
export const isIp = s => /^\d{1,3}(\.\d{1,3}){3}$/.test(s) && s.split('.').every(x => +x < 256);
export const maskLen = m => { const b = ip2n(m).toString(2).padStart(32, '0'); return /^1*0*$/.test(b) ? b.indexOf('0') < 0 ? 32 : b.indexOf('0') : -1; };
export const len2mask = l => n2ip(l ? 2 ** 32 - 2 ** (32 - l) : 0);
export const net = (ip, len) => { const s = 2 ** (32 - len); return Math.floor((typeof ip === 'string' ? ip2n(ip) : ip) / s) * s; };
export const inNet = (ip, base, len) => net(ip, len) === net(base, len);
export const wildMatch = (ip, base, wild) => { const a = ip2n(ip), b = ip2n(base), w = ip2n(wild); for (const k of [2 ** 24, 65536, 256, 1]) { const m = 255 - Math.floor(w / k) % 256; if ((Math.floor(a / k) % 256 & m) !== (Math.floor(b / k) % 256 & m)) return false; } return true; };
export const vlanList = s => { if (s === 'all') return null; const r = new Set(); if (s === 'none') return r; for (const p of s.split(',')) { const [a, b] = p.split('-').map(Number); for (let i = a; i <= (b || a); i++) r.add(i); } return r; };
export const vlanStr = set => { const a = [...set].sort((x, y) => x - y), o = []; for (let i = 0; i < a.length;) { let j = i; while (a[j + 1] === a[j] + 1) j++; o.push(i === j ? a[i] : a[i] + '-' + a[j]); i = j + 1; } return o.join(',') || 'none'; };

const IFT = [['GigabitEthernet', 'Gi'], ['TenGigabitEthernet', 'Te'], ['FastEthernet', 'Fa'], ['Ethernet', 'Et'], ['Port-channel', 'Po'], ['Vlan', 'Vl'], ['Loopback', 'Lo'], ['Tunnel', 'Tu']];
export const ifLong = s => { const m = String(s).match(/^([A-Za-z-]+)\s*(\d+(?:\/\d+)*(?:\.\d+)?)$/); if (!m) return null; const w = m[1].toLowerCase(), t = IFT.filter(([l]) => l.toLowerCase().startsWith(w)); return t.length ? t[0][0] + m[2] : null; };
export const ifShort = s => { for (const [l, a] of IFT) if (s.startsWith(l)) return a + s.slice(l.length); return s; };
export const pad = (s, n) => String(s).padEnd(n);
// Access list numbers: true = standard, false = extended, null = not an IP access list
export const stdAcl = n => (n >= 1 && n <= 99) || (n >= 1300 && n <= 1999) ? true : (n >= 100 && n <= 199) || (n >= 2000 && n <= 2699) ? false : null;
export const rx = s => String(s).replace(/[.*+?^${}()|[\]\\\/-]/g, '\\$&');
// "police ..." with the IOS defaults filled in
export const police = l => { const a = { conform: 'transmit', exceed: 'drop' }; for (const m of l.matchAll(/ (conform|exceed|violate)-action (\S+)/g)) a[m[1]] = m[2]; const head = l.replace(/ (conform|exceed|violate)-action \S+/g, ''); return { ...a, head, rate: +head.match(/\d+/)?.[0], pps: / pps/.test(head), text: `${head} conform-action ${a.conform} exceed-action ${a.exceed}${a.violate ? ' violate-action ' + a.violate : ''}` }; };

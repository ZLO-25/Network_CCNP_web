// Network model: devices hold IOS-style text config; compute() derives L2/L3/protocol state from it.
import { ip2n, n2ip, isIp, maskLen, net as netOf, inNet, wildMatch, vlanList, ifLong, ifShort, stdAcl, rx } from './util.js';

const SEC_ORDER = ['vrf definition', 'ip vrf', 'aaa group', 'radius', 'track', 'key chain', 'class-map', 'policy-map', 'flow record', 'flow exporter', 'flow monitor', 'vlan', 'interface', 'router', 'ip access-list', 'route-map', 'ip sla', 'monitor', 'control-plane', 'line', 'event'];
export class Device {
  constructor(d, idx) {
    Object.assign(this, { id: d.id, kind: d.kind, model: d.model, x: d.x, y: d.y, idx, services: d.services || [], ip: d.ip, mask: d.mask, gw: d.gw, label: d.label });
    this.mac = d.mac || `00${(0x1a + idx).toString(16)}.6c${(0x40 + idx * 7).toString(16).padStart(2, '0')}.${(0x1100 + idx * 0x111).toString(16)}`;
    this.g = []; this.s = new Map(); this.ports = d.ports || []; this.logs = []; this.saved = '';
    if (this.kind !== 'pc') for (const p of this.ports) this.sec('interface ' + p);
  }
  sec(h) { if (!this.s.has(h)) this.s.set(h, []); return this.s.get(h); }
  has(h) { return this.s.has(h); }
  find(re) { return this.g.filter(l => re.test(l)); }
  get(re) { for (const l of this.g) { const m = l.match(re); if (m) return m; } return null; }
  secs(re) { return [...this.s].filter(([h]) => re.test(h)); }
  iface(n) { return this.s.get('interface ' + n); }
  ifv(n, re) { for (const l of this.iface(n) || []) { const m = l.match(re); if (m) return m; } return null; }
  get host() { return this.get(/^hostname (.+)/)?.[1] || this.id; }
  running() {
    const o = [`hostname ${this.host}`, '!']; const g = this.g.filter(l => !l.startsWith('hostname '));
    const enc = this.g.includes('service password-encryption'); const p = l => { const s = l.match(/^((?:username .*|enable) )(?:algorithm-type scrypt )?secret (.+)$/) || l.match(/^(enable )algorithm-type scrypt secret (.+)$/); return s ? `${s[1].trimEnd()} secret 9 $9$${t9(s[2])}` : enc ? l.replace(/\bpassword (?!7 )(\S+)$/, (_, x) => 'password 7 ' + t7(x)) : l; };
    const early = g.filter(l => /^(service|enable|username|aaa|ip domain|ip routing|no ip domain|vtp|spanning)/.test(l)); o.push(...early.map(p)); if (early.length) o.push('!');
    const rank = h => { const i = SEC_ORDER.findIndex(x => h.startsWith(x)); return i < 0 ? 99 : i; };
    const late = [...this.s].map(([h, b], i) => ({ h, b, i })).sort((a, b) => rank(a.h) - rank(b.h) || a.i - b.i); let mid = false;
    const flush = () => { if (!mid) { mid = true; const r = g.filter(l => !early.includes(l)); o.push(...r.map(p)); if (r.length) o.push('!'); } };
    for (const { h, b } of late) { if (rank(h) >= SEC_ORDER.indexOf('ip access-list')) flush(); o.push(h, ...b.flatMap(l => l === 'address-family ipv4' ? [' !', ' address-family ipv4', ' exit-address-family'] : [' ' + p(l)]), '!'); }
    flush(); o.push('end'); return o;
  }
}
const t9 = s => { const A = './0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'; let h = 7; for (const c of s) h = (h * 131 + c.charCodeAt(0)) % 2147483647; let o = ''; for (let i = 0; i < 58; i++) { h = (h * 48271 + 11) % 2147483647; o += i === 14 ? '$' : A[h % 64]; } return o; }; // looks like a type 9 hash, but is only a placeholder
const t7 = s => { const k = 'dsfd;kfoA,.iyewrkldJKD'; let r = '08'; for (let i = 0; i < s.length; i++) r += (s.charCodeAt(i) ^ k.charCodeAt((8 + i) % k.length)).toString(16).padStart(2, '0').toUpperCase(); return r; };
export const PORTS = { www: 80, telnet: 23, ftp: 21, 'ftp-data': 20, domain: 53, ntp: 123, snmp: 161, snmptrap: 162, syslog: 514, tftp: 69, smtp: 25, pop3: 110, bootps: 67, bootpc: 68, bgp: 179, tacacs: 49, isakmp: 500, 'non500-isakmp': 4500, rip: 520, lpd: 515, whois: 43, login: 513, cmd: 514 };
const portN = s => PORTS[s] ?? +s;

export function parseAcl(dev, name) { // -> array of rules or null when the ACL does not exist
  const out = []; let std = /^\d+$/.test(name) && stdAcl(+name) === true;
  const add = (body, seq) => { const t = body.split(/\s+/), r = { act: t[0], seq, text: body }; let i = 1;
    const addr = () => { if (t[i] === 'any') { i++; return ['0.0.0.0', '255.255.255.255']; } if (t[i] === 'host') { i += 2; return [t[i - 1], '0.0.0.0']; } const a = t[i++]; if (!isIp(a || '')) { r.bad = 1; return ['0.0.0.0', '0.0.0.0']; } return isIp(t[i] || '') ? [a, t[i++]] : [a, '0.0.0.0']; };
    const port = () => { const op = t[i]; if (!['eq', 'neq', 'gt', 'lt', 'range'].includes(op)) return null; i++; const a = [portN(t[i++])]; if (op === 'range') a.push(portN(t[i++])); else while (op === 'eq' && t[i] && !Number.isNaN(portN(t[i]))) a.push(portN(t[i++])); if (a.some(Number.isNaN)) r.bad = 1; return p => op === 'eq' ? a.includes(p) : op === 'neq' ? p !== a[0] : op === 'gt' ? p > a[0] : op === 'lt' ? p < a[0] : p >= a[0] && p <= a[1]; };
    if (std) { r.proto = 'ip'; r.src = addr(); r.dst = ['0.0.0.0', '255.255.255.255']; }
    else { r.proto = t[i++]; r.src = addr(); r.sp = port(); r.dst = addr(); r.dp = port(); }
    for (; i < t.length; i++) { if (t[i] === 'established') r.est = true; else if (t[i] === 'log' || t[i] === 'log-input' || (r.proto === 'icmp' && /^(echo|echo-reply|unreachable|time-exceeded|ttl-exceeded|port-unreachable|host-unreachable|packet-too-big|traceroute)$/.test(t[i]) && (r.icmp = t[i]))); else r.bad = 1; }
    if (!['permit', 'deny'].includes(r.act) || !['ip', 'tcp', 'udp', 'icmp', 'ospf', 'gre', 'esp', 'eigrp'].includes(r.proto)) r.bad = 1; out.push(r); };
  const sec = dev.s.get('ip access-list extended ' + name) || (dev.s.get('ip access-list standard ' + name) && (std = true, dev.s.get('ip access-list standard ' + name)));
  if (sec) for (const l of sec) { const m = l.match(/^(\d+) (.+)$/); if (m) add(m[2], +m[1]); }
  let n = 0; for (const l of dev.g) { const m = l.match(/^access-list (\d+) (.+)$/); if (m && m[1] === name && !m[2].startsWith('remark')) add(m[2], n += 10); }
  return out.length || sec ? out.sort((a, b) => a.seq - b.seq) : null;
}
export const aclCheck = (rules, p) => { for (const r of rules) { if (r.bad) continue;
  if (r.proto !== 'ip' && r.proto !== p.proto) continue; if (!wildMatch(p.src, ...r.src) || !wildMatch(p.dst, ...r.dst)) continue;
  if (r.sp && !r.sp(p.sport)) continue; if (r.dp && !r.dp(p.dport)) continue; if (r.est && !p.est) continue; if (r.icmp && r.icmp !== (p.reply ? 'echo-reply' : 'echo')) continue; r.hit = true; return r; } return null; };

export class Net {
  constructor(lab) {
    this.dev = new Map(lab.devices.map((d, i) => [d.id, new Device(d, i)])); this.links = lab.links.map(([a, ap, b, bp, o]) => ({ a, ap, b, bp, ...o }));
    this.errdis = new Map(); this.active = new Map(); this.nat = new Map(); this.hits = new Map(); this.cop = 0;
    this.peer = new Map(); for (const l of this.links) { this.peer.set(l.a + '|' + l.ap, [l.b, l.bp, l]); this.peer.set(l.b + '|' + l.bp, [l.a, l.ap, l]); }
  }
  d(id) { return this.dev.get(id); }
  // Runs f with test traffic that leaves no trace in the ACL counters or the NAT table.
  quiet(f) { const was = this.still; this.still = true; const h = new Map(this.hits), n = new Map([...this.nat].map(([k, v]) => [k, [...v]])), s = this.seq; try { return f(); } finally { this.still = was; this.hits = h; this.nat = n; this.seq = s; } }
  portfast(d, p) { const v = d.ifv(p, /^spanning-tree portfast( .+)?$/); if (v) return v[1] !== ' disable' && (v[1] === ' trunk' || this.sw(d, p).mode !== 'trunk'); return d.g.includes('spanning-tree portfast default') && this.sw(d, p).mode === 'access'; }
  adminUp(dev, p) { if (dev.kind === 'pc') return true; const c = dev.iface(p); return !!c && !c.includes('shutdown') && !this.errdis.has(dev.id + '|' + p); }
  physUp(dev, p) { const q = this.peer.get(dev.id + '|' + p); return !!q && !q[2].cut && this.adminUp(dev, p) && this.adminUp(this.d(q[0]), q[1]); }

  // ---------- Layer 2 ----------
  sw(dev, p) { // administrative switchport view
    const c = dev.iface(p) || []; if (dev.kind !== 'sw' || c.includes('no switchport')) return { routed: true };
    const v = re => dev.ifv(p, re)?.[1]; const al = v(/^switchport trunk allowed vlan (.+)/);
    return { mode: v(/^switchport mode (.+)/) || 'dynamic auto', av: +(v(/^switchport access vlan (\d+)/) || 1), nv: +(v(/^switchport trunk native vlan (\d+)/) || 1), allowed: al ? vlanList(al) : null, noneg: c.includes('switchport nonegotiate') };
  }
  vlans(dev) { const s = new Set([1]); for (const [h] of dev.secs(/^vlan \d/)) for (const v of vlanList(h.slice(5))) s.add(v); return s; }
  channels(st) {
    st.member = new Map(); const NEG = { active: 'lacp', passive: 'lacp', desirable: 'pagp', auto: 'pagp', on: 'on' };
    for (const dev of this.dev.values()) if (dev.kind === 'sw') for (const p of dev.ports) { const m = dev.ifv(p, /^channel-group (\d+) mode (\w+)/); if (!m) continue;
      const r = { po: 'Port-channel' + m[1], mode: m[2], proto: NEG[m[2]], flag: 'D' }; st.member.set(dev.id + '|' + p, r); if (!this.physUp(dev, p)) continue;
      const [oid, op] = this.peer.get(dev.id + '|' + p), o = this.d(oid), om = o.kind === 'sw' ? o.ifv(op, /^channel-group (\d+) mode (\w+)/) : null; r.flag = 'I';
      if (r.mode === 'on') { r.flag = om && om[2] === 'on' ? 'P' : 'x'; continue; }
      if (om && NEG[om[2]] === r.proto && (['active', 'desirable'].includes(r.mode) || ['active', 'desirable'].includes(om[2]))) r.flag = 'P';
      if (r.flag === 'P') { const a = this.sw(dev, p), b = this.sw(dev, r.po); if (!a.routed && !b.routed && (a.mode !== b.mode || (a.mode === 'trunk' && (a.nv !== b.nv || String(a.allowed && [...a.allowed]) !== String(b.allowed && [...b.allowed]))))) r.flag = 's'; }
    }
    // a member only bundles when its far end bundles too
    for (const [k, r] of st.member) if (r.flag === 'P') { const q = this.peer.get(k), o = st.member.get(q[0] + '|' + q[1]); if (!o || !['P'].includes(o.flag)) r.flag = o?.flag === 's' ? 's' : r.flag; }
  }
  logical(st, dev, p) { const m = st.member.get(dev.id + '|' + p); return m && m.flag === 'P' && this.adminUp(dev, m.po) ? m.po : p; }
  l2(st) {
    this.channels(st); st.edges = []; st.oper = new Map(); const seen = new Set();
    for (const l of this.links) { const A = this.d(l.a), B = this.d(l.b); if (!this.physUp(A, l.ap)) continue; const ma = st.member.get(l.a + '|' + l.ap), mb = st.member.get(l.b + '|' + l.bp);
      if ([ma, mb].some(m => m && (m.flag === 'x' || m.flag === 's' || (m.flag === 'P' && !this.adminUp(m === ma ? A : B, m.po))))) continue;
      const pa = this.logical(st, A, l.ap), pb = this.logical(st, B, l.bp), k = [l.a, pa, l.b, pb].join('|'); const e = seen.has(k) ? st.edges.find(x => x.k === k) : null; if (e) { e.n++; e.links.push(l); continue; } seen.add(k);
      const sa = this.sw(A, pa), sb = this.sw(B, pb); const op = (x, y, dev) => { if (x.routed) return 'routed'; if (x.mode === 'access') return 'access'; if (x.mode === 'trunk') return 'trunk'; if (y.routed || dev.kind !== 'sw' || x.noneg || y.noneg) return 'access'; if (y.mode === 'trunk' || y.mode === 'dynamic desirable' || (x.mode === 'dynamic desirable' && y.mode === 'dynamic auto')) return this.vtp(A) === this.vtp(B) || y.mode === 'trunk' && x.mode === 'trunk' ? 'trunk' : 'access'; return 'access'; };
      const ed = { k, a: A, pa, b: B, pb, sa, sb, oa: op(sa, sb, B), ob: op(sb, sa, A), n: 1, links: [l], va: this.vlans(A), vb: this.vlans(B), blk: new Map() }; st.edges.push(ed); st.oper.set(l.a + '|' + pa, [ed, 'a']); st.oper.set(l.b + '|' + pb, [ed, 'b']); }
  }
  vtp(d) { return d.get(/^vtp domain (.+)/)?.[1] || ''; }
  // VLAN a frame of `v` leaves side s with: null = not carried, 0 = untagged, n = tagged
  tag(e, s, v) { const S = s === 'a' ? e.sa : e.sb, o = s === 'a' ? e.oa : e.ob, vs = s === 'a' ? e.va : e.vb; if (!vs.has(v)) return null; if (o === 'access') return S.av === v ? 0 : null; if (o !== 'trunk') return null; if (S.allowed && !S.allowed.has(v)) return null; return S.nv === v ? 0 : v; }
  carries(e, v) { const a = this.tag(e, 'a', v), b = this.tag(e, 'b', v); return a !== null && a === b; }
  prio(d, v) { let p = 32768; for (const l of d.g) { const m = l.match(/^spanning-tree vlan (\S+) priority (\d+)/); if (m && vlanList(m[1]).has(v)) p = +m[2]; } return p + v; }
  stp(st) {
    st.stp = new Map(); const all = new Set(); const sws = [...this.dev.values()].filter(d => d.kind === 'sw'); for (const d of sws) for (const v of this.vlans(d)) all.add(v);
    const bid = (d, v) => [this.prio(d, v), d.mac]; const cmp = (x, y) => { for (let i = 0; i < x.length; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };
    const pv = (d, p, v, what, def) => { let r = +(d.ifv(p, new RegExp(`^spanning-tree ${what} (\\d+)`))?.[1] || def); for (const l of d.iface(p) || []) { const m = l.match(new RegExp(`^spanning-tree vlan (\\S+) ${what} (\\d+)`)); if (m && vlanList(m[1]).has(v)) r = +m[2]; } return r; };
    const pnum = (d, p) => p.startsWith('Po') ? 600 + +p.match(/\d+$/)[0] : d.ports.indexOf(p) + 1;
    const cut = new Map(), rg = (d, p) => (d.iface(p) || []).includes('spanning-tree guard root'); st.rootInc = new Set();
    for (const v of all) { for (let again = true; again;) { again = false; const nodes = sws.filter(d => this.vlans(d).has(v)); const es = st.edges.filter(e => e.a.kind === 'sw' && e.b.kind === 'sw' && this.carries(e, v) && !cut.has(v + '|' + e.k));
      const T = { v, info: new Map(), ports: new Map() }; st.stp.set(v, T); const seen = new Set();
      for (const s of nodes) { if (seen.has(s)) continue; const comp = [s]; seen.add(s); for (const n of comp) for (const e of es) { const o = e.a === n ? e.b : e.b === n ? e.a : null; if (o && !seen.has(o)) { seen.add(o); comp.push(o); } }
        const root = comp.reduce((a, b) => cmp(bid(a, v), bid(b, v)) <= 0 ? a : b); const best = new Map(comp.map(n => [n, n === root ? [0] : [Infinity]])); const rp = new Map();
        const cost = (e, d, p) => pv(d, p, v, 'cost', e.n > 1 ? 3 : /^Ten/.test(p) ? 2 : /^Fast/.test(p) ? 19 : 4);
        for (let it = 0; it <= comp.length; it++) for (const e of es) for (const [n, p, u, up] of [[e.a, e.pa, e.b, e.pb], [e.b, e.pb, e.a, e.pa]]) { if (n === root || !best.has(n) || best.get(u)[0] === Infinity) continue; const c = [best.get(u)[0] + cost(e, n, p), ...bid(u, v), pv(u, up, v, 'port-priority', 128), pnum(u, up), pnum(n, p)]; if (cmp(c, best.get(n)) < 0 || (rp.get(n)?.e === e && cmp(c, best.get(n)) !== 0)) { best.set(n, c); rp.set(n, { e, p }); } }
        for (const n of comp) T.info.set(n.id, { root, rootPrio: this.prio(root, v), cost: best.get(n)[0], rp: rp.get(n)?.p, prio: this.prio(n, v) });
        for (const e of es) { if (!best.has(e.a)) continue; const side = (d, p) => [best.get(d)[0], ...bid(d, v), pv(d, p, v, 'port-priority', 128), pnum(d, p)]; const aWins = cmp(side(e.a, e.pa), side(e.b, e.pb)) < 0;
          for (const [d, p, w] of [[e.a, e.pa, aWins], [e.b, e.pb, !aWins]]) { const r = rp.get(d)?.e === e ? 'Root' : w ? 'Desg' : 'Altn'; T.ports.set(d.id + '|' + p, { role: r, sts: r === 'Altn' ? 'BLK' : 'FWD', cost: cost(e, d, p), pr: pv(d, p, v, 'port-priority', 128), num: pnum(d, p) }); if (r === 'Altn') e.blk.set(v, d.id); } }
      }
      // Root guard: a guarded port that hears a better bridge is blocked, then the tree is built again without it.
      for (const e of es) for (const [d, p] of [[e.a, e.pa], [e.b, e.pb]]) if (!cut.has(v + '|' + e.k) && rg(d, p) && T.ports.get(d.id + '|' + p)?.role !== 'Desg') { cut.set(v + '|' + e.k, [e, d, p]); again = true; }
      if (again) { for (const e of st.edges) e.blk.delete(v); continue; }
      for (const [k, [e, d, p]] of cut) if (k.startsWith(v + '|')) { e.blk.set(v, d.id); st.rootInc.add(`${d.id}|${p}|${v}`); for (const [x, q] of [[e.a, e.pa], [e.b, e.pb]]) T.ports.set(x.id + '|' + q, { role: 'Desg', sts: x === d && q === p ? 'BKN*' : 'FWD', cost: 4, pr: 128, num: pnum(x, q), inc: x === d && q === p }); }
      for (const e of st.edges) for (const [d, p, s, o] of [[e.a, e.pa, 'a', e.b], [e.b, e.pb, 'b', e.a]]) if (d.kind === 'sw' && o.kind !== 'sw' && this.tag(e, s, v) !== null) T.ports.set(d.id + '|' + p, { role: 'Desg', sts: 'FWD', cost: 4, pr: 128, num: pnum(d, p), edge: true });
    } }
  }
  guard(st, was) { let hit = false; for (const e of st.edges) for (const [d, p, o] of [[e.a, e.pa, e.b], [e.b, e.pb, e.a]]) { if (d.kind !== 'sw' || o.kind !== 'sw' || this.sw(d, p).routed || this.sw(o, p === e.pa ? e.pb : e.pa).routed) continue; const c = d.iface(p) || [];
    const pf = this.portfast(d, p); if (c.includes('spanning-tree bpduguard enable') || (pf && d.g.includes('spanning-tree portfast bpduguard default') && !c.includes('spanning-tree bpduguard disable'))) { this.errdis.set(d.id + '|' + p, 'bpduguard'); hit = true; if (!was.has(d.id + '|' + p)) st.log.push([d, `%SPANTREE-2-BLOCK_BPDUGUARD: Received BPDU on port ${p} with BPDU Guard enabled. Disabling port.`], [d, `%PM-4-ERR_DISABLE: bpduguard error detected on ${p}, putting ${p} in err-disable state`]); } } return hit; }

  // ---------- Layer 3 interfaces and broadcast domains ----------
  l3(st, tunUp) {
    const par = new Map(); const f = x => { let r = x; while (par.has(r) && par.get(r) !== r) r = par.get(r); return r; }; const U = (a, b) => { par.set(f(a), f(b)); };
    for (const e of st.edges) { const pcA = e.a.kind !== 'sw' || e.oa === 'routed', pcB = e.b.kind !== 'sw' || e.ob === 'routed'; const na = `${e.a.id}:${e.pa}`, nb = `${e.b.id}:${e.pb}`;
      if (pcA && pcB) { U(na, nb); continue; }
      if (pcA || pcB) { const s = pcA ? 'b' : 'a', D = pcA ? e.b : e.a, R = pcA ? e.a : e.b, rp = pcA ? e.pa : e.pb, rn = pcA ? na : nb; for (const v of (pcA ? e.vb : e.va)) { const t = this.tag(e, s, v); if (t === 0) U(rn, `${D.id}|${v}`); if (t !== null) for (const [h, b] of R.secs(new RegExp('^interface ' + rp.replace(/\//g, '\\/') + '\\.\\d+$'))) if (b.includes('encapsulation dot1q ' + v) && t === v) U(`${R.id}:${h.slice(10)}`, `${D.id}|${v}`); } continue; }
      for (const v of e.va) for (const w of e.vb) { const ta = this.tag(e, 'a', v), tb = this.tag(e, 'b', w); if (ta === null || tb === null || ta !== tb) continue; if (ta && v !== w) continue; if (e.blk.has(v) || e.blk.has(w)) continue; U(`${e.a.id}|${v}`, `${e.b.id}|${w}`); } }
    st.if = []; const track = [];
    for (const d of this.dev.values()) { if (d.kind === 'pc') { const p = d.ports[0]; st.if.push({ d, n: p, ip: d.ip, len: maskLen(d.mask), vrf: '', node: `${d.id}:${p}`, up: this.physUp(d, p), line: this.physUp(d, p), pc: true }); continue; }
      for (const [h, b] of d.secs(/^interface /)) { const n = h.slice(10); const a = d.ifv(n, /^ip address (\S+) (\S+)/); const vrf = d.ifv(n, /^(?:ip )?vrf forwarding (.+)/)?.[1] || ''; const shut = b.includes('shutdown'); let line = false, node = `${d.id}:${n}`;
        if (/^Loopback/.test(n)) line = !shut; else if (/^Vlan/.test(n)) { const v = +n.slice(4); node = `${d.id}|${v}`; line = !shut && this.vlans(d).has(v) && [...(st.stp.get(v)?.ports || [])].some(([k, p]) => k.startsWith(d.id + '|') && p.sts === 'FWD'); }
        else if (/^Tunnel/.test(n)) { line = !shut && tunUp.has(d.id + '|' + n); node = tunUp.get(d.id + '|' + n) || node; } else if (/^Port-channel/.test(n)) line = [...st.member].some(([k, m]) => k.startsWith(d.id + '|') && m.po === n && m.flag === 'P') && !shut; else line = this.physUp(d, n.split('.')[0]) && !shut && !['x', 's'].includes(st.member.get(d.id + '|' + n)?.flag);
        const i = { d, n, ip: a?.[1], len: a ? maskLen(a[2]) : 0, vrf, node, up: line && !!a, line, shut, sw: d.kind === 'sw' && !/^(Vlan|Loopback|Tunnel)/.test(n) && !b.includes('no switchport') }; if (i.sw) { i.up = false; } st.if.push(i); } }
    st.find = f; for (const i of st.if) i.dom = f(i.node); st.ifBy = new Map(st.if.map(i => [i.d.id + '|' + i.n, i]));
  }
  ifs(st, d, vrf = '') { return st.if.filter(i => i.d === d && i.up && i.vrf === vrf); }
  seg(st, i) { return st.if.filter(j => j !== i && j.up && j.dom === i.dom); }

  // ---------- OSPF ----------
  ospf(st) {
    st.ospf = []; st.nbr = [];
    for (const d of this.dev.values()) for (const [h, b] of d.secs(/^router ospf /)) { const m = h.match(/^router ospf (\d+)(?: vrf (.+))?/), P = { d, pid: m[1], vrf: m[2] || '', b, ifs: [] }; const mine = this.ifs(st, d, P.vrf);
      const lo = mine.filter(i => /^Lo/.test(i.n)), pick = (lo.length ? lo : mine).map(i => i.ip).sort((x, y) => ip2n(y) - ip2n(x))[0]; P.rid = b.map(l => l.match(/^router-id (.+)/)?.[1]).find(Boolean) || pick; if (!P.rid) continue;
      const ref = +(b.map(l => l.match(/^auto-cost reference-bandwidth (\d+)/)?.[1]).find(Boolean) || 100);
      for (const i of mine) { let area = d.ifv(i.n, new RegExp(`^ip ospf ${P.pid} area (\\S+)`))?.[1]; if (area === undefined) for (const l of b) { const n = l.match(/^network (\S+) (\S+) area (\S+)/); if (n && wildMatch(i.ip, n[1], n[2])) { area = n[3]; break; } } if (area === undefined) continue; if (isIp(area)) area = String(ip2n(area));
        const v = re => d.ifv(i.n, re)?.[1], lb = /^Lo/.test(i.n), type = v(/^ip ospf network (.+)/) || (lb ? 'loopback' : /^Tu/.test(i.n) ? 'point-to-point' : 'broadcast'); const nb = /^(non-broadcast|point-to-multipoint)/.test(type), hello = +(v(/^ip ospf hello-interval (\d+)/) || (nb ? 30 : 10)); const bw = +(v(/^bandwidth (\d+)/) || 0), speed = bw ? bw / 1000 : /^Ten/.test(i.n) ? 10000 : /^Fast/.test(i.n) ? 100 : /^Tu/.test(i.n) ? 0.1 : 1000;
        P.ifs.push({ i, area, type, hello, dead: +(v(/^ip ospf dead-interval (\d+)/) || hello * 4), passive: lb || (b.includes('passive-interface default') ? !b.includes('no passive-interface ' + i.n) : b.includes('passive-interface ' + i.n)), cost: +(v(/^ip ospf cost (\d+)/) || (lb ? 1 : Math.max(1, Math.floor(ref / speed)))), prio: +(v(/^ip ospf priority (\d+)/) ?? 1), mtu: +(v(/^ip mtu (\d+)/) || v(/^mtu (\d+)/) || (/^Tu/.test(i.n) ? 1476 : 1500)), auth: (d.iface(i.n) || []).includes('ip ospf authentication message-digest') || b.includes(`area ${area} authentication message-digest`) ? v(/^ip ospf message-digest-key (\d+ md5 .+)/) || 'nokey' : '', ign: (d.iface(i.n) || []).includes('ip ospf mtu-ignore'), stub: b.some(l => new RegExp(`^area ${area} (stub|nssa)`).test(l)), P }); }
      st.ospf.push(P); }
    const all = st.ospf.flatMap(P => P.ifs), elect = t => t === 'broadcast' || t === 'non-broadcast';
    const dom = new Map(); for (const x of all) if (!x.passive && elect(x.type)) (dom.get(x.i.dom) || dom.set(x.i.dom, []).get(x.i.dom)).push(x);
    for (const xs of dom.values()) { const c = xs.filter(x => x.prio > 0).sort((a, b) => b.prio - a.prio || ip2n(b.P.rid) - ip2n(a.P.rid)); xs.forEach(x => { x.dr = c[0]; x.bdr = c[1]; x.state = x === c[0] ? 'DR' : x === c[1] ? 'BDR' : 'DROTHER'; }); }
    for (const x of all) { x.nbrs = []; if (x.passive) continue; for (const y of all) { if (x === y || y.P === x.P || y.i.dom !== x.i.dom || y.passive || x.i.d === y.i.d) continue; let why = null;
      if (x.area !== y.area) why = 'area'; else if (x.i.len !== y.i.len || !inNet(x.i.ip, y.i.ip, y.i.len)) why = 'mask'; else if (x.hello !== y.hello || x.dead !== y.dead) why = 'timers'; else if (x.auth !== y.auth) why = 'auth'; else if (x.stub !== y.stub) why = 'stub'; else if (x.P.rid === y.P.rid) why = 'rid';
      if (!why && x.dr && y.dr && !x.dr) why = 'dr'; if (why) { x.why = why; continue; } if (elect(x.type) && !x.dr && !y.dr) { x.why = 'nodr'; continue; }
      let state = 'FULL'; if (x.mtu !== y.mtu && !(x.mtu < y.mtu ? x : y).ign) /* the side with the smaller MTU drops the larger DBD */ state = x.mtu > y.mtu ? 'EXCHANGE' : 'EXSTART'; else if (x.state === 'DROTHER' && y.state === 'DROTHER') state = '2WAY';
      x.nbrs.push({ y, state, role: elect(x.type) ? y.state || 'DROTHER' : ' -' , usable: state !== 'EXSTART' && state !== 'EXCHANGE' && elect(x.type) === elect(y.type) }); } }
    // routes
    for (const P of st.ospf) { const D = new Map([[P, { c: 0 }]]); const todo = new Set(st.ospf);
      while (todo.size) { let u = null; for (const q of todo) if (D.has(q) && (!u || D.get(q).c < D.get(u).c)) u = q; if (!u) break; todo.delete(u); const du = D.get(u); for (const x of u.ifs) for (const n of x.nbrs) if (n.usable) { const w = n.y.P, c = du.c + x.cost, nh = u === P ? [{ ip: n.y.i.ip, n: x.i.n }] : du.nh; if (!D.has(w) || c < D.get(w).c) D.set(w, { c, nh: [...nh] }); else if (c === D.get(w).c) for (const h of nh) if (!D.get(w).nh.some(z => z.ip === h.ip)) D.get(w).nh.push(h); } }
      const mine = new Set(P.ifs.map(x => x.area)), areas = Q => new Set(Q.ifs.map(x => x.area)), stub = mine.size === 1 && P.ifs.some(x => x.stub); let tsa = false; const rt = new Map(); const put = (net, len, c, nh, ia) => { const k = net + '/' + len, o = rt.get(k); if (!o || c < o.c) rt.set(k, { net, len, c, nh, ia }); else if (c === o.c) for (const h of nh) if (!o.nh.some(z => z.ip === h.ip)) o.nh.push(h); };
      if (stub) for (const [A, a] of D) { const ar = [...mine][0]; if (A === P || areas(A).size < 2 || !areas(A).has(ar)) continue; if (A.b.some(l => l.startsWith(`area ${ar} stub`))) put(0, 0, a.c + 1, a.nh, true); if (A.b.includes(`area ${ar} stub no-summary`)) tsa = true; }
      for (const [Q, q] of D) { if (Q === P) continue; for (const x of Q.ifs) { if (tsa && !mine.has(x.area)) continue; const len = x.type === 'loopback' ? 32 : x.i.len, nt = netOf(x.i.ip, len), ia = !mine.has(x.area); let done = false;
        if (ia) for (const [A, a] of D) { const ar = new Set(A.ifs.map(z => z.area)); if (ar.size < 2 || !ar.has(x.area)) continue; for (const l of A.b) { const m = l.match(/^area (\S+) range (\S+) (\S+)( not-advertise)?(?: cost (\d+))?/); if (m && m[1] === x.area && len >= maskLen(m[3]) && inNet(nt, m[2], maskLen(m[3]))) { if (!m[4]) put(netOf(m[2], maskLen(m[3])), maskLen(m[3]), m[5] ? a.c + +m[5] : Math.max(q.c, a.c) + x.cost, a.nh, true); done = true; } } }
        if (!done) put(nt, len, q.c + x.cost, q.nh, ia); }
      }
      const ext = (net, len, c, nh) => { if (!rt.has(net + '/' + len)) rt.set(net + '/' + len, { net, len, c, nh, e2: true }); };
      if (!P.ifs.some(x => x.stub) || mine.size > 1) for (const [Q, q] of D) { if (Q === P) continue; const red = k => Q.b.some(l => l.startsWith('redistribute ' + k));
        const o = Q.b.find(l => /^default-information originate/.test(l)); if (o && (/always/.test(o) || Q.d.g.some(l => /^ip route 0\.0\.0\.0 0\.0\.0\.0/.test(l)))) ext(0, 0, 1, q.nh);
        if (red('connected')) for (const i of this.ifs(st, Q.d, Q.vrf)) if (!Q.ifs.some(x => x.i === i)) ext(netOf(i.ip, i.len), i.len, 20, q.nh);
        if (red('static') && !Q.vrf) for (const l of Q.d.g) { const m = l.match(/^ip route (\d\S+) (\S+) /); if (m && maskLen(m[2]) > 0) ext(ip2n(m[1]), maskLen(m[2]), 20, q.nh); } }
      // An ABR that summarizes installs a discard route, so unknown parts of the summary do not loop.
      for (const l of P.b) { const m = l.match(/^area (\S+) range (\S+) (\S+)/); if (!m || mine.size < 2 || !mine.has(m[1])) continue; const len = maskLen(m[3]), net = netOf(m[2], len), k = net + '/' + len, inside = [...rt.values()].filter(x => !x.ia && !x.e2 && x.len > len && inNet(x.net, net, len)); if (inside.length && !rt.has(k)) rt.set(k, { net, len, c: Math.max(...inside.map(x => x.c)), nh: [{ n: 'Null0' }], sum: true }); }
      P.rt = [...rt.values()]; }
  }
  // ---------- BGP ----------
  bgp(st) {
    st.bgp = []; for (const d of this.dev.values()) for (const [h, b] of d.secs(/^router bgp /)) { const mine = this.ifs(st, d), lo = mine.filter(i => /^Lo/.test(i.n)); const P = { d, as: +h.slice(11), b, nb: [], rid: b.map(l => l.match(/^bgp router-id (.+)/)?.[1]).find(Boolean) || (lo.length ? lo : mine).map(i => i.ip).sort((x, y) => ip2n(y) - ip2n(x))[0] || '0.0.0.0', lp: +(b.map(l => l.match(/^bgp default local-preference (\d+)/)?.[1]).find(Boolean) || 100), rib: new Map() };
      for (const l of b) { const m = l.match(/^neighbor (\S+) remote-as (\d+)/); if (!m) continue; const v = re => b.map(x => x.startsWith(`neighbor ${m[1]} `) && x.slice(10 + m[1].length).match(re)).find(Boolean); P.nb.push({ P, ip: m[1], as: +m[2], ibgp: +m[2] === P.as, upd: v(/^update-source (.+)/)?.[1], hop: v(/^ebgp-multihop/), nhs: v(/^next-hop-self/), shut: v(/^shutdown/), off: b.includes(`no neighbor ${m[1]} activate`), pw: v(/^password (.+)/)?.[1] || '', w: +(v(/^weight (\d+)/)?.[1] || 0), rin: v(/^route-map (\S+) in/)?.[1], rout: v(/^route-map (\S+) out/)?.[1] }); } st.bgp.push(P); }
    const src = n => { if (n.upd) { const i = st.ifBy.get(n.P.d.id + '|' + n.upd); return i?.up ? i.ip : null; } const r = this.route(st, n.P.d, n.ip); return r ? r.hop.map(h => st.ifBy.get(n.P.d.id + '|' + h.n)?.ip)[0] : null; };
    for (const P of st.bgp) for (const n of P.nb) { n.src = src(n); const r = this.route(st, P.d, n.ip), conn = r && r.proto === 'C'; n.state = n.shut ? 'Idle (Admin)' : !r || !n.src || (r.len === 0 && !n.ibgp && !n.hop) ? 'Idle' : 'Active'; n.ok = !n.shut && r && n.src && (n.ibgp || conn || n.hop); if (!n.ok && !n.shut) n.state = 'Idle'; }
    for (const P of st.bgp) for (const n of P.nb) { if (!n.ok) continue; const o = st.if.find(i => i.up && i.ip === n.ip)?.d; const Q = st.bgp.find(q => q.d === o); if (!Q || Q.as !== n.as) continue; const m = Q.nb.find(x => x.ip === n.src && !x.shut && (x.ibgp || x.ok) && x.as === P.as); /* one side opening the session is enough */ if (m && m.pw === n.pw && this.trip(st, P.d, n.ip, { src: n.src, proto: 'tcp', dport: 179 }).ok) { n.state = m.state = 'Established'; n.m = m; m.m = n; } }
    const aspath = (d, k, path) => { for (const l of d.g) { const m = l.match(/^ip as-path access-list (\d+) (permit|deny) (.+)$/); if (!m || m[1] !== k) continue; let re; try { re = new RegExp(m[3].replace(/_/g, '(?:^| |$)')); } catch { continue; } if (re.test(path.join(' '))) return m[2] === 'permit'; } return false; };
    const rmap = (d, name, r, out) => { if (!name) return r; const secs = d.secs(new RegExp(`^route-map ${rx(name)}( (permit|deny) (\\d+))?$`)).map(([h, b]) => ({ act: h.split(' ')[2] || 'permit', seq: +(h.split(' ')[3] || 10), b })).sort((a, b) => a.seq - b.seq); if (!secs.length) return r;
      for (const s of secs) { const pl = s.b.map(l => l.match(/^match ip address prefix-list (.+)/)?.[1]).find(Boolean), ac = s.b.map(l => l.match(/^match ip address (?!prefix)(.+)/)?.[1]).find(Boolean); if (pl) { const L = d.g.map(l => l.match(new RegExp(`^ip prefix-list ${rx(pl)} seq (\\d+) (permit|deny) (\\S+?)/(\\d+)(?: ge (\\d+))?(?: le (\\d+))?$`))).filter(Boolean).sort((x, y) => x[1] - y[1]).find(m => { const len = +m[4], lo = +(m[5] || len), hi = +(m[6] || (m[5] ? 32 : len)); return r.len >= lo && r.len <= hi && r.len >= len && inNet(r.net, m[3], len); }); if (!L || L[2] === 'deny') continue; } if (ac) { const R = parseAcl(d, ac); if (!R || aclCheck(R, { src: n2ip(r.net), dst: '255.255.255.255', proto: 'ip' })?.act !== 'permit') continue; }
        const ap = s.b.map(l => l.match(/^match as-path (\d+)/)?.[1]).find(Boolean); if (ap && !aspath(d, ap, out ? r.path.slice(1) : r.path)) continue;
        if (s.act === 'deny') return null; r = { ...r }; for (const l of s.b) { let m; if (m = l.match(/^set local-preference (\d+)/)) r.lp = +m[1]; if (m = l.match(/^set metric (\d+)/)) r.med = +m[1]; if (m = l.match(/^set weight (\d+)/)) r.w = +m[1]; if (m = l.match(/^set as-path prepend (.+)/)) r.path = [...m[1].split(/\s+/).map(Number), ...r.path]; } return r; } return null; };
    const better = (a, b, P) => { const k = [b.w - a.w, b.lp - a.lp, (b.local ? 1 : 0) - (a.local ? 1 : 0), a.path.length - b.path.length, a.path[0] === b.path[0] || P.b.includes('bgp always-compare-med') ? a.med - b.med : 0, (a.ibgp ? 1 : 0) - (b.ibgp ? 1 : 0), (a.igp || 0) - (b.igp || 0), ip2n(a.rid) - ip2n(b.rid), ip2n(a.nh || '0.0.0.0') - ip2n(b.nh || '0.0.0.0')]; return (k.find(x => x) || 0) < 0; };
    for (let it = 0; it < 10; it++) { const nx = new Map(); for (const P of st.bgp) { const T = new Map(); nx.set(P, T); const add = r => { const k = r.net + '/' + r.len; (T.get(k) || T.set(k, []).get(k)).push(r); };
        for (const l of P.b) { const m = l.match(/^network (\S+)(?: mask (\S+))?/); if (!m) continue; const len = m[2] ? maskLen(m[2]) : +m[1].split('.')[0] < 128 ? 8 : +m[1].split('.')[0] < 192 ? 16 : 24; const r = st.rib0.get(P.d.id + '|')?.find(x => x.net === ip2n(m[1]) && x.len === len); if (r) add({ net: r.net, len, path: [], lp: 100, med: r.metric || 0, w: 32768, local: true, nh: '0.0.0.0', rid: P.rid }); }
        for (const [k, p] of [['connected', 'C'], ['static', 'S'], ['ospf', 'O']]) if (P.b.some(l => l.startsWith('redistribute ' + k))) for (const x of st.rib0.get(P.d.id + '|') || []) if (x.proto === p && x.len && !x.sum && !T.has(x.net + '/' + x.len)) add({ net: x.net, len: x.len, path: [], lp: 100, med: x.metric || 0, w: 32768, local: true, inc: true, nh: '0.0.0.0', rid: P.rid });
        for (const n of P.nb) if (n.m && !n.off && !n.m.off) for (const [, L] of n.m.P.rib) { let r = L.find(x => x.best); if (!r || (r.ibgp && n.ibgp)) continue; const Q = n.m.P; r = { ...r, w: 0, local: false, best: false }; if (!n.ibgp) { r.lp = undefined; if (!r.own0) r.med = L.find(x => x.best).local ? r.med : 0; r.path = [Q.as, ...r.path]; r.nh = n.ip; } else if (r.nh === '0.0.0.0' || n.m.nhs) r.nh = n.ip; r = rmap(Q.d, n.m.rout, r, !n.ibgp); if (!r || (!n.ibgp && r.path.includes(P.as))) continue; r = { ...r, lp: r.lp ?? P.lp, w: n.w, ibgp: n.ibgp, rid: Q.rid, from: n.ip }; r = rmap(P.d, n.rin, r); if (!r) continue; const via = this.lpm(st.rib0.get(P.d.id + '|') || [], r.nh) || this.lpm([...P.rib.values()].flat().filter(x => x.best && !x.local && !(x.net === r.net && x.len === r.len) && x.nh !== r.nh), r.nh); r.valid = !!via; r.igp = via?.metric || 0; add(r); }
        for (const L of T.values()) { let b = null; for (const r of L) if (r.local || r.valid) if (!b || better(r, b, P)) b = r; if (b) b.best = true; } }
      for (const P of st.bgp) P.rib = nx.get(P); }
  }
  static covers(net, len, ip) { return inNet(ip, net, len); }
  // ---------- RIB ----------
  lpm(rib, ip) { const n = typeof ip === 'string' ? ip2n(ip) : ip; let b = null; for (const r of rib) if (netOf(n, r.len) === r.net && (!b || r.len > b.len)) b = r; return b; }
  route(st, d, ip, vrf = '') { return this.lpm(st.rib.get(d.id + '|' + vrf) || [], ip); }
  ribs(st, withBgp) {
    st.rib = new Map(); for (const d of this.dev.values()) { if (d.kind === 'pc') { const i = st.if.find(x => x.d === d); st.rib.set(d.id + '|', i.up ? [{ net: netOf(i.ip, i.len), len: i.len, proto: 'C', hop: [{ n: i.n }], ad: 0 }, ...(d.gw ? [{ net: 0, len: 0, proto: 'S', hop: [{ ip: d.gw, n: i.n }], ad: 1 }] : [])] : []); continue; }
      const vr = new Set(['', ...st.if.filter(i => i.d === d).map(i => i.vrf)]); for (const vrf of vr) { const R = new Map(); const put = r => { const k = r.net + '/' + r.len, o = R.get(k); if (!o || r.ad < o.ad) R.set(k, r); else if (r.ad === o.ad && r.proto === o.proto && r.proto === 'S') o.hop.push(...r.hop); };
        for (const i of this.ifs(st, d, vrf)) put({ net: netOf(i.ip, i.len), len: i.len, proto: 'C', ad: 0, hop: [{ n: i.n }] });
        for (const P of st.ospf) if (P.d === d && P.vrf === vrf && P.rt) for (const r of P.rt) put({ net: r.net, len: r.len, proto: 'O', ia: r.ia, e2: r.e2, sum: r.sum, ad: 110, metric: r.c, hop: r.nh.map(h => ({ ip: h.ip, n: h.n })) });
        if (withBgp && !vrf) for (const P of st.bgp) if (P.d === d) for (const L of P.rib.values()) { const b = L.find(x => x.best); if (b && !b.local) put({ net: b.net, len: b.len, proto: 'B', ad: b.ibgp ? 200 : 20, metric: b.med, hop: [{ ip: b.nh }], bgp: b }); }
        const S = d.g.map(l => { const m = l.match(/^ip route (?:vrf (\S+) )?(\S+) (\S+) (\S+)(?: (\d+\.\S+))?(?: (\d+))?(?: track (\d+))?( global)?$/); return m && (m[1] || '') === vrf && isIp(m[2]) && { net: netOf(m[2], maskLen(m[3])), len: maskLen(m[3]), via: m[4], ip2: m[5], ad: +(m[6] || 1), tr: +(m[7] || 0), glob: !!m[8] }; }).filter(Boolean);
        for (let k = 0; k < 3; k++) for (const s of S) { if (s.done || (s.tr && st.track.get(d.id + '|' + s.tr) === false)) continue; let ok; if (isIp(s.via)) { const b = this.lpm(s.glob ? (st.rib.get(d.id + '|') || []) : [...R.values()], s.via); ok = b && (b.len > 0) && !(b.net === s.net && b.len === s.len); } else ok = st.ifBy.get(d.id + '|' + s.via)?.line; if (ok) { s.done = true; put({ net: s.net, len: s.len, proto: 'S', ad: s.ad, metric: 0, hop: [isIp(s.via) ? { ip: s.via, glob: s.glob } : { n: s.via, ip: s.ip2 }] }); } }
        const L = [...R.values()]; for (let k = 0; k < 5; k++) for (const r of L) for (const h of r.hop) if (!h.n && h.ip) { const c = this.lpm((h.glob ? st.rib.get(d.id + '|') : L.filter(x => x !== r)) || [], h.ip); h.n = c?.hop[0].n; } st.rib.set(d.id + '|' + vrf, L); } }
  }
  // ---------- FHRP ----------
  fhrp(st) {
    st.fhrp = []; for (const i of st.if) { if (i.pc || !i.d.iface(i.n)) continue; for (const k of ['standby', 'vrrp']) { const gs = new Set(i.d.iface(i.n).map(l => l.match(new RegExp(`^${k} (\\d+) `))?.[1]).filter(Boolean)); for (const g of gs) { const v = re => i.d.ifv(i.n, new RegExp(`^${k} ${g} ${re}`)); const vip = v('ip (\\S+)')?.[1]; if (!vip) continue; const base = +(v('priority (\\d+)')?.[1] || 100); let p = base; const tr = []; for (const l of i.d.iface(i.n)) { const m = l.match(new RegExp(`^${k} ${g} track (\\d+)(?: decrement (\\d+))?`)); if (m) { const down = st.track.get(i.d.id + '|' + m[1]) === false; tr.push({ id: m[1], dec: +(m[2] || 10), down }); if (down) p -= +(m[2] || 10); } }
      st.fhrp.push({ i, k, g: +g, vip, base, p: Math.max(0, p), tr, pre: k === 'vrrp' ? true : !!v('preempt'), ver: +(i.d.ifv(i.n, /^standby version (\d)/)?.[1] || 1), auth: v('authentication (.+)')?.[1] || '', timers: v('timers (\\d+) (\\d+)') }); } } }
    const G = new Map(); for (const x of st.fhrp) { x.state = 'Init'; if (!x.i.up) continue; const key = [x.i.dom, x.k, x.g, x.ver, x.auth].join('|'); (G.get(key) || G.set(key, []).get(key)).push(x); }
    for (const xs of G.values()) { const mk = `${xs[0].k}|${xs[0].g}|${xs.map(x => x.i.n).sort()[0]}`; const s = [...xs].sort((a, b) => b.p - a.p || ip2n(b.i.ip) - ip2n(a.i.ip)); const old = s.find(x => this.active.get(mk) === x.i.d.id); let act = s[0]; if (old && old !== act && (!act.pre || act.p === old.p)) act = old; if (!st.dry) this.active.set(mk, act.i.d.id); const rest = s.filter(x => x !== act);
      for (const x of xs) { x.act = act; x.sby = rest[0]; x.state = x === act ? (x.k === 'vrrp' ? 'Master' : 'Active') : x.k === 'vrrp' ? 'Backup' : x === rest[0] ? 'Standby' : 'Listen'; if (x.vip !== act.vip) { x.state = x.k === 'vrrp' ? 'Master' : 'Active'; x.act = x; x.sby = null; x.diff = true; act.sby = null; } } }
  }
  static vmac(x) { const h = (n, w) => n.toString(16).padStart(w, '0'); return x.k === 'vrrp' ? '0000.5e00.01' + h(x.g, 2) : x.ver === 2 ? '0000.0c9f.f' + h(x.g, 3) : '0000.0c07.ac' + h(x.g, 2); }
  owner(st, dom, ip, not) { return st.if.find(i => i.up && i.dom === dom && i.ip === ip && i.d !== not) || st.fhrp.find(x => x.i.up && x.i.dom === dom && x.vip === ip && x.act === x)?.i; }

  // ---------- Forwarding ----------
  acl(dev, ifn, dir, pkt) { const m = dev.ifv(ifn, new RegExp(`^ip access-group (\\S+) ${dir}$`)); if (!m) return true; const R = parseAcl(dev, m[1]); if (!R || !R.length) return true; const r = aclCheck(R, pkt); if (r) this.hits.set(`${dev.id}|${m[1]}|${r.seq}`, (this.hits.get(`${dev.id}|${m[1]}|${r.seq}`) || 0) + 1); return r?.act === 'permit'; }
  // Static NAT entries: whole addresses, or one TCP/UDP port
  statics(st, d) { return d.g.map(l => { const m = l.match(/^ip nat inside source static (\d\S+) (\S+)/); if (m) return { il: m[1], ig: m[2] }; const q = l.match(/^ip nat inside source static (tcp|udp) (\S+) (\d+) (?:interface (\S+)|(\S+)) (\d+)/); return q && { proto: q[1], il: q[2], ilp: +q[3], ig: q[4] ? st.ifBy.get(d.id + '|' + q[4])?.ip : q[5], igp: +q[6] }; }).filter(x => x?.ig); }
  natOut(st, d, p) { const T = this.nat.get(d.id) || this.nat.set(d.id, []).get(d.id); for (const s of this.statics(st, d)) if (s.il === p.src && (!s.proto || (s.proto === p.proto && s.ilp === p.sport))) return { ...p, src: s.ig, sport: s.proto ? s.igp : p.sport };
    for (const l of d.g) { const m = l.match(/^ip nat inside source list (\S+) (interface|pool) (\S+)( overload)?$/); if (!m) continue; const R = parseAcl(d, m[1]); if (!R || aclCheck(R, p)?.act !== 'permit') continue; const old = T.find(t => t.il === p.src && (!t.pat || (t.proto === p.proto && t.ilp === p.sport))); if (old) return { ...p, src: old.ig, sport: old.pat ? old.igp : p.sport };
      let ig; const over = !!m[4]; if (m[2] === 'interface') { ig = st.ifBy.get(d.id + '|' + ifLong(m[3]))?.ip; if (!ig) return null; } else { const P = d.get(new RegExp(`^ip nat pool ${rx(m[3])} (\\S+) (\\S+) `)); if (!P) return null; const a = ip2n(P[1]), b = ip2n(P[2]); if (over) ig = P[1]; else for (let x = a; x <= b; x++) if (!T.some(t => t.ig === n2ip(x))) { ig = n2ip(x); break; } if (!ig) return null; }
      const pat = over || m[2] === 'interface'; let igp = p.sport; while (pat && (T.some(t => t.ig === ig && t.igp === igp && t.proto === p.proto) || this.statics(st, d).some(s => s.ig === ig && s.igp === igp && s.proto === p.proto))) igp++; const t = { il: p.src, ilp: p.sport, ig, igp, og: p.dst, ogp: p.dport, proto: p.proto, pat }; T.push(t); return { ...p, src: ig, sport: pat ? igp : p.sport }; } return p; }
  natIn(st, d, p) { for (const s of this.statics(st, d)) if (s.ig === p.dst && (!s.proto || (s.proto === p.proto && s.igp === p.dport))) return { ...p, dst: s.il, dport: s.proto ? s.ilp : p.dport }; const t = (this.nat.get(d.id) || []).find(t => t.ig === p.dst && (!t.pat || (t.igp === p.dport && t.proto === p.proto))); return t ? { ...p, dst: t.il, dport: t.pat ? t.ilp : p.dport } : p; }
  // NetFlow cache: one entry per source and destination, only for a monitor that has a record
  flow(d, ifn, dir, p) { const m = d.ifv(ifn, new RegExp(`^ip flow monitor (\\S+) ${dir}$`))?.[1]; if (!m || !(d.s.get('flow monitor ' + m) || []).some(l => /^record /.test(l))) return; const k = [m, p.src, p.dst].join('|'), T = d.flows ||= new Map(), f = T.get(k) || { m, src: p.src, dst: p.dst, n: 0 }; f.n += p.proto === 'icmp' ? 5 : 1; T.set(k, f); }
  // Follows a next hop until it is on a connected network
  onlink(st, d, ip, outIf) { for (let k = 0; k < 6 && !inNet(ip, outIf.ip, outIf.len); k++) { const x = this.route(st, d, ip, outIf.vrf)?.hop[0].ip; if (!x) break; ip = x; } return ip; }
  send(st, d, p, vrf = '', inIf = null, path = []) {
    for (let ttl = 0; ttl < 24; ttl++) { path.push({ d: d.id, in: inIf?.n });
      if (inIf && !inIf.pc && !this.still) this.flow(d, inIf.n, 'input', p); if (inIf && !inIf.pc) { if (!this.acl(d, inIf.n, 'in', p)) return { ok: false, why: 'acl', at: d.id, path }; if ((d.iface(inIf.n) || []).includes('ip nat outside')) p = this.natIn(st, d, p); }
      const own = st.if.find(i => i.d === d && i.up && i.vrf === vrf && i.ip === p.dst) || st.fhrp.find(x => x.i.d === d && x.vip === p.dst && x.act === x && x.i.up && x.i.vrf === vrf); if (own) return { ok: true, d, p, vrf, path };
      const r = this.route(st, d, p.dst, vrf); if (!r) return { ok: false, why: inIf ? 'unreach' : 'noroute', at: d.id, path }; const h = r.hop[0]; let outIf = st.ifBy.get(d.id + '|' + h.n); if (!outIf?.up) return { ok: false, why: 'unreach', at: d.id, path };
      if (h.glob || outIf.vrf !== vrf) vrf = outIf.vrf; if (inIf && !inIf.pc && (d.iface(inIf.n) || []).includes('ip nat inside') && (d.iface(outIf.n) || []).includes('ip nat outside')) { p = this.natOut(st, d, p); if (!p) return { ok: false, why: 'nat', at: d.id, path }; }
      if (inIf && !this.acl(d, outIf.n, 'out', p)) return { ok: false, why: 'acl', at: d.id, path };
      if (inIf && !inIf.pc && !this.still) this.flow(d, outIf.n, 'output', p);
      if (/^Tunnel/.test(outIf.n)) { const j = this.seg(st, outIf)[0]; if (!j) return { ok: false, why: 'timeout', at: d.id, path }; path.push({ tun: 1 }); d = j.d; inIf = j; vrf = j.vrf; continue; }
      const nh = h.ip && isIp(h.ip) && r.proto !== 'C' ? h.ip : p.dst; const o = this.owner(st, outIf.dom, nh === p.dst ? nh : this.onlink(st, d, nh, outIf), d); if (!o) return { ok: false, why: 'timeout', at: d.id, path }; d = o.d; inIf = o; vrf = o.vrf; }
    return { ok: false, why: 'loop', path };
  }
  trip(st, dev, dst, o = {}) { // request and reply
    const vrf = o.vrf || ''; let src = o.src; if (!src) { const r = this.route(st, dev, dst, vrf); if (!r) return { ok: false, why: 'noroute', path: [{ d: dev.id }] }; src = st.if.find(i => i.d === dev && i.up && i.ip === dst)?.ip || st.ifBy.get(dev.id + '|' + r.hop[0].n)?.ip; } if (!src) return { ok: false, why: 'noroute', path: [{ d: dev.id }] };
    const proto = o.proto || 'icmp', p = { src, dst, proto, sport: o.sport || 1024 + (this.seq = ((this.seq || 0) + 1) % 40000), dport: o.dport || 0 }; if (proto === 'icmp') p.dport = p.sport; const a = this.send(st, dev, p, vrf); if (!a.ok) return a;
    if (o.serve) { const s = o.serve(a.d, a.p); if (s !== true) return { ok: false, why: s, at: a.d.id, path: a.path }; }
    const b = this.send(st, a.d, { src: a.p.dst, dst: a.p.src, proto, sport: a.p.dport, dport: a.p.sport, est: true, reply: true }, a.vrf); if (!b.ok) return { ...b, back: true, why: b.why === 'noroute' ? 'timeout' : b.why === 'acl' || b.why === 'unreach' ? 'timeout' : b.why, real: b.why, fwd: a.path }; if (b.d !== dev) return { ok: false, why: 'timeout', path: a.path };
    return { ok: true, path: a.path, back: b.path, to: a.d };
  }
  // ---------- everything ----------
  compute() {
    return this.quiet(() => this.solveAll()); }
  solveAll() {
    // errdisable recovery: the port is tried again on every change and closes again while BPDUs still arrive.
    const log = [], was = new Set(); for (const k of [...this.errdis.keys()]) if (this.d(k.split('|')[0]).g.some(l => /^errdisable recovery cause (bpduguard|all)$/.test(l))) { was.add(k); this.errdis.delete(k); }
    let st; for (let k = 0; k < 6; k++) { st = { log, track: new Map() }; this.l2(st); this.stp(st); if (!this.guard(st, was)) break; }
    for (const k of was) if (!this.errdis.has(k)) { const [id, p] = k.split('|'); log.push([this.d(id), `%PM-4-ERR_RECOVER: Attempting to recover from bpduguard err-disable state on ${ifShort(p)}`]); }
    const tracks = []; for (const d of this.dev.values()) for (const [h] of d.secs(/^track /)) { const m = h.match(/^track (\d+) (?:ip sla (\d+)|interface (\S+))/); if (m) tracks.push({ d, id: m[1], sla: m[2], ifn: m[3] }); }
    const run = (track, tun) => { st.track = track; this.l3(st, tun); this.ospf(st); st.dry = true; this.fhrp(st); st.bgp = []; this.ribs(st, false); st.rib0 = st.rib; this.bgp(st); this.ribs(st, true); };
    const tunSolve = track => { st.rec = new Set(); let up = new Map(); run(track, up); const T = []; for (const d of this.dev.values()) for (const [h, b] of d.secs(/^interface Tunnel/)) { const n = h.slice(10), s = d.ifv(n, /^tunnel source (.+)/)?.[1], q = d.ifv(n, /^tunnel destination (.+)/)?.[1]; T.push({ d, n, s, q, k: d.id + '|' + n }); }
      if (!T.length) return; for (let k = 0; k < 4; k++) { const sip = t => isIp(t.s || '') ? st.if.find(i => i.d === t.d && i.up && i.ip === t.s)?.ip : st.ifBy.get(t.d.id + '|' + t.s)?.up && st.ifBy.get(t.d.id + '|' + t.s).ip; const nx = new Map(); for (const t of T) { const a = sip(t), r = t.q && this.route(st, t.d, t.q); if (r && r.hop[0].n === t.n) { st.rec.add(t.k); } if (!a || !r || st.rec.has(t.k)) continue; const o = T.find(x => x !== t && sip(x) === t.q && x.q === a && (x.d.ifv(x.n, /^tunnel mode (.+)/)?.[1] || 'gre ip') === (t.d.ifv(t.n, /^tunnel mode (.+)/)?.[1] || 'gre ip') && (x.d.ifv(x.n, /^tunnel protection (.+)/) ? 1 : 0) === (t.d.ifv(t.n, /^tunnel protection (.+)/) ? 1 : 0)); nx.set(t.k, o ? 'tun:' + [t.k, o.k].sort().join('~') : 'tun:' + t.k); } if (JSON.stringify([...nx]) === JSON.stringify([...up])) break; up = nx; run(track, up); } };
    let tr = new Map(tracks.map(t => [t.d.id + '|' + t.id, true])); tunSolve(tr); st.sla = new Map();
    if (tracks.length || [...this.dev.values()].some(d => d.secs(/^ip sla \d+$/).length)) for (let k = 0; k < 3; k++) { const nx = new Map(); for (const d of this.dev.values()) for (const [h, b] of d.secs(/^ip sla \d+$/)) { const id = h.slice(7), m = b.map(l => l.match(/^(icmp-echo|udp-jitter) (\S+)(?: source-(?:interface|ip) (\S+))?/)).find(Boolean); const sch = d.g.some(l => l.startsWith(`ip sla schedule ${id} `)); let ok = false; if (m && sch) { const s = m[3] && (isIp(m[3]) ? m[3] : st.ifBy.get(d.id + '|' + m[3])?.up && st.ifBy.get(d.id + '|' + m[3]).ip); ok = m[3] && !s ? false : this.trip(st, d, m[2], { src: s || undefined }).ok; } st.sla.set(d.id + '|' + id, { sch, ok, m }); }
      for (const t of tracks) nx.set(t.d.id + '|' + t.id, t.sla ? !!st.sla.get(t.d.id + '|' + t.sla)?.ok : !!st.ifBy.get(t.d.id + '|' + ifLong(t.ifn))?.line); if (JSON.stringify([...nx]) === JSON.stringify([...tr])) break; tr = nx; tunSolve(tr); }
    st.track = tr; st.dry = false; this.fhrp(st); this.diff(st, log); this.st = st; return st;
  }
  snap(st) { const s = new Map(); for (const i of st.if) if (!i.pc) { s.set(`if|${i.d.id}|${i.n}`, i.line); if (/^(Gig|Ten|Fast)[^.]*$/.test(i.n)) s.set(`link|${i.d.id}|${i.n}`, i.shut ? 'admin' : this.physUp(i.d, i.n) ? 'up' : 'down'); } for (const P of st.ospf) for (const x of P.ifs) for (const n of x.nbrs) s.set(`ospf|${P.d.id}|${P.pid}|${n.y.P.rid}|${x.i.n}`, n.state); for (const x of st.fhrp) s.set(`${x.k}|${x.i.d.id}|${x.i.n}|${x.g}`, x.state); for (const P of st.bgp) for (const n of P.nb) s.set(`bgp|${P.d.id}|${n.ip}`, n.state === 'Established'); for (const [k, v] of st.track) s.set('track|' + k, v); for (const k of st.rec) s.set('rec|' + k, true); return s; }
  diff(st, log) { const now = this.snap(st), old = this.last; this.last = now; if (!old) return; const D = k => this.d(k.split('|')[1]); for (const k of new Set([...old.keys(), ...now.keys()])) { const a = old.get(k), b = now.get(k); if (a === b) continue; const t = k.split('|'), d = D(k); if (!d) continue;
      if (t[0] === 'link' && a) log.push([d, b === 'admin' ? `%LINK-5-CHANGED: Interface ${t[2]}, changed state to administratively down` : `%LINK-3-UPDOWN: Interface ${t[2]}, changed state to ${b}`]);
      if (t[0] === 'if' && (a !== undefined || b)) log.push([d, `%LINEPROTO-5-UPDOWN: Line protocol on Interface ${t[2]}, changed state to ${b ? 'up' : 'down'}`]);
      if (t[0] === 'ospf' && (a === 'FULL' || b === 'FULL')) log.push([d, `%OSPF-5-ADJCHG: Process ${t[2]}, Nbr ${t[3]} on ${t[4]} from ${b === 'FULL' ? 'LOADING to FULL, Loading Done' : 'FULL to DOWN, Neighbor Down'}`]);
      if ((t[0] === 'standby' || t[0] === 'vrrp') && b) log.push([d, t[0] === 'vrrp' ? `%VRRP-6-STATECHANGE: ${t[2]} Grp ${t[3]} state ${a || 'Init'} -> ${b}` : `%HSRP-5-STATECHANGE: ${t[2]} Grp ${t[3]} state ${a || 'Init'} -> ${b}`]);
      if (t[0] === 'bgp' && (a || b)) log.push([d, `%BGP-5-ADJCHANGE: neighbor ${t[2]} ${b ? 'Up' : 'Down'}`]);
      if (t[0] === 'track') { const h = d.secs(new RegExp(`^track ${t[2]} `))[0]?.[0].split(' ').slice(2).join(' '); if (h && a !== undefined) log.push([d, `%TRACK-6-STATE: ${t[2]} ${h.replace(/interface (\S+)/, (_, x) => 'interface ' + ifShort(x))} ${b ? 'Down -> Up' : 'Up -> Down'}`]); else if (h && !b) log.push([d, `%TRACK-6-STATE: ${t[2]} ${h} Up -> Down`]); }
      if (t[0] === 'rec' && b) log.push([d, `%ADJ-5-PARENT: Midchain parent maintenance for IP midchain out of ${t[2]} - looped chain attempting to stack`], [d, `%TUN-5-RECURDOWN: ${t[2]} temporarily disabled due to recursive routing`]); }
    for (const [k, m] of st.member) if (m.flag === 'x') { const [id, p] = k.split('|'), key = 'x' + k; if (!old.has(key)) log.push([this.d(id), `%EC-5-CANNOT_BUNDLE2: ${p} is not compatible with its partner and will be suspended`]); this.last.set(key, 1); } }
}

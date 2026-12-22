// Runs one lab: boots the network, keeps one console per device, spreads syslog, fires EEM applets, grades objectives.
import { Net } from './net.js';
import { Session, boot } from './cli.js';

const stamp = () => { const d = new Date(), p = (n, w = 2) => String(n).padStart(w, '0'); return `*${d.toLocaleString('en-US', { month: 'short' })} ${String(d.getDate()).padStart(2)} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}.${p(d.getMilliseconds(), 3)}: `; };

export class LabRun {
  constructor(lab) {
    this.lab = lab; this.net = new Net(lab); this.sessions = new Map();
    this.locked = new Set(lab.devices.filter(d => d.locked).map(d => d.id));
    lab.init?.(this.net); this.net.runApplet = (d, name, b) => this.applet(d, name, b, true);
    this.bootErrors = boot(this.net, lab.cfg || {});
    // Cables that start unplugged are listed in the lab as { cut: true }.
    for (const l of this.net.st.log) l[0].logs.push(stamp() + l[1]);
    this.commands = 0;
  }
  session(id) { if (!this.sessions.has(id)) this.sessions.set(id, new Session(this.net, this.net.d(id))); return this.sessions.get(id); }
  // returns { out, keep, trace, logs: [[deviceId, line], ...] }
  exec(id, line) {
    const s = this.session(id); const before = s.prompt, secret = !!s.asking?.secret; const r = s.run(line); if (line.trim()) this.commands++;
    return { ...r, prompt: before, secret, logs: r.changed ? this.refresh() : [] };
  }
  cable(i, cut) { this.moved = true; this.net.links[i].cut = cut; return this.refresh(); }
  refresh(depth = 0) {
    this.net.compute(); const logs = this.net.st.log.map(([d, m]) => [d.id, stamp() + m]); for (const [id, m] of logs) this.net.d(id).logs.push(m);
    if (depth < 3) for (const [d, msg] of this.net.st.log) for (const [h, b] of d.secs(/^event manager applet /)) {
      const pat = b.map(l => l.match(/^event syslog pattern "?(.+?)"?$/)?.[1]).find(Boolean); if (!pat) continue;
      let re; try { re = new RegExp(pat); } catch { continue; } if (!re.test(msg)) continue;
      const name = h.slice(21); logs.push(...this.applet(d, name, b), ...this.refresh(depth + 1));
    }
    return logs;
  }
  applet(d, name, b, manual = false) {
    const s = new Session(this.net, d); s.priv = false; const out = [];
    const acts = b.filter(l => /^action /.test(l)).sort((x, y) => { const a = x.split(' ')[1], c = y.split(' ')[1]; return a < c ? -1 : a > c ? 1 : 0; }); // labels sort as text, like IOS
    let failed = false;
    for (const a of acts) {
      const c = a.match(/^action \S+ cli command "?(.+?)"?$/)?.[1], m = a.match(/^action \S+ syslog (?:priority \S+ )?msg "?(.+?)"?$/)?.[1];
      const put = a.match(/^action \S+ puts "?(.+?)"?$/)?.[1]; if (put && manual) out.push([d.id, put]);
      if (c) { const r = s.run(c); if (r.out.some(x => /^%\s?(Invalid|Incomplete|Ambiguous)/.test(x))) failed = true; }
      if (m) { const l = `${stamp()}%HA_EM-6-LOG: ${name}: ${m}`; d.logs.push(l); out.push([d.id, l]); }
    }
    if (manual) d.eemRan = failed ? null : name; else d.eemAuto = failed ? null : name; return out;
  }
  // Grading sends test packets, so the counters and the NAT table are put back afterwards.
  grade() { return this.net.quiet(() => this.goals()); }
  goals() { const H = helpers(this.net); return this.lab.goals.map(g => { try { return !!g.ok(H, this.net); } catch { return false; } }); }
  solve() { const errs = []; for (const [id, text] of this.lab.solution) { const s = this.session(id); s.stack = this.net.d(id).kind === 'pc' ? ['pc'] : ['exec']; s.ctx = null; s.sub = null; for (const l of text.split('\n').map(x => x.trim()).filter(Boolean)) { const r = this.exec(id, l); if (r.out.some(x => /^%\s?(Invalid|Incomplete|Ambiguous|Specify|class map|Access VLAN)|^Bad|rejected|^Command/.test(x))) errs.push(`${id}: ${l} -> ${r.out.join(' ')}`); } this.exec(id, 'end'); } return errs; }
}

import { serve, login } from './cli.js';
import { parseAcl, aclCheck } from './net.js';
import { police } from './util.js';
export function helpers(net) {
  const st = net.st, D = id => net.d(id);
  return {
    st, D,
    ping: (a, ip, o) => net.trip(st, D(a), ip, o).ok,
    tcp: (a, ip, port) => net.trip(st, D(a), ip, { proto: 'tcp', dport: port, serve: serve(net, port) }).ok,
    login: (id, kind, u, p) => login(D(id), kind, u, p),
    g: (id, re) => D(id).g.some(l => re.test(l)),
    sec: (id, h) => D(id).s.get(h) || [],
    secs: (id, re) => D(id).secs(re),
    ifc: (id, n, re) => (D(id).iface(n) || []).some(l => re.test(l)),
    up: (id, n) => !!st.ifBy.get(id + '|' + n)?.line,
    route: (id, ip, vrf = '') => net.route(st, D(id), ip, vrf),
    rib: (id, vrf = '') => st.rib.get(id + '|' + vrf) || [],
    ospf: (id, n) => st.ospf.filter(P => P.d.id === id).flatMap(P => P.ifs).find(x => x.i.n === n),
    full: (id, n) => { const x = st.ospf.filter(P => P.d.id === id).flatMap(P => P.ifs).find(y => y.i.n === n); return !!x && x.nbrs.length > 0 && x.nbrs.every(y => y.state === 'FULL'); },
    bgp: (id, ip) => st.bgp.find(P => P.d.id === id)?.nb.find(n => n.ip === ip)?.state === 'Established',
    bgpRib: (id, k) => st.bgp.find(P => P.d.id === id)?.rib.get(k) || [],
    fhrp: (id, g) => st.fhrp.find(x => x.i.d.id === id && x.g === g),
    trunk: (id, p) => { const e = st.oper.get(id + '|' + p); return !!e && (e[1] === 'a' ? e[0].oa : e[0].ob) === 'trunk'; },
    sw: (id, p) => net.sw(D(id), p),
    vlans: id => net.vlans(D(id)),
    member: (id, p) => st.member.get(id + '|' + p),
    stp: (id, v) => st.stp.get(v)?.info.get(id), stpPort: (id, v, p) => st.stp.get(v)?.ports.get(id + '|' + p),
    ntp: id => net.ntp(D(id)), sla: (id, n) => st.sla.get(id + '|' + n), track: (id, n) => st.track.get(id + '|' + n),
    errdis: (id, p) => net.errdis.has(id + '|' + p), rec: (id, n) => st.rec.has(id + '|' + n),
    police: (id, map, cls) => { const b = D(id).s.get('policy-map ' + map) || [], i = b.indexOf('class ' + cls); if (i < 0) return null; for (let j = i + 1; b[j] && !/^class /.test(b[j]); j++) if (/^police /.test(b[j])) return police(b[j]); return null; },
    acl: (id, name, pkt) => { const R = parseAcl(D(id), name); return R ? aclCheck(R, pkt)?.act === 'permit' : null; },
  };
}

// ---------- Guided run ----------
// The solution as [device, line] pairs.
export const steps = lab => lab.solution.flatMap(([d, t]) => t.split('\n').map(x => x.trim()).filter(Boolean).map(c => [d, c]));
// Where a console is: its modes, the block it is in, and whether it waits for an answer or has lost its privileges.
export const spot = s => s.stack.join('/') + '|' + (s.ctx?.many || [s.ctx?.h || '']).join() + (/pclass|police/.test(s.stack) ? '|' + s.cls : '') + (s.asking ? '|?' : '') + (s.priv ? '' : '|>');
// For every line of the solution: the place it must be typed in, and the lines that lead there from the exec prompt.
export function places(lab) {
  const run = new LabRun(lab), at = new Map(), out = [];
  for (const [d, c] of steps(lab)) { const s = run.session(d), was = spot(s), way = at.get(d) || []; const o = { spot: was, way }; out.push(o); run.exec(d, c); o.then = spot(s); const n = s.stack.length; if (spot(s) !== was) at.set(d, /^(exit.*|end)$/.test(c) || (n === 2 && way.length) ? way.slice(0, n - 1) : [...way.slice(0, Math.max(0, n - 2)), c]); }
  return out;
}
// The lines that bring a console from wherever it is to one of those places. An open question is dropped first.
export const back = (s, way) => { s.asking = null; return [...(s.stack.length > 1 ? ['end'] : []), ...(s.priv ? [] : ['enable']), ...way]; };
// Did this line do the step? A plain line only counts in the right place; one that enters a mode counts when it ends up there.
export const did = (s, at, lost) => !lost || (at.then !== at.spot && spot(s) === at.then);

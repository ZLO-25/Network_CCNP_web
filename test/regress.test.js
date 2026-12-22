// Behaviours found wrong in review; each case is a short console session.
import test from 'node:test'; import assert from 'node:assert/strict';
import { LABS } from '../js/labs.js'; import { LabRun } from '../js/sim/lab.js';
const run = id => new LabRun(LABS.find(l => l.id === id));
const type = (r, d, s) => s.split(';').flatMap(c => r.exec(d, c.trim()).out);
const text = (r, d, c) => { type(r, d, 'end'); return r.exec(d, c).out.join('\n'); };
const cfg = (r, d, s) => type(r, d, 'configure terminal;' + s).filter(x => !/^Enter config/.test(x));
const pass = r => r.grade().map(g => (g.ok ?? g) ? 'P' : 'F').join('');
const solved = (id, extra = {}) => { const r = run(id); r.solve(); for (const [d, s] of Object.entries(extra)) { r.exec(d, 'end'); cfg(r, d, s); } return pass(r); };

test('exit leaves one mode at a time', () => {
  const r = run('copp'), p = () => r.session('r1').prompt; cfg(r, 'r1', 'class-map CM-X;policy-map P;class CM-X;police 8000');
  const seen = [p()]; for (let i = 0; i < 4; i++) { r.exec('r1', 'exit'); seen.push(p()); }
  assert.deepEqual(seen.map(x => x.replace(/^r1/, '').trim()), ['(config-pmap-c-police)#', '(config-pmap-c)#', '(config-pmap)#', '(config)#', '#']);
});
test('an incomplete "no" changes nothing', () => {
  const r = run('nat'); const before = text(r, 'r1', 'show running-config');
  for (const c of ['no ip', 'no ip route', 'no ip nat']) assert.match(cfg(r, 'r1', c).join(), /Incomplete/); assert.equal(text(r, 'r1', 'show running-config'), before);
});
test('vrf definition needs an IPv4 address family before addresses', () => {
  const r = run('vrf'); const out = cfg(r, 'r1', 'vrf definition RED;rd 65001:1;interface g0/0/0;vrf forwarding RED;ip address 10.1.1.1 255.255.255.0'); assert.match(out.join('\n'), /Enable IPv4 on that VRF first/);
});
test('OSPF network statement moves to the new area', () => {
  const r = run('ospf-adj'); cfg(r, 'r3', 'router ospf 1;network 10.0.23.0 0.0.0.3 area 0'); const s = text(r, 'r3', 'show running-config'); assert.equal(s.match(/network 10\.0\.23\.0/g).length, 1); assert.match(s, /network 10\.0\.23\.0 0\.0\.0\.3 area 0/);
});
test('numbered ACL is one object in both spellings', () => {
  const r = run('nat'); cfg(r, 'r1', 'access-list 7 permit 10.0.0.0 0.0.0.255;ip access-list standard 7;permit 10.0.1.0 0.0.0.255'); assert.match(text(r, 'r1', 'show access-lists 7'), /10 permit.*\n.*20 permit/);
});
test('grading does not change counters', () => {
  const r = run('acl'); r.solve(); const a = text(r, 'r1', 'show access-lists'); for (let i = 0; i < 3; i++) r.grade(); assert.equal(text(r, 'r1', 'show access-lists'), a);
});
test('removing the untracked route keeps the tracked one', () => {
  const r = run('ipsla'); cfg(r, 'r1', 'ip route 0.0.0.0 0.0.0.0 203.0.113.1 track 1;no ip route 0.0.0.0 0.0.0.0 203.0.113.1'); const s = text(r, 'r1', 'show running-config'); assert.match(s, /203\.0\.113\.1 track 1/); assert.doesNotMatch(s, /0\.0\.0\.0 203\.0\.113\.1$/m);
});
test('huge ranges and bad VLANs answer fast', () => {
  const r = run('trunk'), t = Date.now(); cfg(r, 'sw1', 'vlan 1-4094;vlan 5000;interface range g1/0/1-9999'); assert.ok(Date.now() - t < 1500);
});
test('secrets are masked', () => { const r = run('netconf'); r.solve(); assert.doesNotMatch(text(r, 'r1', 'show running-config'), /Ccnp#2026/); });
test('wrong answers are rejected', () => {
  assert.match(solved('aaa', { r1: 'no ip access-list standard MGMT;ip access-list standard MGMT;permit 10.1.99.0 0.0.0.255' }), /F/);
  assert.match(solved('copp', { r1: 'policy-map PM-COPP;class CM-SSH;police 64000 conform-action transmit exceed-action drop' }), /F/);
  assert.match(solved('bpduguard', { sw1: 'interface g1/0/12;spanning-tree bpdufilter enable' }), /F/);
  assert.match(solved('eem', { r1: 'event manager applet SAY-HI;no action 1.0' }), /F/);
});
test('equivalent answers are accepted', () => {
  assert.doesNotMatch(solved('copp', { r1: 'policy-map PM-COPP;class CM-SSH;no police 128000;police 128000;conform-action transmit;exceed-action drop' }), /F/);
  assert.doesNotMatch(solved('bpduguard', { sw1: 'interface g1/0/12;spanning-tree portfast disable;spanning-tree bpduguard disable' }), /F/);
  assert.doesNotMatch(solved('span', { sw1: 'no monitor session 1;monitor session 1 source interface g1/0/1;monitor session 1 destination interface g1/0/10 encapsulation replicate' }), /F/);
});
test('every show command answers in every lab', () => {
  const cmds = ['show ip interface', 'show mac address-table', 'show bgp ipv4 unicast summary', 'show vlan id 10', 'show interfaces g1/0/1 trunk', 'show lacp neighbor', 'show errdisable recovery', 'show ip nat translations', 'show track 1', 'show flow monitor name FLOW-MON cache', 'show ip bgp', 'show ip route'];
  for (const l of LABS) { const r = run(l.id); r.solve(); for (const d of l.devices) if (d.kind !== 'pc') for (const c of cmds) assert.doesNotMatch(text(r, d.id, c), /undefined|NaN|\[object/, `${l.id} ${d.id} ${c}`); }
});
const bare = (id, dev, change) => { const L = LABS.find(l => l.id === id), r = new LabRun({ ...L, solution: L.solution.map(([d, t]) => [d, d === dev ? change(t) : t]) }); r.solve(); return r; };
test('retyping a line replaces the wrong one', () => {
  const r = run('ntp'); cfg(r, 'sw2', 'ntp server 10.1.99.11'); r.exec('sw2', 'end'); r.solve(); assert.equal(pass(r), 'PPPP');
  const a = run('aaa'); cfg(a, 'r1', 'line vty 0 4;access-class MGNT in'); a.exec('r1', 'end'); a.solve(); assert.equal(pass(a), 'PPPPPP');
  const h = run('hsrp'); h.solve(); cfg(h, 'core1', 'interface vlan 10;standby 10 track 1;standby 10 track 1 decrement 20'); assert.equal(text(h, 'core1', 'show running-config interface vlan 10').match(/track 1/g).length, 1);
  const e = run('eem'); cfg(e, 'r1', 'event manager applet UPLINK-GUARD;event syslog pattern "x";event syslog pattern "y"'); assert.equal(text(e, 'r1', 'show running-config').match(/event syslog/g).length, 1);
});
test('vty ranges stay separate and are all graded', () => {
  assert.equal(solved('aaa', { r1: 'line vty 5 15;transport input none' }), 'PPPPPP'); assert.match(solved('aaa', { r1: 'line vty 5 15;transport input ssh' }), /F/);
  const r = run('aaa'); cfg(r, 'r1', 'line vty 0 15;exec-timeout 5 0'); const s = text(r, 'r1', 'show running-config'); assert.match(s, /line vty 0 4\n password/); assert.match(s, /line vty 5 15\n exec-timeout 5 0/);
});
test('class-map reopens by name', () => { const r = run('copp'); cfg(r, 'r1', 'class-map match-any CM-SSH;class-map CM-SSH;match access-group name ACL-SSH'); assert.equal(text(r, 'r1', 'show class-map').match(/CM-SSH/g).length, 1); });
test('BGP next hop may be reached through a static route or another BGP route', () => {
  const L = t => t.replace('\nneighbor 2.2.2.2 next-hop-self', ''); let r = bare('bgp-peer', 'r1', L); assert.equal(pass(r), 'PPPF'); cfg(r, 'r2', 'ip route 203.0.113.0 255.255.255.252 10.0.12.1'); assert.equal(pass(r), 'PPPP');
  r = bare('bgp-peer', 'r1', L); cfg(r, 'r1', 'router bgp 65001;network 203.0.113.0 mask 255.255.255.252'); assert.equal(pass(r), 'PPPP');
});
test('one side with update-source brings iBGP up', () => { const r = bare('bgp-peer', 'r2', () => 'show clock'); assert.equal(pass(r)[1], 'P'); assert.equal(pass(run('bgp-peer'))[1], 'F'); });
test('answers against the facts fail', () => {
  assert.match(solved('ospf-adj', { r1: 'interface g0/0/1;ip ospf hello-interval 5', r2: 'interface g0/0/0;ip ospf hello-interval 5' }), /F/);
  for (const c of ['no ip access-list extended ACL-ICMP;ip access-list extended ACL-ICMP;permit icmp any any echo', 'no ip access-list extended ACL-SSH;ip access-list extended ACL-SSH;permit tcp host 10.1.99.50 any eq 22', 'class-map CM-SSH;match access-group name ACL-ICMP']) assert.match(solved('copp', { r1: c }), /F/, c);
  assert.match(solved('netconf', { r1: 'netconf-yang ssh port 831' }), /F/);
});
test('NetFlow cache fills with traffic, not with grading', () => { const r = run('netflow'); r.solve(); r.grade(); assert.match(text(r, 'r1', 'show flow monitor FLOW-MON cache'), /entries: +0/); r.exec('pc1', 'ping 10.1.99.50'); assert.match(text(r, 'r1', 'show flow monitor FLOW-MON cache'), /entries: +1/); });
test('a tracked object is replaced only after "no track"', () => { const r = run('hsrp'); r.solve(); assert.match(cfg(r, 'core1', 'track 1 ip sla 5').join(), /delete old config first/); r.exec('core1', 'end'); assert.deepEqual(cfg(r, 'core1', 'no track 1;track 1 ip sla 5'), []); });
test('dotted area and time stamp variants are accepted', () => {
  const r = bare('ospf-sum', 'r2', t => t.replace(/area 1 range/, 'area 0.0.0.1 range')); assert.equal(pass(r), 'PPPP');
  assert.equal(solved('ntp', { sw1: 'service timestamps log datetime localtime show-timezone msec' }), 'PPPP');
});
test('SPAN source direction can be retyped or completed', () => {
  for (const c of ['monitor session 1 source interface g1/0/1 both', 'no monitor session 1 source interface g1/0/1;monitor session 1 source interface g1/0/1 rx;monitor session 1 source interface g1/0/1', 'no monitor session 1 source interface g1/0/1;monitor session 1 source interface g1/0/1 rx;monitor session 1 source interface g1/0/1 tx']) assert.equal(solved('span', { sw1: c }), 'PPPPP', c);
  for (const c of ['monitor session 1 source interface g1/0/2', 'no monitor session 1 source interface g1/0/1;monitor session 1 source interface g1/0/1 rx']) assert.match(solved('span', { sw1: c }), /F/, c);
});
test('CoPP ACL may name the router address', () => assert.equal(solved('copp', { r1: 'no ip access-list extended ACL-SSH;ip access-list extended ACL-SSH;permit tcp any host 10.1.99.1 eq 22' }), 'PPPP'));
test('SPAN sources can be removed by direction', () => { const x = 'monitor session 1 source interface g1/0/2'; for (const c of [`${x} both;no ${x} both`, `${x} rx;${x} tx;no ${x} rx;no ${x} tx`, `${x};no ${x}`]) assert.equal(solved('span', { sw1: c }), 'PPPPP', c); assert.match(solved('span', { sw1: `${x};no ${x} rx` }), /F/); });

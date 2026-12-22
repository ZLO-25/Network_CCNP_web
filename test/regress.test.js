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

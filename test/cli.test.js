import test from 'node:test';
import assert from 'node:assert/strict';
import { labById } from '../js/labs.js';
import { LabRun } from '../js/sim/lab.js';
const run = id => new LabRun(labById[id]);
const out = (r, d, ...l) => l.map(x => r.exec(d, x).out.join('\n')).at(-1);

test('abbreviations, ambiguity, errors', () => {
  const r = run('trunk');
  assert.match(out(r, 'sw1', 'sh ip int br'), /Interface\s+IP-Address/);
  assert.match(out(r, 'sw1', 'show ip'), /Incomplete/);
  assert.match(out(r, 'sw1', 'show foo'), /\^\n% Invalid input/);
  assert.match(out(r, 'sw1', 'conf t', 'int gi1/0/12', 'switchport mode trunk', 'do show int trunk'), /Gi1\/0\/12\s+on\s+802.1q\s+trunking/);
  assert.equal(r.session('sw1').prompt, 'sw1(config-if)# ');
  assert.match(out(r, 'sw1', 'int gi1/0/99'), /Invalid/);
  out(r, 'sw1', 'int gi1/0/12');
  assert.equal(r.session('sw1').complete('switchport acc'), 'switchport access ');
  assert.ok(r.session('sw1').help('switchport ').some(x => /access/.test(x)));
});
test('trunk allowed list add keeps the old VLANs, without add replaces them', () => {
  const r = run('span'); out(r, 'sw1', 'conf t', 'int g1/0/12', 'switchport trunk allowed vlan add 999');
  assert.match(out(r, 'sw1', 'do sh run int g1/0/12'), /allowed vlan 10,999/);
  out(r, 'sw1', 'switchport trunk allowed vlan 999'); assert.match(out(r, 'sw1', 'do sh run int g1/0/12'), /allowed vlan 999/);
});
test('unplugging the uplink moves HSRP when tracking is configured', () => {
  const r = run('hsrp'); r.solve(); assert.match(out(r, 'core1', 'show standby brief'), /Active/);
  r.cable(0, true); assert.match(out(r, 'core2', 'show standby brief'), /Active/); assert.match(out(r, 'pc1', 'ping 192.168.99.1'), / 0% packet loss/);
  r.cable(0, false); assert.match(out(r, 'core1', 'show standby brief'), /Active/);
});
test('IP SLA fails back when the primary path returns', () => {
  const r = run('ipsla'); r.solve(); r.cable(3, false); assert.match(out(r, 'r1', 'show ip route'), /203\.0\.113\.1 to network/); assert.match(out(r, 'pc1', 'ping 8.8.8.8'), / 0% packet loss/);
});
test('NAT table, ACL counters, traceroute, ssh', () => {
  const r = run('nat'); r.solve(); out(r, 'pc1', 'ping 8.8.8.8'); assert.match(out(r, 'r1', 'show ip nat translations'), /icmp 203\.0\.113\.2:\d+\s+10\.1\.10\.10/);
  assert.match(out(r, 'pc1', 'traceroute 8.8.8.8'), /203\.0\.113\.1|8\.8\.8\.8/);
  const a = run('aaa'); a.solve(); out(a, 'ops', 'ssh netadmin@10.1.99.1'); assert.equal(a.session('ops').prompt, 'Password: '); assert.match(out(a, 'ops', 'Ccnp#2026'), /r1>/);
  out(a, 'ops', 'ssh netadmin@10.1.99.1'); assert.match(out(a, 'ops', 'nope'), /failed/);
});
test('every show command runs on every lab before and after the solution', async () => {
  const { G } = await import('../js/sim/grammar.js'); const { LABS } = await import('../js/labs.js');
  for (const lab of LABS) for (const solved of [0, 1]) { const r = new LabRun(lab); if (solved) r.solve(); for (const d of lab.devices) if (d.kind !== 'pc') for (const c of G.exec.filter(x => /^show/.test(x))) { const line = c.replace('<if>', d.ports[0]).replace('<ip>', '10.1.10.10').replace('<w>', 'RED').replace(/<n:.*?>/, '1'); const o = r.exec(d.id, line).out; assert.ok(Array.isArray(o) && !o.join('\n').match(/undefined|NaN|\[object/), `${lab.id} ${d.id} ${line}\n${o.join('\n')}`); } }
});

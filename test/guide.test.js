import test from 'node:test'; import assert from 'node:assert/strict';
import { LABS } from '../js/labs.js'; import { LabRun, steps, places, spot, back, did } from '../js/sim/lab.js';

test('the guided run finds its way back from anywhere, in every lab', () => {
  for (const lab of LABS) {
    const at = places(lab), todo = steps(lab), run = new LabRun(lab);
    todo.forEach(([d, c], i) => {
      const s = run.session(d); assert.equal(spot(s), at[i].spot, `${lab.id} line ${i + 1}`);
      if (s.d.kind !== 'pc') { if (i % 3 === 1) { run.exec(d, 'end'); run.exec(d, 'disable'); } if (i % 3 === 2) { run.exec(d, 'end'); run.exec(d, 'clear counters'); assert.notEqual(spot(s), at[i].spot); } back(s, at[i].way).forEach(l => run.exec(d, l)); assert.equal(spot(s), at[i].spot, `${lab.id} line ${i + 1} after leaving: ${at[i].way.join(' > ')}`); }
      run.exec(d, c);
    });
    assert.ok(run.grade().every(Boolean), lab.id);
  }
});
test('a plain line typed in the wrong place does not count as a step, one that enters a mode does', () => {
  const lab = LABS.find(l => l.id === 'trunk'), at = places(lab), todo = steps(lab), i = todo.findIndex(([, c]) => /^switchport/.test(c)), run = new LabRun(lab), s = run.session(todo[i][0]);
  ['configure terminal', 'interface g1/0/5'].forEach(l => run.exec(todo[i][0], l)); assert.notEqual(spot(s), at[i].spot); run.exec(...todo[i]); assert.ok(!did(s, at[i], true)); const k = todo.findIndex(([, c]) => /^interface/.test(c)); run.exec(...todo[k]); assert.ok(did(s, at[k], true));
  const net = LABS.find(l => l.id === 'netconf'), g = places(net), m = steps(net), j = m.findIndex(([, c]) => /^username/.test(c)), r = new LabRun(net); ['configure terminal', 'interface GigabitEthernet0/0/0'].forEach(l => r.exec(m[j][0], l)); r.exec(...m[j]); assert.ok(did(r.session(m[j][0]), g[j], true));
});

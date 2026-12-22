import test from 'node:test';
import assert from 'node:assert/strict';
import { LABS } from '../js/labs.js';
import { LabRun } from '../js/sim/lab.js';
for (const lab of LABS) test(`lab ${lab.id}: starts broken, solution passes`, () => {
  const run = new LabRun(lab);
  assert.deepEqual(run.bootErrors, []);
  const before = run.grade(); assert.ok(before.includes(false), 'already solved');
  const errs = run.solve(); assert.deepEqual(errs, []);
  assert.deepEqual(run.grade().map((x, i) => x || lab.goals[i].t), lab.goals.map(() => true));
});

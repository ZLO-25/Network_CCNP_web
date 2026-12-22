import test from 'node:test'; import assert from 'node:assert/strict';
import { LABS } from '../js/labs.js'; import { LabRun, steps, places, spot } from '../js/sim/lab.js';

test('the guided run finds its way back from anywhere, in every lab', () => {
  for (const lab of LABS) {
    const at = places(lab), todo = steps(lab), run = new LabRun(lab);
    todo.forEach(([d, c], i) => {
      const s = run.session(d); assert.equal(spot(s), at[i].spot, `${lab.id} line ${i + 1}`);
      if (s.d.kind !== 'pc') { if (s.stack.length > 1) run.exec(d, 'end'); at[i].way.forEach(l => run.exec(d, l)); assert.equal(spot(s), at[i].spot, `${lab.id} line ${i + 1} after leaving: ${at[i].way.join(' > ')}`); }
      run.exec(d, c);
    });
    assert.ok(run.grade().every(Boolean), lab.id);
  }
});

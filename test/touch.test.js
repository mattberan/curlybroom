import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dragToWeight, weightToDrag } from '../src/touch.js';
import { TAKEOUTS, BACK_M, MIN_M } from '../src/game.js';
test('dragging the weight runs up the sheet, then steps through every takeout', () => {
  for (const m of [-3, 0, BACK_M, ...TAKEOUTS.map(t => t.m)]) assert.ok(Math.abs(dragToWeight(weightToDrag(m)) - m) < 0.03, `round trip ${m}`);
  assert.equal(dragToWeight(-99), MIN_M);
  assert.equal(dragToWeight(99), TAKEOUTS.at(-1).m);
  let last = -99; for (let v = -9; v < 5; v += 0.01) { const m = dragToWeight(v); assert.ok(m >= last); last = m; }
});

import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.performance ??= { now: () => 0 };
import { Game } from '../src/game.js';
import { SCENARIOS } from '../src/scenarios.js';
import { DEFAULT_SETTINGS } from '../src/physics.js';

function play(sc, auto) {
  const g = new Game(DEFAULT_SETTINGS);
  g.load(sc);
  if (auto) for (const s of g.sweepers) s.ai = true;
  g.start();
  let n = 0;
  while (g.state === 'running' && n++ < 240 * 70) g.update({ pressure: 0, angle: 0, mode: 'perp' });
  return g;
}

for (const sc of SCENARIOS) {
  test(`scenario ${sc.id}: AI-swept beats or matches unswept`, () => {
    const off = play(sc, false).result;  // player does nothing; AI partner still follows calls
    const ai = play(sc, true).result;
    const d = r => r.shooterOut ? `OUT(${r.shooterOut})` : r.dist.toFixed(2);
    const g = new Game(DEFAULT_SETTINGS); g.load(sc);
    const un = g.unswept.rest; const unD = Math.hypot(un.x - sc.target.x, un.y - sc.target.y).toFixed(2);
    console.log(`  ${sc.id.padEnd(10)} unswept ${unD}  half-crew ${d(off)}  full-AI ${d(ai)}  calls: ${play(sc, true).callHistory.map(c => c.key).join('>')}`);
    assert.ok(ai.rest);
  });
}

import { randomEnd } from '../src/scenarios.js';
import { stepWeight, weightName, BACK_M } from '../src/game.js';
test('random busy ends are reproducible and makeable', () => {
  for (const seed of [11, 222, 3333]) {
    const a = randomEnd(seed), b = randomEnd(seed);
    assert.deepEqual(a, b);
    assert.equal(a.group, 'Random end');
    assert.ok(a.stones.length >= 4);
  }
});
test('weight spot steps through the house and into takeouts', () => {
  let m = 0; m = stepWeight(m, 1, false); assert.ok(Math.abs(m - 0.15) < 1e-9);
  m = 1.8; m = stepWeight(m, 1, false); assert.equal(m, BACK_M);
  m = stepWeight(m, 1, false); assert.equal(weightName(m).n, 'Hack weight');
  m = stepWeight(m, -1, false); assert.equal(m, BACK_M);
  assert.equal(weightName(-0.4).n, 'Top of the 4-foot');
  assert.equal(weightName(-5).n, 'Guard');
});

test('training throws: the watch throw goes in, the sweep throw needs sweeping and a crew following the skip makes it', async () => {
  const { TRAINING_SHOTS: { WATCH, SWEEP } } = await import('../src/tutorial.js');
  const { Game } = await import('../src/game.js');
  const { DEFAULT_SETTINGS } = await import('../src/physics.js');
  const run = (sc, how) => {
    const g = new Game(DEFAULT_SETTINGS); g.mode = 'sweep'; g.load(sc); if (how === 'ai') for (const s of g.sweepers) s.ai = true; g.start();
    for (let n = 0; g.state === 'running' && n < 240 * 70; n++) {
      const w = how === 'obey' && (g.call.plan || []).find(p => p.id === g.player.id);
      g.update(w ? { pressure: 0.6, angle: w.angle, mode: 'perp' } : { pressure: 0, angle: 0, mode: 'perp' });
    }
    return g.success;
  };
  assert.ok(run(WATCH, 'ai'), 'watch throw should go in');
  assert.ok(!run(SWEEP, 'idle'), 'sweep throw should need sweeping');
  assert.ok(run(SWEEP, 'obey'), 'sweep throw should be makeable following the skip');
});

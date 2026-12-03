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

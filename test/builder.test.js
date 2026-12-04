import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.performance ??= { now: () => 0 };
const store = {}; globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = v; } };
const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
const cv = { width: 300, height: 540, addEventListener() {}, getContext: () => ctx, style: {} };
const { Builder } = await import('../src/builder.js');
const { Game } = await import('../src/game.js');
const { DEFAULT_SETTINGS, SHEET } = await import('../src/physics.js');
const T = SHEET.teeY;

function play(sc) {
  const g = new Game(DEFAULT_SETTINGS); g.load(sc); for (const s of g.sweepers) s.ai = true; g.start();
  for (let n = 0; g.state === 'running' && n < 240 * 70; n++) g.update({ pressure: 0, angle: 0, mode: 'perp' });
  return g;
}

test('built throws are deterministic and the challenges are makeable by the AI crew', () => {
  const b = new Builder(cv, () => new Game(DEFAULT_SETTINGS).ice);
  for (const ch of ['none', 'block', 'around', 'full']) for (const [x, y, cs] of [[0.5, T - 0.4, 1], [-0.4, T + 0.3, -1]]) {
    b.s.curlSign = cs; b.place('target', { x, y }); b.setChallenge(ch);
    const sc = b.scenario();
    assert.deepEqual(sc, b.scenario());
    assert.ok(play(sc).success, `${ch} at ${x},${(y - T).toFixed(1)} should be makeable`);
  }
});

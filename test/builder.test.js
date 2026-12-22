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

test('no stone is ever placed short of the far hog line (it would be out of play)', async () => {
  const { IN_PLAY_Y } = await import('../src/physics.js');
  const { SCENARIOS, randomEnd } = await import('../src/scenarios.js');
  const b = new Builder(cv, () => new Game(DEFAULT_SETTINGS).ice);
  const bad = (sc, what) => sc.stones.forEach(o => assert.ok(o.y >= IN_PLAY_Y, `${what}: ${o.id} at tee-${(T - o.y).toFixed(2)} m`));
  for (const sc of SCENARIOS) bad(sc, sc.id);
  for (const ch of ['none', 'button', 'block', 'around', 'takeout', 'freeze', 'full'])
    for (const y of [T - 6.5, T - 5, T - 3.5, T - 1, T, T + 1.2]) for (const cs of [1, -1]) {
      b.s.curlSign = cs; b.place('target', { x: 0.3, y }); b.setChallenge(ch);
      for (let k = 0; k < (ch === 'full' ? 4 : 1); k++) { b.reshuffle(); bad(b.scenario(), `${ch} target tee-${(T - y).toFixed(1)}`); }
    }
  for (let seed = 1; seed <= 6; seed++) bad(randomEnd(seed), `busy end ${seed}`);
});

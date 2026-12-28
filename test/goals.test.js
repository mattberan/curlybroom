// Every drill, loaded the way the menu loads it, must be winnable by doing what the skip says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
globalThis.localStorage ??= { getItem: () => null, setItem() {} };
import { Game } from '../src/game.js';
import { Builder } from '../src/builder.js';
import { SCENARIOS, randomEnd } from '../src/scenarios.js';
import { judge, goalText, FREEZE_GAP } from '../src/goals.js';
import { DEFAULT_SETTINGS, DT, SHEET, makeIce } from '../src/physics.js';

const T = SHEET.teeY, R = SHEET.stoneR, ice = makeIce(DEFAULT_SETTINGS);
const ctx = new Proxy({}, { get: () => () => {}, set: () => true });
const builder = () => new Builder({ width: 300, height: 480, getContext: () => ctx, addEventListener() {} }, () => ice, () => {});
const viaMenu = sc => { const b = builder(); b.loadPreset(sc); return b.scenario(); };

// who: 'none' | 'crew' (both AI) | 'L' / 'R': a person on that broom, half a second late,
// 85% weight and a few degrees off the angle
function play(sc, who) {
  const g = new Game(DEFAULT_SETTINGS);
  if (who === 'R') g.setPlayer('R');
  g.load(sc);
  if (who === 'none' || who === 'crew') for (const s of g.sweepers) s.ai = true;
  if (who === 'none') g.skipThink = () => {};
  g.start();
  const seen = []; let p = 0, a = 0;
  for (let n = 0; g.state === 'running' && n < 240 * 70; n++) {
    if (n % 12 === 0) { seen.push((g.call.plan || []).find(q => q.id === g.playerId)); if (seen.length > 10) seen.shift(); }
    const w = seen[0];
    p += ((w ? 0.85 : 0) - p) * (DT / 0.2);
    if (w) a = w.angle + (w.angle ? -8 * Math.sign(w.angle) : 4);
    g.update({ pressure: p, angle: a, mode: 'perp' });
  }
  return g;
}

const WINS_UNSWEPT = ['heavy', 'nose']; // stay off / a takeout that only needs keeping clean
for (const base of SCENARIOS) test(`drill ${base.id}: following the skip wins`, () => {
  const sc = viaMenu(base);
  assert.ok(goalText(sc, 'sweep'));
  assert.equal(play(sc, 'none').success, WINS_UNSWEPT.includes(base.id), 'unswept');
  for (const who of ['crew', 'L', 'R']) { const g = play(sc, who); assert.ok(g.success, `${who}: ${g.result.head}`); }
});

test('sweeping a heavy stone loses the drill', () => {
  const g = new Game(DEFAULT_SETTINGS); g.load(viaMenu(SCENARIOS.find(s => s.id === 'heavy'))); g.start();
  while (g.state === 'running') g.update({ pressure: 1, angle: 0, mode: 'perp' });
  assert.equal(g.success, false);
});

const st = (id, x, dy, o = {}) => ({ id, x, y: T + dy, active: true, ...o });
test('tap-back: your own stone goes back behind the tee, stays in the rings, and yours stays put', () => {
  const sc = SCENARIOS.find(s => s.id === 'tapback'), at = [sc.target.x, sc.target.y - T];
  assert.equal(sc.stones.find(s => s.id === sc.aimAt).team, 'red', 'same colour as the shooter');
  const won = (dy, touched = true, x = at[0]) =>
    judge(sc, 'sweep', [st('shooter', x, at[1], { shooter: true, touched }), st('r1', -0.35, dy, { touched })]).success;
  assert.equal(won(-0.4, false), false, 'missed it');
  assert.equal(won(-0.1), false, 'too soft');
  assert.equal(won(0.8), true);
  assert.equal(won(1.97), false, 'out of the rings');
  assert.equal(won(0.8, true, at[0] + 0.4), false, 'rolled away');
});
test('raise and every open-ice drill aim for the button', () => {
  for (const sc of SCENARIOS.filter(s => s.id === 'raise' || !s.stones.length)) assert.deepEqual(sc.target, { x: 0, y: T }, sc.id);
});
test('freeze is measured stone to stone, for the drill and the builder challenge', () => {
  const b = builder(); b.setChallenge('freeze');
  for (const sc of [SCENARIOS.find(s => s.id === 'freeze'), b.scenario()]) {
    const f = gap => judge(sc, 'sweep', [st('shooter', 0, 0, { shooter: true }), st('y1', 0, 2 * R + gap)]).success;
    assert.equal(f(0), true); assert.equal(f(FREEZE_GAP + 0.02), false);
  }
});
test('busy end requires a clean draw', () => assert.equal(viaMenu(randomEnd(11)).win, 'clean'));
test('skip mode: heavy draw is scored on the green', () => {
  const sc = SCENARIOS.find(s => s.id === 'heavy');
  assert.equal(judge(sc, 'skip', [st('shooter', 0, 0, { shooter: true })], 1).success, true);
});

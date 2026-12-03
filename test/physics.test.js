import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeIce, makeThrow, simulateSolo, sweepForces, solveAim, Sim, makeStone, SHEET, DEFAULT_SETTINGS } from '../src/physics.js';

const ice = makeIce(DEFAULT_SETTINGS);
const both = sweepForces(ice, [{ effort: 1, angle: 0 }, { effort: 1, angle: 0 }]);
const one45 = sweepForces(ice, [{ effort: 1, angle: 45 }]);

test('draw weight reaches the tee in the configured draw time', () => {
  const r = simulateSolo(ice, makeThrow(ice, { aimX: 0, weight: 0, rot: 2.5, curlSign: 1 }));
  assert.ok(Math.abs(r.rest.y - SHEET.teeY) < 0.15, `rest y ${r.rest.y}`);
  assert.ok(Math.abs(r.time - DEFAULT_SETTINGS.drawTime) < 1.0, `time ${r.time}`);
  console.log(`  draw: rest y=${r.rest.y.toFixed(2)} curl=${r.rest.x.toFixed(2)} m time=${r.time.toFixed(1)} s hog-hog=${r.hogTime.toFixed(1)} s`);
});

test('reference draw curls the configured amount, mostly late', () => {
  const r = simulateSolo(ice, makeThrow(ice, { weight: 0, rot: 2.5, curlSign: 1 }), null, { path: true });
  assert.ok(Math.abs(r.rest.x - DEFAULT_SETTINGS.curl) < 0.05);
  const atHog = r.path.find(p => p[1] >= SHEET.hogFar);
  assert.ok(atHog[0] < 0.5 * r.rest.x, `curl at far hog ${atHog[0]} should be < half of total`);
});

test('more rotation runs straighter; less rotation curls more', () => {
  const fast = simulateSolo(ice, makeThrow(ice, { rot: 5, curlSign: 1 })).rest.x;
  const slow = simulateSolo(ice, makeThrow(ice, { rot: 1, curlSign: 1 })).rest.x;
  console.log(`  curl @5 rot=${fast.toFixed(2)}  @2.5=${DEFAULT_SETTINGS.curl}  @1 rot=${slow.toFixed(2)}`);
  assert.ok(fast < DEFAULT_SETTINGS.curl && fast > 0.3);
  assert.ok(slow > DEFAULT_SETTINGS.curl);
});

test('both sweepers hard the whole way add 2–4 m and reduce curl', () => {
  const r = simulateSolo(ice, makeThrow(ice, { rot: 2.5, curlSign: 1 }), () => both);
  const extra = r.rest.y - SHEET.teeY;
  console.log(`  full sweep: +${extra.toFixed(2)} m, curl ${r.rest.x.toFixed(2)} m`);
  assert.ok(extra > 2 && extra < 4);
  assert.ok(r.rest.x < DEFAULT_SETTINGS.curl);
});

test('one directional sweeper at 45° moves the stone a few tens of cm', () => {
  const base = simulateSolo(ice, makeThrow(ice, { rot: 2.5, curlSign: 1 }), () => sweepForces(ice, [{ effort: 1, angle: 0 }]));
  const dir = simulateSolo(ice, makeThrow(ice, { rot: 2.5, curlSign: 1 }), () => one45);
  const shift = dir.rest.x - base.rest.x;
  console.log(`  directional shift: ${shift.toFixed(2)} m`);
  assert.ok(shift > 0.2 && shift < 0.8);
});

test('aim solver lands draws on target', () => {
  const target = { x: -0.4, y: SHEET.teeY + 0.3 };
  const aimX = solveAim(ice, { target, weight: 0.3, rot: 2.5, curlSign: 1 });
  const r = simulateSolo(ice, makeThrow(ice, { aimX, weight: 0.3, rot: 2.5, curlSign: 1 }));
  assert.ok(Math.hypot(r.rest.x - target.x, r.rest.y - target.y) < 0.1);
});

test('takeout removes a stone and the sim is deterministic', () => {
  const run = () => {
    const tgt = makeStone('t', 'yellow', 0.2, SHEET.teeY);
    const aimX = solveAim(ice, { target: tgt, weight: 25, rot: 2.5, curlSign: 1, hit: true });
    const sim = new Sim(ice, [makeThrow(ice, { aimX, weight: 25, rot: 2.5, curlSign: 1 }), tgt]);
    while (sim.anyMoving && sim.t < 60) sim.step(null);
    return sim.stones.map(s => [s.active, s.x.toFixed(6), s.y.toFixed(6)].join());
  };
  const a = run(), b = run();
  assert.deepEqual(a, b);
  assert.ok(a[1].startsWith('false'), 'target should be knocked out');
});

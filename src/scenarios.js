// What counts as making each shot is in goals.js (win / aimAt / targetR below).
// Preset throws. Every attempt of a scenario is identical — only your sweeping changes.
// Throws are described relative to a perfect shot so they stay valid when the ice is re-tuned:
//   weightErr: metres past (+) / short of (−) the intended rest point, unswept.
//              Good teams throw draws INTENTIONALLY short (~1–1.5 m) so the sweepers have
//              distance in hand to steer with — so most drills are short on purpose.
//   lineErr:   metres the skip's broom is off; + = toward the curl (stone over-curls),
//              − = away from the curl (stone stays wide / doesn't curl enough)
//   rot:       rotations over a draw (2.5 normal). curlSign +1 = curls to the thrower's right.
import { SHEET } from './physics.js';

const T = SHEET.teeY, R = SHEET.stoneR;

export const SCENARIOS = [
  {
    id: 'perfect', group: 'Weight', title: 'Just Right',
    lesson: 'A well-thrown draw: on line and short on purpose (~1.3 m), so the sweepers carry it the rest of the way. Judge the weight and sweep only when called.',
    kind: 'draw', target: { x: 0, y: T }, weightErr: -1.3, lineErr: 0, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'light', group: 'Weight', title: 'Light Draw',
    lesson: 'Thrown 2 m light, more than the usual intentional short. Sweep hard and EARLY — sweeping a fast stone buys distance cheaply.',
    kind: 'draw', target: { x: 0, y: T }, weightErr: -2.0, lineErr: 0, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'heavy', group: 'Weight', title: 'Heavy Draw',
    lesson: 'Thrown 0.8 m heavy. Sweeping can never slow a stone. Stay off, and learn to recognise it early.',
    kind: 'draw', target: { x: 0, y: T }, weightErr: 0.8, lineErr: 0, rot: 2.5, curlSign: 1, stones: [], win: 'off',
  },
  {
    id: 'overcurl', group: 'Line', title: 'Too Much Curl',
    lesson: 'The broom was set too narrow, so it will over-curl. The sweeper who pushes AWAY from the curl ("Straight!") holds it out.',
    kind: 'draw', target: { x: -0.3, y: T - 0.3 }, weightErr: -1.6, lineErr: 0.35, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'undercurl', group: 'Line', title: 'Not Enough Curl',
    lesson: 'Thrown wide. The sweeper who pushes TOWARD the curl ("Curl!") drags it in earlier. Directional sweeping at 45° is the tool here.',
    kind: 'draw', target: { x: 0.3, y: T - 0.3 }, weightErr: -1.6, lineErr: -0.25, rot: 2.5, curlSign: 1, stones: [],
  },
  {
    id: 'spinfast', group: 'Spin', title: 'Too Much Spin',
    lesson: 'Released with ~5 rotations. It runs straight for a long time and curls late and little. Help it curl.',
    kind: 'draw', target: { x: 0.2, y: T }, weightErr: -1.6, lineErr: 0.1, rot: 5, curlSign: -1, stones: [], spinThrowAs: 2.5,
  },
  {
    id: 'spinslow', group: 'Spin', title: 'Not Enough Spin',
    lesson: 'Barely turning (~1 rotation). It will "dump" — curl hard as it dies. Keep it straight.',
    kind: 'draw', target: { x: -0.2, y: T }, weightErr: -1.6, lineErr: 0, rot: 1, curlSign: -1, stones: [], spinThrowAs: 2.5,
  },
  {
    id: 'guard', group: 'Guards', title: 'Come Around',
    lesson: 'Draw behind the centre guard. The line is a hair narrow — if it curls early it clips the guard. Keep it straight past the guard, then let it curl in.',
    kind: 'draw', target: { x: 0.05, y: T - 0.9 }, weightErr: -1.4, lineErr: 0.12, rot: 2.5, curlSign: 1,
    stones: [{ id: 'g1', team: 'yellow', x: -0.05, y: T - 5.0 }],
  },
  {
    id: 'freeze', group: 'Contact', title: 'Freeze',
    lesson: 'Stop touching the yellow stone. A freeze is all weight — judge it, and stop sweeping the instant it\'s there.',
    kind: 'draw', target: { x: 0.25, y: T + 0.25 - 2 * R }, weightErr: -1.3, lineErr: 0.05, rot: 2.5, curlSign: 1,
    stones: [{ id: 'y1', team: 'yellow', x: 0.25, y: T + 0.25 }], win: 'freeze',
  },
  {
    id: 'tapback', group: 'Contact', title: 'Tap-Back',
    lesson: 'Tap your own stone back and sit the new one in front: two counting stones, stacked, and very hard for them to defend. Hit it square with quiet weight. Too soft and it stays put, too hard and you lose it, off-centre and the one you threw rolls away.',
    kind: 'draw', win: 'tapback', target: { x: -0.35, y: T - 0.4 - 2 * R }, weightErr: 0.4, lineErr: 0.25, rot: 2.5, curlSign: -1,
    stones: [{ id: 'r1', team: 'red', x: -0.35, y: T - 0.4 }], aimAt: 'r1',
  },
  {
    id: 'nose', group: 'Contact', title: 'Nose Hit',
    lesson: 'A takeout, hit dead-centre. At takeout speed sweeping barely changes the line — you only keep it clean. Watch how little moves.',
    kind: 'hit', target: { x: 0.3, y: T + 0.3 }, weightErr: 22, lineErr: 0.04, rot: 2.5, curlSign: 1,
    stones: [{ id: 'y1', team: 'yellow', x: 0.3, y: T + 0.3 }],
  },
  {
    id: 'raise', group: 'Contact', title: 'Raise',
    lesson: 'Bump your own red guard up onto the button. Weight decides how far it goes, and a square hit keeps it on the centre line.',
    kind: 'draw', win: 'raise', targetR: 0.61, target: { x: 0, y: T }, weightErr: -1.0, lineErr: 0.1, rot: 2.5, curlSign: 1,
    stones: [{ id: 'r1', team: 'red', x: 0, y: T - 4.2 }], aimAt: 'r1',
  },
  // ---- busy houses: traffic to get around ----
  {
    id: 'port', group: 'Traffic', title: 'Through the Port',
    lesson: 'Two guards with a gap between them. The line is right — but if it curls early it clips the right guard; if it hangs, the left. Then draw to the button.',
    kind: 'draw', target: { x: 0, y: T }, weightErr: -1.3, lineErr: 0, rot: 2.5, curlSign: 1,
    stones: [{ id: 'g1', team: 'yellow', x: -0.98, y: T - 5.2 }, { id: 'g2', team: 'yellow', x: -0.06, y: T - 5.0 },
      { id: 'h1', team: 'yellow', x: 0.55, y: T + 0.9 }],
  },
  {
    id: 'doubleguard', group: 'Traffic', title: 'Double Guard',
    lesson: 'Two guards stacked up the centre. Hold it straight past both, then let it fall in behind them for cover.',
    kind: 'draw', target: { x: 0.1, y: T - 0.6 }, weightErr: -1.4, lineErr: 0.08, rot: 2.5, curlSign: 1,
    stones: [{ id: 'g1', team: 'yellow', x: -0.1, y: T - 6.0 }, { id: 'g2', team: 'yellow', x: 0.06, y: T - 3.3 },
      { id: 'h1', team: 'red', x: -0.7, y: T + 0.7 }],
  },
  {
    id: 'crowded', group: 'Traffic', title: 'Crowded House',
    lesson: 'Five stones in the rings and one open seat in the 4-foot. Weight and line both have to be right — every miss is a wreck.',
    kind: 'draw', target: { x: -0.25, y: T - 0.2 }, weightErr: -1.5, lineErr: -0.05, rot: 2.5, curlSign: -1,
    stones: [{ id: 'y1', team: 'yellow', x: 0.25, y: T + 0.35 }, { id: 'y2', team: 'yellow', x: -0.75, y: T + 0.45 },
      { id: 'y3', team: 'yellow', x: -0.95, y: T - 0.95 }, { id: 'r1', team: 'red', x: 0.85, y: T - 0.5 },
      { id: 'r2', team: 'red', x: 0.15, y: T + 1.3 }],
  },
  {
    id: 'cover', group: 'Traffic', title: 'Behind Cover',
    lesson: 'Draw in behind the corner guard so they can\'t see it. Too much curl and it hits the guard; too little and it\'s open for a takeout.',
    kind: 'draw', target: { x: 0.65, y: T - 0.35 }, weightErr: -1.4, lineErr: -0.08, rot: 2.5, curlSign: 1,
    stones: [{ id: 'g1', team: 'yellow', x: 0.6, y: T - 3.4 }, { id: 'y1', team: 'yellow', x: -0.1, y: T + 0.25 },
      { id: 'y2', team: 'yellow', x: -0.7, y: T - 0.6 }, { id: 'r1', team: 'red', x: 1.0, y: T + 0.9 }],
  },
];

// Throw Lab: a throw is only weight, line and spin.
//   weight: m past (+) / short of (−) the button, unswept
//   line:   m the throw is narrow (+, toward the curl) or wide (−) of the normal line to the button
export function sandboxScenario({ weight = -1.2, line = 0, rot = 2.5, curlSign = -1 } = {}) {
  return {
    id: 'sandbox', group: 'Throw Lab', title: 'Your Throw',
    lesson: `Weight ${weight >= 0 ? '+' : ''}${weight.toFixed(1)} m · line ${line >= 0 ? '+' : ''}${(line * 100).toFixed(0)} cm · ${rot.toFixed(1)} rotations. Same throw every attempt — experiment with sweeping.`,
    kind: 'draw', target: { x: 0, y: T }, weightErr: weight, lineErr: line, rot, curlSign, spinThrowAs: 2.5, stones: [],
  };
}

// Random busy end: guards and stones in the house, plus an open spot to draw to that a good
// throw can actually reach. Seeded, so "Same throw" repeats it exactly.
import { IN_PLAY_Y, makeIce, makeStone, makeThrow, solveAim, Sim, DEFAULT_SETTINGS } from './physics.js';
import { Game } from './game.js';

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

export function randomEnd(seed = (Math.random() * 1e9) | 0, settings = DEFAULT_SETTINGS) {
  const ice = makeIce(settings);
  const rnd = rng(seed), U = (a, b) => a + (b - a) * rnd();
  for (let attempt = 0; attempt < 20; attempt++) {
    const stones = [];
    const free = (x, y, gap = 0.04) => stones.every(s => Math.hypot(s.x - x, s.y - y) > 2 * R + gap);
    const place = (n, fx, fy) => { for (let k = 0; k < n * 20 && n > 0; k++) { const x = fx(), y = fy(); if (free(x, y)) { stones.push({ id: `s${stones.length}`, team: rnd() < 0.5 ? 'yellow' : 'red', x: +x.toFixed(2), y: +y.toFixed(2) }); n--; } } };
    place(1 + Math.floor(rnd() * 3), () => U(-1.0, 1.0), () => U(IN_PLAY_Y, T - 2.4));        // guards
    place(3 + Math.floor(rnd() * 4), () => U(-1.6, 1.6), () => U(T - 1.6, T + 1.6));      // house
    const valid = [];
    for (let k = 0; k < 40 && valid.length < 6; k++) {
      const tx = U(-1.1, 1.1), ty = U(T - 1.1, T + 0.9);
      if (Math.hypot(tx, ty - T) > 1.4 || !free(tx, ty, 0.12)) continue;
      const curlSign = rnd() < 0.5 ? 1 : -1, weight = ty - T;
      const aimX = solveAim(ice, { target: { x: tx, y: ty }, weight, rot: 2.5, curlSign });
      const sh = makeThrow(ice, { aimX, weight, rot: 2.5, curlSign });
      const sim = new Sim(ice, [sh, ...stones.map(s => makeStone(s.id, s.team, s.x, s.y))]);
      let minGap = 9;
      while ((sim.anyMoving || sim.t < 0.5) && sim.t < 60) {
        sim.step(null);
        const p = sim.shooter;
        if (p.y < ty - 1) for (const s of stones) minGap = Math.min(minGap, Math.hypot(s.x - p.x, s.y - p.y) - 2 * R);
      }
      const p = sim.shooter;
      if (p.touched || !p.active || Math.hypot(p.x - tx, p.y - ty) > 0.15) continue;
      valid.push({ tx, ty, curlSign, minGap });
    }
    if (!valid.length) continue;
    // tightest route first (most interesting), but only keep an end the AI crew can actually make
    valid.sort((a, b) => a.minGap - b.minGap);
    const weightErr = -(1.1 + rnd() * 0.6), lineErr = (rnd() - 0.5) * 0.14;
    for (const v of valid) {
      const sc = {
        id: `random-${seed}`, group: 'Random end', title: `Busy End #${seed % 10000}`, seed,
        lesson: `${stones.length} stones in play. Get it to the green spot without touching anything — ${v.curlSign > 0 ? 'clockwise' : 'counter-clockwise'} is the open route.`,
        kind: 'draw', target: { x: +v.tx.toFixed(2), y: +v.ty.toFixed(2) },
        weightErr, lineErr, rot: 2.5, curlSign: v.curlSign, stones, win: 'clean',
      };
      if (v.minGap < 0.05) continue;
      const g = new Game(settings); g.load(sc); for (const s of g.sweepers) s.ai = true; g.start();
      for (let n = 0; g.state === 'running' && n < 240 * 70; n++) g.update({ pressure: 0, angle: 0, mode: 'perp' });
      if (g.success) return sc;
    }
  }
  return { ...SCENARIOS[0], id: `random-${seed}` };
}

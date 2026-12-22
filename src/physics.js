// Pure, deterministic curling physics. No Three.js here — runs in Node for tests.
//
// Coordinate frame (thrower's view): x = lateral (+ = thrower's right), y = down the sheet.
// y = 0 is the release point at the near hog line; the far tee line is at SHEET.teeY.
// Units: metres, seconds.

export const SHEET = {
  teeY: 28.346,          // near hog -> far tee (72 ft + 21 ft)
  hogFar: 21.946,        // near hog -> far hog (72 ft)
  backY: 30.175,         // far back line (6 ft behind tee)
  nearTee: -6.401,
  nearBack: -8.230,
  hackY: -10.058,        // 12 ft behind near tee
  endY: 32.0,            // end of sheet (behind far hack area)
  startY: -11.9,
  width: 4.75,
  rings: [1.829, 1.219, 0.610, 0.152], // 12ft, 8ft, 4ft, button radii
  stoneR: 0.145,
};
// A stationary stone must be wholly past the far hog line to be in play (short of it, it's removed).
export const IN_PLAY_Y = Math.ceil((SHEET.hogFar + SHEET.stoneR + 0.05) * 100) / 100; // rounded up so cm-rounded positions stay in play

export const DT = 1 / 240;

export const DEFAULT_SETTINGS = {
  drawTime: 24,        // s, near hog -> rest on the far tee (unswept). Higher = faster ice.
  curl: 1.2,           // m, lateral curl of a reference draw (2.5 rotations, unswept)
  sweepStrength: 1.0,  // multiplier on friction reduction from sweeping
  directional: 1.0,    // multiplier on directional (45°) sweeping push
  restitution: 0.88,   // stone-on-stone
  // Teaching mode (never applied in Sim mode)
  teaching: false,
  exaggerate: 2.0,
  slowmo: 1.0,
};

// Sweeping constants (Sim mode). Tuned so both sweepers going hard for a whole draw
// add ~3 m, and one sweeper sweeping directionally a whole draw moves it ~0.4 m.
const SWEEP_FRICTION_PER_SWEEPER = 0.055;   // fractional friction reduction at full effort
const SWEEP_FRICTION_CAP = 0.13;
const CHANNEL_FRICTION_BONUS = 1.15;      // parallel "channel" sweep is a bit more efficient on speed
const DIRECTIONAL_ACCEL = 0.002;          // m/s² lateral push at full effort, 45°
const HEAT_TAU = 0.25;                     // s, how quickly swept ice responds
const SWEEP_CURL_REDUCTION = 3.0;          // curl accel *= (1 - k*heat)
const REF_ROT = 2.5;

// Curl model (empirical "how", not "why"):
// lateral accel = K * sign * f(v), with f = 1 / (1 + (v/vOn)^2) — curl grows as the stone slows.
// More rotation lowers vOn: the stone runs straighter for longer, then still curls as it dies.
function vOnset(rot) {
  const r = Math.max(0.6, rot);
  return 0.75 * Math.pow(REF_ROT / r, 0.4);
}

export function makeIce(settings = DEFAULT_SETTINGS) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const ex = s.teaching ? s.exaggerate : 1;
  const ice = {
    settings: s,
    decel: (2 * SHEET.teeY) / (s.drawTime * s.drawTime),
    curlK: 1,
    sweepMul: s.sweepStrength * ex,
    dirMul: s.directional * ex,
    restitution: s.restitution,
  };
  // Calibrate curl K so the reference draw curls exactly `s.curl` metres. Lateral motion is
  // linear in K (small angles), so one unit run is enough.
  ice.curlK = 0.01;
  for (let i = 0; i < 3; i++) {
    const probe = simulateSolo(ice, makeThrow(ice, { aimX: 0, weight: 0, rot: REF_ROT, curlSign: 1 }));
    ice.curlK *= s.curl / Math.max(1e-6, probe.rest.x);
  }
  return ice;
}

export function makeStone(id, team, x, y) {
  return {
    id, team, x, y, vx: 0, vy: 0,
    rot: 0, curlSign: 0, spinMul: 0, angle: 0, omega: 0,
    heat: 0, active: true, shooter: false, touched: false, moving: false,
  };
}

// weight: metres past the far tee the stone would come to rest unswept (0 = draw to tee).
// aimX: skip's broom position (lateral) at the far tee line.
export function makeThrow(ice, { aimX = 0, weight = 0, rot = REF_ROT, curlSign = 1, team = 'red', id = 'shooter' }) {
  const dist = SHEET.teeY + weight;
  const v0 = Math.sqrt(2 * ice.decel * Math.max(0.5, dist));
  const ang = Math.atan2(aimX, SHEET.teeY);
  const st = makeStone(id, team, 0, 0);
  st.vx = v0 * Math.sin(ang);
  st.vy = v0 * Math.cos(ang);
  st.rot = rot; st.curlSign = curlSign; st.spinMul = 1;
  st.shooter = true; st.moving = true; st.v0 = v0;
  st.omega = curlSign * (2 * Math.PI * rot) / ice.settings.drawTime;
  return st;
}

// sweep: { friction: 0..~0.13 (already combined), push: lateral m/s² } — computed by sweepForces()
export function sweepForces(ice, sweepers) {
  let fr = 0, push = 0;
  for (const s of sweepers || []) {
    const e = s.effort || 0; // 0..1, already includes pressure^1.5 and fatigue
    if (e <= 0) continue;
    if (s.mode === 'channel') {
      fr += e * SWEEP_FRICTION_PER_SWEEPER * CHANNEL_FRICTION_BONUS;
    } else {
      fr += e * SWEEP_FRICTION_PER_SWEEPER;
      // angle: degrees, + pushes toward +x. Max at ±45°, zero when scrubbing straight across.
      const a = (s.angle || 0) * Math.PI / 180;
      push += e * DIRECTIONAL_ACCEL * Math.sin(2 * a);
    }
  }
  return {
    friction: Math.min(SWEEP_FRICTION_CAP * ice.sweepMul, fr * ice.sweepMul),
    push: push * ice.dirMul,
  };
}

function stepStone(ice, st, sweep, dt) {
  const v = Math.hypot(st.vx, st.vy);
  if (v < 0.004) {
    st.vx = st.vy = 0; st.moving = false; st.omega = 0; st.heat = 0;
    return;
  }
  st.moving = true;
  const target = sweep ? sweep.friction : 0;
  st.heat += (target - st.heat) * (1 - Math.exp(-dt / HEAT_TAU));
  const ux = st.vx / v, uy = st.vy / v;
  const rx = uy, ry = -ux; // unit vector to the right of travel
  const dec = ice.decel * (1 - st.heat);
  const vOn = vOnset(st.rot);
  const curl = st.spinMul * st.curlSign * ice.curlK *
    (1 / (1 + (v / vOn) * (v / vOn))) * Math.max(0, 1 - SWEEP_CURL_REDUCTION * st.heat);
  const push = sweep ? sweep.push : 0;
  let ax = -dec * ux + curl * rx + push;
  let ay = -dec * uy + curl * ry;
  const nvx = st.vx + ax * dt, nvy = st.vy + ay * dt;
  // friction never reverses direction
  if (nvx * st.vx + nvy * st.vy <= 0) { st.vx = st.vy = 0; st.moving = false; return; }
  st.vx = nvx; st.vy = nvy;
  st.x += st.vx * dt; st.y += st.vy * dt;
  // visual spin slows with the stone
  if (st.v0) st.omega = st.curlSign * st.spinMul * (2 * Math.PI * st.rot / ice.settings.drawTime) * (0.35 + 0.65 * Math.min(1, v / st.v0)) * 1.6;
  st.angle += st.omega * dt;
}

function collide(ice, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const d = Math.hypot(dx, dy), min = 2 * SHEET.stoneR;
  if (d >= min || d === 0) return false;
  const nx = dx / d, ny = dy / d;
  const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  // separate
  const overlap = (min - d) / 2;
  a.x -= nx * overlap; a.y -= ny * overlap; b.x += nx * overlap; b.y += ny * overlap;
  if (rel <= 0) return true;
  const j = (1 + ice.restitution) / 2 * rel; // equal masses
  a.vx -= j * nx; a.vy -= j * ny; b.vx += j * nx; b.vy += j * ny;
  // tangential friction gives the struck stone a little spin; the shooter keeps most of its own
  const tx = -ny, ty = nx;
  const relT = (a.vx - b.vx) * tx + (a.vy - b.vy) * ty;
  b.rot = 0.8; b.spinMul = 0.35; b.curlSign = relT > 0 ? -1 : 1; b.v0 = Math.max(b.v0 || 0, Math.hypot(b.vx, b.vy));
  a.spinMul = Math.min(a.spinMul, 0.7);
  a.touched = b.touched = true;
  a.moving = b.moving = true;
  return true;
}

function outOfPlay(st) {
  const R = SHEET.stoneR;
  if (Math.abs(st.x) > SHEET.width / 2 - R) return 'boards';
  if (st.y - R > SHEET.backY) return 'back';
  return null;
}

export class Sim {
  constructor(ice, stones) {
    this.ice = ice;
    this.stones = stones;
    this.t = 0;
    this.steps = 0;
    this.events = [];
    this.hogTime = null; // near hog -> far hog split for the shooter
  }
  get shooter() { return this.stones.find(s => s.shooter); }
  get anyMoving() { return this.stones.some(s => s.active && s.moving); }

  step(sweep) {
    const dt = DT;
    for (const st of this.stones) {
      if (!st.active || !st.moving) continue;
      // sweepers only work on the shooter, and only before it has hit anything (simplification)
      stepStone(this.ice, st, st.shooter && !st.touched ? sweep : null, dt);
    }
    const act = this.stones.filter(s => s.active);
    for (let i = 0; i < act.length; i++)
      for (let j = i + 1; j < act.length; j++)
        if ((act[i].moving || act[j].moving) && collide(this.ice, act[i], act[j]))
          this.events.push({ t: this.t, type: 'hit', a: act[i].id, b: act[j].id });
    for (const st of act) {
      const why = outOfPlay(st);
      if (why) { st.active = false; st.moving = false; this.events.push({ t: this.t, type: 'out', id: st.id, why }); }
    }
    const sh = this.shooter;
    if (sh && this.hogTime === null && sh.y >= SHEET.hogFar) this.hogTime = this.t;
    this.t += dt; this.steps++;
    if (sh && sh.active && !sh.moving && !sh.hogChecked) {
      sh.hogChecked = true;
      if (sh.y + SHEET.stoneR < SHEET.hogFar && !sh.touched) {
        sh.active = false; this.events.push({ t: this.t, type: 'out', id: sh.id, why: 'hog' });
      }
    }
  }
}

// Simulate a lone stone (no other stones) to rest. Used for calibration, aim solving and
// the skip's predictions. sweepFn(t, stone) -> sweep forces or null.
export function simulateSolo(ice, stone, sweepFn = null, opts = {}) {
  const st = { ...stone };
  const path = [];
  let t = 0, crossX = null, hogTime = null;
  const maxT = opts.maxT ?? 60;
  const every = opts.pathEvery ?? 24;
  let n = 0;
  while (st.moving !== false && t < maxT) {
    const sw = sweepFn ? sweepFn(t, st) : null;
    const prevY = st.y, prevX = st.x;
    stepStone(ice, st, sw, DT);
    if (opts.crossY !== undefined && crossX === null && prevY < opts.crossY && st.y >= opts.crossY) {
      crossX = prevX + (st.x - prevX) * (opts.crossY - prevY) / Math.max(1e-9, st.y - prevY);
    }
    if (hogTime === null && st.y >= SHEET.hogFar) hogTime = t;
    if (opts.path && n % every === 0) path.push([st.x, st.y]);
    if (opts.stopY !== undefined && st.y > opts.stopY) break;
    t += DT; n++;
    if (Math.abs(st.x) > SHEET.width / 2 || st.y > SHEET.endY) break;
  }
  if (opts.path) path.push([st.x, st.y]);
  return { rest: { x: st.x, y: st.y }, time: t, crossX, hogTime, path, stone: st };
}

// Find the skip's broom (aimX) so an unswept stone lands on `target` (draw) or passes
// through target.x at target.y (hit). lineErr is then added by the caller.
export function solveAim(ice, { target, weight, rot, curlSign, hit = false }) {
  let aimX = target.x;
  for (let i = 0; i < 4; i++) {
    const th = makeThrow(ice, { aimX, weight, rot, curlSign });
    const r = simulateSolo(ice, th, null, hit ? { crossY: target.y } : {});
    const gotX = hit ? (r.crossX ?? r.rest.x) : r.rest.x;
    aimX -= (gotX - target.x) * (SHEET.teeY / Math.max(5, hit ? target.y : r.rest.y));
  }
  return aimX;
}

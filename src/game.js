// Game logic: scenario setup, sweepers, the AI skip, recording. No rendering here.
import { SHEET, DT, makeIce, makeThrow, makeStone, Sim, simulateSolo, solveAim, sweepForces } from './physics.js';

const R = SHEET.stoneR;

// Two sweepers, named by where they stand from the SKIP's view (looking back up the sheet).
// Skip's left = thrower's right (+x). Each sweeps across the stone at 45°, pushing it toward
// the opposite side: the skip-left sweeper pushes toward skip's right (−x), and vice versa.
export const SWEEPERS = [
  { id: 'L', name: 'Green', side: +1, push: -1, label: "skip's left" },
  { id: 'R', name: 'Red', side: -1, push: +1, label: "skip's right" },
];

export const TARGET_R = 0.25; // the green zone

// Weight a skip calls = metres past (+) / short of (−) the far tee line where the stone should
// stop. Draw weights are a spot on the ice (the skip points the broom at it); takeout weights
// are named speeds past the back line.
export const BACK_M = SHEET.backY - SHEET.teeY;   // 1.83
export const MIN_M = -8;                          // a long guard
export const TAKEOUTS = [
  { n: 'Hack weight', m: 3.66, ch: 1 }, { n: 'Control weight', m: 6, ch: 2 },
  { n: 'Normal takeout', m: 18, ch: 3 }, { n: 'Peel', m: 30, ch: 4 },
];
export function weightName(m) {
  if (m > BACK_M + 0.01) { const t = [...TAKEOUTS].reverse().find(t => m >= t.m - 0.01) || TAKEOUTS[0]; return { n: t.n, sub: 'takeout weight', t }; }
  const a = Math.abs(m), front = m < 0;
  const dist = a < 0.05 ? 'on the tee line' : `${a.toFixed(1)} m ${front ? 'short of' : 'past'} the tee`;
  let n;
  if (m > BACK_M - 0.08) n = 'Back line';
  else if (a <= 0.15) n = 'Button';
  else if (a <= 0.61) n = front ? 'Top of the 4-foot' : 'Back 4-foot';
  else if (a <= 1.22) n = front ? 'Top of the 8-foot' : 'Back 8-foot';
  else if (a <= 1.83) n = front ? 'Top of the 12-foot' : 'Back 12-foot';
  else if (a <= 3.0) n = 'Tight guard';
  else n = 'Guard';
  return { n, sub: dist };
}
// ↑ / ↓ moves the called spot up / down the sheet; past the back line it steps through takeouts
export function stepWeight(m, dir, big) {
  const step = big ? 0.6 : 0.15;
  if (dir > 0) {
    if (m < BACK_M - 1e-6) return Math.min(BACK_M, Math.round((m + step) / 0.15) * 0.15);
    const nx = TAKEOUTS.find(t => t.m > m + 0.01); return nx ? nx.m : m;
  }
  if (m > BACK_M + 0.01) { const pv = [...TAKEOUTS].reverse().find(t => t.m < m - 0.01); return pv ? pv.m : BACK_M; }
  return Math.max(MIN_M, Math.round((m - step) / 0.15) * 0.15);
}
const gauss = () => { let u = 0, w = 0; while (!u) u = Math.random(); while (!w) w = Math.random(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); };

const CALL_INTERVAL = 0.25; // s between skip decisions
const HYSTERESIS = 0.05;    // m improvement needed to change the call
const AI_REACTION = 0.35;   // s

export function buildShot(ice, sc) {
  const stones = (sc.stones || []).map(s => makeStone(s.id, s.team, s.x, s.y));
  let aimX, weight, rot, curlSign;
  if (sc.called) {
    ({ weight, aimX, rot, curlSign } = sc.called);
  } else {
    rot = sc.rot; curlSign = sc.curlSign;
    const aimStone = sc.aimAt ? stones.find(s => s.id === sc.aimAt) : null;
    const hit = sc.kind === 'hit' || !!aimStone;
    const aimTarget = aimStone ? { x: aimStone.x, y: aimStone.y } : sc.target;
    const intendedWeight = sc.kind === 'hit' ? 0 : sc.target.y - SHEET.teeY;
    weight = intendedWeight + sc.weightErr;
    // the thrower's broom is set for the spin they *meant* to throw
    aimX = solveAim(ice, { target: aimTarget, weight, rot: sc.spinThrowAs || rot, curlSign, hit });
    aimX += curlSign * sc.lineErr;
  }
  const shooter = makeThrow(ice, { aimX, weight, rot, curlSign });
  return { shooter, stones, aimX, weight, rot, curlSign };
}

function cloneStone(s) { return { ...s }; }

// How accurate the AI thrower is in Call the shot: one standard deviation of weight error
// (metres of travel) and line error (metres off the broom at the tee).
export const THROWERS = [
  { id: 'sharp', n: 'Sharp', w: 0.45, l: 0.07, d: 'Elite: rarely more than a metre out on weight.' },
  { id: 'club', n: 'Club', w: 1.0, l: 0.16, d: 'Good club thrower: often a bit light or heavy, sometimes off the broom.' },
  { id: 'rough', n: 'Rough', w: 1.7, l: 0.28, d: 'Having a bad night: big misses on weight and line.' },
];
// What the thrower shouts right after release. narrow > 0 = released inside the broom (it will
// over-curl), < 0 = wide (it won't curl enough).
export function throwerShout(dw, narrow) {
  const w = dw < -1.2 ? 'LIGHT!' : dw < -0.4 ? 'A touch light' : dw > 1.2 ? 'HEAVY, sorry!' : dw > 0.4 ? 'A touch heavy' : 'Good weight';
  const l = narrow > 0.05 ? "I'm narrow" : narrow < -0.05 ? "I'm wide" : 'on the broom';
  return { text: `${w} — ${l}`, bad: Math.abs(dw) > 0.4 || Math.abs(narrow) > 0.05 };
}

export class Game {
  constructor(settings) {
    this.setSettings(settings);
    this.playerId = 'L';
    this.mode = 'sweep'; // 'sweep' (AI skip calls) | 'skip' (you call)
  }
  setSettings(settings) { this.settings = settings; this.ice = makeIce(settings); }

  load(sc) {
    if (!this.sc || this.sc.id !== sc.id) this.ghost = null;
    this.sc = sc;
    const shot = buildShot(this.ice, sc);
    this.shot = shot;
    this.sim = new Sim(this.ice, [shot.shooter, ...shot.stones]);
    this.initial = [shot.shooter, ...shot.stones].map(cloneStone);
    this.unswept = simulateSolo(this.ice, shot.shooter, null, { path: true, pathEvery: 24 });
    this.state = 'ready';
    this.trail = [];
    this.timeline = [];
    this.call = { key: 'OFF', text: 'Ready…', sub: '' };
    this.callHistory = [];
    this.nextCallT = 0.5;
    this.sweepers = SWEEPERS.map(s => ({
      ...s, pressure: 0, angle: 0, mode: 'perp', stamina: 1, effort: 0,
      ai: s.id !== this.playerId, want: { pressure: 0, angle: 0, mode: 'perp' }, wantAt: 0,
    }));
    this.compliance = { good: 0, total: 0 };
    this.result = null;
    this.success = false;
    if (this.mode === 'call') {
      // the skip sets the broom and calls weight + turn before the throw
      this.state = 'aim';
      const m = sc.kind === 'hit' ? 18 : Math.round((sc.target.y - SHEET.teeY) / 0.15) * 0.15;
      this.callAim = { x: sc.target.x + (sc.curlSign || 1) * -0.9, m, curlSign: sc.curlSign || 1 };
      this.preview = null;
    }
  }

  // Call-the-shot: the AI thrower throws at your broom, with your weight and turn — plus human error.
  throwCalled() {
    if (this.state !== 'aim') return;
    const c = this.callAim;
    const th = THROWERS.find(t => t.id === this.settings.thrower) || THROWERS[1];
    const called = {
      weight: c.m + gauss() * (th.w + 0.04 * Math.abs(c.m)),
      aimX: c.x + gauss() * th.l,
      rot: Math.max(1, 2.5 + gauss() * 0.35),
      curlSign: c.curlSign,
    };
    const sc = { ...this.sc, called };
    const shot = buildShot(this.ice, sc);
    this.shot = shot;
    this.sim = new Sim(this.ice, [shot.shooter, ...shot.stones]);
    this.unswept = simulateSolo(this.ice, shot.shooter, null, { path: true, pathEvery: 24 });
    this.thrown = called;
    this.shout = throwerShout(called.weight - c.m, (called.aimX - c.x) * c.curlSign);
    this.state = 'running';
  }
  // what a perfect delivery of the current call would do (shown with P while aiming)
  aimPreview() {
    const c = this.callAim, key = `${c.x}|${c.m}|${c.curlSign}`;
    if (this.preview?.key !== key) {
      const th = makeThrow(this.ice, { aimX: c.x, weight: c.m, rot: 2.5, curlSign: c.curlSign });
      this.preview = { key, path: simulateSolo(this.ice, th, null, { path: true, pathEvery: 24 }).path };
    }
    return this.preview.path;
  }
  reset() { this.load(this.sc); }

  setPlayer(id) {
    this.playerId = id;
    if (this.sweepers) for (const s of this.sweepers) s.ai = s.id !== id;
  }
  get player() { return this.sweepers.find(s => s.id === this.playerId); }
  get partner() { return this.sweepers.find(s => s.id !== this.playerId); }

  start() { if (this.state === 'ready') this.state = 'running'; }

  // ---- skip options -------------------------------------------------------
  options() {
    const cs = this.shot.curlSign;
    const curlS = SWEEPERS.find(s => s.push === cs), strS = SWEEPERS.find(s => s.push === -cs);
    const dir = (s) => ({ id: s.id, pressure: 1, angle: 45 * s.push, mode: 'perp' });
    const flat = (s) => ({ id: s.id, pressure: 1, angle: 0, mode: 'perp' });
    return [
      { key: 'OFF', text: 'OFF!', sub: 'Nobody sweeps', plan: [] },
      { key: 'HARD', text: 'SWEEP!', sub: 'Both sweepers — straight and further', plan: [flat(curlS), flat(strS)] },
      { key: 'CURL', text: `${curlS.name.toUpperCase()}! CURL!`, sub: `${curlS.name} sweeps toward the curl at 45°`, primary: curlS.id, plan: [dir(curlS)] },
      { key: 'STRAIGHT', text: `${strS.name.toUpperCase()}! STRAIGHT!`, sub: `${strS.name} sweeps away from the curl at 45°`, primary: strS.id, plan: [dir(strS)] },
      { key: 'CURL_HARD', text: 'CURL — HARD!', sub: `${curlS.name} at 45° toward the curl, ${strS.name} for weight`, primary: curlS.id, plan: [dir(curlS), flat(strS)] },
      { key: 'STRAIGHT_HARD', text: 'STRAIGHT — HARD!', sub: `${strS.name} at 45° away from the curl, ${curlS.name} for weight`, primary: strS.id, plan: [dir(strS), flat(curlS)] },
    ];
  }

  forcesForPlan(plan) {
    return sweepForces(this.ice, plan.map(p => ({ effort: p.pressure, angle: p.angle, mode: p.mode })));
  }

  evaluate(stone, plan) {
    const forces = this.forcesForPlan(plan);
    const sc = this.sc;
    const aimStone = sc.aimAt;
    const obstacles = this.sim.stones.filter(s => s.active && !s.shooter && s.id !== aimStone);
    let pen = 0;
    const hit = sc.kind === 'hit';
    const r = simulateSolo(this.ice, stone, () => forces, hit ? { crossY: sc.target.y, stopY: sc.target.y + 0.5 } : { path: true, pathEvery: 12 });
    if (!hit) {
      for (const [px, py] of r.path) for (const o of obstacles)
        if (Math.hypot(px - o.x, py - o.y) < 2 * R * 0.9) { pen = Math.max(pen, 1.5); }
      let err = Math.hypot(r.rest.x - sc.target.x, r.rest.y - sc.target.y);
      if (r.rest.y > SHEET.backY) err += 3;
      if (r.rest.y < SHEET.hogFar) err += 3;
      return err + pen;
    }
    return Math.abs((r.crossX ?? 99) - sc.target.x);
  }

  skipThink() {
    const sh = this.sim.shooter;
    if (!sh || !sh.active || !sh.moving || sh.touched) {
      if (this.call.key !== 'OFF' && sh && sh.touched) this.setCall(this.options()[0]);
      return;
    }
    const opts = this.options();
    const scored = opts.map(o => ({ o, err: this.evaluate(sh, o.plan) }));
    const cur = scored.find(s => s.o.key === this.call.key) || scored[0];
    let best = scored.reduce((a, b) => (b.err < a.err ? b : a));
    // prefer fewer sweepers when it barely matters (stay off if in doubt)
    if (scored[0].err - best.err < 0.03) best = scored[0];
    if (best.o.key !== cur.o.key && cur.err - best.err > HYSTERESIS) this.setCall(best.o);
    this.prediction = { err: best.err };
  }

  setCall(o) {
    this.call = { key: o.key, text: o.text, sub: o.sub, primary: o.primary, plan: o.plan };
    this.callHistory.push({ t: this.sim.t, key: o.key, text: o.text });
    this.callChangedAt = performance?.now?.() ?? 0;
    for (const s of this.sweepers) {
      const p = (o.plan || []).find(p => p.id === s.id);
      s.want = p ? { pressure: 1, angle: p.angle, mode: 'perp' } : { pressure: 0, angle: s.want.angle, mode: 'perp' };
      s.wantAt = this.sim.t + AI_REACTION;
    }
  }

  // Skip mode: the player issues calls directly
  playerCall(key) {
    const o = this.options().find(o => o.key === key);
    if (o) this.setCall(o);
  }

  // ---- per-step update ----------------------------------------------------
  // input: { pressure, angle, mode } for the player's sweeper (sweep mode)
  update(input) {
    if (this.state !== 'running') return;
    const sim = this.sim;
    const sh = sim.shooter;
    if (this.mode === 'sweep' && sim.t >= this.nextCallT) {
      this.nextCallT = sim.t + CALL_INTERVAL;
      this.skipThink();
    }
    const live = sh && sh.active && sh.moving && !sh.touched;
    for (const s of this.sweepers) {
      if (!s.ai && this.mode === 'sweep') {
        s.pressure = input.pressure; s.angle = input.angle; s.mode = input.mode;
      } else if (sim.t >= s.wantAt) {
        const k = 1 - Math.exp(-DT / 0.15);
        s.pressure += (s.want.pressure - s.pressure) * k;
        s.angle += (s.want.angle - s.angle) * k;
        s.mode = s.want.mode;
      }
      if (!live) s.pressure = Math.max(0, s.pressure - DT * 3);
      // fatigue: hard sweeping drains stamina; resting recovers it
      s.stamina = Math.min(1, Math.max(0, s.stamina - DT * (s.pressure ** 2) * 0.045 + DT * (s.pressure < 0.15 ? 0.08 : 0)));
      s.effort = live ? (s.pressure ** 1.5) * (0.45 + 0.55 * s.stamina) : 0;
    }
    const forces = sweepForces(this.ice, this.sweepers.map(s => ({ effort: s.effort, angle: s.angle, mode: s.mode })));
    sim.step(forces);

    if (live && sim.steps % 6 === 0) {
      const p = this.player;
      this.timeline.push({ t: sim.t, y: sh.y, p: p.pressure, a: p.angle, other: this.partner.pressure, call: this.call.key });
      // compliance: did the player's sweeper do what the skip asked?
      if (this.mode === 'sweep') {
        const want = (this.call.plan || []).find(q => q.id === p.id);
        const ok = want ? (p.pressure > 0.45 && Math.abs(p.angle - want.angle) < 22) : p.pressure < 0.2;
        this.compliance.total++; if (ok) this.compliance.good++;
      }
    }
    if (sh && sh.active && sim.steps % 24 === 0) this.trail.push([sh.x, sh.y]);
    if (!sim.anyMoving && sim.t > 0.5) this.finish();
  }

  finish() {
    this.state = 'done';
    const sh = this.sim.shooter;
    const sc = this.sc;
    const out = this.sim.events.filter(e => e.type === 'out');
    const res = { shooterOut: out.find(e => e.id === 'shooter')?.why || null, out, hogTime: this.sim.hogTime };
    if (sh) {
      res.rest = { x: sh.x, y: sh.y };
      res.unswept = this.unswept.rest;
      res.gainY = sh.y - this.unswept.rest.y;
      res.gainX = sh.x - this.unswept.rest.x;
      res.dist = Math.hypot(sh.x - sc.target.x, sh.y - sc.target.y);
    }
    res.compliance = this.compliance.total ? this.compliance.good / this.compliance.total : null;
    res.touched = sh?.touched;
    // success = the right stone finished in the green zone (or the takeout was made)
    const aimed = sc.aimAt ? this.sim.stones.find(s => s.id === sc.aimAt) : null;
    if (sc.kind === 'hit') res.success = this.sim.stones.filter(s => !s.shooter).every(s => !s.active);
    else if (aimed) res.success = aimed.active && Math.hypot(aimed.x - sc.target.x, aimed.y - sc.target.y) < TARGET_R;
    else res.success = !!sh?.active && res.dist < TARGET_R;
    this.success = res.success;
    this.result = res;
    if (sh) this.trail.push([sh.x, sh.y]);
    this.ghost = this.trail.slice();
  }
}

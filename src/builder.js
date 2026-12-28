// Shot builder: pick the target and the skip's broom on an overhead view of the house (from the
// thrower's end, so the house is at the top), set turn / weight / spin, add a challenge. The
// result is a normal deterministic scenario: the same throw every attempt.
import { SHEET, IN_PLAY_Y, makeStone, makeThrow, solveAim, simulateSolo, Sim } from './physics.js';
import { weightName } from './game.js';
import { greenR } from './goals.js';

const T = SHEET.teeY, R = SHEET.stoneR, W = SHEET.width;
const VIEW = { top: SHEET.backY + 0.35, bot: T - 7.1 };   // sim y range shown

export const CHALLENGES = [
  { id: 'none', n: 'Open ice', d: 'Nothing in the way.' },
  { id: 'button', n: 'Button', d: 'Draw to the pin.' },
  { id: 'block', n: 'Block', d: 'Put up a guard in front of your stone.' },
  { id: 'around', n: 'Sneak around', d: 'A guard sits just inside your path — curl too early and you hit it.' },
  { id: 'takeout', n: 'Takeout', d: 'Remove their stone from the target.' },
  { id: 'freeze', n: 'Freeze', d: 'Come to rest touching their stone.' },
  { id: 'full', n: 'Full house', d: 'Traffic everywhere, one way in. 🎲 deals a new layout.' },
];

function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const r2 = v => Math.round(v * 100) / 100;

export class Builder {
  constructor(canvas, getIce, onChange) {
    this.cv = canvas; this.getIce = getIce; this.onChange = onChange;
    this.placing = 'target';
    const saved = (() => { try { return JSON.parse(localStorage.getItem('hh-builder')); } catch { return null; } })();
    if (saved?.v === 2) { // v3: default turn became counter-clockwise (right-to-left draw); move old custom setups over once
      saved.v = 3; this.s = saved;
      if (!saved.preset) { saved.curlSign = -1; this.autoBroom(); this.applyChallenge(); }
    } else this.s = saved?.v === 3 ? saved : this.fresh();
    // older saves could hold stones short of the hog line: rebuild the layout
    if (this.s.stones.some(o => o.y < IN_PLAY_Y)) { if (this.s.challenge === 'preset') this.fresh(); else this.applyChallenge(); }
    this.drag = null;
    const pt = e => { const b = this.cv.getBoundingClientRect(); return this.toSim((e.clientX - b.left) * this.cv.width / b.width, (e.clientY - b.top) * this.cv.height / b.height); };
    canvas.addEventListener('pointerdown', e => {
      const p = pt(e); this.drag = this.hit(p);
      if (!this.drag) { this.place(this.placing, p); this.drag = { kind: this.placing === 'target' ? 'target' : 'broom' }; }
      canvas.setPointerCapture(e.pointerId);
    });
    canvas.addEventListener('pointermove', e => {
      const p = pt(e);
      if (!this.drag) { canvas.style.cursor = this.hit(p) ? 'grab' : 'crosshair'; return; }
      if (this.drag.kind === 'stone') { const st = this.s.stones[this.drag.i]; st.x = r2(p.x); st.y = r2(Math.max(IN_PLAY_Y, p.y)); this.custom(); this.changed(false); }
      else this.place(this.drag.kind, p, true);
    });
    canvas.addEventListener('pointerup', () => { this.drag = null; this.changed(); });
  }
  fresh() {
    const s = { v: 3, target: { x: 0, y: T }, broom: { x: 1.2, y: T }, curlSign: -1, rot: 2.5, weightErr: -1.3, hitWeight: 18,
      kind: 'draw', challenge: 'none', stones: [], seed: 1, preset: null, aimAt: null, win: null, targetR: null };
    this.s = s; this.autoBroom(); return s;
  }
  // ---- coordinates (canvas px <-> sim m). Thrower's view: +x right, house at the top.
  get scale() { return Math.min(this.cv.width / W, this.cv.height / (VIEW.top - VIEW.bot)); }
  X(x) { return this.cv.width / 2 + x * this.scale; }
  Y(y) { return (VIEW.top - y) * this.scale; }
  toSim(px, py) { return { x: (px - this.cv.width / 2) / this.scale, y: VIEW.top - py / this.scale }; }
  hit(p) {
    const near = (q, r) => Math.hypot(q.x - p.x, q.y - p.y) < r;
    if (!this.bare && near(this.s.broom, 0.25)) return { kind: 'broom' };
    const i = this.s.stones.findIndex(st => near(st, R + 0.05));
    if (i >= 0) return { kind: 'stone', i };
    if (near(this.s.target, 0.25)) return { kind: 'target' };
    return null;
  }
  get aimX() { return this.s.broom.x * T / Math.max(5, this.s.broom.y); } // line from release through the broom
  get weight() { return this.s.kind === 'hit' ? this.s.hitWeight : (this.s.target.y - T) + this.s.weightErr; }

  place(kind, p, dragging = false) {
    const x = r2(Math.max(-W / 2 + 0.15, Math.min(W / 2 - 0.15, p.x)));
    if (kind === 'target') {
      this.s.target = { x, y: r2(Math.max(IN_PLAY_Y, Math.min(SHEET.backY, p.y))) };
      this.autoBroom(); this.custom();
      if (!dragging && !this.bare) this.placing = 'broom';
      if (!dragging) this.applyChallenge();
    } else {
      this.s.broom = { x, y: r2(Math.max(T - 6, Math.min(SHEET.backY + 0.3, p.y))) };
      this.custom();
    }
    this.changed(!dragging);
  }
  // where a skip would put the broom for a perfect throw of this weight and turn (normal spin)
  perfectBroomX() {
    const s = this.s, hit = s.kind === 'hit';
    return solveAim(this.getIce(), { target: s.target, weight: hit ? s.hitWeight : s.target.y - T, rot: 2.5, curlSign: s.curlSign, hit });
  }
  autoBroom() { this.s.broom = { x: r2(this.perfectBroomX()), y: T }; }
  custom() { if (this.s.preset) { this.s.preset = null; } }

  set(k, v) {
    this.s[k] = v; this.custom();
    if (k === 'curlSign') { this.autoBroom(); this.applyChallenge(); }
    this.changed();
  }
  setChallenge(id) { this.s.challenge = id; this.s.preset = null; this.applyChallenge(true); this.changed(); }
  reshuffle() { this.s.seed++; this.applyChallenge(); this.changed(); }

  // place the challenge's stones relative to the target and the line of the throw
  applyChallenge(fromChip = false) {
    const s = this.s, ice = this.getIce();
    if (s.challenge === 'preset') return;
    s.kind = 'draw'; s.aimAt = null; s.win = s.challenge === 'freeze' ? 'freeze' : null; s.targetR = null; s.stones = [];
    const tgt = s.target;
    const path = (t = s.target) => simulateSolo(ice, makeThrow(ice, { aimX: solveAim(ice, { target: t, weight: t.y - T, rot: 2.5, curlSign: s.curlSign }), weight: t.y - T, rot: 2.5, curlSign: s.curlSign }), null, { path: true, pathEvery: 6 }).path;
    const xAt = (pts, y) => (pts.find(p => p[1] >= y) || pts[pts.length - 1])[0];
    switch (s.challenge) {
      case 'button':
        if (fromChip) { s.target = { x: 0, y: T }; this.autoBroom(); }
        break;
      case 'block': {
        // your stone sits in the house; the target is a guard straight in front of it
        if (fromChip && s.target.y < T - 2) s.target = { x: 0, y: T };
        const st = { ...s.target };
        if (st.y > T - 2.5) { s.stones = [{ id: 'mine', team: 'red', x: r2(st.x), y: r2(st.y) }]; s.target = { x: r2(st.x), y: r2(T - 4) }; }
        this.autoBroom();
        break;
      }
      case 'around': {
        // the guard needs room in front of the target and must be past the hog line to be in play
        if (tgt.y < IN_PLAY_Y + 1.5) { s.target = { x: 0, y: T }; this.autoBroom(); }
        const pts = path(), gy = Math.max(IN_PLAY_Y, Math.min(s.target.y - 3.2, T - 3.6));
        s.stones = [{ id: 'g1', team: 'yellow', x: r2(xAt(pts, gy) + s.curlSign * (2 * R + 0.12)), y: r2(gy) }];
        break;
      }
      case 'takeout':
        s.kind = 'hit'; s.stones = [{ id: 'y1', team: 'yellow', x: tgt.x, y: tgt.y }]; this.autoBroom();
        break;
      case 'freeze':
        s.stones = [{ id: 'y1', team: 'yellow', x: tgt.x, y: r2(tgt.y + 2 * R + 0.005) }];
        break;
      case 'full': {
        const rnd = rng(s.seed * 7919), U = (a, b) => a + (b - a) * rnd();
        // keep clear of both the perfect route and the light (as-thrown) one — sweeping lives between them
        const thrown = simulateSolo(ice, makeThrow(ice, { aimX: this.aimX, weight: this.weight, rot: s.rot, curlSign: s.curlSign }), null, { path: true, pathEvery: 6 }).path;
        const pts = [...path(), ...thrown].filter(p => p[1] < tgt.y - 0.3);
        const clearPath = (x, y) => pts.every(p => Math.hypot(p[0] - x, p[1] - y) > 2 * R + 0.07);
        const free = (x, y) => s.stones.every(o => Math.hypot(o.x - x, o.y - y) > 2 * R + 0.04) && Math.hypot(x - tgt.x, y - tgt.y) > 2 * R + 0.12 && clearPath(x, y);
        const put = (n, fx, fy) => { for (let k = 0; k < 300 && n > 0; k++) { const x = fx(), y = fy(); if (free(x, y)) { s.stones.push({ id: `s${s.stones.length}`, team: rnd() < 0.5 ? 'yellow' : 'red', x: r2(x), y: r2(y) }); n--; } } };
        put(1, () => U(-1.1, 1.1), () => U(IN_PLAY_Y, T - 2.4));
        // hug the route so it's tight
        const near = pts.filter(p => p[1] > T - 5.5 && p[1] < T - 1);
        for (let k = 0; k < 2 && near.length; k++) { const p = near[Math.floor(rnd() * near.length)]; put(1, () => p[0] + (rnd() < 0.5 ? -1 : 1) * U(2 * R + 0.1, 2 * R + 0.22), () => p[1] + U(-0.2, 0.2)); }
        put(4 + Math.floor(rnd() * 3), () => U(-1.6, 1.6), () => U(T - 1.6, T + 1.6));
        break;
      }
    }
  }

  loadPreset(sc) {
    const ice = this.getIce();
    const aimStone = sc.aimAt ? sc.stones.find(s => s.id === sc.aimAt) : null;
    const hit = sc.kind === 'hit' || !!aimStone;
    const intended = sc.kind === 'hit' ? 0 : sc.target.y - T;
    const ax = solveAim(ice, { target: aimStone || sc.target, weight: intended + sc.weightErr, rot: sc.spinThrowAs || sc.rot, curlSign: sc.curlSign, hit }) + sc.curlSign * sc.lineErr;
    Object.assign(this.s, {
      target: { ...sc.target }, broom: { x: r2(ax), y: T }, curlSign: sc.curlSign, rot: sc.rot,
      kind: sc.kind, weightErr: sc.kind === 'hit' ? -1.3 : sc.weightErr, hitWeight: sc.kind === 'hit' ? r2(sc.weightErr + sc.target.y - T) : 18,
      stones: sc.stones.map(s => ({ ...s })), aimAt: sc.aimAt || null, win: sc.win || null, targetR: sc.targetR || null, challenge: 'preset',
      preset: { id: sc.id, group: sc.group, title: sc.title, lesson: sc.lesson, seed: sc.seed },
    });
    this.changed();
  }

  scenario() {
    const s = this.s, p = s.preset;
    const called = { weight: this.weight, aimX: this.aimX, rot: s.rot, curlSign: s.curlSign };
    const ch = CHALLENGES.find(c => c.id === s.challenge);
    const wTxt = s.kind === 'hit' ? `${weightName(s.hitWeight).n}` : `${Math.abs(s.weightErr).toFixed(1)} m ${s.weightErr < 0 ? 'light' : 'heavy'}`;
    return {
      id: 'b-' + JSON.stringify([s.win, s.targetR, s.target, s.broom, s.curlSign, s.rot, this.weight, s.stones]),
      group: p ? p.group : 'Your throw', title: p ? p.title : (ch && ch.id !== 'none' ? ch.n : 'Custom throw'),
      lesson: p ? p.lesson : `${s.curlSign > 0 ? 'Clockwise' : 'Counter-clockwise'}, ${s.rot.toFixed(1)} rotations, ${wTxt}. Same throw every attempt.`,
      kind: s.kind, target: { ...s.target }, stones: s.stones.map(o => ({ ...o })), aimAt: s.aimAt, win: s.win, targetR: s.targetR, rot: s.rot, curlSign: s.curlSign,
      weightErr: s.weightErr, lineErr: 0, called, presetId: p?.id, seed: p?.seed,
    };
  }

  changed(full = true) {
    localStorage.setItem('hh-builder', JSON.stringify(this.s));
    if (full) this.preview = this.simulate();
    this.draw(); this.onChange?.();
  }
  // unswept run of the throw with the stones in play
  simulate() {
    const ice = this.getIce();
    const sh = makeThrow(ice, { aimX: this.aimX, weight: this.weight, rot: this.s.rot, curlSign: this.s.curlSign });
    const sim = new Sim(ice, [sh, ...this.s.stones.map(o => makeStone(o.id, o.team, o.x, o.y))]);
    const path = []; let n = 0, touchAt = -1;
    while ((sim.anyMoving || sim.t < 0.5) && sim.t < 60) {
      sim.step(null);
      const p = sim.shooter;
      if (n++ % 10 === 0 && p.active) { path.push([p.x, p.y]); if (p.touched && touchAt < 0) touchAt = path.length; }
    }
    return { path, touchAt, stones: sim.stones.filter(o => !o.shooter).map(o => ({ x: o.x, y: o.y, active: o.active, team: o.team })), rest: sim.shooter };
  }

  draw() {
    const g = this.cv.getContext('2d'), cw = this.cv.width, chh = this.cv.height, s = this.s, sc = this.scale;
    const X = x => this.X(x), Y = y => this.Y(y);
    g.fillStyle = '#e6eef6'; g.fillRect(0, 0, cw, chh);
    const rc = ['#1f4fb8', '#f4f7fa', '#c8202f', '#f4f7fa'];
    SHEET.rings.forEach((rr, i) => { g.fillStyle = rc[i]; g.beginPath(); g.arc(X(0), Y(T), rr * sc, 0, 7); g.fill(); });
    g.strokeStyle = '#1b2a4a'; g.lineWidth = 1;
    g.beginPath(); g.moveTo(X(0), 0); g.lineTo(X(0), chh); g.moveTo(0, Y(T)); g.lineTo(cw, Y(T)); g.moveTo(0, Y(SHEET.backY)); g.lineTo(cw, Y(SHEET.backY)); g.stroke();
    g.strokeStyle = '#c8202f'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, Y(SHEET.hogFar)); g.lineTo(cw, Y(SHEET.hogFar)); g.stroke();
    g.fillStyle = '#7a8aa8'; g.font = '600 11px system-ui'; g.fillText('HOG LINE', 6, Y(SHEET.hogFar) - 5);
    // Skip mode with a human thrower: you call the shot on the ice, so the menu shows only the
    // target and the stones: no broom, no perfect-broom hint, no path.
    const bare = this.bare;
    // where a perfect broom would be (faint hint)
    const pbx = bare ? 0 : this.perfectBroomX();
    if (!bare) {
    g.setLineDash([4, 4]); g.strokeStyle = 'rgba(29,63,143,.45)'; g.lineWidth = 1.5; g.beginPath(); g.arc(X(pbx), Y(T), 0.17 * sc, 0, 7); g.stroke(); g.setLineDash([]);
    // line of delivery: release -> broom
    g.strokeStyle = 'rgba(29,63,143,.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(X(0), Y(0)); g.lineTo(X(this.aimX), Y(T)); g.stroke();
    }
    // target
    g.fillStyle = 'rgba(17,184,100,.3)'; g.strokeStyle = '#11b864'; g.lineWidth = 2.5; g.beginPath(); g.arc(X(s.target.x), Y(s.target.y), greenR(s) * sc, 0, 7); g.fill(); g.stroke();
    // stones (as placed; faded copies where the unswept throw leaves them)
    const stone = (x, y, team, a) => { g.globalAlpha = a; g.fillStyle = '#6b6f78'; g.beginPath(); g.arc(X(x), Y(y), R * sc, 0, 7); g.fill(); g.fillStyle = team === 'red' ? '#d1202f' : '#f2c81c'; g.beginPath(); g.arc(X(x), Y(y), R * sc * 0.62, 0, 7); g.fill(); g.globalAlpha = 1; };
    s.stones.forEach(o => stone(o.x, o.y, o.team, 1));
    const pv = this.preview;
    if (pv && !bare) {
      pv.stones.forEach((o, i) => { const a = s.stones[i]; if (a && Math.hypot(a.x - o.x, a.y - o.y) > 0.03 && o.active) stone(o.x, o.y, o.team, 0.35); });
      pv.path.forEach(([x, y], i) => { g.fillStyle = pv.touchAt >= 0 && i >= pv.touchAt ? 'rgba(230,60,60,.9)' : 'rgba(0,150,210,.85)'; g.beginPath(); g.arc(X(x), Y(y), 1.6, 0, 7); g.fill(); });
      if (pv.rest.active) stone(pv.rest.x, pv.rest.y, 'red', 0.45);
    }
    // the skip's broom
    if (!bare) {
    g.fillStyle = '#1d3f8f'; g.save(); g.translate(X(s.broom.x), Y(s.broom.y)); g.fillRect(-0.13 * sc, -0.045 * sc, 0.26 * sc, 0.09 * sc);
    g.strokeStyle = '#f2c81c'; g.lineWidth = 2.5; g.beginPath(); g.arc(0, 0, 0.19 * sc, 0, 7); g.stroke(); g.restore();
    }
    // turn arrow near the release
    g.fillStyle = '#1b2a4a'; g.font = '800 13px system-ui'; g.textAlign = 'center';
    g.fillText(s.curlSign > 0 ? '⟳ curls right' : '⟲ curls left', cw / 2, chh - 26); g.textAlign = 'left';
  }

  // text for the readouts
  get info() {
    const s = this.s, pv = this.preview;
    const off = pv?.rest.active ? Math.hypot(pv.rest.x - s.target.x, pv.rest.y - s.target.y) : null;
    const dx = s.broom.x - this.perfectBroomX();
    return {
      line: Math.abs(dx) < 0.03 ? 'on the perfect line' : `${Math.abs(dx * 100).toFixed(0)} cm ${dx * s.curlSign > 0 ? 'narrow (will over-curl)' : 'wide (won\'t curl enough)'}`,
      result: !pv ? '' : pv.touchAt >= 0 ? 'Unswept, it hits something' : off == null ? 'Unswept, it goes out of play' : `Unswept, it stops ${off.toFixed(2)} m from the target`,
    };
  }
}

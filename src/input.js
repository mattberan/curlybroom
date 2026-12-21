// Player sweeping input.
//  W — tap to lean your weight onto the broom. Taps per second = how much weight; ~6/s puts your
//      chest right over the broom head (full pressure).
//  S — hold to lift off the broom (pressure drops to zero fast).
//  Mouse X — stroke direction: centre = straight across the path, push the mouse toward the side
//            you want the stone to go; ±45° is the directional sweet spot.
//  A / D — snap the stroke angle in 45° steps (keyboard alternative to the mouse).
//  F — turn the broom head long-ways (parallel to the path) for a centre "channel" sweep.
export class Input {
  constructor() {
    this.taps = [];
    this.pressure = 0;
    this.angle = 0;          // degrees in screen terms: + = toward screen-right
    this.mode = 'perp';
    this.lift = false;
    this.mouseActive = false;
    this.handlers = {};
    window.addEventListener('keydown', e => this.key(e, true));
    window.addEventListener('keyup', e => this.key(e, false));
    window.addEventListener('mousemove', e => {
      const nx = e.clientX / window.innerWidth - 0.5;
      let a = Math.max(-75, Math.min(75, nx * 2 * 90));
      // gentle magnets at 0 and ±45 so the "correct" angles are easy to hold
      for (const m of [-45, 0, 45]) if (Math.abs(a - m) < 7) a = m + (a - m) * 0.3;
      this.angle = a; this.mouseActive = true;
    });
  }
  on(name, fn) { this.handlers[name] = fn; }
  key(e, down) {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    const k = e.key.toLowerCase();
    this.shift = e.shiftKey;
    if (k === 'tab') e.preventDefault();
    if (k === 'w' && down && !e.repeat) this.taps.push(performance.now());
    if (k === 's') this.lift = down;
    if (!down) return;
    if (!e.repeat) {
      if (k === 'a') this.angle = this.angle > 22 ? 0 : -45;
      if (k === 'd') this.angle = this.angle < -22 ? 0 : 45;
      if (k === 'f') this.mode = this.mode === 'perp' ? 'channel' : 'perp';
    }
    // held W/A/S/D and arrows auto-repeat their handlers (moving the skip's broom); other keys don't
    if (e.repeat && !k.startsWith('arrow') && !'wasd'.includes(k)) return;
    const h = this.handlers[k] || this.handlers[e.code];
    if (h) { e.preventDefault(); h(e); }
  }
  get tapRate() {
    const now = performance.now();
    while (this.taps.length && now - this.taps[0] > 1000) this.taps.shift();
    return this.taps.length;
  }
  update(dt) {
    const target = this.lift ? 0 : Math.min(1, this.tapRate / 6);
    const tau = this.lift ? 0.06 : target > this.pressure ? 0.12 : 0.4;
    this.pressure += (target - this.pressure) * (1 - Math.exp(-dt / tau));
    if (this.pressure < 0.01) this.pressure = 0;
  }
  reset() { this.taps = []; this.pressure = 0; }
}

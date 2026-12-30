// Training: an opt-in guided tour of the game. Started from the menu, never forced. Each step
// sets up a real shot, says what to do, and watches for the player to do it. Any step can be
// skipped and Esc leaves the tour.
import { sandboxScenario } from './scenarios.js';

// training throws: open-ice draws to the button, counter-clockwise like the game's default.
// WATCH is thrown right; SWEEP is 1 m light, which a crew following the skip makes.
const shot = (id, title, lesson, weight) => ({ ...sandboxScenario({ weight, curlSign: -1 }), id, group: 'Training', title, lesson });
const WATCH = shot('tut-watch', 'Watch a throw', 'Thrown right. Your teammates sweep.', 0);
const SWEEP = shot('tut-sweep', 'Sweep it in', 'One metre light. Follow the skip.', -1.0);
const SKIP = shot('tut-skip', 'Call it in', 'Your thrower throws about a metre light.', -1.0);
export const TRAINING_SHOTS = { WATCH, SWEEP, SKIP };
const K = k => `<b class="key">${k}</b>`;

// ctx: { game, input, play(sc, mode), exit(), retry() }
export function steps(ctx) {
  const { game, input } = ctx;
  return [
    {
      title: 'Welcome to CurlyBroom',
      body: `You'll learn to <b>sweep</b> a stone into the house, then swap ends and be the <b>skip</b> who calls the shot.
        It takes about five minutes, every step uses a real throw, and you can skip ahead or press ${K('Esc')} to leave any time.`,
      setup: () => ctx.play(WATCH, 'sweep'), noThrow: true, info: true,
    },
    {
      title: 'Watch a throw',
      body: `The thrower slides the stone from your end toward the house at the far end. The <b>green spot</b> is the target.
        For this one your teammates do the sweeping. Watch the skip's calls at the top of the screen and how the two sweepers react.<br>
        Press ${K('Space')} to throw and watch. Hold ${K('Shift')} to fast-forward.`,
      setup: () => ctx.play(WATCH, 'sweep'), auto: true,
      done: () => game.state === 'done', result: true,
    },
    {
      title: 'Sweep: tap W',
      body: `Sweeping warms the ice so the stone <b>slides further and curls less</b>. How hard you sweep is how much weight you put on the broom.
        Tap ${K('W')} quickly. About <b>6 taps a second</b> puts your chest right over the broom.<br>
        <b>Fill the bar past the line and keep it there for a second.</b>`,
      setup: () => ctx.play(SWEEP, 'sweep'), noThrow: true, meter: 'pressure',
      check(v, dt) { v.t = input.pressure > 0.7 ? (v.t || 0) + dt : Math.max(0, (v.t || 0) - dt * 0.5); return v.t > 1; },
      progress: v => Math.min(1, (v.t || 0) / 1),
    },
    {
      title: 'Off! Hold S',
      body: `When the skip calls <b>"OFF!"</b>, get off the broom right away. Sweeping when you shouldn't sends the stone too far.<br>
        Tap ${K('W')} to sweep again, then <b>hold ${K('S')}</b> to lift.`,
      noThrow: true, meter: 'pressure',
      check(v) { if (input.pressure > 0.4) v.swept = true; return v.swept && input.lift && input.pressure < 0.05; },
    },
    {
      title: 'Aim your broom',
      body: `The direction of your stroke matters too. Move the <b>mouse left and right</b> (or tap ${K('A')} / ${K('D')}).
        Push toward the side you want the stone to go. <b>45°</b> is the sweet spot, and the pointer sticks there a little.<br>
        <b>Sweep at 45° left, then 45° right.</b> (${K('F')} turns the broom head long-ways, for speed without moving the line.)`,
      noThrow: true, meter: 'angle',
      check(v) { if (input.angle < -38) v.l = true; if (input.angle > 38) v.r = true; return v.l && v.r; },
    },
    {
      title: 'Follow the skip',
      body: `Now for real. This throw is about a metre <b>light</b>, so it stops short unless you sweep. You're <b>Green</b>.
        Do what the skip calls at the top. The line under your panel (bottom left) says whether you're on the call, and your partner sweeps too.<br>
        Press ${K('Space')} to throw. If it misses, press ${K('R')} to try again.`,
      setup: () => ctx.play(SWEEP, 'sweep'),
      done: () => game.state === 'done', result: true,
    },
    {
      title: 'Brooms up near stones',
      body: `One more sweeping rule: you can't sweep between two stones. When the moving stone gets close to another stone,
        both sweepers lift ("Stone ahead — brooms up!") and pick it up again once it's past.`,
      noThrow: true, info: true,
    },
    {
      title: 'Be the skip: the line',
      body: `Swap ends. As the <b>skip</b> you stand in the house and hold your broom on the ice. The thrower aims at it.
        Your starting call is never quite right.<br>
        Move your broom with ${K('A')} / ${K('D')}. Hold ${K('Shift')} for bigger steps.`,
      setup: () => ctx.play(SKIP, 'skip'), noThrow: true,
      check(v) { v.x0 ??= game.callAim.x; return Math.abs(game.callAim.x - v.x0) > 0.09; },
    },
    {
      title: 'Be the skip: weight and turn',
      body: `The glowing band is the <b>weight</b>: where you want the stone to stop if nobody sweeps. Move it with ${K('W')} / ${K('S')}.
        Past the back line it turns into takeout weight. ${K('Q')} flips the turn (which way it curls). Turn on ${K('Caps Lock')} to see your call written out.<br>
        <b>Move the weight band.</b>`,
      noThrow: true,
      check(v) { v.m0 ??= game.callAim.m; return Math.abs(game.callAim.m - v.m0) > 0.1; },
    },
    {
      title: 'Read the sweep range',
      body: `The <b>cyan area</b> shows everywhere your call can end up. Its short, curly edge is <b>nobody sweeping</b>. Its long, straighter edge is <b>both sweeping hard</b> the whole way.
        If the green spot sits inside it, your sweepers can get it there. Throwers miss, though. This one throws a bit light, so your sweepers will have to help.<br>
        Set your call, then press ${K('Space')} to throw.`,
      done: () => game.state !== 'aim',
    },
    {
      title: 'Make the calls',
      body: `The thrower never quite hits your call, so watch the stone and call your sweepers with ${K('1')}–${K('6')} (listed bottom left):
        ${K('1')} OFF, ${K('2')} SWEEP, ${K('3')}–${K('6')} curl or straight calls that move the line.<br>
        Don't sweep the whole way: call ${K('1')} OFF once it has enough weight. Get it into the green. If it misses, press ${K('R')} to try the same shot again.`,
      setup: () => { if (game.state === 'aim') game.throwCalled(); },
      done: () => game.state === 'done', result: true,
    },
    {
      title: "You're ready",
      body: `That's the game. Back at the menu:<br>
        • <b>Sweep drills</b> or <b>Skip</b> picks your role.<br>
        • Click the house to set a <b>target</b> (and the thrower's <b>aim</b>), and set turn, weight and spin.<br>
        • <b>Challenges</b> add stones in the way. <b>Presets</b> are classic drills.<br>
        • In Skip mode a <b>Human</b> thrower misses a little differently every time.<br>
        The ${K('?')} button has every key. Have fun!`,
      noThrow: true, info: true, last: true,
    },
  ];
}

export class Tutorial {
  constructor(ctx, el) {
    this.ctx = ctx; this.el = el; this.active = false; this.list = steps(ctx);
    el.innerHTML = `<div class="tt-top"><span id="tt-n"></span><button id="tt-x" title="Leave training (Esc)">✕</button></div>
      <div id="tt-title"></div><div id="tt-body"></div><div id="tt-meter"><div class="tt-fill"></div><i></i><i></i></div>
      <div id="tt-status"></div>
      <div class="tt-btns"><button id="tt-back">◀ Back</button><button id="tt-next"></button></div>`;
    const q = s => el.querySelector(s);
    this.q = { n: q('#tt-n'), title: q('#tt-title'), body: q('#tt-body'), meter: q('#tt-meter'), fill: q('.tt-fill'), status: q('#tt-status'), next: q('#tt-next'), back: q('#tt-back') };
    const click = (b, fn) => { b.onclick = () => { b.blur(); fn(); }; };
    click(q('#tt-x'), () => this.exit());
    click(this.q.back, () => this.go(this.i - 1, true));
    click(this.q.next, () => (this.step.last ? this.exit() : this.go(this.i + 1)));
  }
  get step() { return this.list[this.i]; }
  start() { this.active = true; document.body.classList.add('tut'); this.el.classList.remove('hidden'); this.go(0); }
  exit() {
    if (!this.active) return;
    this.active = false; document.body.classList.remove('tut', 'tut-nothrow');
    this.el.classList.add('hidden'); this.ctx.exit();
  }
  go(i, back = false) {
    this.i = Math.max(0, Math.min(this.list.length - 1, i));
    const s = this.step;
    this.v = {}; this.passed = false; this.wait = 0;
    // steps without their own setup carry on with the previous step's shot; going back re-runs it
    let k = this.i; if (back) while (k > 0 && !this.list[k].setup) k--;
    this.list[k].setup?.();
    document.body.classList.toggle('tut-nothrow', !!s.noThrow);
    this.q.n.textContent = `TRAINING · ${this.i + 1} / ${this.list.length}`;
    this.q.title.textContent = s.title;
    this.q.body.innerHTML = s.body;
    this.q.meter.className = s.meter ? 'm-' + s.meter : 'hidden';
    this.q.back.disabled = this.i === 0;
    this.q.status.textContent = ''; this.q.status.className = '';
    this.render();
  }
  render() {
    const s = this.step, ok = s.info || this.passed;
    this.q.next.textContent = s.last ? 'Finish ✓' : ok ? 'Next ▶' : 'Skip ▶';
    this.q.next.classList.toggle('go', !!ok);
  }
  // called every frame
  update(dt) {
    if (!this.active) return;
    const s = this.step, { game, input } = this.ctx;
    if (s.meter === 'pressure') this.q.fill.style.width = (input.pressure * 100).toFixed(0) + '%';
    if (s.meter === 'angle') { const a = Math.max(-75, Math.min(75, input.angle)); this.q.fill.style.left = `calc(${50 + a / 1.5}% - 3px)`; }
    if (s.auto) for (const sw of game.sweepers) sw.ai = true; // teammates sweep, you watch
    if (s.info) return;
    const was = this.passed;
    if (s.check) { if (!this.passed && s.check(this.v, dt)) this.passed = true; }
    else if (s.done) this.passed = s.done();
    if (s.result) {
      if (game.state === 'done') this.status(game.success ? '✓ In the green! Nice.' : '✗ Missed. Press R to try again, or Next to move on.', game.success ? 'ok' : 'bad');
      else this.status('', '');
    } else if (this.passed && !was) {
      this.status('✓ Nice!', 'ok');
      // practice steps move on by themselves
      this.wait = 1.1;
    }
    if (this.wait > 0 && (this.wait -= dt) <= 0 && this.passed) this.go(this.i + 1);
    if (this.passed !== was) this.render();
  }
  status(t, c) { if (this.q.status.textContent !== t) { this.q.status.textContent = t; this.q.status.className = c; } }
}

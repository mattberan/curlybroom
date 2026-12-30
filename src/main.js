import * as THREE from 'three';
import { SHEET, DT, DEFAULT_SETTINGS } from './physics.js';
import { Game, SWEEPERS, weightName, stepWeight, BACK_M } from './game.js';
import { goalText, goalType, greenR, scoredStone } from './goals.js';
import { SCENARIOS, randomEnd } from './scenarios.js';
import { Builder, CHALLENGES } from './builder.js';
const PRESETS = SCENARIOS;
import { World } from './render/world.js';
import { Input } from './input.js';
import { Audio } from './audio.js';
import { VoiceRecorder } from './voice.js';
import { isTouch, initTouch } from './touch.js';
import { Tutorial } from './tutorial.js';

const $ = id => document.getElementById(id);
const T = SHEET.teeY, R = SHEET.stoneR;

// ---------- settings --------------------------------------------------------
const UI_DEFAULTS = { showBand: true, voice: true, sound: true, thrower: 'scripted' };
let settings = { ...DEFAULT_SETTINGS, ...UI_DEFAULTS, ...JSON.parse(localStorage.getItem('hh-settings') || '{}') };
const saveSettings = () => localStorage.setItem('hh-settings', JSON.stringify(settings));

const SETTINGS_UI = [
  { head: 'Ice (Sim mode)' },
  { k: 'drawTime', label: 'Ice speed — draw time', unit: 's', min: 18, max: 30, step: 0.5, note: 'Near hog line to rest on the tee, unswept. Bigger = faster ("keener") ice.' },
  { k: 'curl', label: 'Curl on a draw', unit: 'm', min: 0.3, max: 2.2, step: 0.05, note: 'How far a normal 2.5-rotation draw finishes from its line.' },
  { k: 'sweepStrength', label: 'Sweeping effect', unit: '×', min: 0.5, max: 1.5, step: 0.05, note: '1.0 ≈ both sweepers hard the whole way add ~3.3 m.' },
  { k: 'directional', label: 'Directional (45°) effect', unit: '×', min: 0, max: 2, step: 0.05, note: '1.0 ≈ one sweeper at 45° the whole way moves it ~0.3 m.' },
  { k: 'restitution', label: 'Stone-on-stone bounce', unit: '', min: 0.7, max: 0.95, step: 0.01, note: 'Fraction of energy kept in a hit.' },
  { head: 'Teaching mode — NOT realistic' },
  { k: 'teaching', label: 'Teaching mode', toggle: true, note: 'Exaggerates sweeping effects and allows slow motion. Off = pure sim.' },
  { k: 'exaggerate', label: 'Exaggerate sweeping', unit: '×', min: 1, max: 4, step: 0.1, note: 'Only in teaching mode.' },
  { k: 'slowmo', label: 'Time scale', unit: '×', min: 0.25, max: 1, step: 0.05, note: 'Only in teaching mode.' },
  { head: 'Display & sound' },
  { k: 'showBand', label: 'Show sweep range while calling', toggle: true, note: 'Skip mode: the cyan area between no sweeping and hard sweeping for your call. Toggle in-game with P.' },
  { k: 'voice', label: 'Spoken skip calls', toggle: true },
  { k: 'sound', label: 'Sound effects', toggle: true },
];

// ---------- core objects ----------------------------------------------------
const TOUCH = isTouch();
let touchUpdate = null;
const world = new World($('gl'), TOUCH);
const input = new Input();
const audio = new Audio();
const recorder = new VoiceRecorder(audio);
const game = new Game(settings);
let currentSc = null;
let camMode = 'sweeper';
const CAMS = ['sweeper', 'skip', 'skip low', 'see the line'];
// every view but the sweeper's looks back up the sheet from behind the house
const fromSkip = () => camMode !== 'sweeper';
let paused = true;
let ffwd = false;
let shotInfo = false; // Caps Lock on: show the call panel and weight label while calling the shot

function applySettings() {
  game.setSettings(settings);
  audio.on = settings.sound; audio.voice = settings.voice;
  world.chanMat.opacity = settings.teaching ? 0.85 : 0.4;
  world.chanMat.color.set(settings.teaching ? 0x55e6ff : 0xd8f2ff);
}

function loadScenario(sc) {
  currentSc = sc;
  game.load(sc);
  game.shownResults = false;
  input.reset();
  world.clearChannel();
  $('scn-grp').textContent = sc.group + (settings.teaching ? ' · TEACHING MODE' : '');
  $('scn-ttl').textContent = sc.title;
  $('scn-lesson').textContent = sc.lesson;
  $('scn-goal').textContent = 'To win: ' + goalText(sc, game.mode);
  world.target.scale.setScalar(greenR(sc) / 0.25);
  world.target.position.set(sc.target.x, 0.004, -sc.target.y);
  lastCallKey = null;
  $('results').classList.add('hidden');
  showPrompt();
}

function showPrompt() {
  const p = $('prompt');
  p.classList.toggle('top', game.state === 'aim');
  if (game.state === 'aim' && !shotInfo) p.innerHTML = '';
  else if (game.state === 'aim') {
    const c = game.callAim; const side = c.x * screenSign(); const wn = weightName(c.m);
    p.innerHTML = `Call the shot — <b>${wn.n}</b> weight, <b>${c.curlSign > 0 ? 'clockwise' : 'counter-clockwise'}</b>
      <small>Broom ${Math.abs(c.x * 100).toFixed(0)} cm ${Math.abs(c.x) < 0.01 ? 'on the centre line' : side > 0 ? 'right of centre' : 'left of centre'} (your view) · curls to your ${c.curlSign * screenSign() > 0 ? 'right' : 'left'}</small>`;
  } else if (game.state === 'ready') p.innerHTML = game.mode === 'skip'
    ? 'Press <b>SPACE</b> to throw<small>You are the skip — make calls with keys 1–6</small>'
    : `Press <b>SPACE</b> to throw<small>You are ${game.player.name} (${game.player.label}). Tap <b>W</b> to sweep, follow the skip.</small>`;
  else p.innerHTML = '';
}

// ---------- menu ------------------------------------------------------------
function buildMenu() {
  const seg = (id, cb) => $(id).querySelectorAll('button').forEach(b => b.onclick = () => {
    $(id).querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b)); cb(b.dataset.v);
  });
  seg('opt-mode', v => { game.mode = v; $('opt-me-wrap').classList.toggle('hidden', v !== 'sweep'); $('menu').classList.toggle('mode-skip', v === 'skip'); syncThrower(); syncBuilderUI(); });
  const syncThrower = () => {
    game.thrower = settings.thrower;
    builder.bare = game.mode === 'skip' && settings.thrower === 'human'; builder.draw();
    $('menu').classList.toggle('thrower-human', settings.thrower === 'human');
    $('b-thrower').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === settings.thrower));
  };
  seg('b-thrower', v => { settings.thrower = v; saveSettings(); syncThrower(); });
  syncThrower();
  seg('opt-me', v => { game.setPlayer(v); });
  seg('b-placing', v => { builder.placing = v; });
  seg('b-turn', v => builder.set('curlSign', +v));
  $('b-w').oninput = e => builder.set(builder.s.kind === 'hit' ? 'hitWeight' : 'weightErr', +e.target.value);
  $('b-r').oninput = e => builder.set('rot', +e.target.value);
  $('b-go').onclick = () => startScenario(builder.scenario());
  $('b-reset').onclick = () => { builder.fresh(); builder.placing = 'target'; builder.changed(); };
  const ch = $('b-ch');
  for (const c of CHALLENGES) {
    const b = document.createElement('button'); b.textContent = c.n; b.dataset.v = c.id;
    b.onclick = () => builder.setChallenge(c.id); ch.appendChild(b);
  }
  const dice = document.createElement('button'); dice.textContent = '🎲'; dice.title = 'New layout'; dice.id = 'b-dice';
  dice.onclick = () => builder.reshuffle(); ch.appendChild(dice);
  const pre = $('b-pre');
  PRESETS.forEach((sc, i) => {
    const b = document.createElement('button'); b.textContent = sc.title; b.title = sc.lesson; b.dataset.v = sc.id;
    b.onclick = () => builder.loadPreset(sc); pre.appendChild(b);
  });
  const rb = document.createElement('button'); rb.textContent = '🎲 Busy End'; rb.dataset.v = 'busy';
  rb.onclick = () => builder.loadPreset(randomEnd(undefined, settings)); pre.appendChild(rb);
  syncBuilderUI();
  $('btn-settings').onclick = openSettings;
  $('btn-help').onclick = () => $('help').classList.remove('hidden');
  $('btn-tour').onclick = startTraining; $('help-tour').onclick = startTraining;
  $('help-close').onclick = () => $('help').classList.add('hidden');
  $('res-retry').onclick = retry; $('res-next').onclick = next; $('res-menu').onclick = openMenu;
}
function startScenario(sc) {
  $('menu').classList.add('hidden'); $('hud').classList.remove('hidden');
  camMode = game.mode === 'sweep' ? 'sweeper' : 'skip';
  paused = false; loadScenario(sc);
  if (TOUCH) { touchUpdate(); resize(); }
}
// ---------- training (opt-in guided tour) ------------------------------------------
let tutPrev = null;
const tut = new Tutorial({
  game, input,
  play(sc, mode) {
    tutPrev ??= { mode: game.mode, player: game.playerId };
    game.mode = mode; game.thrower = 'scripted'; if (mode === 'sweep') game.setPlayer('L');
    $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); $('results').classList.add('hidden');
    camMode = mode === 'sweep' ? 'sweeper' : 'skip'; paused = false; loadScenario(sc);
  },
  exit() {
    if (tutPrev) { game.mode = tutPrev.mode; game.setPlayer(tutPrev.player); tutPrev = null; }
    game.thrower = settings.thrower;
    loadScenario(builder.scenario()); openMenu();
  },
}, $('tut'));
const startTraining = () => { audio.unlock(); $('help').classList.add('hidden'); tut.start(); };
function openMenu() { paused = true; audio.silence(); $('menu').classList.remove('hidden'); $('results').classList.add('hidden'); $('hud').classList.add('hidden'); }
function retry() { if (!$('menu').classList.contains('hidden')) return; loadScenario(currentSc); }
// N: next preset drill, a new Busy End / Full House layout, or the same custom throw again
function next() {
  if (currentSc.seed != null) builder.loadPreset(randomEnd(undefined, settings));
  else if (currentSc.presetId) builder.loadPreset(PRESETS[(PRESETS.findIndex(p => p.id === currentSc.presetId) + 1) % PRESETS.length]);
  else if (builder.s.challenge === 'full') builder.reshuffle();
  else return retry();
  loadScenario(builder.scenario());
}

// ---------- shot builder ------------------------------------------------------
const builder = new Builder($('b-cv'), () => game.ice, () => syncBuilderUI());
function syncBuilderUI() {
  const s = builder.s, hit = s.kind === 'hit', w = $('b-w');
  w.min = hit ? 2 : -4; w.max = hit ? 30 : 3; w.step = hit ? 0.5 : 0.1;
  w.value = hit ? s.hitWeight : s.weightErr; $('b-r').value = s.rot;
  $('b-wv').textContent = hit ? `${weightName(s.hitWeight).n} (takeout)` : Math.abs(s.weightErr) < 0.05 ? 'right on the target' : `${Math.abs(s.weightErr).toFixed(1)} m ${s.weightErr < 0 ? 'light — the sweepers make up the rest' : 'heavy'}`;
  $('b-rv').textContent = `${s.rot.toFixed(1)} rotations`;
  w.parentElement.querySelector('.scale').innerHTML = hit ? '<span>hack</span><span>control</span><span>peel</span>' : '<span>light</span><span>on target</span><span>heavy</span>';
  const inf = builder.info;
  $('b-line').textContent = 'Aim ' + inf.line; $('b-result').textContent = inf.result;
  $('b-turn').querySelectorAll('button').forEach(b => b.classList.toggle('on', +b.dataset.v === s.curlSign));
  $('b-placing').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === builder.placing));
  $('b-ch').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === s.challenge));
  $('b-dice').classList.toggle('hidden', s.challenge !== 'full');
  const c = CHALLENGES.find(c => c.id === s.challenge);
  $('b-chd').textContent = c ? c.d : '';
  $('b-pre').querySelectorAll('button').forEach(b => b.classList.toggle('on', s.preset && (b.dataset.v === s.preset.id || (b.dataset.v === 'busy' && s.preset.seed != null))));
  $('b-lesson').textContent = s.preset ? `${s.preset.title}: ${s.preset.lesson}` : '';
  $('b-goal').textContent = 'To win: ' + goalText(s, game.mode);
}

function openSettings() {
  const body = $('set-body'); body.innerHTML = '';
  for (const s of SETTINGS_UI) {
    if (s.head) { const h = document.createElement('div'); h.className = 'head'; h.textContent = s.head; body.appendChild(h); continue; }
    const l = document.createElement('label');
    if (s.toggle) {
      l.innerHTML = `<span><input type="checkbox" ${settings[s.k] ? 'checked' : ''}> ${s.label}</span><span class="note">${s.note || ''}</span>`;
      l.querySelector('input').onchange = e => { settings[s.k] = e.target.checked; changed(); };
    } else {
      l.innerHTML = `<span>${s.label}: <b>${settings[s.k]}${s.unit}</b></span><input type="range" min="${s.min}" max="${s.max}" step="${s.step}" value="${settings[s.k]}"><span class="note">${s.note || ''}</span>`;
      const inp = l.querySelector('input'), b = l.querySelector('b');
      inp.oninput = () => { settings[s.k] = +inp.value; b.textContent = settings[s.k] + s.unit; };
      inp.onchange = changed;
    }
    body.appendChild(l);
  }
  $('settings').classList.remove('hidden');
}
function changed() { saveSettings(); applySettings(); builder.changed(); if (game.sc && game.state !== 'running') loadScenario(currentSc); }
$('set-close').onclick = () => { $('settings').classList.add('hidden'); changed(); };
// recording needs the local game server to save files, so it's only offered when running from Play.command
if (!import.meta.env.DEV) $('set-voice').classList.add('hidden');
$('set-voice').onclick = () => { $('settings').classList.add('hidden'); recorder.open(); };
$('voice-close').onclick = () => { recorder.close(); openSettings(); };
$('set-reset').onclick = () => { settings = { ...DEFAULT_SETTINGS, ...UI_DEFAULTS }; changed(); openSettings(); };


// ---------- keys -------------------------------------------------------------
const throwIt = () => {
  audio.unlock();
  if (paused || (tut.active && tut.step.noThrow)) return;
  if (game.state === 'aim') { game.throwCalled(); showPrompt(); }
  else if (game.state === 'ready') { game.start(); showPrompt(); }
  else if (game.state === 'done') retry();
};
input.on(' ', throwIt);
input.on('r', retry);
input.on('n', () => { if (game.state === 'done' && !tut.active) next(); });
input.on('escape', () => {
  if (!$('voice').classList.contains('hidden')) { recorder.close(); return openSettings(); }
  if (!$('settings').classList.contains('hidden')) return $('settings').classList.add('hidden');
  if (!$('help').classList.contains('hidden')) return $('help').classList.add('hidden');
  if (tut.active) return tut.exit();
  if ($('menu').classList.contains('hidden')) openMenu(); else if (game.sc) { $('menu').classList.add('hidden'); $('hud').classList.remove('hidden'); paused = false; }
});
const aimKey = (fn) => () => { if (game.state === 'aim') { fn(game.callAim); showPrompt(); } };
const big = () => input.shift ? 0.2 : 0.05;
// calling the shot: A / D move the broom (line), W / S move the weight spot
input.on('a', aimKey(c => { c.x = Math.max(-2.2, Math.min(2.2, c.x - big() * screenSign())); }));
input.on('d', aimKey(c => { c.x = Math.max(-2.2, Math.min(2.2, c.x + big() * screenSign())); }));
input.on('w', aimKey(c => { c.m = stepWeight(c.m, -1, input.shift); }));
input.on('s', aimKey(c => { c.m = stepWeight(c.m, +1, input.shift); }));
input.on('q', aimKey(c => { c.curlSign *= -1; }));
input.on('tab', () => { if (game.mode === 'sweep') { game.setPlayer(game.partner.id); showPrompt(); } });
// C steps down toward the ice, X steps back. No wrap-around, so a skip never lands in the
// sweeper's view (the opposite end of the sheet) by pressing C once too often.
const stepCam = d => { camMode = CAMS[Math.max(0, Math.min(CAMS.length - 1, CAMS.indexOf(camMode) + d))]; };
input.on('c', () => stepCam(1));
input.on('x', () => stepCam(-1));
input.on('p', () => { settings.showBand = !settings.showBand; saveSettings(); });
['OFF', 'HARD', 'CURL', 'STRAIGHT', 'CURL_HARD', 'STRAIGHT_HARD'].forEach((k, i) =>
  input.on(String(i + 1), () => { if (game.mode !== 'sweep' && game.state === 'running') game.playerCall(k); }));
// Follow the Caps Lock light itself rather than counting presses: macOS sends only a keydown when
// it turns on and only a keyup when it turns off, and it may already be on when the page opens.
for (const t of ['keydown', 'keyup', 'mousemove', 'mousedown'])
  window.addEventListener(t, e => { if (e.getModifierState) shotInfo = e.getModifierState('CapsLock'); });
// Shift = fast-forward, but only when pressed while a stone is already moving. Shift is also the
// "big step" key while calling the shot, so it must not carry into the throw, and it is
// cleared whenever the window loses focus (a missed keyup used to leave it stuck at 4x).
window.addEventListener('keydown', e => { if (e.key === 'Shift' && !e.repeat && game.state === 'running') ffwd = true; });
window.addEventListener('keyup', e => { if (e.key === 'Shift') ffwd = false; });
window.addEventListener('blur', () => { ffwd = false; });
document.addEventListener('visibilitychange', () => { ffwd = false; });

// ---------- camera -----------------------------------------------------------
// The straight line the stone is on: a point and its sideways drift per metre of travel. While
// calling the shot it's the line to your broom. It holds once the stone hits something or is
// almost stopped, when its heading no longer means anything.
let heldLine = null;
function stoneLine(sh) {
  if (game.state === 'aim') return (heldLine = { x: sh.x, y: sh.y, slope: (game.callAim.x - sh.x) / (T - sh.y) });
  const live = sh.active && !sh.touched && sh.vy > 0.08;
  if (live || !heldLine) heldLine = { x: sh.x, y: sh.y, slope: sh.vy > 0.01 ? sh.vx / sh.vy : 0 };
  return heldLine;
}
const tmpP = new THREE.Vector3(), tmpL = new THREE.Vector3();
function updateCamera(dt) {
  const sh = game.sim?.shooter; if (!sh) return;
  const x = sh.x, y = sh.y;
  const mode = camMode;
  if (mode !== updateCamera.mode) { updateCamera.mode = mode; updateCamera.since = 0; }
  updateCamera.since += dt;
  // the sweeper view stays on the sweeper's side of the stone (so mouse left/right never flips
  // mid-shot), rising up as the stone reaches the house
  if (mode === 'sweeper') {
    const up = Math.min(1, Math.max(0, (y - (SHEET.hogFar - 6)) / 6));
    tmpP.set(x * 0.5, 2.7 + up * 1.6, -(y - 5.4 + up * 0.6)); tmpL.set(x, 0, -(y + 9 - up * 4.5));
  }
  else if (mode === 'skip') {
    if (game.state === 'aim') {
      // follow the called weight spot up the sheet when it's a guard
      const m = game.callAim.m;
      if (m > BACK_M + 0.01) { tmpP.set(0, 5.4, -(T + 5.4)); tmpL.set(0, 0, -(T - 0.4)); } // pull back to show the back line
      else {
        const ly = Math.min(T - 1.4, T + m + 0.8);
        tmpP.set(0, 4.4 + (T - 1.4 - ly) * 0.3, -(T + 3.6)); tmpL.set(0, 0, -ly);
      }
    }
    else tmpP.set(game.shot.aimX * 0.3, 2.5, -(T + 3.4));
    const ly = Math.max(y, T - 9); if (game.state !== 'aim') tmpL.set(x * 0.5, 0, -((ly + T) / 2 - 1));
  } else if (mode === 'skip low') {
    // the skip crouched behind the house, eyes just above the stones
    const aim = game.state === 'aim';
    const ly = aim ? Math.min(T - 1.4, T + game.callAim.m) : (Math.max(y, T - 9) + T) / 2 - 1;
    tmpP.set((aim ? game.callAim.x : game.shot.aimX) * 0.3, 0.75, -(T + 3.2));
    tmpL.set(aim ? 0 : x * 0.5, 0, -ly);
  } else {
    // see the line: down on the ice, exactly on the line the stone is travelling right now, so it
    // comes straight at you. Where the target sits left or right of it is what sweeping must fix.
    const l = stoneLine(sh);
    tmpP.set(l.x + l.slope * (T + 3.2 - l.y), 0.5, -(T + 3.2)); tmpL.set(l.x, 0.1, -l.y);
  }
  // ease into a new view, then lock on: a lagging camera would show the wrong line
  const k = mode === 'see the line' && updateCamera.since > 1 ? 1 : 1 - Math.exp(-dt * (mode === 'see the line' ? 8 : 4));
  world.camPos.lerp(tmpP, k); world.camLook.lerp(tmpL, k);
  // see the line is zoomed in: the stone starts 30 m away. On a tall narrow screen, open up until
  // the width of the house fits.
  const wide = { sweeper: 45, skip: 43, 'skip low': 50, 'see the line': 36 }[mode] * Math.PI / 360;
  const fov = Math.max(mode === 'see the line' ? 34 : 55, 2 * Math.atan(Math.tan(wide) / world.camera.aspect) * 180 / Math.PI);
  if (Math.abs(world.camera.fov - fov) > 0.01) { world.camera.fov += (fov - world.camera.fov) * (1 - Math.exp(-dt * 6)); world.camera.updateProjectionMatrix(); }
  world.camera.position.copy(world.camPos); world.camera.lookAt(world.camLook);
  // keep the shadow camera on the action
  world.sun.position.set(x + 3, 14, -(y) + 4); world.sun.target.position.set(x, 0, -y);
}
// +1 when screen-right is +x (thrower-facing), −1 from the skip's end
const screenSign = () => (fromSkip() ? -1 : 1);

// ---------- figures ----------------------------------------------------------
const JACKETS = { L: 0x1fae4b, R: 0xd1202f };
function poseFigures(dt) {
  const sh = game.sim.shooter;
  const sx = sh.x, sy = sh.y;
  const running = game.state === 'running' && sh.active && sh.moving && !sh.touched;
  const speed = running ? Math.hypot(sh.vx, sh.vy) : 0;
  const party = game.state === 'done' && game.success;
  for (const s of game.sweepers) {
    const f = world.ensureSweeper(s, JACKETS[s.id]);
    const side = s.side; // +1 = +x side
    // after the shot the sweepers stop where they are
    if (game.state !== 'done' || !f.endPos) f.endPos = [sx + side * 0.78, sy + (game.state === 'ready' ? -0.6 : 0.1)];
    const pos = f.endPos;
    const th = s.angle * Math.PI / 180;
    const p = s.pressure;
    f.strokePh = (f.strokePh || 0) + dt * (2.2 + 2.8 * p) * Math.PI * 2 * (p > 0.05 ? 1 : 0);
    const st = Math.sin(f.strokePh);
    let padAt, padYaw;
    if (s.mode === 'channel') {
      padAt = [sx + st * 0.06, sy + 0.42]; padYaw = Math.PI / 2;
      if (running && s.effort > 0.02) world.paintChannel(sx, sy + 0.42, 0.2, 0.1, 0, Math.min(0.5, s.effort * 0.22));
    } else {
      // stroke axis (cos th, sin th) in sim coords; the pad is perpendicular to the stroke
      const ax = Math.cos(th), ay = Math.sin(th);
      const bx = sx + side * 0.08, by = sy + 0.42;
      const amp = 0.17 * Math.min(1, p * 1.5 + 0.2);
      padAt = [bx + ax * amp * st, by + ay * amp * st]; padYaw = th + Math.PI / 2;
      if (running && s.effort > 0.02) world.paintChannel(bx, by, 0.12, 0.22, -th, Math.min(0.5, s.effort * 0.22));
    }
    const idle = p < 0.05;
    if (idle) padAt = [pos[0] - side * 0.28, pos[1] + 0.45];
    // a stone right ahead: no room to sweep between them, so the broom comes up beside the stone
    const up = running && game.blocked;
    if (up) { padAt = [sx + side * 0.36, sy + 0.05]; padYaw = Math.PI / 2; }
    f.pose({ pos, speed, padAt, padYaw, lean: idle || up ? 0.05 : p, lift: up ? 0.3 : idle ? 0.04 : 0, dt, celebrate: party });
    f.ring.material.opacity = !s.ai && game.mode === 'sweep' ? 0.8 : 0;
  }
  // skip: holds the broom at the aim point until the stone is past the far hog line
  const k = world.skipFig;
  k.visible = !fromSkip();
  world.aimMarker.visible = game.state === 'aim' && fromSkip();
  world.weightMarker.visible = world.aimMarker.visible;
  // the label comes and goes with the call panel; up close (the low views) it would cover stones
  world.wLabel.visible = shotInfo && camMode === 'skip';
  if (world.aimMarker.visible) {
    const c = game.callAim, wn = weightName(c.m), hot = c.m > BACK_M + 0.01;
    world.aimMarker.position.set(c.x, 0, -T);
    // takeout weights sit just past the back line; draw weights are the spot itself
    world.setWeightMarker(T + (hot ? BACK_M + 0.15 : c.m), c.x, (hot ? '▲'.repeat(wn.t.ch) + ' ' : '') + wn.n, wn.sub, hot);
  }
  const ax = game.state === 'aim' ? game.callAim.x : game.shot.aimX;
  const holding = game.state === 'ready' || game.state === 'aim' || sy < SHEET.hogFar - 2;
  const bx = holding ? ax + 0.2 : Math.max(-1.9, Math.min(1.9, sx + 0.9)), by = holding ? T + 0.85 : Math.max(T - 1.5, Math.min(T + 2.2, sy + 1.6));
  const pad = holding ? [ax, T] : [bx - 0.3, by - 0.4];
  k.pose({ pos: [bx, by], speed: 0, padAt: pad, padYaw: 0, lean: holding ? 0.35 : 0.1, dt, celebrate: party, crouch: holding ? 0.12 : 0 });
}

// which recorded phrase goes with a skip call
function clipId(c) {
  const who = SWEEPERS.find(s => s.id === c.primary)?.name.toLowerCase();
  return { OFF: 'off', HARD: 'sweep', CURL: `${who}-curl`, STRAIGHT: `${who}-straight`, CURL_HARD: 'curl-hard', STRAIGHT_HARD: 'straight-hard' }[c.key];
}

// ---------- HUD ---------------------------------------------------------------
let lastCallKey = null;
const projV = new THREE.Vector3();
function hud() {
  const sh = game.sim.shooter;
  const c = game.call;
  if (c.key !== lastCallKey || game.callHistory.length !== hud.n) {
    hud.n = game.callHistory.length;
    if (game.state === 'running' && lastCallKey !== null && c.key !== lastCallKey) audio.say(c.text, clipId(c));
    lastCallKey = c.key;
    $('call-txt').className = 'c-' + c.key;
    $('call-txt').textContent = game.state === 'ready' ? '' : c.text;
    $('call-sub').textContent = game.state === 'ready' ? '' : c.sub;
    $('call').classList.remove('pop'); void $('call').offsetWidth; $('call').classList.add('pop');
  }
  if (game.state === 'aim') showPrompt();
  $('call-who').textContent = game.mode !== 'sweep' ? 'YOUR CALL' : 'SKIP';
  if (game.state === 'ready' || game.state === 'aim') $('call-txt').textContent = '';
  if (game.state === 'done' && hud.doneFor !== game.result) {
    hud.doneFor = game.result;
    const inGreen = ['green', 'clean', 'raise', 'tapback'].includes(goalType(game.sc, game.mode));
    $('call-txt').className = game.success ? 'c-CURL' : 'c-OFF';
    $('call-txt').textContent = game.success ? (inGreen ? 'IN THE GREEN!' : 'MADE IT!') : 'MISSED.';
    $('call-sub').textContent = game.success ? 'Nice sweeping' : '';
    if (game.success && inGreen) audio.say('Yes! In the green!', 'in-the-green');
  }

  const me = game.player, partner = game.partner;
  const role = s => {
    const plan = c.plan || [];
    if (!plan.find(p => p.id === s.id)) return ['OFF', ''];
    if (c.primary === s.id) return ['PRIMARY', 'pri'];
    return [c.key === 'HARD' ? 'SWEEP' : 'WEIGHT', 'sec'];
  };
  if (hud.shown !== game.mode) {
    hud.shown = game.mode;
    $('me').innerHTML = game.mode === 'sweep' ? meTemplate : `<div class="row"><span class="big">You are the skip</span></div>
      <div style="font-size:13px;line-height:1.7" id="skipcalls"></div>`;
  }
  $('me').classList.toggle('slim', game.mode === 'skip' && camMode === 'see the line');
  if (game.mode === 'sweep') {
    $('me-name').textContent = `${me.name} · ${me.label}`;
    const [rl, rc] = role(me); $('me-role').textContent = rl; $('me-role').className = 'tag ' + rc;
    $('me-p').style.width = (me.pressure * 100).toFixed(0) + '%';
    $('me-plbl').textContent = me.pressure > 0.9 ? 'CHEST OVER BROOM' : me.pressure > 0.6 ? 'HARD' : me.pressure > 0.25 ? 'FIRM' : me.pressure > 0.02 ? 'LIGHT' : '';
    $('me-s').style.width = (me.stamina * 100).toFixed(0) + '%';
    $('me-mode').textContent = me.mode === 'channel' ? 'Long-ways · channel' : `Across · ${Math.round(Math.abs(me.angle))}° ${me.angle * screenSign() > 3 ? '→' : me.angle * screenSign() < -3 ? '←' : ''}`;
    const [pl] = role(partner); $('me-partner').textContent = `${partner.name}: ${pl}`;
    const want = (c.plan || []).find(p => p.id === me.id);
    const cue = $('me-cue');
    if (game.state !== 'running') { cue.textContent = ''; }
    else if (game.blocked) { cue.textContent = 'Stone ahead — brooms up!'; cue.className = 'ok'; }
    else if (want) {
      const ws = want.angle * screenSign();
      const angOk = Math.abs(me.angle - want.angle) < 22 || me.mode === 'channel' && want.angle === 0;
      const dirTxt = want.angle === 0 ? 'straight across (mouse centre)' : `45° ${ws > 0 ? '→ mouse RIGHT' : '← mouse LEFT'}`;
      if (me.pressure > 0.45 && angOk) { cue.textContent = '✔ On the call — keep it up'; cue.className = 'ok'; }
      else { cue.textContent = 'Sweep! ' + [me.pressure > 0.45 ? '' : 'Tap W faster', angOk ? '' : dirTxt].filter(Boolean).join(' · '); cue.className = 'bad'; }
    } else { cue.textContent = me.pressure > 0.2 ? 'Off the broom! (hold S)' : '✔ Off — watching'; cue.className = me.pressure > 0.2 ? 'bad' : 'ok'; }
    drawDial(me, want);
  } else {
    const slim = camMode === 'see the line'; // keep the panel off the target
    const html = game.options().map((o, i) => `<div style="${o.key === c.key && game.state === 'running' ? 'color:#33ff99' : ''}"><b class="key">${i + 1}</b> ${o.text}${slim ? '' : ` <span style="opacity:.6">— ${o.sub}</span>`}</div>`).join('');
    if ($('skipcalls').innerHTML !== html) $('skipcalls').innerHTML = html;
  }
  const v = sh ? Math.hypot(sh.vx, sh.vy) : 0;
  $('st-v').textContent = v.toFixed(2);
  $('st-hog').textContent = game.sim.hogTime != null ? game.sim.hogTime.toFixed(2) + ' s' : game.state === 'running' && sh.y > 0 ? (game.sim.t).toFixed(1) + ' s…' : '—';
  const scored = scoredStone(game.sc, game.sim.stones);
  $('st-d').textContent = scored?.active ? Math.hypot(scored.x - game.sc.target.x, scored.y - game.sc.target.y).toFixed(2) + ' m' : '—';
  $('st-cam').textContent = camMode;
  $('keys').innerHTML = game.mode === 'sweep'
    ? '<b>W</b> tap = weight · <b>S</b> lift · <b>mouse</b> angle · <b>A</b>/<b>D</b> ±45° · <b>F</b> broom long-ways<br><b>Tab</b> switch sweeper · <b>X</b>/<b>C</b> view · <b>R</b> retry · <b>Shift</b> fast · <b>Esc</b> menu'
    : game.state === 'aim'
    ? '<b>A</b>/<b>D</b> broom · <b>W</b>/<b>S</b> weight · <b>Q</b> turn · <b>Space</b> throw<br><b>P</b> sweep range · <b>Caps Lock</b> shot details · <b>X</b>/<b>C</b> view · <b>Esc</b> menu'
    : '<b>1–6</b> calls · <b>X</b>/<b>C</b> view · <b>R</b> retry · <b>Shift</b> fast · <b>Esc</b> menu';
  // name tags over sweepers
  const names = $('names'); let html = '';
  for (const s of game.sweepers) {
    const f = world.sweeperFigs[s.id]; if (!f) continue;
    projV.copy(f.headAnchor); projV.project(world.camera);
    if (projV.z > 1) continue;
    const x = (projV.x + 1) / 2 * view.w, y = (1 - projV.y) / 2 * view.h;
    const [rl] = role(s);
    html += `<div class="${!s.ai && game.mode === 'sweep' ? 'me' : ''}" style="left:${x}px;top:${y}px">${s.name}${game.state === 'running' && rl !== 'OFF' ? ' · ' + rl : ''}</div>`;
  }
  names.innerHTML = html;
  drawMini();
}
const meTemplate = $('me').innerHTML;

function drawDial(me, want) {
  const cv = $('me-dial'); if (!cv) return; const g = cv.getContext('2d');
  g.clearRect(0, 0, 150, 90);
  const cx = 75, cy = 80, r = 62;
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.lineWidth = 2;
  g.beginPath(); g.arc(cx, cy, r, Math.PI, 0); g.stroke();
  for (const a of [-45, 0, 45]) {
    const t = (a - 90) * Math.PI / 180; g.beginPath(); g.moveTo(cx + Math.cos(t) * (r - 8), cy + Math.sin(t) * (r - 8)); g.lineTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r); g.stroke();
  }
  if (want) {
    const wa = want.angle * screenSign(); const t = (wa - 90) * Math.PI / 180;
    g.strokeStyle = 'rgba(51,255,153,.45)'; g.lineWidth = 12; g.beginPath(); g.arc(cx, cy, r - 4, t - 0.2, t + 0.2); g.stroke();
  }
  // broom pad + stroke arrow
  const a = me.angle * screenSign(); const t = (a - 90) * Math.PI / 180;
  g.strokeStyle = '#fff'; g.lineWidth = 3; g.beginPath(); g.moveTo(cx, cy); g.lineTo(cx + Math.cos(t) * (r - 12), cy + Math.sin(t) * (r - 12)); g.stroke();
  g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '10px system-ui'; g.textAlign = 'center';
  g.fillText('push ←', 22, 88); g.fillText('→ push', 128, 88); g.fillText('across', cx, 12);
}

function drawMini() {
  const cv = $('mini-c'), g = cv.getContext('2d');
  const top = SHEET.backY + 0.7, bot = SHEET.hogFar - 1.2, Wd = cv.width, Hd = cv.height;
  const s = Math.min(Wd / SHEET.width, Hd / (top - bot));
  const X = x => Wd / 2 + x * s, Y = y => (top - y) * s;
  g.fillStyle = '#dfe9f3'; g.fillRect(0, 0, Wd, Hd);
  const rc = ['#1d3fa6', '#f4f7fa', '#c4202e', '#f4f7fa'];
  SHEET.rings.forEach((rr, i) => { g.fillStyle = rc[i]; g.beginPath(); g.arc(X(0), Y(T), rr * s, 0, 7); g.fill(); });
  g.strokeStyle = '#1b2a4a'; g.lineWidth = 1;
  g.beginPath(); g.moveTo(X(0), 0); g.lineTo(X(0), Hd); g.moveTo(0, Y(T)); g.lineTo(Wd, Y(T)); g.moveTo(0, Y(SHEET.backY)); g.lineTo(Wd, Y(SHEET.backY)); g.stroke();
  g.strokeStyle = '#2a2f3d'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, Y(SHEET.hogFar)); g.lineTo(Wd, Y(SHEET.hogFar)); g.stroke();
  const dots = (arr, col, rad) => { g.fillStyle = col; for (const [x, y] of arr || []) if (y > bot - 1) { g.beginPath(); g.arc(X(x), Y(y), rad, 0, 7); g.fill(); } };
  if (bandOn()) {
    const b = game.aimBand(); g.fillStyle = 'rgba(64,200,240,.3)'; g.beginPath();
    [...b.lo, ...[...b.hi].reverse()].forEach(([x, y], i) => i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))); g.fill();
    dots(b.lo, 'rgba(0,170,220,.8)', 1.3); dots(b.hi, 'rgba(0,170,220,.8)', 1.3);
  }
  dots(game.ghost, 'rgba(110,120,140,.6)', 1.8);
  dots(game.trail, '#c8202f', 2);
  const tg = game.sc.target;
  g.fillStyle = 'rgba(17,184,100,.25)'; g.strokeStyle = '#11b864'; g.lineWidth = 2; g.beginPath(); g.arc(X(tg.x), Y(tg.y), greenR(game.sc) * s, 0, 7); g.fill(); g.stroke();
  for (const st of game.sim.stones) if (st.active) {
    g.fillStyle = '#666'; g.beginPath(); g.arc(X(st.x), Y(st.y), R * s, 0, 7); g.fill();
    g.fillStyle = st.team === 'red' ? '#d1202f' : '#f2c81c'; g.beginPath(); g.arc(X(st.x), Y(st.y), R * s * 0.6, 0, 7); g.fill();
  }
  // skip's broom
  const bxm = game.state === 'aim' ? game.callAim.x : game.shot.aimX;
  g.fillStyle = '#123a7a'; g.fillRect(X(bxm) - 5, Y(T) - 2, 10, 4);
  if (game.state === 'aim') {
    const wy = T + Math.min(game.callAim.m, BACK_M + 0.15);
    g.strokeStyle = game.callAim.m > BACK_M + 0.01 ? '#ff7a2f' : '#f2c81c'; g.lineWidth = 2;
    g.beginPath(); g.moveTo(X(-SHEET.width / 2), Y(wy)); g.lineTo(X(SHEET.width / 2), Y(wy)); g.stroke();
  }
}

// ---------- results -----------------------------------------------------------
function showResults() {
  const r = game.result, sc = game.sc; const sh = game.sim.shooter;
  const cs = game.shot.curlSign;
  const lines = [];
  const type = goalType(sc, game.mode);
  let head = r.head;
  if (!r.success && r.shooterOut && type !== 'raise') {
    const why = { boards: 'went over the side line', back: 'went through the back', hog: 'didn\'t reach the hog line (hogged)' };
    head = `Out — ${why[r.shooterOut]}`;
  }
  if (!r.success) lines.push(`To win: ${goalText(sc, game.mode)}`);
  if (type === 'takeout' && r.out.length) lines.push(`Stones removed: ${r.out.map(o => o.id === 'shooter' ? 'your shooter' : 'yellow').join(', ')}.`);
  if ((type === 'green' || type === 'clean') && !r.shooterOut) {
    const ud = Math.hypot(r.unswept.x - sc.target.x, r.unswept.y - sc.target.y);
    lines.push(`Unswept, this throw finishes <b>${(ud * 100).toFixed(0)} cm</b> away. You finished <b>${(r.dist * 100).toFixed(0)} cm</b> away.`);
  }
  if (r.rest && !r.shooterOut && !r.touched) {
    const toward = r.gainX * cs > 0;
    lines.push(`Your crew's sweeping moved it <b>${r.gainY >= 0 ? '+' : ''}${r.gainY.toFixed(2)} m</b> down the ice and <b>${Math.abs(r.gainX).toFixed(2)} m ${toward ? 'toward' : 'away from'} the curl</b>.`);
  }
  if (r.hogTime) lines.push(`Hog-to-hog: <b>${r.hogTime.toFixed(2)} s</b>.`);
  if (r.compliance != null && game.mode === 'sweep') lines.push(`You were on the skip's call <b>${Math.round(r.compliance * 100)}%</b> of the time.`);
  if (settings.teaching) lines.push('<i>Teaching mode was on — effects were exaggerated.</i>');
  if (game.mode === 'skip' && game.thrown) {
    const t = game.thrown, cm = game.callAim.m;
    lines.unshift(`You called <b>${weightName(cm).n}</b> weight; the thrower delivered ${Math.abs(t.weight - cm).toFixed(1)} m ${t.weight < cm ? 'light' : 'heavy'} and ${Math.abs((t.aimX - game.callAim.x) * 100).toFixed(0)} cm off your broom.`);
  }
  $('res-h').textContent = head;
  $('res-body').innerHTML = lines.map(l => `<div>${l}</div>`).join('');
  drawTimeline();
  document.querySelector('#results .legend').innerHTML = `<span class="sw you"></span>${game.player.name}${game.mode === 'sweep' ? ' (you)' : ''} <span class="sw prt"></span>${game.partner.name} <span class="sw cl"></span>skip calling for ${game.player.name}`;
  $('results').classList.remove('hidden');
}

function drawTimeline() {
  const cv = $('res-tl'), g = cv.getContext('2d'); const W = cv.width, H = cv.height;
  g.clearRect(0, 0, W, H);
  const tl = game.timeline; if (!tl.length) return;
  const tMax = tl[tl.length - 1].t || 1;
  const X = t => 30 + (t / tMax) * (W - 40), Y = p => H - 22 - p * (H - 40);
  const me = game.player.id;
  // shaded where the skip wanted *you* sweeping
  for (let i = 1; i < tl.length; i++) {
    const plan = game.options().find(o => o.key === tl[i].call)?.plan || [];
    if (plan.find(p => p.id === me)) { g.fillStyle = 'rgba(255,210,63,.25)'; g.fillRect(X(tl[i - 1].t), 10, X(tl[i].t) - X(tl[i - 1].t) + 1, H - 32); }
  }
  // hog line marker
  const hogPt = tl.find(p => p.y >= SHEET.hogFar);
  if (hogPt) { g.strokeStyle = '#c8202f'; g.setLineDash([4, 4]); g.beginPath(); g.moveTo(X(hogPt.t), 8); g.lineTo(X(hogPt.t), H - 20); g.stroke(); g.setLineDash([]); g.fillStyle = '#ff8a95'; g.font = '11px system-ui'; g.fillText('far hog', X(hogPt.t) + 4, 20); }
  const line = (key, col) => { g.strokeStyle = col; g.lineWidth = 2.5; g.beginPath(); tl.forEach((p, i) => (i ? g.lineTo : g.moveTo).call(g, X(p.t), Y(p[key]))); g.stroke(); };
  line('other', '#8aa0c8'); line('p', '#33ff99');
  g.fillStyle = 'rgba(255,255,255,.6)'; g.font = '11px system-ui';
  g.fillText('weight', 2, 16); g.fillText(`${tMax.toFixed(0)} s`, W - 30, H - 6); g.fillText('0', 26, H - 6);
}

// the sweep range shows only while you're calling the shot, never once the stone is thrown
const bandOn = () => game.state === 'aim' && settings.showBand !== false;

// ---------- main loop -------------------------------------------------------------
let acc = 0, last = performance.now(), fadeAcc = 0, prevEvents = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000); last = now;
  input.update(dt);
  if (!paused && game.sim) {
    let scale = settings.teaching ? settings.slowmo : 1;
    if (ffwd) scale *= 4;
    acc += dt * scale;
    const sign = screenSign();
    const pin = { pressure: input.pressure, angle: input.angle * sign, mode: input.mode };
    let n = 0;
    while (acc >= DT && n < 2400) { game.update(pin); acc -= DT; n++; }
    if (game.state !== 'running') { acc = 0; ffwd = false; }
    // hit sounds
    const ev = game.sim.events;
    for (let i = prevEvents; i < ev.length; i++) if (ev[i].type === 'hit') { audio.hit(0.8); if (TOUCH) navigator.vibrate?.(25); }
    prevEvents = ev.length;
    if (game.state === 'done' && $('results').classList.contains('hidden') && !game.shownResults && !tut.active) { game.shownResults = true; 
      // the menu or a new throw may have come up in the meantime
      const res = game.result; setTimeout(() => { if (game.result !== res) return; if (paused) game.shownResults = false; else showResults(); }, game.success ? 2800 : 700); }
    if (game.state === 'ready' || game.state === 'aim') prevEvents = 0;
    // channel slowly refreezes
    fadeAcc += dt; if (fadeAcc > 0.1) { world.fadeChannel(0.012); fadeAcc = 0; }
    world.syncStones(game.sim.stones);
    poseFigures(dt * scale || dt);
    updateCamera(dt);
    world.setPoints(world.trailPts, game.trail);
    world.setPoints(world.ghostPts, game.ghost);
    world.setBand(bandOn() ? game.aimBand() : null);
    const sh = game.sim.shooter;
    audio.update(sh && sh.active ? Math.hypot(sh.vx, sh.vy) : 0, game.state === 'running' ? game.sweepers : [], now / 1000);
    hud(); touchUpdate?.();
    tut.update(dt);
  }
  world.render();
  requestAnimationFrame(frame);
}

// the part of the window the ice is drawn in: all of it, or what the touch dock leaves free
const view = { w: innerWidth, h: innerHeight };
function resize() {
  view.w = innerWidth; view.h = innerHeight;
  if (TOUCH) {
    const d = $('dock').getBoundingClientRect(); // empty while the menu is up
    if (d.width) { if (d.width > innerWidth * 0.9) view.h = Math.round(d.top); else view.w = Math.round(d.left); }
    $('gl').style.width = view.w + 'px'; $('gl').style.height = view.h + 'px';
  }
  world.resize(view.w, view.h);
}
window.addEventListener('resize', resize);
resize();
applySettings();
buildMenu();
if (TOUCH) touchUpdate = initTouch({
  game, audio, presets: PRESETS, openMenu, throwIt,
  getCam: () => camMode, setCam: c => { camMode = c; }, setFast: on => { ffwd = on; },
  play: sc => { builder.loadPreset(sc); startScenario(builder.scenario()); },
  playBusy: () => { builder.loadPreset(randomEnd(undefined, settings)); startScenario(builder.scenario()); },
  // how far one pixel is at the tee line, so the broom keeps up with the finger
  metresPerPx: () => { const p = x => new THREE.Vector3(x, 0, -T).project(world.camera).x; return 1 / Math.max(20, Math.abs(p(0.5) - p(-0.5)) / 2 * view.w); },
});
// a drill saved in the browser may be an older version of itself: load the current one
const savedDrill = PRESETS.find(p => p.id === builder.s.preset?.id);
if (savedDrill) builder.loadPreset(savedDrill); else builder.changed();
loadScenario(builder.scenario());
paused = true;
// render a pretty backdrop behind the menu
world.syncStones(game.sim.stones); poseFigures(0.016); world.camPos.set(3.5, 2.2, -(T - 7)); world.camLook.set(0, 0, -T);
world.camera.position.copy(world.camPos); world.camera.lookAt(world.camLook);
requestAnimationFrame(frame);
window.__game = game; // debug handle

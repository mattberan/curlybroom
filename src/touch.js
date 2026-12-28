// Phones and tablets: Skip mode played by touch. Drag on the ice to set the broom (sideways) and
// the weight (up / down); everything else is a button in a dock that sits beside the ice, never
// on top of it.
import { TAKEOUTS, MIN_M, BACK_M, weightName } from './game.js';

export const isTouch = () => /[?&]touch=1/.test(location.search) ||
  (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches);

// Weight along a drag: metres on the ice up to the back line, then one takeout per STEP beyond it.
const STEP = 0.45;
export function dragToWeight(v) {
  if (v <= BACK_M + STEP / 2) return Math.max(MIN_M, Math.min(BACK_M, Math.round(v / 0.05) * 0.05));
  return TAKEOUTS[Math.min(TAKEOUTS.length, Math.round((v - BACK_M) / STEP)) - 1].m;
}
export function weightToDrag(m) {
  const i = TAKEOUTS.findIndex(t => Math.abs(t.m - m) < 0.01);
  return i < 0 ? m : BACK_M + STEP * (i + 1);
}
const V_MAX = BACK_M + STEP * TAKEOUTS.length;
const M_PER_PX = 0.012; // up / down drag

const VIEWS = [['skip', 'High'], ['skip low', 'Low'], ['see the line', 'Line']];

// api: { game, audio, presets, getCam, setCam, setFast, throwIt, play(sc), playBusy(), openMenu, metresPerPx() }
export function initTouch(api) {
  const $ = id => document.getElementById(id), { game } = api;
  document.body.classList.add('touch');
  $('opt-mode').querySelector('[data-v=skip]').click();

  // ---- menu: a plain list of shots; the shot builder is a second screen
  const list = $('t-list');
  const add = (sc, go) => {
    const b = document.createElement('button'); b.className = 't-shot';
    b.innerHTML = '<b></b><span></span>'; b.children[0].textContent = sc.title; b.children[1].textContent = sc.group;
    b.onclick = go; list.appendChild(b);
  };
  for (const sc of api.presets) add(sc, () => api.play(sc));
  add({ title: 'Busy End', group: 'Random' }, api.playBusy);
  const showBuilder = on => { $('menu').classList.toggle('building', on); $('t-build').textContent = on ? 'Back to the shots' : 'Build your own shot'; $('menu').querySelector('.card').scrollTop = 0; };
  $('t-build').onclick = () => showBuilder(!$('menu').classList.contains('building'));

  for (const el of [...$('b-placing').children, $('menu').querySelector('.bhint')]) el.innerHTML = el.innerHTML.replace('Click', 'Tap');

  // ---- dock
  const views = $('t-views');
  for (const [cam, name] of VIEWS) { const b = document.createElement('button'); b.textContent = name; b.dataset.v = cam; b.onclick = () => api.setCam(cam); views.appendChild(b); }
  const calls = $('t-calls'), callBtns = {};
  for (const k of ['OFF', 'HARD', 'CURL', 'STRAIGHT', 'CURL_HARD', 'STRAIGHT_HARD']) {
    const b = callBtns[k] = document.createElement('button'); b.className = 'k-' + k; b.innerHTML = '<b></b><span></span>';
    // on press, not on release: calls are about timing
    b.addEventListener('pointerdown', e => { e.preventDefault(); if (game.state === 'running') game.playerCall(k); });
    calls.appendChild(b);
  }
  $('t-throw').onclick = api.throwIt;
  $('t-turn').onclick = () => { if (game.state === 'aim') game.callAim.curlSign *= -1; };
  $('t-menu').onclick = api.openMenu;
  $('scn').onclick = () => $('scn').classList.toggle('open');
  let fast = false;
  const setFast = on => { fast = on; api.setFast(on); };
  $('t-fast').onclick = () => setFast(!fast);

  // ---- drag on the ice
  const cv = $('gl'); let drag = null;
  cv.addEventListener('pointerdown', e => {
    if (game.state !== 'aim' || drag) return;
    drag = { id: e.pointerId, x: e.clientX, y: e.clientY, cx: game.callAim.x, v: weightToDrag(game.callAim.m), axis: null, mpp: api.metresPerPx() };
    cv.setPointerCapture(e.pointerId);
  });
  cv.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id || game.state !== 'aim') return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    // one thing at a time, so setting the weight doesn't nudge the broom
    if (!drag.axis) { if (Math.hypot(dx, dy) < 8) return; drag.axis = Math.abs(dx) > Math.abs(dy) ? 'line' : 'weight'; }
    // from the skip's end screen-right is −x, and down the screen is further down the sheet
    if (drag.axis === 'line') game.callAim.x = Math.max(-2.2, Math.min(2.2, Math.round((drag.cx - dx * drag.mpp) * 100) / 100));
    else game.callAim.m = dragToWeight(Math.min(V_MAX, drag.v + dy * M_PER_PX));
  });
  const end = e => { if (drag && e.pointerId === drag.id) drag = null; };
  cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', end);

  // ---- phones: sound needs a touch to start (and again after a call or app switch), and the
  // screen should not dim while you watch a 25 second throw
  const wake = () => api.audio.unlock();
  for (const t of ['touchend', 'click']) document.addEventListener(t, wake);
  let lock = null;
  const keepAwake = async () => { try { if (!lock || lock.released) lock = await navigator.wakeLock?.request('screen'); } catch { /* not allowed: fine */ } };
  document.addEventListener('visibilitychange', () => { if (!document.hidden) keepAwake(); });
  document.addEventListener('click', keepAwake);
  document.addEventListener('contextmenu', e => { if (e.target.closest('#dock, #gl')) e.preventDefault(); });

  // called every frame
  const set = (el, txt) => { if (el.textContent !== txt) el.textContent = txt; };
  return function update() {
    const st = game.state, dock = $('dock');
    if (dock.dataset.state !== st) { dock.dataset.state = st; if (st !== 'running') setFast(false); if (st === 'aim') $('scn').classList.remove('open'); }
    views.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === api.getCam()));
    $('t-fast').classList.toggle('on', fast);
    if (st === 'aim') {
      const c = game.callAim, w = weightName(c.m), cm = Math.round(Math.abs(c.x) * 100);
      set($('t-weight'), w.n); set($('t-dist'), w.sub);
      set($('t-line'), cm ? `Broom ${cm} cm ${c.x < 0 ? 'right' : 'left'}` : 'Broom on centre');
      set($('t-turn'), c.curlSign < 0 ? 'Curls right' : 'Curls left');
    } else for (const o of game.options()) {
      const b = callBtns[o.key], who = o.primary && game.sweepers.find(s => s.id === o.primary).name;
      set(b.children[0], { OFF: 'Off', HARD: 'Sweep', CURL: 'Curl', STRAIGHT: 'Straight', CURL_HARD: 'Curl hard', STRAIGHT_HARD: 'Straight hard' }[o.key]);
      set(b.children[1], { OFF: 'nobody', HARD: 'both' }[o.key] || (o.key.endsWith('HARD') ? `${who} leads` : who));
      b.classList.toggle('on', st === 'running' && game.call.key === o.key);
    }
  };
}

// The rink, modelled on a real six-sheet club: cream walls, glulam beams, white ducts, houses that
// alternate blue and red, scoreboards and flags at the far end, a lounge window behind the thrower.
// You play on sheet 4. The mural and banners are CurlyBroom's own: no real club or sponsor marks.
import * as THREE from 'three';
import { SHEET } from '../physics.js';
import { iceTexture, graniteTexture, SHEET_LEN } from './textures.js';

const PITCH = SHEET.width, SHEETS = [-3, -2, -1, 0, 1, 2]; // sheets 1..6, ours is 0
const X0 = -19.9, X1 = 14.7;                     // side walls
const Y0 = -15.2, Y1 = 35.2;                     // lounge end, scoreboard end (sim y)
const H = 7.6;                                   // wall height
const MID_X = (X0 + X1) / 2, MID_Y = (Y0 + Y1) / 2, WIDE = X1 - X0, LONG = Y1 - Y0;
const CREAM = 0xeee8da, BLUE = '#2343a6', RED = '#c22a39';

function paint(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const FONT = 'ui-rounded, "SF Pro Rounded", system-ui, sans-serif';

const scoreboard = n => paint(768, 256, (g, w) => {
  g.fillStyle = '#7d7a80'; g.strokeStyle = '#222'; g.lineWidth = 5;
  g.beginPath(); g.ellipse(w / 2, 70, 120, 64, 0, Math.PI, 0); g.fill(); g.stroke();
  g.fillRect(3, 68, w - 6, 184); g.strokeRect(3, 68, w - 6, 184);
  g.fillStyle = '#17171a'; g.fillRect(3, 126, w - 6, 66);
  g.fillStyle = '#fff'; g.beginPath(); g.arc(w / 2, 40, 26, 0, 7); g.fill();
  g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillStyle = '#17171a'; g.font = `900 38px ${FONT}`; g.fillText(n, w / 2, 42);
  g.fillStyle = '#fff'; g.font = `800 40px ${FONT}`;
  ['H', ...Array.from({ length: 13 }, (_, i) => i + 1)].forEach((t, i) => g.fillText(t, 92 + i * 49, 161, 44));
  for (const [y, col] of [[98, '#d1202f'], [222, '#f2c81c']]) { g.fillStyle = col; g.beginPath(); g.ellipse(42, y, 28, 13, 0, 0, 7); g.fill(); g.fillRect(34, y - 22, 24, 7); }
});

const canada = () => paint(256, 128, g => {
  g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128); g.fillStyle = '#d52b1e'; g.fillRect(0, 0, 64, 128); g.fillRect(192, 0, 64, 128);
  const half = [[0, -50], [9, -32], [20, -38], [15, -10], [29, -24], [32, -15], [48, -17], [42, -2], [48, 3], [24, 22], [27, 32], [3, 28], [3, 50]];
  g.beginPath(); for (const [x, y] of half) g.lineTo(128 + x, 64 + y); for (const [x, y] of [...half].reverse()) g.lineTo(128 - x, 64 + y); g.fill();
});
const scotland = () => paint(256, 160, g => {
  g.fillStyle = '#1c4aa8'; g.fillRect(0, 0, 256, 160); g.strokeStyle = '#fff'; g.lineWidth = 32;
  g.beginPath(); g.moveTo(0, 0); g.lineTo(256, 160); g.moveTo(256, 0); g.lineTo(0, 160); g.stroke();
});

const mural = () => paint(1024, 1024, g => {
  g.textAlign = 'center'; g.textBaseline = 'middle';
  // a word on a curved ribbon; up: +1 arches up, −1 hangs down
  const ribbon = (text, cy, up) => {
    const R = 900, a = 0.36, oy = cy + up * R;
    g.strokeStyle = RED; g.lineWidth = 130; g.beginPath(); const mid = -up * Math.PI / 2; g.arc(512, oy, R, mid - a, mid + a); g.stroke();
    g.fillStyle = '#fff'; g.font = `900 92px ${FONT}`;
    const step = 0.082; [...text].forEach((ch, i) => { const t = (i - (text.length - 1) / 2) * step; g.save(); g.translate(512 + Math.sin(t) * R, oy - up * Math.cos(t) * R); g.rotate(up * t); g.fillText(ch, 0, 4); g.restore(); });
  };
  ribbon('SWEEPING', 130, 1); ribbon('CENTER', 890, -1);
  // stone with crossed brooms
  g.lineCap = 'round';
  for (const s of [-1, 1]) {
    g.strokeStyle = RED; g.lineWidth = 16; g.beginPath(); g.moveTo(512 - s * 150, 425); g.lineTo(512 + s * 135, 235); g.stroke();
    g.save(); g.translate(512 - s * 160, 432); g.rotate(-s * 0.6); g.fillStyle = BLUE; g.fillRect(-52, -14, 104, 30); g.restore();
  }
  g.fillStyle = BLUE; g.beginPath(); g.ellipse(512, 370, 118, 58, 0, 0, 7); g.fill();
  g.fillRect(482, 285, 28, 40); g.beginPath(); g.roundRect(482, 270, 104, 28, 14); g.fill();
  g.fillStyle = '#eee8da'; g.fillRect(400, 362, 224, 12);
  g.fillStyle = BLUE; g.font = `italic 900 178px ${FONT}`; g.save(); g.translate(512, 590); g.rotate(-0.07); g.fillText('CurlyBroom', 0, 0, 990); g.restore();
  g.fillStyle = RED; g.font = `800 50px ${FONT}`; g.fillText('★  SWEEP  ·  CALL  ·  REPEAT  ★', 512, 745, 760);
});

const banners = n => paint(n * 80, 150, g => {
  for (let i = 0; i < n; i++) {
    const x = i * 80 + 4;
    g.fillStyle = RED; g.fillRect(x, 0, 72, 150); g.fillStyle = '#fbfaf7'; g.fillRect(x + 4, 4, 64, 142);
    g.fillStyle = BLUE; g.beginPath(); g.ellipse(x + 36, 22, 14, 7, 0, 0, 7); g.fill(); g.fillRect(x + 31, 11, 14, 4);
    g.fillStyle = RED; g.fillRect(x + 12, 38, 48, 7); g.fillStyle = '#555'; for (let k = 0; k < 6; k++) g.fillRect(x + 14 + (k * 7 + i * 3) % 9, 56 + k * 12, 34, 4);
    g.fillStyle = BLUE; g.fillRect(x + 10, 132, 52, 6);
  }
});

// the lounge seen through the glass: dark room, lamps, screens, a long bar and benches
const lounge = () => paint(2048, 320, (g, w, h) => {
  const bg = g.createLinearGradient(0, 0, 0, h); bg.addColorStop(0, '#3a322b'); bg.addColorStop(0.45, '#2a2724'); bg.addColorStop(1, '#1b1b1d'); g.fillStyle = bg; g.fillRect(0, 0, w, h);
  g.fillStyle = '#5b3d26'; for (let i = 0; i < 9; i++) g.fillRect(0, 6 + i * 9, w, 3);
  g.fillStyle = '#5e4334'; g.fillRect(1250, 95, 560, 90);
  g.fillStyle = '#8c8573'; for (let i = 0; i < 6; i++) g.fillRect(180 + i * 300, 218, 270, 56);
  g.fillStyle = '#b98a53'; g.fillRect(420, 204, 1400, 11);
  for (const x of [150, 760, 1420, 1900]) { g.fillStyle = '#0c0c0e'; g.fillRect(x - 5, 110, 100, 60); const s = g.createLinearGradient(x, 0, x + 90, 60); s.addColorStop(0, '#2f7de0'); s.addColorStop(1, '#58c08a'); g.fillStyle = s; g.fillRect(x, 115, 90, 50); }
  for (let i = 0; i < 26; i++) { const x = 40 + i * 79, y = 64 + (i % 3) * 9; const l = g.createRadialGradient(x, y, 0, x, y, 26); l.addColorStop(0, 'rgba(255,232,185,.95)'); l.addColorStop(0.2, 'rgba(255,214,150,.45)'); l.addColorStop(1, 'rgba(255,214,150,0)'); g.fillStyle = l; g.fillRect(x - 26, y - 26, 52, 52); }
  g.fillStyle = 'rgba(210,225,235,.07)'; g.beginPath(); g.moveTo(300, 0); g.lineTo(900, 0); g.lineTo(600, h); g.lineTo(0, h); g.fill();
  g.fillStyle = '#77746c'; for (let i = 0; i <= 12; i++) g.fillRect(i * (w - 5) / 12, 0, 4, h);
});

const wood = () => paint(512, 256, (g, w, h) => {
  g.fillStyle = '#b87a40'; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) { const y = (i * 97) % h; g.fillStyle = i % 3 ? 'rgba(112,64,24,.14)' : 'rgba(236,182,116,.16)'; g.fillRect((i * 211) % w - 60, y, 90 + (i * 53) % 200, 1.5); }
  g.fillStyle = 'rgba(80,42,14,.35)'; for (let y = 0; y < h; y += 32) g.fillRect(0, y, w, 1.5);
});

export function buildArena(scene, renderer) {
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.9, ...o });
  const flat = map => new THREE.MeshBasicMaterial({ map });
  const add = (geo, mat, x, h, y, ry = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, h, -y); m.rotation.y = ry; scene.add(m); return m; };
  const plane = (w, h) => new THREE.PlaneGeometry(w, h), box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
  const iceMid = (SHEET.endY + SHEET.startY) / 2;
  const TO_THROWER = 0, TO_SKIP = Math.PI; // which way a sign on an end wall faces

  // ---- ice: ours has the full finish, the neighbours share two plain ones
  const blueTex = iceTexture(renderer), redTex = iceTexture(renderer, true), sheetGeo = plane(PITCH, SHEET_LEN);
  const mine = new THREE.MeshPhysicalMaterial({ map: blueTex, roughness: 0.4, clearcoat: 0.3, clearcoatRoughness: 0.12 });
  const others = [blueTex, redTex].map(map => new THREE.MeshStandardMaterial({ map, roughness: 0.4 }));
  for (const i of SHEETS) {
    const m = add(sheetGeo, i === 0 ? mine : others[Math.abs(i) % 2], i * PITCH, 0, iceMid); m.rotation.x = -Math.PI / 2; m.receiveShadow = true;
  }
  // carpeted walkway all round, the foam edge of the ice, and the divider left of our sheet
  const carpet = add(plane(WIDE, LONG), std(0x5d5a5e), MID_X, -0.02, MID_Y); carpet.rotation.x = -Math.PI / 2;
  const foam = std(0x2b2b2f), iceW = PITCH * 6, iceX = -PITCH / 2;
  for (const y of [SHEET.startY - 0.1, SHEET.endY + 0.1]) add(box(iceW + 0.4, 0.1, 0.2), foam, iceX, 0.05, y);
  for (const x of [iceX - iceW / 2 - 0.1, iceX + iceW / 2 + 0.1, -PITCH / 2]) add(box(0.14, 0.08, SHEET_LEN), foam, x, 0.04, iceMid);

  // ---- walls and ceiling
  const wall = std(CREAM), trim = std(0x6b686a), white = std(0xf6f6f4, { roughness: 0.5 });
  add(plane(WIDE, H), wall, MID_X, H / 2, Y1, TO_THROWER); add(plane(WIDE, H), wall, MID_X, H / 2, Y0, TO_SKIP);
  add(plane(LONG, H), wall, X0, H / 2, MID_Y, Math.PI / 2); add(plane(LONG, H), wall, X1, H / 2, MID_Y, -Math.PI / 2);
  for (const y of [Y0 + 0.03, Y1 - 0.03]) add(box(WIDE, 0.16, 0.05), trim, MID_X, 0.08, y);
  for (const x of [X0 + 0.03, X1 - 0.03]) add(box(0.05, 0.16, LONG), trim, x, 0.08, MID_Y);
  const woodTex = wood(); woodTex.wrapS = woodTex.wrapT = THREE.RepeatWrapping; woodTex.repeat.set(6, 1);
  // lit from below by the ice: pale undersides, darker faces
  const face = std(0xe0bd98, { map: woodTex, roughness: 0.65, emissive: 0x3a2411 }), under = std(0xffffff, { map: woodTex, roughness: 0.65, emissive: 0x6b4a28 });
  const glulam = [face, face, face, under, face, face];
  const deck = add(plane(WIDE, LONG), std(0xb9b4a8), MID_X, H, MID_Y); deck.rotation.x = Math.PI / 2;
  const N = 16, beams = new THREE.InstancedMesh(box(WIDE, 0.85, 0.3), glulam, N), M = new THREE.Matrix4();
  for (let i = 0; i < N; i++) beams.setMatrixAt(i, M.makeTranslation(MID_X, H - 0.45, -(Y0 + (i + 0.5) * LONG / N)));
  beams.frustumCulled = false; scene.add(beams);
  // ducts round the edge, and light strips between the beams (their reflections sell the ice)
  const long = new THREE.CylinderGeometry(0.42, 0.42, LONG - 1, 20), across = new THREE.CylinderGeometry(0.42, 0.42, WIDE - 1, 20);
  for (const x of [X0 + 0.8, X1 - 0.8]) add(long, white, x, 6.1, MID_Y).rotation.x = Math.PI / 2;
  for (const y of [Y0 + 0.8, Y1 - 0.8]) add(across, white, MID_X, 6.1, y).rotation.z = Math.PI / 2;
  const glow = new THREE.MeshBasicMaterial({ color: 0xffffff }), strips = new THREE.InstancedMesh(box(1.6, 0.05, 0.14), glow, 6 * 9);
  let k = 0; for (const i of SHEETS) for (let j = 0; j < 9; j++) strips.setMatrixAt(k++, M.makeTranslation(i * PITCH, H - 0.75, -(Y0 + (2 * j + 1) * LONG / 18)));
  strips.frustumCulled = false; scene.add(strips);

  // ---- scoreboard end
  const e = Y1 - 0.04, clear = map => std(0xffffff, { map, transparent: true });
  SHEETS.forEach((s, i) => add(plane(3.3, 1.1), clear(scoreboard(i + 1)), s * PITCH, 1.7, e));
  add(plane(3.3, 3.3), clear(mural()), -2.5, 3.9, e - 0.01);
  add(plane(1.7, 0.95), std(0xffffff, { map: canada() }), 1.9, 4.3, e);
  add(plane(1.5, 0.95), std(0xffffff, { map: scotland() }), 5.4, 4.3, e);
  for (const [x, col] of [[-2.4, 0x2350b0], [2.5, 0x85817a], [7.6, 0x85817a]]) add(box(0.45, 0.85, 0.4), std(col), x, 0.43, Y1 - 0.45);
  for (const x of [-7.4, 8.9]) { add(box(1.7, 0.05, 0.6), white, x, 0.78, Y1 - 0.6); for (const d of [-0.75, 0.75]) add(box(0.05, 0.78, 0.5), trim, x + d, 0.39, Y1 - 0.6); }

  // ---- lounge end: the big window, and the stones waiting behind the hacks
  add(plane(27, 3.9), flat(lounge()), -1.5, 3.25, Y0 + 0.05, TO_SKIP);
  add(box(27.4, 0.12, 0.3), white, -1.5, 1.26, Y0 + 0.12);
  const prof = [[0, 0], [0.075, 0.012], [0.14, 0.035], [0.145, 0.06], [0.12, 0.1], [0, 0.114]].map(p => new THREE.Vector2(...p));
  const spots = { red: [], yellow: [] };
  for (const s of SHEETS) for (let j = 0; j < 8; j++) for (const [team, x] of [['yellow', -1.75], ['red', 0.65]])
    spots[team].push([s * PITCH + x + (j % 4) * 0.36, SHEET.startY + 0.35 + Math.floor(j / 4) * 0.36]);
  const all = [...spots.red, ...spots.yellow];
  const inst = (geo, mat, list, h) => { const im = new THREE.InstancedMesh(geo, mat, list.length); list.forEach(([x, y], i) => im.setMatrixAt(i, M.makeTranslation(x, h, -y))); im.frustumCulled = false; scene.add(im); };
  inst(new THREE.LatheGeometry(prof, 20), std(0xffffff, { map: graniteTexture(), roughness: 0.4 }), all, 0);
  for (const [team, col] of [['red', 0xd1202f], ['yellow', 0xf2c81c]]) {
    const mat = std(col, { roughness: 0.4 });
    inst(new THREE.CylinderGeometry(0.085, 0.09, 0.012, 16), mat, spots[team], 0.117); inst(box(0.035, 0.035, 0.17), mat, spots[team], 0.162);
  }

  // ---- side walls: club banners, a clock and tall windows
  const n = 18; add(plane(n * 0.8, 1.5), std(0xffffff, { map: banners(n) }), X1 - 0.04, 4.5, 13, -Math.PI / 2);
  const dark = new THREE.MeshStandardMaterial({ color: 0x3c4650, roughness: 0.15 });
  for (const y of [4, 15, 21, 27]) add(plane(y === 4 ? 2 : 0.9, 2.5), dark, X1 - 0.03, 2, y, -Math.PI / 2);
  add(new THREE.CircleGeometry(0.3, 32), trim, X1 - 0.04, 3.1, 9, -Math.PI / 2); add(new THREE.CircleGeometry(0.26, 32), white, X1 - 0.05, 3.1, 9, -Math.PI / 2);
  add(plane(9, 3), new THREE.MeshBasicMaterial({ color: 0x7fb4dc }), X0 + 0.03, 3.2, -6, Math.PI / 2);
  for (let i = 0; i <= 6; i++) add(box(0.08, 3, 0.1), trim, X0 + 0.06, 3.2, -10.5 + i * 1.5);
}

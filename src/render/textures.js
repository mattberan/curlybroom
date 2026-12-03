import * as THREE from 'three';
import { SHEET } from '../physics.js';

export const PPM = 64; // ice texture pixels per metre
export const SHEET_LEN = SHEET.endY - SHEET.startY;

function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// Paint the sheet in sim coordinates (x lateral, y down-sheet) onto a canvas.
export function iceCanvas({ logos = true } = {}) {
  const W = Math.round(SHEET.width * PPM), H = Math.round(SHEET_LEN * PPM);
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const X = x => (x + SHEET.width / 2) * PPM, Y = y => (SHEET.endY - y) * PPM;

  // base ice: very slightly blue-white with subtle mottling
  g.fillStyle = '#e9f1f7'; g.fillRect(0, 0, W, H);
  const r = rng(7);
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(${180 + r() * 40},${200 + r() * 30},${225 + r() * 30},${0.05 + r() * 0.06})`;
    const s = 6 + r() * 40; g.beginPath(); g.ellipse(r() * W, r() * H, s, s * (0.4 + r()), r() * 3, 0, 7); g.fill();
  }
  // skate-free scratches from previous ends (very faint)
  g.strokeStyle = 'rgba(255,255,255,0.18)'; g.lineWidth = 1;
  for (let i = 0; i < 260; i++) { const x = r() * W, y = r() * H; g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 30, y + (r() - 0.5) * 120); g.stroke(); }

  const house = (ty) => {
    const rings = [[SHEET.rings[0], '#1f4fb8'], [SHEET.rings[1], '#f4f7fa'], [SHEET.rings[2], '#c8202f'], [SHEET.rings[3], '#f4f7fa']];
    for (const [rad, col] of rings) { g.fillStyle = col; g.globalAlpha = 0.92; g.beginPath(); g.arc(X(0), Y(ty), rad * PPM, 0, 7); g.fill(); }
    g.globalAlpha = 1;
  };
  house(SHEET.teeY); house(SHEET.nearTee);

  // logos between the hog lines (our own, generic)
  if (logos) {
    g.save(); g.globalAlpha = 0.16; g.fillStyle = '#123a7a';
    g.font = `900 ${Math.round(0.55 * PPM)}px system-ui, sans-serif`; g.textAlign = 'center';
    for (const y of [5, 11, 17]) { g.save(); g.translate(X(0), Y(y)); g.fillText('HURRY HARD', 0, 0); g.restore(); }
    g.restore();
  }

  const line = (y, w, col) => { g.fillStyle = col; g.fillRect(0, Y(y) - (w * PPM) / 2, W, w * PPM); };
  line(SHEET.teeY, 0.013, '#1b2a4a'); line(SHEET.nearTee, 0.013, '#1b2a4a');
  line(SHEET.backY, 0.013, '#1b2a4a'); line(SHEET.nearBack, 0.013, '#1b2a4a');
  line(SHEET.hogFar, 0.102, '#c8202f'); line(0, 0.102, '#c8202f');
  // centre line between hacks
  g.fillStyle = '#1b2a4a'; g.fillRect(X(0) - 0.006 * PPM, Y(SHEET.endY - 1.2), 0.013 * PPM, (SHEET.endY - 1.2 - (SHEET.startY + 1.2)) * PPM);
  // hacks
  g.fillStyle = '#222'; for (const hy of [SHEET.hackY, SHEET.teeY + 3.658]) for (const hx of [-0.09, 0.09]) g.fillRect(X(hx) - 6, Y(hy) - 9, 12, 18);

  // pebble: thousands of tiny bright droplets
  for (let i = 0; i < 60000; i++) {
    g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.35})`; g.fillRect(r() * W, r() * H, 1.3, 1.3);
  }
  return c;
}

export function iceTexture(renderer) {
  const t = new THREE.CanvasTexture(iceCanvas());
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  return t;
}

export function graniteTexture(seed = 3) {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const g = c.getContext('2d'); const r = rng(seed);
  g.fillStyle = '#7d7f82'; g.fillRect(0, 0, 512, 128);
  for (let i = 0; i < 9000; i++) {
    const v = 60 + r() * 150; const a = 0.25 + r() * 0.6;
    g.fillStyle = r() < 0.08 ? `rgba(150,110,100,${a})` : `rgba(${v},${v},${v + 4},${a})`;
    const s = 0.6 + r() * 2.8; g.fillRect(r() * 512, r() * 128, s, s);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping;
  return t;
}

export function dotTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(32, 32, 0, 32, 32, 30);
  grd.addColorStop(0, 'rgba(255,255,255,1)'); grd.addColorStop(0.6, 'rgba(255,255,255,0.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd; g.beginPath(); g.arc(32, 32, 30, 0, 7); g.fill();
  return new THREE.CanvasTexture(c);
}

export function bannerTexture(text, bg = '#0f2a66', fg = '#fff') {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 128;
  const g = c.getContext('2d'); g.fillStyle = bg; g.fillRect(0, 0, 1024, 128);
  g.fillStyle = fg; g.font = '900 72px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, 512, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

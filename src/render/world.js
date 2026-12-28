import * as THREE from 'three';
const BAND_N = 160;
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SHEET } from '../physics.js';
import { Figure } from './simplefigure.js';
import { iceTexture, graniteTexture, dotTexture, bannerTexture, SHEET_LEN } from './textures.js';

// sim (x, y) -> world (x, 0, -y)
export const W = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const R = SHEET.stoneR;
const TEAM = { red: 0xd1202f, yellow: 0xf2c81c };

export class World {
  constructor(canvas, lite = false) { // lite: phones and tablets
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(lite ? 1.75 : 2, window.devicePixelRatio));
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 0.92;
    const scene = this.scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b1530);
    scene.fog = new THREE.Fog(0x0b1530, 40, 95);
    const pm = new THREE.PMREMGenerator(r);
    scene.environment = pm.fromScene(new RoomEnvironment(), 0.04).texture;

    this.camera = new THREE.PerspectiveCamera(55, 1, 0.05, 200);
    this.camPos = new THREE.Vector3(0, 1.8, 4); this.camLook = new THREE.Vector3(0, 0, -10);

    scene.add(new THREE.HemisphereLight(0xdde8ff, 0x1a2440, 0.7));
    const sun = this.sun = new THREE.DirectionalLight(0xffffff, 1.6);
    sun.position.set(3, 14, 4); sun.castShadow = true;
    sun.shadow.mapSize.setScalar(lite ? 1024 : 2048);
    const sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 6; sc.bottom = -6; sc.near = 1; sc.far = 40;
    sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target);

    this.buildArena();
    this.stoneMeshes = new Map();
    this.granite = graniteTexture();
    this.sweeperFigs = {};
    this.dotTex = dotTexture();
    this.buildOverlays();
    this.skipFig = new Figure(scene, { jacket: 0x1d3f8f, padColor: 0x1d3f8f });
  }

  buildArena() {
    const scene = this.scene;
    const mid = (SHEET.endY + SHEET.startY) / 2;
    const iceTex = iceTexture(this.renderer);
    const iceMat = new THREE.MeshPhysicalMaterial({
      map: iceTex, roughness: 0.18, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06,
      envMapIntensity: 0.6,
    });
    const geo = new THREE.PlaneGeometry(SHEET.width, SHEET_LEN);
    for (const off of [0, -5.0, 5.0]) {
      const m = new THREE.Mesh(geo, off === 0 ? iceMat : iceMat.clone());
      m.rotation.x = -Math.PI / 2; m.position.set(off, 0, -mid); m.receiveShadow = true;
      scene.add(m);
      // dividers / bumpers
      for (const sx of [-1, 1]) {
        const b = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.09, SHEET_LEN),
          new THREE.MeshStandardMaterial({ color: 0x141a26, roughness: 0.7 }));
        b.position.set(off + sx * (SHEET.width / 2 + 0.06), 0.045, -mid); b.castShadow = b.receiveShadow = true;
        scene.add(b);
      }
    }
    // floor beyond the sheets
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 120), new THREE.MeshStandardMaterial({ color: 0x0d1424, roughness: 0.9 }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, -0.01, -mid); scene.add(floor);
    // end walls with banners
    for (const [z, txt] of [[-(SHEET.endY + 0.3), 'CURLYBROOM  •  SWEEP TRAINING CENTRE'], [-(SHEET.startY - 0.3), 'CURLYBROOM']]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(18, 1.2, 0.2), new THREE.MeshStandardMaterial({ color: 0x0f2a66, roughness: 0.6 }));
      wall.position.set(0, 0.6, z); scene.add(wall);
      const ban = new THREE.Mesh(new THREE.PlaneGeometry(9, 1.1), new THREE.MeshBasicMaterial({ map: bannerTexture(txt) }));
      ban.position.set(0, 0.6, z + (z < 0 && z < -20 ? 0.11 : -0.11)); if (z > -20) ban.rotation.y = Math.PI; scene.add(ban);
      const glass = new THREE.Mesh(new THREE.PlaneGeometry(18, 2.2), new THREE.MeshPhysicalMaterial({ color: 0x88aacc, transparent: true, opacity: 0.08, roughness: 0.05 }));
      glass.position.set(0, 2.3, z); if (z > -20) glass.rotation.y = Math.PI; scene.add(glass);
    }
    // side walls + stands silhouette
    for (const sx of [-1, 1]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1.1, 50), new THREE.MeshStandardMaterial({ color: 0x0f2a66, roughness: 0.6 }));
      wall.position.set(sx * 8.2, 0.55, -mid); scene.add(wall);
      const stands = new THREE.Mesh(new THREE.BoxGeometry(6, 5, 50), new THREE.MeshStandardMaterial({ color: 0x0a1020, roughness: 1 }));
      stands.position.set(sx * 11.5, 1.5, -mid); stands.rotation.z = sx * 0.55; scene.add(stands);
    }
    // ceiling light rows (emissive panels) — the reflections sell the ice
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (let z = SHEET.startY; z < SHEET.endY; z += 4.5)
      for (const x of [-5, 0, 5]) {
        const p = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.45), lightMat);
        p.rotation.x = Math.PI / 2; p.position.set(x, 9, -z); scene.add(p);
      }
    const fill = new THREE.PointLight(0xffffff, 40, 30, 1.6); fill.position.set(0, 7, -SHEET.teeY); scene.add(fill);
    const fill2 = new THREE.PointLight(0xffffff, 30, 30, 1.6); fill2.position.set(0, 7, -8); scene.add(fill2);
  }

  buildOverlays() {
    const scene = this.scene;
    // swept-ice "water channel" overlay, painted every frame
    const c = this.chanCanvas = document.createElement('canvas');
    this.CPPM = 24; c.width = Math.round(SHEET.width * this.CPPM); c.height = Math.round(SHEET_LEN * this.CPPM);
    this.chanCtx = c.getContext('2d');
    this.chanTex = new THREE.CanvasTexture(c);
    this.chanMat = new THREE.MeshBasicMaterial({ map: this.chanTex, transparent: true, depthWrite: false, opacity: 0.55, color: 0xbfe9ff });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(SHEET.width, SHEET_LEN), this.chanMat);
    m.rotation.x = -Math.PI / 2; m.position.set(0, 0.002, -(SHEET.endY + SHEET.startY) / 2); m.renderOrder = 2;
    scene.add(m);

    // target marker (green zone)
    const tgt = this.target = new THREE.Group();
    const ringM = new THREE.Mesh(new THREE.RingGeometry(0.21, 0.25, 64), new THREE.MeshBasicMaterial({ color: 0x33ff99, transparent: true, opacity: 0.85, depthWrite: false }));
    const fillM = new THREE.Mesh(new THREE.CircleGeometry(0.21, 64), new THREE.MeshBasicMaterial({ color: 0x33ff99, transparent: true, opacity: 0.18, depthWrite: false }));
    for (const m of [ringM, fillM]) { m.rotation.x = -Math.PI / 2; m.renderOrder = 3; tgt.add(m); }
    scene.add(tgt);

    // skip's broom marker (what the thrower aims at) — shown while calling the shot
    const am = this.aimMarker = new THREE.Group();
    const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.5, 10), new THREE.MeshStandardMaterial({ color: 0xffd23f, emissive: 0x806000 }));
    stick.position.y = 0.25;
    const padm = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.09), new THREE.MeshStandardMaterial({ color: 0x1d3f8f, emissive: 0x0a2a88, emissiveIntensity: 0.6 }));
    padm.position.y = 0.02;
    const glow = new THREE.Mesh(new THREE.RingGeometry(0.16, 0.2, 40), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.9, depthWrite: false }));
    glow.rotation.x = -Math.PI / 2; glow.position.y = 0.004;
    am.add(stick, padm, glow); am.visible = false; scene.add(am);

    // the called weight: a glowing band across the sheet where the stone should stop, the
    // skip's broom tapping that spot, and a label
    const wm = this.weightMarker = new THREE.Group();
    this.wBandMat = new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.55, depthWrite: false });
    const band = new THREE.Mesh(new THREE.PlaneGeometry(SHEET.width - 0.1, 0.07), this.wBandMat);
    band.rotation.x = -Math.PI / 2; band.position.y = 0.005; band.renderOrder = 5;
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(SHEET.width - 0.1, 0.5), new THREE.MeshBasicMaterial({ color: 0xffd23f, transparent: true, opacity: 0.12, depthWrite: false }));
    zone.rotation.x = -Math.PI / 2; zone.position.y = 0.004; zone.renderOrder = 5; this.wZone = zone;
    this.wTap = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.04, 0.09), new THREE.MeshStandardMaterial({ color: 0x1d3f8f, emissive: 0x0a2a88, emissiveIntensity: 0.6 }));
    this.wTap.position.y = 0.02;
    this.wCanvas = document.createElement('canvas'); this.wCanvas.width = 640; this.wCanvas.height = 160;
    this.wTex = new THREE.CanvasTexture(this.wCanvas); this.wTex.colorSpace = THREE.SRGBColorSpace;
    this.wLabel = new THREE.Sprite(new THREE.SpriteMaterial({ map: this.wTex, depthTest: false, transparent: true }));
    this.wLabel.scale.set(1.8, 0.45, 1); this.wLabel.renderOrder = 9;
    wm.add(band, zone, this.wTap, this.wLabel); wm.visible = false; scene.add(wm);

    const mkPts = (color, size, opacity) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 2000), 3));
      g.setDrawRange(0, 0);
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: this.dotTex, transparent: true, opacity, depthWrite: false, sizeAttenuation: true }));
      p.renderOrder = 4; p.frustumCulled = false; scene.add(p); return p;
    };
    this.trailPts = mkPts(0xd1202f, 0.09, 0.95);
    this.ghostPts = mkPts(0x9aa3b5, 0.08, 0.8);
    // the skip's sweep range: a translucent area between the unswept and hard-swept paths
    this.bandLo = mkPts(0x40e0ff, 0.06, 0.8);
    this.bandHi = mkPts(0x40e0ff, 0.06, 0.8);
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 2 * BAND_N), 3));
    const idx = []; for (let i = 0; i < BAND_N - 1; i++) { const a = 2 * i; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    bg.setIndex(idx);
    this.bandMesh = new THREE.Mesh(bg, new THREE.MeshBasicMaterial({ color: 0x40e0ff, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide }));
    this.bandMesh.visible = false; this.bandMesh.renderOrder = 2; this.scene.add(this.bandMesh);
  }

  // band: { lo, hi } sim paths, or null to hide. The two edges are paired by fraction of
  // their length, so the area fans out from the release to the spread of stopping spots.
  setBand(band) {
    if (!band) { this.bandMesh.visible = false; this.setPoints(this.bandLo, null); this.setPoints(this.bandHi, null); return; }
    const { lo, hi } = band;
    this.setPoints(this.bandLo, lo); this.setPoints(this.bandHi, hi);
    const a = this.bandMesh.geometry.attributes.position;
    const at = (p, f) => { const k = f * (p.length - 1), i = Math.min(p.length - 2, Math.floor(k)), t = k - i; return [p[i][0] + (p[i + 1][0] - p[i][0]) * t, p[i][1] + (p[i + 1][1] - p[i][1]) * t]; };
    for (let i = 0; i < BAND_N; i++) {
      const f = i / (BAND_N - 1), l = at(lo, f), h = at(hi, f);
      a.array.set([l[0], 0.005, -l[1], h[0], 0.005, -h[1]], i * 6);
    }
    a.needsUpdate = true; this.bandMesh.geometry.computeBoundingSphere(); this.bandMesh.visible = true;
  }

  // y: sim y of the band; tapX: where the skip's broom taps; label/sub: text; hot: takeout weight
  setWeightMarker(y, tapX, label, sub, hot) {
    this.weightMarker.position.set(0, 0, -y);
    this.wTap.position.x = tapX;
    this.wZone.visible = !hot;
    this.wBandMat.color.set(hot ? 0xff7a2f : 0xffd23f);
    this.wLabel.position.set(tapX > 0 ? -1.45 : 1.45, 0.3, 0);  // off to the side, away from the broom
    const key = label + sub + hot;
    if (this.wKey === key) return; this.wKey = key;
    const g = this.wCanvas.getContext('2d'); g.clearRect(0, 0, 640, 160);
    g.fillStyle = 'rgba(8,16,40,.82)'; g.beginPath(); g.roundRect(8, 8, 624, 144, 30); g.fill();
    g.textAlign = 'center'; g.fillStyle = hot ? '#ff9a4f' : '#ffd23f';
    g.font = '900 58px ui-rounded, system-ui, sans-serif'; g.fillText(label.toUpperCase(), 320, 78, 600);
    g.fillStyle = '#eaf2ff'; g.font = '700 34px ui-rounded, system-ui, sans-serif'; g.fillText(sub, 320, 128, 600);
    this.wTex.needsUpdate = true;
  }

  setPoints(pts, arr) {
    const a = pts.geometry.attributes.position; const n = Math.min(arr?.length || 0, 2000);
    for (let i = 0; i < n; i++) { a.array[i * 3] = arr[i][0]; a.array[i * 3 + 1] = 0.006; a.array[i * 3 + 2] = -arr[i][1]; }
    a.needsUpdate = true; pts.geometry.setDrawRange(0, n);
  }

  clearChannel() { this.chanCtx.clearRect(0, 0, this.chanCanvas.width, this.chanCanvas.height); this.chanTex.needsUpdate = true; }
  paintChannel(x, y, along, across, rot, alpha) {
    const g = this.chanCtx, k = this.CPPM;
    g.save(); g.translate((x + SHEET.width / 2) * k, (SHEET.endY - y) * k); g.rotate(rot);
    g.fillStyle = `rgba(255,255,255,${alpha})`;
    g.beginPath(); g.ellipse(0, 0, across * k, along * k, 0, 0, 7); g.fill(); g.restore();
    this.chanTex.needsUpdate = true;
  }
  fadeChannel(amount) {
    const g = this.chanCtx; g.save(); g.globalCompositeOperation = 'destination-out';
    g.fillStyle = `rgba(0,0,0,${amount})`; g.fillRect(0, 0, this.chanCanvas.width, this.chanCanvas.height); g.restore();
    this.chanTex.needsUpdate = true;
  }

  // ---- stones -------------------------------------------------------------
  stoneMesh(team) {
    const grp = new THREE.Group();
    const pts = [];
    const prof = [[0, 0.0], [0.06, 0.0], [0.064, 0.004], [0.075, 0.012], [0.12, 0.02], [0.14, 0.035], [0.145, 0.05], [0.145, 0.065], [0.14, 0.085], [0.12, 0.1], [0.08, 0.112], [0, 0.114]];
    for (const [x, y] of prof) pts.push(new THREE.Vector2(x, y));
    const body = new THREE.Mesh(new THREE.LatheGeometry(pts, 48),
      new THREE.MeshPhysicalMaterial({ map: this.granite, roughness: 0.35, clearcoat: 0.6, clearcoatRoughness: 0.2 }));
    body.castShadow = true; body.receiveShadow = true; grp.add(body);
    // coloured top cap + handle
    const col = new THREE.MeshPhysicalMaterial({ color: TEAM[team], roughness: 0.35, clearcoat: 0.8 });
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.09, 0.012, 32), col); cap.position.y = 0.117; grp.add(cap);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.03), col); post.position.set(0, 0.14, 0.04); grp.add(post);
    const bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.016, 0.13, 6, 12), col);
    bar.rotation.x = Math.PI / 2; bar.position.set(0, 0.162, -0.02); bar.castShadow = true; grp.add(bar);
    // glowing band on the shooter for readability (like a broadcast highlight)
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.146, 0.006, 8, 48), new THREE.MeshBasicMaterial({ color: TEAM[team] }));
    band.rotation.x = Math.PI / 2; band.position.y = 0.058; grp.add(band);
    return grp;
  }

  syncStones(stones) {
    const seen = new Set();
    for (const s of stones) {
      let m = this.stoneMeshes.get(s.id);
      if (!m) { m = this.stoneMesh(s.team); this.scene.add(m); this.stoneMeshes.set(s.id, m); }
      m.visible = s.active; seen.add(s.id);
      m.position.set(s.x, 0, -s.y); m.rotation.y = -s.angle;
    }
    for (const [id, m] of this.stoneMeshes) if (!seen.has(id)) { this.scene.remove(m); this.stoneMeshes.delete(id); }
  }

  ensureSweeper(s, jacket) {
    if (!this.sweeperFigs[s.id]) this.sweeperFigs[s.id] = new Figure(this.scene, { jacket });
    return this.sweeperFigs[s.id];
  }

  resize(w, h) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  render() { this.renderer.render(this.scene, this.camera); }
}

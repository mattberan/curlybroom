import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { SHEET } from '../physics.js';
import { iceTexture, graniteTexture, dotTexture, bannerTexture, SHEET_LEN } from './textures.js';

// sim (x, y) -> world (x, 0, -y)
export const W = (x, y, h = 0) => new THREE.Vector3(x, h, -y);
const R = SHEET.stoneR;
const TEAM = { red: 0xd1202f, yellow: 0xf2c81c };

export class World {
  constructor(canvas) {
    const r = this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
    r.setPixelRatio(Math.min(2, window.devicePixelRatio));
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
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera; sc.left = -5; sc.right = 5; sc.top = 6; sc.bottom = -6; sc.near = 1; sc.far = 40;
    sun.shadow.bias = -0.0005;
    scene.add(sun, sun.target);

    this.buildArena();
    this.stoneMeshes = new Map();
    this.granite = graniteTexture();
    this.sweeperFigs = {};
    this.dotTex = dotTexture();
    this.buildOverlays();
    this.skipFig = this.makeFigure(0x1d3f8f, true);
    scene.add(this.skipFig.root);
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
    for (const [z, txt] of [[-(SHEET.endY + 0.3), 'HURRY HARD  •  SWEEP TRAINING CENTRE'], [-(SHEET.startY - 0.3), 'HURRY HARD']]) {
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
    const tgt = this.target = new THREE.Mesh(new THREE.RingGeometry(0.12, 0.2, 48),
      new THREE.MeshBasicMaterial({ color: 0x33ff99, transparent: true, opacity: 0.75, depthWrite: false }));
    tgt.rotation.x = -Math.PI / 2; tgt.renderOrder = 3; scene.add(tgt);

    const mkPts = (color, size, opacity) => {
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(new Float32Array(3 * 2000), 3));
      g.setDrawRange(0, 0);
      const p = new THREE.Points(g, new THREE.PointsMaterial({ color, size, map: this.dotTex, transparent: true, opacity, depthWrite: false, sizeAttenuation: true }));
      p.renderOrder = 4; p.frustumCulled = false; scene.add(p); return p;
    };
    this.trailPts = mkPts(0xd1202f, 0.09, 0.95);
    this.ghostPts = mkPts(0x9aa3b5, 0.08, 0.8);
    this.predPts = mkPts(0x40e0ff, 0.06, 0.7);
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

  // ---- figures ------------------------------------------------------------
  makeFigure(jacket, isSkip = false) {
    const root = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xe0b898, roughness: 0.7 });
    const jac = new THREE.MeshStandardMaterial({ color: jacket, roughness: 0.6 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.8 });
    const hip = new THREE.Group(); hip.position.y = 0.9; root.add(hip);
    const legs = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.1, 0, 0);
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.72, 4, 8), pants); l.position.y = -0.45; l.castShadow = true;
      leg.add(l); hip.add(leg); legs.push(leg);
    }
    const torso = new THREE.Group(); hip.add(torso);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 6, 12), jac); body.position.y = 0.33; body.castShadow = true; torso.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), skin); head.position.y = 0.74; head.castShadow = true; torso.add(head);
    const toque = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), jac); toque.position.y = 0.76; torso.add(toque);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff })); pom.position.y = 0.88; torso.add(pom);
    // broom: carbon-fibre handle + pad head (head is a separate world-space object so it can sit on the ice)
    const handleMat = new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.3, metalness: 0.3 });
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 8), handleMat); handle.castShadow = true;
    const headGrp = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.085), new THREE.MeshStandardMaterial({ color: isSkip ? 0x1d3f8f : jacket, roughness: 0.9 }));
    pad.position.y = 0.03; pad.castShadow = true; headGrp.add(pad);
    const fabric = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.012, 0.09), new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 1 }));
    fabric.position.y = 0.006; headGrp.add(fabric);
    this.scene.add(handle, headGrp);
    // arms as simple capsules from shoulders toward the handle
    const arms = [0, 1].map(() => { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.45, 4, 8), jac); a.castShadow = true; this.scene.add(a); return a; });
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 40), new THREE.MeshBasicMaterial({ color: 0x33ff99, transparent: true, opacity: 0.0, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2; ring.position.y = 0.004; root.add(ring);
    root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    return { root, hip, torso, legs, handle, headGrp, arms, ring, phase: 0 };
  }

  ensureSweeper(s, jacket) {
    if (!this.sweeperFigs[s.id]) { const f = this.makeFigure(jacket); this.scene.add(f.root); this.sweeperFigs[s.id] = f; }
    return this.sweeperFigs[s.id];
  }

  // place a figure + broom; head = sim position of broom head, headRot = yaw of the pad
  poseFigure(f, bodyX, bodyY, faceYaw, lean, head, headRot, dt, walking) {
    f.root.position.set(bodyX, 0, -bodyY); f.root.rotation.y = faceYaw;
    f.torso.rotation.x = -lean; f.hip.position.y = 0.9 - lean * 0.18;
    f.phase += dt * (walking ? 7 : 0);
    f.legs[0].rotation.x = Math.sin(f.phase) * 0.35 * (walking ? 1 : 0);
    f.legs[1].rotation.x = -Math.sin(f.phase) * 0.35 * (walking ? 1 : 0);
    const hw = new THREE.Vector3(head[0], 0, -head[1]);
    f.headGrp.position.copy(hw); f.headGrp.rotation.y = headRot;
    // handle runs from the pad up toward the sweeper's chest
    f.root.updateMatrixWorld(true);
    const chest = new THREE.Vector3(0, 0.38, 0); f.torso.localToWorld(chest);
    const top = chest.clone().add(chest.clone().sub(hw).multiplyScalar(0.18));
    const mid = hw.clone().add(top).multiplyScalar(0.5);
    const len = hw.distanceTo(top);
    f.handle.position.copy(mid); f.handle.scale.set(1, len, 1);
    f.handle.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), top.clone().sub(hw).normalize());
    // hands at 1/3 and 2/3 up the handle
    const sh = new THREE.Vector3(0, 0.5, 0); f.torso.localToWorld(sh);
    [0.45, 0.8].forEach((k, i) => {
      const hand = hw.clone().lerp(top, k); const a = f.arms[i];
      a.position.copy(hand.clone().add(sh).multiplyScalar(0.5));
      a.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), sh.clone().sub(hand).normalize());
      a.scale.set(1, Math.max(0.5, hand.distanceTo(sh) / 0.55), 1);
    });
  }

  resize(w, h) { this.renderer.setSize(w, h, false); this.camera.aspect = w / h; this.camera.updateProjectionMatrix(); }
  render() { this.renderer.render(this.scene, this.camera); }
}

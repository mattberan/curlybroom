import * as THREE from 'three';

// A jointed curler. Every limb is a capsule placed between two world-space joints each
// frame; legs and arms are solved with two-bone IK so feet plant on the ice and hands
// stay on the broom handle.
const UP = new THREE.Vector3(0, 1, 0);
const v = () => new THREE.Vector3();

function capsule(r, mat) {
  const m = new THREE.Mesh(new THREE.CapsuleGeometry(r, 1, 6, 14), mat);
  m.castShadow = true; m.userData.r = r; return m;
}
// place a unit capsule between a and b
function seg(m, a, b) {
  const d = v().subVectors(b, a); const len = d.length();
  m.position.addVectors(a, b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, d.normalize());
  m.scale.set(1, Math.max(0.01, len) / 1, 1);
}
// two-bone IK: returns the middle joint. pole = direction the joint should bend toward.
function ik(a, target, l1, l2, pole) {
  const d = v().subVectors(target, a); let dist = d.length();
  dist = Math.min(dist, l1 + l2 - 1e-3); dist = Math.max(dist, Math.abs(l1 - l2) + 1e-3);
  const dir = d.normalize();
  const x = (l1 * l1 - l2 * l2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  const p = v().copy(pole).sub(v().copy(dir).multiplyScalar(pole.dot(dir))).normalize();
  return v().copy(a).add(dir.multiplyScalar(x)).add(p.multiplyScalar(h));
}

export class Figure {
  constructor(scene, { jacket = 0x1fae4b, pants = 0x1b1e26, skin = 0xd9a882, hat = null, padColor = null } = {}) {
    const M = c => new THREE.MeshStandardMaterial({ color: c, roughness: 0.75 });
    const jac = M(jacket), pan = M(pants), sk = M(skin), shoe = M(0x0c0c0e), glove = M(0x15161a);
    const stripe = M(0xffffff);
    this.meshes = [];
    const add = m => { scene.add(m); this.meshes.push(m); return m; };
    this.thigh = [add(capsule(0.075, pan)), add(capsule(0.075, pan))];
    this.shin = [add(capsule(0.06, pan)), add(capsule(0.06, pan))];
    this.foot = [0, 1].map(() => { const m = add(new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.28), shoe)); m.castShadow = true; return m; });
    this.pelvis = add(capsule(0.13, pan));
    this.torso = add(capsule(0.17, jac));
    this.band = add(new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.05, 20), stripe));
    this.neck = add(capsule(0.05, sk));
    this.head = add(new THREE.Mesh(new THREE.SphereGeometry(0.105, 24, 18), sk)); this.head.castShadow = true;
    this.hat = add(new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), M(hat ?? jacket)));
    this.upper = [add(capsule(0.055, jac)), add(capsule(0.055, jac))];
    this.fore = [add(capsule(0.045, jac)), add(capsule(0.045, jac))];
    this.hand = [add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), glove)), add(new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), glove))];
    // broom: carbon-fibre handle + pad
    this.handle = add(new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 10), new THREE.MeshStandardMaterial({ color: 0x111317, roughness: 0.25, metalness: 0.4 })));
    this.handle.castShadow = true;
    this.pad = new THREE.Group(); add(this.pad);
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.085), M(padColor ?? jacket)); p1.position.y = 0.032; p1.castShadow = true;
    const p2 = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.014, 0.09), M(0x22262e)); p2.position.y = 0.007;
    this.pad.add(p1, p2);
    this.ring = add(new THREE.Mesh(new THREE.RingGeometry(0.34, 0.42, 40), new THREE.MeshBasicMaterial({ color: 0x33ff99, transparent: true, opacity: 0, depthWrite: false })));
    this.ring.rotation.x = -Math.PI / 2;
    this.gait = 0; this.feet = null; this.celebrateT = 0;
    this.headAnchor = v();
  }
  set visible(b) { for (const m of this.meshes) m.visible = b; }

  // pos: sim [x,y]; travel: sim forward speed (m/s); padAt: sim [x,y] of the broom pad;
  // padYaw: pad rotation; lean: 0..1 (1 = chest over broom); lift: pad off the ice
  pose({ pos, speed = 0, padAt, padYaw = 0, lean = 0.3, lift = 0, dt = 0.016, celebrate = false, crouch = 0 }) {
    const P = v().set(pos[0], 0, -pos[1]);
    const fwd = v().set(0, 0, -1), right = v().set(1, 0, 0);
    // --- feet: procedural gait in the travel direction (sweepers shuffle forward) ---
    const stride = 0.55;
    if (!this.feet) this.feet = [v().copy(P).addScaledVector(right, -0.13), v().copy(P).addScaledVector(right, 0.13)];
    this.gait += dt * (speed / stride) * Math.PI;
    const lifts = [0, 0];
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const ph = this.gait + i * Math.PI;
      const base = v().copy(P).addScaledVector(right, side * 0.13);
      if (speed > 0.05) {
        const s = Math.sin(ph);
        this.feet[i].copy(base).addScaledVector(fwd, s * stride * 0.5);
        lifts[i] = Math.max(0, Math.cos(ph)) * 0.07;
      } else {
        // settle toward a neutral stance
        this.feet[i].lerp(base, 1 - Math.exp(-dt * 6));
      }
    }
    // celebration hop
    let hop = 0;
    if (celebrate) { this.celebrateT += dt; hop = Math.abs(Math.sin(this.celebrateT * 7)) * 0.12; } else this.celebrateT = 0;

    // --- body ---
    const pad = v().set(padAt[0], lift, -padAt[1]);
    const toPad = v().subVectors(pad, P).setY(0);
    if (toPad.lengthSq() < 1e-4) toPad.copy(fwd);
    toPad.normalize();
    const leanA = celebrate ? 0.05 : 0.15 + lean * 0.95;  // radians
    const bend = celebrate ? 0 : crouch + lean * 0.22;
    const pelvis = v().copy(P).setY(0.95 - bend + hop).addScaledVector(toPad, -0.05);
    const spineDir = v().copy(UP).multiplyScalar(Math.cos(leanA)).addScaledVector(toPad, Math.sin(leanA));
    const chest = v().copy(pelvis).addScaledVector(spineDir, 0.42);
    const neckB = v().copy(pelvis).addScaledVector(spineDir, 0.56);
    const headC = v().copy(neckB).addScaledVector(spineDir, 0.1).add(v().set(0, 0.04, 0)).addScaledVector(toPad, 0.03);
    seg(this.pelvis, v().copy(pelvis).addScaledVector(right, -0.08), v().copy(pelvis).addScaledVector(right, 0.08));
    seg(this.torso, v().copy(pelvis).addScaledVector(spineDir, 0.08), v().copy(pelvis).addScaledVector(spineDir, 0.4));
    this.band.position.copy(pelvis).addScaledVector(spineDir, 0.25); this.band.quaternion.setFromUnitVectors(UP, spineDir);
    seg(this.neck, v().copy(pelvis).addScaledVector(spineDir, 0.5), headC);
    this.head.position.copy(headC);
    this.hat.position.copy(headC).add(v().set(0, 0.015, 0)); this.hat.quaternion.setFromUnitVectors(UP, spineDir);
    this.headAnchor.copy(headC).add(v().set(0, 0.35, 0));

    // shoulders across the body, perpendicular to the lean direction
    const across = v().crossVectors(UP, toPad).normalize();
    const sh = [v().copy(chest).addScaledVector(across, 0.2), v().copy(chest).addScaledVector(across, -0.2)];

    // --- broom handle: from pad up past the chest ---
    let hands;
    if (celebrate) {
      // drop the broom flat on the ice; arms up
      this.handle.position.copy(P).add(v().set(0.3, 0.02, 0)); this.handle.quaternion.setFromUnitVectors(UP, v().set(0, 0, 1)); this.handle.scale.set(1, 1.2, 1);
      this.pad.position.copy(P).add(v().set(0.3, 0, -0.62));
      hands = sh.map((s, i) => v().copy(s).add(v().set(0, 0.55, 0)).addScaledVector(across, (i ? -1 : 1) * (0.12 + 0.05 * Math.sin(this.celebrateT * 9))));
    } else {
      const top = v().copy(chest).addScaledVector(toPad, -0.12).add(v().set(0, 0.12, 0));
      const hdir = v().subVectors(top, pad).normalize();
      const htop = v().copy(pad).addScaledVector(hdir, Math.min(1.32, pad.distanceTo(top) + 0.15));
      seg(this.handle, pad, htop);
      this.handle.scale.set(1, pad.distanceTo(htop), 1);
      this.pad.position.copy(pad); this.pad.rotation.set(0, padYaw, 0);
      const L = pad.distanceTo(htop);
      hands = [v().copy(pad).addScaledVector(hdir, L * 0.52), v().copy(pad).addScaledVector(hdir, L * 0.9)];
      // lower hand on the side nearest the pad
      if (sh[0].distanceTo(hands[0]) > sh[1].distanceTo(hands[0])) hands.reverse();
    }
    for (let i = 0; i < 2; i++) {
      const pole = v().copy(across).multiplyScalar(i ? -1 : 1).add(v().set(0, -0.6, 0)).addScaledVector(toPad, -0.3);
      const elbow = ik(sh[i], hands[i], 0.3, 0.29, pole);
      seg(this.upper[i], sh[i], elbow); seg(this.fore[i], elbow, hands[i]);
      this.hand[i].position.copy(hands[i]);
    }
    // --- legs ---
    for (let i = 0; i < 2; i++) {
      const hip = v().copy(pelvis).addScaledVector(right, (i ? 1 : -1) * 0.1);
      const ankle = v().copy(this.feet[i]).setY(0.08 + lifts[i] + hop);
      const knee = ik(hip, ankle, 0.46, 0.44, v().copy(fwd).add(v().set(0, 0.1, 0)));
      seg(this.thigh[i], hip, knee); seg(this.shin[i], knee, ankle);
      this.foot[i].position.copy(ankle).add(v().set(0, -0.045, -0.06));
      this.foot[i].rotation.set(0, 0, 0);
    }
    this.ring.position.copy(P).setY(0.004);
  }
}

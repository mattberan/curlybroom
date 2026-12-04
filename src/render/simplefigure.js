import * as THREE from 'three';

// The simple v0.1 curler: a rigid body that leans toward its broom (no IK, so no limb
// clipping). It has the same pose() API as the old jointed figure, celebration included.
const UP = new THREE.Vector3(0, 1, 0);

export class Figure {
  constructor(scene, { jacket = 0x1fae4b, padColor = null } = {}) {
    const root = this.root = new THREE.Group();
    const skin = new THREE.MeshStandardMaterial({ color: 0xe0b898, roughness: 0.7 });
    const jac = new THREE.MeshStandardMaterial({ color: jacket, roughness: 0.6 });
    const pants = new THREE.MeshStandardMaterial({ color: 0x1a1d24, roughness: 0.8 });
    const hip = this.hip = new THREE.Group(); hip.position.y = 0.9; root.add(hip);
    this.legs = [];
    for (const sx of [-1, 1]) {
      const leg = new THREE.Group(); leg.position.set(sx * 0.1, 0, 0);
      const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.72, 4, 8), pants); l.position.y = -0.45;
      leg.add(l); hip.add(leg); this.legs.push(leg);
    }
    const torso = this.torso = new THREE.Group(); hip.add(torso);
    const body = new THREE.Mesh(new THREE.CapsuleGeometry(0.17, 0.42, 6, 12), jac); body.position.y = 0.33; torso.add(body);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.11, 20, 16), skin); head.position.y = 0.74; torso.add(head);
    const toque = new THREE.Mesh(new THREE.SphereGeometry(0.115, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2), jac); toque.position.y = 0.76; torso.add(toque);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), new THREE.MeshStandardMaterial({ color: 0xffffff })); pom.position.y = 0.88; torso.add(pom);
    root.traverse(o => { if (o.isMesh) o.castShadow = true; });
    scene.add(root);
    // broom: carbon-fibre handle + pad (world-space so the pad sits on the ice)
    this.handle = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1, 8),
      new THREE.MeshStandardMaterial({ color: 0x15171b, roughness: 0.3, metalness: 0.3 }));
    this.handle.castShadow = true;
    const hg = this.headGrp = new THREE.Group();
    const pad = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.035, 0.085), new THREE.MeshStandardMaterial({ color: padColor ?? jacket, roughness: 0.9 }));
    pad.position.y = 0.03; pad.castShadow = true;
    const fabric = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.012, 0.09), new THREE.MeshStandardMaterial({ color: 0x222831, roughness: 1 }));
    fabric.position.y = 0.006; hg.add(pad, fabric);
    this.arms = [0, 1].map(() => { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.045, 0.45, 4, 8), jac); a.castShadow = true; return a; });
    scene.add(this.handle, hg, ...this.arms);
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.4, 40), new THREE.MeshBasicMaterial({ color: 0x33ff99, transparent: true, opacity: 0, depthWrite: false }));
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.004; root.add(this.ring);
    this.phase = 0; this.amp = 0; this.celebrateT = 0;
    this.headAnchor = new THREE.Vector3();
  }
  set visible(b) { this.root.visible = this.handle.visible = this.headGrp.visible = b; this.arms.forEach(a => a.visible = b); }

  // pos: sim [x,y] of the body; padAt: sim [x,y] of the broom pad; lean 0..1 (1 = chest over broom)
  pose({ pos, speed = 0, padAt, padYaw = 0, lean = 0.3, lift = 0, dt = 0.016, celebrate = false }) {
    const [bx, by] = pos;
    const dx = padAt[0] - bx, dz = -(padAt[1] - by);
    this.celebrateT = celebrate ? this.celebrateT + dt : 0;
    const hop = celebrate ? Math.abs(Math.sin(this.celebrateT * 7)) * 0.12 : 0;
    this.root.position.set(bx, hop, -by);
    this.root.rotation.y = Math.atan2(-dx, -dz);
    const tl = celebrate ? 0 : 0.2 + 0.55 * lean;
    this.torso.rotation.x = -tl; this.hip.position.y = 0.9 - tl * 0.18;
    // stride cadence follows ground speed (~1.3 m per full left-right cycle), and the swing
    // shrinks smoothly as they slow, so feet never skate or freeze mid-step
    this.phase += dt * (speed / 1.3) * Math.PI * 2;
    const ampT = 0.12 + 0.28 * Math.min(1, speed / 2);
    this.amp += ((speed > 0.03 ? ampT : 0) - this.amp) * (1 - Math.exp(-dt * 4));
    const sw = Math.sin(this.phase) * this.amp;
    this.legs[0].rotation.x = sw; this.legs[1].rotation.x = -sw;
    this.root.updateMatrixWorld(true);
    this.headAnchor.set(0, 1.45, 0); this.root.localToWorld(this.headAnchor);
    const sh = new THREE.Vector3(0, 0.5, 0); this.torso.localToWorld(sh);

    if (celebrate) {
      // broom dropped flat beside them, arms thrown up
      const side = new THREE.Vector3(1, 0, 0).applyQuaternion(this.root.quaternion);
      const base = new THREE.Vector3(bx, 0, -by).addScaledVector(side, 0.35);
      this.headGrp.position.copy(base).add(new THREE.Vector3(0, 0, -0.6)); this.headGrp.rotation.set(0, 0, 0);
      this.handle.position.copy(base).setY(0.02); this.handle.scale.set(1, 1.2, 1);
      this.handle.quaternion.setFromUnitVectors(UP, new THREE.Vector3(0, 0, 1));
      const wave = 0.05 * Math.sin(this.celebrateT * 9);
      this.arms.forEach((a, i) => {
        const hand = sh.clone().addScaledVector(side, (i ? -1 : 1) * (0.2 + wave)).add(new THREE.Vector3(0, 0.5, 0));
        this.placeArm(a, sh.clone().addScaledVector(side, (i ? -1 : 1) * 0.12), hand);
      });
      return;
    }
    const hw = new THREE.Vector3(padAt[0], 0, -padAt[1]);
    this.headGrp.position.copy(hw).setY(lift); this.headGrp.rotation.set(0, padYaw, 0);
    // handle runs from the pad up past the chest
    const chest = new THREE.Vector3(0, 0.38, 0); this.torso.localToWorld(chest);
    const top = chest.clone().add(chest.clone().sub(hw).multiplyScalar(0.18));
    this.handle.position.copy(hw).add(top).multiplyScalar(0.5);
    this.handle.scale.set(1, hw.distanceTo(top), 1);
    this.handle.quaternion.setFromUnitVectors(UP, top.clone().sub(hw).normalize());
    // hands at 45% and 80% up the handle
    [0.45, 0.8].forEach((k, i) => this.placeArm(this.arms[i], sh, hw.clone().lerp(top, k)));
  }
  placeArm(a, shoulder, hand) {
    a.position.copy(hand).add(shoulder).multiplyScalar(0.5);
    a.quaternion.setFromUnitVectors(UP, shoulder.clone().sub(hand).normalize());
    a.scale.set(1, Math.max(0.5, hand.distanceTo(shoulder) / 0.55), 1);
  }
}

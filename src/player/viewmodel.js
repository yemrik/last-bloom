import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

// First-person hands and handheld tools, rendered in their own pass so they never clip into walls.
const BRAND = { purple: 0x6b0acb, magenta: 0xd517db, blue: 0x0310ff };

function glove() {
  const g = new THREE.Group();
  const leather = new THREE.MeshStandardMaterial({ color: 0x3a2f2a, roughness: 0.75 });
  const sleeve = new THREE.MeshStandardMaterial({ color: 0x23262d, roughness: 0.9 });
  const cuff = new THREE.MeshStandardMaterial({ color: BRAND.purple, roughness: 0.6 });
  const palm = new THREE.Mesh(new RoundedBoxGeometry(0.085, 0.03, 0.1, 2, 0.012), leather); g.add(palm);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(new THREE.CapsuleGeometry(0.0095, 0.05, 3, 6), leather);
    f.rotation.x = Math.PI / 2 + 0.9; f.position.set(-0.03 + i * 0.02, -0.012, -0.065); g.add(f);
  }
  const th = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.04, 3, 6), leather);
  th.rotation.set(Math.PI / 2, 0, -0.9); th.position.set(-0.05, -0.005, -0.02); g.add(th);
  const sl = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.3, 12), sleeve);
  sl.rotation.x = Math.PI / 2; sl.position.set(0, 0, 0.2); g.add(sl);
  const cf = new THREE.Mesh(new THREE.CylinderGeometry(0.047, 0.047, 0.025, 12), cuff);
  cf.rotation.x = Math.PI / 2; cf.position.set(0, 0, 0.065); g.add(cf);
  return g;
}

function screenTex(w = 256, h = 160) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return { c, g: c.getContext('2d'), t };
}

export class ViewModel {
  constructor(camera) {
    this.scene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.01, 10);
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 1.2); this.scene.add(this.hemi);
    this.dir = new THREE.DirectionalLight(0xffffff, 1.5); this.dir.position.set(0.5, 1, 0.3); this.scene.add(this.dir);

    this.right = glove(); this.root.add(this.right);
    this.left = glove(); this.left.scale.x = -1; this.root.add(this.left);
    this.restR = new THREE.Vector3(0.2, -0.2, -0.38);
    this.restL = new THREE.Vector3(-0.24, -0.3, -0.36);
    this.right.position.copy(this.restR); this.left.position.copy(this.restL);
    this.right.rotation.set(0.25, -0.15, 0.1); this.left.rotation.set(0.3, 0.2, -0.1);

    const metal = new THREE.MeshStandardMaterial({ color: 0x2a2d33, roughness: 0.45, metalness: 0.6 });
    const accent = new THREE.MeshStandardMaterial({ color: BRAND.purple, roughness: 0.5, metalness: 0.3 });
    // Tools
    this.tools = {};
    { // scanner
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new RoundedBoxGeometry(0.11, 0.03, 0.15, 2, 0.01), metal));
      const s = screenTex(); this.scanScreen = s;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.09, 0.07), new THREE.MeshBasicMaterial({ map: s.t, toneMapped: false }));
      scr.rotation.x = -Math.PI / 2; scr.position.set(0, 0.016, -0.02); g.add(scr);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.112, 0.008, 0.02), accent); strip.position.set(0, 0, 0.06); g.add(strip);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.02, 12), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: BRAND.blue, emissiveIntensity: 1.5 }));
      lens.rotation.x = Math.PI / 2; lens.position.set(0, 0, -0.085); g.add(lens);
      this.tools.scanner = g;
    }
    { // repair tool
      const g = new THREE.Group();
      const h = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.016, 0.16, 10), new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.8 }));
      h.rotation.x = Math.PI / 2; g.add(h);
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.12, 8), metal); shaft.rotation.x = Math.PI / 2; shaft.position.z = -0.13; g.add(shaft);
      const head = new THREE.Mesh(new THREE.TorusGeometry(0.02, 0.008, 6, 12, Math.PI * 1.5), metal); head.position.z = -0.2; head.rotation.x = Math.PI / 2; g.add(head);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.0165, 0.0165, 0.02, 10), accent); band.rotation.x = Math.PI / 2; band.position.z = 0.05; g.add(band);
      this.tools.repair = g;
    }
    { // signal detector
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new RoundedBoxGeometry(0.08, 0.035, 0.13, 2, 0.01), metal));
      const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.16, 6), metal); ant.position.set(0.03, 0.06, -0.06); ant.rotation.x = -0.4; g.add(ant);
      const tip = new THREE.Mesh(new THREE.SphereGeometry(0.007), new THREE.MeshStandardMaterial({ color: 0x111111, emissive: BRAND.magenta, emissiveIntensity: 2 }));
      tip.position.set(0.03, 0.13, -0.09); g.add(tip); this.detTip = tip;
      const s = screenTex(256, 160); this.detScreen = s;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.064, 0.045), new THREE.MeshBasicMaterial({ map: s.t, toneMapped: false }));
      scr.rotation.x = -Math.PI / 2; scr.position.set(0, 0.019, -0.01); g.add(scr);
      this.tools.detector = g;
    }
    { // portable terminal
      const g = new THREE.Group();
      g.add(new THREE.Mesh(new RoundedBoxGeometry(0.17, 0.018, 0.12, 2, 0.006), metal));
      const s = screenTex(320, 220); this.termScreen = s;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.1), new THREE.MeshBasicMaterial({ map: s.t, toneMapped: false }));
      scr.rotation.x = -Math.PI / 2; scr.position.set(0, 0.0095, 0); g.add(scr);
      this.tools.terminal = g;
    }
    for (const k in this.tools) { this.tools[k].visible = false; this.right.add(this.tools[k]); this.tools[k].position.set(0, 0.03, -0.09); }
    this.held = null;            // generic held prop (fuse, cable end)
    this.active = null; this.switchT = 1; this.pending = undefined;
    this.punch = 0; this.swayX = 0; this.swayY = 0; this.t = 0;
    this.leftVisible = true;
  }
  setTool(name) { if (name === this.active && this.pending === undefined) return; this.pending = name; this.switchT = 0; }
  setHeld(obj) {
    if (this.held) this.right.remove(this.held);
    this.held = obj || null;
    if (obj) { obj.position.set(0, 0.02, -0.09); this.right.add(obj); }
  }
  interact() { this.punch = 1; }
  update(dt, player, mdx, mdy, worldLights) {
    this.t += dt;
    const cam = player.cam;
    this.cam.fov = cam.fov; this.cam.aspect = cam.aspect; this.cam.updateProjectionMatrix();
    // tool switching animation
    if (this.pending !== undefined) {
      this.switchT += dt * 4;
      if (this.switchT >= 1 && this.active !== this.pending) {
        if (this.active) this.tools[this.active].visible = false;
        this.active = this.pending; if (this.active) this.tools[this.active].visible = true;
        this.switchT = 0; this.pending = undefined; this.raising = true;
      }
    }
    let lower = 0;
    if (this.pending !== undefined) lower = this.switchT;
    else if (this.raising) { this.switchT += dt * 4; lower = 1 - Math.min(1, this.switchT); if (this.switchT >= 1) this.raising = false; }
    const showRight = !!(this.active || this.held);
    this.swayX += (-mdx * 0.0004 - this.swayX) * Math.min(1, dt * 8);
    this.swayY += (mdy * 0.0004 - this.swayY) * Math.min(1, dt * 8);
    const hs = player.speedNow;
    const bobX = Math.sin(player.bob) * 0.012 * Math.min(1, hs / 4), bobY = Math.abs(Math.cos(player.bob)) * 0.01 * Math.min(1, hs / 4);
    const breathe = Math.sin(this.t * 1.6) * 0.003;
    this.punch = Math.max(0, this.punch - dt * 4);
    const pz = Math.sin(this.punch * Math.PI) * -0.07;
    this.right.visible = showRight;
    this.right.position.set(this.restR.x + bobX + this.swayX, this.restR.y - bobY + breathe + this.swayY - lower * 0.35, this.restR.z + pz);
    this.left.visible = this.leftVisible && this.punch > 0.01;
    this.left.position.set(this.restL.x + bobX * 0.6 + this.swayX, this.restL.y - 0.25 + Math.sin(this.punch * Math.PI) * 0.18, this.restL.z - Math.sin(this.punch * Math.PI) * 0.1);
    if (worldLights) { this.hemi.color.copy(worldLights.hemi.color); this.hemi.groundColor.copy(worldLights.hemi.groundColor); this.dir.color.copy(worldLights.sun.color); this.dir.intensity = 0.4 + worldLights.sun.intensity * 0.35; }
  }
}

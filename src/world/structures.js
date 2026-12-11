import * as THREE from 'three';
import { Builder, mats, glowMat, addCollider } from './builder.js';
import { SITES, riverX, riverY } from './layout.js';
import { labelTexture, loadImageTexture } from '../core/textures.js';
import { mulberry32 } from '../core/noise.js';

export const snowCaps = [];     // meshes shown only while snow lies
export const stationLights = []; // turned on when power returns

function capOn(b, w, d, x, y, z, o = {}) {
  const m = b.box(w, 0.12, d, mats().snowCap, { x, y, z, cast: false, ...o });
  snowCaps.push(m); return m;
}

export function buildStation(scene, terrain) {
  const M = mats();
  const s = SITES.station;
  const gy = terrain.getHeight(s.x, s.z);
  const b = new Builder(scene, s.x, gy, s.z, 0);
  const F = 0.45, H = 3.2, top = F + H;
  b.box(9.6, F + 0.4, 7.6, M.darkWood, { y: (F - 0.4) / 2, collide: true, uv: [3, 1] });
  // walls
  b.box(0.22, H, 7.2, M.wood, { x: -4.6, y: F + H / 2, collide: true, uv: [2, 1] });
  b.box(9.4, H, 0.22, M.wood, { z: -3.6, y: F + H / 2, collide: true, uv: [3, 1] });
  b.box(9.4, H, 0.22, M.wood, { z: 3.6, y: F + H / 2, collide: true, uv: [3, 1] });
  b.box(0.22, H, 2.9, M.wood, { x: 4.6, z: -2.15, y: F + H / 2, collide: true, uv: [1, 1] });
  b.box(0.22, H, 2.9, M.wood, { x: 4.6, z: 2.15, y: F + H / 2, collide: true, uv: [1, 1] });
  b.box(0.22, H - 2.35, 1.4, M.wood, { x: 4.6, y: F + 2.35 + (H - 2.35) / 2, collide: true });
  // door frame + open door leaf
  b.box(0.3, 2.4, 0.12, M.darkWood, { x: 4.62, z: -0.72, y: F + 1.2 });
  b.box(0.3, 2.4, 0.12, M.darkWood, { x: 4.62, z: 0.72, y: F + 1.2 });
  b.box(0.08, 2.3, 1.3, M.darkWood, { x: 5.25, z: 1.25, y: F + 1.15, ry: 1.2 });
  // roof
  for (const sgn of [-1, 1]) {
    b.box(10.4, 0.16, 4.6, M.roof, { y: top + 0.95, z: sgn * 1.95, rx: sgn * 0.43, uv: [4, 2] });
    capOn(b, 10.3, 4.4, 0, top + 1.07, sgn * 1.9, { rx: sgn * 0.43 });
  }
  // gables
  const gable = new THREE.Shape(); gable.moveTo(-3.7, 0); gable.lineTo(3.7, 0); gable.lineTo(0, 1.75); gable.closePath();
  for (const gx of [-4.6, 4.6]) {
    const g = new THREE.Mesh(new THREE.ExtrudeGeometry(gable, { depth: 0.2, bevelEnabled: false }), M.wood);
    b.add(g, { x: gx - 0.1, y: top, ry: Math.PI / 2 });
  }
  // windows (glass + frames), glow when powered
  const winGlow = new THREE.MeshStandardMaterial({ color: 0x223038, emissive: 0xffb466, emissiveIntensity: 0, roughness: 0.1 });
  for (const [x, z, ry] of [[-1.6, -3.72, 0], [1.6, -3.72, 0], [-1.6, 3.72, 0], [1.6, 3.72, 0], [-4.72, 0, Math.PI / 2]]) {
    b.box(1.3, 1.0, 0.05, winGlow, { x, z, y: F + 1.75, ry, cast: false });
    b.box(1.45, 0.1, 0.12, M.darkWood, { x, z, y: F + 1.25, ry });
    b.box(1.45, 0.1, 0.12, M.darkWood, { x, z, y: F + 2.25, ry });
  }
  stationLights.push({ mat: winGlow, on: 1.6 });
  // steps
  b.box(1.2, 0.25, 1.8, M.darkWood, { x: 5.35, y: 0.12, collide: true });
  // chimney
  b.cyl(0.18, 0.18, 2.2, M.metal, { x: -3.8, y: top + 1.3, z: 2.6 });
  // interior: desk, chair, bed, shelves, stove, board
  b.box(0.9, 0.07, 2.2, M.wood, { x: -3.95, y: F + 0.78, z: -1.6, collide: true });
  for (const [dx, dz] of [[-0.35, -0.95], [0.35, -0.95], [-0.35, 0.95], [0.35, 0.95]]) b.box(0.06, 0.76, 0.06, M.darkWood, { x: -3.95 + dx, y: F + 0.38, z: -1.6 + dz });
  b.box(0.5, 0.06, 0.5, M.darkWood, { x: -3.1, y: F + 0.47, z: -1.4 });
  b.box(0.06, 0.55, 0.5, M.darkWood, { x: -2.85, y: F + 0.75, z: -1.4 });
  b.box(2.0, 0.45, 1.0, M.darkWood, { x: -0.8, y: F + 0.22, z: 2.95, collide: true });
  b.box(1.9, 0.12, 0.9, new THREE.MeshStandardMaterial({ color: 0x5a3a6a, roughness: 1 }), { x: -0.8, y: F + 0.5, z: 2.95 });
  for (let k = 0; k < 3; k++) b.box(2.4, 0.05, 0.4, M.darkWood, { x: 1.8, y: F + 0.9 + k * 0.6, z: -3.3 });
  const rnd = mulberry32(5);
  for (let k = 0; k < 3; k++) for (let i = 0; i < 9; i++) {
    const bc = new THREE.MeshStandardMaterial({ color: new THREE.Color().setHSL(rnd(), 0.35, 0.3), roughness: 0.9 });
    b.box(0.08 + rnd() * 0.05, 0.3 + rnd() * 0.12, 0.28, bc, { x: 0.8 + i * 0.22, y: F + 1.1 + k * 0.6, z: -3.3, cast: false });
  }
  b.cyl(0.35, 0.4, 0.9, M.metal, { x: -3.8, y: F + 0.45, z: 2.6, collide: true });
  b.box(0.05, 1.1, 1.8, M.darkWood, { x: -4.46, y: F + 1.9, z: -1.6 });
  b.box(0.02, 0.3, 0.22, M.paper, { x: -4.42, y: F + 2.05, z: -2.1, cast: false });
  b.box(0.02, 0.28, 0.2, M.paper, { x: -4.42, y: F + 1.8, z: -1.4, cast: false });
  b.box(0.02, 0.25, 0.32, M.paper, { x: -4.42, y: F + 2.0, z: -1.0, cast: false });
  // desk lamp + interior light
  b.cyl(0.12, 0.08, 0.06, M.metal, { x: -4.1, y: F + 0.85, z: -2.4 });
  const bulbMat = new THREE.MeshStandardMaterial({ color: 0x333333, emissive: 0xffc27a, emissiveIntensity: 0 });
  b.cyl(0.11, 0.06, 0.12, bulbMat, { x: -4.1, y: F + 1.25, z: -2.4 });
  stationLights.push({ mat: bulbMat, on: 3 });
  const pl = new THREE.PointLight(0xaec4e8, 5.5, 13, 1.2); pl.position.set(-1.5, F + 2.6, 0); b.group.add(pl);
  stationLights.push({ light: pl, on: 10, warm: 0xffb777 });
  // SCC field-station sign by the door
  const logo = loadImageTexture('brand/scc_lockup_white.png');
  const post = M.darkWood;
  b.box(0.12, 2.2, 0.12, post, { x: 5.4, y: 1.1, z: -2.6 });
  b.box(0.12, 2.2, 0.12, post, { x: 5.4, y: 1.1, z: -4.4 });
  b.box(0.08, 1.05, 2.05, new THREE.MeshStandardMaterial({ color: 0x0d0d12, roughness: 0.6 }), { x: 5.48, y: 1.75, z: -3.5 });
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.52), new THREE.MeshStandardMaterial({ map: logo, transparent: true, roughness: 0.5 }));
  b.add(sign, { x: 5.53, y: 1.95, z: -3.5, ry: Math.PI / 2, cast: false });
  const st = labelTexture([{ t: 'FIELD STATION 01', size: 46 }, { t: 'ELARIA  ·  START CODING CLUB', size: 26, weight: 500, color: '#c9b8ff' }], { w: 512, h: 140, bg: null, border: false });
  const stm = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 0.44), new THREE.MeshStandardMaterial({ map: st, transparent: true }));
  b.add(stm, { x: 5.53, y: 1.48, z: -3.5, ry: Math.PI / 2, cast: false });
  capOn(b, 0.2, 2.2, 5.48, 2.3, -3.5);
  b.finalize();
  return { builder: b, floorY: gy + F, group: b.group };
}

export function buildShed(scene, terrain) {
  const M = mats();
  const s = SITES.shed;
  const gy = terrain.getHeight(s.x, s.z);
  const b = new Builder(scene, s.x, gy, s.z, 0);
  b.box(6.4, 0.3, 4.6, M.concrete, { y: 0.05, collide: true, uv: [2, 2] });
  b.box(0.2, 3, 4.6, M.wood, { x: -3.1, y: 1.6, collide: true, uv: [2, 1] });
  b.box(6.4, 3, 0.2, M.wood, { z: -2.2, y: 1.6, collide: true, uv: [3, 1] });
  b.box(6.4, 3, 0.2, M.wood, { z: 2.2, y: 1.6, collide: true, uv: [3, 1] });
  b.box(6.9, 0.15, 5.2, M.roof, { y: 3.2, rz: -0.08, uv: [3, 2] });
  capOn(b, 6.8, 5.0, 0, 3.32, 0, { rz: -0.08 });
  const fill = new THREE.PointLight(0xc8d4ea, 4, 9, 1.2); fill.position.set(0.5, 2.6, 0.8); b.group.add(fill);
  b.finalize();
  return { builder: b, floorY: gy + 0.2, group: b.group, x: s.x, z: s.z, gy, fill };
}

// Mechanical drawbridge over the river. Raised in winter; lowers when power returns.
export function buildBridge(scene, terrain) {
  const M = mats();
  const z = SITES.bridge.z, cx = riverX(z);
  const span = 13;
  const yL = terrain.getHeight(cx - span - 1, z), yR = terrain.getHeight(cx + span + 1, z);
  const deckY = Math.max(yL, yR, riverY(z) + 1.4) + 0.15;
  const parts = [];
  const cols = [];
  for (const side of [-1, 1]) {
    // abutment
    const ab = new Builder(scene, cx + side * (span + 1.5), 0, z);
    const by = terrain.getHeight(cx + side * (span + 1.5), z);
    ab.box(4, deckY - by + 2, 5.4, M.stone, { y: (deckY + by - 2) / 2, collide: true, uv: [1.5, 1] });
    ab.box(0.5, 4.2, 0.5, M.stone, { x: side * 0.6, y: deckY + 2.1, z: -2.4, collide: true });
    ab.box(0.5, 4.2, 0.5, M.stone, { x: side * 0.6, y: deckY + 2.1, z: 2.4, collide: true });
    ab.cyl(0.6, 0.6, 0.5, M.bronze, { x: side * 0.6, y: deckY + 3.6, z: -2.75, rx: Math.PI / 2 });
    ab.cyl(0.6, 0.6, 0.5, M.bronze, { x: side * 0.6, y: deckY + 3.6, z: 2.75, rx: Math.PI / 2 });
    ab.finalize();
    // deck leaf pivoting at the bank end
    const pivot = new THREE.Group();
    pivot.position.set(cx + side * span, deckY, z);
    scene.add(pivot);
    const leaf = new Builder(pivot, -side * span / 2, 0, 0);
    leaf.box(span, 0.35, 4.2, M.wood, { y: -0.17, uv: [5, 1] });
    for (const rz of [-2, 2]) {
      leaf.box(span, 0.08, 0.08, M.metal, { y: 1.0, z: rz });
      for (let k = 0; k <= 6; k++) leaf.box(0.08, 1.0, 0.08, M.metal, { x: -span / 2 + k * span / 6, y: 0.5, z: rz });
    }
    leaf.box(span, 0.3, 0.3, M.metal, { y: -0.45, z: -1.6 });
    leaf.box(span, 0.3, 0.3, M.metal, { y: -0.45, z: 1.6 });
    const c = addCollider(new THREE.Vector3(Math.min(cx, cx + side * span), deckY - 0.4, z - 2.1), new THREE.Vector3(Math.max(cx, cx + side * span), deckY, z + 2.1), 'bridge');
    const r1 = addCollider(new THREE.Vector3(Math.min(cx, cx + side * span), deckY, z - 2.15), new THREE.Vector3(Math.max(cx, cx + side * span), deckY + 1.1, z - 1.9), 'bridge');
    const r2 = addCollider(new THREE.Vector3(Math.min(cx, cx + side * span), deckY, z + 1.9), new THREE.Vector3(Math.max(cx, cx + side * span), deckY + 1.1, z + 2.15), 'bridge');
    cols.push(c, r1, r2);
    parts.push({ pivot, side });
    // chains (visual)
  }
  const bridge = {
    t: 0, target: 0, deckY,
    set(t) {
      this.t = t;
      const ang = (1 - t) * 1.25;
      for (const p of parts) p.pivot.rotation.z = -p.side * ang;
      for (const c of cols) c.enabled = t > 0.98;
    },
    update(dt) { if (this.t !== this.target) { const d = Math.sign(this.target - this.t) * dt * 0.12; this.set(Math.abs(this.target - this.t) < Math.abs(d) ? this.target : this.t + d); return true; } return false; },
  };
  bridge.set(0);
  return bridge;
}

// Ancient outlet at the top of the waterfall + scattered remnants of the old civilisation
export function buildRuins(scene, terrain, water) {
  const M = mats();
  const top = water.fallTop;
  const o = new Builder(scene, top.x, top.y, top.z - 1.5);
  o.box(3, 8, 6, M.stone, { x: -8, y: 2, collide: true, uv: [1, 2] });
  o.box(3, 8, 6, M.stone, { x: 8, y: 2, collide: true, uv: [1, 2] });
  o.box(19, 2.2, 6, M.stone, { y: 5.6, collide: true, uv: [4, 1] });
  o.box(13, 0.5, 6.5, M.stone, { y: -0.1, collide: true, uv: [3, 1] });
  o.cyl(1.8, 1.8, 0.7, M.bronze, { y: 5.6, z: 3.1, rx: Math.PI / 2, seg: 24 });
  o.box(0.4, 2.4, 0.4, M.bronze, { y: 5.6, z: 3.5 });
  o.finalize();

  const rnd = mulberry32(88);
  const spots = [[-60, 150], [40, 120], [-75, 40], [70, 70], [-40, -30], [80, -10], [-10, -130], [60, -140], [-95, 100], [100, 40]];
  for (const [x, z] of spots) {
    if (!terrain.isClear(x, z, 0)) continue;
    const y = terrain.getHeight(x, z);
    const b = new Builder(scene, x, y, z, rnd() * 6.28);
    if (rnd() < 0.5) {
      // half-buried gear of the Living System
      const gear = new THREE.Group();
      const ring = new THREE.Mesh(new THREE.TorusGeometry(2.2, 0.32, 8, 32), M.bronze); gear.add(ring);
      for (let k = 0; k < 16; k++) { const t = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.6, 0.55), M.bronze); const a = k / 16 * Math.PI * 2; t.position.set(Math.cos(a) * 2.55, Math.sin(a) * 2.55, 0); t.rotation.z = a; gear.add(t); }
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.6, 12), M.bronze); hub.rotation.x = Math.PI / 2; gear.add(hub);
      for (let k = 0; k < 4; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 4.2, 0.2), M.bronze); sp.rotation.z = k * Math.PI / 4; gear.add(sp); }
      gear.traverse(m => { m.castShadow = true; m.receiveShadow = true; });
      b.add(gear, { y: 1.1, rx: 0.25, rz: 0.15 });
      b.box(1.4, 1.6, 0.9, M.stone, { x: 0, y: 0.4, z: -0.7, collide: true });
    } else {
      // broken pylon with a bronze collar
      const h = 3 + rnd() * 3;
      b.box(1.2, h, 1.2, M.stone, { y: h / 2 - 0.3, collide: true, rz: (rnd() - 0.5) * 0.15, uv: [1, h / 3] });
      b.cyl(0.95, 0.95, 0.35, M.bronze, { y: h * 0.65, seg: 20 });
      b.box(1.0, 0.8, 1.0, M.stone, { x: 1.6, y: 0.2, rz: 0.5, ry: 0.4, collide: true });
    }
    b.finalize();
  }
}

// Wooden waymarkers at trail junctions
export function buildSignposts(scene, terrain) {
  const M = mats();
  const posts = [
    { x: SITES.spawn.x - 4, z: SITES.spawn.z - 10, signs: [['FIELD STATION', SITES.station], ['VALLEY CORE', SITES.core]] },
    { x: riverX(96) - 17, z: 99, signs: [['BRIDGE', SITES.bridge], ['VALLEY CORE', SITES.core]] },
    { x: riverX(50) + 31, z: 47, signs: [['WEIRS', SITES.sluice], ['BRIDGE', SITES.bridge]] },
    { x: riverX(-40) + 37, z: -37, signs: [['RELAY HUB', SITES.hub], ['WEIRS', SITES.sluice]] },
  ];
  for (const p of posts) {
    const y = terrain.getHeight(p.x, p.z);
    const b = new Builder(scene, p.x, y, p.z);
    b.box(0.14, 2.4, 0.14, M.darkWood, { y: 1.2, collide: true });
    capOn(b, 0.2, 0.2, 0, 2.45, 0);
    p.signs.forEach(([name, tgt], i) => {
      const ang = Math.atan2(-(tgt.z - p.z), tgt.x - p.x);
      const t = labelTexture([{ t: name, size: 46 }], { w: 512, h: 96, bg: '#5a3d26', fg: '#f1e6d0', border: false });
      const mat = new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 });
      const arm = new THREE.Group(); arm.position.set(0, 1.95 - i * 0.38, 0); arm.rotation.y = ang; b.group.add(arm);
      const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.28, 0.05), [M.darkWood, M.darkWood, M.darkWood, M.darkWood, mat, mat]);
      plank.position.x = 0.75; plank.castShadow = true; arm.add(plank);
    });
    b.finalize();
  }
}

import * as THREE from 'three';
import { mats, glowMat, Builder } from '../world/builder.js';
import { SITES } from '../world/layout.js';
import { placeNote, labelPlane, makeButton, makeLever } from './common.js';
import { state, addLog } from '../core/store.js';

const MODULES = [
  { id: 'NETWORK', deps: ['POWER'], sig: 'e910' },
  { id: 'AI MODEL', deps: ['SENSORS', 'DATABASE'], sig: '91af' },
  { id: 'POWER', deps: [], sig: 'a3f1' },
  { id: 'UPDATE-7', deps: ['NETWORK'], sig: '5e0b', rogue: true },
  { id: 'DATABASE', deps: ['POWER', 'NETWORK'], sig: 'c05e' },
  { id: 'WATER', deps: ['POWER'], sig: '7c22' },
  { id: 'SENSORS', deps: ['NETWORK'], sig: '4b8d' },
];

function spriteLabel(text, color = '#9ee6ff') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const g = c.getContext('2d');
  g.fillStyle = 'rgba(5,10,40,0.75)'; g.fillRect(0, 0, 512, 128); g.strokeStyle = '#0310ff'; g.lineWidth = 6; g.strokeRect(3, 3, 506, 122);
  g.font = '600 46px monospace'; g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(text, 256, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: false, transparent: true })); s.scale.set(1.6, 0.4, 1); s.renderOrder = 11;
  return s;
}

// AUTUMN — dependencies, testing, cybersecurity, AI fundamentals, integration.
export class AutumnPuzzle {
  constructor(g) {
    this.g = g;
    const P = this.P = state.puzzles.autumn ||= { running: {}, quarantined: {}, solved: false };
    const M = mats();
    const s = SITES.core;
    const gy = g.terrain.getHeight(s.x, s.z);
    this.gy = gy;
    const b = new Builder(g.scene, s.x, gy, s.z, 0);
    this.b = b;
    b.cyl(10, 10.4, 0.4, M.stone, { y: -0.05, collide: false, seg: 48 });
    b.cyl(3.2, 3.4, 0.5, M.stone, { y: 0.5, seg: 32, collide: true });
    this.snowDisc = new THREE.Mesh(new THREE.CylinderGeometry(10.05, 10.05, 0.06, 48), mats().snowCap); this.snowDisc.position.y = 0.17; this.snowDisc.receiveShadow = true; b.group.add(this.snowDisc);
    // rings of the dormant mechanism
    this.rings = [];
    for (let k = 0; k < 3; k++) {
      const r = new THREE.Mesh(new THREE.TorusGeometry(2.6 - k * 0.5, 0.12, 10, 64), M.bronze);
      r.position.y = 3.2; r.rotation.set(Math.PI / 2 + k * 0.6, k * 1.1, 0); r.castShadow = true; b.group.add(r); this.rings.push(r);
    }
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2; b.box(0.35, 3.6, 0.35, M.stone, { x: Math.cos(a) * 2.9, z: Math.sin(a) * 2.9, y: 2.3, collide: true, uv: [0.3, 1] }); }
    this.seedMat = new THREE.MeshStandardMaterial({ color: 0x1c1420, emissive: 0xd517db, emissiveIntensity: 0, roughness: 0.3, metalness: 0.4 });
    this.seed = new THREE.Mesh(new THREE.IcosahedronGeometry(0.75, 3), this.seedMat); this.seed.position.y = 3.2; b.group.add(this.seed);
    this.coreLight = new THREE.PointLight(0xd517db, 0, 30, 1.5); this.coreLight.position.y = 3.5; b.group.add(this.coreLight);
    // ice shell (winter)
    this.ice = new THREE.Mesh(new THREE.SphereGeometry(3.4, 24, 16, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xcfe3ee, roughness: 0.15, transparent: true, opacity: 0.75 }));
    this.ice.scale.y = 1.35; this.ice.position.y = 0.6; b.group.add(this.ice);
    // integration console (south of centre)
    const con = new THREE.Group(); con.position.set(0, 0.75, 3.6); b.group.add(con);
    const cb = new THREE.Mesh(new THREE.BoxGeometry(1.4, 1.1, 0.6), M.bronze); cb.position.y = 0.2; cb.castShadow = true; con.add(cb);
    this.intBtn = makeButton(0xd517db); this.intBtn.group.position.set(0, 0.62, 0.05); this.intBtn.group.rotation.x = -Math.PI / 2 + 0.3; con.add(this.intBtn.group);
    const it = labelPlane([{ t: 'INTEGRATION TEST', size: 60 }], 1.2, 0.16, { bg: '#120c18', fg: '#f3d7ff', pw: 1024, ph: 136, border: false });
    it.position.set(0, 0.5, 0.31); con.add(it);
    g.ix.add(con, {
      range: 2.6,
      prompt: () => state.stage < 3 ? 'The Core is sealed and silent' : P.solved ? null : 'Run INTEGRATION TEST',
      action: () => this.integrate(),
    });
    // lectern with manifest + portable terminal
    b.box(0.5, 1.1, 0.4, M.darkWood, { x: -2.4, y: 0.55 + 0.3, z: 6.4, collide: true });
    b.box(0.7, 0.05, 0.5, M.darkWood, { x: -2.4, y: 1.45, z: 6.4, rx: -0.35 });
    placeNote(g, b.group, 'autumnManifest', new THREE.Vector3(-2.4, 1.5, 6.4), [-Math.PI / 2 + 0.35, 0, 0], [0.32, 0.42]);
    placeNote(g, b.group, 'autumnAI', new THREE.Vector3(7.8, 0.5, -3.5), [-Math.PI / 2, 0, 1.0]);
    placeNote(g, b.group, 'autumnLore', new THREE.Vector3(-8.2, 0.5, -2.0), [-Math.PI / 2, 0, 2.0]);
    this.termProp = new THREE.Group();
    const tb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.22), new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.4 }));
    const ts = new THREE.Mesh(new THREE.PlaneGeometry(0.28, 0.18), glowMat(0x0310ff, 0.5)); ts.rotation.x = -Math.PI / 2; ts.position.y = 0.017;
    this.termProp.add(tb, ts); this.termProp.position.set(-1.7, 1.45, 6.4); this.termProp.rotation.x = -0.35; b.group.add(this.termProp);
    this.termProp.visible = !state.tools.terminal;
    g.ix.add(this.termProp, {
      range: 2.5, enabled: () => !state.tools.terminal && state.stage >= 3,
      prompt: () => 'Pick up — Portable Terminal',
      action: () => g.inspect.open({ make: () => this.termProp.clone(), title: 'Portable Terminal', text: 'It pairs with the Core and lists every module: what it depends on, whether it is running, and whether its signature is trusted.', onTake: () => { this.termProp.visible = false; g.giveTool('terminal'); } }),
    });

    // pedestals
    this.mods = {};
    MODULES.forEach((m, i) => {
      const a = (i / MODULES.length) * Math.PI * 2 + Math.PI / 2 + 0.45;
      const x = Math.cos(a) * 6.8, z = Math.sin(a) * 6.8;
      const grp = new THREE.Group(); grp.position.set(x, 0.15, z); grp.rotation.y = Math.atan2(-x, -z); b.group.add(grp);
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.9), M.stone); col.position.y = 0.55; col.castShadow = true; grp.add(col);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 0.7), new THREE.MeshStandardMaterial({ color: m.rogue ? 0x3b3f48 : 0x5a4a36, metalness: 0.7, roughness: 0.4 }));
      box.position.y = 1.35; box.castShadow = true; grp.add(box);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.07, 12, 10), glowMat(0x222222, 0)); lamp.position.set(0, 1.68, 0); grp.add(lamp);
      const name = labelPlane([{ t: m.id, size: 70 }], 0.8, 0.16, { bg: '#16120e', fg: '#f1e2c4', pw: 512, ph: 102, border: false });
      name.position.set(0, 0.95, 0.456); grp.add(name);
      const btn = makeButton(0x3c9f5a); btn.group.position.set(-0.2, 0.62, 0.46); grp.add(btn.group);
      const lev = makeLever('QUARANTINE', { color: 0xc0392b }); lev.group.scale.setScalar(0.7); lev.group.position.set(0.25, 0.62, 0.48); grp.add(lev.group);
      const sig = spriteLabel(`SIG ${m.sig}`, '#9ee6ff'); sig.position.set(x, 2.6, z); b.group.add(sig);
      g.scanVisuals.push({ obj: sig, when: () => state.stage >= 3 });
      const mod = { ...m, grp, box, lamp, btn, lev, x, z };
      this.mods[m.id] = mod;
      lev.set(!!P.quarantined[m.id]); lev.angle = lev.on ? 0.7 : -0.7;
      g.ix.add(btn.group, {
        range: 2.4,
        prompt: () => state.stage < 3 ? null : P.solved ? null : P.quarantined[m.id] ? `${m.id} — quarantined` : P.running[m.id] ? `${m.id} — running (press to stop)` : `BOOT ${m.id}`,
        action: () => this.press(mod),
      });
      g.ix.add(lev.group, {
        range: 2.4,
        prompt: () => state.stage < 3 || P.solved ? null : P.quarantined[m.id] ? `Release ${m.id} from quarantine` : `Quarantine ${m.id}`,
        action: () => this.quarantine(mod),
      });
    });
    // dependency links (scanner only)
    const center = new THREE.Vector3(0, 1.8, 0);
    for (const m of MODULES) for (const d of m.deps) {
      const A = this.mods[d], B = this.mods[m.id];
      const a = new THREE.Vector3(A.x, 1.9, A.z), c = new THREE.Vector3(B.x, 1.9, B.z);
      const mid = a.clone().lerp(c, 0.5).lerp(center, 0.35); mid.y = 2.8;
      const curve = new THREE.QuadraticBezierCurve3(a, mid, c);
      const pts = curve.getPoints(30);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: B.rogue ? 0xff5a5a : 0x4d6bff, transparent: true, opacity: 0.9, depthTest: false }));
      line.renderOrder = 10; b.group.add(line);
      // arrow head at dependent end
      const head = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.25, 8), new THREE.MeshBasicMaterial({ color: B.rogue ? 0xff5a5a : 0x4d6bff, depthTest: false }));
      head.position.copy(pts[pts.length - 2]); head.lookAt(pts[pts.length - 1]); head.rotateX(Math.PI / 2); head.renderOrder = 10; b.group.add(head);
      g.scanVisuals.push({ obj: line, when: () => state.stage >= 3 }, { obj: head, when: () => state.stage >= 3 });
    }
    b.finalize();
    this.buildBloom();
    this.refresh();
    if (P.solved) this.applySolved(true);
  }
  wp(o) { return o.getWorldPosition(new THREE.Vector3()); }
  objective() { return this.P.solved ? null : { pos: new THREE.Vector3(SITES.core.x, 0, SITES.core.z), label: 'Core' }; }
  refresh() {
    const P = this.P;
    for (const id in this.mods) {
      const m = this.mods[id];
      const c = P.quarantined[id] ? 0xff2a2a : P.running[id] ? (m.rogue ? 0xff9a2a : 0x3cff6a) : 0x222222;
      m.lamp.material.emissive.set(c); m.lamp.material.emissiveIntensity = (P.quarantined[id] || P.running[id]) ? 2.5 : 0;
      m.lev.set(!!P.quarantined[id]);
      m.box.position.y = P.quarantined[id] ? 1.12 : 1.35;
    }
  }
  stopCascade(id) {
    const P = this.P; if (!P.running[id]) return [];
    delete P.running[id]; const stopped = [id];
    for (const m of MODULES) if (P.running[m.id] && m.deps.includes(id)) stopped.push(...this.stopCascade(m.id));
    return stopped;
  }
  press(mod) {
    const P = this.P, g = this.g;
    if (state.stage < 3 || P.solved) return;
    mod.btn.press(); g.audio.click(this.wp(mod.grp));
    if (P.quarantined[mod.id]) return;
    if (P.running[mod.id]) {
      const st = this.stopCascade(mod.id);
      if (st.length > 1) g.hud.toast(`Stopping ${mod.id} also stopped: ${st.slice(1).join(', ')}`);
      this.refresh(); g.save(); return;
    }
    const missing = mod.deps.filter(d => !P.running[d]);
    if (missing.length) {
      g.audio.fault(this.wp(mod.box)); g.fx.sparks(this.wp(mod.box));
      addLog('error', `${mod.id} failed to start`, `${mod.id} depends on ${mod.deps.join(' and ')}. Not running: ${missing.join(', ')}. Start the dependencies first — this ordering is called a topological sort of the dependency graph.`);
      g.hud.toast(`${mod.id}: missing ${missing.join(', ')}`, 'error');
      return;
    }
    if (mod.rogue) {
      g.audio.fault(this.wp(mod.box)); g.fx.sparks(this.wp(mod.box)); g.fx.sparks(this.wp(this.seed));
      for (const id in P.running) delete P.running[id];
      addLog('error', 'Untrusted module executed', `UPDATE-7 has signature 5e0b, which is not in the manifest. It ran with full access and crashed every module. Verify integrity BEFORE executing code you did not write — then quarantine anything you cannot trust.`);
      g.hud.toast('UPDATE-7 crashed the Core — all modules down', 'error');
      this.refresh(); g.save(); return;
    }
    P.running[mod.id] = true;
    g.audio.clunk(this.wp(mod.box), 1.4);
    this.refresh(); g.save();
  }
  quarantine(mod) {
    const P = this.P, g = this.g;
    if (state.stage < 3 || P.solved) return;
    if (P.quarantined[mod.id]) delete P.quarantined[mod.id];
    else {
      P.quarantined[mod.id] = true;
      const st = this.stopCascade(mod.id);
      if (st.length > 1) g.hud.toast(`Quarantine stopped: ${st.slice(1).join(', ')}`);
    }
    g.audio.clunk(this.wp(mod.grp), 0.7);
    this.refresh(); g.save();
  }
  integrate() {
    const P = this.P, g = this.g;
    if (state.stage < 3 || P.solved) return;
    this.intBtn.press();
    const fails = [];
    for (const m of MODULES) {
      if (m.rogue) { if (!P.quarantined[m.id]) fails.push(`✗ ${m.id}: signature ${m.sig} not in manifest — still attached to the bus. Quarantine it.`); continue; }
      if (P.quarantined[m.id]) fails.push(`✗ ${m.id}: quarantined, but it is a trusted, required module.`);
      else if (!P.running[m.id]) fails.push(`✗ ${m.id}: not running.`);
    }
    if (fails.length) {
      g.audio.fault(this.wp(this.seed));
      addLog('error', `Integration test: ${fails.length} check${fails.length > 1 ? 's' : ''} failed`, fails.join('\n') + '\n\nAn integration test checks that every part works TOGETHER, not just on its own.');
      g.hud.toast(`Integration test failed (${fails.length}) — see logbook`, 'error');
      return;
    }
    P.solved = true;
    addLog('lesson', 'All systems integrated', 'Power → Network → Sensors and Database → AI Model, with Water alongside: a valid topological order. The untrusted module stayed quarantined. Every test passed. The Living System is whole again.');
    g.save();
    g.finale();
  }
  buildBloom() {
    // The Last Bloom: a giant flower that rises from the Core at the end.
    const grp = new THREE.Group(); grp.position.set(0, 3.2, 0); this.b.group.add(grp);
    const N = 12;
    const petalGeo = new THREE.PlaneGeometry(1.6, 4.2, 6, 16);
    const p = petalGeo.attributes.position; const col = new Float32Array(p.count * 3);
    const base = new THREE.Color(0x6b0acb), mid = new THREE.Color(0xd517db), tip = new THREE.Color(0xfff0fb);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i) + 2.1; const t = y / 4.2;
      const w = Math.sin(Math.min(1, t * 1.15) * Math.PI) * 0.9 + 0.1;
      const cup = -(x * x) * 0.35 + t * t * 1.4;
      p.setXYZ(i, x * w, y, cup);
      const c = t < 0.5 ? base.clone().lerp(mid, t * 2) : mid.clone().lerp(tip, (t - 0.5) * 2);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    petalGeo.setAttribute('color', new THREE.BufferAttribute(col, 3)); petalGeo.computeVertexNormals();
    const pm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.55, emissive: 0x3a0a40, emissiveIntensity: 0.4 });
    this.petals = [];
    for (let layer = 0; layer < 2; layer++) for (let i = 0; i < N; i++) {
      const piv = new THREE.Group(); piv.rotation.y = (i / N) * Math.PI * 2 + layer * Math.PI / N; grp.add(piv);
      const m = new THREE.Mesh(petalGeo, pm); m.castShadow = true; m.scale.setScalar(layer ? 0.75 : 1); piv.add(m);
      this.petals.push({ piv, m, layer });
    }
    this.bloom = grp; this.bloomT = 0; grp.visible = false;
  }
  applySolved(instant) {
    this.P.solved = true;
    for (const m of MODULES) if (!m.rogue) this.P.running[m.id] = true;
    this.refresh();
    this.bloom.visible = true; if (instant) this.bloomT = 1;
    this.seedMat.emissiveIntensity = 2.2; this.coreLight.intensity = 30;
  }
  update(dt, t, P) {
    // ice shell melts with the season
    this.ice.visible = P.snow > 0.02; this.snowDisc.visible = P.snow > 0.3; this.ice.material.opacity = 0.75 * P.snow;
    const any = Object.keys(this.P.running).length;
    const spin = this.P.solved ? 0.6 : any * 0.05;
    this.rings.forEach((r, k) => { r.rotation.z += dt * spin * (k % 2 ? -1 : 1) * (1 + k * 0.3); });
    if (!this.P.solved) { this.seedMat.emissiveIntensity = any * 0.15 * (0.7 + 0.3 * Math.sin(t * 2)); this.coreLight.intensity = any * 1.5; }
    if (this.bloom.visible) {
      this.bloomT = Math.min(1, this.bloomT + dt / 9);
      const e = 1 - Math.pow(1 - this.bloomT, 3);
      this.bloom.scale.setScalar(0.2 + e * 1.6);
      this.bloom.position.y = 3.2 + e * 1.5;
      for (const pt of this.petals) pt.m.rotation.x = -(0.15 + e * (pt.layer ? 0.55 : 0.95)) + Math.sin(t * 0.8 + pt.piv.rotation.y) * 0.03;
      this.bloom.rotation.y += dt * 0.05;
    }
  }
}

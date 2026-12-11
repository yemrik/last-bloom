import * as THREE from 'three';
import { mats, glowMat, Builder } from '../world/builder.js';
import { SITES } from '../world/layout.js';
import { makeLever, placeNote, labelPlane } from './common.js';
import { state, addLog } from '../core/store.js';

const START = [2, 4, 1, 5, 3];
function inversions(h) { let n = 0; for (let i = 0; i < h.length; i++) for (let j = i + 1; j < h.length; j++) if (h[i] < h[j]) n++; return n; }

// SPRING — variables, arrays, loops, sorting. Order the five weirs so water cascades.
export class SpringPuzzle {
  constructor(g) {
    this.g = g;
    const P = this.P = state.puzzles.spring ||= { h: START.slice(), swaps: 0, repaired: false, solved: false, toolTaken: false };
    const M = mats();
    const s = SITES.sluice;
    const gy = g.terrain.getHeight(s.x, s.z);
    const b = new Builder(g.scene, s.x, gy, s.z, 0);
    this.b = b;
    // channel
    b.box(16, 0.3, 1.6, M.stone, { y: 0.15, collide: true, uv: [6, 1] });
    b.box(16, 1.7, 0.3, M.stone, { y: 0.85, z: -0.95, collide: true, uv: [6, 1] });
    b.box(16, 0.9, 0.3, M.stone, { y: 0.45, z: 0.95, collide: true, uv: [6, 0.5] });
    // inlet cistern (east)
    b.box(2.2, 2.2, 2.6, M.stone, { x: 9, y: 1.1, collide: true, uv: [1, 1] });
    b.cyl(0.25, 0.25, 1.4, M.bronze, { x: 9, y: 2.4, z: 0, rz: Math.PI / 2 });
    // walkway on the south side
    b.box(16, 0.2, 2.2, M.darkWood, { y: 0.1, z: 2.2, collide: true, uv: [6, 1] });
    // gates
    this.gates = [];
    this.gx = [5.5, 3, 0.5, -2, -4.5];
    const gateMat = new THREE.MeshStandardMaterial({ color: 0x6f6a60, map: M.stone.map, roughness: 0.9 });
    for (let i = 0; i < 5; i++) {
      const grp = new THREE.Group(); b.group.add(grp);
      const val = P.h[i];
      const slab = new THREE.Mesh(new THREE.BoxGeometry(0.3, 1, 1.25), gateMat); slab.castShadow = true; grp.add(slab);
      const plate = labelPlane([{ t: String(val), size: 150 }], 0.36, 0.36, { bg: '#2b2620', fg: '#f1d9a6', pw: 256, ph: 256 });
      plate.position.set(0, 0, 0.64); grp.add(plate);
      const g0 = { grp, slab, plate, val, x: this.gx[i], y: 0, anim: null };
      this.gates.push(g0);
    }
    this.layoutGates(true);
    // index markers on the channel wall
    for (let i = 0; i < 5; i++) { const t = labelPlane([{ t: `[${i}]`, size: 100 }], 0.4, 0.2, { bg: null, fg: '#e8dcc4', pw: 256, ph: 128, border: false }); t.position.set(this.gx[i], 0.6, 1.11); b.group.add(t); }
    // cranks between gates
    this.cranks = [];
    for (let i = 0; i < 4; i++) {
      const x = (this.gx[i] + this.gx[i + 1]) / 2;
      const post = b.box(0.18, 1.0, 0.18, M.darkWood, { x, y: 0.7, z: 1.5, collide: true });
      const wheel = new THREE.Group(); wheel.position.set(x, 1.25, 1.62); b.group.add(wheel);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.025, 8, 24), i === 2 && !P.repaired ? new THREE.MeshStandardMaterial({ color: 0x6b3b22, roughness: 0.9 }) : M.brass);
      wheel.add(rim);
      for (let k = 0; k < 3; k++) { const sp = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.025, 0.025), rim.material); sp.rotation.z = k * Math.PI / 3; wheel.add(sp); }
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.14, 8), M.darkWood); handle.rotation.x = Math.PI / 2; handle.position.set(0.22, 0, 0.07); wheel.add(handle);
      const cr = { wheel, rim, i, spin: 0 };
      this.cranks.push(cr);
      const repair = () => {
        P.repaired = true; rim.material = M.brass; wheel.children.forEach(c => { if (c.material !== M.darkWood) c.material = M.brass; });
        g.audio.clunk(this.wp(wheel), 1.5); g.fx.sparks(this.wp(wheel));
        addLog('lesson', 'Crank repaired', 'A broken dependency blocks everything downstream of it — the sort could not finish until this swap was possible.');
        g.hud.toast('Crank repaired'); g.save();
      };
      const jammed = () => i === 2 && !P.repaired;
      g.ix.add(wheel, {
        range: 2.6,
        hold: () => (jammed() && state.tools.repair ? 1.6 : 0),
        prompt: () => {
          if (state.stage < 1) return 'Frozen solid';
          if (P.solved) return null;
          if (jammed()) return state.tools.repair ? 'Hold E — repair the jammed crank' : 'Crank jammed — rusted solid. Find a tool.';
          return `Swap h[${i}] ↔ h[${i + 1}]`;
        },
        action: () => { if (jammed()) { if (state.tools.repair) { g.selectTool('repair'); repair(); } } else this.swap(i); },
      });
    }
    // test lever at the inlet
    this.lever = makeLever('TEST FLOW', { color: 0x2f6aa0 });
    this.lever.group.position.set(7.6, 1.3, 1.36); b.group.add(this.lever.group);
    g.ix.add(this.lever.group, { range: 2.6, prompt: () => state.stage < 1 ? 'Frozen solid' : P.solved ? null : 'Pull — TEST FLOW', action: () => this.test() });
    // array display terminal (west end)
    const stand = b.box(0.15, 1.3, 0.15, M.metal, { x: -7.2, y: 0.65, z: 2.6, collide: true });
    const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 512;
    this.screen = { c: sc, g: sc.getContext('2d'), t: new THREE.CanvasTexture(sc) }; this.screen.t.colorSpace = THREE.SRGBColorSpace;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 0.7), new THREE.MeshStandardMaterial({ map: this.screen.t, emissive: 0xffffff, emissiveMap: this.screen.t, emissiveIntensity: 0.55 }));
    scr.position.set(-7.2, 1.55, 2.68); scr.rotation.x = -0.2; b.group.add(scr);
    const frame = b.box(1.5, 0.8, 0.06, M.metal, { x: -7.2, y: 1.55, z: 2.64, rx: -0.2 });
    placeNote(g, b.group, 'springWeirs', new THREE.Vector3(-6.2, 1.33, 2.6), [-1.1, 0, 0]);
    // tool box with the repair tool
    const tb = b.box(0.8, 0.45, 0.45, M.paint, { x: 6.5, y: 0.42, z: 3.0, collide: true, round: 0.03 });
    this.toolProp = new THREE.Group();
    const h = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.32, 10), new THREE.MeshStandardMaterial({ color: 0x2b2b2b })); h.rotation.z = Math.PI / 2;
    const head = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.016, 6, 12, Math.PI * 1.5), M.metal); head.position.x = 0.28; head.rotation.y = Math.PI / 2;
    const band = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.036, 0.04, 10), new THREE.MeshStandardMaterial({ color: 0x6b0acb })); band.rotation.z = Math.PI / 2; band.position.x = -0.1;
    this.toolProp.add(h, head, band); this.toolProp.position.set(6.5, 0.68, 3.0); b.group.add(this.toolProp);
    this.toolProp.visible = !state.tools.repair;
    g.ix.add(this.toolProp, {
      range: 2.6, enabled: () => !state.tools.repair,
      prompt: () => 'Pick up — Repair Tool',
      action: () => g.inspect.open({ make: () => this.toolProp.clone(), title: 'Repair Tool', text: 'A ratcheting multi-tool, worn smooth at the grip. Hold it to a broken mechanism and work it free.', onTake: () => { this.toolProp.visible = false; g.giveTool('repair'); } }),
    });
    // bench + lore note
    b.box(1.8, 0.1, 0.5, M.darkWood, { x: -2, y: 0.5, z: 3.8, collide: true });
    b.box(0.1, 0.45, 0.45, M.darkWood, { x: -2.8, y: 0.25, z: 3.8 });
    b.box(0.1, 0.45, 0.45, M.darkWood, { x: -1.2, y: 0.25, z: 3.8 });
    placeNote(g, b.group, 'springLore', new THREE.Vector3(-2.2, 0.56, 3.8), [-Math.PI / 2, 0, 0.4], [0.2, 0.26]);
    b.finalize();

    // water segments: inlet + 4 between gates + outlet
    this.waterMat = new THREE.MeshStandardMaterial({ color: 0x2c6a78, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.85 });
    this.segs = [];
    const edges = [8, ...this.gx, -8];
    for (let j = 0; j < 6; j++) {
      const x0 = edges[j], x1 = edges[j + 1];
      const m = new THREE.Mesh(new THREE.BoxGeometry(Math.abs(x0 - x1) - 0.3, 1, 1.3), this.waterMat);
      m.position.set((x0 + x1) / 2, 0.3, 0); m.scale.y = 0.001; m.visible = false; b.group.add(m);
      this.segs.push({ m, level: 0, target: 0 });
    }
    this.flowQ = []; this.flowT = 0;
    this.drawScreen();
    if (P.solved) this.applySolved();
  }
  wp(o) { return o.getWorldPosition(new THREE.Vector3()); }
  gateTop(v) { return 0.3 + v * 0.26; }
  layoutGates(instant) {
    this.P.h.forEach((v, i) => {
      const G = this.gates.find(gt => gt.val === v);
      G.targetX = this.gx[i];
      G.slab.scale.y = this.gateTop(v) - 0.3 + 0.0001; G.slab.position.y = 0.3 + G.slab.scale.y / 2;
      G.plate.position.y = this.gateTop(v) - 0.25;
      if (instant) { G.grp.position.x = G.targetX; }
    });
  }
  objective() { return this.P.solved ? null : { pos: new THREE.Vector3(SITES.sluice.x, 0, SITES.sluice.z), label: 'Weirs' }; }
  drawScreen(msg) {
    const { g, t } = this.screen, P = this.P;
    g.fillStyle = '#0b0d14'; g.fillRect(0, 0, 1024, 512);
    g.fillStyle = '#6b0acb'; g.fillRect(0, 0, 1024, 10);
    g.font = '600 40px Montserrat, monospace'; g.fillStyle = '#9aa3b8'; g.fillText('WEIR CONTROLLER', 40, 70);
    g.font = '700 64px monospace'; g.fillStyle = '#ffffff';
    g.fillText('h = [' + P.h.join(', ') + ']', 40, 180);
    g.font = '500 36px monospace'; g.fillStyle = '#c9b8ff';
    g.fillText('swaps: ' + P.swaps + '    out-of-order pairs: ' + inversions(P.h), 40, 260);
    g.fillStyle = msg && msg.ok ? '#7dffa0' : '#ffb27a';
    g.font = '500 32px monospace';
    const lines = (msg ? msg.text : 'rule: h[i] > h[i+1] for every i').match(/.{1,52}(\s|$)/g) || [];
    lines.slice(0, 4).forEach((l, k) => g.fillText(l.trim(), 40, 340 + k * 44));
    t.needsUpdate = true;
  }
  swap(i) {
    const P = this.P, g = this.g;
    if (state.stage < 1 || P.solved || this.busy) return;
    if (i === 2 && !P.repaired) return;
    const h = P.h; const wasOrdered = h[i] > h[i + 1];
    [h[i], h[i + 1]] = [h[i + 1], h[i]];
    P.swaps++; state.stats.swaps++;
    this.cranks[i].spin = 1;
    this.layoutGates(false);
    this.busy = 0.9;
    g.audio.clunk(this.wp(this.cranks[i].wheel), 0.8);
    g.audio.burst({ buf: g.audio.brown, type: 'lowpass', freq: 300, dur: 0.8, gain: 0.25, pos: this.wp(this.cranks[i].wheel) });
    for (const s of this.segs) { s.target = 0; }
    this.drawScreen(wasOrdered ? { text: `h[${i}] and h[${i + 1}] were already in order — this swap added an out-of-order pair.` } : { text: `swapped index ${i} and ${i + 1}`, ok: true });
    g.save();
  }
  test() {
    const P = this.P, g = this.g;
    if (state.stage < 1 || P.solved || this.flowQ.length) return;
    this.lever.set(true); setTimeout(() => this.lever.set(false), 900);
    g.audio.clunk(this.wp(this.lever.group));
    const h = P.h;
    for (const s of this.segs) { s.target = 0; s.level = 0; }
    this.flowQ = [{ j: 0, lvl: this.gateTop(h[0]) }];
    let fail = -1;
    for (let i = 0; i < 4; i++) {
      if (h[i] > h[i + 1]) this.flowQ.push({ j: i + 1, lvl: this.gateTop(h[i + 1]) });
      else { fail = i; break; }
    }
    if (fail < 0) this.flowQ.push({ j: 5, lvl: 0.55 });
    this.flowFail = fail; this.flowT = 0.2;
  }
  finishTest() {
    const P = this.P, g = this.g, h = P.h, i = this.flowFail;
    if (i >= 0) {
      const at = this.wp(this.gates.find(gt => gt.val === h[i + 1]).grp).add(new THREE.Vector3(0, this.gateTop(h[i]), 0));
      g.fx.splash(at); g.audio.burst({ buf: g.audio.pink, freq: 700, dur: 0.8, gain: 0.3, pos: at });
      addLog('error', `Flow stopped at index ${i + 1}`, `h[${i}] = ${h[i]} is not greater than h[${i + 1}] = ${h[i + 1]}, so the water backs up behind gate [${i + 1}]. The test reports the FIRST failing index — like a failing assertion. Fix that pair, then run the test again.`);
      this.drawScreen({ text: `FAIL at i=${i}: h[${i}]=${h[i]} is not > h[${i + 1}]=${h[i + 1]}` });
      g.hud.toast(`Flow blocked at index ${i + 1}`, 'error');
    } else this.solve();
  }
  solve() {
    const P = this.P, g = this.g;
    P.solved = true;
    const opt = P.swaps <= 6;
    addLog('lesson', 'The weirs cascade', `Sorted: [${P.h.join(', ')}] in ${P.swaps} swaps (minimum possible: 6). Each swap of an out-of-order NEIGHBOUR pair removes exactly one out-of-order pair, which is why bubble sort needs exactly as many swaps as there are inversions. ${opt ? 'You found an optimal sequence.' : 'Extra swaps undid earlier progress — the loop condition (h[i] < h[i+1]) is what prevents that.'}`);
    this.drawScreen({ text: 'ALL GATES PASS — channel open', ok: true });
    g.hud.toast('Water floods the terraces…', 'success');
    this.applySolved();
    g.save();
    for (let k = 0; k < 8; k++) setTimeout(() => g.fx.pollen(this.wp(this.segs[5].m).add(new THREE.Vector3((Math.random() - 0.5) * 20, 0.5, 4 + Math.random() * 8)), 25), k * 300);
    setTimeout(() => g.advanceSeason(2), 3000);
  }
  applySolved() {
    const h = this.P.h;
    this.segs.forEach((s, j) => { s.m.visible = true; s.target = j === 0 ? this.gateTop(h[0]) : j === 5 ? 0.55 : this.gateTop(h[j]); });
    this.P.solved = true;
    this.drawScreen({ text: 'ALL GATES PASS — channel open', ok: true });
  }
  update(dt, t) {
    this.lever.update(dt);
    if (this.busy) this.busy = Math.max(0, this.busy - dt);
    for (const G of this.gates) {
      const dx = G.targetX - G.grp.position.x;
      if (Math.abs(dx) > 0.001) {
        G.grp.position.x += dx * Math.min(1, dt * 5);
        G.grp.position.y = Math.min(1.2, Math.abs(dx) * 0.8); // lift while moving
      } else G.grp.position.y = 0;
    }
    for (const c of this.cranks) { if (c.spin > 0) { c.spin -= dt * 1.2; c.wheel.rotation.z += dt * 8; } }
    if (this.flowQ.length) {
      this.flowT -= dt;
      if (this.flowT <= 0) {
        const q = this.flowQ.shift(); const s = this.segs[q.j]; s.m.visible = true; s.target = q.lvl;
        this.g.audio.burst({ buf: this.g.audio.pink, freq: 900, dur: 0.9, gain: 0.18, pos: this.wp(s.m) });
        this.flowT = 0.85;
        if (!this.flowQ.length) setTimeout(() => this.finishTest(), 700);
      }
    }
    for (const s of this.segs) {
      s.level += (s.target - s.level) * Math.min(1, dt * 2);
      s.m.scale.y = Math.max(0.001, s.level - 0.3); s.m.position.y = 0.3 + s.m.scale.y / 2;
      if (s.level < 0.31 && s.target === 0) s.m.visible = false;
      if (this.P.solved && s.m.visible && Math.random() < dt * 1.5) this.g.fx.emit(this.wp(s.m).add(new THREE.Vector3(0, s.m.scale.y / 2, 0)), { n: 2, color: [0.85, 0.92, 1], speed: 0.4, up: 0.6, life: 0.5, size: 0.08 });
    }
    if (!this.P.solved && state.stage >= 1 && !this.flowQ.length && this.segs.every(s => s.target === 0)) {
      // trickle in the inlet so the system reads as "waiting for you"
      const s = this.segs[0]; s.m.visible = true; s.target = 0.45;
    }
  }
}

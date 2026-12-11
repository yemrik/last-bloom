import * as THREE from 'three';
import { mats, glowMat, Builder } from '../world/builder.js';
import { SITES, riverX, riverY } from '../world/layout.js';
import { makeLever, placeNote, labelPlane } from './common.js';
import { state, addLog } from '../core/store.js';
import { stationLights } from '../world/structures.js';

// WINTER — sequencing, conditions, inputs/outputs, debugging.
// Restart heat exchanger G-1 by running its startup procedure in the right order.
export class WinterPuzzle {
  constructor(g, station, shed) {
    this.g = g; this.station = station; this.shed = shed;
    const P = state.puzzles.winter ||= { fuseFound: false, fuseIn: false, solved: false };
    this.P = P;
    const M = mats();

    // --- Station interior: arrival log, scanner, scanner card
    const sg = station.group, F = 0.45;
    placeNote(g, sg, 'arrival', new THREE.Vector3(-3.95, F + 0.82, -1.25), [-Math.PI / 2, 0, 0.3]);
    placeNote(g, sg, 'scannerManual', new THREE.Vector3(-3.85, F + 0.82, -0.75), [-Math.PI / 2, 0, -0.2], [0.18, 0.24]);
    this.scannerProp = new THREE.Group();
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.06, 0.3), new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.45 }));
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.222, 0.015, 0.04), new THREE.MeshStandardMaterial({ color: 0x6b0acb }));
    strip.position.z = 0.11;
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.17, 0.13), glowMat(0x0310ff, 0.6)); scr.rotation.x = -Math.PI / 2; scr.position.set(0, 0.031, -0.03);
    this.scannerProp.add(body, strip, scr);
    this.scannerProp.position.set(-3.95, F + 0.85, -2.0); this.scannerProp.rotation.y = 0.4;
    sg.add(this.scannerProp);
    this.scannerProp.visible = !state.tools.scanner;
    g.ix.add(this.scannerProp, {
      enabled: () => !state.tools.scanner, range: 2.6,
      prompt: () => 'Pick up — Field Scanner',
      action: () => g.inspect.open({
        make: () => this.scannerProp.clone(), title: 'Field Scanner',
        text: 'A hand-held sensor. Its screen flickers awake in your palm. It reveals what the eye cannot: buried objects, cable runs and the links between machines.',
        onTake: () => { this.scannerProp.visible = false; g.giveTool('scanner'); },
      }),
    });

    // --- Shed: generator + control panel
    const sh = shed.group, fy = 0.2;
    const gen = new Builder(sh, -0.6, fy, -0.9);
    gen.box(2.2, 1.3, 1.3, M.paint, { y: 0.65, collide: true, round: 0.06 });
    gen.cyl(0.45, 0.45, 1.9, M.metal, { y: 1.75, rz: Math.PI / 2, x: 0.1, seg: 20 });
    gen.cyl(0.1, 0.1, 2.4, M.metal, { x: -0.8, y: 2.4, z: 0.2 });
    gen.cyl(0.18, 0.18, 0.3, M.brass, { x: 0.8, y: 1.35, z: 0.66, rx: Math.PI / 2 });
    gen.finalize();
    this.genGroup = gen.group;
    this.exhaust = new THREE.Vector3();
    // panel on the back wall facing +x
    const panel = new THREE.Group(); panel.position.set(-2.95, fy + 1.45, 0.9); panel.rotation.y = Math.PI / 2; sh.add(panel);
    const board = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.25, 0.08), M.metal); board.castShadow = true; panel.add(board);
    const title = labelPlane([{ t: 'HEAT EXCHANGER  G-1', size: 54 }], 1.2, 0.12, { bg: '#16181b', pw: 1024, ph: 102, border: false });
    title.position.set(-0.2, 0.52, 0.045); panel.add(title);
    // levers
    const names = ['FUEL VALVE', 'IGNITION', 'PRESSURE VENT', 'CIRC. PUMP'];
    const keys = ['fuel', 'ignite', 'vent', 'pump'];
    this.levers = {};
    keys.forEach((k, i) => {
      const L = makeLever(names[i], { color: [0x8a1f1f, 0xb8631c, 0x2f6aa0, 0x2e7d43][i] });
      L.group.position.set(-0.72 + i * 0.4, -0.12, 0.06); panel.add(L.group);
      this.levers[k] = L;
      g.ix.add(L.group, {
        range: 2.4,
        prompt: () => !this.P.fuseIn ? `${names[i]} — no power (fuse slot empty)` : this.P.solved ? `${names[i]} — running` : `${L.on ? 'Close' : 'Pull'} — ${names[i]}`,
        action: () => this.pull(k),
      });
    });
    // gauge
    const gauge = new THREE.Group(); gauge.position.set(0.72, 0.12, 0.05); panel.add(gauge);
    const gc = document.createElement('canvas'); gc.width = gc.height = 256; const gx = gc.getContext('2d');
    gx.fillStyle = '#e9e4d6'; gx.beginPath(); gx.arc(128, 128, 124, 0, 7); gx.fill();
    gx.lineWidth = 26;
    const arc = (a0, a1, c) => { gx.strokeStyle = c; gx.beginPath(); gx.arc(128, 128, 92, a0, a1); gx.stroke(); };
    arc(Math.PI * 0.75, Math.PI * 1.75, '#3c8f4c'); arc(Math.PI * 1.75, Math.PI * 2.25, '#c0392b');
    gx.fillStyle = '#222'; gx.font = '700 26px Montserrat, sans-serif'; gx.textAlign = 'center'; gx.fillText('PRESSURE', 128, 190);
    const gt = new THREE.CanvasTexture(gc); gt.colorSpace = THREE.SRGBColorSpace;
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.2, 32), new THREE.MeshStandardMaterial({ map: gt, roughness: 0.4 }));
    gauge.add(face);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.02, 8, 32), M.brass); gauge.add(rim);
    this.needle = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.16, 0.01), new THREE.MeshStandardMaterial({ color: 0x111111 }));
    this.needle.geometry.translate(0, 0.07, 0); this.needle.position.z = 0.01; gauge.add(this.needle);
    // status lamp
    this.status = new THREE.Mesh(new THREE.SphereGeometry(0.06, 14, 10), glowMat(0x222222, 0)); this.status.position.set(0.72, -0.35, 0.06); panel.add(this.status);
    // fuse slot
    this.slot = new THREE.Group(); this.slot.position.set(0.72, 0.43, 0.05); panel.add(this.slot);
    const slotBox = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.06), M.rubber); this.slot.add(slotBox);
    this.fuseInSlot = this.makeFuse(); this.fuseInSlot.rotation.z = Math.PI / 2; this.fuseInSlot.position.z = 0.03; this.slot.add(this.fuseInSlot);
    this.fuseInSlot.visible = P.fuseIn;
    g.ix.add(this.slot, {
      range: 2.4,
      prompt: () => P.fuseIn ? null : state.inventory.includes('fuse') ? 'Insert fuse (INPUT)' : 'Fuse slot — empty',
      action: () => {
        if (P.fuseIn || !state.inventory.includes('fuse')) return;
        state.inventory = state.inventory.filter(x => x !== 'fuse'); P.fuseIn = true; this.fuseInSlot.visible = true;
        g.viewmodel.setHeld(null); g.audio.clunk(this.worldPos(this.slot), 2); this.status.material.emissive.set(0xffaa00); this.status.material.emissiveIntensity = 1.5;
        g.hud.toast('Panel powered. The levers are live now.'); g.save();
      },
    });
    placeNote(g, panel, 'procedure', new THREE.Vector3(-1.25, 0.15, 0.05), [0, 0, 0.04], [0.3, 0.42]);

    // --- Conduit pipe from shed to the river (visual + steam when running)
    const pts = [];
    const sx = shed.x + 3.2, sz = shed.z + 0.5, ex = riverX(sz) - 9.5;
    for (let k = 0; k <= 12; k++) { const x = THREE.MathUtils.lerp(sx, ex, k / 12); pts.push(new THREE.Vector3(x, g.terrain.getHeight(x, sz) + 0.25, sz)); }
    this.pipeMat = new THREE.MeshStandardMaterial({ color: 0x8a7a66, metalness: 0.35, roughness: 0.6, emissive: 0xff6a1a, emissiveIntensity: 0 });
    const pipe = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.22, 10), this.pipeMat);
    pipe.castShadow = true; g.scene.add(pipe);
    this.pipeEnd = pts[pts.length - 1].clone();

    // --- Pole P-3 with the buried fuse
    const px = shed.x - 18, pz = shed.z + 10;
    const py = g.terrain.getHeight(px, pz);
    const pole = new Builder(g.scene, px, py, pz, 0.3);
    pole.box(0.28, 7, 0.28, M.darkWood, { y: 3.5, collide: true, rz: 0.06 });
    pole.box(2.2, 0.18, 0.18, M.darkWood, { y: 6.4 });
    pole.box(0.4, 0.5, 0.3, M.paint, { y: 4.0, z: 0.25 });
    const tag = labelPlane([{ t: 'P-3', size: 90 }], 0.3, 0.18, { bg: '#ddd5c0', fg: '#222', pw: 256, ph: 154, border: false });
    pole.add(tag, { y: 2.2, z: 0.15, cast: false });
    pole.finalize();
    const mound = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), mats().snowCap);
    mound.scale.set(1.1, 0.45, 0.9); mound.position.set(px + 1.2, py - 0.05, pz + 0.8); g.scene.add(mound);
    this.mound = mound;
    this.buried = this.makeFuse(); this.buried.position.set(px + 1.2, py + 0.25, pz + 0.8); this.buried.rotation.set(0.3, 0.5, 1.2);
    g.scene.add(this.buried);
    // scanner-only highlight
    this.scanMark = new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 12), new THREE.MeshBasicMaterial({ color: 0x0310ff, transparent: true, opacity: 0.35, depthTest: false }));
    this.scanMark.position.copy(this.buried.position); this.scanMark.renderOrder = 10; g.scene.add(this.scanMark);
    g.scanVisuals.push({ obj: this.scanMark, when: () => !P.fuseFound });
    this.buried.visible = false;
    g.ix.add(mound, {
      range: 3, scanOnly: true, enabled: () => !P.fuseFound,
      prompt: () => 'Dig out buried object',
      action: () => {
        g.audio.step('snow', 6); g.audio.step('snow', 6);
        g.fx.emit(this.buried.position, { n: 30, color: [0.95, 0.97, 1], speed: 1.2, up: 2, life: 1, size: 0.15 });
        g.inspect.open({
          make: () => this.makeFuse(), title: 'Ceramic fuse — 20 A',
          text: 'Stamped "G-1 / 20A". Without it the generator panel has no input at all. It belongs in the slot on the shed panel.',
          onTake: () => { P.fuseFound = true; state.inventory.push('fuse'); g.viewmodel.setHeld(this.makeFuse()); g.hud.toast('Fuse added to inventory'); g.save(); },
        });
      },
    });
    this.mound.visible = !P.fuseFound;

    this.pressure = 0; this.faultT = 0; this.running = false;
    if (P.solved) this.applySolved(true);
  }
  worldPos(o) { return o.getWorldPosition(new THREE.Vector3()); }
  makeFuse() {
    const f = new THREE.Group();
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.12, 14), new THREE.MeshStandardMaterial({ color: 0xe8e0cc, roughness: 0.4 }));
    const a = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.025, 14), mats().brass); a.position.y = 0.06;
    const b = a.clone(); b.position.y = -0.06;
    f.add(c, a, b); return f;
  }
  objective() {
    if (this.P.solved) return null;
    if (!state.tools.scanner) return { pos: new THREE.Vector3(SITES.station.x, 0, SITES.station.z), label: 'Station' };
    if (!this.P.fuseFound) return { pos: this.mound.position, label: 'P-3' };
    return { pos: new THREE.Vector3(SITES.shed.x, 0, SITES.shed.z), label: 'Generator' };
  }
  fault(title, text) {
    const pos = this.worldPos(this.status);
    this.g.audio.fault(pos); this.g.fx.sparks(pos);
    this.status.material.emissive.set(0xff2a2a); this.status.material.emissiveIntensity = 3;
    addLog('error', title, text);
    this.g.hud.toast(title, 'error');
    this.faultT = 1.4;
  }
  pull(k) {
    const P = this.P, g = this.g, L = this.levers;
    if (!P.fuseIn || P.solved || this.faultT > 0) { g.audio.click(this.worldPos(L[k].group)); return; }
    const on = !L[k].on;
    L[k].set(on); g.audio.clunk(this.worldPos(L[k].group), 1);
    if (!on) return;
    if (k === 'ignite') {
      if (!L.fuel.on) return this.fault('Ignition with no fuel', 'Step 3 ran before step 2. A program executes instructions in order: ignition needs fuel to already be flowing. Reset, then follow the sequence.');
      g.audio.burst({ freq: 400, q: 0.6, dur: 1.2, gain: 0.3, pos: this.worldPos(this.genGroup) });
      g.audio.startHum(this.worldPos(this.genGroup));
      this.running = true;
      if (!L.vent.on) this.pressure = Math.max(this.pressure, 0.78); // pressure spikes on ignition
    }
    if (k === 'pump') {
      if (!L.ignite.on || !L.fuel.on) return this.fault('Pump started cold', 'The pump moves heat that does not exist yet: OUTPUT before PROCESSING. Steps 2 and 3 must run before step 5.');
      if (this.pressure > 0.7) return this.fault('Pump started while pressure was RED', 'Step 4 is a CONDITION: IF the needle is red, open the vent first. You skipped the check. Read the state, then decide — that is what an if-statement does.');
      this.solve();
    }
  }
  solve() {
    const P = this.P, g = this.g;
    P.solved = true; this.running = true;
    this.status.material.emissive.set(0x3cff6a); this.status.material.emissiveIntensity = 3;
    g.audio.steam(this.pipeEnd, 3);
    addLog('lesson', 'G-1 is running', 'You executed a program: an INPUT (fuse), an ordered SEQUENCE of steps, a CONDITION (if pressure is red → vent) and an OUTPUT (heat). When it failed, you read the error and fixed the order. That is debugging.');
    g.hud.toast('Heat flows down the conduit…', 'success');
    this.applySolved(false);
    g.save();
    setTimeout(() => g.advanceSeason(1), 3500);
  }
  applySolved(instant) {
    for (const k in this.levers) { this.levers[k].set(true); if (instant) this.levers[k].angle = 0.7; }
    this.fuseInSlot.visible = true; this.running = true;
    this.status.material.emissive.set(0x3cff6a); this.status.material.emissiveIntensity = 3;
    this.pipeMat.emissiveIntensity = 0.35;
    for (const s of stationLights) { if (s.mat) s.mat.emissiveIntensity = s.on; if (s.light) { s.light.intensity = s.on; if (s.warm) s.light.color.set(s.warm); } }
    if (this.shed.fill) { this.shed.fill.color.set(0xffc08a); this.shed.fill.intensity = 6; }
    this.g.bridge.target = 1; if (instant) this.g.bridge.set(1);
    if (!instant) this.g.audio.clunk(new THREE.Vector3(SITES.bridge.x, 0, SITES.bridge.z), 0.6);
    else this.g.onAudio(() => this.g.audio.startHum(this.worldPos(this.genGroup)));
  }
  update(dt, t) {
    const L = this.levers;
    for (const k in L) L[k].update(dt);
    // pressure model
    let target = 0;
    if (this.running && L.fuel.on && L.ignite.on) target = L.vent.on ? 0.45 : 0.92;
    if (this.P.solved) target = 0.5;
    this.pressure += (target - this.pressure) * Math.min(1, dt * (target > this.pressure ? 0.8 : 0.9));
    this.needle.rotation.z = Math.PI * 0.75 - this.pressure * Math.PI * 1.5;
    for (const k in L) L[k].light(L[k].on ? (k === 'pump' && this.P.solved ? 0x3cff6a : 0xffaa00) : 0x222222, L[k].on ? 1.6 : 0);
    if (this.faultT > 0) {
      this.faultT -= dt;
      if (this.faultT <= 0) { for (const k in L) L[k].set(false); this.running = false; this.pressure = 0; this.status.material.emissive.set(0xffaa00); this.status.material.emissiveIntensity = 1.5; }
    }
    if (this.running && Math.random() < dt * 3) this.g.fx.steam(this.worldPos(this.genGroup).add(new THREE.Vector3(-0.8, 3.6, 0.2)), 2);
    if (this.P.solved && Math.random() < dt * 2) this.g.fx.steam(this.pipeEnd, 3);
    if (this.running && this.genGroup) this.genGroup.position.x = -0.6 + Math.sin(t * 60) * 0.004;
  }
}

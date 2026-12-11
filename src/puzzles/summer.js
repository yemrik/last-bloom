import * as THREE from 'three';
import { mats, glowMat, Builder } from '../world/builder.js';
import { SITES } from '../world/layout.js';
import { placeNote, labelPlane } from './common.js';
import { state, addLog } from '../core/store.js';

const PORTS = [
  { id: 'A', cidr: '10.20.0.0/16' },
  { id: 'B', cidr: '10.20.4.0/24' },
  { id: 'C', cidr: '192.168.7.0/24' },
];
function ip2n(ip) { return ip.split('.').reduce((a, o) => ((a << 8) | (+o)) >>> 0, 0) >>> 0; }
export function inSubnet(ip, cidr) {
  const [net, bits] = cidr.split('/'); const b = +bits;
  const mask = b === 0 ? 0 : (0xffffffff << (32 - b)) >>> 0;
  return ((ip2n(ip) & mask) >>> 0) === ((ip2n(net) & mask) >>> 0);
}

// SUMMER — networking, IP addressing, subnets, data organisation.
export class SummerPuzzle {
  constructor(g) {
    this.g = g;
    const P = this.P = state.puzzles.summer ||= { repaired: {}, plugged: {}, solved: false };
    const M = mats();
    const s = SITES.hub;
    const gy = g.terrain.getHeight(s.x, s.z);
    const b = new Builder(g.scene, s.x, gy, s.z, 0);
    this.b = b;
    // Relay hub pavilion (open to the south)
    b.box(9, 0.35, 7, M.concrete, { y: 0.1, collide: true, uv: [3, 2] });
    b.box(9, 3.6, 0.4, M.stone, { y: 2.1, z: -3.3, collide: true, uv: [3, 1.2] });
    b.box(0.4, 3.6, 7, M.stone, { x: -4.3, y: 2.1, collide: true, uv: [2, 1.2] });
    b.box(0.4, 3.6, 7, M.stone, { x: 4.3, y: 2.1, collide: true, uv: [2, 1.2] });
    b.box(0.5, 3.6, 0.5, M.stone, { x: -4.3, y: 2.1, z: 3.3, collide: true });
    b.box(9.8, 0.4, 7.8, M.stone, { y: 4.1, uv: [3, 2] });
    b.cyl(1.2, 1.2, 0.3, M.bronze, { y: 4.4, seg: 24 });
    b.cyl(0.08, 0.08, 4, M.metal, { y: 6.4 });
    const hubTitle = labelPlane([{ t: 'RELAY HUB', size: 80 }, { t: 'Living System · Network Layer', size: 34, weight: 500, color: '#c9b8ff' }], 2.6, 0.6, { bg: '#121317', pw: 1024, ph: 236 });
    b.add(hubTitle, { y: 3.5, z: -3.08, cast: false });
    // patch panel
    const panel = new THREE.Group(); panel.position.set(0.6, 1.65, -3.05); b.group.add(panel);
    panel.add(new THREE.Mesh(new THREE.BoxGeometry(3.6, 1.5, 0.1), M.metal));
    this.ports = PORTS.map((p, i) => {
      const grp = new THREE.Group(); grp.position.set(-1.1 + i * 1.1, -0.15, 0.06); panel.add(grp);
      grp.add(new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.42, 0.06), M.rubber));
      const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 16), new THREE.MeshStandardMaterial({ color: 0x050505 })); hole.rotation.x = Math.PI / 2; hole.position.z = 0.02; grp.add(hole);
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), glowMat(0x222222, 0)); lamp.position.set(0, -0.3, 0.02); grp.add(lamp);
      const lab = labelPlane([{ t: 'PORT ' + p.id, size: 48 }, { t: p.cidr, size: 44, color: '#9ee6ff' }], 0.95, 0.34, { bg: '#0e1014', pw: 512, ph: 184 });
      lab.position.set(0, 0.45, 0.02); grp.add(lab);
      const port = { ...p, grp, lamp, cable: P.plugged[p.id] || null };
      g.ix.add(grp, {
        range: 2.5,
        prompt: () => {
          if (state.stage < 2) return 'No signal';
          if (P.solved) return null;
          if (this.holding && !port.cable) return `Plug cable ${this.holding} into PORT ${p.id} (${p.cidr})`;
          if (port.cable && !this.holding) return `Unplug cable ${port.cable} from PORT ${p.id}`;
          if (port.cable && this.holding) return `Swap: plug ${this.holding} into PORT ${p.id} (takes ${port.cable})`;
          return `PORT ${p.id} — ${p.cidr}`;
        },
        action: () => this.portAction(port),
      });
      return port;
    });
    // cable conduit + hanging cable ends (left side of the panel)
    b.box(0.3, 0.3, 0.3, M.metal, { x: -2.6, y: 3.0, z: -2.9 });
    this.cables = {};
    SITES.towers.forEach((t, i) => {
      const hang = new THREE.Vector3(-2.6 + (i - 1) * 0.28, 1.3, -2.7);
      const plug = this.makePlug(t.id);
      plug.position.copy(hang); b.group.add(plug);
      const tube = new THREE.Mesh(new THREE.BufferGeometry(), M.cable); tube.castShadow = true; b.group.add(tube);
      const c = { id: t.id, tower: t, hang, plug, tube };
      this.cables[t.id] = c;
      g.ix.add(plug, {
        range: 2.5,
        prompt: () => {
          if (state.stage < 2) return null;
          if (P.solved || this.holding || this.pluggedPort(t.id)) return null;
          return P.repaired[t.id] ? `Take cable ${t.id} — ${t.name} (${t.ip})` : `Cable ${t.id} — ${t.name}: no link. Repair the tower.`;
        },
        action: () => { if (P.repaired[t.id]) this.take(t.id); },
      });
    });
    // table with detector + notes
    b.box(1.6, 0.08, 0.8, M.darkWood, { x: 2.8, y: 0.95, z: -1.5, collide: true });
    for (const [dx, dz] of [[-0.7, -0.3], [0.7, -0.3], [-0.7, 0.3], [0.7, 0.3]]) b.box(0.06, 0.9, 0.06, M.darkWood, { x: 2.8 + dx, y: 0.5, z: -1.5 + dz });
    placeNote(g, b.group, 'summerNet', new THREE.Vector3(-1.7, 1.75, -3.08), [0, 0, 0.03], [0.3, 0.42]);
    placeNote(g, b.group, 'summerDB', new THREE.Vector3(3.3, 1.0, -1.55), [-Math.PI / 2, 0, 0.2]);
    this.detProp = new THREE.Group();
    const db = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.06, 0.24), new THREE.MeshStandardMaterial({ color: 0x2a2d33, metalness: 0.6, roughness: 0.45 }));
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.008, 0.3, 6), M.metal); ant.position.set(0.05, 0.15, -0.08);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.014), glowMat(0xd517db, 2)); tip.position.set(0.05, 0.3, -0.08);
    this.detProp.add(db, ant, tip); this.detProp.position.set(2.4, 1.03, -1.5); b.group.add(this.detProp);
    this.detProp.visible = !state.tools.detector;
    g.ix.add(this.detProp, {
      range: 2.5, enabled: () => !state.tools.detector,
      prompt: () => 'Pick up — Signal Detector',
      action: () => g.inspect.open({ make: () => this.detProp.clone(), title: 'Signal Detector', text: 'Tuned to the carrier of the relay towers. The closer a dead tower, the faster it chirps; its arrow points the way.', onTake: () => { this.detProp.visible = false; g.giveTool('detector'); } }),
    });
    const fill = new THREE.PointLight(0xdfe6f2, 5, 11, 1.2); fill.position.set(0, 3.2, -1); b.group.add(fill);
    b.finalize();

    // Towers
    this.towers = SITES.towers.map(t => this.buildTower(t));
    // scanner: show cable routes from towers to hub
    for (const T of this.towers) {
      const a = new THREE.Vector3(T.t.x, T.gy + 1, T.t.z), c = new THREE.Vector3(s.x - 2.6, gy + 3, s.z - 2.9);
      const mid = a.clone().lerp(c, 0.5); mid.y = Math.max(a.y, c.y) + 2;
      const pts = new THREE.QuadraticBezierCurve3(a, mid, c).getPoints(40);
      const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0x4d6bff, dashSize: 1.2, gapSize: 0.6, transparent: true, opacity: 0.9, depthTest: false }));
      line.computeLineDistances(); line.renderOrder = 10; g.scene.add(line);
      g.scanVisuals.push({ obj: line, when: () => state.stage >= 2 });
    }
    this.holding = null; this.testT = 0;
    for (const id in this.cables) this.placeCable(id);
    if (P.solved) this.applySolved();
  }
  wp(o) { return o.getWorldPosition(new THREE.Vector3()); }
  makePlug(id) {
    const M = mats(); const g = new THREE.Group();
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.18, 12), M.rubber); g.add(body);
    const tipm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.06, 10), M.brass); tipm.position.y = -0.12; g.add(tipm);
    const tag = labelPlane([{ t: id, size: 150 }], 0.12, 0.12, { bg: '#ddd5c0', fg: '#111', pw: 256, ph: 256, border: false });
    tag.position.set(0, 0.02, 0.052); g.add(tag);
    return g;
  }
  pluggedPort(id) { return this.ports.find(p => p.cable === id); }
  placeCable(id) {
    const c = this.cables[id], port = this.pluggedPort(id);
    const from = new THREE.Vector3(-2.6, 2.9, -2.85);
    let to;
    if (this.holding === id) { c.plug.visible = false; c.tube.visible = false; return; }
    c.plug.visible = true; c.tube.visible = true;
    if (port) { to = port.grp.position.clone().add(new THREE.Vector3(0.6, 1.65, -2.92)); c.plug.position.copy(to); c.plug.rotation.set(Math.PI / 2, 0, 0); }
    else { to = c.hang.clone(); c.plug.position.copy(to); c.plug.rotation.set(0, 0, 0); }
    const mid = from.clone().lerp(to, 0.5); mid.y = Math.min(from.y, to.y) - 0.5; mid.z += 0.15;
    c.tube.geometry.dispose();
    c.tube.geometry = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([from, mid, to.clone().add(new THREE.Vector3(0, port ? 0 : 0.09, port ? -0.05 : 0))]), 24, 0.025, 6);
  }
  take(id) {
    this.holding = id; this.placeCable(id);
    const p = this.makePlug(id); p.rotation.x = -0.6; this.g.viewmodel.setHeld(p);
    this.g.audio.click(this.wp(this.cables[id].plug));
  }
  portAction(port) {
    const P = this.P, g = this.g;
    if (state.stage < 2 || P.solved) return;
    if (this.holding && !port.cable) {
      port.cable = this.holding; P.plugged[port.id] = this.holding; const id = this.holding; this.holding = null;
      g.viewmodel.setHeld(null); this.placeCable(id); g.audio.clunk(this.wp(port.grp), 2.5);
      port.lamp.material.emissive.set(0xffaa00); port.lamp.material.emissiveIntensity = 2;
      if (this.ports.every(p => p.cable)) this.testT = 1.2;
      g.save();
    } else if (this.holding && port.cable) {
      const out = port.cable, inn = this.holding;
      port.cable = inn; P.plugged[port.id] = inn; this.holding = null;
      this.placeCable(inn); g.audio.clunk(this.wp(port.grp), 2.5);
      this.take(out); this.placeCable(out); g.save();
    } else if (!this.holding && port.cable) {
      const id = port.cable; port.cable = null; delete P.plugged[port.id];
      port.lamp.material.emissiveIntensity = 0; this.take(id); g.save();
    }
  }
  runTest() {
    const g = this.g; let ok = true; const lines = [];
    for (const p of this.ports) {
      const t = SITES.towers.find(x => x.id === p.cable);
      const fits = inSubnet(t.ip, p.cidr);
      p.lamp.material.emissive.set(fits ? 0x3cff6a : 0xff2a2a); p.lamp.material.emissiveIntensity = 2.5;
      if (!fits) {
        ok = false;
        const [net, bits] = p.cidr.split('/');
        const oct = +bits / 8;
        lines.push(`${t.name} (${t.ip}) is not in ${p.cidr}: a /${bits} requires the first ${oct} octet${oct > 1 ? 's' : ''} (${net.split('.').slice(0, oct).join('.')}) to match, but this address starts ${t.ip.split('.').slice(0, oct).join('.')}.`);
      } else if (p.id === 'A' && inSubnet(t.ip, '10.20.4.0/24')) {
        lines.push(`${t.name} (${t.ip}) does fit 10.20.0.0/16, but it also fits the more specific 10.20.4.0/24 on port B — routers choose the longest matching prefix.`);
      }
    }
    if (ok) return this.solve();
    g.audio.fault(this.wp(this.ports[1].grp));
    addLog('error', 'Packets dropped at the hub', lines.join('\n\n'));
    g.hud.toast('Routing test failed — check the logbook (J)', 'error');
  }
  solve() {
    const P = this.P, g = this.g;
    P.solved = true;
    addLog('lesson', 'The network is up', 'Every tower now sits in the subnet that matches its address: 10.20.4.77 → 10.20.4.0/24 (port B, the longest prefix), 10.20.9.3 → 10.20.0.0/16 (port A), 192.168.7.130 → 192.168.7.0/24 (port C). Addresses identify; subnet masks group; routers match prefixes.');
    g.hud.toast('Signals race across the valley…', 'success');
    this.applySolved();
    g.save();
    setTimeout(() => g.advanceSeason(3), 3500);
  }
  applySolved() {
    this.P.solved = true;
    for (const p of this.ports) { p.lamp.material.emissive.set(0x3cff6a); p.lamp.material.emissiveIntensity = 2.5; }
    // light beams between towers and hub
    const hub = new THREE.Vector3(SITES.hub.x, this.g.terrain.getHeight(SITES.hub.x, SITES.hub.z) + 8, SITES.hub.z);
    this.beams = this.towers.map(T => {
      const a = T.top.clone();
      const geo = new THREE.BufferGeometry().setFromPoints([a, hub]);
      const l = new THREE.Line(geo, new THREE.LineBasicMaterial({ color: 0xd517db, transparent: true, opacity: 0.0 }));
      this.g.scene.add(l); return l;
    });
  }
  buildTower(t) {
    const g = this.g, M = mats(), P = this.P;
    const gy = g.terrain.getHeight(t.x, t.z);
    const b = new Builder(g.scene, t.x, gy, t.z, Math.atan2(SITES.hub.x - t.x, SITES.hub.z - t.z));
    const H = 15;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.1, H, 6), M.metal);
      leg.position.set(sx * 0.9, H / 2, sz * 0.9); leg.rotation.set(sz * 0.05, 0, -sx * 0.05); leg.castShadow = true; b.group.add(leg);
    }
    for (let k = 1; k < 7; k++) {
      const y = k * 2.1, w = 1.8 - y * 0.1;
      for (const r of [0, Math.PI / 2]) { const br = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, 0.06), M.metal); br.position.set(0, y, 0); br.rotation.y = r; br.position.z = r ? 0 : 0.9 - y * 0.05; b.group.add(br); const br2 = br.clone(); br2.position.z = r ? 0 : -(0.9 - y * 0.05); if (r) br2.position.x = 0; b.group.add(br2); }
    }
    b.box(1.4, 0.12, 1.4, M.metal, { y: H - 0.3 });
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 10, 0, Math.PI * 2, 0, Math.PI / 3), new THREE.MeshStandardMaterial({ color: 0xd8d8d0, roughness: 0.5, side: THREE.DoubleSide }));
    dish.rotation.x = Math.PI / 2 + 0.2; b.add(dish, { y: H - 1.4, z: 0.6 });
    b.cyl(0.03, 0.03, 3, M.metal, { y: H + 1.2 });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), glowMat(0x330000, 0)); b.add(beacon, { y: H + 2.75, cast: false });
    // base cabinet
    const cab = b.box(1.1, 1.5, 0.7, M.paint, { y: 0.75, z: 1.6, collide: true, round: 0.04 });
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 10, 8), glowMat(0xff3300, 1)); b.add(lamp, { y: 1.35, z: 1.97, cast: false });
    const plate = labelPlane([{ t: t.name, size: 56 }, { t: 'ip: ' + t.ip, size: 52, color: '#9ee6ff' }], 0.9, 0.36, { bg: '#0e1014', pw: 512, ph: 205 });
    b.add(plate, { y: 0.9, z: 1.96, cast: false });
    b.box(4, 0.25, 4, M.concrete, { y: 0.05, collide: true });
    b.finalize();
    const T = { t, b, gy, beacon, lamp, plate, cab, top: new THREE.Vector3(t.x, gy + H + 2.75, t.z) };
    plate.visible = !!P.repaired[t.id];
    g.ix.add(cab, {
      range: 2.8,
      hold: () => (state.stage >= 2 && !P.repaired[t.id] && state.tools.repair ? 2.0 : 0),
      prompt: () => {
        if (P.repaired[t.id]) return null;
        if (state.stage < 2) return `${t.name} relay — dead, iced over`;
        return state.tools.repair ? `Hold E — repair ${t.name} relay` : `${t.name} relay — burnt out. You need a repair tool.`;
      },
      action: () => { if (state.tools.repair && state.stage >= 2) { g.selectTool('repair'); this.repairTower(T); } },
    });
    if (P.repaired[t.id]) this.lightTower(T);
    return T;
  }
  repairTower(T) {
    const g = this.g;
    this.P.repaired[T.t.id] = true; this.lightTower(T);
    g.audio.clunk(this.wp(T.cab), 1.2); g.fx.sparks(this.wp(T.cab).add(new THREE.Vector3(0, 0.6, 0)));
    addLog('lesson', `${T.t.name} online`, `Tower object { id: "${T.t.id}", name: "${T.t.name}", ip: "${T.t.ip}", status: ONLINE }. Its cable at the hub now carries a link.`);
    g.hud.toast(`${T.t.name} online — ip ${T.t.ip}`, 'success'); g.save();
  }
  lightTower(T) { T.plate.visible = true; T.lamp.material.emissive.set(0x3cff6a); T.beacon.material.emissive.set(0xff2020); T.on = true; }
  nearestDead(pos) {
    let best = null, bd = 1e9;
    for (const T of this.towers) { if (this.P.repaired[T.t.id]) continue; const d = Math.hypot(T.t.x - pos.x, T.t.z - pos.z); if (d < bd) { bd = d; best = T; } }
    return best ? { T: best, d: bd } : null;
  }
  objective(pos) {
    if (this.P.solved) return null;
    const n = this.nearestDead(pos);
    if (n && state.tools.detector) return null; // the detector guides you to towers
    return { pos: new THREE.Vector3(SITES.hub.x, 0, SITES.hub.z), label: 'Relay Hub' };
  }
  update(dt, t) {
    for (const T of this.towers) if (T.on) T.beacon.material.emissiveIntensity = (Math.sin(t * 3 + T.t.x) > 0.6 ? 3 : 0.3);
    if (this.testT > 0) { this.testT -= dt; if (this.testT <= 0) this.runTest(); }
    if (this.beams) this.beams.forEach((l, i) => { l.material.opacity = 0.25 + 0.25 * Math.sin(t * 4 + i * 2); });
  }
}

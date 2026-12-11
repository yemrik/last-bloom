import * as THREE from 'three';
import { mats, glowMat } from '../world/builder.js';
import { labelTexture } from '../core/textures.js';
import { NOTES } from '../content/notes.js';
import { state } from '../core/store.js';

export function labelPlane(lines, w, h, opts = {}) {
  const t = labelTexture(lines, { w: opts.pw || 512, h: opts.ph || Math.round(512 * h / w), ...opts });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: t, transparent: !opts.bg && opts.bg !== undefined, roughness: 0.7 }));
  m.userData.tex = t;
  return m;
}

// A pull lever mounted on a plate. Rotation animates toward the target state.
export function makeLever(label, { color = 0x8a1f1f } = {}) {
  const M = mats();
  const g = new THREE.Group();
  const plate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.46, 0.06), M.metal); plate.castShadow = true; g.add(plate);
  const pivot = new THREE.Group(); pivot.position.set(0, -0.05, 0.05); g.add(pivot);
  const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.025, 0.32, 8), M.metal); arm.position.y = 0.16; pivot.add(arm);
  const knob = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshStandardMaterial({ color, roughness: 0.5 })); knob.position.y = 0.33; pivot.add(knob);
  const lab = labelPlane([{ t: label, size: 46 }], 0.3, 0.08, { bg: '#111', pw: 512, ph: 136, border: false });
  lab.position.set(0, -0.3, 0.031); g.add(lab);
  const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.025, 10, 8), glowMat(0x222222, 0));
  lamp.position.set(0.12, 0.18, 0.04); g.add(lamp);
  const L = { group: g, pivot, on: false, angle: -0.7, lamp,
    set(on) { this.on = on; },
    light(color, i = 2) { lamp.material.emissive.set(color); lamp.material.emissiveIntensity = i; },
    update(dt) { const tgt = this.on ? 0.7 : -0.7; this.angle += (tgt - this.angle) * Math.min(1, dt * 10); pivot.rotation.x = this.angle; },
  };
  return L;
}

export function makeButton(color = 0xb02a2a) {
  const M = mats();
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.1, 0.05, 16), M.metal); base.rotation.x = Math.PI / 2; g.add(base);
  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.05, 16), new THREE.MeshStandardMaterial({ color, roughness: 0.4, emissive: color, emissiveIntensity: 0.1 }));
  cap.rotation.x = Math.PI / 2; cap.position.z = 0.04; g.add(cap);
  return { group: g, cap, press() { cap.position.z = 0.015; setTimeout(() => cap.position.z = 0.04, 180); } };
}

// Paper note on a surface; reading adds it to the journal.
export function placeNote(g, parent, noteId, pos, rot = [0, 0, 0], size = [0.24, 0.32]) {
  const M = mats();
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size[0], size[1]), M.paper.clone());
  m.material.side = THREE.DoubleSide;
  m.position.copy(pos); m.rotation.set(rot[0], rot[1], rot[2]);
  m.receiveShadow = true;
  // faint ruled lines
  const c = document.createElement('canvas'); c.width = 128; c.height = 170; const x = c.getContext('2d');
  x.fillStyle = '#ece5d2'; x.fillRect(0, 0, 128, 170); x.strokeStyle = 'rgba(60,50,40,0.35)';
  for (let y = 22; y < 160; y += 10) { x.beginPath(); x.moveTo(12, y); x.lineTo(12 + 60 + Math.random() * 44, y); x.stroke(); }
  m.material.map = new THREE.CanvasTexture(c); m.material.map.colorSpace = THREE.SRGBColorSpace;
  parent.add(m);
  g.ix.add(m, {
    range: 2.6,
    prompt: () => `Read — ${NOTES[noteId].title}`,
    action: () => g.ui.openNote(noteId),
  });
  return m;
}

export function hasTool(t) { return !!state.tools[t]; }

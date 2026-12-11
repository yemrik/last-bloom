import * as THREE from 'three';
import { events } from '../core/store.js';

// Pick-up inspection: the object floats in front of the camera; mouse rotates it.
export class Inspect {
  constructor(g) {
    this.g = g; this.obj = null; this.opts = null;
    this.holder = new THREE.Group(); this.holder.position.set(0, 0.02, -0.5);
    g.viewmodel.scene.add(this.holder);
    events.on('key', (code) => {
      if (!this.obj || g.ui.mode !== 'inspect') return;
      if (code === 'KeyE') this.take();
      if (code === 'KeyX' || code === 'Backspace') this.close();
      g.input.pressed.delete(code);
    });
  }
  open(opts) {
    if (this.obj) this.close();
    this.opts = opts;
    const o = opts.make();
    o.traverse(m => { if (m.isMesh) { m.castShadow = false; m.material = m.material.clone(); m.material.depthTest = true; } });
    const box = new THREE.Box3().setFromObject(o); const size = box.getSize(new THREE.Vector3()); const c = box.getCenter(new THREE.Vector3());
    o.position.set(0, 0, 0); o.rotation.set(0.4, 0.5, 0);
    const pivot = new THREE.Group(); const inner = new THREE.Group(); inner.add(o);
    o.position.sub(c.sub(o.getWorldPosition(new THREE.Vector3())).multiplyScalar(0));
    const s = 0.2 / Math.max(size.x, size.y, size.z, 0.001);
    pivot.scale.setScalar(s); pivot.add(inner);
    // recentre
    const b2 = new THREE.Box3().setFromObject(inner); const c2 = b2.getCenter(new THREE.Vector3()); inner.position.sub(c2);
    this.holder.add(pivot); this.obj = pivot; this.spin = 0;
    this.g.ui.mode = 'inspect';
    document.querySelector('#inspect').classList.remove('hidden');
    document.querySelector('#inspect-title').textContent = opts.title;
    document.querySelector('#inspect-text').textContent = opts.text;
    this.g.audio.burst({ freq: 1500, q: 0.8, dur: 0.15, gain: 0.12 });
    this.g.input.pressed.delete('KeyE');
  }
  take() { const o = this.opts; this.close(); if (o && o.onTake) o.onTake(); this.g.audio.click(); }
  close() {
    if (this.obj) this.holder.remove(this.obj);
    this.obj = null; this.opts = null;
    document.querySelector('#inspect').classList.add('hidden');
    if (this.g.ui.mode === 'inspect') this.g.ui.mode = 'play';
  }
  update(dt, mdx, mdy) {
    if (!this.obj) return;
    this.obj.rotation.y += mdx * 0.008; this.obj.rotation.x += mdy * 0.008;
    this.obj.rotation.y += dt * 0.15;
  }
}

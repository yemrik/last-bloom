import * as THREE from 'three';

// Raycast-driven contextual interaction. Each interactable:
// { obj, prompt(): string|null, action(), hold?: seconds, range?, scanOnly?, requires?: tool }
export class Interaction {
  constructor(game) {
    this.g = game;
    this.items = [];
    this.map = new WeakMap();
    this.ray = new THREE.Raycaster();
    this.current = null; this.holdT = 0;
    this.tmp = new THREE.Vector3();
    this.center = new THREE.Vector2(0, 0);
  }
  add(obj, opts) {
    const it = { obj, enabled: () => true, ...opts }; it.range = (it.range || 3.2) + 0.6;
    obj.traverse(o => { this.map.set(o, it); });
    this.items.push(it);
    return it;
  }
  remove(it) { this.items = this.items.filter(x => x !== it); }
  update(dt) {
    const g = this.g, cam = g.camera, I = g.input;
    let best = null;
    if (I.enabled && !g.ui.blocking()) {
      const near = [];
      for (const it of this.items) {
        if (!it.enabled()) continue;
        if (it.scanOnly && !g.scannerOn) continue;
        it.obj.getWorldPosition(this.tmp);
        if (this.tmp.distanceToSquared(cam.position) < (it.range + 4) ** 2) near.push(it.obj);
      }
      if (near.length) {
        this.ray.setFromCamera(this.center, cam); this.ray.far = 6;
        const hits = this.ray.intersectObjects(near, true);
        for (const h of hits) {
          const it = this.map.get(h.object);
          if (it && h.distance <= it.range) { best = it; break; }
        }
        // aim assist: if nothing is directly under the crosshair, take the closest
        // interactable in a narrow cone in front of the camera
        if (!best) {
          const dir = this.ray.ray.direction; let bestScore = 1e9;
          for (const it of this.items) {
            if (!it.enabled() || (it.scanOnly && !g.scannerOn) || !near.includes(it.obj)) continue;
            it.obj.getWorldPosition(this.tmp); this.tmp.sub(cam.position);
            const d = this.tmp.length(); if (d > it.range - 0.4) continue;
            const ang = Math.acos(Math.min(1, this.tmp.dot(dir) / Math.max(d, 1e-4)));
            if (ang > 0.22) continue;
            let p = null; try { p = it.prompt(); } catch {}
            if (!p) continue;
            const score = ang * 4 + d * 0.1; if (score < bestScore) { bestScore = score; best = it; }
          }
        }
      }
    }
    if (best !== this.current) { this.current = best; this.holdT = 0; }
    let text = null, progress = 0;
    if (best) {
      text = best.prompt();
      if (text) {
        const hold = typeof best.hold === 'function' ? best.hold() : best.hold;
        if (hold) {
          if (I.down('KeyE')) {
            this.holdT += dt; progress = Math.min(1, this.holdT / hold);
            if (this.holdT === dt) g.viewmodel.interact();
            if (this.holdT >= hold) { this.holdT = -1e9; best.action(); }
          } else this.holdT = 0;
          if (this.holdT < 0) progress = 0;
        } else if (I.hit('KeyE')) { g.viewmodel.interact(); best.action(); }
      }
    }
    g.hud.setPrompt(text, Math.max(0, progress), !!best && !!text);
  }
}

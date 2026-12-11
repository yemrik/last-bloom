import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { woodTexture, metalTexture, stoneTexture, concreteTexture } from '../core/textures.js';

// Axis-aligned collision boxes used by the player controller.
export const colliders = [];
export function addCollider(min, max, tag = '') { const c = { min: min.clone(), max: max.clone(), enabled: true, tag }; colliders.push(c); return c; }

let M = null;
export function mats() {
  if (M) return M;
  const wood = woodTexture('#8a6440', 1), dark = woodTexture('#6a4a30', 7), metal = metalTexture('#4d5257', 2);
  const stone = stoneTexture('#a8a296', 3), conc = concreteTexture(4);
  M = {
    wood: new THREE.MeshStandardMaterial({ map: wood, roughness: 0.85 }),
    darkWood: new THREE.MeshStandardMaterial({ map: dark, roughness: 0.9 }),
    metal: new THREE.MeshStandardMaterial({ map: metal, roughness: 0.55, metalness: 0.6 }),
    paint: new THREE.MeshStandardMaterial({ color: 0x2f4a44, map: metal, roughness: 0.6, metalness: 0.3 }),
    stone: new THREE.MeshStandardMaterial({ map: stone, roughness: 0.95 }),
    concrete: new THREE.MeshStandardMaterial({ map: conc, roughness: 0.95 }),
    roof: new THREE.MeshStandardMaterial({ color: 0x3b3f44, map: metal, roughness: 0.7, metalness: 0.4 }),
    brass: new THREE.MeshStandardMaterial({ color: 0xb08a4a, roughness: 0.35, metalness: 0.9 }),
    bronze: new THREE.MeshStandardMaterial({ color: 0x7a5a38, roughness: 0.45, metalness: 0.85 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x1c1c1e, roughness: 0.8 }),
    glass: new THREE.MeshStandardMaterial({ color: 0x223038, roughness: 0.08, metalness: 0.2, transparent: true, opacity: 0.55 }),
    paper: new THREE.MeshStandardMaterial({ color: 0xe9e2cf, roughness: 0.95 }),
    snowCap: new THREE.MeshStandardMaterial({ color: 0xeef2f8, roughness: 0.9 }),
    cable: new THREE.MeshStandardMaterial({ color: 0x161616, roughness: 0.6 }),
  };
  for (const t of [wood, dark, stone, conc]) t.repeat.set(1, 1);
  return M;
}

export function glowMat(color, intensity = 1) {
  return new THREE.MeshStandardMaterial({ color: 0x111111, emissive: new THREE.Color(color), emissiveIntensity: intensity, roughness: 0.4 });
}

export class Builder {
  constructor(parent, x, y, z, yaw = 0) {
    this.group = new THREE.Group();
    this.group.position.set(x, y, z); this.group.rotation.y = yaw;
    parent.add(this.group);
    this.collidable = [];
  }
  add(mesh, { x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, collide = false, cast = true, parent, tag } = {}) {
    mesh.position.set(x, y, z); mesh.rotation.set(rx, ry, rz);
    mesh.castShadow = cast; mesh.receiveShadow = true;
    (parent || this.group).add(mesh);
    if (collide) this.collidable.push({ mesh, tag });
    return mesh;
  }
  box(w, h, d, mat, o = {}) {
    const g = o.round ? new RoundedBoxGeometry(w, h, d, 2, o.round) : new THREE.BoxGeometry(w, h, d);
    if (o.uv) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * o.uv[0], uv.getY(i) * o.uv[1]); }
    return this.add(new THREE.Mesh(g, mat), o);
  }
  cyl(rt, rb, h, mat, o = {}) { return this.add(new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, o.seg || 16), mat), o); }
  finalize() {
    this.group.updateMatrixWorld(true);
    const b = new THREE.Box3();
    this.colliders = this.collidable.map(({ mesh, tag }) => { b.setFromObject(mesh); return addCollider(b.min, b.max, tag); });
    return this;
  }
}

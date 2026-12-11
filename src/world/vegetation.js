import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { makeNoise2D, mulberry32, fbm, smoothstep } from '../core/noise.js';
import { leafCardTexture } from '../core/textures.js';
import { riverY } from './layout.js';

export const vegUniforms = {
  uTime: { value: 0 }, uSnow: { value: 1 }, uSway: { value: 0.5 },
  uLeafScale: { value: 0 }, uLeafDrop: { value: 0 },
  uLeafA: { value: new THREE.Color() }, uLeafB: { value: new THREE.Color() },
  uConifer: { value: new THREE.Color() },
};

const SEED_GLSL = 'float vegSeed = fract(sin(dot(instanceMatrix[3].xz, vec2(12.9898,78.233)))*43758.5453);';

function patch(material, { kind, depth = false }) {
  material.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, vegUniforms);
    const decl = `uniform float uTime; uniform float uSnow; uniform float uSway; uniform float uLeafScale; uniform float uLeafDrop;
uniform vec3 uLeafA; uniform vec3 uLeafB; uniform vec3 uConifer;
varying float vSeed; varying float vUp; varying float vFol;
${kind === 'canopy' ? 'attribute float aCard; attribute vec3 aPivot;' : ''}
${kind === 'conifer' ? 'attribute float aFol;' : ''}`;
    let body = `${SEED_GLSL}\n vSeed = vegSeed;\n`;
    if (kind === 'canopy') body += `
      vec3 pv = aPivot;
      float sc = uLeafScale * step(uLeafDrop, aCard*0.999 + 0.0005);
      transformed = pv + (transformed - pv) * sc;
`;
    body += `
      float h = max(transformed.y, 0.0);
      float w = sin(uTime*1.1 + vegSeed*6.28 + h*0.25) * 0.5 + sin(uTime*2.3 + vegSeed*12.0)*0.25;
      transformed.x += w * 0.018 * h * uSway;
      transformed.z += cos(uTime*0.9 + vegSeed*5.0) * 0.012 * h * uSway;
      ${depth ? '' : 'vUp = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal).y;'}
      vFol = ${kind === 'conifer' ? 'aFol' : kind === 'canopy' ? '1.0' : '0.0'};`;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\n' + decl)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + body);
    if (sh.fragmentShader.includes('#include <color_fragment>')) {
      let frag = '';
      if (kind === 'conifer') frag = `
        vec3 fol = uConifer * (0.75 + 0.5*vSeed);
        diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * fol * 4.0, vFol);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9,0.93,0.98), uSnow * smoothstep(0.15, 0.55, vUp) * (0.55 + 0.45*vFol));`;
      if (kind === 'canopy') frag = `
        float pick = fract(vSeed*7.31);
        vec3 lc = mix(uLeafA, uLeafB, smoothstep(0.35, 0.75, pick));
        diffuseColor.rgb *= lc * (0.85 + 0.3*fract(vSeed*3.7));`;
      if (kind === 'bark' || kind === 'rock') frag = `
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.9,0.93,0.98), uSnow * smoothstep(0.35, 0.75, vUp));`;
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\n' + decl.replace(/attribute[^;]*;/g, ''))
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + frag);
    }
  };
  material.customProgramCacheKey = () => 'veg-' + kind + (depth ? '-d' : '');
}

function setColor(geo, r, g, b) {
  const n = geo.attributes.position.count; const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = r; c[i * 3 + 1] = g; c[i * 3 + 2] = b; }
  geo.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return geo;
}
function setAttr(geo, name, v) {
  const n = geo.attributes.position.count; geo.setAttribute(name, new THREE.BufferAttribute(new Float32Array(n).fill(v), 1)); return geo;
}

function coniferGeometry() {
  const rnd = mulberry32(11); const n = makeNoise2D(5);
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.16, 0.3, 3.2, 7); trunk.translate(0, 1.6, 0);
  setColor(trunk, 0.32, 0.22, 0.15); setAttr(trunk, 'aFol', 0); parts.push(trunk.toNonIndexed());
  const layers = 6;
  for (let l = 0; l < layers; l++) {
    const t = l / (layers - 1);
    const r = 2.7 * (1 - t) + 0.45, h = 2.6 - t * 0.9, y = 1.7 + t * 6.2;
    const cone = new THREE.ConeGeometry(r, h, 14, 2, true).toNonIndexed();
    const p = cone.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), yy = p.getY(i), z = p.getZ(i);
      const a = Math.atan2(z, x);
      const rr = Math.hypot(x, z);
      const k = 1 + 0.22 * n(Math.cos(a) * 2 + l * 3, Math.sin(a) * 2) + 0.1 * Math.sin(a * 7 + l);
      const droop = yy < -h * 0.3 ? -0.25 * (rr / r) : 0;
      p.setXYZ(i, x * k, yy + y + droop, z * k);
    }
    cone.computeVertexNormals();
    // darker underside, lighter tips
    const c = new Float32Array(p.count * 3);
    for (let i = 0; i < p.count; i++) { const v = 0.18 + 0.1 * ((p.getY(i) - y + h / 2) / h) + rnd() * 0.02; c[i * 3] = v; c[i * 3 + 1] = v; c[i * 3 + 2] = v; }
    cone.setAttribute('color', new THREE.BufferAttribute(c, 3));
    setAttr(cone, 'aFol', 1);
    delete cone.attributes.uv; parts.push(cone);
  }
  parts.forEach(g => { delete g.attributes.uv; });
  return mergeGeometries(parts);
}

function barkGeometry(seed) {
  const rnd = mulberry32(seed);
  const parts = [];
  const trunk = new THREE.CylinderGeometry(0.17, 0.32, 4.6, 8, 3); trunk.translate(0, 2.3, 0);
  parts.push(trunk);
  for (let i = 0; i < 6; i++) {
    const len = 1.6 + rnd() * 1.6;
    const b = new THREE.CylinderGeometry(0.04, 0.11, len, 5); b.translate(0, len / 2, 0);
    b.rotateZ(0.6 + rnd() * 0.5); b.rotateY(rnd() * Math.PI * 2);
    b.translate(0, 2.6 + rnd() * 1.8, 0);
    parts.push(b);
  }
  const top = new THREE.CylinderGeometry(0.04, 0.14, 2.2, 5); top.translate(0, 5.3, 0); top.rotateZ(0.1); parts.push(top);
  parts.forEach(g => { delete g.attributes.uv; });
  const g = mergeGeometries(parts.map(p => p.toNonIndexed()));
  return setColor(g, 0.36, 0.3, 0.25);
}

function canopyGeometry(seed) {
  const rnd = mulberry32(seed);
  const cards = [];
  const cy = 5.4;
  const blobs = [[0, cy, 0, 2.4], [1.3, cy - 0.6, 0.5, 1.7], [-1.2, cy - 0.4, -0.6, 1.8], [0.2, cy + 1.2, 0.3, 1.6], [-0.3, cy - 0.9, 1.2, 1.5]];
  for (const [bx, by, bz, br] of blobs) {
    const count = 9;
    for (let i = 0; i < count; i++) {
      const s = 1.9 + rnd() * 1.0;
      const q = new THREE.PlaneGeometry(s, s);
      q.rotateX(rnd() * Math.PI); q.rotateY(rnd() * Math.PI * 2); q.rotateZ(rnd() * Math.PI);
      const u = rnd() * 2 - 1, th = rnd() * Math.PI * 2, rr = Math.cbrt(rnd()) * br * 0.75;
      const sx = Math.sqrt(1 - u * u) * Math.cos(th), sz = Math.sqrt(1 - u * u) * Math.sin(th);
      const px = bx + sx * rr, py = by + u * rr * 0.8, pz = bz + sz * rr;
      q.translate(px, py, pz);
      // normals pointing outward from canopy center for soft volumetric shading
      const nrm = q.attributes.normal, pos = q.attributes.position;
      for (let k = 0; k < pos.count; k++) {
        const v = new THREE.Vector3(pos.getX(k), pos.getY(k) - cy * 0.95, pos.getZ(k)).normalize();
        nrm.setXYZ(k, v.x, v.y, v.z);
      }
      setAttr(q, 'aCard', rnd());
      const pv = new Float32Array(pos.count * 3);
      for (let k = 0; k < pos.count; k++) { pv[k * 3] = px; pv[k * 3 + 1] = py; pv[k * 3 + 2] = pz; }
      q.setAttribute('aPivot', new THREE.BufferAttribute(pv, 3));
      cards.push(q);
    }
  }
  return mergeGeometries(cards);
}

function rockGeometry(seed) {
  const n = makeNoise2D(seed);
  const g = new THREE.IcosahedronGeometry(1, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i));
    const k = 1 + 0.28 * n(v.x * 1.3 + v.z, v.y * 1.3) + 0.08 * n(v.x * 4, v.z * 4 + v.y);
    v.multiplyScalar(k); v.y *= 0.62;
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

export class Vegetation {
  constructor(scene, terrain, quality) {
    this.scene = scene; this.terrain = terrain;
    const counts = { high: [1700, 760, 420], medium: [1150, 520, 320], low: [700, 340, 220] }[quality] || [1150, 520, 320];
    const density = makeNoise2D(77);
    const rnd = mulberry32(2024);

    const conPts = [], decPts = [], rockPts = [];
    let guard = 0;
    while ((conPts.length < counts[0] || decPts.length < counts[1]) && guard++ < 60000) {
      const x = (rnd() - 0.5) * 600, z = (rnd() - 0.5) * 600;
      const e = Math.sqrt((x / 205) ** 2 + (z / 235) ** 2);
      if (e > 1.1) continue;
      if (!terrain.isClear(x, z, 1.5)) continue;
      const sl = terrain.slope(x, z); if (sl > 0.75) continue;
      const h = terrain.getHeight(x, z);
      const alt = h - riverY(Math.max(z, -184));
      if (alt > 55) continue;
      const d = fbm(density, x * 0.012, z * 0.012, 3);
      if (Math.hypot(x - 0, z - 168) < 22) continue; // keep the opening view clear
      const forest = smoothstep(-0.15, 0.25, d) + smoothstep(0.75, 0.95, e) * 0.6;
      if (rnd() > forest * 0.9 + 0.04) continue;
      const preferCon = alt > 14 || e > 0.8 || d > 0.3;
      if (preferCon ? conPts.length < counts[0] : decPts.length < counts[1]) {
        (preferCon ? conPts : decPts).push([x, h, z, 0.75 + rnd() * 0.65, rnd() * Math.PI * 2]);
      } else if (conPts.length < counts[0]) conPts.push([x, h, z, 0.75 + rnd() * 0.65, rnd() * Math.PI * 2]);
    }
    guard = 0;
    while (rockPts.length < counts[2] && guard++ < 20000) {
      const x = (rnd() - 0.5) * 600, z = (rnd() - 0.5) * 600;
      const e = Math.sqrt((x / 205) ** 2 + (z / 235) ** 2);
      if (e > 1.15) continue;
      if (!terrain.isClear(x, z, 0.5) && rnd() > 0.15) continue;
      if (Math.hypot(x, z - 168) < 10) continue;
      const big = rnd() < 0.12;
      rockPts.push([x, terrain.getHeight(x, z) - 0.25, z, big ? 2 + rnd() * 2.5 : 0.35 + rnd() * 1.1, rnd() * 6.28]);
    }

    const conMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 });
    patch(conMat, { kind: 'conifer' });
    const barkMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 });
    patch(barkMat, { kind: 'bark' });
    const leafTex = leafCardTexture();
    const canMat = new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.85 });
    patch(canMat, { kind: 'canopy' });
    const canDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leafTex, alphaTest: 0.45, side: THREE.DoubleSide });
    patch(canDepth, { kind: 'canopy', depth: true });
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x8a867e, roughness: 0.92, flatShading: false });
    patch(rockMat, { kind: 'rock' });

    this.addChunked(coniferGeometry(), conMat, conPts, { cast: true, scaleY: 1 });
    const bark = barkGeometry(4), canopy = canopyGeometry(9);
    this.addChunked(bark, barkMat, decPts, { cast: true });
    this.addChunked(canopy, canMat, decPts, { cast: true, depth: canDepth });
    this.addChunked(rockGeometry(3), rockMat, rockPts, { cast: true, rock: true });
    this.counts = { conifers: conPts.length, deciduous: decPts.length, rocks: rockPts.length };
    this.rockPts = rockPts; this.treePts = conPts.concat(decPts);
  }

  addChunked(geo, mat, pts, { cast, depth, rock }) {
    const CH = 80; const buckets = new Map();
    for (const p of pts) {
      const k = Math.floor((p[0] + 320) / CH) + ',' + Math.floor((p[2] + 320) / CH);
      if (!buckets.has(k)) buckets.set(k, []);
      buckets.get(k).push(p);
    }
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), v = new THREE.Vector3();
    const up = new THREE.Vector3(0, 1, 0);
    for (const list of buckets.values()) {
      const im = new THREE.InstancedMesh(geo, mat, list.length);
      list.forEach((p, i) => {
        if (rock) {
          q.setFromEuler(new THREE.Euler(Math.sin(p[4]) * 0.3, p[4], Math.cos(p[4] * 3) * 0.3));
          s.set(p[3] * (1 + Math.sin(p[4] * 5) * 0.3), p[3], p[3] * (1 + Math.cos(p[4] * 3) * 0.3));
        } else { q.setFromAxisAngle(up, p[4]); s.set(p[3], p[3] * (0.9 + 0.2 * Math.sin(p[4] * 9)), p[3]); }
        m.compose(v.set(p[0], p[1] - (rock ? 0 : 0.15), p[2]), q, s);
        im.setMatrixAt(i, m);
      });
      im.castShadow = cast; im.receiveShadow = true;
      if (depth) im.customDepthMaterial = depth;
      im.computeBoundingSphere();
      this.scene.add(im);
    }
  }
}

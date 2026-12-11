import * as THREE from 'three';
import { makeNoise2D, fbm, smoothstep, lerp, GLSL_NOISE } from '../core/noise.js';
import { riverX, riverY, SITES, PATHS, distToPath, RIVER_NORTH } from './layout.js';

export const SIZE = 640;
export const SEG = 256;
const N = SEG + 1;
const CELL = SIZE / SEG;

const noise = makeNoise2D(7);
const noise2 = makeNoise2D(31);

function ridged(x, z) { return 1 - Math.abs(noise2(x, z)); }

// Raw analytic height before site flattening
function rawHeight(x, z) {
  const rx = riverX(z);
  const dx = x - rx;
  const ry = riverY(Math.max(z, RIVER_NORTH));
  let h = ry + 1.6;
  h += fbm(noise, x * 0.012, z * 0.012, 4) * 5.5;
  h += Math.max(0, Math.abs(dx) - 28) * 0.11;
  // mountains enclosing the valley
  const e = Math.sqrt((x / 205) ** 2 + (z / 235) ** 2);
  const m = smoothstep(0.82, 1.25, e);
  const rid = 0.55 * ridged(x * 0.006, z * 0.006) + 0.45 * ridged(x * 0.017, z * 0.017);
  h += m * (60 + 90 * rid) + smoothstep(1.2, 1.6, e) * 60;
  // tower hills
  for (const t of SITES.towers) {
    const d2 = (x - t.x) ** 2 + (z - t.z) ** 2;
    h += 15 * Math.exp(-d2 / (2 * 26 * 26));
  }
  // waterfall cliff north of the valley
  const cliff = smoothstep(-181, -191, z) * (1 - smoothstep(26, 70, Math.abs(dx)));
  h += cliff * 24;
  // river channel (stops at the waterfall pool)
  const ad = Math.abs(dx);
  const riverW = (1 - smoothstep(10, 26, ad)) * smoothstep(-196, -183, z);
  const bed = riverY(z) + 0.9 - 4.2 * (1 - smoothstep(2, 10, ad));
  h = lerp(h, bed, riverW);
  // waterfall plunge pool
  const pd = Math.hypot(x - riverX(-186), z + 184);
  const pool = 1 - smoothstep(6, 15, pd);
  h = lerp(h, riverY(-184) - 3.4, pool * (z > -190 ? 1 : 0.0));
  return h;
}

const FLATS = [];
function addFlat(x, z, r, dy = 0) { FLATS.push({ x, z, r, y: rawHeight(x, z) + dy }); }
addFlat(SITES.station.x, SITES.station.z + 5, 17);
addFlat(SITES.core.x, SITES.core.z, 17);
addFlat(SITES.sluice.x, SITES.sluice.z, 14);
addFlat(SITES.hub.x, SITES.hub.z, 13);
for (const t of SITES.towers) addFlat(t.x, t.z, 9);
addFlat(SITES.spawn.x - 2, SITES.spawn.z, 6);

function heightAt(x, z) {
  let h = rawHeight(x, z);
  for (const f of FLATS) {
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < f.r) h = lerp(h, f.y, 1 - smoothstep(f.r * 0.55, f.r, d));
  }
  // soften trails
  const pd = distToPath(x, z);
  if (pd < 3) h -= 0.12 * (1 - pd / 3);
  return h;
}

export class Terrain {
  constructor() {
    this.heights = new Float32Array(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -SIZE / 2 + i * CELL, z = -SIZE / 2 + j * CELL;
      this.heights[j * N + i] = heightAt(x, z);
    }
    this.uniforms = {
      uSnow: { value: 1 }, uGrassCol: { value: new THREE.Color() }, uDryCol: { value: new THREE.Color() },
      uWet: { value: 0 }, uTime: { value: 0 },
    };
    this.mesh = this.buildMesh();
    this.dataTex = this.buildDataTexture();
  }

  getHeight(x, z) {
    const fx = (x + SIZE / 2) / CELL, fz = (z + SIZE / 2) / CELL;
    const i = Math.max(0, Math.min(SEG - 1, Math.floor(fx)));
    const j = Math.max(0, Math.min(SEG - 1, Math.floor(fz)));
    const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j));
    const H = this.heights;
    const h00 = H[j * N + i], h10 = H[j * N + i + 1], h01 = H[(j + 1) * N + i], h11 = H[(j + 1) * N + i + 1];
    // match PlaneGeometry triangulation (diagonal from (i,j+1) to (i+1,j))
    if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
    return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
  }
  slope(x, z) {
    const e = 1.0;
    const dx = this.getHeight(x + e, z) - this.getHeight(x - e, z);
    const dz = this.getHeight(x, z + e) - this.getHeight(x, z - e);
    return Math.sqrt(dx * dx + dz * dz) / (2 * e);
  }
  normal(x, z, out = new THREE.Vector3()) {
    const e = 0.8;
    const dx = this.getHeight(x + e, z) - this.getHeight(x - e, z);
    const dz = this.getHeight(x, z + e) - this.getHeight(x, z - e);
    return out.set(-dx, 2 * e, -dz).normalize();
  }
  // Is a spot free for vegetation/props?
  isClear(x, z, margin = 0) {
    if (Math.abs(x - riverX(z)) < 13 + margin && z > -200) return false;
    if (distToPath(x, z) < 3 + margin) return false;
    for (const f of FLATS) if (Math.hypot(x - f.x, z - f.z) < f.r * 0.8 + margin) return false;
    if (Math.hypot(x - SITES.waterfall.x, z - SITES.waterfall.z) < 20) return false;
    return true;
  }

  buildMesh() {
    const geo = new THREE.PlaneGeometry(SIZE, SIZE, SEG, SEG);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) {
      const i = k % N, j = Math.floor(k / N);
      pos.setY(k, this.heights[j * N + i]);
    }
    geo.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
    const U = this.uniforms;
    const segs = PATHS.map(s => new THREE.Vector4(s[0][0], s[0][1], s[1][0], s[1][1]));
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.uniforms.uPaths = { value: segs };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vWP; varying vec3 vWN;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWP = (modelMatrix*vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix)*objectNormal);');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
varying vec3 vWP; varying vec3 vWN;
uniform float uSnow; uniform vec3 uGrassCol; uniform vec3 uDryCol; uniform float uWet; uniform float uTime;
uniform vec4 uPaths[${segs.length}];
${GLSL_NOISE}
float segDist(vec2 p, vec4 s){ vec2 a=s.xy, b=s.zw; vec2 v=b-a; float t=clamp(dot(p-a,v)/dot(v,v),0.0,1.0); return length(p-(a+v*t)); }
`)
        .replace('#include <color_fragment>', `#include <color_fragment>
{
  vec3 n = normalize(vWN);
  float slope = 1.0 - n.y;
  float rx = 18.0*sin(vWP.z*0.012) + 8.0*sin(vWP.z*0.031+1.0);
  float dr = abs(vWP.x - rx);
  float ry = 2.0 - max(vWP.z,-184.0)*0.03;
  float nz = lb_fbm(vWP.xz*0.045);
  float nd = lb_vnoise(vWP.xz*0.7);
  float nf = lb_vnoise(vWP.xz*3.1);
  vec3 grass = mix(uGrassCol, uDryCol, smoothstep(0.35,0.75,nz));
  grass *= 0.82 + 0.25*nd + 0.1*nf;
  vec3 col = grass;
  // forest floor darkening & soil
  vec3 soil = vec3(0.30,0.23,0.16)*(0.8+0.35*nf);
  col = mix(col, soil, smoothstep(0.55,0.8,lb_fbm(vWP.xz*0.11))*0.45);
  // trails
  float pd = 1e9; for(int i=0;i<${segs.length};i++){ pd = min(pd, segDist(vWP.xz, uPaths[i])); }
  float trail = 1.0 - smoothstep(0.9, 2.4, pd + (nf-0.5)*0.9);
  col = mix(col, vec3(0.42,0.34,0.25)*(0.85+0.3*nf), trail*0.85);
  // river banks: wet pebbles and mud
  float bank = 1.0 - smoothstep(8.5, 13.0, dr + (nz-0.5)*4.0);
  vec3 peb = mix(vec3(0.36,0.33,0.29), vec3(0.52,0.49,0.44), nf);
  col = mix(col, peb*(1.0 - 0.25*uWet), bank * step(-196.0, vWP.z));
  // rock on steep slopes and high ground
  float alt = vWP.y - ry;
  float rock = smoothstep(0.38, 0.6, slope + (nz-0.5)*0.25) + smoothstep(55.0, 85.0, alt + nz*20.0)*0.6;
  vec3 rk = mix(vec3(0.33,0.32,0.31), vec3(0.5,0.48,0.45), nd) * (0.8+0.3*nf);
  col = mix(col, rk, clamp(rock,0.0,1.0));
  // snow: permanent caps + seasonal cover that melts in patches
  float flatness = 1.0 - smoothstep(0.45, 0.85, slope);
  float cap = smoothstep(62.0, 92.0, alt + nz*25.0) * (1.0 - smoothstep(0.7, 0.95, slope));
  float melt = nz*0.75 + nd*0.25 + alt*0.004 - trail*0.15;
  float cover = smoothstep(-0.04, 0.04, uSnow*1.15 - (1.0 - melt)) * flatness;
  float snow = max(cap, cover);
  vec3 snowCol = vec3(0.90,0.93,0.98) * (0.93 + 0.07*nf);
  col = mix(col, snowCol, snow);
  // damp ring at the snow edge while melting
  col *= 1.0 - 0.18*smoothstep(0.0,0.08,cover)*(1.0-smoothstep(0.08,0.4,cover))*step(uSnow,0.99);
  diffuseColor.rgb = col;
}`)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = 0.95;');
    };
    const mesh = new THREE.Mesh(geo, mat);
    mesh.receiveShadow = true;
    mesh.name = 'terrain';
    return mesh;
  }

  // Height + groundcover mask texture for GPU-placed grass & flowers
  buildDataTexture() {
    const data = new Uint16Array(N * N * 4);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const x = -SIZE / 2 + i * CELL, z = -SIZE / 2 + j * CELL;
      const h = this.heights[j * N + i];
      let mask = 1;
      const dr = Math.abs(x - riverX(z));
      mask *= smoothstep(10.5, 13.5, dr);
      mask *= 1 - smoothstep(0.45, 0.75, this.slope(x, z));
      const alt = h - riverY(Math.max(z, -184));
      mask *= 1 - smoothstep(30, 45, alt);
      mask *= smoothstep(1.2, 2.6, distToPath(x, z));
      for (const f of FLATS) { const d = Math.hypot(x - f.x, z - f.z); if (f.r > 10) mask *= smoothstep(f.r * 0.4, f.r * 0.62, d); }
      const k = (j * N + i) * 4;
      data[k] = THREE.DataUtils.toHalfFloat(h);
      data[k + 1] = THREE.DataUtils.toHalfFloat(mask);
      data[k + 2] = THREE.DataUtils.toHalfFloat(0);
      data[k + 3] = THREE.DataUtils.toHalfFloat(1);
    }
    const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.HalfFloatType);
    tex.magFilter = THREE.LinearFilter; tex.minFilter = THREE.LinearFilter;
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    return tex;
  }
}

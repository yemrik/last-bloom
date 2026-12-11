import * as THREE from 'three';
import { mulberry32, GLSL_NOISE } from '../core/noise.js';
import { SIZE, SEG } from './terrain.js';

// GPU grass & wildflowers: instances live in a tile that wraps around the camera;
// height and a placement mask are read from the terrain data texture.
export const groundUniforms = {
  uData: { value: null }, uCam: { value: new THREE.Vector3() }, uTime: { value: 0 },
  uGrassH: { value: 0 }, uFlowers: { value: 0 }, uSway: { value: 0.4 },
  uGrassCol: { value: new THREE.Color() }, uDryCol: { value: new THREE.Color() },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(0.5, 0.5, 0.5) }, uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.01 },
  uSize: { value: SIZE }, uN: { value: SEG + 1 },
};

const COMMON_VS = /* glsl */`
uniform sampler2D uData; uniform vec3 uCam; uniform float uTime; uniform float uTile; uniform float uSway;
uniform float uSize; uniform float uN;
attribute vec3 aOff;
varying float vFogDepth; varying float vT; varying float vRnd; varying float vPatch;
${GLSL_NOISE}
vec4 sampleData(vec2 wp){ float cell = uSize/(uN-1.0); vec2 uv = ((wp + uSize*0.5)/cell + 0.5)/uN; return texture2D(uData, uv); }
vec2 wrapPos(){ return uCam.xz + mod(aOff.xy - uCam.xz + uTile*0.5, uTile) - uTile*0.5; }
`;
const COMMON_FS = /* glsl */`
uniform vec3 uSunDir; uniform vec3 uSunCol; uniform vec3 uAmb; uniform vec3 uFogColor; uniform float uFogDensity;
varying float vFogDepth; varying float vT; varying float vRnd; varying float vPatch;
vec4 finish(vec3 albedo, float lit){
  vec3 c = albedo * (uAmb + uSunCol * lit);
  vec4 o = vec4(c, 1.0);
  return o;
}
`;
const FOG_TAIL = `
  gl_FragColor = col;
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float ff = 1.0 - exp(-uFogDensity*uFogDensity*vFogDepth*vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, ff);
`;

function bladeClump() {
  const pos = [], idx = [], tt = [];
  const blades = 4, segs = 4;
  const rnd = mulberry32(3);
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + rnd();
    const ox = Math.cos(a) * 0.08, oz = Math.sin(a) * 0.08;
    const lean = 0.15 + rnd() * 0.2;
    const w = 0.045 + rnd() * 0.025;
    const base = pos.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs; const ww = w * (1 - t * 0.92);
      const px = ox + Math.cos(a) * lean * t * t, pz = oz + Math.sin(a) * lean * t * t;
      const sx = -Math.sin(a) * ww, sz = Math.cos(a) * ww;
      pos.push(px - sx, t, pz - sz, px + sx, t, pz + sz); tt.push(t, t);
    }
    for (let s = 0; s < segs; s++) { const k = base + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

function flowerGeo() {
  const pos = [], part = [], idx = [];
  // stem (crossed quads)
  for (let k = 0; k < 2; k++) {
    const b = pos.length / 3; const a = k * Math.PI / 2; const w = 0.012;
    const sx = Math.cos(a) * w, sz = Math.sin(a) * w;
    pos.push(-sx, 0, -sz, sx, 0, sz, -sx, 1, -sz, sx, 1, sz); part.push(0, 0, 0, 0);
    idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
  }
  // head: 6 petals around a center
  const c = pos.length / 3; pos.push(0, 1.02, 0); part.push(2);
  const P = 6;
  for (let i = 0; i < P; i++) {
    const a0 = (i / P) * Math.PI * 2, a1 = a0 + 0.42, am = a0 + 0.21;
    const r = 1;
    pos.push(Math.cos(a0) * r * 0.5, 1.0, Math.sin(a0) * r * 0.5, Math.cos(am) * r, 1.05, Math.sin(am) * r, Math.cos(a1) * r * 0.5, 1.0, Math.sin(a1) * r * 0.5);
    part.push(1, 1, 1);
    const b = c + 1 + i * 3; idx.push(c, b, b + 1, c, b + 1, b + 2);
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 1));
  g.setIndex(idx);
  return g;
}

function instAttr(count, tile, seed) {
  const rnd = mulberry32(seed); const a = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { a[i * 3] = (rnd() - 0.5) * tile; a[i * 3 + 1] = (rnd() - 0.5) * tile; a[i * 3 + 2] = rnd(); }
  return new THREE.InstancedBufferAttribute(a, 3);
}

export class GroundCover {
  constructor(scene, terrain, quality) {
    groundUniforms.uData.value = terrain.dataTex;
    const gCount = { high: 70000, medium: 42000, low: 20000 }[quality] || 42000;
    const gTile = quality === 'low' ? 60 : 84;
    const g = bladeClump(); g.instanceCount = gCount;
    g.setAttribute('aOff', instAttr(gCount, gTile, 8));
    const gm = new THREE.ShaderMaterial({
      uniforms: { ...groundUniforms, uTile: { value: gTile } }, side: THREE.DoubleSide,
      vertexShader: COMMON_VS + /* glsl */`
uniform float uGrassH;
void main(){
  vec2 wp = wrapPos();
  vec4 d = sampleData(wp);
  float rnd = aOff.z;
  float dist = length(wp - uCam.xz);
  float fade = 1.0 - smoothstep(uTile*0.3, uTile*0.5, dist);
  float pn = lb_vnoise(wp*0.07);
  vPatch = pn;
  float hgt = uGrassH * smoothstep(0.15, 0.6, d.g) * fade * (0.35 + 0.75*rnd) * (0.45 + 0.9*pn) * 0.95;
  vec3 p = position; float t = p.y; vT = t; vRnd = rnd;
  float a = rnd*6.2831; mat2 R = mat2(cos(a),-sin(a),sin(a),cos(a)); p.xz = R*p.xz;
  float alive = step(0.02, hgt);
  p.y *= hgt; p.xz *= alive * (0.7 + hgt*0.6);
  float wind = sin(uTime*1.6 + wp.x*0.12 + wp.y*0.09)*0.6 + sin(uTime*3.3 + rnd*20.0)*0.18;
  p.x += wind * t*t * 0.28 * hgt * uSway; p.z += wind * t*t*0.12*hgt*uSway;
  vec3 world = vec3(wp.x, d.r - 0.05, wp.y) + p;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: COMMON_FS + /* glsl */`
uniform vec3 uGrassCol; uniform vec3 uDryCol;
void main(){
  vec3 base = mix(uGrassCol, uDryCol, smoothstep(0.4, 0.8, vPatch));
  vec3 alb = base * (0.42 + 0.6*vT) * (0.85 + 0.25*vRnd);
  float lit = max(dot(normalize(uSunDir), vec3(0.0,1.0,0.0)), 0.0) * (0.45 + 0.55*vT);
  vec4 col = finish(alb, lit);
  ${FOG_TAIL}
}`,
    });
    this.grass = new THREE.Mesh(g, gm); this.grass.frustumCulled = false;
    scene.add(this.grass);

    const fCount = { high: 9000, medium: 6000, low: 3000 }[quality] || 6000;
    const f = flowerGeo(); f.instanceCount = fCount;
    f.setAttribute('aOff', instAttr(fCount, gTile, 19));
    const fm = new THREE.ShaderMaterial({
      uniforms: { ...groundUniforms, uTile: { value: gTile } }, side: THREE.DoubleSide,
      vertexShader: COMMON_VS + /* glsl */`
uniform float uFlowers; attribute float aPart; varying float vPart;
void main(){
  vec2 wp = wrapPos();
  vec4 d = sampleData(wp);
  float rnd = aOff.z; vRnd = rnd; vPart = aPart;
  float dist = length(wp - uCam.xz);
  float fade = 1.0 - smoothstep(uTile*0.3, uTile*0.5, dist);
  float cl = lb_vnoise(wp*0.11 + 7.0);
  vPatch = cl;
  float grow = clamp((uFlowers - rnd*0.6) * 2.5, 0.0, 1.0);
  float vis = step(0.5, d.g) * step(0.5, cl) * fade * grow;
  float stemH = 0.22 + 0.25*rnd;
  vec3 p = position;
  if (aPart > 0.5) { p.xz *= 0.075 * (0.7 + 0.6*fract(rnd*13.0)); p.y = stemH + (p.y - 1.0)*0.4; }
  else { p.y *= stemH; }
  p *= vis;
  float wind = sin(uTime*1.8 + wp.x*0.2 + rnd*9.0);
  p.x += wind * p.y * 0.12 * uSway;
  vec3 world = vec3(wp.x, d.r - 0.03, wp.y) + p;
  vec4 mv = viewMatrix * vec4(world, 1.0);
  vFogDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: COMMON_FS + /* glsl */`
uniform vec3 uGrassCol; varying float vPart;
void main(){
  float k = fract(vRnd*31.7);
  vec3 petal = k < 0.32 ? vec3(0.95,0.95,0.9) : k < 0.58 ? vec3(0.98,0.8,0.18) : k < 0.8 ? vec3(0.72,0.25,0.85) : vec3(0.35,0.45,0.95);
  vec3 alb = vPart < 0.5 ? uGrassCol*0.8 : vPart > 1.5 ? vec3(0.95,0.75,0.2) : petal;
  float lit = max(dot(normalize(uSunDir), vec3(0.0,1.0,0.0)), 0.0);
  vec4 col = finish(alb, lit*0.9);
  ${FOG_TAIL}
}`,
    });
    this.flowers = new THREE.Mesh(f, fm); this.flowers.frustumCulled = false;
    scene.add(this.flowers);
  }
}

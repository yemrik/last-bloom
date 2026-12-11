import * as THREE from 'three';
import { GLSL_NOISE } from '../core/noise.js';
import { riverX, riverY } from './layout.js';

export const waterUniforms = {
  uTime: { value: 0 }, uIce: { value: 1 }, uFlow: { value: 0 },
  uDeep: { value: new THREE.Color(0.1, 0.25, 0.3) }, uSky: { value: new THREE.Color(0.7, 0.8, 0.9) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) },
  uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0.01 },
};

const START = -194, END = 318;
export function waterLevelAt(x, z) {
  if (z < START + 2 || z > END) return -Infinity;
  const hw = 11.5 + 7 * (1 - THREE.MathUtils.smoothstep(z, -184, -168));
  if (Math.abs(x - riverX(z)) > hw) return -Infinity;
  return riverY(Math.max(z, -184));
}

export class Water {
  constructor(scene, terrain) {
    this.terrain = terrain;
    // River ribbon following the channel
    const pos = [], uv = [], idx = [];
    const steps = Math.round((END - START) / 2);
    for (let s = 0; s <= steps; s++) {
      const z = START + s * 2;
      const hw = 12.5 + 7 * (1 - THREE.MathUtils.smoothstep(z, -184, -168));
      const y = riverY(Math.max(z, -184));
      const cx = riverX(z);
      pos.push(cx - hw, y, z, cx + hw, y, z);
      uv.push(-1, z, 1, z);
      if (s < steps) { const k = s * 2; idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    const m = new THREE.ShaderMaterial({
      uniforms: waterUniforms, transparent: true,
      vertexShader: /* glsl */`
varying vec3 vWP; varying vec2 vUv; varying float vFogDepth;
void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vWP = w.xyz; vec4 mv = viewMatrix*w; vFogDepth = -mv.z; gl_Position = projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`
uniform float uTime; uniform float uIce; uniform vec3 uDeep; uniform vec3 uSky; uniform vec3 uSunDir; uniform vec3 uSunCol;
uniform vec3 uFogColor; uniform float uFogDensity;
varying vec3 vWP; varying vec2 vUv; varying float vFogDepth;
${GLSL_NOISE}
float wave(vec2 p){
  vec2 f = vec2(0.0, -uTime*1.6);
  return lb_vnoise(p*0.35 + f*0.35)*0.6 + lb_vnoise(p*1.1 + f*0.9 + 3.0)*0.3 + lb_vnoise(p*3.0 + f*1.8)*0.1;
}
void main(){
  vec3 V = normalize(cameraPosition - vWP);
  // flowing water normal from height field
  vec2 p = vWP.xz; float e = 0.15;
  float h0 = wave(p), hx = wave(p+vec2(e,0.0)), hz = wave(p+vec2(0.0,e));
  vec3 N = normalize(vec3(-(hx-h0)/e*0.35, 1.0, -(hz-h0)/e*0.35));
  float fres = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  vec3 L = normalize(uSunDir);
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 180.0) * 3.0;
  float side = abs(vUv.x);
  vec3 shallow = uDeep*1.5 + vec3(0.04,0.06,0.04);
  vec3 wcol = mix(uDeep, shallow, smoothstep(0.35, 0.85, side));
  vec3 col = mix(wcol, uSky*0.75, 0.08 + 0.55*fres) + uSunCol*spec;
  float foam = smoothstep(0.75, 0.92, lb_vnoise(vec2(vWP.x*1.5, vWP.z*0.4 - uTime*1.2))) * 0.14;
  col += foam;
  float alpha = 0.86 + 0.1*fres;
  // ice
  float melt = lb_fbm(vWP.xz*0.08) * 0.8 + lb_vnoise(vWP.xz*0.9)*0.2;
  float ice = smoothstep(-0.04, 0.04, uIce*1.12 - (1.0 - melt));
  float crack = smoothstep(0.035, 0.0, abs(lb_vnoise(vWP.xz*0.6) - 0.5)) * 0.35 + smoothstep(0.02, 0.0, abs(lb_vnoise(vWP.xz*2.1+5.0)-0.5))*0.2;
  vec3 icec = mix(vec3(0.72,0.82,0.88), vec3(0.9,0.94,0.97), lb_vnoise(vWP.xz*0.3)) - crack*vec3(0.3,0.25,0.2);
  icec += uSunCol * pow(max(dot(vec3(0.0,1.0,0.0), H), 0.0), 40.0) * 0.25;
  icec = icec * (0.55 + 0.45*max(dot(vec3(0,1,0), L), 0.0));
  col = mix(col, icec, ice);
  alpha = mix(alpha, 1.0, ice);
  gl_FragColor = vec4(col, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float ff = 1.0 - exp(-uFogDensity*uFogDensity*vFogDepth*vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, ff);
}`,
    });
    this.river = new THREE.Mesh(g, m);
    this.river.renderOrder = 2;
    scene.add(this.river);
    this.buildFall(scene);
  }

  buildFall(scene) {
    const x0 = riverX(-187), cols = 14, rows = 24, W = 13;
    const pos = [], uv = [], idx = [];
    for (let r = 0; r <= rows; r++) {
      const v = r / rows;
      const z = THREE.MathUtils.lerp(-194, -181.5, v);
      for (let c = 0; c <= cols; c++) {
        const u = c / cols;
        const x = x0 + (u - 0.5) * W * (1 - 0.25 * (1 - v));
        const y = Math.max(this.terrain.getHeight(x, z) + 0.45, riverY(-184) - 0.2);
        pos.push(x, y, z + 0.4); uv.push(u, 1 - v);
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, b = a + cols + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    const m = new THREE.ShaderMaterial({
      uniforms: waterUniforms, transparent: true, side: THREE.DoubleSide, depthWrite: false,
      vertexShader: /* glsl */`varying vec2 vUv; varying float vFogDepth; void main(){ vUv=uv; vec4 mv=modelViewMatrix*vec4(position,1.0); vFogDepth=-mv.z; gl_Position=projectionMatrix*mv; }`,
      fragmentShader: /* glsl */`
uniform float uTime; uniform float uFlow; uniform float uIce; uniform vec3 uSunCol; uniform vec3 uFogColor; uniform float uFogDensity;
varying vec2 vUv; varying float vFogDepth;
${GLSL_NOISE}
void main(){
  float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
  float streak = lb_vnoise(vec2(vUv.x*38.0, vUv.y*3.0 + uTime*2.6)) * 0.65 + lb_vnoise(vec2(vUv.x*90.0, vUv.y*6.0 + uTime*4.0))*0.35;
  float flowA = smoothstep(0.25, 0.75, streak) * uFlow * edge;
  vec3 water = mix(vec3(0.55,0.68,0.72), vec3(0.95,0.97,1.0), streak);
  float frozen = lb_vnoise(vec2(vUv.x*24.0, vUv.y*1.5));
  float icicle = smoothstep(0.35, 0.6, frozen) * edge * (1.0 - uFlow) * smoothstep(0.0, 0.25, 1.0 - vUv.y + frozen*0.6);
  vec3 icec = mix(vec3(0.7,0.82,0.9), vec3(0.95,0.97,1.0), frozen);
  vec3 col = mix(icec, water, uFlow);
  float a = max(flowA*0.9, icicle*0.95);
  float foamBase = smoothstep(0.85, 1.0, 1.0 - vUv.y) * uFlow * edge;
  a = max(a, foamBase*0.9);
  if (a < 0.02) discard;
  gl_FragColor = vec4(col * (0.75 + 0.35*uSunCol), a);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  float ff = 1.0 - exp(-uFogDensity*uFogDensity*vFogDepth*vFogDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, uFogColor, ff);
}`,
    });
    this.fall = new THREE.Mesh(g, m);
    this.fall.renderOrder = 3;
    scene.add(this.fall);
    this.fallTop = new THREE.Vector3(x0, this.terrain.getHeight(x0, -194), -194);
    this.fallBase = new THREE.Vector3(x0, riverY(-184), -182);
  }
}

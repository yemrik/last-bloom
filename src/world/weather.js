import * as THREE from 'three';
import { mulberry32 } from '../core/noise.js';

// Falling snow, drifting petals, tumbling leaves and autumn rain, all wrapped around the camera.
function system(count, seed, { size, color, color2, speed, sway, shape, box = 70, height = 34 }) {
  const rnd = mulberry32(seed);
  const p = new Float32Array(count * 3), r = new Float32Array(count);
  for (let i = 0; i < count; i++) { p[i * 3] = rnd() * box; p[i * 3 + 1] = rnd() * height; p[i * 3 + 2] = rnd() * box; r[i] = rnd(); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  g.setAttribute('aR', new THREE.BufferAttribute(r, 1));
  const u = {
    uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uAmt: { value: 0 }, uWind: { value: 0.5 },
    uColor: { value: new THREE.Color(...color) }, uColor2: { value: new THREE.Color(...(color2 || color)) },
    uSize: { value: size }, uSpeed: { value: speed }, uSway: { value: sway }, uBox: { value: box }, uH: { value: height },
    uPx: { value: 1 },
  };
  const m = new THREE.ShaderMaterial({
    uniforms: u, transparent: true, depthWrite: false,
    vertexShader: /* glsl */`
uniform float uTime; uniform vec3 uCam; uniform float uAmt; uniform float uWind; uniform float uSize; uniform float uSpeed; uniform float uSway; uniform float uBox; uniform float uH; uniform float uPx;
attribute float aR; varying float vR; varying float vA;
void main(){
  vR = aR;
  vec3 p = position;
  float t = uTime * uSpeed * (0.7 + 0.6*aR);
  p.y = mod(p.y - t, uH);
  p.x += sin(uTime*0.7 + aR*20.0) * uSway + uTime*uWind*2.0*(0.5+aR);
  p.z += cos(uTime*0.5 + aR*13.0) * uSway;
  vec3 w;
  w.xz = uCam.xz + mod(p.xz - uCam.xz + uBox*0.5, uBox) - uBox*0.5;
  w.y = uCam.y - 8.0 + p.y;
  vec4 mv = viewMatrix * vec4(w, 1.0);
  float d = -mv.z;
  vA = step(aR, uAmt) * smoothstep(uBox*0.5, uBox*0.3, length(w.xz-uCam.xz)) * smoothstep(0.3, 1.5, d);
  gl_PointSize = uSize * uPx * (0.6 + 0.8*aR) * 30.0 / max(d, 0.5);
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: /* glsl */`
uniform vec3 uColor; uniform vec3 uColor2; uniform float uTime; varying float vR; varying float vA;
void main(){
  vec2 c = gl_PointCoord - 0.5;
  ${shape === 'leaf' || shape === 'petal' ? `
  float a = uTime*(1.0+vR*2.0) + vR*30.0; mat2 R = mat2(cos(a),-sin(a),sin(a),cos(a)); c = R*c;
  c.x *= ${shape === 'leaf' ? '2.2' : '1.6'};
  float m = smoothstep(0.25, 0.18, length(c));` : shape === 'rain' ? 'c.x *= 8.0; float m = smoothstep(0.5, 0.1, length(c));' : 'float m = smoothstep(0.5, 0.15, length(c));'}
  if (m * vA < 0.02) discard;
  vec3 col = mix(uColor, uColor2, fract(vR*7.3));
  gl_FragColor = vec4(col, m * vA * ${shape === 'snow' ? '0.9' : '1.0'});
  #include <colorspace_fragment>
}`,
  });
  const pts = new THREE.Points(g, m); pts.frustumCulled = false;
  return { pts, u };
}

export class Weather {
  constructor(scene, quality) {
    const k = quality === 'low' ? 0.5 : 1;
    this.snow = system(Math.round(5000 * k), 1, { size: 0.55, color: [0.95, 0.97, 1], speed: 1.4, sway: 1.2, shape: 'snow' });
    this.petals = system(Math.round(900 * k), 2, { size: 0.9, color: [1, 0.86, 0.93], color2: [0.97, 0.97, 0.95], speed: 0.6, sway: 2.0, shape: 'petal' });
    this.leaves = system(Math.round(1400 * k), 3, { size: 1.3, color: [0.85, 0.42, 0.08], color2: [0.7, 0.18, 0.05], speed: 1.0, sway: 2.4, shape: 'leaf' });
    this.rain = system(Math.round(6000 * k), 4, { size: 0.9, color: [0.7, 0.75, 0.8], speed: 18, sway: 0.1, shape: 'rain', box: 50, height: 26 });
    for (const s of [this.snow, this.petals, this.leaves, this.rain]) scene.add(s.pts);
    this.rainAmt = 0;
  }
  update(dt, t, cam, P, px, storm = 0) {
    const set = (s, amt, wind) => { s.u.uTime.value = t; s.u.uCam.value.copy(cam); s.u.uAmt.value = amt; s.u.uWind.value = wind; s.u.uPx.value = px; s.pts.visible = amt > 0.001; };
    set(this.snow, Math.min(1, P.snowFx * (0.55 + storm * 0.45)), 0.3 + storm * 2.5);
    set(this.petals, P.petalFx, 0.3);
    set(this.leaves, P.leafFx, 0.6 + P.wind);
    set(this.rain, this.rainAmt, 0.4);
    this.snow.u.uSpeed.value = 1.4 + storm * 2;
  }
}

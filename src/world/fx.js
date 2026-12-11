import * as THREE from 'three';

// Small CPU particle bursts: sparks, steam, water splashes, bloom pollen.
export class FX {
  constructor(scene) {
    this.max = 1500;
    this.p = new Float32Array(this.max * 3); this.v = new Float32Array(this.max * 3);
    this.life = new Float32Array(this.max); this.col = new Float32Array(this.max * 3); this.size = new Float32Array(this.max);
    this.grav = new Float32Array(this.max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1));
    g.setAttribute('aLife', new THREE.BufferAttribute(this.life, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.NormalBlending,
      uniforms: { uPx: { value: 1 } },
      vertexShader: `attribute float aSize; attribute float aLife; uniform float uPx; varying vec3 vC; varying float vL;
        void main(){ vC = color; vL = aLife; vec4 mv = modelViewMatrix*vec4(position,1.0); gl_PointSize = aSize*uPx*40.0/max(-mv.z,0.3); gl_Position = projectionMatrix*mv; }`,
      fragmentShader: `varying vec3 vC; varying float vL; void main(){ if (vL <= 0.0) discard; float d = length(gl_PointCoord-0.5); float a = smoothstep(0.5,0.0,d)*clamp(vL,0.0,1.0); gl_FragColor = vec4(vC, a); }`,
      vertexColors: true,
    });
    this.points = new THREE.Points(g, m); this.points.frustumCulled = false;
    scene.add(this.points);
    this.i = 0;
  }
  emit(pos, { n = 20, color = [1, 0.7, 0.3], speed = 3, up = 2, life = 0.8, size = 0.12, gravity = 9.8, spread = 1 }) {
    for (let k = 0; k < n; k++) {
      const i = this.i = (this.i + 1) % this.max;
      this.p[i * 3] = pos.x + (Math.random() - 0.5) * 0.1 * spread; this.p[i * 3 + 1] = pos.y; this.p[i * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.1 * spread;
      const a = Math.random() * Math.PI * 2, s = Math.random() * speed;
      this.v[i * 3] = Math.cos(a) * s; this.v[i * 3 + 1] = up * (0.5 + Math.random()); this.v[i * 3 + 2] = Math.sin(a) * s;
      this.life[i] = life * (0.6 + Math.random() * 0.6);
      const c = Array.isArray(color[0]) ? color[Math.floor(Math.random() * color.length)] : color;
      this.col[i * 3] = c[0]; this.col[i * 3 + 1] = c[1]; this.col[i * 3 + 2] = c[2];
      this.size[i] = size * (0.6 + Math.random() * 0.8); this.grav[i] = gravity;
    }
  }
  sparks(pos) { this.emit(pos, { n: 30, color: [[1, 0.8, 0.3], [1, 0.5, 0.1], [1, 1, 0.8]], speed: 3, up: 3, life: 0.6, size: 0.05 }); }
  steam(pos, n = 12) { this.emit(pos, { n, color: [0.92, 0.94, 0.96], speed: 0.4, up: 1.2, life: 2.5, size: 0.9, gravity: -0.3 }); }
  splash(pos) { this.emit(pos, { n: 25, color: [0.85, 0.92, 0.98], speed: 1.5, up: 2.5, life: 0.9, size: 0.12 }); }
  pollen(pos, n = 60) { this.emit(pos, { n, color: [[0.84, 0.3, 0.86], [0.42, 0.04, 0.8], [1, 0.9, 0.6], [1, 1, 1]], speed: 4, up: 4, life: 4, size: 0.12, gravity: -0.15 }); }
  update(dt, px) {
    this.points.material.uniforms.uPx.value = px;
    for (let i = 0; i < this.max; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      this.v[i * 3 + 1] -= this.grav[i] * dt;
      const drag = this.grav[i] < 0 ? 0.98 : 1;
      this.v[i * 3] *= drag; this.v[i * 3 + 2] *= drag;
      this.p[i * 3] += this.v[i * 3] * dt; this.p[i * 3 + 1] += this.v[i * 3 + 1] * dt; this.p[i * 3 + 2] += this.v[i * 3 + 2] * dt;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.aLife.needsUpdate = true; g.attributes.color.needsUpdate = true; g.attributes.aSize.needsUpdate = true;
  }
}

import * as THREE from 'three';
import { Sky } from 'three/examples/jsm/objects/Sky.js';
import { makeNoise2D } from '../core/noise.js';

// Sky dome, sun, hemisphere light, fog and a distant mountain ring.
export class Atmosphere {
  constructor(scene, quality) {
    this.scene = scene;
    this.sky = new Sky();
    this.sky.scale.setScalar(4000);
    scene.add(this.sky);
    const u = this.sky.material.uniforms;
    u.mieCoefficient.value = 0.005; u.mieDirectionalG.value = 0.8;

    this.sun = new THREE.DirectionalLight(0xffffff, 2.5);
    this.sun.castShadow = quality !== 'low';
    const s = this.sun.shadow;
    s.mapSize.set(quality === 'high' ? 2048 : 1024, quality === 'high' ? 2048 : 1024);
    s.camera.left = -55; s.camera.right = 55; s.camera.top = 55; s.camera.bottom = -55;
    s.camera.near = 1; s.camera.far = 260; s.bias = -0.0004; s.normalBias = 0.04;
    scene.add(this.sun, this.sun.target);

    this.hemi = new THREE.HemisphereLight(0xbfd4ff, 0x4a4036, 0.9);
    scene.add(this.hemi);

    scene.fog = new THREE.FogExp2(0xc0cad6, 0.01);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.buildFarMountains();
  }

  buildFarMountains() {
    const n = makeNoise2D(99);
    const seg = 160, rings = 6;
    const pos = [], idx = [];
    for (let r = 0; r <= rings; r++) {
      const rad = 520 + r * 90;
      for (let i = 0; i <= seg; i++) {
        const a = (i / seg) * Math.PI * 2;
        const x = Math.cos(a) * rad, z = Math.sin(a) * rad;
        const ridge = 1 - Math.abs(n(Math.cos(a) * 3 + r * 0.3, Math.sin(a) * 3));
        const ridge2 = 1 - Math.abs(n(Math.cos(a) * 9, Math.sin(a) * 9 + r));
        let y = (60 + 230 * ridge * ridge + 60 * ridge2) * Math.sin((r / rings) * Math.PI);
        if (r === 0 || r === rings) y = -20;
        pos.push(x, y, z);
      }
    }
    for (let r = 0; r < rings; r++) for (let i = 0; i < seg; i++) {
      const a = r * (seg + 1) + i, b = a + seg + 1;
      idx.push(a, b, a + 1, b, b + 1, a + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx); g.computeVertexNormals();
    this.farUniforms = { uSnowLine: { value: 120 }, uHaze: { value: new THREE.Color() }, uHazeAmt: { value: 0.6 } };
    const m = new THREE.MeshStandardMaterial({ color: 0x5d6370, roughness: 1, fog: false });
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, this.farUniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH; varying float vNy;')
        .replace('#include <fog_vertex>', '#include <fog_vertex>\nvH = position.y; vNy = normal.y;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH; varying float vNy; uniform float uSnowLine; uniform vec3 uHaze; uniform float uHazeAmt;')
        .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n gl_FragColor.rgb = mix(gl_FragColor.rgb, uHaze, uHazeAmt);')
        .replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.92,0.94,0.98), smoothstep(uSnowLine, uSnowLine+40.0, vH) * smoothstep(0.35,0.7,vNy));');
    };
    this.far = new THREE.Mesh(g, m);
    this.scene.add(this.far);
  }

  apply(P, playerPos) {
    const el = THREE.MathUtils.degToRad(P.sunElev), az = THREE.MathUtils.degToRad(P.sunAz);
    this.sunDir.setFromSphericalCoords(1, Math.PI / 2 - el, az);
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    u.turbidity.value = P.turbidity; u.rayleigh.value = P.rayleigh;
    this.sun.color.setRGB(P.sunCol[0], P.sunCol[1], P.sunCol[2]);
    this.sun.intensity = P.sunI;
    this.sun.position.copy(playerPos).addScaledVector(this.sunDir, 120);
    this.sun.target.position.copy(playerPos);
    this.hemi.color.setRGB(P.hemiSky[0], P.hemiSky[1], P.hemiSky[2]);
    this.hemi.groundColor.setRGB(P.hemiGround[0], P.hemiGround[1], P.hemiGround[2]);
    this.hemi.intensity = P.hemiI;
    this.scene.fog.color.setRGB(P.fogCol[0], P.fogCol[1], P.fogCol[2]);
    this.scene.fog.density = P.fogD;
    this.farUniforms.uSnowLine.value = P.farSnow;
    this.farUniforms.uHaze.value.copy(this.scene.fog.color);
    this.farUniforms.uHazeAmt.value = Math.min(0.9, 0.35 + P.fogD * 45);
  }
}

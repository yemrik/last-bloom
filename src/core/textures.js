import * as THREE from 'three';
import { mulberry32 } from './noise.js';

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
function tex(c, repeat = [1, 1]) {
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function grain(ctx, w, h, rnd, amt, n = 4000) {
  for (let i = 0; i < n; i++) {
    const v = Math.floor(rnd() * 255);
    ctx.fillStyle = `rgba(${v},${v},${v},${amt * rnd()})`;
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

export function woodTexture(base = '#6b4a2e', seed = 1) {
  const rnd = mulberry32(seed); const c = canvas(256, 256); const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  const plank = 32;
  for (let y = 0; y < 256; y += plank) {
    const shade = 0.82 + rnd() * 0.3;
    g.fillStyle = `rgba(0,0,0,${0.25 * (1 - shade) + 0.05})`; g.fillRect(0, y, 256, plank);
    for (let k = 0; k < 14; k++) {
      g.strokeStyle = `rgba(30,18,8,${0.08 + rnd() * 0.12})`; g.lineWidth = 1;
      g.beginPath(); const yy = y + rnd() * plank; g.moveTo(0, yy);
      for (let x = 0; x <= 256; x += 16) g.lineTo(x, yy + Math.sin(x * 0.05 + k) * 1.5);
      g.stroke();
    }
    g.fillStyle = 'rgba(20,12,6,0.6)'; g.fillRect(0, y, 256, 2);
    const off = rnd() * 256; g.fillRect(off, y, 2, plank);
  }
  grain(g, 256, 256, rnd, 0.08);
  return tex(c);
}

export function metalTexture(base = '#4a4f55', seed = 2) {
  const rnd = mulberry32(seed); const c = canvas(256, 256); const g = c.getContext('2d');
  g.fillStyle = base; g.fillRect(0, 0, 256, 256);
  grain(g, 256, 256, rnd, 0.1, 6000);
  // rust streaks
  for (let i = 0; i < 18; i++) {
    const x = rnd() * 256, y = rnd() * 256, l = 20 + rnd() * 70;
    const gr = g.createLinearGradient(x, y, x, y + l);
    gr.addColorStop(0, 'rgba(120,60,25,0.35)'); gr.addColorStop(1, 'rgba(120,60,25,0)');
    g.fillStyle = gr; g.fillRect(x, y, 2 + rnd() * 5, l);
  }
  g.strokeStyle = 'rgba(0,0,0,0.35)'; g.lineWidth = 2; g.strokeRect(4, 4, 248, 248);
  g.fillStyle = 'rgba(0,0,0,0.45)';
  for (const [x, y] of [[12, 12], [244, 12], [12, 244], [244, 244]]) { g.beginPath(); g.arc(x, y, 3, 0, 7); g.fill(); }
  return tex(c);
}

export function stoneTexture(base = '#a39e92', seed = 3) {
  const rnd = mulberry32(seed); const c = canvas(256, 256); const g = c.getContext('2d');
  g.fillStyle = '#5f5a52'; g.fillRect(0, 0, 256, 256);
  const rowH = 42;
  for (let y = 0, r = 0; y < 256; y += rowH, r++) {
    let x = (r % 2) * -30;
    while (x < 256) {
      const w = 50 + rnd() * 40;
      const v = 0.8 + rnd() * 0.35;
      const b = parseInt(base.slice(1), 16);
      const R = ((b >> 16) & 255) * v, G = ((b >> 8) & 255) * v, B = (b & 255) * v;
      g.fillStyle = `rgb(${R | 0},${G | 0},${B | 0})`;
      g.fillRect(x + 2, y + 2, w - 4, rowH - 4);
      x += w;
    }
  }
  grain(g, 256, 256, rnd, 0.12, 8000);
  // moss
  for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(70,90,40,${rnd() * 0.25})`; g.beginPath(); g.arc(rnd() * 256, rnd() * 256, 2 + rnd() * 8, 0, 7); g.fill(); }
  return tex(c);
}

export function concreteTexture(seed = 4) {
  const rnd = mulberry32(seed); const c = canvas(256, 256); const g = c.getContext('2d');
  g.fillStyle = '#8c8a84'; g.fillRect(0, 0, 256, 256);
  grain(g, 256, 256, rnd, 0.15, 9000);
  for (let i = 0; i < 10; i++) { g.strokeStyle = 'rgba(40,40,40,0.25)'; g.beginPath(); let x = rnd() * 256, y = rnd() * 256; g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (rnd() - 0.5) * 30; y += rnd() * 20; g.lineTo(x, y); } g.stroke(); }
  return tex(c);
}

// Engraved/printed label as a texture. lines: [{t, size, color, weight}]
export function labelTexture(lines, { w = 512, h = 256, bg = '#1b1c1f', fg = '#e8e4da', border = true, font = 'Montserrat', align = 'center', pad = 24 } = {}) {
  const c = canvas(w, h); const g = c.getContext('2d');
  if (bg) { g.fillStyle = bg; g.fillRect(0, 0, w, h); }
  if (border) { g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 4; g.strokeRect(8, 8, w - 16, h - 16); }
  const total = lines.reduce((s, l) => s + (l.size || 40) * 1.25, 0);
  let y = (h - total) / 2;
  g.textAlign = align; g.textBaseline = 'top';
  for (const l of lines) {
    const s = l.size || 40;
    g.font = `${l.weight || 700} ${s}px ${l.font || font}, sans-serif`;
    g.fillStyle = l.color || fg;
    const x = align === 'center' ? w / 2 : pad;
    g.fillText(l.t, x, y); y += s * 1.25;
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

// Soft leaf-cluster card texture (white, tinted in shader)
export function leafCardTexture(seed = 5) {
  const rnd = mulberry32(seed); const c = canvas(256, 256); const g = c.getContext('2d');
  g.clearRect(0, 0, 256, 256);
  for (let i = 0; i < 140; i++) {
    const a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 110;
    const x = 128 + Math.cos(a) * r, y = 128 + Math.sin(a) * r;
    const v = 170 + rnd() * 85;
    g.fillStyle = `rgb(${v},${v},${v})`;
    g.save(); g.translate(x, y); g.rotate(rnd() * 6.28);
    g.beginPath(); g.ellipse(0, 0, 5 + rnd() * 5, 11 + rnd() * 6, 0, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function loadImageTexture(url) {
  const t = new THREE.TextureLoader().load(url);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}

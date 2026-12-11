// Procedural environmental audio (Web Audio API). There is deliberately NO music:
// only wind, water, wildlife, weather, footsteps and mechanical sounds.
export class Audio {
  constructor() { this.ctx = null; this.ready = false; this.vol = 0.8; }

  start(volume = 0.8) {
    if (this.ctx) { this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = this.ctx = new AC();
    this.master = ctx.createGain(); this.master.gain.value = volume; this.master.connect(ctx.destination);
    this.comp = ctx.createDynamicsCompressor(); this.comp.connect(this.master);
    this.out = ctx.createGain(); this.out.connect(this.comp);
    // shared noise buffers
    this.white = this.noiseBuffer(4, 'white');
    this.brown = this.noiseBuffer(6, 'brown');
    this.pink = this.noiseBuffer(5, 'pink');

    // wind: brown noise through a moving low-pass
    this.wind = this.loop(this.brown, 'lowpass', 420, 0.7, 0);
    this.windGust = this.loop(this.pink, 'bandpass', 900, 0.6, 0);
    // river and waterfall are positional
    this.river = this.loop(this.pink, 'bandpass', 700, 0.5, 0, true);
    this.riverLow = this.loop(this.brown, 'lowpass', 260, 0.6, 0, true, this.river.panner);
    this.fall = this.loop(this.brown, 'lowpass', 900, 0.4, 0, true);
    this.rain = this.loop(this.white, 'highpass', 2500, 0.3, 0);
    this.rainWood = this.loop(this.pink, 'bandpass', 1400, 1.2, 0);
    this.hum = null;
    // insects: faint amplitude-modulated hiss
    this.insects = this.loop(this.white, 'bandpass', 5200, 8, 0);
    const lfo = ctx.createOscillator(); lfo.frequency.value = 23; const lg = ctx.createGain(); lg.gain.value = 0.5;
    lfo.connect(lg); lg.connect(this.insects.gain.gain); lfo.start();
    this.birdTimer = 2; this.creakTimer = 6; this.thunderTimer = 25; this.dripTimer = 0;
    this.ready = true;
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1); }

  noiseBuffer(sec, type) {
    const ctx = this.ctx, n = ctx.sampleRate * sec, b = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0);
    let last = 0, b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (type === 'white') d[i] = w;
      else if (type === 'brown') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
      else { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
    }
    return b;
  }
  panner() {
    const p = this.ctx.createPanner();
    p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 6; p.maxDistance = 400; p.rolloffFactor = 1.1;
    p.connect(this.out); return p;
  }
  loop(buf, ftype, freq, q, gain, positional = false, sharedPanner = null) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
    src.playbackRate.value = 0.9 + Math.random() * 0.2;
    const f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.value = freq; f.Q.value = q;
    const g = ctx.createGain(); g.gain.value = gain;
    src.connect(f); f.connect(g);
    let panner = sharedPanner;
    if (positional && !panner) panner = this.panner();
    g.connect(panner || this.out);
    src.start(0, Math.random() * buf.duration);
    return { src, filter: f, gain: g, panner };
  }
  setGain(node, v, tc = 0.5) { if (node) node.gain.gain.setTargetAtTime(Math.max(0, v), this.ctx.currentTime, tc); }
  setPos(panner, v) {
    if (!panner) return;
    const t = this.ctx.currentTime;
    if (panner.positionX) { panner.positionX.setTargetAtTime(v.x, t, 0.05); panner.positionY.setTargetAtTime(v.y, t, 0.05); panner.positionZ.setTargetAtTime(v.z, t, 0.05); }
    else panner.setPosition(v.x, v.y, v.z);
  }
  listener(cam) {
    const L = this.ctx.listener, t = this.ctx.currentTime;
    const f = { x: -Math.sin(cam.rotation.y) * Math.cos(cam.rotation.x), y: Math.sin(cam.rotation.x), z: -Math.cos(cam.rotation.y) * Math.cos(cam.rotation.x) };
    if (L.positionX) {
      L.positionX.setTargetAtTime(cam.position.x, t, 0.02); L.positionY.setTargetAtTime(cam.position.y, t, 0.02); L.positionZ.setTargetAtTime(cam.position.z, t, 0.02);
      L.forwardX.setTargetAtTime(f.x, t, 0.02); L.forwardY.setTargetAtTime(f.y, t, 0.02); L.forwardZ.setTargetAtTime(f.z, t, 0.02);
      L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0;
    } else { L.setPosition(cam.position.x, cam.position.y, cam.position.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
  }

  // ---- one-shots ----
  burst(o) { try { this._burst(o); } catch (e) { console.warn('audio', e); } }
  _burst({ buf = this.white, type = 'bandpass', freq = 1000, q = 1, dur = 0.15, gain = 0.3, attack = 0.005, pos = null, rate = 1, sweep = null, delay = 0 }) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const s = ctx.createBufferSource(); s.buffer = buf; s.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g);
    if (pos) { const p = this.panner(); this.setPos(p, pos); g.connect(p); } else g.connect(this.out);
    const off = Math.max(0, Math.random() * (s.buffer.duration - dur - 0.1));
    s.loop = dur > s.buffer.duration - 0.2;
    s.start(t, off); s.stop(t + dur + 0.05);
  }
  tone(o) { try { this._tone(o); } catch (e) { console.warn('audio', e); } }
  _tone({ type = 'sine', f0 = 100, f1 = null, dur = 0.3, gain = 0.2, pos = null, delay = 0 }) {
    if (!this.ready) return;
    const ctx = this.ctx, t = ctx.currentTime + delay;
    const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    if (pos) { const p = this.panner(); this.setPos(p, pos); g.connect(p); } else g.connect(this.out);
    o.start(t); o.stop(t + dur + 0.05);
  }
  step(surface, speed) {
    const k = 0.7 + Math.min(1, speed / 7) * 0.5;
    if (surface === 'snow') { this.burst({ freq: 1800, q: 0.7, dur: 0.22, gain: 0.22 * k }); this.burst({ buf: this.brown, type: 'lowpass', freq: 500, dur: 0.18, gain: 0.25 * k }); }
    else if (surface === 'ice') { this.burst({ freq: 3200, q: 2, dur: 0.07, gain: 0.12 * k }); this.burst({ buf: this.brown, type: 'lowpass', freq: 300, dur: 0.1, gain: 0.2 * k }); }
    else if (surface === 'wood') { this.tone({ f0: 140, f1: 80, dur: 0.12, gain: 0.25 * k }); this.burst({ freq: 900, q: 1.5, dur: 0.06, gain: 0.08 * k }); }
    else if (surface === 'water') { this.burst({ buf: this.pink, freq: 900, q: 0.8, dur: 0.35, gain: 0.25, sweep: 400 }); }
    else if (surface === 'leaves') { this.burst({ freq: 3000, q: 0.6, dur: 0.18, gain: 0.16 * k }); }
    else { this.burst({ buf: this.pink, type: 'lowpass', freq: 1300, dur: 0.12, gain: 0.2 * k }); this.burst({ freq: 3500, q: 0.6, dur: 0.06, gain: 0.04 * k }); }
  }
  land(v) { this.burst({ buf: this.brown, type: 'lowpass', freq: 400, dur: 0.25, gain: Math.min(0.5, v * 0.04) }); }
  clunk(pos, heavy = 1) {
    this.tone({ f0: 90 * heavy, f1: 45, dur: 0.35, gain: 0.35, pos });
    this.burst({ freq: 1600, q: 3, dur: 0.12, gain: 0.18, pos });
    this.burst({ buf: this.brown, type: 'lowpass', freq: 700, dur: 0.3, gain: 0.3, pos });
  }
  click(pos) { this.burst({ freq: 4000, q: 4, dur: 0.04, gain: 0.15, pos }); this.tone({ type: 'square', f0: 1800, dur: 0.03, gain: 0.03, pos }); }
  spark(pos) { for (let i = 0; i < 6; i++) this.burst({ freq: 2500 + Math.random() * 4000, q: 3, dur: 0.05, gain: 0.2, pos, delay: i * 0.05 + Math.random() * 0.04 }); }
  fault(pos) { this.tone({ type: 'sawtooth', f0: 70, f1: 40, dur: 0.8, gain: 0.12, pos }); this.spark(pos); this.burst({ freq: 300, q: 0.5, dur: 0.6, gain: 0.2, pos, sweep: 120 }); }
  steam(pos, dur = 2) { this.burst({ freq: 3500, type: 'highpass', q: 0.5, dur, gain: 0.25, attack: 0.1, pos }); }
  iceCrack(pos) {
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) this.burst({ freq: 900 + Math.random() * 2500, q: 6, dur: 0.06 + Math.random() * 0.1, gain: 0.25, pos, delay: i * (0.03 + Math.random() * 0.12) });
    this.tone({ f0: 160 + Math.random() * 60, f1: 50, dur: 0.6, gain: 0.15, pos });
  }
  thunder() { this.burst({ buf: this.brown, type: 'lowpass', freq: 220, dur: 4, gain: 0.7, attack: 0.3, sweep: 60 }); this.burst({ buf: this.brown, type: 'lowpass', freq: 600, dur: 0.8, gain: 0.3, delay: 0.1 }); }
  bird(pos) {
    // short synthesized chirps with randomized contour (birdsong-like, not musical phrases)
    const base = 2600 + Math.random() * 2200; const n = 2 + Math.floor(Math.random() * 5);
    for (let i = 0; i < n; i++) this.tone({ f0: base * (0.85 + Math.random() * 0.4), f1: base * (1.15 + Math.random() * 0.4), dur: 0.05 + Math.random() * 0.07, gain: 0.04, pos, delay: i * (0.08 + Math.random() * 0.08) });
  }
  creak(pos) { this.tone({ type: 'sawtooth', f0: 55 + Math.random() * 20, f1: 38, dur: 0.9, gain: 0.04, pos }); }
  drip(pos) { this.tone({ f0: 900 + Math.random() * 900, f1: 400, dur: 0.08, gain: 0.05, pos }); }
  startHum(pos) {
    if (!this.ready || this.hum) return;
    const ctx = this.ctx;
    const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 50;
    const o2 = ctx.createOscillator(); o2.type = 'sine'; o2.frequency.value = 100;
    const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260;
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(0.09, ctx.currentTime, 1.5);
    o.connect(f); o2.connect(f); f.connect(g);
    const p = this.panner(); p.refDistance = 3; this.setPos(p, pos); g.connect(p);
    o.start(); o2.start(); this.hum = { o, o2, g };
  }
  // continuous ambience driven by season params
  update(dt, P, ctx) {
    if (!this.ready) return;
    const { cam, riverPos, fallPos, rain, indoor, storm } = ctx;
    this.listener(cam);
    const wind = P.wind * (1 + storm * 1.5) * (indoor ? 0.35 : 1);
    this.setGain(this.wind, wind * 0.55, 1.2);
    this.wind.filter.frequency.setTargetAtTime(300 + 400 * wind + Math.sin(performance.now() * 0.0003) * 120, this.ctx.currentTime, 1);
    this.setGain(this.windGust, wind * 0.12 * (0.5 + 0.5 * Math.sin(performance.now() * 0.0007)), 0.8);
    const water = 1 - P.ice;
    this.setPos(this.river.panner, riverPos);
    this.setGain(this.river, water * 0.35, 1.5); this.setGain(this.riverLow, water * 0.3, 1.5);
    this.setPos(this.fall.panner, fallPos); this.setGain(this.fall, P.waterfall * 1.4, 2);
    this.setGain(this.rain, rain * 0.25, 1.5); this.setGain(this.rainWood, rain * (indoor ? 0.35 : 0.08), 1.5);
    this.setGain(this.insects, P.insects * 0.05 * (indoor ? 0.3 : 1), 2);
    // wildlife
    this.birdTimer -= dt;
    if (this.birdTimer < 0) {
      this.birdTimer = 1.2 + Math.random() * 4 / Math.max(0.15, P.birds);
      if (Math.random() < P.birds && !indoor) {
        const a = Math.random() * Math.PI * 2, r = 12 + Math.random() * 35;
        this.bird({ x: cam.position.x + Math.cos(a) * r, y: cam.position.y + 6 + Math.random() * 8, z: cam.position.z + Math.sin(a) * r });
      }
    }
    this.creakTimer -= dt;
    if (this.creakTimer < 0) {
      this.creakTimer = 6 + Math.random() * 12;
      if (P.wind > 0.3) this.creak({ x: cam.position.x + (Math.random() - 0.5) * 30, y: cam.position.y + 4, z: cam.position.z + (Math.random() - 0.5) * 30 });
    }
  }
}

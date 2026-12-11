import '@fontsource/montserrat/latin-400.css';
import '@fontsource/montserrat/latin-500.css';
import '@fontsource/montserrat/latin-600.css';
import '@fontsource/montserrat/latin-700.css';
import '@fontsource/montserrat/latin-800.css';
import '@fontsource/montserrat/latin-300.css';
import './style.css';
import * as THREE from 'three';
import { state, settings, events, saveGame, loadGame, clearSave, resetState, SEASONS, addLog } from './core/store.js';
import { Input } from './core/input.js';
import { Terrain } from './world/terrain.js';
import { Atmosphere } from './world/atmosphere.js';
import { Water, waterUniforms } from './world/water.js';
import { Vegetation, vegUniforms } from './world/vegetation.js';
import { GroundCover, groundUniforms } from './world/groundcover.js';
import { Weather } from './world/weather.js';
import { seasonParams, stagedT } from './world/seasons.js';
import { buildStation, buildShed, buildBridge, buildRuins, buildSignposts, snowCaps } from './world/structures.js';
import { FX } from './world/fx.js';
import { SITES, riverX, riverY } from './world/layout.js';
import { Player } from './player/player.js';
import { ViewModel } from './player/viewmodel.js';
import { Interaction } from './interaction/interaction.js';
import { Inspect } from './interaction/inspect.js';
import { Audio } from './audio/audio.js';
import { UI } from './ui/ui.js';
import { WinterPuzzle } from './puzzles/winter.js';
import { SpringPuzzle } from './puzzles/spring.js';
import { SummerPuzzle } from './puzzles/summer.js';
import { AutumnPuzzle } from './puzzles/autumn.js';
import { currentGoal, makeBeacon } from './ui/guide.js';

const CHAPTERS = [['WINTER', 'The Beginning'], ['SPRING', 'Discovery'], ['SUMMER', 'Creation'], ['AUTUMN', 'Mastery'], ['BLOOM', '']];
const nextFrame = () => new Promise(r => requestAnimationFrame(() => setTimeout(r, 0)));

function relaunch(mode) { location.hash = mode; location.reload(); }

class Game {
  constructor() {
    this.canvas = document.getElementById('game');
    this.scanVisuals = [];
    this.audio = new Audio();
    this.audioQueue = [];
    this.activeTool = null; this.scannerOn = false;
    this.seasonT = 0; this.t = 0; this.storm = 0; this.stormT = 20; this.rainT = 40;
    this.running = false; this.inMenu = true;
  }
  onAudio(fn) { if (this.audio.ready) fn(); else this.audioQueue.push(fn); }

  async init() {
    const q = settings.quality;
    let renderer;
    try {
      renderer = this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: q !== 'low', powerPreference: 'high-performance' });
    } catch (e) {
      throw new Error('WebGL is not available in this browser. Please use a recent desktop Chrome, Edge or Firefox with hardware acceleration enabled.');
    }
    renderer.setPixelRatio(Math.min(devicePixelRatio, q === 'high' ? 1.75 : q === 'medium' ? 1.25 : 1));
    renderer.shadowMap.enabled = q !== 'low'; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.85;
    renderer.autoClear = false;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(settings.fov, 1, 0.08, 6000);
    this.scene.add(this.camera);
    this.input = new Input(this.canvas);
    this.ui = new UI(this); this.hud = this.ui;
    addEventListener('resize', () => this.resize()); this.resize();

    const steps = [
      ['Shaping the valley…', () => { this.terrain = new Terrain(); this.scene.add(this.terrain.mesh); }],
      ['Gathering the sky…', () => { this.atmo = new Atmosphere(this.scene, q); }],
      ['Filling the river…', () => { this.water = new Water(this.scene, this.terrain); }],
      ['Growing the forest…', () => { this.veg = new Vegetation(this.scene, this.terrain, q); }],
      ['Seeding the meadows…', () => { this.ground = new GroundCover(this.scene, this.terrain, q); this.weather = new Weather(this.scene, q); this.fx = new FX(this.scene); }],
      ['Raising the old structures…', () => {
        this.station = buildStation(this.scene, this.terrain); this.shed = buildShed(this.scene, this.terrain);
        this.bridge = buildBridge(this.scene, this.terrain); buildRuins(this.scene, this.terrain, this.water); buildSignposts(this.scene, this.terrain);
      }],
      ['Waking the instruments…', () => {
        this.player = new Player(this.camera, this.terrain, this.input);
        this.player.onStep = (s, v) => this.audio.step(this.surfaceSound(s), v);
        this.player.onLand = (v) => this.audio.land(v);
        this.viewmodel = new ViewModel(this.camera);
        this.ix = new Interaction(this); this.ui.g = this;
        this.inspect = new Inspect(this);
      }],
      ['Restoring memories…', () => {
        if (this.pendingContinue) loadGame();
        this.buildPuzzles();
        this.beacon = makeBeacon(this.scene); this.beacon.visible = false;
      }],
      ['Compiling shaders…', () => { this.applySeason(true); this.renderer.compile(this.scene, this.camera); }],
    ];
    for (let i = 0; i < steps.length; i++) {
      this.ui.setLoading(i / steps.length, steps[i][0]); await nextFrame();
      steps[i][1]();
    }
    this.ui.setLoading(1, 'Ready'); await nextFrame();
    this.bindKeys();
    this.menuCam();
    this.ui.showMenu();
    this.last = performance.now();
    this.running = true;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  buildPuzzles() {
    this.puzzles = {
      winter: new WinterPuzzle(this, this.station, this.shed),
      spring: new SpringPuzzle(this),
      summer: new SummerPuzzle(this),
      autumn: new AutumnPuzzle(this),
    };
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
  }

  bindKeys() {
    events.on('unlock', () => { if (this.ui.mode === 'play' || this.ui.mode === 'note' || this.ui.mode === 'journal' || this.ui.mode === 'inspect') this.ui.pause(); });
    events.on('draglook', () => { this.ui.toast('Pointer lock unavailable here — hold the left mouse button and drag to look.'); });
    events.on('settings', () => { this.audio.setVolume(settings.volume); this.camera.fov = settings.fov; this.camera.updateProjectionMatrix(); });
    events.on('key', (code) => {
      if (this.ui.mode !== 'play') return;
      if (code === 'KeyQ' && state.tools.scanner) this.toggleScanner();
      const map = { Digit1: 'scanner', Digit2: 'repair', Digit3: 'detector', Digit4: 'terminal' };
      if (map[code] && state.tools[map[code]]) this.selectTool(this.activeTool === map[code] ? null : map[code]);
      if (code === 'Digit0') this.selectTool(null);
      if (code === 'KeyH') this.showHint2();
    });
  }

  // ---------- flow ----------
  async start(cont) {
    if (cont) {
      // reload world state from save: simplest robust path is a page reload with a flag
      relaunch('continue'); return;
    }
    // world was built from a pristine state: keep the puzzles' live state objects linked
    const keep = state.puzzles; clearSave(); resetState(); state.puzzles = keep;
    if (this.dirty) { relaunch('new'); return; }
    this.beginPlay(true);
  }
  beginPlay(fresh) {
    this.inMenu = false;
    this.audio.start(settings.volume); this.audioQueue.forEach(f => f()); this.audioQueue = [];
    this.ui.enterPlay();
    this.dirty = true;
    if (fresh || !state.player) {
      const s = SITES.spawn;
      this.player.place(s.x, s.z, 0.12);
      state.stats.startTime = Date.now(); state.stats.playTime = 0;
      this.ui.chapter(...CHAPTERS[0]);
      this.pendingShot = 2.5;
      this.showHint('Click to look around · WASD to move · Shift to run', 9);
    } else {
      const p = state.player;
      this.player.place(p.x, p.z, p.yaw, p.y + 0.05);
      this.ui.chapter(CHAPTERS[state.stage][0], 'Journey continued');
    }
    this.seasonT = state.stage;
    if (state.tools.scanner) this.selectTool(null);
    this.applySeason(true);
    this.input.enabled = true;
    this.input.lock();
    setTimeout(() => { if (!this.input.locked && !this.input.dragLook) { document.getElementById('click-to-play').classList.remove('hidden'); } }, 400);
    events.on('lock', () => document.getElementById('click-to-play').classList.add('hidden'));
  }
  restart() { clearSave(); relaunch('new'); }
  save() { saveGame(this.player ? this.player.snapshot() : null); }
  saveNow() { if (!this.inMenu) this.save(); }
  showHint(text, sec) {
    const h = document.getElementById('hint'); h.textContent = text; h.classList.remove('hidden'); h.style.opacity = 1;
    clearTimeout(this.hintTO); this.hintTO = setTimeout(() => { h.style.opacity = 0; }, sec * 1000);
  }

  giveTool(name) {
    state.tools[name] = true;
    const msg = { scanner: 'Field Scanner acquired — press Q to scan', repair: 'Repair Tool acquired — hold E on broken mechanisms', detector: 'Signal Detector acquired — follow the arrow to dead towers', terminal: 'Portable Terminal acquired — it lists every Core module (4)' }[name];
    this.ui.toast(msg, 'success');
    this.selectTool(name);
    this.ui.renderTools(); this.save();
  }
  selectTool(name) {
    if (name && !state.tools[name]) return;
    if (name !== 'scanner' && this.scannerOn) this.setScanner(false);
    this.activeTool = name; this.viewmodel.setTool(name);
    if (name) this.viewmodel.setHeld(null);
    this.ui.renderTools();
  }
  toggleScanner() { if (this.activeTool !== 'scanner') this.selectTool('scanner'); this.setScanner(!this.scannerOn); }
  setScanner(on) {
    this.scannerOn = on; this.ui.scannerOverlay(on);
    if (on) { this.audio.tone({ type: 'sine', f0: 600, f1: 1400, dur: 0.25, gain: 0.05 }); this.audio.burst({ freq: 6000, q: 1, dur: 0.4, gain: 0.05 }); }
  }

  advanceSeason(n) {
    if (state.stage >= n) return;
    state.stage = n; this.save();
    this.transitioning = true;
    this.ui.chapter(...CHAPTERS[n]);
    this.ui.renderSeasons();
    if (n === 1) {
      const at = new THREE.Vector3(riverX(this.player.pos.z), riverY(this.player.pos.z), this.player.pos.z);
      for (let k = 0; k < 10; k++) setTimeout(() => this.audio.iceCrack(at.clone().add(new THREE.Vector3((Math.random() - 0.5) * 30, 0, (Math.random() - 0.5) * 40))), 800 + k * 900 + Math.random() * 500);
    }
    if (n === 3) this.rainT = 30;
  }
  finale() {
    this.puzzles.autumn.applySolved(false);
    const core = new THREE.Vector3(SITES.core.x, this.terrain.getHeight(SITES.core.x, SITES.core.z) + 4, SITES.core.z);
    for (let k = 0; k < 14; k++) setTimeout(() => this.fx.pollen(core.clone().add(new THREE.Vector3(0, k * 0.2, 0)), 70), k * 350);
    this.audio.clunk(core, 0.5); this.audio.steam(core, 4);
    state.stage = 4; this.transitioning = true; this.ui.renderSeasons();
    this.ui.chapter('BLOOM', '');
    this.finaleT = 16;
  }
  surfaceSound(s) {
    if (s === 'ice') return 'ice';
    if (s === 'wood') return 'wood';
    if (s === 'water') return 'water';
    const P = this.P;
    if (P && P.snow > 0.5) return 'snow';
    if (P && P.fall > 0.6) return 'leaves';
    return 'grass';
  }
  // Both comparison shots are framed from the same vantage point over the valley where the journey began.
  captureShot(key) {
    try {
      const cam = this.camera, sp = SITES.spawn;
      const savedP = cam.position.clone(), savedR = cam.rotation.clone();
      cam.position.set(sp.x - 3, this.terrain.getHeight(sp.x - 3, sp.z + 4) + 2.6, sp.z + 4);
      cam.rotation.set(-0.02, 0.1, 0, 'YXZ'); cam.updateMatrixWorld();
      const ws = this.weather; const vis = [ws.snow.pts.visible, ws.rain.pts.visible];
      ws.snow.pts.visible = false; ws.rain.pts.visible = false;
      const gc = groundUniforms.uCam.value.clone(); groundUniforms.uCam.value.copy(cam.position);
      const r = this.renderer; r.clear(); r.render(this.scene, cam);
      const src = r.domElement;
      const c = document.createElement('canvas'); c.width = 640; c.height = 360;
      const ctx = c.getContext('2d');
      const sw = src.width, sh = src.height, ar = 16 / 9;
      let w = sw, h = sw / ar; if (h > sh) { h = sh; w = sh * ar; }
      ctx.drawImage(src, (sw - w) / 2, (sh - h) / 2, w, h, 0, 0, 640, 360);
      state.shots[key] = c.toDataURL('image/jpeg', 0.72);
      ws.snow.pts.visible = vis[0]; ws.rain.pts.visible = vis[1]; groundUniforms.uCam.value.copy(gc);
      cam.position.copy(savedP); cam.rotation.copy(savedR);
      this.save();
    } catch (e) { console.warn('capture failed', e); }
  }

  // ---------- seasons ----------
  applySeason(force) {
    const P = this.P = seasonParams(this.seasonT);
    // staged sub-progress: snow melts first, water frees, plants grow later
    const snowT = stagedT(this.seasonT, 0), iceT = stagedT(this.seasonT, 0.15), growT = stagedT(this.seasonT, 0.35);
    const Ps = seasonParams(snowT), Pi = seasonParams(iceT), Pg = seasonParams(growT);
    P.snow = Ps.snow; P.ice = Pi.ice; P.waterfall = Pi.waterfall; P.grass = Pg.grass; P.flowers = Pg.flowers; P.leafScale = Pg.leafScale;
    P.grassCol = Pg.grassCol; P.dryCol = Pg.dryCol;
    const tu = this.terrain.uniforms;
    tu.uSnow.value = P.snow; tu.uGrassCol.value.setRGB(...P.grassCol); tu.uDryCol.value.setRGB(...P.dryCol); tu.uWet.value = P.wet;
    vegUniforms.uSnow.value = P.snow; vegUniforms.uLeafScale.value = P.leafScale; vegUniforms.uLeafDrop.value = P.leafDrop;
    vegUniforms.uLeafA.value.setRGB(...P.leafA); vegUniforms.uLeafB.value.setRGB(...P.leafB); vegUniforms.uConifer.value.setRGB(...P.conifer);
    vegUniforms.uSway.value = P.sway * (1 + this.storm);
    groundUniforms.uGrassH.value = P.grass * 0.75; groundUniforms.uFlowers.value = P.flowers;
    groundUniforms.uGrassCol.value.setRGB(...P.grassCol); groundUniforms.uDryCol.value.setRGB(...P.dryCol); groundUniforms.uSway.value = P.sway;
    waterUniforms.uIce.value = P.ice; waterUniforms.uFlow.value = P.waterfall; waterUniforms.uDeep.value.setRGB(...P.water);
    const pos = this.player ? this.player.pos : new THREE.Vector3();
    this.atmo.apply(P, this.inMenu ? this.camera.position : pos);
    this.renderer.toneMappingExposure = P.exposure;
    for (const m of snowCaps) m.visible = P.snow > 0.25;
    if (this.player) this.player.iceWalk = P.ice > 0.5;
    // shared lighting/fog uniforms for custom shaders
    const fog = this.scene.fog;
    for (const U of [groundUniforms, waterUniforms]) {
      U.uFogColor.value.copy(fog.color); U.uFogDensity.value = fog.density;
      U.uSunDir.value.copy(this.atmo.sunDir); U.uSunCol.value.copy(this.atmo.sun.color).multiplyScalar(this.atmo.sun.intensity * 0.32);
    }
    groundUniforms.uAmb.value.copy(this.atmo.hemi.color).multiplyScalar(this.atmo.hemi.intensity * 0.55);
    waterUniforms.uSky.value.copy(fog.color);
  }

  // ---------- menu camera ----------
  menuCam() {
    this.menuA = 0;
    const s = SITES.spawn;
    this.camera.position.set(s.x - 6, this.terrain.getHeight(s.x, s.z) + 6, s.z + 6);
  }

  // ---------- loop ----------
  frame() {
    const now = performance.now();
    let dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
    this.t += dt;
    try { this.update(dt); this.renderScene(); }
    catch (e) { console.error(e); this.showError(e); }
    this.input.endFrame();
  }
  update(dt) {
    const t = this.t, ui = this.ui;
    vegUniforms.uTime.value = t; groundUniforms.uTime.value = t; waterUniforms.uTime.value = t;
    // season progression
    if (this.seasonT < state.stage) {
      this.seasonT = Math.min(state.stage, this.seasonT + dt / (state.stage === 4 ? 14 : 24));
      if (this.seasonT >= state.stage) this.transitioning = false;
    }
    this.applySeason();
    const P = this.P;
    // storms & showers
    if (P.snowFx > 0.5) { this.stormT -= dt; if (this.stormT < 0) { this.stormT = 25 + Math.random() * 30; this.stormDur = 8 + Math.random() * 6; } }
    if (this.stormDur > 0) { this.stormDur -= dt; this.storm += (1 - this.storm) * dt * 0.4; } else this.storm += (0 - this.storm) * dt * 0.3;
    if (P.fall > 0.6) {
      this.rainT -= dt;
      if (this.rainT < 0) { this.rainT = 50 + Math.random() * 40; this.rainDur = 20 + Math.random() * 15; setTimeout(() => this.audio.thunder(), 4000 + Math.random() * 6000); }
    }
    if (this.rainDur > 0) { this.rainDur -= dt; this.weather.rainAmt = Math.min(1, this.weather.rainAmt + dt * 0.2); }
    else this.weather.rainAmt = Math.max(0, this.weather.rainAmt - dt * 0.15);
    if (P.fall < 0.3) this.weather.rainAmt = 0;

    if (this.inMenu) {
      this.menuA += dt * 0.02;
      const s = SITES.spawn;
      const ty = this.terrain.getHeight(s.x, s.z) + 5;
      this.camera.position.set(s.x - 4 + Math.sin(this.menuA) * 5, ty + Math.sin(this.menuA * 0.7) * 0.6, s.z + 8);
      this.camera.rotation.set(0.02, -0.18 + Math.sin(this.menuA * 0.8) * 0.1, 0, 'YXZ');
      groundUniforms.uCam.value.copy(this.camera.position);
      this.weather.update(dt, t, this.camera.position, P, this.renderer.getPixelRatio(), 0.3);
      return;
    }
    const playing = ui.mode === 'play';
    const inspecting = ui.mode === 'inspect';
    this.input.enabled = playing;
    let [mdx, mdy] = [this.input.mdx, this.input.mdy];
    if (inspecting) { this.input.consumeMouse(); this.inspect.update(dt, mdx, mdy); mdx = mdy = 0; }
    this.player.frozen = !playing;
    this.player.update(dt, playing);
    if (this.player.pos.y < -60) { const s = SITES.spawn; this.player.place(s.x, s.z, 0); }
    groundUniforms.uCam.value.copy(this.camera.position);
    if (playing || inspecting) state.stats.playTime += dt;

    this.ix.update(dt);
    for (const k in this.puzzles) this.puzzles[k].update(dt, t, P);
    this.bridge.update(dt);
    this.fx.update(dt, this.renderer.getPixelRatio());
    for (const v of this.scanVisuals) v.obj.visible = this.scannerOn && v.when();
    this.weather.update(dt, t, this.camera.position, P, this.renderer.getPixelRatio(), this.storm);
    this.viewmodel.update(dt, this.player, mdx, mdy, this.atmo);
    this.updateGadgets(dt, t);
    this.updateGuide(dt, t);
    this.drawCompass();
    // ambience
    const pz = this.player.pos.z;
    const rz = Math.max(-184, Math.min(310, pz));
    const riverPos = { x: riverX(rz), y: riverY(rz), z: rz };
    const s = SITES.station; const pp = this.player.pos;
    const indoor = Math.abs(pp.x - s.x) < 4.6 && Math.abs(pp.z - s.z) < 3.6;
    this.audio.update(dt, P, { cam: this.camera, riverPos, fallPos: this.water.fallBase, rain: this.weather.rainAmt, indoor, storm: this.storm });
    if (P.ice > 0.05 && P.ice < 0.95 && Math.random() < dt * 0.8) this.audio.iceCrack(new THREE.Vector3(riverPos.x + (Math.random() - 0.5) * 10, riverPos.y, pz + (Math.random() - 0.5) * 30));
    if (P.snow > 0.05 && P.snow < 0.9 && Math.random() < dt * 3) this.audio.drip({ x: pp.x + (Math.random() - 0.5) * 12, y: pp.y + 2, z: pp.z + (Math.random() - 0.5) * 12 });
    // screenshots for the finale
    if (this.pendingShot !== undefined) { this.pendingShot -= dt; if (this.pendingShot <= 0) { this.pendingShot = undefined; this.captureShot('before'); } }
    if (this.finaleT !== undefined) {
      this.finaleT -= dt;
      if (this.finaleT < 2 && !state.shots.after) this.captureShot('after');
      if (this.finaleT <= 0) { this.finaleT = undefined; state.finished = true; this.save(); this.input.unlock(); this.ui.showFinale(); }
    }
    if (this.saveT === undefined) this.saveT = 20;
    this.saveT -= dt; if (this.saveT < 0) { this.saveT = 20; if (playing) this.save(); }
  }

  updateGadgets(dt, t) {
    const vm = this.viewmodel;
    if (this.activeTool === 'scanner') {
      const { g, t: tex } = vm.scanScreen;
      g.fillStyle = '#020418'; g.fillRect(0, 0, 256, 160);
      g.strokeStyle = this.scannerOn ? '#4d6bff' : '#1a2466'; g.lineWidth = 2;
      for (let r = 20; r < 160; r += 30) { g.beginPath(); g.arc(128, 150, r, Math.PI, 2 * Math.PI); g.stroke(); }
      if (this.scannerOn) { const a = Math.PI + ((t * 1.5) % 1) * Math.PI; g.strokeStyle = '#d517db'; g.beginPath(); g.moveTo(128, 150); g.lineTo(128 + Math.cos(a) * 140, 150 + Math.sin(a) * 140); g.stroke(); }
      g.fillStyle = '#9aa8ff'; g.font = '600 18px monospace'; g.fillText(this.scannerOn ? 'SCANNING' : 'STANDBY  [Q]', 10, 22);
      tex.needsUpdate = true;
    }
    if (this.activeTool === 'detector' || state.tools.detector) {
      const sp = this.puzzles.summer; const n = sp.nearestDead(this.player.pos);
      if (this.activeTool === 'detector') {
        const { g, t: tex } = vm.detScreen;
        g.fillStyle = '#05060c'; g.fillRect(0, 0, 256, 160);
        if (n && state.stage >= 2) {
          const ang = Math.atan2(n.T.t.x - this.player.pos.x, n.T.t.z - this.player.pos.z);
          const rel = ang - (this.player.yaw + Math.PI);
          const strength = Math.max(0.05, 1 - n.d / 220);
          g.save(); g.translate(70, 80); g.rotate(-rel); g.fillStyle = '#d517db';
          g.beginPath(); g.moveTo(0, -42); g.lineTo(18, 14); g.lineTo(0, 4); g.lineTo(-18, 14); g.closePath(); g.fill(); g.restore();
          for (let k = 0; k < 6; k++) { g.fillStyle = k / 6 < strength ? '#7dffa0' : '#1f2a24'; g.fillRect(140 + k * 18, 120 - k * 14, 12, 14 + k * 14); }
          g.fillStyle = '#ccc'; g.font = '600 16px monospace'; g.fillText(`${Math.round(n.d)} m`, 140, 30);
          this.beepT = (this.beepT || 0) - dt;
          if (this.beepT < 0) { this.beepT = 0.15 + 1.6 * (1 - strength); this.audio.tone({ type: 'sine', f0: 1500, dur: 0.05, gain: 0.03 }); vm.detTip.material.emissiveIntensity = 4; }
          else vm.detTip.material.emissiveIntensity *= 0.9;
        } else { g.fillStyle = '#7dffa0'; g.font = '600 20px monospace'; g.fillText(state.stage < 2 ? 'NO CARRIER' : 'ALL LINKS UP', 30, 90); }
        tex.needsUpdate = true;
      }
    }
    if (this.activeTool === 'terminal') {
      const { g, t: tex } = vm.termScreen; const A = this.puzzles.autumn.P;
      g.fillStyle = '#04050b'; g.fillRect(0, 0, 320, 220);
      g.fillStyle = '#6b0acb'; g.fillRect(0, 0, 320, 6);
      g.font = '600 15px monospace'; g.fillStyle = '#9aa3b8'; g.fillText('CORE MODULES', 10, 26);
      const rows = [['POWER', '-', 'a3f1'], ['WATER', 'PWR', '7c22'], ['NETWORK', 'PWR', 'e910'], ['SENSORS', 'NET', '4b8d'], ['DATABASE', 'PWR,NET', 'c05e'], ['AI MODEL', 'SEN,DB', '91af'], ['UPDATE-7', 'NET', '5e0b']];
      rows.forEach(([id, d, sig], i) => {
        const y = 52 + i * 23; const st = A.quarantined[id] ? 'QUAR' : A.running[id] ? 'RUN' : 'off';
        g.fillStyle = id === 'UPDATE-7' ? '#ff8a8a' : '#e6e6f0'; g.fillText(id.padEnd(9), 10, y);
        g.fillStyle = '#8890a8'; g.fillText(d.padEnd(8), 110, y);
        g.fillStyle = id === 'UPDATE-7' ? '#ff5a5a' : '#7dffa0'; g.fillText(sig + (id === 'UPDATE-7' ? '!' : ''), 200, y);
        g.fillStyle = st === 'RUN' ? '#7dffa0' : st === 'QUAR' ? '#ffb27a' : '#555'; g.fillText(st, 262, y);
      });
      tex.needsUpdate = true;
    }
  }

  objective() { const g = this.goal; return g && g.pos ? { pos: g.pos, label: g.title.split(' ').slice(-2).join(' ') } : null; }
  updateGuide(dt, t) {
    const goal = this.goal = currentGoal(this);
    if (goal.id !== this.goalId) {
      const first = this.goalId === undefined;
      this.goalId = goal.id; this.hintLevel = 0; this.stuckT = 0;
      this.ui.setGoal(goal.title, !first);
      this.ui.hideHintCard();
    }
    this.stuckT = (this.stuckT || 0) + dt;
    if (this.stuckT > 120 && this.hintLevel === 0 && !this.nudged) { this.nudged = true; this.ui.toast('Stuck? Press H for a hint.'); }
    if (this.stuckT < 1) this.nudged = false;
    // light beacon over the goal; fades out as you arrive
    const b = this.beacon, p = goal.pos;
    if (p && settings.beacon) {
      const d = Math.hypot(p.x - this.player.pos.x, p.z - this.player.pos.z);
      b.visible = true; b.position.set(p.x, this.terrain.getHeight(p.x, p.z), p.z);
      b.material.uniforms.uTime.value = t;
      b.material.uniforms.uA.value = Math.min(0.55, Math.max(0, (d - 10) / 25)) * (this.ui.mode === 'play' ? 1 : 0.3);
    } else b.visible = false;
  }
  showHint2() {
    const goal = this.goal; if (!goal) return;
    this.hintLevel = Math.min(goal.hints.length, (this.hintLevel || 0) + 1);
    this.ui.showHintCard(goal.hints[this.hintLevel - 1], this.hintLevel, goal.hints.length);
  }
  drawCompass() {
    const c = document.getElementById('compass'); const g = c.getContext('2d');
    const W = c.width, H = c.height;
    g.clearRect(0, 0, W, H);
    const grd = g.createLinearGradient(0, 0, W, 0);
    grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.5, 'rgba(255,255,255,0.55)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, H - 14, W, 1);
    const heading = -this.player.yaw; // radians, 0 = north (-z)
    const fov = Math.PI * 0.9;
    const toX = (a) => { let d = a - heading; d = Math.atan2(Math.sin(d), Math.cos(d)); return W / 2 + d / fov * W; };
    const marks = [['N', 0], ['E', Math.PI / 2], ['S', Math.PI], ['W', -Math.PI / 2]];
    g.textAlign = 'center'; g.font = '700 13px Montserrat, sans-serif';
    for (let k = 0; k < 24; k++) {
      const a = k / 24 * Math.PI * 2; const x = toX(a);
      const alpha = Math.max(0, 1 - Math.abs(x - W / 2) / (W / 2));
      g.fillStyle = `rgba(255,255,255,${alpha * 0.6})`; g.fillRect(x, H - 18, 1, k % 6 === 0 ? 8 : 4);
    }
    for (const [l, a] of marks) { const x = toX(a); const alpha = Math.max(0, 1 - Math.abs(x - W / 2) / (W / 2)); g.fillStyle = `rgba(255,255,255,${alpha})`; g.fillText(l, x, H - 22); }
    const o = this.objective();
    if (o) {
      const a = Math.atan2(o.pos.x - this.player.pos.x, -(o.pos.z - this.player.pos.z));
      let x = toX(a); x = Math.max(10, Math.min(W - 10, x));
      g.fillStyle = '#d517db'; g.beginPath(); g.moveTo(x, H - 4); g.lineTo(x - 5, H - 10); g.lineTo(x, H - 16); g.lineTo(x + 5, H - 10); g.closePath(); g.fill();
      const d = Math.hypot(o.pos.x - this.player.pos.x, o.pos.z - this.player.pos.z);
      if (Math.abs(toX(a) - W / 2) < 60) { g.font = '600 10px Montserrat, sans-serif'; g.fillStyle = 'rgba(255,255,255,0.8)'; g.fillText(`${o.label} · ${Math.round(d)} m`, x, 10); }
    }
  }

  renderScene() {
    const r = this.renderer;
    r.clear();
    r.render(this.scene, this.camera);
    if (!this.inMenu) { r.clearDepth(); r.render(this.viewmodel.scene, this.viewmodel.cam); }
  }
  showError(e) {
    if (this.errShown) return; this.errShown = true;
    const el = document.getElementById('error'); el.classList.remove('hidden');
    el.textContent = 'Something went wrong: ' + (e && e.message ? e.message : e) + ' — the game will try to keep running.';
    setTimeout(() => { el.classList.add('hidden'); this.errShown = false; }, 8000);
  }
}

// ---------- boot ----------
const game = new Game();
window.__game = game; window.__state = state;
addEventListener('pointerdown', () => { if (game.audio.ctx && game.audio.ctx.state !== 'running') game.audio.ctx.resume(); });
window.addEventListener('error', (e) => { if (game.running) game.showError(e.error || e.message); });
const launch = location.hash.replace('#', '');
const cont = launch === 'continue', fresh = launch === 'new';
if (launch) { try { history.replaceState(null, '', location.pathname + location.search); } catch {} }
game.pendingContinue = !!cont;
game.init().then(() => {
  if (cont) { game.ui.enterPlay(); game.beginPlay(false); }
  else if (fresh) { game.beginPlay(true); }
}).catch((e) => {
  console.error(e);
  document.getElementById('load-text').textContent = e.message || String(e);
  document.getElementById('load-text').style.color = '#ff8a8a';
});

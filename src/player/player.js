import * as THREE from 'three';
import { colliders } from '../world/builder.js';
import { waterLevelAt } from '../world/water.js';
import { settings } from '../core/store.js';

const RADIUS = 0.35, STAND = 1.75, CROUCH = 1.1, STEP = 0.6;

export class Player {
  constructor(camera, terrain, input) {
    this.cam = camera; this.terrain = terrain; this.input = input;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.onGround = false; this.crouch = 0; this.height = STAND;
    this.swimming = false; this.iceWalk = true;
    this.bob = 0; this.stepDist = 0; this.landed = 0;
    this.surface = 'snow';
    this.onStep = null; this.onLand = null;
    this.frozen = false; // cutscene / UI lock
    this.speedNow = 0;
  }
  place(x, z, yaw = 0, y) {
    this.pos.set(x, y ?? this.groundAt(x, z, 1e9), z); this.yaw = yaw; this.pitch = 0; this.vel.set(0, 0, 0);
  }
  // Highest supporting surface under (x,z) not above feet+STEP
  groundAt(x, z, feetY) {
    let g = this.terrain.getHeight(x, z);
    this.surface = 'ground';
    const wl = waterLevelAt(x, z);
    if (wl > g && this.iceWalk) { g = wl; this.surface = 'ice'; }
    for (const c of colliders) {
      if (!c.enabled) continue;
      if (x > c.min.x - RADIUS * 0.6 && x < c.max.x + RADIUS * 0.6 && z > c.min.z - RADIUS * 0.6 && z < c.max.z + RADIUS * 0.6) {
        if (c.max.y <= feetY + STEP && c.max.y > g) { g = c.max.y; this.surface = 'wood'; }
      }
    }
    return g;
  }
  collide(p) {
    for (let iter = 0; iter < 2; iter++) for (const c of colliders) {
      if (!c.enabled) continue;
      if (p.y + this.height <= c.min.y || p.y + STEP >= c.max.y) continue; // no vertical overlap or step-able
      const cx = Math.max(c.min.x, Math.min(p.x, c.max.x));
      const cz = Math.max(c.min.z, Math.min(p.z, c.max.z));
      let dx = p.x - cx, dz = p.z - cz;
      const d2 = dx * dx + dz * dz;
      if (d2 >= RADIUS * RADIUS) continue;
      if (d2 > 1e-8) {
        const d = Math.sqrt(d2), push = RADIUS - d;
        p.x += dx / d * push; p.z += dz / d * push;
      } else {
        // centre inside the box: push out along the smallest axis
        const ex = [p.x - c.min.x, c.max.x - p.x, p.z - c.min.z, c.max.z - p.z];
        const k = ex.indexOf(Math.min(...ex));
        if (k === 0) p.x = c.min.x - RADIUS; else if (k === 1) p.x = c.max.x + RADIUS;
        else if (k === 2) p.z = c.min.z - RADIUS; else p.z = c.max.z + RADIUS;
      }
    }
  }
  update(dt, look = true) {
    const I = this.input;
    if (look) {
      const [mx, my] = I.consumeMouse();
      const s = 0.0022 * settings.sensitivity;
      this.yaw -= mx * s;
      this.pitch -= my * s * (settings.invertY ? -1 : 1);
      this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch));
    } else I.consumeMouse();

    let fx = 0, fz = 0;
    if (!this.frozen && I.enabled) {
      if (I.down('KeyW') || I.down('ArrowUp')) fz -= 1;
      if (I.down('KeyS') || I.down('ArrowDown')) fz += 1;
      if (I.down('KeyA') || I.down('ArrowLeft')) fx -= 1;
      if (I.down('KeyD') || I.down('ArrowRight')) fx += 1;
    }
    const wantCrouch = !this.frozen && I.enabled && (I.down('KeyC') || I.down('ControlLeft'));
    this.crouch += ((wantCrouch ? 1 : 0) - this.crouch) * Math.min(1, dt * 10);
    const targetH = wantCrouch ? CROUCH : STAND;
    if (!wantCrouch && this.height < STAND) {
      // only stand up if there is headroom
      let blocked = false;
      for (const c of colliders) if (c.enabled && this.pos.x > c.min.x - RADIUS && this.pos.x < c.max.x + RADIUS && this.pos.z > c.min.z - RADIUS && this.pos.z < c.max.z + RADIUS && c.min.y > this.pos.y + this.height && c.min.y < this.pos.y + STAND) blocked = true;
      if (!blocked) this.height = Math.min(STAND, this.height + dt * 4);
    } else this.height = Math.max(targetH, this.height - dt * 4);

    const len = Math.hypot(fx, fz);
    const shift = I.down('ShiftLeft') || I.down('ShiftRight');
    const sprint = (settings.alwaysRun ? !shift : shift) && len > 0 && !wantCrouch;
    let speed = wantCrouch ? 2.4 : sprint ? 9.5 : 5.0;
    if (this.swimming) speed = 3.2;
    const sn = Math.sin(this.yaw), cs = Math.cos(this.yaw);
    let wx = 0, wz = 0;
    if (len > 0) { const ix = fx / len, iz = fz / len; wx = (ix * cs + iz * sn) * speed; wz = (-ix * sn + iz * cs) * speed; }
    const accel = this.onGround || this.swimming ? 14 : 4;
    const k = Math.min(1, accel * dt);
    this.vel.x += (wx - this.vel.x) * k; this.vel.z += (wz - this.vel.z) * k;

    // gravity / jumping / swimming
    const wl = waterLevelAt(this.pos.x, this.pos.z);
    const liquid = !this.iceWalk && wl > -Infinity && this.pos.y < wl - 0.9;
    this.swimming = liquid;
    if (this.swimming) {
      const targetY = wl - 1.3;
      this.vel.y += (targetY - this.pos.y) * 6 * dt - this.vel.y * 3 * dt;
      if (I.down('Space')) this.vel.y += 6 * dt;
    } else {
      this.vel.y -= 22 * dt;
      if (this.onGround && I.hit('Space') && !this.frozen && I.enabled) { this.vel.y = 7.4; this.onGround = false; }
    }

    // integrate horizontal with sub-steps for robust collision
    const steps = Math.ceil(Math.hypot(this.vel.x, this.vel.z) * dt / 0.25) || 1;
    const p = this.pos;
    for (let s = 0; s < steps; s++) {
      const ox = p.x, oz = p.z;
      p.x += this.vel.x * dt / steps; p.z += this.vel.z * dt / steps;
      this.collide(p);
      // steep terrain blocks walking uphill
      const slope = this.terrain.slope(p.x, p.z);
      if (slope > 1.5 && this.terrain.getHeight(p.x, p.z) > this.terrain.getHeight(ox, oz) + 0.02 && p.y < this.terrain.getHeight(p.x, p.z) + 0.3) { p.x = ox; p.z = oz; }
      // valley bounds
      const e = Math.sqrt((p.x / 230) ** 2 + (p.z / 262) ** 2);
      if (e > 1) { p.x /= e; p.z /= e; }
    }
    const wasGround = this.onGround;
    p.y += this.vel.y * dt;
    const g = this.groundAt(p.x, p.z, p.y);
    if (p.y <= g + 0.001 && !this.swimming) {
      if (!wasGround && this.vel.y < -6 && this.onLand) this.onLand(-this.vel.y);
      // snap down small drops while walking
      p.y = g; this.vel.y = 0; this.onGround = true;
    } else if (!this.swimming && wasGround && this.vel.y <= 0 && p.y - g < 0.45) {
      p.y = g; this.vel.y = 0; this.onGround = true;
    } else this.onGround = false;
    if (this.swimming) { p.y = Math.max(p.y, this.terrain.getHeight(p.x, p.z)); this.onGround = false; this.surface = 'water'; }

    // footsteps + head bob
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.speedNow = hs;
    if ((this.onGround || this.swimming) && hs > 0.5) {
      this.stepDist += hs * dt;
      const stride = sprint ? 2.1 : 1.6;
      if (this.stepDist > stride) { this.stepDist = 0; if (this.onStep) this.onStep(this.surface, hs); }
      this.bob += dt * hs * 1.9;
    } else this.bob += (Math.round(this.bob / Math.PI) * Math.PI - this.bob) * Math.min(1, dt * 6);

    const eye = this.height - 0.12;
    const bobAmt = settings.headbob ? 0.03 : 0;
    this.cam.position.set(p.x, p.y + eye + Math.abs(Math.sin(this.bob)) * bobAmt * Math.min(1, hs / 4), p.z);
    this.cam.rotation.set(this.pitch, this.yaw, Math.sin(this.bob * 0.5) * bobAmt * 0.12 * Math.min(1, hs / 4), 'YXZ');
  }
  snapshot() { return { x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.yaw }; }
}

import { events } from './store.js';

// Keyboard + mouse input with pointer lock; falls back to drag-to-look
// when pointer lock is unavailable (e.g. inside some embedded frames).
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();
    this.pressed = new Set();   // keys pressed this frame
    this.mdx = 0; this.mdy = 0;
    this.locked = false;
    this.dragLook = false;
    this.mouseDown = false;
    this.enabled = false;       // gameplay input active

    addEventListener('keydown', (e) => {
      if (e.code === 'Tab' || e.code === 'Space') e.preventDefault();
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      events.emit('key', e.code, e);
    });
    addEventListener('keyup', (e) => { this.keys.delete(e.code); });
    addEventListener('blur', () => { this.keys.clear(); });
    addEventListener('mousemove', (e) => {
      if (this.locked || (this.dragLook && this.mouseDown)) { this.mdx += e.movementX || 0; this.mdy += e.movementY || 0; }
    });
    canvas.addEventListener('mousedown', (e) => {
      this.mouseDown = true;
      if (e.button === 0) this.pressed.add('Mouse0');
      if (e.button === 2) this.pressed.add('Mouse2');
      if (this.enabled && !this.locked && !this.dragLook) this.lock();
    });
    addEventListener('mouseup', () => { this.mouseDown = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => {
      const was = this.locked;
      this.locked = document.pointerLockElement === canvas;
      if (was && !this.locked) events.emit('unlock');
      if (this.locked) events.emit('lock');
    });
    document.addEventListener('pointerlockerror', () => { this.enableDragLook(); });
  }
  enableDragLook() {
    if (!this.dragLook) { this.dragLook = true; events.emit('draglook'); }
  }
  lock() {
    if (this.dragLook) return;
    try {
      const p = this.canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => this.enableDragLook());
    } catch { this.enableDragLook(); }
  }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  consumeMouse() { const d = [this.mdx, this.mdy]; this.mdx = 0; this.mdy = 0; return d; }
  endFrame() { this.pressed.clear(); }
}

// Global game state, events and persistence (localStorage).
const KEY = 'scc-last-bloom-save-v1';
const SETTINGS_KEY = 'scc-last-bloom-settings-v1';

export const SEASONS = ['Winter', 'Spring', 'Summer', 'Autumn', 'Bloom'];

class Emitter {
  constructor() { this.h = {}; }
  on(e, f) { (this.h[e] ||= []).push(f); return () => this.off(e, f); }
  off(e, f) { this.h[e] = (this.h[e] || []).filter(x => x !== f); }
  emit(e, ...a) { for (const f of this.h[e] || []) { try { f(...a); } catch (err) { console.error(err); } } }
}
export const events = new Emitter();

function fresh() {
  return {
    stage: 0,              // 0 winter, 1 spring, 2 summer, 3 autumn, 4 bloom (finished)
    tools: { journal: true, scanner: false, repair: false, detector: false, terminal: false },
    inventory: [],         // item ids
    notes: [],             // note ids read
    logs: [],              // {season, title, text, kind:'error'|'lesson'}
    puzzles: {},           // puzzle-specific persistent data
    player: null,          // {x,y,z,yaw}
    stats: { mistakes: 0, startTime: Date.now(), playTime: 0, swaps: 0 },
    shots: { before: null, after: null },
    finished: false,
  };
}

export const state = fresh();

export function resetState() { Object.assign(state, fresh()); }
export function hasSave() { try { return !!localStorage.getItem(KEY); } catch { return false; } }
export function saveGame(playerPos) {
  if (playerPos) state.player = playerPos;
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) { console.warn('save failed', e); }
}
export function loadGame() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY));
    if (!s) return false;
    resetState(); Object.assign(state, s);
    state.tools = { ...fresh().tools, ...s.tools };
    state.stats = { ...fresh().stats, ...s.stats };
    return true;
  } catch { return false; }
}
export function clearSave() { try { localStorage.removeItem(KEY); } catch {} }

export function addLog(kind, title, text) {
  state.logs.unshift({ season: SEASONS[state.stage], kind, title, text, t: Date.now() });
  if (kind === 'error') state.stats.mistakes++;
  if (state.logs.length > 60) state.logs.length = 60;
  events.emit('log', state.logs[0]);
}

export const settings = {
  sensitivity: 1.0, volume: 0.8, fov: 75, invertY: false, quality: 'high', headbob: true, beacon: true, alwaysRun: false,
};
try { Object.assign(settings, JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}')); } catch {}
export function saveSettings() { try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch {} events.emit('settings'); }

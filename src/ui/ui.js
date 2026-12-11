import { state, settings, saveSettings, events, SEASONS, hasSave } from '../core/store.js';
import { NOTES } from '../content/notes.js';

const $ = (s) => document.querySelector(s);
const TOOL_INFO = {
  journal: { key: 'J', name: 'Field Journal', desc: 'Notes you have read, a logbook of every mistake and lesson, and your equipment.' },
  scanner: { key: 'Q', name: 'Field Scanner', desc: 'Reveals buried objects, cable routes, dependency links and module signatures.' },
  repair: { key: '2', name: 'Repair Tool', desc: 'Hold E on a broken mechanism to repair it.' },
  detector: { key: '3', name: 'Signal Detector', desc: 'Points toward the nearest dead relay tower; chirps faster as you approach.' },
  terminal: { key: '4', name: 'Portable Terminal', desc: 'Lists every Core module, its dependencies, state and signature.' },
};
const ICONS = {
  winter: '<svg viewBox="0 0 24 24"><path d="M12 2v20M3.3 7l17.4 10M3.3 17L20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  spring: '<svg viewBox="0 0 24 24"><path d="M12 21v-8M12 13c-4 0-6-3-6-7 4 0 6 3 6 7zm0 0c4 0 6-3 6-7-4 0-6 3-6 7z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
  summer: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  autumn: '<svg viewBox="0 0 24 24"><path d="M12 21v-6M12 15c-5-1-8-5-7-11 3 2 5 1 7-1 2 2 4 3 7 1 1 6-2 10-7 11z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/></svg>',
};

export class UI {
  constructor(game) {
    this.g = game;
    this.mode = 'loading';
    this.toasts = $('#toasts');
    this.lastPrompt = null;
    this.buildSeasonBar();
    this.bindMenus();
    this.bindSettings();
    events.on('log', () => { if (this.mode === 'journal') this.renderJournal(); });
    events.on('key', (code) => this.onKey(code));
  }
  blocking() { return this.mode !== 'play'; }
  show(id, on = true) { const el = $(id); if (el) el.classList.toggle('hidden', !on); }

  // ---------- loading ----------
  setLoading(p, text) { $('#load-bar').style.width = Math.round(p * 100) + '%'; if (text) $('#load-text').textContent = text; }

  // ---------- menu ----------
  showMenu() {
    this.mode = 'menu';
    this.show('#loading', false); this.show('#menu'); this.show('#hud', false); this.show('#pause', false); this.show('#finale', false);
    $('#btn-continue').classList.toggle('hidden', !hasSave());
    $('#btn-start').textContent = hasSave() ? 'New Journey' : 'Start Journey';
  }
  bindMenus() {
    $('#btn-start').onclick = (e) => { if (hasSave() && !this.armed(e.currentTarget, 'Click again — replace saved journey')) return; this.g.start(false); };
    $('#btn-continue').onclick = () => this.g.start(true);
    for (const b of document.querySelectorAll('[data-panel]')) b.onclick = () => this.openPanel(b.dataset.panel);
    for (const b of document.querySelectorAll('[data-close]')) b.onclick = () => this.closePanel();
    $('#btn-resume').onclick = () => this.resume();
    $('#btn-journal').onclick = () => this.openJournal();
    $('#btn-title').onclick = () => { this.g.saveNow(); location.reload(); };
    $('#btn-restart').onclick = (e) => { if (this.armed(e.currentTarget, 'Click again — lose all progress')) this.g.restart(); };
    $('#btn-keep').onclick = () => { this.show('#finale', false); this.mode = 'play'; this.show('#hud'); this.g.input.lock(); };
    $('#btn-finale-title').onclick = () => { this.g.saveNow(); location.reload(); };
    $('#journal-close').onclick = () => this.closeJournal();
    $('#note-close').onclick = () => this.closeNote();
    for (const t of document.querySelectorAll('.jtab')) t.onclick = () => { this.jtab = t.dataset.tab; this.renderJournal(); };
    $('#click-to-play').onclick = () => this.resume();
  }
  // two-step confirmation without browser dialogs (which embedded frames may block)
  armed(btn, text) {
    if (btn.dataset.armed) return true;
    const orig = btn.textContent; btn.dataset.armed = '1'; btn.textContent = text;
    setTimeout(() => { delete btn.dataset.armed; btn.textContent = orig; }, 3500);
    return false;
  }
  openPanel(name) { this.prevPanelMode = this.mode; this.show('#panel-' + name); }
  closePanel() { for (const p of document.querySelectorAll('.panel')) p.classList.add('hidden'); }
  bindSettings() {
    const s = settings;
    const bind = (id, key, fmt = (v) => v, parse = parseFloat) => {
      const el = $(id), out = $(id + '-v');
      const upd = () => { if (out) out.textContent = fmt(s[key]); };
      if (el.type === 'checkbox') { el.checked = !!s[key]; el.onchange = () => { s[key] = el.checked; saveSettings(); }; }
      else { el.value = s[key]; el.oninput = () => { s[key] = parse(el.value); upd(); saveSettings(); }; }
      upd();
    };
    bind('#set-sens', 'sensitivity', v => v.toFixed(2));
    bind('#set-vol', 'volume', v => Math.round(v * 100) + '%');
    bind('#set-fov', 'fov', v => Math.round(v) + '°');
    bind('#set-invert', 'invertY');
    bind('#set-bob', 'headbob');
    bind('#set-beacon', 'beacon');
    bind('#set-run', 'alwaysRun');
    const q = $('#set-quality'); q.value = s.quality;
    q.onchange = () => { s.quality = q.value; saveSettings(); $('#quality-note').classList.remove('hidden'); };
    $('#btn-fullscreen').onclick = () => {
      if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => this.toast('Fullscreen is not available here'));
      else document.exitFullscreen?.();
    };
  }

  // ---------- gameplay HUD ----------
  enterPlay() {
    this.mode = 'play';
    this.show('#menu', false); this.show('#hud'); this.show('#pause', false); this.closePanel();
    this.renderTools(); this.renderSeasons();
  }
  pause() {
    if (this.mode === 'menu' || this.mode === 'loading' || this.mode === 'finale') return;
    if (this.mode === 'note') this.closeNote(false);
    if (this.mode === 'journal') this.closeJournal(false);
    if (this.mode === 'inspect') this.g.inspect.close();
    this.mode = 'pause'; this.show('#pause'); this.g.saveNow();
    $('#pause-season').textContent = SEASONS[state.stage];
  }
  resume() {
    this.closePanel(); this.show('#pause', false); this.show('#click-to-play', false);
    this.mode = 'play'; this.g.input.lock();
  }
  onKey(code) {
    const before = this.mode;
    this.handleKey(code);
    // a key that closed a UI layer must not also trigger an interaction in the same frame
    if (before !== 'play' && this.mode === 'play') this.g.input.pressed.delete(code);
  }
  handleKey(code) {
    if (this.mode === 'play') {
      if (code === 'KeyJ' || code === 'Tab') this.openJournal();
      if (code === 'Escape' && this.g.input.dragLook) this.pause();
    } else if (this.mode === 'journal' && (code === 'KeyJ' || code === 'Tab' || code === 'Escape')) this.closeJournal();
    else if (this.mode === 'note' && (code === 'KeyE' || code === 'Escape' || code === 'KeyJ')) this.closeNote();
    else if (this.mode === 'pause' && code === 'Escape' && this.g.input.dragLook) this.resume();
  }
  setPrompt(text, progress, active) {
    const el = $('#prompt');
    if (text !== this.lastPrompt) { this.lastPrompt = text; el.classList.toggle('hidden', !text); if (text) $('#prompt-text').textContent = text; }
    $('#crosshair').classList.toggle('active', !!active);
    const ring = $('#hold-ring');
    ring.style.strokeDashoffset = String(100 - progress * 100);
    ring.parentNode.classList.toggle('hidden', progress <= 0);
  }
  toast(text, kind = '') {
    const d = document.createElement('div'); d.className = 'toast ' + kind; d.textContent = text;
    this.toasts.appendChild(d);
    while (this.toasts.children.length > 3) this.toasts.firstChild.remove();
    setTimeout(() => d.classList.add('out'), 4200); setTimeout(() => d.remove(), 5000);
  }
  chapter(title, sub) {
    const el = $('#chapter'); $('#chapter-title').textContent = title; $('#chapter-sub').textContent = sub;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
  }
  buildSeasonBar() {
    $('#seasons').innerHTML = ['winter', 'spring', 'summer', 'autumn'].map((s, i) => `<div class="season" data-i="${i}" title="${SEASONS[i]}">${ICONS[s]}</div>`).join('<span class="sline"></span>');
  }
  renderSeasons() {
    for (const el of document.querySelectorAll('.season')) {
      const i = +el.dataset.i; el.classList.toggle('done', i < state.stage); el.classList.toggle('now', i === state.stage);
    }
  }
  renderTools() {
    const order = ['scanner', 'repair', 'detector', 'terminal'];
    $('#tools').innerHTML = order.filter(t => state.tools[t]).map((t, i) => `<div class="tool ${this.g.activeTool === t ? 'on' : ''}"><span class="k">${i + 1}</span>${TOOL_INFO[t].name}${t === 'scanner' ? '<span class="sub">Q scan</span>' : ''}</div>`).join('')
      + `<div class="tool j"><span class="k">J</span>Journal</div>`;
  }
  setGoal(title, flash) {
    $('#goal-title').textContent = title;
    if (flash) { const el = $('#goal'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  }
  showHintCard(text, level, total) {
    $('#hint-level').textContent = level < total ? `Hint ${level} of ${total} — press H again for more` : `Hint ${level} of ${total} — solution`;
    $('#hint-text').textContent = text;
    const c = $('#hintcard'); c.classList.remove('hidden'); c.classList.remove('pop'); void c.offsetWidth; c.classList.add('pop');
    clearTimeout(this.hintTO); this.hintTO = setTimeout(() => this.hideHintCard(), 16000);
  }
  hideHintCard() { $('#hintcard').classList.add('hidden'); }
  scannerOverlay(on) { $('#scanfx').classList.toggle('hidden', !on); }

  // ---------- notes ----------
  openNote(id) {
    const n = NOTES[id]; if (!n) return;
    if (!state.notes.includes(id)) { state.notes.push(id); this.toast('Added to journal: ' + n.title); this.g.saveNow(); }
    $('#note-title').textContent = n.title; $('#note-body').textContent = n.body; $('#note-season').textContent = n.season;
    this.mode = 'note'; this.show('#note');
    this.g.audio.burst({ freq: 2500, q: 0.6, dur: 0.25, gain: 0.12 });
  }
  closeNote(toPlay = true) { this.show('#note', false); if (toPlay) this.mode = 'play'; }

  // ---------- journal ----------
  openJournal(tab) {
    if (tab) this.jtab = tab;
    this.mode = 'journal'; this.show('#journal'); this.renderJournal();
    this.g.audio.burst({ freq: 1800, q: 0.5, dur: 0.3, gain: 0.12 });
  }
  closeJournal(toPlay = true) { this.show('#journal', false); if (toPlay) { this.mode = 'play'; if (!this.g.input.locked) this.g.input.lock(); } }
  renderJournal() {
    const tab = this.jtab || 'notes';
    for (const t of document.querySelectorAll('.jtab')) t.classList.toggle('on', t.dataset.tab === tab);
    const body = $('#journal-body');
    $('#journal-meta').textContent = `${SEASONS[state.stage]} · ${state.notes.length} notes · ${state.logs.filter(l => l.kind === 'error').length} errors debugged`;
    if (tab === 'notes') {
      if (!state.notes.length) { body.innerHTML = '<p class="empty">No notes yet. Look for paper left behind by the researchers.</p>'; return; }
      body.innerHTML = state.notes.map(id => `<button class="jnote" data-id="${id}"><span class="s">${NOTES[id].season}</span>${NOTES[id].title}</button>`).join('');
      for (const b of body.querySelectorAll('.jnote')) b.onclick = () => { this.closeJournal(false); this.openNote(b.dataset.id); };
    } else if (tab === 'log') {
      if (!state.logs.length) { body.innerHTML = '<p class="empty">Mistakes and discoveries are recorded here automatically. Every error is information.</p>'; return; }
      body.innerHTML = state.logs.map(l => `<div class="jlog ${l.kind}"><div class="h"><span class="s">${l.season}</span>${l.kind === 'error' ? 'BUG' : 'LEARNED'} — ${escapeHtml(l.title)}</div><div class="t">${escapeHtml(l.text)}</div></div>`).join('');
    } else {
      body.innerHTML = Object.entries(TOOL_INFO).map(([k, v]) => `<div class="jtool ${state.tools[k] ? '' : 'locked'}"><span class="k">${v.key}</span><div><b>${state.tools[k] ? v.name : '???'}</b><div class="t">${state.tools[k] ? v.desc : 'Not found yet.'}</div></div></div>`).join('')
        + (state.inventory.length ? `<div class="jtool"><span class="k">·</span><div><b>Inventory</b><div class="t">${state.inventory.join(', ')}</div></div></div>` : '');
    }
  }

  // ---------- finale ----------
  showFinale() {
    this.mode = 'finale';
    this.show('#hud', false); this.show('#finale');
    const s = state.stats;
    const mins = Math.max(1, Math.round(s.playTime / 60));
    $('#fin-before').src = state.shots.before || ''; $('#fin-after').src = state.shots.after || '';
    $('#fin-stats').innerHTML = `<div><b>${mins}</b><span>minutes in Elaria</span></div><div><b>${s.mistakes}</b><span>bugs found & fixed</span></div><div><b>${state.notes.length}/10</b><span>notes recovered</span></div><div><b>4</b><span>seasons restored</span></div>`;
  }
}
function escapeHtml(s) { return String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[c])).replace(/\n/g, '<br>'); }

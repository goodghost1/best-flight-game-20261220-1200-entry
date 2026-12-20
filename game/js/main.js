// MURMURATION LINE main loop: fixed-step simulation, layered rendering
// (world, edge HUD, screens), keyboard/mouse flow, screenshot staging.
import { autopilotIntent, flyAutopilot, stageShot } from './autopilot.js';
import { ensureAudio, musicTick, playEvent, setWind, toggleMute } from './audio.js';
import { renderHud } from './hud.js';
import { attachInput, readInput } from './input.js';
import { renderWorld } from './render.js';
import {
  loadStamps, renderBrief, renderCrash, renderHelp, renderPause, renderReport, renderTitle, saveBest,
} from './screens.js';
import { G, morphTo, newLeg, speedKt, startFlying, summary, update, updateParticles } from './state.js';

if (!CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h) {
    this.rect(x, y, w, h);
    return this;
  };
}
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const liveEl = document.getElementById('live');
let liveText = '';
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const SEED = 20261220;
let lastWarnAt = 0;

function refly() {
  const stamps = G.stamps;
  newLeg(G.leg, SEED);
  G.stamps = stamps;
  startFlying();
}
function nextLeg() {
  const stamps = G.stamps;
  newLeg((G.leg + 1) % 3, SEED);
  G.stamps = stamps;
}
function cycleForm(dir) {
  if (morphTo((G.form + dir + 4) % 4) === true) playEvent('morph', G.form);
}

function onEvent(type, value) {
  ensureAudio();
  if (G.overlay && type !== 'key') return;
  if (type === 'wheel') { if (G.phase === 'fly') cycleForm(value); return; }
  if (type === 'twotap') { if (G.phase === 'fly') cycleForm(1); return; }
  if (type === 'pointerdown') {
    if (G.phase === 'title') { newLeg(G.leg, SEED); }
    else if (G.phase === 'brief') startFlying();
    else if (G.phase === 'landed') nextLeg();
    else if (G.phase === 'crashed') refly();
    return;
  }
  const k = value;
  if (k === 'm') { G.toast = toggleMute() ? 'SOUND OFF — M to unmute' : 'SOUND ON'; G.toastT = 2; return; }
  if (k === 'c' && G.phase !== 'landed' && G.phase !== 'crashed') { G.cam = ((G.cam || 0) + 1) % 3; return; }
  if (k === 'h') {
    if (G.overlay === 'help') G.overlay = G.prevOverlay || null;
    else { G.prevOverlay = G.overlay; G.overlay = 'help'; }
    return;
  }
  if (k === 'p' || k === 'escape') {
    if (G.overlay === 'help') G.overlay = G.prevOverlay || null;
    else if (G.overlay) G.overlay = null;
    else if (G.phase === 'fly') G.overlay = 'pause';
    return;
  }
  if (G.overlay) {
    if (k === 'r' && G.overlay === 'pause') { G.overlay = null; refly(); }
    else if (k === 't' && G.overlay === 'pause') {
      G.overlay = null; G.finishedLegs = []; newLeg(0, SEED); G.phase = 'title';
      G.z = 1500; G.x = -8; G.y = 96; G.bank = 0.3; G.flapPhase = 1.1; G.time = 40;
    }
    return;
  }
  if (G.phase === 'title') {
    if (k === 'enter' || k === ' ') { const legIdx = G.leg; newLeg(legIdx, SEED); }
    else if (k === 'arrowright' || k === 'd' || k === 'arrowleft' || k === 'a') {
      const dir = (k === 'arrowright' || k === 'd') ? 1 : 2;
      newLeg((G.leg + dir) % 3, SEED);
      G.phase = 'title'; G.z = 1500; G.x = -8; G.y = 96; G.bank = 0.3;
      G.flapPhase = 1.1; G.time = 40;
    }
    return;
  }
  if (G.phase === 'brief') {
    if (k === 'enter' || k === ' ') startFlying();
    return;
  }
  if (G.phase === 'landed') {
    if (k === 'enter' || k === ' ') nextLeg();
    else if (k === 'r') refly();
    return;
  }
  if (G.phase === 'crashed') {
    if (k === 'enter' || k === 'r' || k === ' ') refly();
    return;
  }
  // Flying.
  if (['1', '2', '3', '4'].includes(k)) {
    if (morphTo(Number(k) - 1) === true) playEvent('morph', G.form);
  } else if (k === 'q') cycleForm(-1);
  else if (k === 'e') cycleForm(1);
  else if (k === 'r') refly();
  else if (k === 'c') G.cam = ((G.cam || 0) + 1) % 3;
}

function draw() {
  const announce = G.toastT > 0 ? G.toast : G.radioT > 0 ? G.radio : '';
  if (liveEl && announce && announce !== liveText) {
    liveText = announce; liveEl.textContent = announce;
  }
  if (G.morphSound) { G.morphSound = false; playEvent('morph', G.form); }
  renderWorld(ctx);
  if (G.phase !== 'title') renderHud(ctx);
  if (G.phase === 'title') renderTitle(ctx);
  else if (G.phase === 'brief') renderBrief(ctx);
  else if (G.phase === 'landed') renderReport(ctx);
  else if (G.phase === 'crashed') renderCrash(ctx);
  if (G.overlay === 'pause') renderPause(ctx);
  else if (G.overlay === 'help') renderHelp(ctx);
}

if (params.get('perf')) {
  stageShot('cover');
  const t0 = performance.now();
  for (let i = 0; i < 300; i++) { G.time += 1 / 60; G.flapPhase += 0.04; draw(); }
  document.title = 'PERF_MS_PER_FRAME=' + ((performance.now() - t0) / 300).toFixed(2);
} else if (shot) {
  // Screenshot staging renders the canvas at exactly 1280x720, no page chrome.
  document.getElementById('hint').style.display = 'none';
  const stage = document.getElementById('stage');
  stage.style.maxWidth = 'none'; stage.style.padding = '0'; stage.style.margin = '0';
  canvas.style.width = '1280px'; canvas.style.height = '720px';
  canvas.style.border = 'none'; canvas.style.borderRadius = '0';
  stageShot(shot);
  draw();
  window.__murmuration = { G, summary, stageShot, flyAutopilot, draw };
} else {
  newLeg(0, SEED);
  if (params.get('auto')) startFlying();
  G.phase = params.get('auto') ? 'fly' : 'title';
  if (!params.get('auto')) {
    G.z = 1500; G.x = -8; G.y = 96; G.bank = 0.3; G.flapPhase = 1.1; G.time = 40;
  }
  loadStamps();
  attachInput(canvas, onEvent);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && G.phase === 'fly' && !G.overlay) G.overlay = 'pause';
  });
  window.addEventListener('blur', () => {
    if (G.phase === 'fly' && !G.overlay) G.overlay = 'pause';
  });
  window.__murmuration = { G, summary, stageShot, flyAutopilot, draw };
  let last = performance.now(), acc = 0;
  const padPrev = new Set();
  function pollGamepad() {
    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad || !pad.connected) continue;
      const pressed = (i) => pad.buttons[i] && pad.buttons[i].pressed;
      const edge = (i, fn) => {
        if (pressed(i) && !padPrev.has(i)) fn();
        if (pressed(i)) padPrev.add(i); else padPrev.delete(i);
      };
      edge(2, () => onEvent('key', 'q'));
      edge(3, () => onEvent('key', 'e'));
      edge(4, () => onEvent('key', 'q')); // LB morph back
      edge(5, () => onEvent('key', 'e')); // RB morph forward
      edge(6, () => onEvent('key', 'c')); // LT camera
      edge(9, () => onEvent('key', G.phase === 'fly' ? 'p' : 'enter'));
      edge(8, () => onEvent('key', 'h'));
    }
  }
  const STEP = 1 / 60;
  function frame(now) {
    acc += Math.min(0.12, (now - last) / 1000);
    last = now;
    while (acc >= STEP) {
      acc -= STEP;
      if (G.phase === 'fly' && !G.overlay) {
        const input = params.get('auto') ? autopilotIntent() : readInput();
        const events = update(STEP, input);
        for (const e of events) { playEvent(e); if (e === 'landed') saveBest(G.leg, G.score); }
        if (input.flap && Math.random() < 0.08) playEvent('flap');
        if (G.warn && now - lastWarnAt > 2600) { lastWarnAt = now; playEvent('warn'); }
      } else if (G.phase === 'landed' || G.phase === 'crashed') {
        updateParticles(STEP);
        G.flapPhase += STEP * 1.4;
      } else if (G.phase === 'title') {
        G.flapPhase += STEP * 2.4; G.time += STEP;
        G.bank = Math.sin(G.time * 0.4) * 0.32;
      }
    }
    pollGamepad();
    setWind(speedKt(), G.flapping);
    musicTick(Math.min(5, Math.max(1, G.combo)), G.phase === 'fly');
    draw();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

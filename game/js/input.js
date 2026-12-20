// Keyboard, mouse and touch steering. The simulation only ever sees
// {x, y, flap, dive}; morph and screen keys are one-shot events for main.
import { clamp } from './rng.js';

export const keys = new Set();
export const pointer = { down: false, x: 0, y: 0, seen: false };
export const touchBtn = { flap: false, dive: false };

export function attachInput(canvas, onEvent) {
  window.addEventListener('keydown', (e) => {
    const k = e.key.toLowerCase();
    if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) e.preventDefault();
    keys.add(k);
    if (!e.repeat) onEvent('key', k);
  });
  window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));
  window.addEventListener('blur', () => { keys.clear(); pointer.down = false; touchBtn.flap = false; touchBtn.dive = false; });
  canvas.addEventListener('pointercancel', () => { pointer.down = false; });
  const setPointer = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = (e.clientX - r.left) / r.width * 2 - 1;
    pointer.y = (e.clientY - r.top) / r.height * 2 - 1;
    pointer.seen = true;
  };
  canvas.addEventListener('pointerdown', (e) => {
    pointer.down = true; setPointer(e); onEvent('pointerdown');
  });
  canvas.addEventListener('pointermove', setPointer);
  window.addEventListener('pointerup', () => { pointer.down = false; });
  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    onEvent('wheel', e.deltaY > 0 ? 1 : -1);
  }, { passive: false });
  canvas.addEventListener('touchstart', (e) => {
    if (e.touches.length === 2) onEvent('twotap');
  }, { passive: true });
  // Touch overlay buttons (shown only on coarse pointers via CSS).
  const hold = (id, prop) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.addEventListener('pointerdown', (e) => { e.preventDefault(); touchBtn[prop] = true; onEvent('pointerdown'); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) {
      el.addEventListener(ev, () => { touchBtn[prop] = false; });
    }
  };
  hold('tb-flap', 'flap'); hold('tb-dive', 'dive');
  const morphBtn = document.getElementById('tb-morph');
  if (morphBtn) morphBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); onEvent('twotap'); });
  const pauseBtn = document.getElementById('tb-pause');
  if (pauseBtn) pauseBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); onEvent('key', 'p'); });
}

export function readInput() {
  let x = 0, y = 0;
  if (keys.has('arrowleft') || keys.has('a')) x -= 1;
  if (keys.has('arrowright') || keys.has('d')) x += 1;
  if (keys.has('arrowup') || keys.has('w')) y += 1;
  if (keys.has('arrowdown') || keys.has('s')) y -= 1;
  if (pointer.down && pointer.seen) {
    x += clamp(pointer.x * 1.7, -1, 1);
    y += clamp(-pointer.y * 1.7, -1, 1);
  }
  let flap = keys.has(' ') || keys.has('f') || touchBtn.flap;
  let dive = keys.has('shift') || keys.has('control') || touchBtn.dive;
  const pads = navigator.getGamepads ? navigator.getGamepads() : [];
  for (const pad of pads) {
    if (!pad || !pad.connected) continue;
    const dead = (v) => Math.abs(v) < 0.16 ? 0 : v;
    x += dead(pad.axes[0] || 0);
    y += -dead(pad.axes[1] || 0);
    if (pad.buttons[0] && pad.buttons[0].pressed) flap = true;
    if (pad.buttons[1] && pad.buttons[1].pressed) dive = true;
  }
  return { x: clamp(x, -1, 1), y: clamp(y, -1, 1), flap, dive };
}

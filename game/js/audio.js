// Synthesised audio only: wind, wingbeats, morph whoosh, ring chimes,
// thermal shimmer, splashdown. No files, no network. Starts on the first
// user gesture; M mutes. Event sounds are throttled so a damage path can
// never fire sixty alarms a second.
let ctx = null, master = null, windGain = null;
let muted = false;
try { muted = localStorage.getItem('murmuration-muted') === '1'; } catch { /* optional */ }
const lastAt = {};

export function ensureAudio() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain(); master.gain.value = muted ? 0 : 0.5;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -18; comp.ratio.value = 8;
  master.connect(comp).connect(ctx.destination);
  // Looping filtered noise = dawn wind, gain follows airspeed.
  const len = ctx.sampleRate * 2;
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  let v = 0;
  for (let i = 0; i < len; i++) { v = v * 0.98 + (Math.random() * 2 - 1) * 0.12; data[i] = Math.max(-0.9, Math.min(0.9, v * 2.4)); }
  const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
  const filt = ctx.createBiquadFilter(); filt.type = 'bandpass';
  filt.frequency.value = 520; filt.Q.value = 0.6;
  windGain = ctx.createGain(); windGain.gain.value = 0.05;
  src.connect(filt).connect(windGain).connect(master);
  src.start();
}
export function setWind(speedKt, flapping) {
  if (!ctx || !windGain) return;
  windGain.gain.setTargetAtTime(0.03 + speedKt * 0.0011 + flapping * 0.03,
    ctx.currentTime, 0.2);
}
export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  try { localStorage.setItem('murmuration-muted', muted ? '1' : '0'); } catch { /* optional */ }
  return muted;
}
function tone(freq, dur, type = 'sine', vol = 0.16, slide = 0) {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = freq;
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(40, freq + slide), ctx.currentTime + dur);
  g.gain.setValueAtTime(vol, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  o.connect(g).connect(master); o.start(); o.stop(ctx.currentTime + dur);
}
function noiseBurst(dur, freq, vol) {
  if (!ctx || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource(); src.buffer = buf;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq;
  const g = ctx.createGain(); g.gain.value = vol;
  src.connect(f).connect(g).connect(master); src.start();
}
// Generative dawn-chorus plucks: pentatonic, density follows the combo.
const SCALE = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
let musicStep = 0, lastNoteAt = 0;
export function musicTick(combo, flying) {
  if (!ctx || muted || !flying) return;
  const now = performance.now();
  const interval = 1700 - Math.min(5, combo) * 180; // ~0.8-1.7 s, time-based
  if (now - lastNoteAt < interval) return;
  lastNoteAt = now; musicStep++;
  const note = SCALE[(musicStep * 7 + combo * 3) % SCALE.length];
  tone(note, 0.55, 'triangle', 0.045);
  if (combo >= 4) tone(note * 1.5, 0.4, 'sine', 0.028);
}
export function playEvent(name, arg) {
  const now = performance.now();
  if (lastAt[name] && now - lastAt[name] < 240) return;
  lastAt[name] = now;
  if (!ctx) return;
  if (name === 'hit') { tone(880, 0.22, 'sine', 0.16); tone(1320, 0.3, 'sine', 0.1); }
  else if (name === 'perfect') { tone(1046, 0.24, 'sine', 0.17); tone(1568, 0.34, 'sine', 0.13); tone(2093, 0.42, 'sine', 0.09); }
  else if (name === 'miss') tone(220, 0.32, 'triangle', 0.14, -90);
  else if (name === 'morph') { noiseBurst(0.42, 620 + (arg || 0) * 260, 0.2); tone(392 + (arg || 0) * 98, 0.28, 'sine', 0.07); }
  else if (name === 'thermal') { tone(523, 0.5, 'sine', 0.1, 260); tone(784, 0.6, 'sine', 0.07, 200); setTimeout(() => tone(1568, 0.16, 'sine', 0.05, 420), 180); setTimeout(() => tone(1760, 0.14, 'sine', 0.04, 380), 340); }
  else if (name === 'flap') noiseBurst(0.16, 340, 0.12);
  else if (name === 'landed') { noiseBurst(0.8, 700, 0.3); tone(392, 0.7, 'sine', 0.14); tone(587, 0.9, 'sine', 0.12); }
  else if (name === 'crashed') { noiseBurst(0.6, 240, 0.3); tone(146, 0.8, 'triangle', 0.18, -60); }
  else if (name === 'warn') tone(880, 0.16, 'triangle', 0.06);
}

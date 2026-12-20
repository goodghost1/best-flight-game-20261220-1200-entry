// Autopilot policy and fixed-seed screenshot staging. The autopilot flies
// the real simulation (morphing for gates, seeking thermals when tired,
// slowing for the water landing); QA pilots reuse its intent through
// keyboard-only and mouse-only input shaping.
import { G, burst, leg, morphTo, newLeg, nextRing, speedKt, startFlying, update } from './state.js';
import { clamp } from './rng.js';
import { LEGS } from './config.js';

let lastMorphAt = -10, pendingForm = -1, pendingSince = 0, resting = false, settling = false, lastSeenTime = 0;
export function autopilotIntent() {
  // Module state resets with each leg so seeded runs stay deterministic.
  if (G.time < lastSeenTime) {
    lastMorphAt = -10; pendingForm = -1; pendingSince = 0;
    resting = false; settling = false;
  }
  lastSeenTime = G.time;
  const L = leg();
  const ring = nextRing();
  const landing = !ring || G.z > G.landingZ - 900;
  let tx = 0, ty = 30, wantForm = 0, flap = false, dive = false;
  if (landing) {
    tx = 0;
    ty = clamp((G.landingZ + 160 - G.z) * 0.085, 6, 58);
    // BALL to slow, then V to settle — latched, speed oscillates at 24.
    if (G.speed > 26) settling = false;
    if (G.speed < 20) settling = true;
    wantForm = settling ? 0 : 2;
  } else {
    tx = ring.x; ty = ring.y;
    const dist = ring.z - G.z;
    // Gate shape first; otherwise hold the current formation like a
    // person would, resting in BALL only when truly tired. Returning to
    // V after every gate was the morph-spam source.
    if (ring.kind === 'form' && dist < 1150) wantForm = ring.formReq;
    else if (ring.kind === 'speed' && dist < 1150) { wantForm = 1; dive = speedKt() < ring.speedReq + 4; }
    else if (resting || G.stamina < 30) {
      resting = G.stamina < 55;
      const th = G.thermals.find((t) => t.z > G.z - 120 && t.z < G.z + 1500);
      if (th && dist > 500) { tx = th.x; ty = 120; wantForm = 3; }
      else wantForm = 2;
    } else if (ring.kind === 'thermal' && dist < 900) wantForm = 3;
    else wantForm = G.form;
  }
  // Morph hysteresis: a wanted shape must persist 0.4s (or be a gate
  // inside 700m) and morphs are at most one per 1.2s, so the demo pilot
  // flies like a person instead of spamming 60 morphs a leg.
  if (G.time < lastMorphAt) { lastMorphAt = -10; pendingSince = G.time; }
  if (wantForm !== pendingForm) { pendingForm = wantForm; pendingSince = G.time; }
  const gateUrgent = ring && (ring.kind === 'form' || ring.kind === 'speed')
    && ring.z - G.z < 700;
  if (wantForm !== G.form && G.morphT >= 1
      && (gateUrgent || G.time - pendingSince > 0.4)
      && G.time - lastMorphAt > 1.2) {
    if (morphTo(wantForm) === true) lastMorphAt = G.time;
  }
  const x = clamp((tx - G.x) * 0.045 - G.vx * 0.028, -1, 1);
  const y = clamp((ty - G.y) * 0.055 - G.vy * 0.03, -1, 1);
  flap = y > 0.42 && G.stamina > 14 && !landing;
  if (landing && G.y > ty + 12) dive = false;
  return { x, y, flap, dive, wantForm };
}

// Shape the autopilot intent the way a human input device would.
export function pilotInput(mode) {
  const intent = autopilotIntent();
  if (mode === 'keyboard') {
    return {
      x: Math.abs(intent.x) < 0.14 ? 0 : Math.sign(intent.x),
      y: Math.abs(intent.y) < 0.14 ? 0 : Math.sign(intent.y),
      flap: intent.flap, dive: intent.dive,
    };
  }
  if (mode === 'mouse') {
    // Pointer steering and wheel morphs only: no flap key, no dive key.
    return { x: intent.x, y: intent.y, flap: false, dive: false };
  }
  return intent;
}

export function flyAutopilot(seconds, mode = 'auto') {
  const dt = 1 / 60;
  const steps = Math.floor(seconds / dt);
  for (let i = 0; i < steps && G.phase === 'fly'; i++) {
    update(dt, pilotInput(mode));
  }
  return G.phase;
}

// --- Screenshot staging: real simulation state, internally consistent
// counters (rings hit/missed, combo, rival, stamina, formations all agree),
// fixed seeds, every shot a flight moment. No menu screenshots.
function stageBase(legIdx, ringIdx, formIdx, opts = {}) {
  newLeg(legIdx, 20261220);
  startFlying();
  const ring = G.rings[ringIdx];
  G.z = ring.z - (opts.dist || 310);
  G.x = ring.x + (opts.dx ?? -16);
  G.y = ring.y + (opts.dy ?? 7);
  G.vx = opts.vx ?? 13; G.vy = opts.vy ?? 4.5;
  G.bank = opts.bank ?? 0.36; G.pitch = 0.14;
  G.speed = opts.speed ?? 27.5;
  G.stamina = opts.stamina ?? 86;
  G.time = opts.time ?? 74; G.clock = G.time;
  G.flapPhase = opts.flap ?? 1.15;
  G.form = formIdx; G.formFrom = opts.formFrom ?? formIdx;
  G.morphT = opts.morphT ?? 1;
  G.formsUsed = new Set(opts.formsUsed || [0, formIdx]);
  let score = 0, combo = 0, best = 0;
  G.rings.forEach((r, i) => {
    if (i < ringIdx) {
      if (opts.missedAt === i) { r.missed = true; G.ringsMissed++; combo = 0; }
      else { r.hit = true; G.ringsHit++; combo++; best = Math.max(best, combo); score += 4000 * Math.min(5, combo); }
    }
  });
  G.combo = combo; G.comboT = combo > 1 ? 13 : 0; G.bestCombo = Math.min(5, Math.max(1, best));
  G.score = score + (opts.scoreBonus || 0);
  G.rivalRings = Math.min(11, Math.floor(G.z / leg().length * 12 * LEGS[legIdx].rivalPace));
  G.thermalsRidden = opts.thermals ?? Math.min(3, ringIdx);
  G.toast = opts.toast || ''; G.toastT = G.toast ? 3 : 0;
  G.radio = opts.radio || ''; G.radioT = G.radio ? 5 : 0;
  G.radioIdx = 3;
  G.rainNow = opts.rain ? 1 : 0;
  G.drainRate = [0.75, 2.6, -0.4, 1.7][formIdx];
  return ring;
}

export function stageShot(name) {
  if (name === 'cover') {
    stageBase(0, 4, 0, {
      dist: 232, dx: -80, dy: -32, vx: 17, vy: 2.1, bank: 0.44, flap: 0.35,
      stamina: 88, thermals: 2, missedAt: 1, formsUsed: [0, 3],
      toast: '',
    });
    burst(G.x + 34, G.y + 18, G.z + 120, 'gold', 20);
  } else if (name === 'cover2') {
    stageBase(0, 4, 0, { dist: 232, dx: -80, dy: -32, vx: 17, bank: 0.3, flap: 1.5,
      stamina: 88, thermals: 2, missedAt: 1, toast: 'FORMATION V' });
    burst(G.x + 34, G.y + 18, G.z + 120, 'gold', 20);
  } else if (name === 'cover3') {
    stageBase(0, 4, 0, { dist: 210, dx: -66, dy: -24, vx: -14, bank: -0.38, flap: 2.4,
      stamina: 88, thermals: 2, missedAt: 1, toast: 'FORMATION V' });
    burst(G.x + 34, G.y + 18, G.z + 120, 'gold', 20);
  } else if (name === 'ribbon') {
    // Leg 2 ring 3 is the RIBBON formation gate (config formReqs[0] = 3).
    stageBase(1, 2, 3, {
      dist: 262, dx: 52, dy: -16, vx: -12, vy: 6.8, bank: -0.3, flap: 2.2,
      formFrom: 3, morphT: 1, stamina: 74, thermals: 1, scoreBonus: 6000,
      formsUsed: [0, 1, 3], speed: 24.5,
      toast: 'FORMATION RIBBON — WIDE GATE',
      radio: 'SARI: "Thermals spiral over warm water. RIBBON climbs them best."',
    });
  } else if (name === 'ball') {
    stageBase(0, 7, 2, {
      dist: 268, dx: 56, dy: -18, vx: -13, bank: -0.32, flap: 0.8,
      stamina: 82, thermals: 3, formsUsed: [0, 2, 3], speed: 20.5,
      toast: 'FORMATION BALL — TIGHT TURN, FLOCK RESTS',
      radio: 'SARI: "Ball up for the violet gate. Small shape, sharp turn."',
    });
  } else if (name === 'storm') {
    // Leg 3 Storm Coast, ARROW spear at a teal speed gate in the rain:
    // 42.5 m/s = 83 kt, above the printed 78 kt requirement.
    stageBase(2, 9, 1, {
      dist: 252, dx: -68, dy: -4, vx: 16, vy: 3.2, bank: 0.34, flap: 0.7,
      stamina: 57, thermals: 4, formsUsed: [0, 1, 2, 3], speed: 42.5,
      rain: true, missedAt: 6,
      toast: 'FORMATION ARROW — SPEED GATE 78 KT+',
      radio: 'BIMO (lighthouse): "Rain cell on the coast. Spear through it."',
    });
    burst(G.x + 20, G.y + 14, G.z + 110, 'gold', 18);
  } else if (name === 'approach') {
    newLeg(2, 20261220); startFlying();
    G.z = G.landingZ - 215; G.x = -14; G.y = 58; G.vx = 3; G.vy = -3.4;
    G.bank = 0.24; G.pitch = -0.12; G.vx = 6; G.speed = 22.4; G.stamina = 71;
    G.time = 196; G.flapPhase = 0.55;
    G.form = 2; G.formFrom = 2; G.morphT = 1;
    G.formsUsed = new Set([0, 1, 2, 3]);
    let score = 0, combo = 0;
    G.rings.forEach((r, i) => {
      if (i === 6) { r.missed = true; G.ringsMissed++; combo = 0; }
      else { r.hit = true; G.ringsHit++; combo++; score += 4200 * Math.min(5, combo); }
    });
    G.combo = 5; G.bestCombo = 5; G.score = score + 6000;
    G.rivalRings = 10; G.thermalsRidden = 5; G.radioIdx = 5;
    G.drainRate = -0.4;
    G.toast = 'LANDING WATER — slow, centred, gentle for an S';
    G.toastT = 3;
    G.radio = 'SARI: "Bring them down together. Nobody lands alone."';
    G.radioT = 5;
  } else if (name === 'title') {
    newLeg(0, 20261220);
    G.phase = 'title'; G.z = 1500; G.x = -8; G.y = 96; G.bank = 0.3;
    G.flapPhase = 1.1; G.time = 40;
    G.rings.forEach((r) => { if (r.z < G.z) r.hit = true; });
  } else if (name === 'wide' || name === 'close') {
    stageShot('cover');
    G.cam = name === 'wide' ? 1 : 2;
    G.toast = name === 'wide' ? 'CAMERA WIDE — whole flock' : 'CAMERA CLOSE — lead bird';
    G.toastT = 3;
  } else if (name === 'morph') {
    stageBase(0, 4, 3, { dist: 300, dx: -40, dy: -14, formFrom: 0, morphT: 0.45,
      toast: 'MORPHING → RIBBON', formsUsed: [0, 3] });
  } else if (name === 'pause') {
    stageBase(0, 4, 0, {}); G.overlay = 'pause';
  } else if (name === 'brief') {
    newLeg(1, 20261220); G.z = 900; G.y = 96; G.bank = 0.24; G.flapPhase = 0.9;
  } else if (name === 'help') {
    stageBase(0, 4, 0, {}); G.overlay = 'help';
  } else if (name === 'crash') {
    stageBase(0, 4, 0, {});
    G.phase = 'crashed'; G.score = 42000; G.ringsHit = 3;
    G.crashReason = 'The exhausted flock settled onto open water short of the buoy line.';
  } else if (name === 'report') {
    newLeg(2, 20261220); startFlying(); flyAutopilot(420);
  } else if (name === 'autotest') {
    newLeg(0, 20261220); startFlying();
    flyAutopilot(420);
  } else {
    stageBase(0, 4, 0, {});
  }
  return name;
}

// Flight model and course generation for MURMURATION LINE. Pure simulation:
// no DOM, no rendering, deterministic from the leg seed, so the autopilot,
// keyboard-only and mouse-only QA pilots can fly it headlessly.
import { FORMATIONS, FLOCK_SIZE, LEGS, RADIO, RING_KINDS, STAMPS } from './config.js';
import { clamp, lerp, makeRng } from './rng.js';

export const G = {
  phase: 'title', // title | brief | fly | landed | crashed
  overlay: null, // pause | help | null
  leg: 0, seed: 20261220, time: 0, clock: 0,
  x: 0, y: 92, z: 0, vx: 0, vy: 0, speed: 26, bank: 0, pitch: 0,
  flapPhase: 0, flapping: 0, stamina: 100, birds: FLOCK_SIZE,
  form: 0, formFrom: 0, morphT: 1, formsUsed: new Set([0]),
  score: 0, combo: 0, bestCombo: 0,
  ringsHit: 0, ringsMissed: 0, thermalsRidden: 0, rivalRings: 0,
  rings: [], thermals: [], rainCells: [], landingZ: 0,
  toast: '', toastT: 0, radio: '', radioT: 0, radioIdx: 0,
  stamps: new Set(), newStamps: [], landingGrade: '', crashReason: '',
  inThermal: -1, thermalGain: 0, thermalCounted: new Set(),
  warn: '', gustNow: 0, rainNow: 0, finishedLegs: [], tiredT: 0,
  comboT: 0, particles: [], popups: [], hints: new Set(), drainRate: 0, morphQueue: -1,
};

export function leg() { return LEGS[G.leg]; }
export function form() { return FORMATIONS[G.form]; }
export function speedKt() { return G.speed * 1.944; }
export function headingDeg() {
  const h = 38 + Math.atan2(G.vx, Math.max(8, G.speed)) * 180 / Math.PI;
  return ((h % 360) + 360) % 360;
}

export function newLeg(legIdx, seed) {
  const L = LEGS[legIdx];
  const rng = makeRng(seed + legIdx * 7919);
  G.leg = legIdx; G.seed = seed; G.time = 0; G.clock = 0;
  if (legIdx === 0) G.finishedLegs = [];
  G.morphQueue = -1; G.hints = new Set(); G.overlay = null; G.drainRate = 0;
  G.comboT = 0; // camera mode persists across legs
  G.x = 0; G.y = 92; G.z = 0; G.vx = 0; G.vy = 0; G.speed = 26;
  G.bank = 0; G.pitch = 0; G.flapPhase = 0; G.flapping = 0;
  G.stamina = 100; G.birds = FLOCK_SIZE;
  G.form = 0; G.formFrom = 0; G.morphT = 1; G.formsUsed = new Set([0]);
  G.score = 0; G.combo = 0; G.bestCombo = 0;
  G.ringsHit = 0; G.ringsMissed = 0; G.thermalsRidden = 0; G.rivalRings = 0;
  G.toast = ''; G.toastT = 0; G.radio = ''; G.radioT = 0; G.radioIdx = 0;
  G.newStamps = []; G.landingGrade = ''; G.crashReason = '';
  G.inThermal = -1; G.thermalGain = 0; G.thermalCounted = new Set();
  G.warn = ''; G.gustNow = 0; G.rainNow = 0; G.tiredT = 0;
  G.comboT = 0; G.particles = []; G.popups = [];
  G.landingZ = L.length - 240;

  // Each leg is its own mission: ring composition, gate order, rival pace
  // and thermal strength all differ (config.js LEGS), not just palette.
  const kinds = L.kinds;
  const formReqs = L.formReqs;
  let fi = 0;
  G.rings = kinds.map((kind, i) => {
    const t = i / (kinds.length - 1);
    return {
      kind, i,
      x: Math.sin(i * 1.35 + legIdx) * 62 + (rng() - 0.5) * 44,
      y: 78 + Math.sin(i * 2.1 + legIdx * 2) * 34 + (rng() - 0.5) * 22,
      z: 620 + t * (L.length - 1500),
      radius: kind === 'form' ? 30 : 27,
      formReq: kind === 'form' ? formReqs[fi++] : -1,
      speedReq: kind === 'speed' ? 70 + legIdx * 4 : 0,
      hit: false, missed: false,
    };
  });
  G.thermals = [];
  for (let i = 0; i < L.thermals; i++) {
    const t = (i + 0.5) / L.thermals;
    G.thermals.push({
      x: Math.sin(i * 2.4 + legIdx * 1.3) * 70 + (rng() - 0.5) * 30,
      z: 480 + t * (L.length - 1100),
      radius: 58, top: 215, seed: rng() * 10,
    });
  }
  G.rainCells = L.rain ? [0.3, 0.55, 0.8].map((t, i) => ({
    x: Math.sin(i * 3.1) * 55, z: t * L.length, radius: 240,
  })) : [];
  G.phase = 'brief';
  return G;
}

export function startFlying() {
  if (G.phase === 'brief' || G.phase === 'title') G.phase = 'fly';
}

function toast(msg) { G.toast = msg; G.toastT = 3.2; }
export function burst(x, y, z, kind, n = 22) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2, sp = 6 + (i % 5) * 3.2;
    G.particles.push({
      x, y, z, kind, life: 0.9 + (i % 4) * 0.22,
      vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.8 + 3, vz: -4 - (i % 3) * 3,
    });
  }
  if (G.particles.length > 260) G.particles.splice(0, G.particles.length - 260);
}
function stamp(id) {
  if (!G.stamps.has(id)) {
    G.stamps.add(id); G.newStamps.push(id);
    const def = STAMPS.find((st) => st.id === id);
    if (def && G.phase === 'fly') toast('★ STAMP — ' + def.name);
  }
}

export function morphTo(next) {
  if (next === G.form || next < 0 || next > 3 || G.phase !== 'fly') return false;
  if (G.morphT < 1) { G.morphQueue = next; return 'queued'; }
  G.formFrom = G.form; G.form = next; G.morphT = 0;
  burst(G.x, G.y, G.z, 'feather', 16);
  G.stamina = Math.max(0, G.stamina - 2); // morphing costs the flock a breath
  G.formsUsed.add(next);
  toast('FORMATION ' + FORMATIONS[next].name + ' — ' + FORMATIONS[next].blurb);
  return true;
}

export function nextRing() {
  return G.rings.find((r) => !r.hit && !r.missed && r.z > G.z - 30) || null;
}

function ringCrossed(r) {
  const dx = G.x - r.x, dy = G.y - r.y;
  const dist = Math.hypot(dx, dy);
  // Gate width blends with the morph: the shape must exist to earn it.
  const gateBlend = lerp(FORMATIONS[G.formFrom].gate, form().gate,
    G.morphT * G.morphT * (3 - 2 * G.morphT));
  const catchR = r.radius + gateBlend;
  if (dist > catchR) {
    r.missed = true; G.ringsMissed++; G.combo = 0; G.comboT = 0;
    toast('Ring missed — combo broken. The flock regroups.');
    return 'miss';
  }
  r.hit = true; G.ringsHit++;
  G.combo++; G.comboT = 28; G.bestCombo = Math.max(G.bestCombo, Math.min(5, G.combo));
  const mult = Math.min(5, Math.max(1, G.combo));
  let pts = RING_KINDS[r.kind].points, note = '';
  if (r.kind === 'form' && G.form !== r.formReq) {
    pts = Math.round(pts / 4);
    note = ' (wanted ' + FORMATIONS[r.formReq].name + ')';
  }
  if (r.kind === 'speed' && speedKt() < r.speedReq) {
    pts = Math.round(pts / 4);
    note = ' (wanted ' + r.speedReq + ' kt)';
  }
  if (r.kind === 'thermal') {
    G.stamina = clamp(G.stamina + 22, 0, 100);
    note = ' +stamina';
  }
  // Perfect centre thread pays half again; edge graze risks a bird below.
  const perfect = dist <= catchR * 0.35;
  if (perfect) { pts = Math.round(pts * 1.5); note = ' PERFECT centre' + note; }
  G.score += pts * mult;
  burst(r.x, r.y, r.z, r.kind === 'thermal' ? 'pink' : 'gold', 26);
  G.popups.push({ x: r.x, y: r.y + 16, z: r.z, life: 1.6,
    text: (perfect ? 'PERFECT +' : '+') + (pts * mult).toLocaleString('en-US') });
  toast(RING_KINDS[r.kind].label + ' +' + (pts * mult).toLocaleString('en-US') +
    '  combo x' + mult + note);
  if (dist > catchR - 4 && G.form !== 3 && G.birds > 30) {
    G.birds--;
    toast('Ring edge! A startled bird drops out — ' + G.birds + ' flying');
  }
  if (G.form === 0) stamp('first-v');
  if (G.form === 2) stamp('ball');
  if (G.form === 3 && (dist > r.radius || (r.kind === 'form' && r.formReq === 3))) stamp('ribbon');
  if (r.kind === 'speed' && G.form === 1 && speedKt() >= r.speedReq) stamp('arrow');
  if (mult >= 5) stamp('combo5');
  return perfect ? 'perfect' : 'hit';
}

function finishLanding(forcedGrade) {
  const kt = speedKt(), off = Math.abs(G.x);
  let pts = 0;
  if (kt <= 46 && off <= 14 && G.birds >= 39) G.landingGrade = 'S';
  else if (kt <= 54 && off <= 24) G.landingGrade = 'A';
  else if (kt <= 64 && off <= 34) G.landingGrade = 'B';
  else G.landingGrade = 'C';
  if (forcedGrade) G.landingGrade = forcedGrade;
  pts = { S: 30000, A: 22000, B: 14000, C: 7000 }[G.landingGrade];
  pts += G.birds * 400 + Math.round(G.stamina) * 60;
  if (G.ringsHit > G.rivalRings) { pts += 12000; stamp('rival'); }
  G.score += pts;
  if (G.landingGrade === 'S') stamp('splash');
  burst(G.x, 8, G.z + 30, 'splash', 42);
  G.toastT = 0; G.radioT = 0;
  G.phase = 'landed';
  G.finishedLegs[G.leg] = { score: G.score, grade: G.landingGrade, rings: G.ringsHit };
}

export function update(dt, input) {
  if (G.phase !== 'fly' || G.overlay) return [];
  const events = [];
  const L = leg(), F = form();
  G.time += dt; G.clock += dt;
  if (G.toastT > 0) G.toastT -= dt;
  if (G.combo > 0 && G.comboT > 0) {
    G.comboT -= dt;
    if (G.comboT <= 0) { G.combo = 0; toast('Combo faded — thread the next ring'); }
  }
  for (const pt of G.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= (pt.kind === 'feather' ? 2.5 : 11) * dt;
  }
  G.particles = G.particles.filter((pt) => pt.life > 0);
  for (const pp of G.popups) { pp.life -= dt; pp.y += 9 * dt; }
  G.popups = G.popups.filter((pp) => pp.life > 0);
  if (G.radioT > 0) G.radioT -= dt;
  if (G.morphT < 1) {
    G.morphT = Math.min(1, G.morphT + dt / 0.85);
    if (G.morphT >= 1 && G.morphQueue >= 0) {
      const queued = G.morphQueue; G.morphQueue = -1;
      if (morphTo(queued) === true) G.morphSound = true;
    }
  }
  const prog = G.z / L.length;
  if (G.leg === 0 && G.phase === 'fly') {
    if (G.z < 240 && !G.hints.has('steer')) {
      G.hints.add('steer');
      G.radio = 'SARI: "Arrows or WASD steer the flock. Hold mouse to lean."';
      G.radioT = 6;
    } else if (G.z >= 240 && G.z < 520 && !G.hints.has('morph')) {
      G.hints.add('morph');
      G.radio = 'SARI: "Keys 1-4 morph — try 4 RIBBON now, then back to 1 V. Space flaps, Shift dives."';
      G.radioT = 6;
    }
  }
  if (G.z > G.landingZ - 1700 && !G.hints.has('landing' + G.leg)) {
    G.hints.add('landing' + G.leg);
    toast('LANDING AHEAD — BALL (3) to slow under 46 kt, centre the dot');
  }
  if (G.stamina < 50 && !G.hints.has('tired')) {
    G.hints.add('tired');
    G.radio = 'SARI: "Stamina half gone — BALL (3) rests, pink spirals refill."';
    G.radioT = 6;
  }
  const upcoming = nextRing();
  if (upcoming && upcoming.z - G.z < 320 && upcoming.z - G.z > 60) {
    const hintKey = upcoming.kind + upcoming.i;
    if (!G.hints.has(hintKey)) { // gate hints every leg: missions differ
      G.hints.add(hintKey);
      if (upcoming.kind === 'form') toast('Violet gate ahead — morph to ' + FORMATIONS[upcoming.formReq].name + ' (key ' + FORMATIONS[upcoming.formReq].key + ')');
      else if (upcoming.kind === 'speed') toast('Teal speed gate — ARROW (2) + Shift dive to ' + upcoming.speedReq + ' kt');
      else if (upcoming.kind === 'thermal') toast('Pink ring ahead — it refills flock stamina');
    }
  }
  while (G.radioIdx < RADIO.length && prog >= RADIO[G.radioIdx][0]) {
    if (G.radioT > 1.5) break; // never overwrite a fresh hint
    G.radio = RADIO[G.radioIdx][1]; G.radioT = 6; G.radioIdx++;
  }

  // Wind and gusts: deterministic, stronger on later legs.
  G.gustNow = Math.sin(G.time * 0.55 + G.leg * 2) * L.gust * 6;
  const windX = L.wind + G.gustNow;

  // Rain cells: drag and stamina bleed, throttled warnings.
  G.rainNow = 0;
  for (const c of G.rainCells) {
    if (Math.abs(G.z - c.z) < c.radius && Math.abs(G.x - c.x) < c.radius) G.rainNow = 1;
  }

  // Steering: bank into lateral velocity, pitch into climb.
  const steerX = clamp(input.x || 0, -1, 1);
  const steerY = clamp(input.y || 0, -1, 1);
  G.vx += (steerX * 34 * F.turn - G.vx * 0.9 + windX * 0.35) * dt * 2.2;
  G.vx = clamp(G.vx, -42, 42);
  G.bank = lerp(G.bank, clamp(G.vx / 34, -1, 1) * 0.85, Math.min(1, dt * 5));

  // Thermals: rising spiral columns restore stamina and lift.
  let lift = 0, inTh = -1;
  G.thermals.forEach((t, i) => {
    const d = Math.hypot(G.x - t.x, (G.z - t.z) * 0.55);
    if (d < t.radius && G.y < t.top) { inTh = i; lift = 13 * F.thermal * (1 - d / t.radius * 0.5); }
  });
  if (inTh >= 0) {
    const gain = Math.min(6.5 * F.thermal * L.thermalGain * dt, 100 - G.stamina);
    G.stamina = clamp(G.stamina + gain, 0, 100);
    G.thermalGain += gain;
    if (!G.thermalCounted.has(inTh)) {
      G.thermalCounted.add(inTh); G.thermalsRidden++;
      // A rested straggler rejoins from the reeds on each counted thermal.
      if (G.birds < FLOCK_SIZE) {
        G.birds++;
        toast('THERMAL — a rested bird rejoins, ' + G.birds + ' flying');
      } else toast('THERMAL — the flock rises, stamina returning');
      events.push('thermal');
    }
    if (G.thermalGain >= 25) stamp('thermal');
  } else if (G.inThermal >= 0) {
    G.thermalGain = 0;
  }
  G.inThermal = inTh;

  // Vertical: pitch, flap, sink at low speed, thermal lift.
  const flap = input.flap ? 1 : 0;
  G.flapping = lerp(G.flapping, flap, Math.min(1, dt * 6));
  G.flapPhase += dt * (2.1 + G.flapping * 5.2 + (G.stamina < 20 ? 1.6 : 0));
  const sink = G.speed < 17 ? (17 - G.speed) * 0.55 : 1.1;
  const tired = G.stamina <= 0 ? -7.5 : 0;
  const targetVy = steerY * 17 * F.climb + flap * 8.5 + lift - sink + tired;
  G.vy = lerp(G.vy, targetVy, Math.min(1, dt * 2.6));
  G.pitch = lerp(G.pitch, clamp(G.vy / 26, -0.7, 0.7), Math.min(1, dt * 4));

  // Speed: formation drag, dive, climb bleed.
  let targetSpeed = 26 * F.speed + (input.dive ? 11 : 0) - Math.max(0, G.vy) * 0.32
    + Math.max(0, -G.vy) * 0.42 - G.rainNow * 3.5;
  if (G.z > G.landingZ - 500 && steerY < -0.2) targetSpeed -= 3;
  G.speed = lerp(G.speed, clamp(targetSpeed, 11, 46), Math.min(1, dt * 0.9));

  // Stamina economy.
  let drain = F.drain + flap * 4.3 + Math.max(0, steerY) * 1.1 + G.rainNow * 1.4;
  if (inTh >= 0) drain -= 2;
  G.drainRate = drain;
  G.stamina = clamp(G.stamina - drain * dt, 0, 100);
  if (G.stamina <= 0 || (G.rainNow && G.stamina < 12)) {
    G.tiredT += dt;
    if (G.tiredT > 9 && G.birds > 30) {
      G.tiredT = 0; G.birds--;
      toast('A tired bird drops to the reeds — ' + G.birds + ' still flying');
      events.push('warn');
    }
  } else G.tiredT = 0;
  G.warn = G.y < 22 && G.z < G.landingZ - 700 && G.vy < -4 ? 'GROUND — climb, the reeds are close'
    : G.stamina <= 0 ? 'FLOCK EXHAUSTED — find a thermal or land'
    : G.stamina < 22 ? 'STAMINA LOW — thermal or BALL to rest'
    : G.rainNow ? 'RAIN CELL — wings heavy, stamina bleeding'
    : Math.abs(G.gustNow) > 5.5 ? 'GUST FRONT — hold the line' : '';

  const prevZ = G.z;
  G.x = clamp(G.x + G.vx * dt, -175, 175);
  G.y += G.vy * dt;
  G.z += G.speed * dt;
  if (G.y > 232) { G.y = 232; G.vy = Math.min(G.vy, 0); }

  for (const r of G.rings) {
    if (!r.hit && !r.missed && prevZ < r.z && G.z >= r.z) {
      events.push(ringCrossed(r));
    }
  }
  // Rival grey flock: deterministic ring pace to beat.
  G.rivalRings = Math.min(11, Math.floor(prog * 12 * L.rivalPace));

  // Touchdown: water landing on the buoy strip, crash elsewhere.
  if (G.y <= 6) {
    G.y = 6;
    const onStrip = G.z >= G.landingZ - 60 && G.z <= L.length + 320 && Math.abs(G.x) <= 46;
    if (onStrip) { finishLanding(); events.push('landed'); }
    else if (G.z > G.landingZ - 900 && G.z <= L.length + 420 && Math.abs(G.x) <= 80 && speedKt() < 58) {
      // Forgiving early splashdown near the strip still counts, graded C.
      finishLanding('C'); events.push('landed');
    } else {
      G.phase = 'crashed';
      G.crashReason = G.stamina <= 0
        ? 'The exhausted flock settled onto open water short of the buoy line.'
        : 'The flock came down outside the landing water.';
      events.push('crashed');
    }
  }
  if (G.z > L.length + 700 && G.phase === 'fly') {
    G.phase = 'crashed';
    G.crashReason = 'The flock overshot the landing water into the reed wall.';
    events.push('crashed');
  }
  return events;
}

export function updateParticles(dt) {
  for (const pt of G.particles) {
    pt.life -= dt; pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    pt.vy -= (pt.kind === 'feather' ? 2.5 : 11) * dt;
  }
  G.particles = G.particles.filter((pt) => pt.life > 0);
}

export function summary() {
  return {
    phase: G.phase, leg: G.leg, score: G.score, rings: G.ringsHit,
    missed: G.ringsMissed, rival: G.rivalRings, birds: G.birds,
    stamina: Math.round(G.stamina), grade: G.landingGrade,
    bestCombo: G.bestCombo, thermals: G.thermalsRidden,
    forms: [...G.formsUsed], stamps: [...G.stamps],
  };
}

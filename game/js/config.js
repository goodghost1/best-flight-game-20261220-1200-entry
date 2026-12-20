// MURMURATION LINE configuration: 4 flock formations, 3 dawn migration
// legs, 36 rings, 18 thermals, goals and stamps. Every number printed in
// the title and README comes from these tables.

export const FLOCK_SIZE = 41; // 1 lead bird + 40 followers

// Formation physics. gate = ring catch radius bonus (metres),
// drain = stamina per second while holding the shape.
export const FORMATIONS = [
  { id: 'V', name: 'V', key: '1', speed: 1.0, climb: 1.0, turn: 1.0,
    drain: 0.75, gate: 7, thermal: 1.0, spread: 1.0,
    blurb: 'balanced echelon, wide gate, gentle drain' },
  { id: 'ARROW', name: 'ARROW', key: '2', speed: 1.42, climb: 0.72, turn: 0.78,
    drain: 2.6, gate: -4, thermal: 0.55, spread: 0.42,
    blurb: 'fast spear, narrow gate, hungry wings' },
  { id: 'BALL', name: 'BALL', key: '3', speed: 0.74, climb: 0.9, turn: 1.55,
    drain: -0.4, gate: -1, thermal: 0.8, spread: 0.55,
    blurb: 'tight murmuration ball, turns inside a ring, rests the flock' },
  { id: 'RIBBON', name: 'RIBBON', key: '4', speed: 0.88, climb: 1.5, turn: 0.9,
    drain: 1.7, gate: 13, thermal: 1.9, spread: 1.65,
    blurb: 'wide ribbon, catches every ring, climbs thermals hard' },
];

// Follower slot for bird i (1..40) in each formation: [dx, dy, dz] metres
// relative to the lead bird, dz negative = behind the leader.
export function formationSlot(form, i) {
  const side = i % 2 === 0 ? 1 : -1;
  const rank = Math.ceil(i / 2); // 1..20
  if (form === 0) { // V echelon
    return [side * rank * 3.4, -rank * 0.55 + Math.sin(i * 1.7) * 1.6, -rank * 3.6];
  }
  if (form === 1) { // ARROW spear
    const row = Math.floor((i - 1) / 4), col = (i - 1) % 4;
    return [(col - 1.5) * 3.1, Math.sin(i * 2.3) * 2.2 - row * 0.3, -8 - row * 6];
  }
  if (form === 2) { // BALL: golden-angle sphere shell, flattened
    const t = i * 2.39996, r = 8 + (i % 5) * 2.1;
    return [Math.cos(t) * r, Math.sin(t * 1.3) * r * 0.42, -14 - Math.abs(Math.sin(t)) * 18 - (i % 7) * 1.8];
  }
  // RIBBON: long sine wave trailing wide
  const t = i / 40;
  return [Math.sin(t * Math.PI * 3.2) * 34, Math.cos(t * Math.PI * 2.4) * 7 - t * 5, -10 - i * 2.1];
}

export const LEGS = [
  { name: 'Wetland Dawn', sub: 'reed beds and mirror water', length: 5400,
    rings: 12, thermals: 6, wind: 2.2, gust: 0.35, rain: 0, par: 320000,
    mission: 'MISSION: learn the morph, first formation gates',
    kinds: ['gold', 'gold', 'thermal', 'form', 'gold', 'speed',
      'gold', 'form', 'thermal', 'speed', 'form', 'gold'],
    formReqs: [3, 2, 1], rivalPace: 0.85, thermalGain: 1.0,
    sky: ['#2b1d4e', '#7a3d63', '#e8835a', '#ffd9a0'], sun: 0.16,
    ground: ['#3f6b4f', '#5d8a4e', '#87a94f', '#c9b458', '#4e7d6b'],
    water: '#e8a06a', hill: '#4a2d55', fog: 'rgba(232,131,90,0.20)' },
  { name: 'Terrace Gold', sub: 'rice steps above the river', length: 5800,
    rings: 12, thermals: 6, wind: -3.4, gust: 0.6, rain: 0, par: 340000,
    mission: 'MISSION: thermal terraces, rose rings feed the flock',
    kinds: ['gold', 'thermal', 'form', 'gold', 'thermal', 'form',
      'speed', 'gold', 'thermal', 'form', 'gold', 'gold'],
    formReqs: [3, 2, 3], rivalPace: 0.9, thermalGain: 1.35,
    sky: ['#27436e', '#4d7fa8', '#a8c8c0', '#ffe3ae'], sun: 0.34,
    ground: ['#4d7d43', '#74a24b', '#a9bd55', '#d9c25e', '#5d9470'],
    water: '#bfe0d8', hill: '#33506b', fog: 'rgba(168,200,192,0.16)' },
  { name: 'Storm Coast', sub: 'rain cells over the black-sand shore', length: 6200,
    rings: 12, thermals: 6, wind: 5.2, gust: 1.15, rain: 1, par: 300000,
    mission: 'MISSION: speed gates in rain, rival pace up',
    kinds: ['gold', 'speed', 'gold', 'form', 'speed', 'thermal',
      'gold', 'speed', 'form', 'speed', 'gold', 'form'],
    formReqs: [1, 2, 1], rivalPace: 0.90, thermalGain: 1.05,
    sky: ['#1c2338', '#3d4a63', '#7d8aa0', '#d8b48a'], sun: 0.1,
    ground: ['#3d5c4a', '#557a52', '#7d9a5c', '#b3a35e', '#46686b'],
    water: '#9db8c4', hill: '#232c42', fog: 'rgba(125,138,160,0.26)' },
];

export const RING_KINDS = {
  gold:    { color: '#ffd34d', label: 'RING', points: 4000 },
  thermal: { color: '#ff8fab', label: 'ROSE +STAMINA', points: 2500 },
  form:    { color: '#c39bff', label: 'FORMATION GATE', points: 6000 },
  speed:   { color: '#5ee6d8', label: 'SPEED GATE', points: 5000 },
};

export const GOALS = [
  { id: 'rings', text: 'Thread 9 of 12 rings', test: (g) => g.ringsHit >= 9 },
  { id: 'combo', text: 'Reach combo x4', test: (g) => g.bestCombo >= 4 },
  { id: 'morph', text: 'Morph all 4 formations', test: (g) => g.formsUsed.size >= 4 },
  { id: 'thermal', text: 'Ride 3 thermals', test: (g) => g.thermalsRidden >= 3 },
  { id: 'flock', text: 'Keep 38+ birds with the flock', test: (g) => g.birds >= 38 },
  { id: 'rival', text: 'Beat the rival flock ring count', test: (g) => g.ringsHit > g.rivalRings },
  { id: 'landing', text: 'Water-land centred, grade A or better', test: (g) => g.landingGrade === 'S' || g.landingGrade === 'A' },
];

export const STAMPS = [
  { id: 'first-v', name: 'First V', hint: 'thread a ring in V formation' },
  { id: 'arrow', name: 'Spearhead', hint: 'clear a speed gate in ARROW' },
  { id: 'ball', name: 'Murmuration', hint: 'thread a ring in BALL' },
  { id: 'ribbon', name: 'Wide Ribbon', hint: 'thread a RIBBON gate or catch a ring edge' },
  { id: 'thermal', name: 'Thermal Rider', hint: 'gain 25 stamina in one thermal' },
  { id: 'combo5', name: 'Combo x5', hint: 'reach the x5 combo' },
  { id: 'rival', name: 'Rival Beaten', hint: 'out-ring the grey flock' },
  { id: 'splash', name: 'Soft Splash', hint: 'earn an S water landing' },
];

export const RADIO = [
  [0.02, 'SARI (reed station): "Forty-one wings, one line. Morph with 1-4."'],
  [0.18, 'SARI: "Pink rings feed the flock. Violet gates want their shape."'],
  [0.38, 'BIMO (lighthouse): "Grey flock crossing high. Out-ring them."'],
  [0.58, 'SARI: "Thermals spiral over warm water. RIBBON climbs them best."'],
  [0.78, 'BIMO: "Landing water ahead, buoy line lit. Slow, centred, gentle."'],
  [0.92, 'SARI: "Bring them down together. Nobody lands alone."'],
];

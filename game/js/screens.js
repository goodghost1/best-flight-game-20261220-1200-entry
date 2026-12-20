// Title, briefing, pause, help, landing report and crash screens. These
// complete the loop in play; the four submitted screenshots are all flight
// moments, so no screen here is ever a screenshot slot.
import { FORMATIONS, GOALS, LEGS, STAMPS } from './config.js';
import { G, leg } from './state.js';
import { H, W, drawBird } from './render.js';

function shade(ctx, a = 0.52) {
  ctx.fillStyle = 'rgba(16,12,34,' + a + ')';
  ctx.fillRect(0, 0, W, H);
}
function title(ctx, s, x, y, size, color = '#fff3da', align = 'center') {
  ctx.font = '700 ' + size + 'px Georgia, serif';
  ctx.textAlign = align; ctx.fillStyle = color;
  ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 8;
  ctx.fillText(s, x, y);
  ctx.shadowBlur = 0;
}
function body(ctx, s, x, y, size = 19, color = '#f3e6cb', align = 'center') {
  ctx.font = size + 'px Georgia, serif';
  ctx.textAlign = align; ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function card(ctx, x, y, w, h) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, 16);
  ctx.fillStyle = 'rgba(18,16,40,0.88)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.65)'; ctx.lineWidth = 2; ctx.stroke();
}

export function renderTitle(ctx) {
  shade(ctx, 0.34);
  title(ctx, 'MURMURATION LINE', W / 2, 118, 64, '#fff3da');
  body(ctx, 'Lead 41 birds · morph 4 formations · ride 18 thermals · thread 36 rings', W / 2, 156, 21, '#ffd98a');
  body(ctx, '3 dawn legs over wetlands, terraces and a storm coast — land the flock on the water', W / 2, 186, 18);
  // Formation legend with mini birds, bottom third.
  FORMATIONS.forEach((f, i) => {
    const x = 196 + i * 296, y = 566;
    card(ctx, x - 132, y - 58, 264, 118);
    for (let m = 1; m <= 8; m++) {
      const side = m % 2 === 0 ? 1 : -1, rank = Math.ceil(m / 2);
      const off = i === 0 ? [side * rank * 26, rank * 9]
        : i === 1 ? [(m % 3 - 1) * 17, 12 + Math.floor(m / 3) * 15]
        : i === 2 ? [Math.cos(m * 2.4) * 44, 16 + Math.sin(m * 2.4) * 17]
        : [Math.sin(m * 1.15) * 62, 8 + m * 5.5];
      drawBird(ctx, x + off[0], y - 34 + off[1] * 0.72, 30, 1.1 + m * 0.6, 0, { detail: true });
    }
    drawBird(ctx, x, y - 30, 82, 1.1 + i * 0.9, (i - 1.5) * 0.07);
    title(ctx, f.key + ' ' + f.name, x, y + 38, 19, '#ffd98a');
    body(ctx, ['balanced, wide gate', 'fast, hungry', 'rests, sharp turn', 'wide, climbs'][i], x, y + 56, 13, '#d9c9a8');
  });
  body(ctx, 'ENTER  fly      ← →  choose leg      H  help      Arrows/WASD steer · 1-4 morph', W / 2, 664, 20, '#ffffff');
  // Migration route: three legs, selected one lit, finished ones ticked.
  LEGS.forEach((L, i) => {
    const x = W / 2 + (i - 1) * 300;
    const done = G.finishedLegs[i];
    ctx.beginPath(); ctx.arc(x - 118, 680, 6, 0, Math.PI * 2);
    ctx.fillStyle = done ? '#8fe3a8' : i === G.leg ? '#ffd34d' : 'rgba(255,238,203,0.4)';
    ctx.fill();
    if (i < 2) {
      ctx.strokeStyle = 'rgba(255,220,170,0.45)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(x - 108, 680); ctx.lineTo(x + 182, 680); ctx.stroke();
    }
    body(ctx, (done ? '✓ ' : '') + 'Leg ' + (i + 1) + ' ' + L.name, x, 702, 16,
      i === G.leg ? '#ffd98a' : '#cbbfa5');
  });
}

export function bestScore(legIdx) {
  try { return Number(localStorage.getItem('murmuration-best-' + legIdx)) || 0; }
  catch { return 0; }
}
export function saveBest(legIdx, score) {
  try {
    if (score > bestScore(legIdx)) localStorage.setItem('murmuration-best-' + legIdx, String(score));
    localStorage.setItem('murmuration-stamps', JSON.stringify([...G.stamps]));
  } catch { /* storage unavailable: best score is optional */ }
}
export function loadStamps() {
  try {
    const ids = JSON.parse(localStorage.getItem('murmuration-stamps') || '[]');
    if (Array.isArray(ids)) for (const id of ids) if (STAMPS.some((st) => st.id === id)) G.stamps.add(id);
  } catch { /* storage unavailable */ }
}

export function renderBrief(ctx) {
  shade(ctx, 0.46);
  const L = leg();
  card(ctx, W / 2 - 430, 104, 860, 500);
  title(ctx, 'LEG ' + (G.leg + 1) + ' — ' + L.name.toUpperCase(), W / 2, 168, 40);
  body(ctx, L.sub + ' · ' + L.mission.toLowerCase(), W / 2, 202, 19, '#ffd98a');
  const lines = [
    'Steer arrows/WASD or mouse · 1-4 morph (touch: two-tap) · Space flap · Shift dive.',
    'Thread ' + L.rings + ' rings. Gold pays, rose refills stamina,',
    'violet gates want their named formation, teal wants speed.',
    'Ride ' + L.thermals + ' pink thermal spirals (not rings) — RIBBON climbs them hardest,',
    'BALL rests the flock, ARROW is fast and hungry, V is balanced.',
    'Beat the tan rival flock, keep 41 birds together, then',
    'water-land centred under 46 kt with 39+ birds for an S.',
    'Par ' + L.par.toLocaleString('en-US') + ' · combo to x5 · 7 goals · 8 stamps to collect' +
      (bestScore(G.leg) ? ' · your best ' + bestScore(G.leg).toLocaleString('en-US') : ''),
    'Forecast: wind ' + (L.wind >= 0 ? 'east' : 'west') + ' ' + Math.abs(L.wind * 1.944).toFixed(0) +
      ' kt · gusts ' + (L.gust < 0.5 ? 'gentle' : L.gust < 0.9 ? 'fresh' : 'stormy') +
      (L.rain ? ' · rain cells on route' : ' · clear dawn'),
    G.leg === 0 ? 'Lead with V, morph RIBBON for the first violet gate.'
      : G.leg === 1 ? 'Terrace thermals reward RIBBON; rest in BALL between gates.'
      : 'Storm coast: ARROW for speed gates, BALL to recover in rain.',
  ];
  lines.forEach((s, i) => body(ctx, s, W / 2, 240 + i * 31, 20));
  title(ctx, 'ENTER / CLICK — take off', W / 2, 566, 24, '#8fe3a8');
}

export function renderPause(ctx) {
  shade(ctx, 0.55);
  card(ctx, W / 2 - 300, 220, 600, 270);
  title(ctx, 'PAUSED', W / 2, 300, 44);
  body(ctx, 'The flock holds its line, waiting.', W / 2, 344, 19);
  body(ctx, 'P / ESC resume · R refly leg · H help · T title · M mute', W / 2, 402, 19, '#ffd98a');
}

export function renderHelp(ctx) {
  shade(ctx, 0.6);
  card(ctx, W / 2 - 470, 84, 940, 552);
  title(ctx, 'HOW TO LEAD THE FLOCK', W / 2, 146, 36);
  const rows = [
    ['Steer', 'Arrows / WASD, or hold mouse / touch and lean'],
    ['Morph', '1 V · 2 ARROW · 3 BALL · 4 RIBBON (wheel / Q,E cycle, costs stamina)'],
    ['Flap / dive', 'Space flaps (stamina) · Shift dives for speed gates'],
    ['Thermals', 'Pink spirals over warm water lift and feed the flock'],
    ['Rings', 'Gold score · rose stamina · violet shape · teal speed'],
    ['Stamina', 'ARROW and flapping drain it; BALL and thermals restore it'],
    ['Landing', 'Buoy-lit water: BALL to slow into the green 37-46 kt band, centred = S'],
    ['Camera / sound', 'C camera chase/wide/close · M mute · P pause · R refly · gamepad supported'],
  ];
  rows.forEach((r, i) => {
    body(ctx, r[0], W / 2 - 400, 206 + i * 44, 20, '#ffd98a', 'left');
    body(ctx, r[1], W / 2 - 190, 206 + i * 44, 20, '#f3e6cb', 'left');
  });
  body(ctx, 'H / ESC — back to the sky', W / 2, 592, 19, '#8fe3a8');
}

export function renderReport(ctx) {
  shade(ctx, 0.5);
  const L = leg();
  card(ctx, W / 2 - 460, 76, 920, 556);
  title(ctx, 'SPLASHDOWN — GRADE ' + G.landingGrade, W / 2, 140, 42,
    G.landingGrade === 'S' ? '#ffd34d' : '#fff3da');
  const migrationTotal = G.finishedLegs.reduce((sum, f) => sum + (f ? f.score : 0), 0);
  body(ctx, L.name + ' complete · score ' + G.score.toLocaleString('en-US') +
    ' (par ' + L.par.toLocaleString('en-US') + ')' +
    (G.leg === 2 && G.finishedLegs.filter(Boolean).length === 3 ? ' · migration total ' + migrationTotal.toLocaleString('en-US') : ''),
    W / 2, 178, 20, '#ffd98a');
  const stats = [
    'Rings ' + G.ringsHit + '/' + L.rings + '   Rival ' + G.rivalRings +
      '   Best combo x' + Math.max(1, G.bestCombo),
    'Flock ' + G.birds + '/41 together   Stamina ' + Math.round(G.stamina) +
      '%   Thermals ridden ' + G.thermalsRidden,
    'Formations used ' + [...G.formsUsed].map((i) => FORMATIONS[i].name).join(' · '),
  ];
  stats.forEach((s, i) => body(ctx, s, W / 2, 218 + i * 32, 20));
  title(ctx, 'GOALS', W / 2 - 380, 338, 20, '#ffd98a', 'left');
  GOALS.forEach((g, i) => {
    const done = g.test(G);
    body(ctx, (done ? '✓ ' : '· ') + g.text, W / 2 - 380, 370 + i * 27, 18,
      done ? '#8fe3a8' : '#b8a888', 'left');
  });
  title(ctx, 'STAMPS ' + G.stamps.size + '/8', W / 2 + 90, 338, 20, '#ffd98a', 'left');
  STAMPS.forEach((s, i) => {
    const got = G.stamps.has(s.id);
    body(ctx, (got ? '★ ' : '☆ ') + s.name, W / 2 + 90, 370 + i * 27, 18,
      got ? '#ffd34d' : '#b8a888', 'left');
  });
  // Campaign grade when all three legs are finished in one migration.
  if (G.leg === 2 && G.finishedLegs.filter(Boolean).length === 3) {
    const grades = G.finishedLegs.map((f) => f.grade).join(' · ');
    const sCount = G.finishedLegs.filter((f) => f.grade === 'S').length;
    title(ctx, 'MIGRATION COMPLETE — grades ' + grades +
      (sCount === 3 ? ' · PERFECT MIGRATION' : ''), W / 2, 566, 21, '#8fe3a8');
  }
  const next = G.leg < LEGS.length - 1
    ? 'ENTER — next leg: ' + LEGS[G.leg + 1].name
    : 'ENTER — fly the migration again';
  title(ctx, next + '    R — refly', W / 2, 602, 21, '#8fe3a8');
}

export function renderCrash(ctx) {
  shade(ctx, 0.58);
  card(ctx, W / 2 - 430, 196, 860, 330);
  title(ctx, 'THE LINE BREAKS', W / 2, 272, 42, '#ffb3a8');
  body(ctx, G.crashReason, W / 2, 322, 20);
  body(ctx, 'Rings ' + G.ringsHit + ' · score ' + G.score.toLocaleString('en-US') +
    ' · the flock regroups on the reeds.', W / 2, 364, 19, '#ffd98a');
  title(ctx, 'R / ENTER — refly this leg', W / 2, 452, 23, '#8fe3a8');
}

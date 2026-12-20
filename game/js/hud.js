// Edge-hugging lit instruments: speed tape left, altitude tape right,
// heading strip top-centre, one counter strip along the bottom. The flight
// view owns the centre of the frame; nothing panel-shaped sits on the ring.
import { FORMATIONS, GOALS } from './config.js';
import { G, headingDeg, leg, nextRing, speedKt } from './state.js';
import { clamp } from './rng.js';
import { H, W } from './render.js';
const REDUCED_MOTION = typeof matchMedia !== 'undefined'
  && matchMedia('(prefers-reduced-motion: reduce)').matches;

function panel(ctx, x, y, w, h, r = 9) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r);
  ctx.fillStyle = 'rgba(14,14,34,0.66)'; ctx.fill();
  ctx.strokeStyle = 'rgba(255,205,120,0.55)'; ctx.lineWidth = 1.4; ctx.stroke();
}
function text(ctx, s, x, y, size, color = '#ffeecb', align = 'center', weight = 700) {
  ctx.font = weight + ' ' + size + 'px Georgia, serif';
  ctx.textAlign = align; ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}

function tape(ctx, x, label, value, unit, lo, hi, step, warnLo, band) {
  const y0 = 152, y1 = 512, cx = x + 34;
  panel(ctx, x, y0 - 34, 68, y1 - y0 + 78);
  text(ctx, label, cx, y0 - 12, 12, '#ffd98a');
  const mid = (y0 + y1) / 2, scale = (y1 - y0) / 2 / ((hi - lo) / 2);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 3, y0, 62, y1 - y0); ctx.clip();
  if (band) {
    const by1 = mid - (band[1] - value) * scale, by0 = mid - (band[0] - value) * scale;
    ctx.fillStyle = 'rgba(110,230,150,0.35)';
    ctx.fillRect(x + 3, by1, 62, by0 - by1);
  }
  for (let v = Math.floor((value - (hi - lo) / 2) / step) * step;
       v <= value + (hi - lo) / 2; v += step) {
    const y = mid - (v - value) * scale;
    if (y < y0 - 4 || y > y1 + 4 || v < 0 || Math.abs(y - mid) < 21) continue;
    ctx.strokeStyle = v <= warnLo ? 'rgba(255,110,110,0.9)' : 'rgba(255,238,203,0.65)';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x + 8, y); ctx.lineTo(x + 24, y); ctx.stroke();
    text(ctx, String(Math.round(v)), x + 46, y + 5, 14,
      v <= warnLo ? '#ff9a9a' : '#ffeecb');
  }
  ctx.restore();
  // Current-value window with pointer.
  ctx.beginPath(); ctx.roundRect(x + 5, mid - 17, 58, 34, 7);
  ctx.fillStyle = value <= warnLo ? 'rgba(120,26,26,0.92)' : 'rgba(30,52,40,0.94)';
  ctx.fill(); ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.6; ctx.stroke();
  text(ctx, String(Math.round(value)), cx, mid + 7, 21, '#ffffff');
  text(ctx, unit, cx, y1 + 32, 12, '#ffd98a');
}

export function renderHud(ctx) {
  const L = leg(), kt = speedKt(), next = nextRing();
  tape(ctx, 10, 'SPEED', kt, 'kt', kt - 45, kt + 45, 10, 34, [37, 46]);
  tape(ctx, W - 78, 'ALT', G.y * 3.28, 'ft', G.y * 3.28 - 220, G.y * 3.28 + 220, 50, 90);

  // Heading strip, top centre, narrow.
  const hdg = headingDeg();
  panel(ctx, W / 2 - 190, 10, 380, 46);
  ctx.save();
  ctx.beginPath(); ctx.rect(W / 2 - 182, 14, 364, 38); ctx.clip();
  for (let d = Math.floor((hdg - 55) / 10) * 10; d <= hdg + 55; d += 10) {
    const x = W / 2 + (d - hdg) * 3.3;
    if (x < W / 2 - 168 || x > W / 2 + 168) continue;
    const norm = ((d % 360) + 360) % 360;
    const label = norm === 0 ? 'N' : norm === 90 ? 'E' : norm === 180 ? 'S'
      : norm === 270 ? 'W' : String(norm).padStart(3, '0');
    ctx.strokeStyle = 'rgba(255,238,203,0.7)'; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(x, 16); ctx.lineTo(x, 26); ctx.stroke();
    text(ctx, label, x, 46, 14, norm % 90 === 0 ? '#ffd98a' : '#ffeecb');
  }
  ctx.restore();
  ctx.beginPath();
  ctx.moveTo(W / 2 - 9, 10); ctx.lineTo(W / 2 + 9, 10); ctx.lineTo(W / 2, 24);
  ctx.closePath(); ctx.fillStyle = '#ffd34d'; ctx.fill();
  text(ctx, 'HDG ' + String(Math.round(hdg)).padStart(3, '0') + '°', W / 2, 74, 15, '#ffe9b0');

  // Top-left: leg and score. Top-right: stamina and flock count.
  panel(ctx, 88, 10, 340, 82);
  text(ctx, 'MURMURATION LINE · 41 BIRDS', 104, 30, 14, '#ffe9b0', 'left');
  text(ctx, 'LEG ' + (G.leg + 1) + ' · ' + L.name.toUpperCase(), 104, 50, 15, '#ffd98a', 'left');
  text(ctx, 'SCORE ' + G.score.toLocaleString('en-US'), 412, 50, 14, '#ffffff', 'right');
  text(ctx, L.mission, 104, 72, 11.5, '#cfe6ff', 'left', 400);
  panel(ctx, W - 340, 10, 252, 62);
  text(ctx, 'STAMINA', W - 324, 34, 13, '#ffd98a', 'left');
  ctx.beginPath(); ctx.roundRect(W - 324, 42, 150, 15, 7);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  ctx.beginPath();
  ctx.roundRect(W - 324, 42, 150 * clamp(G.stamina / 100, 0, 1), 15, 7);
  ctx.fillStyle = G.stamina < 22 ? '#ff7a6b' : G.inThermal >= 0 ? '#ffb3c8' : '#8fe3a8';
  ctx.fill();
  text(ctx, Math.round(G.stamina) + '% ' + (G.drainRate > 0.05 ? '▼' + G.drainRate.toFixed(1) + '/s' : G.drainRate < -0.05 ? '▲' + Math.abs(G.drainRate).toFixed(1) + '/s' : ''), W - 162, 55, 14, '#ffffff', 'left');
  text(ctx, 'FLOCK ' + G.birds + '/41', W - 104, 34, 15, '#ffeecb', 'right');

  // Formation chips, bottom-left above the counter strip.
  FORMATIONS.forEach((f, i) => {
    const x = 88 + i * 118, y = H - 102;
    const active = i === G.form;
    const wanted = next && next.z - G.z < 1100 && ((next.kind === 'form' && next.formReq === i) || (next.kind === 'speed' && i === 1));
    ctx.beginPath(); ctx.roundRect(x, y, 108, 36, 9);
    ctx.fillStyle = active ? 'rgba(122,74,20,0.94)' : 'rgba(14,14,34,0.62)';
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd34d' : wanted && Math.sin(G.time * 6) > 0 ? '#c39bff' : 'rgba(255,205,120,0.4)';
    ctx.lineWidth = active || wanted ? 2.6 : 1.2; ctx.stroke();
    text(ctx, f.key + ' ' + f.name, x + 62, y + 24, 16, active ? '#fff6da' : '#d9c9a8');
    if (wanted && !active) text(ctx, '▲', x + 54, y - 4, 13, next.kind === 'speed' ? '#5eead4' : '#c39bff');
    // Formation glyph: dot pattern of the shape, so all four silhouettes
    // are visible in every frame, not only the one currently flown.
    ctx.fillStyle = active ? '#ffd34d' : 'rgba(255,220,170,0.75)';
    const gx = x + 17, gy = y + 18;
    const dots = i === 0 ? [[0, -7], [-6, -2], [6, -2], [-11, 4], [11, 4]]
      : i === 1 ? [[0, -8], [-4, -2], [4, -2], [-8, 5], [0, 5], [8, 5]]
      : i === 2 ? [[0, -6], [-6, -3], [6, -3], [-7, 3], [0, 1], [7, 3], [0, 7]]
      : [[-10, 3], [-5, -5], [0, 3], [5, -5], [10, 3]];
    for (const [ddx, ddy] of dots) {
      ctx.beginPath(); ctx.arc(gx + ddx, gy + ddy, 2.1, 0, Math.PI * 2); ctx.fill();
    }
  });

  // Objective queue: the next three rings, so morph planning is visible.
  const upcoming = G.rings.filter((r) => !r.hit && !r.missed && r.z > G.z - 30).slice(0, 3);
  if (upcoming.length && G.phase === 'fly') {
    const names = upcoming.map((r) => r.kind === 'form'
      ? FORMATIONS[r.formReq].name + ' GATE'
      : r.kind === 'speed' ? 'SPEED ' + r.speedReq + 'KT · 2+SHIFT'
      : r.kind === 'thermal' ? 'ROSE +STAMINA' : 'GOLD RING');
    panel(ctx, 580, H - 102, 452, 36, 9);
    const queueText = 'NEXT  ' + names.join('  →  ');
    let qf = 15; ctx.font = '700 ' + qf + 'px Georgia, serif';
    while (ctx.measureText(queueText).width > 436 && qf > 11) {
      qf--; ctx.font = '700 ' + qf + 'px Georgia, serif';
    }
    text(ctx, queueText, 806, H - 78, qf, '#ffe9b0');
  }

  // Artificial horizon + vario, bottom-right corner.
  const hx = W - 150, hy = H - 128;
  panel(ctx, hx - 58, hy - 48, 140, 96);
  ctx.save();
  ctx.beginPath(); ctx.arc(hx, hy, 34, 0, Math.PI * 2); ctx.clip();
  ctx.translate(hx, hy); ctx.rotate(-G.bank);
  ctx.fillStyle = '#7db6d9'; ctx.fillRect(-44, -44 + G.pitch * 30, 88, 44);
  ctx.fillStyle = '#8a6b42'; ctx.fillRect(-44, G.pitch * 30, 88, 44);
  ctx.restore();
  ctx.beginPath(); ctx.arc(hx, hy, 34, 0, Math.PI * 2);
  ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.6; ctx.stroke();
  ctx.strokeStyle = '#ffd34d'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(hx - 24, hy); ctx.lineTo(hx - 7, hy);
  ctx.moveTo(hx + 7, hy); ctx.lineTo(hx + 24, hy); ctx.stroke();
  text(ctx, 'VARIO ' + (G.vy >= 0 ? '+' : '') + G.vy.toFixed(1), hx, hy + 44, 13, '#ffeecb');
  text(ctx, 'WIND ' + (L.wind + G.gustNow >= 0 ? '→' : '←') + Math.abs((L.wind + G.gustNow) * 1.944).toFixed(0) + 'kt', hx + 72, hy - 34, 12, '#cfe6ff', 'right');

  // Bottom counter strip: rings, combo, thermals, rival, next objective,
  // course progress. One strip, nothing else along the bottom.
  panel(ctx, 10, H - 54, W - 20, 44, 10);
  const combo = Math.min(5, Math.max(1, G.combo));
  const items = [
    'RINGS ' + G.ringsHit + '/' + L.rings,
    'COMBO x' + combo,
    'THERMALS ' + G.thermalsRidden + '/' + L.thermals,
    'RIVAL ' + G.rivalRings,
    next ? 'NEXT ' + (next.kind === 'form' ? FORMATIONS[next.formReq].name + ' GATE'
        : next.kind === 'speed' ? 'SPEED ' + next.speedReq + 'KT'
        : next.kind === 'thermal' ? 'ROSE RING' : 'GOLD RING') +
        ' ' + Math.max(0, Math.round(next.z - G.z)) + 'm'
      : 'LANDING ' + Math.max(0, Math.round(G.landingZ - G.z)) + 'm',
    'GOALS ' + GOALS.filter((g) => g.test(G)).length + '/' + GOALS.length,
  ];
  items.forEach((s, i) => {
    text(ctx, s, 96 + i * 188, H - 26, 18, i === 1 && combo >= 4 ? '#ffd34d' : '#ffffff');
  });
  // Goal pips: seven dots, lit as each leg goal is met.
  GOALS.forEach((g, i) => {
    ctx.beginPath(); ctx.arc(1036 - 36 + i * 12, H - 14, 3.2, 0, Math.PI * 2);
    ctx.fillStyle = g.test(G) ? '#8fe3a8' : 'rgba(255,255,255,0.28)'; ctx.fill();
  });
  if (G.combo > 1 && G.comboT > 0) {
    ctx.fillStyle = 'rgba(255,211,77,0.85)';
    ctx.fillRect(284 - 52, H - 15, 104 * clamp(G.comboT / 28, 0, 1), 4);
  }
  // Progress line inside the strip top edge.
  const prog = clamp(G.z / L.length, 0, 1);
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.fillRect(24, H - 50, W - 48, 4);
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(24, H - 50, (W - 48) * prog, 4);
  for (const r of G.rings) {
    ctx.fillStyle = r.hit ? '#8fe3a8' : r.missed ? '#ff7a6b' : 'rgba(255,255,255,0.55)';
    ctx.beginPath();
    ctx.arc(24 + (W - 48) * (r.z / L.length), H - 48, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Approach plate: localizer + glide dots when the water is near.
  if (G.z > G.landingZ - 1700 && G.phase === 'fly') {
    const px = W - 176, py = 300;
    panel(ctx, px - 52, py - 66, 104, 132);
    text(ctx, 'APPROACH', px, py - 42, 12, '#ffd98a');
    const loc = clamp(G.x / 46, -1, 1);
    const glide = clamp((G.y - Math.max(6, (G.landingZ + 160 - G.z) * 0.085)) / 46, -1, 1);
    ctx.strokeStyle = 'rgba(255,238,203,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(px, py - 30); ctx.lineTo(px, py + 34);
    ctx.moveTo(px - 34, py + 2); ctx.lineTo(px + 34, py + 2); ctx.stroke();
    ctx.beginPath(); ctx.arc(px + loc * 32, py + 2 - glide * 30, 7, 0, Math.PI * 2);
    ctx.fillStyle = Math.abs(loc) < 0.3 && Math.abs(glide) < 0.35 ? '#8fe3a8' : '#ffd34d';
    ctx.fill();
    text(ctx, 'CENTRE DOT', px, py + 56, 12, '#ffd98a');
  }

  // Next-ring direction arrow when the target is off the centre line.
  if (next && G.phase === 'fly') {
    const dxr = next.x - G.x, dyr = next.y - G.y;
    if ((Math.abs(dxr) > 34 || Math.abs(dyr) > 34) && next.z - G.z > 720) {
      const ang = Math.atan2(-dyr, dxr);
      const ax = W / 2 + Math.cos(ang) * 252, ay = 330 + Math.sin(ang) * 150;
      ctx.save(); ctx.translate(ax, ay); ctx.rotate(ang);
      ctx.beginPath(); ctx.moveTo(20, 0); ctx.lineTo(-12, -13); ctx.lineTo(-4, 0);
      ctx.lineTo(-12, 13); ctx.closePath();
      ctx.fillStyle = 'rgba(255,211,77,0.92)'; ctx.fill();
      ctx.strokeStyle = 'rgba(90,58,16,0.9)'; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.restore();
    }
  }
  // Toast and radio: above the counter strip, clear of the centre ring.
  if (G.toastT > 0 && G.toast) {
    ctx.font = '700 19px Georgia, serif';
    const tw = ctx.measureText(G.toast).width + 34;
    panel(ctx, W / 2 - tw / 2, 86, tw, 36, 18);
    text(ctx, G.toast, W / 2, 110, 19, '#fff3da');
  }
  if (G.radioT > 0 && G.radio) {
    ctx.font = 'italic 16px Georgia, serif';
    const tw = Math.min(W - 420, ctx.measureText(G.radio).width + 30);
    panel(ctx, 88, H - 168, tw, 34, 9);
    text(ctx, G.radio, 102, H - 146, 16, '#d9ecff', 'left', 400);
  }
  if (G.warn && G.phase === 'fly') {
    const blink = REDUCED_MOTION || Math.sin(G.time * 6) > -0.2;
    if (blink) {
      ctx.font = '700 17px Georgia, serif';
      const tw = ctx.measureText('⚠ ' + G.warn).width + 32;
      ctx.beginPath(); ctx.roundRect(W / 2 - tw / 2, 128, tw, 34, 9);
      ctx.fillStyle = 'rgba(122,26,26,0.9)'; ctx.fill();
      ctx.strokeStyle = '#ffb3a8'; ctx.lineWidth = 1.6; ctx.stroke();
      text(ctx, '⚠ ' + G.warn, W / 2, 151, 17, '#ffe2dc');
    }
  }
}

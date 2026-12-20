// Chase-view renderer: dawn sky, projected wetland/terrace/coast terrain,
// thermal spirals, target rings, the rival tan flock and the 41-bird
// flock itself. The lead bird is the hero: large, banked, black flight
// feathers against a white body so it reads as a bird at thumbnail size.
// Followers are placed in screen space around the leader (morphing between
// formation slots) so the flock frames the ring ahead instead of hiding it.
import { FORMATIONS, RING_KINDS, formationSlot } from './config.js';
import { G, leg, nextRing } from './state.js';
import { clamp, hash2, lerp, TAU } from './rng.js';

export const W = 1280, H = 720;
const gradCache = new Map();
const REDUCED_MOTION = typeof matchMedia !== 'undefined'
  && matchMedia('(prefers-reduced-motion: reduce)').matches;
function cachedGrad(ctx, key, make) {
  let g = gradCache.get(key);
  if (!g) { g = make(); if (gradCache.size > 240) gradCache.clear(); gradCache.set(key, g); }
  return g;
}
const FOCAL = 1500, CAM_BACK = 260, HORIZON = 318;

// Three real cameras (C cycles): chase, wide (whole flock + terrain),
 // close (lead bird fills frame). Focal length, flock spread and hero
 // span all scale together, so each mode is a different view, not a zoom
 // of the hero sprite alone.
export function camScale() { return G.cam === 1 ? 0.72 : G.cam === 2 ? 1.3 : 1; }
export function project(x, y, z) {
  const dz = z - (G.z - CAM_BACK);
  if (dz < 24) return null;
  const s = FOCAL * camScale() / dz;
  return { x: W / 2 + (x - G.x) * s, y: HORIZON - (y - (G.y + 18)) * s, s, dz };
}
export function leadPos() {
  return { x: W / 2 + clamp(G.vx, -40, 40) * 1.35, y: 452 - clamp(G.vy, -16, 22) * 2.4 };
}

function poly(ctx, pts, fill) {
  ctx.beginPath();
  pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
  ctx.closePath(); ctx.fillStyle = fill; ctx.fill();
}

let skyCache = null, skyCacheLeg = -1, vignetteCache = null;
function drawSky(ctx, L) {
  // Sky, sun, stars and mountains are pre-rendered per leg (parallax is
  // subtle); clouds still drift live on top.
  if (skyCache && skyCacheLeg === G.leg) {
    ctx.drawImage(skyCache, 0, 0);
    drawClouds(ctx);
    return;
  }
  const off = document.createElement('canvas');
  off.width = W; off.height = H;
  const octx = off.getContext('2d');
  drawSkyLayer(octx, L);
  skyCache = off; skyCacheLeg = G.leg;
  ctx.drawImage(off, 0, 0);
  drawClouds(ctx);
}
function drawClouds(ctx) {
  ctx.fillStyle = 'rgba(255,214,190,0.30)';
  for (let i = 0; i < 9; i++) {
    const cx = ((hash2(i, 7) * 1700 - (G.z * 0.012 + G.x * 0.6)) % 1700 + 1700) % 1700 - 210;
    const cy = 46 + hash2(i, 13) * 170, cw = 110 + hash2(i, 29) * 190;
    ctx.beginPath(); ctx.ellipse(cx, cy, cw, 6 + hash2(i, 3) * 8, 0, 0, TAU); ctx.fill();
  }
}
function drawSkyLayer(ctx, L) {
  const g = cachedGrad(ctx, 'sky' + G.leg, () => {
    const gr = ctx.createLinearGradient(0, 0, 0, HORIZON + 90);
    gr.addColorStop(0, L.sky[0]); gr.addColorStop(0.45, L.sky[1]);
    gr.addColorStop(0.78, L.sky[2]); gr.addColorStop(1, L.sky[3]);
    return gr;
  });
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // Sun low over the wetlands, offset right so the ring owns the centre.
  const sunX = (G.leg === 2 ? 1120 : 1064) - G.x * 0.35, sunY = HORIZON - 118 - L.sun * 160;
  const glow = cachedGrad(ctx, 'sun' + G.leg + Math.round(sunX / 40) + ':' + Math.round(sunY / 40), () => {
    const gr = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 240);
    gr.addColorStop(0, G.leg === 2 ? 'rgba(230,225,210,0.55)' : 'rgba(255,236,190,0.95)');
    gr.addColorStop(0.18, 'rgba(255,190,110,0.55)');
    gr.addColorStop(1, 'rgba(255,160,90,0)');
    return gr;
  });
  ctx.fillStyle = glow; ctx.fillRect(sunX - 250, sunY - 250, 500, 500);
  ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, TAU);
  ctx.fillStyle = G.leg === 2 ? '#d8d5c8' : '#fff3d0'; ctx.fill();
  for (let i = 0; i < 70; i++) {
    const sx = hash2(i, 97) * W, sy = hash2(i, 101) * 210;
    ctx.globalAlpha = (1 - sy / 230) * (0.35 + hash2(i, 103) * 0.6);
    ctx.fillStyle = '#fff6e0';
    ctx.fillRect(sx, sy, 1.8, 1.8);
  }
  ctx.globalAlpha = 1;
  // Dawn cloud bands, parallax with distance flown.
  // Two mountain / volcano silhouette layers.
  for (const [base, amp, alpha] of [[HORIZON + 4, 92, 0.55], [HORIZON + 10, 58, 0.85]]) {
    ctx.beginPath(); ctx.moveTo(-20, base);
    for (let sx = -20; sx <= W + 20; sx += 64) {
      const n = hash2(Math.floor((sx + G.x * 1.4 + G.z * 0.01) / 64), amp);
      ctx.lineTo(sx, base - amp * (0.35 + n * 0.75));
    }
    ctx.lineTo(W + 20, base); ctx.closePath();
    ctx.globalAlpha = alpha; ctx.fillStyle = L.hill; ctx.fill(); ctx.globalAlpha = 1;
  }
}

function riverCentre(z) { return Math.sin(z * 0.00105) * 78 + Math.sin(z * 0.00037) * 40; }

function drawTerrain(ctx, L) {
  const seg = 150, cells = 6, cellW = 102;
  const z0 = Math.floor((G.z - 80) / seg) * seg;
  // Far to near so nearer patches overlap correctly.
  for (let zi = 21; zi >= 0; zi--) {
    const za = z0 + zi * seg, zb = za + seg;
    const rowShift = (hash2(Math.floor(za / seg), 17) - 0.5) * 70;
    for (let xi = -cells; xi < cells; xi++) {
      const xa = xi * cellW + rowShift + (hash2(xi + 90, Math.floor(za / seg)) - 0.5) * 26;
      const xb = xa + cellW * (0.82 + hash2(xi + 60, Math.floor(za / seg)) * 0.4);
      const p1 = project(xa, 0, za), p2 = project(xb, 0, za);
      const p3 = project(xb, 0, zb), p4 = project(xa, 0, zb);
      if (!p1 || !p2 || !p3 || !p4) continue;
      if (p3.y < HORIZON - 6 && p4.y < HORIZON - 6) continue;
      const h = hash2(xi + 40, Math.floor(za / seg));
      const midX = xa + cellW / 2;
      const inRiver = Math.abs(midX - riverCentre(za + seg / 2)) < 40;
      const sea = G.leg === 2 && midX > 150;
      let fill;
      if (sea) fill = '#5d7d8c';
      else if (inRiver) fill = L.water;
      else fill = L.ground[Math.floor(h * L.ground.length) % L.ground.length];
      // Aerial perspective: far patches wash toward the dawn fog colour.
      poly(ctx, [p1, p2, p3, p4], fill);
      if (zi < 8) {
        ctx.strokeStyle = 'rgba(46,64,40,0.35)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.moveTo(p4.x, p4.y); ctx.lineTo(p3.x, p3.y); ctx.stroke();
      }
      // Crop rows on near field patches.
      if (zi < 6 && !inRiver && !sea) {
        ctx.strokeStyle = 'rgba(52,84,44,0.4)';
        ctx.lineWidth = Math.max(1, p1.s * 0.28);
        for (let row = 1; row <= 3; row++) {
          const t = row / 4;
          ctx.beginPath();
          ctx.moveTo(p1.x + (p4.x - p1.x) * t, p1.y + (p4.y - p1.y) * t);
          ctx.lineTo(p2.x + (p3.x - p2.x) * t, p2.y + (p3.y - p2.y) * t);
          ctx.stroke();
        }
      }
      // Terrace contour arcs and reed tufts on near patches.
      if (zi < 9 && !inRiver && !sea && h > 0.35) {
        ctx.strokeStyle = 'rgba(255,240,200,0.28)';
        ctx.lineWidth = Math.max(1, p1.s * 0.35);
        ctx.beginPath();
        ctx.moveTo(lerp(p1.x, p4.x, 0.5), lerp(p1.y, p4.y, 0.5));
        ctx.quadraticCurveTo((p1.x + p2.x) / 2, (p1.y + p2.y) / 2 + 7 * p1.s * 0.4,
          lerp(p2.x, p3.x, 0.5), lerp(p2.y, p3.y, 0.5));
        ctx.stroke();
      }
      // Trees and village roofs sprinkled deterministically.
      if (zi >= 2 && zi < 17 && h > 0.72 && !inRiver) {
        const tp = project(midX + (h - 0.8) * 120, 0, za + seg * h);
        if (tp) {
          const ts = clamp(tp.s * 3.2, 2, 17);
          ctx.fillStyle = 'rgba(38,66,44,0.9)';
          ctx.beginPath(); ctx.ellipse(tp.x, tp.y - ts * 0.7, ts * 0.62, ts, 0, 0, TAU); ctx.fill();
          ctx.fillStyle = '#5a4030'; ctx.fillRect(tp.x - 1, tp.y - ts * 0.35, 2, ts * 0.4);
        }
      }
      if (zi >= 4 && zi < 15 && h < 0.09 && !inRiver && !sea) {
        const hp = project(midX, 0, za + seg * 0.5);
        if (hp) {
          const hs = clamp(hp.s * 5.5, 3, 26);
          ctx.fillStyle = '#e8dcc4'; ctx.fillRect(hp.x - hs / 2, hp.y - hs * 0.55, hs, hs * 0.55);
          ctx.beginPath(); ctx.moveTo(hp.x - hs * 0.62, hp.y - hs * 0.55);
          ctx.lineTo(hp.x, hp.y - hs * 0.95); ctx.lineTo(hp.x + hs * 0.62, hp.y - hs * 0.55);
          ctx.closePath(); ctx.fillStyle = '#9a4a38'; ctx.fill();
          ctx.fillStyle = 'rgba(240,238,235,0.5)';
          for (let puff = 0; puff < 3; puff++) {
            const pa = (G.time * 0.24 + puff / 3 + h) % 1;
            ctx.beginPath();
            ctx.ellipse(hp.x + hs * 0.24 + pa * hs * 0.5, hp.y - hs * (0.95 + pa * 0.9),
              hs * (0.1 + pa * 0.16), hs * (0.08 + pa * 0.12), 0, 0, TAU);
            ctx.fill();
          }
        }
      }
    }
  }
  const fogGrad = cachedGrad(ctx, 'fog' + G.leg, () => {
    const gr = ctx.createLinearGradient(0, HORIZON - 10, 0, HORIZON + 190);
    gr.addColorStop(0, L.fog);
    gr.addColorStop(1, 'rgba(255,220,180,0)');
    return gr;
  });
  ctx.fillStyle = fogGrad;
  ctx.fillRect(0, HORIZON - 10, W, 200);
  drawLegIdentity(ctx, L, z0, seg);
  // Cloud shadows drifting over the fields.
  ctx.fillStyle = 'rgba(40,44,72,0.16)';
  for (let i = 0; i < 7; i++) {
    const z = G.z + 300 + ((hash2(i, 67) * 3200 + G.time * 14) % 3200);
    const p = project((hash2(i, 71) - 0.5) * 520, 0, z);
    if (p) {
      ctx.beginPath();
      ctx.ellipse(p.x, p.y, clamp(p.s * 46, 8, 150), clamp(p.s * 9, 2, 26), 0, 0, TAU);
      ctx.fill();
    }
  }
  // Sun glitter path on the river / sea.
  ctx.fillStyle = 'rgba(255,230,180,0.35)';
  for (let i = 0; i < 26; i++) {
    const z = G.z + 240 + i * 150 + hash2(i, Math.floor(G.z / 150)) * 90;
    const p = project(riverCentre(z) + (hash2(i, 5) - 0.5) * 46, 0, z);
    if (p) ctx.fillRect(p.x - p.s * 5, p.y, p.s * 10, Math.max(1, p.s * 0.5));
  }
  ctx.fillStyle = L.fog; ctx.fillRect(0, HORIZON - 26, W, 64);
}

function drawLegIdentity(ctx, L, z0, seg) {
  if (G.leg === 0) {
    // Wetland canals branching off the river + dark reed clumps.
    ctx.strokeStyle = 'rgba(120,190,200,0.75)';
    for (let zi = 2; zi < 20; zi += 3) {
      const za = z0 + zi * seg;
      const a = project(riverCentre(za), 0, za);
      const b = project(riverCentre(za) + (zi % 2 ? 190 : -190), 0, za + seg * 1.6);
      if (a && b) {
        ctx.lineWidth = clamp(a.s * 2.6, 1.5, 9);
        ctx.beginPath(); ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo((a.x + b.x) / 2, (a.y + b.y) / 2 - 8, b.x, b.y); ctx.stroke();
      }
    }
    ctx.fillStyle = 'rgba(34,64,44,0.85)';
    for (let i = 0; i < 42; i++) {
      const z = G.z + 200 + hash2(i, 41) * 2600;
      const p = project((hash2(i, 43) - 0.5) * 460, 0, z);
      if (!p) continue;
      const h = clamp(p.s * 4.4, 2, 20);
      ctx.beginPath(); ctx.ellipse(p.x, p.y - h / 2, h * 0.34, h / 2, 0, 0, TAU); ctx.fill();
    }
  } else if (G.leg === 1) {
    // Terrace contour bands sweeping across the steps.
    for (let zi = 1; zi < 22; zi++) {
      const za = z0 + zi * seg;
      const pts = [];
      for (let x = -420; x <= 420; x += 70) {
        const p = project(x, 0, za + Math.sin(x * 0.012 + zi) * 46);
        if (p) pts.push(p);
      }
      if (pts.length < 3) continue;
      ctx.strokeStyle = zi % 2 ? 'rgba(255,226,150,0.78)' : 'rgba(52,92,40,0.8)';
      ctx.lineWidth = clamp(pts[3].s * 2.0, 1.6, 8);
      ctx.beginPath();
      pts.forEach((p, i) => i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y));
      ctx.stroke();
    }
    for (let i = 0; i < 3; i++) {
      const wz = Math.floor((G.z + i * 1300) / 2100) * 2100 + 800 + i * 420;
      const wp = project(i % 2 ? 210 : -230, 0, wz);
      if (!wp || wp.dz > 3200) continue;
      const wh = clamp(wp.s * 30, 10, 104);
      ctx.strokeStyle = '#6b4a34'; ctx.lineWidth = clamp(wp.s * 1.6, 1.5, 6);
      ctx.beginPath(); ctx.moveTo(wp.x, wp.y); ctx.lineTo(wp.x, wp.y - wh); ctx.stroke();
      ctx.strokeStyle = 'rgba(245,238,220,0.92)';
      ctx.lineWidth = clamp(wp.s * 1.1, 1.2, 4.5);
      for (let blade = 0; blade < 4; blade++) {
        const a = G.time * 0.9 + blade * Math.PI / 2 + i;
        ctx.beginPath(); ctx.moveTo(wp.x, wp.y - wh);
        ctx.lineTo(wp.x + Math.cos(a) * wh * 0.52, wp.y - wh + Math.sin(a) * wh * 0.52);
        ctx.stroke();
      }
    }
  } else {
    // Storm coast: sea to the right with whitecaps, lighthouse on the point.
    const seaA = project(150, 0, G.z - 60), seaB = project(640, 0, G.z - 60);
    const seaC = project(640, 0, G.z + 4200), seaD = project(190, 0, G.z + 4200);
    if (seaA && seaB && seaC && seaD) poly(ctx, [seaA, seaB, seaC, seaD], 'rgba(74,104,128,0.92)');
    ctx.strokeStyle = 'rgba(235,245,250,0.65)';
    for (let i = 0; i < 30; i++) {
      const z = G.z + 260 + hash2(i, 53) * 3200;
      const p = project(210 + hash2(i, 59) * 330, 0, z);
      if (!p) continue;
      ctx.lineWidth = clamp(p.s * 0.8, 1, 4);
      ctx.beginPath(); ctx.moveTo(p.x - p.s * 6, p.y); ctx.lineTo(p.x + p.s * 6, p.y); ctx.stroke();
    }
    for (let i = 0; i < 4; i++) {
      const bz = Math.floor((G.z + i * 900) / 1800) * 1800 + 500 + i * 340;
      const bp = project(255 + i * 46, 0, bz);
      if (!bp || bp.dz > 3000) continue;
      const bs = clamp(bp.s * 7, 3, 30);
      ctx.fillStyle = '#e8e2d4';
      ctx.beginPath(); ctx.moveTo(bp.x, bp.y - bs * 1.5);
      ctx.lineTo(bp.x + bs * 0.8, bp.y); ctx.lineTo(bp.x, bp.y); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#7a4a34'; ctx.fillRect(bp.x - bs * 0.8, bp.y, bs * 1.7, bs * 0.32);
    }
    const lhZ = Math.floor((G.z + 1100) / 2200) * 2200 + 700;
    const lh = project(138, 0, lhZ);
    if (lh && lh.dz < 3200) {
      const lhH = clamp(lh.s * 34, 12, 120), lhW = lhH * 0.24;
      for (let band = 0; band < 4; band++) {
        ctx.fillStyle = band % 2 ? '#e8e2d4' : '#b8433a';
        ctx.fillRect(lh.x - lhW / 2, lh.y - lhH * (band + 1) / 4, lhW, lhH / 4);
      }
      ctx.fillStyle = '#2c3040';
      ctx.fillRect(lh.x - lhW * 0.62, lh.y - lhH - lhH * 0.1, lhW * 1.24, lhH * 0.1);
      const beamAng = G.time * 0.55;
      ctx.save();
      ctx.translate(lh.x, lh.y - lhH);
      ctx.rotate(Math.sin(beamAng) * 0.5);
      const beamGrad = ctx.createLinearGradient(0, 0, -lhH * 3.4, 0);
      beamGrad.addColorStop(0, 'rgba(255,240,190,0.5)');
      beamGrad.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath(); ctx.moveTo(0, 0);
      ctx.lineTo(-lhH * 3.4, -lhH * 0.34); ctx.lineTo(-lhH * 3.4, lhH * 0.34);
      ctx.closePath(); ctx.fill();
      ctx.restore();
      const beam = ctx.createRadialGradient(lh.x, lh.y - lhH, 2, lh.x, lh.y - lhH, lhH * 1.7);
      beam.addColorStop(0, 'rgba(255,240,190,0.85)');
      beam.addColorStop(1, 'rgba(255,240,190,0)');
      ctx.fillStyle = beam;
      ctx.fillRect(lh.x - lhH * 1.7, lh.y - lhH * 2.7, lhH * 3.4, lhH * 3.4);
    }
  }
}

function drawLanding(ctx, L) {
  const za = G.landingZ - 40, zb = L.length + 330;
  const corners = [project(-66, 0, za), project(66, 0, za), project(66, 0, zb), project(-66, 0, zb)];
  if (corners.every((p) => !p)) return;
  // Organic pond edge: wavy banks instead of a straight runway rectangle.
  const bank = [];
  for (let i = 0; i <= 10; i++) {
    const z = za + (zb - za) * i / 10;
    const p = project(-66 + Math.sin(i * 1.7) * 9, 0, z);
    if (p) bank.push(p);
  }
  for (let i = 10; i >= 0; i--) {
    const z = za + (zb - za) * i / 10;
    const p = project(66 + Math.cos(i * 1.9) * 9, 0, z);
    if (p) bank.push(p);
  }
  if (bank.length > 8) poly(ctx, bank, 'rgba(28,132,178,0.95)');
  else if (corners.every((p) => p)) poly(ctx, corners, 'rgba(28,132,178,0.95)');
  // Ripples on the landing water.
  ctx.strokeStyle = 'rgba(220,245,255,0.55)';
  for (let i = 0; i < 9; i++) {
    const rp = project((hash2(i, 83) - 0.5) * 84, 0, za + 80 + i * 58);
    if (!rp) continue;
    ctx.lineWidth = clamp(rp.s * 0.8, 1, 3.5);
    ctx.beginPath();
    ctx.ellipse(rp.x, rp.y, clamp(rp.s * 13, 4, 42), clamp(rp.s * 3.4, 1.5, 11), 0, 0, TAU);
    ctx.stroke();
  }
  // Centreline dashes and lit buoys down both edges.
  for (let z = za; z < zb; z += 90) {
    const a = project(0, 0, z), b = project(0, 0, z + 44);
    if (a && b) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = clamp(a.s * 0.9, 1, 6);
      ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
    }
    for (const bx of [-66, 66]) {
      const p = project(bx, 0, z);
      if (!p) continue;
      const r = clamp(p.s * 2.1, 1.6, 11);
      const pulse = 0.65 + 0.35 * Math.sin(G.time * 4 + z * 0.05);
      ctx.beginPath(); ctx.arc(p.x, p.y - r * 0.4, r, 0, TAU);
      ctx.fillStyle = 'rgba(255,196,64,' + pulse.toFixed(2) + ')'; ctx.fill();
      ctx.beginPath(); ctx.arc(p.x, p.y - r * 0.4, r * 0.45, 0, TAU);
      ctx.fillStyle = '#fff6da'; ctx.fill();
    }
  }
  const sTarget = project(0, 0, za + 430);
  if (sTarget && G.z > G.landingZ - 2400) {
    ctx.beginPath();
    ctx.ellipse(sTarget.x, sTarget.y, 42 * sTarget.s, 14 * sTarget.s, 0, 0, TAU);
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.lineWidth = clamp(sTarget.s * 1.6, 2, 8); ctx.stroke();
    ctx.font = '700 ' + clamp(sTarget.s * 13, 14, 44) + 'px Georgia, serif';
    ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
    ctx.fillText('S', sTarget.x, sTarget.y + clamp(sTarget.s * 4.5, 5, 15));
  }
}

function drawThermals(ctx) {
  // Only the nearest thermal in label range gets a name pill.
  let labelIdx = -1, labelDz = 1e9;
  G.thermals.forEach((t, i) => {
    const dz = t.z - (G.z - CAM_BACK);
    if (dz > 700 && dz < 1700 && dz < labelDz) { labelDz = dz; labelIdx = i; }
  });
  for (const t of G.thermals) {
    const base = project(t.x, 0, t.z);
    if (!base || base.dz > 3400) continue;
    const active = G.inThermal === G.thermals.indexOf(t);
    const topY = project(t.x, t.top, t.z);
    if (!topY) continue;
    const rBase = t.radius * base.s * 0.5, rTop = t.radius * topY.s * 0.62;
    // Rising spiral: stacked arcs climbing the column, brighter when ridden.
    // A soft warm column behind the arcs so the thermal reads at thumbnail size.
    if (base.dz < 2600) {
      ctx.fillStyle = active ? 'rgba(255,160,140,0.13)' : 'rgba(255,170,150,0.07)';
      ctx.beginPath();
      ctx.ellipse(base.x, (base.y + topY.y) / 2, rBase * 0.62,
        Math.abs(base.y - topY.y) / 2, 0, 0, TAU);
      ctx.fill();
    }
    for (let i = 0; i < 9; i++) {
      const ph = (G.time * 0.55 + t.seed + i / 9) % 1;
      const y = lerp(base.y, topY.y, ph);
      const r = lerp(rBase, rTop, ph) * (0.72 + 0.28 * Math.sin(ph * Math.PI));
      const a = (active ? 0.85 : 0.55) * Math.sin(ph * Math.PI);
      ctx.beginPath();
      ctx.ellipse(base.x + Math.sin(ph * 9 + t.seed) * r * 0.16, y, r, r * 0.24,
        0, Math.PI * (0.08 + ph * 0.5), Math.PI * (1.25 + ph * 0.5));
      ctx.strokeStyle = 'rgba(255,196,168,' + a.toFixed(2) + ')';
      ctx.lineWidth = clamp(base.s * (active ? 2.4 : 1.7), 1.4, 7);
      ctx.stroke();
    }
    // Label the nearest thermal so the system is named in frame.
    if (G.thermals.indexOf(t) === labelIdx && G.phase !== 'title' && topY.y > 104) {
      ctx.font = '700 15px Georgia, serif'; ctx.textAlign = 'center';
      const tw = ctx.measureText('THERMAL').width + 20;
      ctx.fillStyle = 'rgba(18,16,38,0.72)';
      const lx = clamp(base.x - rBase * 0.7, 150, W - 150);
      ctx.beginPath(); ctx.roundRect(lx - tw / 2, topY.y - 30, tw, 24, 12); ctx.fill();
      ctx.strokeStyle = 'rgba(255,170,150,0.9)'; ctx.lineWidth = 1.4; ctx.stroke();
      ctx.fillStyle = '#ffd9c8'; ctx.fillText('THERMAL', lx, topY.y - 14);
    }
    // Two small birds circling inside the rising column.
    if (base.dz < 2200) {
      for (let b = 0; b < 2; b++) {
        const a = G.time * 1.7 + t.seed * 3 + b * Math.PI;
        const bx = base.x + Math.cos(a) * rBase * 0.55;
        const by = lerp(base.y, topY.y, 0.42 + b * 0.24) + Math.sin(a) * 7;
        drawBird(ctx, bx, by, clamp(base.s * 9, 12, 44), G.flapPhase + b * 2.1,
          Math.cos(a) * 0.4, { juvenile: b === 1 });
      }
    }
    // Warm-water shimmer disc at the foot.
    ctx.beginPath(); ctx.ellipse(base.x, base.y, rBase, rBase * 0.2, 0, 0, TAU);
    ctx.fillStyle = 'rgba(255,190,140,0.30)'; ctx.fill();
  }
}

function drawRings(ctx) {
  const next = nextRing();
  const sorted = [...G.rings].sort((a, b) => b.z - a.z);
  for (const r of sorted) {
    if (r.hit || r.missed) continue;
    const p = project(r.x, r.y, r.z);
    if (!p || p.dz > 3600 || p.dz < 60) continue;
    const rad = r.radius * p.s;
    if (rad < 7) continue;
    const kind = RING_KINDS[r.kind];
    const isNext = r === next;
    // Halo, torus body, inner rim light. Violet/teal gates glow as hard
    // as the gold ring so the requirement reads at thumbnail size.
    ctx.beginPath(); ctx.arc(p.x, p.y, rad * 1.16, 0, TAU);
    ctx.strokeStyle = kind.color + (isNext ? '66' : '2a'); ctx.lineWidth = rad * (isNext ? 0.36 : 0.16); ctx.stroke();
    if (isNext) {
      ctx.beginPath(); ctx.arc(p.x, p.y, rad * 0.86, 0, TAU);
      ctx.strokeStyle = kind.color + '55'; ctx.lineWidth = rad * 0.1; ctx.stroke();
    }
    const grad = ctx.createLinearGradient(p.x - rad, p.y - rad, p.x + rad, p.y + rad);
    grad.addColorStop(0, '#fff6da'); grad.addColorStop(0.45, kind.color);
    grad.addColorStop(1, '#8a5a20');
    ctx.beginPath(); ctx.arc(p.x, p.y, rad, 0, TAU);
    ctx.globalAlpha = isNext ? 1 : 0.55;
    ctx.strokeStyle = grad; ctx.lineWidth = clamp(rad * (isNext ? 0.17 : 0.1), 2, 17); ctx.stroke();
    ctx.globalAlpha = 1;
    // Requirement pill, offset above-left so it never sits on the leader.
    if (isNext && p.dz < 1900 && G.phase !== 'title') {
      let label = kind.label;
      if (r.kind === 'form') label = FORMATIONS[r.formReq].name + ' GATE';
      if (r.kind === 'speed') label = 'SPEED ' + r.speedReq + ' KT+';
      
      ctx.font = '700 ' + clamp(rad * 0.24, 11, 21) + 'px Georgia, serif';
      const tw = ctx.measureText(label).width + 20;
      const px = clamp(p.x - rad * 0.55, 90, W - 90), py = p.y - rad - 34;
      ctx.fillStyle = 'rgba(18,16,38,0.78)';
      ctx.beginPath(); ctx.roundRect(px - tw / 2, py - 15, tw, 28, 14); ctx.fill();
      ctx.strokeStyle = kind.color; ctx.lineWidth = 1.6; ctx.stroke();
      ctx.fillStyle = '#fff3da'; ctx.textAlign = 'center';
      ctx.fillText(label, px, py + 5);
    }
  }
}


// Lead stork, rear-three-quarter chase pose: body axis diagonal toward
// the ring (head upper-right, tail lower-left), wings swept perpendicular
// to the body, legs trailing behind. Drawn separately from followers so
// the hero reads as flying forward, never upright facing the camera.
function drawLeadBird(ctx, x, y, span, flap, bank, opts = {}) {
  const body = '#fdf8ec', shade = '#e3d3b8', flight = '#23202e', accent = '#e8762c';
  ctx.save(); ctx.translate(x, y); ctx.rotate(bank * 0.55 - 0.17); // nose toward cruise
  const u = span / 100; // unit
  const lift = Math.sin(flap) * 13 * u;
  // Far wing (upper-left): white coverts, black flight feathers.
  ctx.beginPath();
  ctx.moveTo(-2 * u, -6 * u);
  ctx.quadraticCurveTo(-26 * u, -20 * u - lift, -52 * u, -26 * u - lift);
  ctx.quadraticCurveTo(-34 * u, -8 * u - lift * 0.5, -4 * u, 4 * u);
  ctx.closePath(); ctx.fillStyle = shade; ctx.fill();
  ctx.beginPath();
  ctx.moveTo(-30 * u, -17 * u - lift * 0.8);
  ctx.quadraticCurveTo(-44 * u, -24 * u - lift, -52 * u, -26 * u - lift);
  ctx.quadraticCurveTo(-42 * u, -13 * u - lift * 0.6, -28 * u, -6 * u - lift * 0.4);
  ctx.closePath(); ctx.fillStyle = flight; ctx.fill();
  // Tail fan at lower-left, behind the body.
  ctx.beginPath();
  ctx.moveTo(-12 * u, 14 * u);
  ctx.lineTo(-30 * u, 30 * u);
  ctx.quadraticCurveTo(-16 * u, 36 * u, -2 * u, 26 * u);
  ctx.closePath(); ctx.fillStyle = flight; ctx.fill();
  ctx.strokeStyle = 'rgba(255,240,220,0.4)'; ctx.lineWidth = Math.max(0.8, 0.5 * u);
  for (let f = 0; f < 4; f++) {
    ctx.beginPath(); ctx.moveTo((-10 + f * 2) * u, 16 * u);
    ctx.lineTo((-27 + f * 7) * u, 31 * u); ctx.stroke();
  }
  // Trailing legs along the body axis (longer, feet down, on approach).
  const legExt = opts.feet > 1 ? 1.5 : 1;
  ctx.strokeStyle = accent; ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1.6, 1.5 * u);
  for (const off of [-3, 3]) {
    ctx.beginPath();
    ctx.moveTo((-8 + off) * u, 18 * u);
    ctx.lineTo((-27 + off) * u * legExt, 30 * u * legExt);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo((-27 + off) * u * legExt, 30 * u * legExt);
    ctx.lineTo((-21 + off) * u * legExt, 34 * u * legExt);
    ctx.stroke();
  }
  // Body: tapered, diagonal from tail (lower-left) to chest (upper-right).
  const bg = ctx.createLinearGradient(-14 * u, 20 * u, 20 * u, -18 * u);
  bg.addColorStop(0, shade); bg.addColorStop(0.45, body); bg.addColorStop(1, '#fffdf4');
  ctx.beginPath();
  ctx.moveTo(-16 * u, 20 * u);
  ctx.quadraticCurveTo(-14 * u, -2 * u, 6 * u, -16 * u);
  ctx.quadraticCurveTo(20 * u, -24 * u, 24 * u, -14 * u);
  ctx.quadraticCurveTo(18 * u, 6 * u, -2 * u, 20 * u);
  ctx.quadraticCurveTo(-10 * u, 26 * u, -16 * u, 20 * u);
  ctx.closePath(); ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,60,0.4)'; ctx.lineWidth = Math.max(0.8, 0.5 * u); ctx.stroke();
  // Near wing (lower-right), swept back with black tip and finger feathers.
  ctx.beginPath();
  ctx.moveTo(2 * u, -4 * u);
  ctx.quadraticCurveTo(28 * u, 2 * u - lift * 0.6, 50 * u, 16 * u - lift);
  ctx.quadraticCurveTo(30 * u, 18 * u - lift * 0.4, 0, 12 * u);
  ctx.closePath(); ctx.fillStyle = body; ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,60,0.35)'; ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(28 * u, 4 * u - lift * 0.7);
  ctx.quadraticCurveTo(42 * u, 10 * u - lift, 50 * u, 16 * u - lift);
  ctx.quadraticCurveTo(38 * u, 19 * u - lift * 0.5, 26 * u, 13 * u - lift * 0.4);
  ctx.closePath(); ctx.fillStyle = flight; ctx.fill();
  ctx.strokeStyle = flight; ctx.lineCap = 'round';
  for (let f = 0; f < 4; f++) {
    ctx.lineWidth = Math.max(1.6, 1.7 * u);
    ctx.beginPath();
    ctx.moveTo((40 + f * 2.5) * u, (11 + f * 1.6) * u - lift);
    ctx.lineTo((52 + f * 1.5) * u, (17 + f * 2.2) * u - lift);
    ctx.stroke();
  }
  // Covert scallops on the near wing.
  ctx.strokeStyle = 'rgba(150,118,84,0.4)'; ctx.lineWidth = Math.max(0.8, 0.5 * u);
  for (let row = 0; row < 3; row++) {
    ctx.beginPath();
    ctx.moveTo((4 + row * 3) * u, (0 + row * 4) * u);
    ctx.quadraticCurveTo(22 * u, (4 + row * 4) * u - lift * 0.5, 38 * u, (10 + row * 3) * u - lift * 0.8);
    ctx.stroke();
  }
  // Neck and head ahead of the chest, beak pointing forward (upper-right).
  ctx.strokeStyle = body; ctx.lineCap = 'round'; ctx.lineWidth = 6.5 * u;
  ctx.beginPath(); ctx.moveTo(16 * u, -16 * u);
  ctx.quadraticCurveTo(26 * u, -24 * u, 32 * u, -29 * u); ctx.stroke();
  ctx.beginPath(); ctx.ellipse(34 * u, -31 * u, 5.5 * u, 4.6 * u, -0.6, 0, TAU);
  ctx.fillStyle = body; ctx.fill();
  ctx.beginPath(); // long orange beak, forward
  ctx.moveTo(37 * u, -35 * u); ctx.lineTo(41 * u, -31 * u); ctx.lineTo(56 * u, -40 * u);
  ctx.closePath(); ctx.fillStyle = accent; ctx.fill();
  ctx.strokeStyle = flight; ctx.lineWidth = Math.max(1.4, 1.3 * u);
  ctx.beginPath(); ctx.moveTo(38 * u, -33 * u);
  ctx.quadraticCurveTo(33 * u, -30 * u, 30 * u, -26 * u); ctx.stroke();
  ctx.fillStyle = '#1d1a26';
  ctx.beginPath(); ctx.arc(35 * u, -32 * u, 1.1 * u, 0, TAU); ctx.fill();
  // Dawn rim light along the back.
  ctx.strokeStyle = 'rgba(255,190,110,0.85)'; ctx.lineWidth = Math.max(1, 1.1 * u);
  ctx.beginPath(); ctx.moveTo(-12 * u, 14 * u);
  ctx.quadraticCurveTo(-8 * u, -6 * u, 10 * u, -19 * u); ctx.stroke();
  ctx.restore();
}

// One bird, chase view from behind and slightly above: broad wings with
// separated black flight feathers, white body, long neck, head and orange
// beak ahead, tail fan and trailing legs behind. span = wingtip to wingtip.
export function drawBird(ctx, x, y, span, flap, bank, opts = {}) {
  if (opts.lead) { drawLeadBird(ctx, x, y, span, flap, bank, opts); return; }
  if (span < 96 && !opts.lead && !opts.detail) {
    const bodyC = opts.rival ? '#d8c9b8' : opts.juvenile ? '#e9dcc4' : '#fdf8ec';
    const flightC = opts.rival ? '#2e3548' : '#23202e';
    ctx.save(); ctx.translate(x, y); ctx.rotate(bank);
    const lift = Math.sin(flap) * span * 0.22, half = span / 2;
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(0, -span * 0.04);
      ctx.quadraticCurveTo(sgn * half * 0.55, -lift * 0.5 - span * 0.06, sgn * half, -lift - span * 0.05);
      ctx.quadraticCurveTo(sgn * half * 0.62, -lift * 0.35 + span * 0.13, 0, span * 0.1);
      ctx.closePath(); ctx.fillStyle = bodyC; ctx.fill();
      ctx.beginPath();
      ctx.moveTo(sgn * half * 0.6, -lift * 0.55);
      ctx.lineTo(sgn * half, -lift - span * 0.05);
      ctx.lineTo(sgn * half * 0.78, -lift + span * 0.1);
      ctx.closePath(); ctx.fillStyle = flightC; ctx.fill();
    }
    ctx.beginPath();
    ctx.moveTo(-span * 0.13, span * 0.12);
    ctx.quadraticCurveTo(0, span * 0.34, span * 0.13, span * 0.12);
    ctx.lineTo(span * 0.05, span * 0.1); ctx.lineTo(-span * 0.05, span * 0.1);
    ctx.closePath();
    ctx.fillStyle = flightC; ctx.fill();
    if (span > 42) { ctx.strokeStyle = 'rgba(35,28,48,0.35)'; ctx.lineWidth = 1; ctx.stroke(); }
    ctx.beginPath();
    ctx.ellipse(0, 0, span * 0.075, span * 0.19, 0, 0, TAU);
    ctx.fillStyle = bodyC; ctx.fill();
    ctx.strokeStyle = bodyC; ctx.lineCap = 'round';
    ctx.lineWidth = span * 0.055;
    ctx.beginPath(); ctx.moveTo(0, -span * 0.14);
    ctx.quadraticCurveTo(span * 0.03, -span * 0.24, span * 0.015, -span * 0.31);
    ctx.stroke();
    ctx.beginPath(); ctx.arc(span * 0.015, -span * 0.33, span * 0.052, 0, TAU);
    ctx.fillStyle = bodyC; ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-span * 0.005, -span * 0.36); ctx.lineTo(span * 0.035, -span * 0.36);
    ctx.lineTo(span * 0.024, -span * 0.55); ctx.closePath();
    ctx.fillStyle = opts.rival ? '#c96a2e' : '#e8762c'; ctx.fill();
    ctx.restore();
    return;
  }
  const lead = !!opts.lead, rival = !!opts.rival;
  const body = rival ? '#cbb59c' : opts.juvenile ? '#e9dcc4' : '#fdf8ec';
  const shade = rival ? '#a68a6d' : opts.juvenile ? '#c9b18c' : '#e3d3b8';
  const flight = rival ? '#3c4356' : '#23202e';
  const accent = rival ? '#c96a2e' : '#e8762c';
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(bank);
  const half = span / 2;
  const lift = Math.sin(flap) * span * (lead ? 0.20 : 0.24); // wingtip travel
  const shoulderY = -span * 0.05;
  for (const sgn of [-1, 1]) {
    const tipX = sgn * half, tipY = shoulderY - lift - span * 0.06;
    const midX = sgn * half * 0.55, midY = shoulderY - lift * 0.45 + span * 0.015;
    // Inner wing (white coverts).
    ctx.beginPath();
    ctx.moveTo(sgn * span * 0.045, shoulderY - span * 0.045);
    ctx.quadraticCurveTo(midX, midY - span * 0.075, sgn * half * 0.74, tipY + span * 0.02);
    ctx.quadraticCurveTo(midX, midY + span * 0.085, sgn * span * 0.05, shoulderY + span * 0.075);
    ctx.closePath(); ctx.fillStyle = body; ctx.fill();
    ctx.strokeStyle = 'rgba(120,90,60,0.35)'; ctx.lineWidth = Math.max(0.7, span * 0.004);
    ctx.stroke();
    // Outer wing: black flight feathers, fanned fingers at the tip.
    ctx.beginPath();
    ctx.moveTo(sgn * half * 0.62, midY - span * 0.045);
    ctx.quadraticCurveTo(sgn * half * 0.86, tipY - span * 0.03, tipX, tipY);
    ctx.quadraticCurveTo(sgn * half * 0.84, tipY + span * 0.075, sgn * half * 0.64, midY + span * 0.07);
    ctx.closePath(); ctx.fillStyle = flight; ctx.fill();
    if (span > 88) {
      ctx.strokeStyle = flight; ctx.lineCap = 'round';
      for (let f = 0; f < 4; f++) {
        const fx = sgn * half * (0.86 + f * 0.045);
        const fy = tipY + span * (0.012 + f * 0.028);
        ctx.lineWidth = Math.max(1.4, span * 0.016);
        ctx.beginPath(); ctx.moveTo(fx - sgn * span * 0.07, fy - span * 0.02);
        ctx.lineTo(fx + sgn * span * 0.055, fy + span * 0.035); ctx.stroke();
      }
      // Covert rows: scalloped arcs across the inner wing.
      ctx.strokeStyle = 'rgba(150,118,84,0.38)';
      ctx.lineWidth = Math.max(0.7, span * 0.004);
      for (let row = 0; row < 3; row++) {
        ctx.beginPath();
        ctx.moveTo(sgn * span * 0.07, shoulderY - span * 0.01 + row * span * 0.028);
        ctx.quadraticCurveTo(sgn * half * 0.4, midY + span * (0.005 + row * 0.03),
          sgn * half * 0.7, tipY + span * (0.045 + row * 0.026));
        ctx.stroke();
      }
      // Feather separation lines on the inner wing.
      ctx.strokeStyle = 'rgba(140,110,80,0.4)'; ctx.lineWidth = Math.max(0.7, span * 0.004);
      for (let f = 1; f <= 3; f++) {
        ctx.beginPath();
        ctx.moveTo(sgn * span * 0.09, shoulderY + span * 0.02);
        ctx.quadraticCurveTo(sgn * half * 0.34 * f / 2, midY + span * 0.03,
          sgn * half * (0.3 + f * 0.15), midY + span * (0.045 + f * 0.012));
        ctx.stroke();
      }
    }
    // Dawn rim light along the leading edge.
    ctx.beginPath();
    ctx.moveTo(sgn * span * 0.05, shoulderY - span * 0.045);
    ctx.quadraticCurveTo(midX, midY - span * 0.08, tipX, tipY);
    ctx.strokeStyle = rival ? 'rgba(200,210,230,0.5)' : 'rgba(255,190,110,0.85)';
    ctx.lineWidth = Math.max(1, span * 0.009); ctx.stroke();
  }
  // Tail fan behind the body.
  ctx.beginPath();
  ctx.moveTo(-span * 0.055, span * 0.13);
  ctx.lineTo(-span * 0.115, span * 0.27);
  ctx.quadraticCurveTo(0, span * 0.315, span * 0.115, span * 0.27);
  ctx.lineTo(span * 0.055, span * 0.13);
  ctx.closePath(); ctx.fillStyle = flight; ctx.fill();
  if (span > 88) {
    ctx.strokeStyle = 'rgba(255,240,220,0.35)'; ctx.lineWidth = Math.max(0.7, span * 0.004);
    for (let f = -2; f <= 2; f++) {
      ctx.beginPath(); ctx.moveTo(f * span * 0.02, span * 0.15);
      ctx.lineTo(f * span * 0.045, span * 0.285); ctx.stroke();
    }
  }
  // Body: tapered teardrop, chest toward the top of frame (away from us).
  const bg = cachedGrad(ctx, 'body' + body + Math.round(span / 24), () => {
    const gr = ctx.createLinearGradient(-span * 0.09, 0, span * 0.09, 0);
    gr.addColorStop(0, shade); gr.addColorStop(0.42, body); gr.addColorStop(1, shade);
    return gr;
  });
  ctx.beginPath();
  ctx.moveTo(0, -span * 0.21);
  ctx.quadraticCurveTo(span * 0.095, -span * 0.1, span * 0.075, span * 0.06);
  ctx.quadraticCurveTo(span * 0.05, span * 0.17, 0, span * 0.19);
  ctx.quadraticCurveTo(-span * 0.05, span * 0.17, -span * 0.075, span * 0.06);
  ctx.quadraticCurveTo(-span * 0.095, -span * 0.1, 0, -span * 0.21);
  ctx.closePath(); ctx.fillStyle = bg; ctx.fill();
  ctx.strokeStyle = 'rgba(120,90,60,0.4)'; ctx.lineWidth = Math.max(0.7, span * 0.004);
  ctx.stroke();
  // Neck rising ahead, head, long orange beak pointing away-up.
  ctx.strokeStyle = body; ctx.lineCap = 'round';
  ctx.lineWidth = span * 0.052;
  ctx.beginPath(); ctx.moveTo(0, -span * 0.16);
  ctx.quadraticCurveTo(span * 0.03, -span * 0.25, span * 0.035, -span * (lead ? 0.29 : 0.335));
  ctx.stroke();
  ctx.strokeStyle = 'rgba(255,190,110,0.7)'; ctx.lineWidth = Math.max(1, span * 0.01);
  ctx.beginPath(); ctx.moveTo(span * 0.032, -span * 0.18);
  ctx.quadraticCurveTo(span * 0.045, -span * 0.27, span * 0.038, -span * 0.33);
  ctx.stroke();
  const headY = -span * (lead ? 0.315 : 0.36);
  ctx.beginPath(); ctx.ellipse(span * 0.012, headY, span * 0.045, span * 0.058, 0, 0, TAU);
  ctx.fillStyle = body; ctx.fill();
  ctx.beginPath(); // beak
  ctx.moveTo(span * 0.0, headY - span * 0.035);
  ctx.lineTo(span * 0.028, headY - span * 0.035);
  ctx.lineTo(span * 0.045, headY - span * (lead ? 0.13 : 0.21));
  ctx.closePath(); ctx.fillStyle = accent; ctx.fill();
  if (span > 90) { // black eye-stripe from beak through the eye, stork marking
    ctx.strokeStyle = flight; ctx.lineWidth = Math.max(1.4, span * 0.012);
    ctx.lineCap = 'round';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(span * 0.014 + sgn * span * 0.012, headY - span * 0.05);
      ctx.quadraticCurveTo(span * 0.012 + sgn * span * 0.04, headY - span * 0.015,
        span * 0.012 + sgn * span * 0.046, headY + span * 0.03);
      ctx.stroke();
    }
    // eyes, either side of the head
    ctx.fillStyle = '#1d1a26';
    for (const sgn of [-1, 1]) {
      ctx.beginPath();
      ctx.arc(span * 0.012 + sgn * span * 0.034, headY - span * 0.012, span * 0.009, 0, TAU);
      ctx.fill();
    }
    // Trailing orange legs with feet, stork-style.
    ctx.strokeStyle = accent; ctx.lineWidth = Math.max(1.4, span * 0.011);
    for (const sgn of [-1, 1]) {
      const legLen = span * 0.34 * (opts.feet || 1) * (lead && !(opts.feet > 1) ? 0.52 : 1);
      ctx.beginPath(); ctx.moveTo(sgn * span * 0.028, span * 0.16);
      ctx.lineTo(sgn * span * 0.045, legLen); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(sgn * span * 0.045, legLen);
      ctx.lineTo(sgn * span * 0.075, legLen + span * 0.035); ctx.stroke();
    }
  }
  ctx.restore();
}

// Screen-space slot for follower i in a formation, around the leader.
function slotScreen(formIdx, i, lead) {
  const [dx, dy, dz] = formationSlot(formIdx, i);
  const rank = Math.ceil(i / 2);
  let sx, sy, span;
  if (formIdx === 0) { // V: leader high at the point, arms drooping down-out
    sx = lead.x + dx * 6.15; sy = lead.y - 132 + rank * 5.6 - dy * 2;
    span = 53 + rank * 2.1;
  } else if (formIdx === 1) { // ARROW: elongated spear trailing lower-left
    const row = Math.floor((i - 1) / 4);
    sx = lead.x + dx * (4.2 + row * 2.4) - row * 17;
    sy = lead.y - 30 + row * 25 - dy * 3;
    span = 48 + row * 2.6;
  } else if (formIdx === 2) { // BALL: dense golden-angle murmuration disc
    const a = i * 2.39996, rr = 26 + (i / 40) * 118;
    sx = lead.x + Math.cos(a) * rr * 1.3;
    sy = lead.y - 26 + Math.sin(a) * rr * 0.68;
    span = 40 + (i / 40) * 22 + Math.max(0, Math.sin(a)) * 10;
  } else { // RIBBON: tall sine wave wider than the leader's wingspan
    const ph = (i - 1) / 39;
    sx = lead.x + (ph - 0.5) * 920;
    sy = lead.y - 104 + Math.sin(ph * Math.PI * 3) * 74 + ph * 44;
    span = 48 + Math.sin(ph * Math.PI) * 16;
  }
  return { x: sx, y: sy + Math.sin(G.flapPhase * 0.9 + i * 1.31) * 3.2, span, dz };
}

function drawFlock(ctx) {
  const lead = leadPos();
  const t = G.morphT, ease = t * t * (3 - 2 * t);
  const birds = [];
  for (let i = 1; i < G.birds; i++) {
    const a = slotScreen(G.formFrom, i, lead);
    const b = slotScreen(G.form, i, lead);
    const cs = camScale();
    birds.push({
      x: lead.x + (lerp(a.x, b.x, ease) - lead.x) * cs + clamp(G.vx, -40, 40) * 0.35,
      y: lead.y + (lerp(a.y, b.y, ease) - lead.y) * cs,
      span: lerp(a.span, b.span, ease) * cs, i,
    });
  }
  // Soft shadow of the whole flock on the water/fields below.
  const cs = camScale();
  ctx.fillStyle = 'rgba(24,28,48,0.30)';
  for (const sgn of [-1, 1]) {
    ctx.beginPath();
    ctx.ellipse(lead.x + (sgn * 235 + 34) * cs, lead.y + 178 * cs,
      (250 + FORMATIONS[G.form].spread * 60) * cs, 24 * cs, sgn * -0.06, 0, TAU);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(lead.x + 30 * cs, lead.y + 196 * cs, 190 * cs, 20 * cs, 0, 0, TAU);
  ctx.fill();
  // Followers first (smallest last drawn nearest), leader hero on top.
  if (G.morphT < 1) {
    ctx.globalAlpha = (1 - G.morphT) * 0.4;
    for (let i = 1; i < G.birds; i += 2) {
      const a = slotScreen(G.formFrom, i, lead);
      drawBird(ctx, lead.x + (a.x - lead.x) * cs, lead.y + (a.y - lead.y) * cs,
        a.span * cs, G.flapPhase + i * 0.62, G.bank * 0.72);
    }
    ctx.globalAlpha = 1;
  }
  birds.sort((p, q) => p.span - q.span);
  for (const b of birds) {
    if (b.x < -70 || b.x > W + 70 || b.y > H + 50) continue;
    drawBird(ctx, b.x, b.y, b.span, G.flapPhase + b.i * 0.62,
      G.bank * 0.72 + Math.sin(b.i * 2.1) * 0.05, { juvenile: b.i % 5 === 3 });
  }
  const leadSpan = (G.phase === 'title' ? 400 : 268) * camScale();
  drawBird(ctx, lead.x, lead.y, leadSpan, G.flapPhase, G.bank,
    { lead: true, feet: G.z > G.landingZ - 1100 ? 1.45 : 1 });
}

function drawRival(ctx) {
  // Tan rival flock crossing high, deterministic pace.
  const prog = (G.z / leg().length * 1.08 + 0.03) % 1.3;
  const cx = -260 + prog * (W + 520);
  const cy = 148 + Math.sin(G.time * 0.7) * 18;
  if (cx < -320 || cx > W + 320) return;
  const ribbonMix = Math.min(1, Math.max(0, (G.z / leg().length - 0.45) * 3));
  ctx.globalAlpha = 0.72;
  for (let i = 0; i < 17; i++) {
    const side = i % 2 === 0 ? 1 : -1, rank = Math.ceil(i / 2);
    const vx = i === 0 ? cx : cx + side * rank * 34;
    const vy = i === 0 ? cy : cy + rank * 13;
    const ph = i / 16;
    const rx = cx + (ph - 0.5) * 520;
    const ry = cy + Math.sin(ph * Math.PI * 2.4) * 30 + ph * 26;
    const bx = vx + (rx - vx) * ribbonMix;
    const by = vy + (ry - vy) * ribbonMix;
    drawBird(ctx, bx, by, i === 0 ? 48 : 31 + rank * 1.1,
      G.flapPhase * 1.08 + i * 0.7, 0.1, { rival: true });
  }
  ctx.globalAlpha = 1;
  // Name the rival in frame: it is a racing flock, not scenery.
  if (G.phase !== 'title' && cx > 120 && cx < W - 120) {
    ctx.font = '700 12px Georgia, serif'; ctx.textAlign = 'center';
    const label = 'RIVAL FLOCK ' + G.rivalRings;
    const tw = ctx.measureText(label).width + 18;
    const ly = Math.abs(cx - W / 2) < 300 ? cy + 52 : cy - 58;
    ctx.fillStyle = 'rgba(18,16,38,0.66)';
    ctx.beginPath(); ctx.roundRect(cx - tw / 2, ly, tw, 23, 11); ctx.fill();
    ctx.strokeStyle = 'rgba(216,201,184,0.8)'; ctx.lineWidth = 1.2; ctx.stroke();
    ctx.fillStyle = '#e8dcc8'; ctx.fillText(label, cx, ly + 16);
  }
}

function drawRain(ctx) {
  if (!leg().rain) return;
  // Dark rain-cell curtains ahead, then screen streaks when inside one.
  for (const c of G.rainCells) {
    const p = project(c.x, 150, c.z);
    if (!p || p.dz > 2600 || p.dz < 80) continue;
    const w = c.radius * p.s * 1.5;
    const grad = ctx.createLinearGradient(0, p.y - 90, 0, p.y + 260);
    grad.addColorStop(0, 'rgba(52,62,84,0.55)');
    grad.addColorStop(1, 'rgba(52,62,84,0.05)');
    ctx.fillStyle = grad;
    ctx.fillRect(p.x - w / 2, p.y - 90, w, 350);
  }
  if (G.rainNow && !REDUCED_MOTION) {
    ctx.strokeStyle = 'rgba(200,220,245,0.5)'; ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 90; i++) {
      const rx = (hash2(i, Math.floor(G.time * 9)) * W + G.time * 260) % W;
      const ry = (hash2(i, 31) * H + G.time * 640) % H;
      ctx.moveTo(rx, ry); ctx.lineTo(rx - 7, ry + 24);
    }
    ctx.stroke();
  }
}

function drawParticles(ctx) {
  const colors = { gold: '#ffd34d', pink: '#ff8fab', feather: '#fdf8ec', splash: '#bfe8f5' };
  for (const pt of G.particles) {
    const p = project(pt.x, pt.y, pt.z);
    if (!p) continue;
    const r = clamp(p.s * (pt.kind === 'feather' ? 1.5 : 1.05), 1.2, 7);
    ctx.globalAlpha = clamp(pt.life, 0, 1);
    ctx.fillStyle = colors[pt.kind] || '#ffffff';
    if (pt.kind === 'feather') {
      ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 1.7, r * 0.55, pt.life * 3, 0, TAU); ctx.fill();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawSpeedLines(ctx) {
  const kt = G.speed * 1.944;
  if (kt < 60 || G.phase !== 'fly' || REDUCED_MOTION) return;
  ctx.strokeStyle = 'rgba(255,246,230,' + clamp((kt - 60) / 90, 0.08, 0.34).toFixed(2) + ')';
  ctx.lineWidth = 2.2; ctx.lineCap = 'round';
  ctx.beginPath();
  for (let i = 0; i < 26; i++) {
    const side = i % 2 ? 1 : -1;
    const y = 90 + hash2(i, Math.floor(G.time * 7)) * 520;
    const x = side > 0 ? W - hash2(i, 7) * 240 : hash2(i, 7) * 240;
    ctx.moveTo(x, y); ctx.lineTo(x + side * (46 + hash2(i, 9) * 70), y + 5);
  }
  ctx.stroke();
}

export function renderWorld(ctx) {
  const L = leg();
  drawSky(ctx, L);
  drawTerrain(ctx, L);
  const haze = cachedGrad(ctx, 'haze' + G.leg, () => {
    const gr = ctx.createLinearGradient(0, HORIZON - 6, 0, HORIZON + 190);
    gr.addColorStop(0, 'rgba(255,214,170,0.34)');
    gr.addColorStop(1, 'rgba(255,214,170,0)');
    return gr;
  });
  ctx.fillStyle = haze;
  ctx.fillRect(0, HORIZON - 6, W, 196);
  drawLanding(ctx, L);
  drawThermals(ctx);
  drawRings(ctx);
  // Trajectory cue: dotted line from the lead bird to the next ring, so
  // every frame reads as threading the gate, not merely near it.
  const nr = nextRing();
  if (nr && G.phase === 'fly') {
    const rp = project(nr.x, nr.y, nr.z);
    const lp = leadPos();
    if (rp && rp.dz < 1900) {
      ctx.save();
      ctx.setLineDash([3, 7]);
      ctx.strokeStyle = 'rgba(255,224,150,0.9)';
      ctx.lineWidth = 3.4; ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(lp.x + 70, lp.y - 70);
      ctx.quadraticCurveTo((lp.x + rp.x) / 2 + 30, (lp.y + rp.y) / 2 - 46, rp.x, rp.y);
      ctx.stroke();
      ctx.restore();
    }
  }
  drawRival(ctx);
  drawFlock(ctx);
  drawParticles(ctx);
  for (const pp of G.popups) {
    const p = project(pp.x, pp.y, pp.z);
    if (!p) continue;
    ctx.globalAlpha = Math.min(1, pp.life);
    ctx.font = '700 ' + clamp(p.s * 8, 15, 34) + 'px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(40,26,8,0.85)'; ctx.lineWidth = 4;
    ctx.strokeText(pp.text, p.x, p.y);
    ctx.fillStyle = '#ffd34d'; ctx.fillText(pp.text, p.x, p.y);
    ctx.globalAlpha = 1;
  }
  drawSpeedLines(ctx);
  if (Math.abs(G.gustNow) > 3.2 && G.phase === 'fly' && !REDUCED_MOTION) {
    ctx.fillStyle = 'rgba(190,170,90,0.8)';
    for (let i = 0; i < 34; i++) {
      const lx = ((hash2(i, 107) * W + G.time * (180 + G.gustNow * 46)) % W + W) % W;
      const ly = 240 + hash2(i, 109) * 380 + Math.sin(G.time * 3 + i) * 16;
      ctx.save(); ctx.translate(lx, ly); ctx.rotate(G.time * 2 + i);
      ctx.beginPath(); ctx.ellipse(0, 0, 6, 2.6, 0, 0, TAU); ctx.fill();
      ctx.restore();
    }
  }
  if (G.phase === 'fly' && !REDUCED_MOTION && Math.abs(G.gustNow) > 0.6) {
    ctx.strokeStyle = 'rgba(255,255,255,0.26)';
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 10; i++) {
      const wx = ((i * 173 + G.time * G.gustNow * 46) % (W + 160) + W + 160) % (W + 160) - 80;
      const wy = 90 + ((i * 67) % 420);
      ctx.beginPath(); ctx.moveTo(wx, wy);
      ctx.lineTo(wx + Math.sign(G.gustNow) * (26 + Math.abs(G.gustNow) * 7), wy + 3);
      ctx.stroke();
    }
  }
  drawRain(ctx);
  // Gentle vignette so edge HUD stays readable over bright dawn.
  if (!vignetteCache) {
    vignetteCache = document.createElement('canvas');
    vignetteCache.width = W; vignetteCache.height = H;
    const vctx = vignetteCache.getContext('2d');
    const gr = vctx.createRadialGradient(W / 2, H / 2, H * 0.42, W / 2, H / 2, H * 0.98);
    gr.addColorStop(0, 'rgba(16,10,30,0)');
    gr.addColorStop(1, 'rgba(16,10,30,0.38)');
    vctx.fillStyle = gr; vctx.fillRect(0, 0, W, H);
  }
  ctx.drawImage(vignetteCache, 0, 0);
}

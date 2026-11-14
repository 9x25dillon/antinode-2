// app/matter-view.ts — what the inside of the matter looks like.
//
// Decoration only: nothing here changes a rule. Every colour answers one
// question the player has to keep asking — at the frequency I am at RIGHT NOW,
// what is a wall, what is open, and how fast am I leaking? So walls are drawn
// lit and solid, passband domains are drawn as ghosts of the same crystal, and
// you are drawn as a standing wave that sheds rings when it is radiating away.

import {
  type Matter, type Wraith, ABSORB_REACH, COLS, CRUSH_TIME, PULSE_WIND, CRYSTAL, LIFT_TOL, OPEN, PORT, ROWS, SOLID, STRATA, TUNE_MAX, TUNE_MIN,
  leakRate, onLift, openSides, tileAt, wallAt,
} from "../game/matter.js";

const MONO = `"IBM Plex Mono", ui-monospace, Menlo, monospace`;

/** One colour per crystal type, low band to high: amber, cyan, violet. */
export const TYPE_RGB = ["255,184,92", "92,224,255", "196,140,255"] as const;
const PORT_RGB = "255,240,190";
const YOU_RGB = "170,255,226";

/**
 * Decoration memory: which tiles were walls last frame, and when each flipped,
 * so a wall switching on can flare and one switching off can shimmer away.
 * Keyed by the matter object, so a new dive starts clean.
 */
let seen: { m: Matter; layer: number; walls: boolean[]; flip: number[] } | null = null;

function flips(m: Matter, layer: number, t: number): number[] {
  if (!seen || seen.m !== m || seen.layer !== layer) {
    seen = { m, layer, walls: [], flip: [] };
    for (let i = 0; i < COLS * ROWS; i++) { seen.walls.push(wallAt(m, layer, i % COLS, Math.floor(i / COLS))); seen.flip.push(-9); }
  }
  for (let i = 0; i < COLS * ROWS; i++) {
    const now = wallAt(m, layer, i % COLS, Math.floor(i / COLS));
    if (now !== seen.walls[i]) { seen.walls[i] = now; seen.flip[i] = t; }
  }
  return seen.flip;
}

/** Deep-matter dust, fixed per position so it does not crawl. */
function dust(g: CanvasRenderingContext2D, w: number, h: number, t: number): void {
  for (let i = 0; i < 90; i++) {
    const x = (Math.sin(i * 12.9898) * 43758.5453 % 1 + 1) % 1 * w;
    const y = (Math.sin(i * 78.233) * 12345.678 % 1 + 1) % 1 * h;
    const a = 0.08 + 0.08 * Math.sin(t * 0.7 + i);
    g.fillStyle = `rgba(150,170,255,${a.toFixed(3)})`;
    g.fillRect(x, y, 1.5, 1.5);
  }
}

/** A view-pixel position, as board coordinates in tiles (for mouse steering). */
export function tileUnder(vx: number, vy: number, w: number, h: number): { x: number; y: number } {
  const B = board(w, h);
  return { x: (vx - B.x) / B.s, y: (vy - B.y) / B.s };
}

/** The map's frame on screen: the board leaves room for the HUD above and the dial below. */
function board(w: number, h: number): { x: number; y: number; s: number } {
  const top = 64, bottom = 118;
  const s = Math.floor(Math.min((w - 40) / COLS, (h - top - bottom) / ROWS));
  return { x: Math.round((w - s * COLS) / 2), y: top + Math.round((h - top - bottom - s * ROWS) / 2), s };
}

export function drawMatter(g: CanvasRenderingContext2D, m: Matter, w: number, h: number, t: number): void {
  g.fillStyle = "#04030a";
  g.fillRect(0, 0, w, h);
  dust(g, w, h, t);
  const B = board(w, h);
  const layer = m.lift ? (m.lift.t / 0.5 < 0.5 ? m.lift.from : m.lift.to) : m.layer;
  const flipped = flips(m, layer, t);

  // The stratum above shows through, faintly and offset, so depth reads as depth.
  if (layer < STRATA - 1) {
    g.save();
    g.globalAlpha = 0.12;
    g.translate(10, -10);
    tiles(g, m, layer + 1, B, t, true);
    g.restore();
  }
  tiles(g, m, layer, B, t, false, flipped);
  for (const wr of m.wraiths) if (wr.alive && wr.layer === layer) creature(g, m, wr, B, t);
  if (m.keeper && m.keeper.layer === layer) keeper(g, m, B, t);
  you(g, m, B, t);
  hud(g, m, w, h, t);
  dial(g, m, w, h);

  // A slab carrying you: the whole board dissolves into horizontal bands.
  if (m.lift) {
    const f = Math.min(1, m.lift.t / 0.5);
    const a = Math.sin(Math.PI * f);
    g.fillStyle = `rgba(200,240,255,${(0.55 * a).toFixed(3)})`;
    for (let y = 0; y < h; y += 6) g.fillRect(0, y + ((t * 240) % 6), w, 2);
  }
}

function tiles(g: CanvasRenderingContext2D, m: Matter, layer: number, B: { x: number; y: number; s: number }, t: number, ghost: boolean, flipped: number[] = []): void {
  const { s } = B;
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const x = B.x + c * s, y = B.y + r * s;
      const v = tileAt(m, layer, c, r);
      if (v === SOLID) {
        g.fillStyle = "#15121c";
        g.fillRect(x, y, s, s);
        g.fillStyle = "#1d1926";
        g.fillRect(x + 2, y + 2, s - 4, s - 4);
        continue;
      }
      g.fillStyle = "#07091a";
      g.fillRect(x, y, s, s);
      if (v === PORT && !ghost && m.keeper && m.keeper.layer === layer) {
        // Sealed: a lattice of bars across it, humming with the cores.
        g.fillStyle = "#120d04";
        g.fillRect(x, y, s, s);
        g.strokeStyle = `rgba(255,214,120,${(0.6 + 0.3 * Math.sin(t * 5)).toFixed(3)})`;
        g.lineWidth = 2;
        g.beginPath();
        for (let q = 1; q < 4; q++) { g.moveTo(x + (q * s) / 4, y + 3); g.lineTo(x + (q * s) / 4, y + s - 3); }
        g.moveTo(x + 3, y + s / 2); g.lineTo(x + s - 3, y + s / 2);
        g.stroke();
        g.strokeRect(x + 2, y + 2, s - 4, s - 4);
        continue;
      }
      if (v === PORT) {
        const p = 0.5 + 0.5 * Math.sin(t * 4);
        const grad = g.createRadialGradient(x + s / 2, y + s / 2, 2, x + s / 2, y + s / 2, s * 0.7);
        grad.addColorStop(0, `rgba(${PORT_RGB},${(0.7 + 0.3 * p).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${PORT_RGB},0)`);
        g.fillStyle = grad;
        g.fillRect(x - s * 0.2, y - s * 0.2, s * 1.4, s * 1.4);
        if (!ghost) {
          g.fillStyle = "#1a1408";
          g.font = `700 ${Math.max(8, Math.floor(s * 0.22))}px ${MONO}`;
          g.textAlign = "center";
          g.fillText("PORT", x + s / 2, y + s / 2 + 3);
          g.textAlign = "left";
        }
        continue;
      }
      if (v === OPEN) {
        // Passband carries waves, so something always runs through it.
        if (!ghost) {
          const ph = (t * 0.9 + (c + r) * 0.37) % 1;
          g.fillStyle = `rgba(110,160,255,${(0.05 + 0.05 * Math.sin(ph * Math.PI * 2)).toFixed(3)})`;
          g.fillRect(x, y, s, s);
          g.strokeStyle = "rgba(140,190,255,0.12)";
          g.lineWidth = 1;
          for (let k = 0; k < 2; k++) {
            const o = ((t * 0.35 + k * 0.5 + c * 0.13) % 1) * s;
            g.beginPath(); g.moveTo(x + o, y + s * 0.3); g.lineTo(x + o + s * 0.18, y + s * 0.3);
            g.moveTo(x + s - o, y + s * 0.7); g.lineTo(x + s - o - s * 0.18, y + s * 0.7); g.stroke();
          }
        }
        continue;
      }
      // A crystal domain: rods on a square lattice, drawn at a density that
      // tells the three spacings apart (the low band is the widest lattice).
      const b = v - CRYSTAL;
      const wall = wallAt(m, layer, c, r);
      const rgb = TYPE_RGB[b];
      if (wall) {
        g.fillStyle = `rgba(${rgb},0.22)`;
        g.fillRect(x, y, s, s);
        g.strokeStyle = `rgba(${rgb},0.85)`;
        g.lineWidth = 1.5;
        g.strokeRect(x + 1, y + 1, s - 2, s - 2);
      }
      const n = 3 + b;
      const step = s / n;
      for (let i = 0; i < n; i++) {
        for (let j = 0; j < n; j++) {
          // rods twinkle, each on its own phase; walls burn steady and bright
          const tw = wall ? 0.9 + 0.1 * Math.sin(t * 3 + i * 1.3 + j * 2.1 + c)
            : 0.16 + 0.1 * Math.sin(t * 2 + i * 1.7 + j * 0.9 + r * 1.3);
          g.fillStyle = `rgba(${rgb},${tw.toFixed(3)})`;
          g.beginPath();
          g.arc(x + (i + 0.5) * step, y + (j + 0.5) * step, step * (wall ? 0.32 : 0.22), 0, Math.PI * 2);
          g.fill();
        }
      }
      if (wall) {
        g.fillStyle = "rgba(255,255,255,0.35)";
        g.fillRect(x + 2, y + 2, s - 4, 1.5);
      }
      // The moment it changed: a flare as it closes, a shimmer as it opens.
      const since = t - (flipped[r * COLS + c] ?? -9);
      if (!ghost && since < 0.45) {
        const k = 1 - since / 0.45;
        if (wall) {
          g.strokeStyle = `rgba(255,255,255,${(k * 0.9).toFixed(3)})`;
          g.lineWidth = 1 + k * 3;
          g.strokeRect(x + 1 - k * 4, y + 1 - k * 4, s - 2 + k * 8, s - 2 + k * 8);
        } else {
          g.fillStyle = `rgba(${rgb},${(k * 0.35).toFixed(3)})`;
          for (let q = 0; q < 6; q++) {
            const qx = x + ((q * 37 + c * 11) % 17) / 17 * s, qy = y + s * (1 - k) * ((q * 13 % 7) / 7) + s * 0.1;
            g.fillRect(qx, qy, 2, 2);
          }
        }
      }
    }
  }
}

function you(g: CanvasRenderingContext2D, m: Matter, B: { x: number; y: number; s: number }, t: number): void {
  const x = B.x + m.x * B.s, y = B.y + m.y * B.s;
  const c = Math.floor(m.x), r = Math.floor(m.y);
  const leak = -leakRate(m, m.layer, c, r);
  const open = openSides(m, m.layer, c, r);
  const R = B.s * 0.32;

  // Radiating away: rings leave you on every open side, faster the worse it is.
  if (open > 2 || leak > 0.1) {
    for (let i = 0; i < 4; i++) {
      const raw = (t * (1 + leak * 4) + i / 4) % 1;
      g.strokeStyle = `rgba(255,90,120,${((1 - raw) * 0.6).toFixed(3)})`;
      g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, R + raw * B.s * 1.4, 0, Math.PI * 2); g.stroke();
    }
  } else if (leak < 0) {
    // Healing: rings come IN.
    for (let i = 0; i < 3; i++) {
      const raw = 1 - ((t * 0.8 + i / 3) % 1);
      g.strokeStyle = `rgba(${YOU_RGB},${((1 - raw) * 0.5).toFixed(3)})`;
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(x, y, R + raw * B.s * 0.8, 0, Math.PI * 2); g.stroke();
    }
  }

  // The mode itself: a standing wave, its nodes as rings, brightness = coherence.
  const a = Math.max(0.15, m.coherence);
  const grad = g.createRadialGradient(x, y, 1, x, y, R * 1.3);
  grad.addColorStop(0, `rgba(${YOU_RGB},${a.toFixed(3)})`);
  grad.addColorStop(1, `rgba(${YOU_RGB},0)`);
  g.fillStyle = grad;
  g.beginPath(); g.arc(x, y, R * 1.3, 0, Math.PI * 2); g.fill();
  const k = (m.omega / m.omega0) * 3;
  for (let i = 1; i <= 3; i++) {
    const rr = R * (i / 3) * (0.9 + 0.1 * Math.sin(t * 9 * k + i));
    g.strokeStyle = `rgba(255,255,255,${(a * 0.7).toFixed(3)})`;
    g.lineWidth = 1;
    g.beginPath(); g.arc(x, y, rr, 0, Math.PI * 2); g.stroke();
  }
  // You are still a pair of crossed standing waves: draw both, their
  // wavelength set by your frequency, so retuning visibly changes you.
  const lam = R * 1.6 / (m.omega / m.omega0);
  g.save();
  g.beginPath(); g.arc(x, y, R * 1.25, 0, Math.PI * 2); g.clip();
  g.strokeStyle = `rgba(${YOU_RGB},${(a * 0.55).toFixed(3)})`;
  g.lineWidth = 1;
  const amp = Math.sin(t * 14 * k);
  for (let d = -R * 1.3; d <= R * 1.3; d += lam / 2) {
    g.globalAlpha = 0.4 + 0.6 * Math.abs(amp);
    g.beginPath(); g.moveTo(x + d, y - R * 1.3); g.lineTo(x + d, y + R * 1.3);
    g.moveTo(x - R * 1.3, y + d); g.lineTo(x + R * 1.3, y + d); g.stroke();
  }
  g.restore();
}

function hud(g: CanvasRenderingContext2D, m: Matter, w: number, _h: number, t: number): void {
  g.textAlign = "left";
  g.fillStyle = "rgba(220,240,255,0.92)";
  g.font = `700 13px ${MONO}`;
  g.fillText("INSIDE THE MATTER  ·  YOU ARE THE BOUND FIELD", 20, 24);

  // Coherence.
  const bw = 220, bx = 20, by = 36;
  g.fillStyle = "rgba(255,255,255,0.08)";
  g.fillRect(bx, by, bw, 10);
  const low = m.coherence < 0.3;
  g.fillStyle = low ? `rgba(255,90,120,${(0.7 + 0.3 * Math.sin(t * 12)).toFixed(3)})` : `rgb(${YOU_RGB})`;
  g.fillRect(bx, by, bw * Math.max(0, m.coherence), 10);
  g.font = `700 9px ${MONO}`;
  g.fillStyle = "rgba(220,240,255,0.7)";
  g.fillText(`COHERENCE ${Math.round(m.coherence * 100)}%`, bx + bw + 10, by + 9);

  // Strata, top to bottom, you lit.
  g.textAlign = "right";
  for (let l = STRATA - 1; l >= 0; l--) {
    const yy = 20 + (STRATA - 1 - l) * 14;
    const here = l === m.layer;
    g.fillStyle = here ? `rgb(${YOU_RGB})` : "rgba(220,240,255,0.3)";
    g.font = `700 ${here ? 11 : 9}px ${MONO}`;
    g.fillText(`${here ? "▶ " : ""}STRATUM ${l + 1}${l === STRATA - 1 ? "  (PORT)" : ""}`, w - 20, yy);
  }
  g.textAlign = "left";

  // What your tile is doing to you, in words.
  const c = Math.floor(m.x), r = Math.floor(m.y);
  const open = openSides(m, m.layer, c, r);
  const msg = open === 0 ? "SEALED CAVITY - YOU ARE HEALING"
    : open === 1 ? "DEAD END - A SAFE PLACE TO RETUNE"
      : open === 2 ? "WAVEGUIDE - THE WALLS HOLD YOU"
        : open === 3 ? "JUNCTION - LEAKING"
          : "OPEN FIELD - YOU ARE RADIATING AWAY";
  g.font = `700 10px ${MONO}`;
  g.fillStyle = open > 2 ? "rgba(255,120,140,0.95)" : "rgba(170,255,226,0.85)";
  g.fillText(msg, bx + bw + 120, by + 9);
  if (m.keeper && m.keeper.layer === m.layer) {
    const left = m.keeper.cores.filter((c) => c.alive).length;
    g.fillStyle = `rgba(255,214,120,${(0.75 + 0.25 * Math.sin(t * 4)).toFixed(3)})`;
    g.textAlign = "right";
    g.fillText(`PORT SEALED · ${left} CORE${left === 1 ? "" : "S"} LEFT`, w - 20, 64);
    g.textAlign = "left";
  }
}

/** The tuning dial: every gap on the map, both slabs, and you. */
function dial(g: CanvasRenderingContext2D, m: Matter, w: number, h: number): void {
  const x0 = 60, x1 = w - 60, y = h - 70;
  const at = (omega: number) => x0 + ((omega / m.omega0 - TUNE_MIN) / (TUNE_MAX - TUNE_MIN)) * (x1 - x0);

  g.fillStyle = "rgba(255,255,255,0.06)";
  g.fillRect(x0, y - 14, x1 - x0, 28);
  for (const [i, gap] of m.gaps.entries()) {
    const a = at(gap.lo), b = at(gap.hi);
    const inside = m.omega > gap.lo && m.omega < gap.hi;
    g.fillStyle = `rgba(${TYPE_RGB[i]},${inside ? 0.75 : 0.35})`;
    g.fillRect(a, y - 14, b - a, 28);
    g.fillStyle = `rgba(${TYPE_RGB[i]},0.9)`;
    g.font = `700 9px ${MONO}`;
    g.textAlign = "center";
    g.fillText(`${(m.spacing[i] * 1e6).toFixed(0)} µm WALLS`, (a + b) / 2, y + 26);
  }
  // The Keeper's cores, on the band each one needs.
  if (m.keeper && m.keeper.layer === m.layer) {
    for (const c of m.keeper.cores) {
      if (!c.alive) continue;
      const gap = m.gaps[c.band];
      const cx = (at(gap.lo) + at(gap.hi)) / 2;
      g.fillStyle = `rgba(${TYPE_RGB[c.band]},1)`;
      g.beginPath(); g.moveTo(cx, y + 16); g.lineTo(cx - 5, y + 24); g.lineTo(cx + 5, y + 24); g.closePath(); g.fill();
      g.font = `700 8px ${MONO}`; g.textAlign = "center";
      g.fillText("CORE", cx, y + 34);
    }
  }
  // Slabs: only the ones you could use from here.
  for (const [i, lift] of m.lifts.entries()) {
    const usable = i === m.layer || i === m.layer - 1;
    const lx = at(lift);
    const live = usable && onLift(m, i);
    g.fillStyle = live ? "rgba(255,255,255,0.95)" : usable ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.15)";
    const band = LIFT_TOL * m.omega0;
    g.fillRect(at(lift - band), y - 18, Math.max(2, at(lift + band) - at(lift - band)), 36);
    g.font = `700 9px ${MONO}`;
    g.textAlign = "center";
    if (usable) g.fillText(i === m.layer ? "▲ SLAB UP" : "▼ SLAB DOWN", lx, y - 24);
  }
  // You.
  const ux = at(m.omega);
  g.fillStyle = `rgb(${YOU_RGB})`;
  g.beginPath();
  g.moveTo(ux, y - 20); g.lineTo(ux - 7, y - 30); g.lineTo(ux + 7, y - 30); g.closePath(); g.fill();
  g.fillRect(ux - 1.5, y - 18, 3, 36);
  g.font = `700 10px ${MONO}`;
  g.fillText(`YOU ${(m.omega / m.omega0).toFixed(2)}`, ux, y + 42);
  g.textAlign = "left";

  g.fillStyle = "rgba(220,240,255,0.55)";
  g.font = `600 9px ${MONO}`;
  g.fillText("TUNE: Z / X · RIGHT STICK · TUNE BUTTONS     A COLOURED BAND = THOSE DOMAINS ARE WALLS AT THAT FREQUENCY", x0, h - 12);
}

/** Something else living in the matter. */
function creature(g: CanvasRenderingContext2D, m: Matter, w: Wraith, B: { x: number; y: number; s: number }, t: number): void {
  const x = B.x + w.x * B.s, y = B.y + w.y * B.s;
  const s = B.s;
  const held = Math.min(1, w.held / CRUSH_TIME);
  const jx = held > 0 ? Math.sin(t * 70 + w.x) * held * 3 : 0;
  g.save();
  g.translate(x + jx, y);
  if (w.kind === "scatterer") {
    // A phonon off a defect: a spinning spark trailing its own scatter.
    const spin = t * 5 + w.x * 3;
    const rgb = held > 0 ? "255,110,130" : "255,226,160";
    for (let i = 0; i < 5; i++) {
      const a = spin * -0.5 + i * 1.25;
      g.fillStyle = `rgba(${rgb},${(0.25 - i * 0.04).toFixed(3)})`;
      g.beginPath(); g.arc(Math.cos(a) * s * 0.32, Math.sin(a) * s * 0.32, s * 0.05, 0, Math.PI * 2); g.fill();
    }
    g.rotate(spin);
    g.fillStyle = `rgba(${rgb},0.95)`;
    g.beginPath();
    for (let i = 0; i < 8; i++) {
      const rr = i % 2 ? s * 0.09 : s * 0.24;
      const a = (i * Math.PI) / 4;
      if (i) g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else g.moveTo(rr, 0);
    }
    g.closePath(); g.fill();
    g.fillStyle = "rgba(255,255,255,0.95)";
    g.beginPath(); g.arc(0, 0, s * 0.05, 0, Math.PI * 2); g.fill();
  } else if (w.kind === "absorber") {
    // A sink: dark at the centre, an accretion ring turning inward, and while
    // you are in reach, a tether that pulls light off you.
    const d = Math.hypot(w.x - m.x, w.y - m.y);
    if (d < ABSORB_REACH && w.layer === m.layer) {
      g.strokeStyle = `rgba(200,120,255,${(0.35 + 0.25 * Math.sin(t * 9)).toFixed(3)})`;
      g.lineWidth = 2;
      g.setLineDash([3, 4]);
      g.lineDashOffset = t * 30;
      g.beginPath(); g.moveTo(0, 0); g.lineTo((m.x - w.x) * s, (m.y - w.y) * s); g.stroke();
      g.setLineDash([]);
    }
    for (let i = 0; i < 3; i++) {
      const raw = 1 - ((t * 0.6 + i / 3) % 1);
      g.strokeStyle = `rgba(190,120,255,${((1 - raw) * 0.6).toFixed(3)})`;
      g.lineWidth = 1.5;
      g.beginPath(); g.arc(0, 0, s * (0.12 + raw * 0.45), 0, Math.PI * 2); g.stroke();
    }
    g.rotate(t * 2);
    g.strokeStyle = held > 0 ? "rgba(255,110,130,0.9)" : "rgba(220,170,255,0.85)";
    g.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      g.beginPath(); g.arc(0, 0, s * 0.28, i * 2.1, i * 2.1 + 1.2); g.stroke();
    }
    g.fillStyle = "#02010a";
    g.beginPath(); g.arc(0, 0, s * 0.16, 0, Math.PI * 2); g.fill();
    g.strokeStyle = "rgba(255,255,255,0.5)"; g.lineWidth = 1;
    g.beginPath(); g.arc(0, 0, s * 0.16, 0, Math.PI * 2); g.stroke();
  } else {
    // Your echo: you, a moment ago, out of phase. Dimmer, magenta, inverted rings.
    const live = m.t - (m.trail[0]?.t ?? m.t) >= 2.5 && m.layer === w.layer;
    const a = live ? 0.75 : 0.25;
    g.strokeStyle = `rgba(255,110,210,${a.toFixed(3)})`;
    g.lineWidth = 1.2;
    for (let i = 1; i <= 3; i++) {
      const rr = s * 0.32 * (i / 3) * (0.9 + 0.1 * Math.sin(-t * 9 + i));
      g.beginPath(); g.arc(0, 0, rr, 0, Math.PI * 2); g.stroke();
    }
    g.setLineDash([2, 3]);
    g.beginPath(); g.arc(0, 0, s * 0.42, 0, Math.PI * 2); g.stroke();
    g.setLineDash([]);
  }
  // A held creature shows how close it is to being crushed.
  if (held > 0) {
    g.strokeStyle = "rgba(255,255,255,0.9)";
    g.lineWidth = 2.5;
    g.beginPath(); g.arc(0, 0, s * 0.46, -Math.PI / 2, -Math.PI / 2 + held * Math.PI * 2); g.stroke();
  }
  g.restore();
}

/** The Keeper: a three-lobed body tethered to its cores, and its pulse. */
function keeper(g: CanvasRenderingContext2D, m: Matter, B: { x: number; y: number; s: number }, t: number): void {
  const k = m.keeper!;
  const s = B.s;
  const kx = B.x + k.x * s, ky = B.y + k.y * s;
  const alive = k.cores.filter((c) => c.alive);

  // tethers, then cores
  for (const c of k.cores) {
    if (!c.alive) continue;
    const cx = B.x + (c.col + 0.5) * s, cy = B.y + (c.row + 0.5) * s;
    const rgb = TYPE_RGB[c.band];
    g.strokeStyle = `rgba(${rgb},0.45)`;
    g.lineWidth = 2;
    g.setLineDash([5, 5]);
    g.lineDashOffset = -t * 25;
    g.beginPath(); g.moveTo(kx, ky); g.lineTo(cx, cy); g.stroke();
    g.setLineDash([]);
    const beat = 1 + 0.12 * Math.sin(t * 6 + c.band * 2);
    g.fillStyle = `rgba(${rgb},0.9)`;
    g.beginPath();
    // a heart of three petals, its band's colour
    for (let i = 0; i < 3; i++) {
      const a = t * 1.5 + (i * Math.PI * 2) / 3;
      g.moveTo(cx, cy);
      g.arc(cx + Math.cos(a) * s * 0.12 * beat, cy + Math.sin(a) * s * 0.12 * beat, s * 0.13 * beat, 0, Math.PI * 2);
    }
    g.fill();
    g.fillStyle = "rgba(255,255,255,0.9)";
    g.beginPath(); g.arc(cx, cy, s * 0.06, 0, Math.PI * 2); g.fill();
    if (c.held > 0) {
      g.strokeStyle = "rgba(255,255,255,0.95)";
      g.lineWidth = 3;
      g.beginPath(); g.arc(cx, cy, s * 0.38, -Math.PI / 2, -Math.PI / 2 + Math.min(1, c.held / CRUSH_TIME) * Math.PI * 2); g.stroke();
    }
  }

  // the body: one lobe per living core, turning, and an eye
  const R = s * (0.5 + 0.1 * alive.length);
  g.save();
  g.translate(kx, ky);
  g.rotate(t * 0.6);
  for (const [i, c] of alive.entries()) {
    const a = (i * Math.PI * 2) / Math.max(1, alive.length);
    g.fillStyle = `rgba(${TYPE_RGB[c.band]},0.28)`;
    g.strokeStyle = `rgba(${TYPE_RGB[c.band]},0.9)`;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(Math.cos(a) * R * 0.45, Math.sin(a) * R * 0.45, R * 0.55, R * 0.3, a, 0, Math.PI * 2);
    g.fill(); g.stroke();
  }
  g.restore();
  const winding = k.front < 0 && k.beat < PULSE_WIND;
  g.fillStyle = winding ? "rgba(255,240,140,0.95)" : "rgba(255,255,255,0.85)";
  g.beginPath(); g.arc(kx, ky, s * 0.16, 0, Math.PI * 2); g.fill();
  g.fillStyle = "#05030a";
  g.beginPath(); g.ellipse(kx, ky, s * 0.05, s * 0.12, 0, 0, Math.PI * 2); g.fill();

  // the pulse: a contracting ring while it gathers, then the front itself
  if (winding) {
    const f = 1 - k.beat / PULSE_WIND;
    g.strokeStyle = `rgba(255,240,140,${(0.3 + 0.6 * f).toFixed(3)})`;
    g.lineWidth = 2 + f * 3;
    g.beginPath(); g.arc(kx, ky, R + (1 - f) * s * 2, 0, Math.PI * 2); g.stroke();
  }
  if (k.front >= 0) {
    const r = k.front * s;
    g.strokeStyle = "rgba(255,240,140,0.85)";
    g.lineWidth = 4;
    g.beginPath(); g.arc(kx, ky, r, 0, Math.PI * 2); g.stroke();
    g.strokeStyle = "rgba(255,240,140,0.25)";
    g.lineWidth = 12;
    g.beginPath(); g.arc(kx, ky, Math.max(0, r - 8), 0, Math.PI * 2); g.stroke();
  }
}

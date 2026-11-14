// app/bestiary.ts — what everything living in the water looks like.
//
// Decoration only; no rule reads anything here. Every species gets its own
// body, drawn from what it DOES, so a player can name a thing by its shape
// before its label is readable:
//
//   FACETER     crystal ambusher: a cut gem whose two blades open on the wind-up
//   DISLOCATOR  a hexagon slipped along its own glide plane, grazing
//   PHASON      a five-fold quasicrystal tile that re-tiles as it turns
//   TENDER      a soft bell ringed with cilia, carrying a cross of light
//   LEECH       a ringed worm with a toothed sucker at the front
//   RIBBON      a long undulating strip that swims in waves
//   SENTINEL    an armoured dome with one eye that opens to strike
//   VESICLE     a lipid bubble, double-walled, its contents turning
//   MOTE        a flicker too small to hold
//   HUSK        a hulking cracked shell with light leaking through the cracks
//   SPLITTER    a cell pinching in two
//
// and the player's own bodies, which grow from habits (game/forms.ts):
//   STRIDER, LANCER, DIVER, MASON, PHANTOM — plus the companion forms
//   WEAVER and WARDEN.
//
// One budget rule: paths and strokes only, no per-body gradients or shadows,
// and a simple silhouette under LOD_PX, because a phone draws hundreds of these
// a frame in software when its GPU canvas is unavailable.

export interface Pose {
  /** Animation clock, s. */
  t: number;
  /** Per-body phase offset, so a school does not move in lockstep. */
  seed: number;
  /** Wind-up progress 0..1 (0 when not coiling). */
  wind: number;
  /** In the middle of a strike. */
  strike: boolean;
  /** Held fraction 0..1: a held body trembles and its colour drains. */
  held: number;
  /** Tier of a grown player form, 0..2. Ignored for beasts. */
  tier?: number;
}

const LOD_PX = 5;

type Painter = (g: CanvasRenderingContext2D, r: number, rgb: string, p: Pose) => void;

/** Draw a body at (x, y), radius r px, facing `angle` (0 = up the screen). */
export function drawBody(
  g: CanvasRenderingContext2D, form: string, x: number, y: number, r: number,
  rgb: string, angle: number, pose: Pose, alpha = 1,
): void {
  g.save();
  // Held bodies tremble: the grip is a force on them and it shows.
  const jit = pose.held > 0 ? pose.held * r * 0.12 : 0;
  g.translate(x + (jit ? Math.sin(pose.t * 61 + pose.seed) * jit : 0), y + (jit ? Math.cos(pose.t * 53 + pose.seed) * jit : 0));
  g.rotate(angle);
  g.globalAlpha *= alpha;
  g.lineJoin = "round";
  g.lineCap = "round";
  if (r < LOD_PX) {
    g.fillStyle = `rgba(${rgb},0.85)`;
    g.beginPath(); g.arc(0, 0, Math.max(1.2, r * 0.7), 0, Math.PI * 2); g.fill();
  } else {
    (PAINTERS[form] ?? PAINTERS.strider)(g, r, rgb, pose);
  }
  g.restore();
}

/** The forms this file knows. Anything else is drawn as a strider. */
export function knows(form: string): boolean { return form in PAINTERS; }

// ── helpers ─────────────────────────────────────────────────────────────────

function poly(g: CanvasRenderingContext2D, n: number, r: number, rot = 0): void {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = rot + (i * Math.PI * 2) / n - Math.PI / 2;
    if (i) g.lineTo(Math.cos(a) * r, Math.sin(a) * r); else g.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  g.closePath();
}

function eyes(g: CanvasRenderingContext2D, r: number, y: number, spread: number, size: number, hot: boolean): void {
  g.fillStyle = hot ? "rgba(255,244,140,0.98)" : "rgba(240,255,255,0.92)";
  const er = Math.max(1, size * r);
  g.beginPath();
  for (const s of [-1, 1]) { g.moveTo(s * spread * r + er, y * r); g.arc(s * spread * r, y * r, er, 0, Math.PI * 2); }
  g.fill();
}

function body(g: CanvasRenderingContext2D, rgb: string, fill: number, line: number, width = 1.4): void {
  g.fillStyle = `rgba(${rgb},${fill})`;
  g.strokeStyle = `rgba(${rgb},${line})`;
  g.lineWidth = width;
}

const HOT = "255,240,120";

// ── beasts ──────────────────────────────────────────────────────────────────

const PAINTERS: Record<string, Painter> = {
  faceter(g, r, rgb, p) {
    // A cut gem: kite outline, crown facets, and two blades that open with the wind-up.
    const open = p.wind > 0 ? 0.25 + p.wind * 0.6 : p.strike ? 0.9 : 0.15;
    body(g, HOT, 0.0, p.wind > 0 ? 0.9 : 0.0, 1.6);
    for (const s of [-1, 1]) {
      g.save();
      g.rotate(s * open);
      g.fillStyle = `rgba(${p.wind > 0 ? HOT : rgb},0.75)`;
      g.beginPath(); g.moveTo(s * r * 0.15, -r * 0.6); g.lineTo(s * r * 0.35, -r * 1.35); g.lineTo(s * r * 0.5, -r * 0.55); g.closePath(); g.fill();
      g.restore();
    }
    body(g, rgb, 0.2, 0.9);
    g.beginPath(); g.moveTo(0, -r); g.lineTo(r * 0.78, -r * 0.15); g.lineTo(0, r); g.lineTo(-r * 0.78, -r * 0.15); g.closePath();
    g.fill(); g.stroke();
    g.strokeStyle = `rgba(${rgb},0.5)`; g.lineWidth = 1;
    g.beginPath();
    g.moveTo(-r * 0.78, -r * 0.15); g.lineTo(-r * 0.3, -r * 0.35); g.lineTo(r * 0.3, -r * 0.35); g.lineTo(r * 0.78, -r * 0.15);
    g.moveTo(-r * 0.3, -r * 0.35); g.lineTo(0, r); g.lineTo(r * 0.3, -r * 0.35);
    g.moveTo(0, -r); g.lineTo(-r * 0.3, -r * 0.35); g.moveTo(0, -r); g.lineTo(r * 0.3, -r * 0.35);
    g.stroke();
    // a glint that travels across the facets
    const gl = ((p.t * 0.7 + p.seed * 0.13) % 1) * 2 - 1;
    g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 1.2;
    g.beginPath(); g.moveTo(gl * r * 0.6, -r * 0.6); g.lineTo(gl * r * 0.6 + r * 0.15, -r * 0.2); g.stroke();
    eyes(g, r, -0.1, 0.18, 0.08, p.wind > 0);
  },

  dislocator(g, r, rgb, p) {
    // A hexagon whose top half has slipped by one Burgers vector, sliding back and forth.
    const slip = Math.sin(p.t * 2.2 + p.seed) * r * 0.22;
    body(g, rgb, 0.18, 0.88);
    g.save();
    g.beginPath(); g.rect(-r * 1.2, -r * 1.2, r * 2.4, r * 1.2); g.clip();
    g.translate(slip, 0); poly(g, 6, r, Math.PI / 6); g.fill(); g.stroke();
    g.restore();
    g.save();
    g.beginPath(); g.rect(-r * 1.2, 0, r * 2.4, r * 1.2); g.clip();
    g.translate(-slip, 0); poly(g, 6, r, Math.PI / 6); g.fill(); g.stroke();
    g.restore();
    // the glide plane, hot where it is moving
    g.strokeStyle = `rgba(255,255,255,${(0.35 + 0.4 * Math.abs(slip) / (r * 0.22)).toFixed(3)})`;
    g.lineWidth = 1.4;
    g.beginPath(); g.moveTo(-r * 1.05, 0); g.lineTo(r * 1.05, 0); g.stroke();
    // lattice rows inside, broken at the plane
    g.strokeStyle = `rgba(${rgb},0.45)`; g.lineWidth = 0.9;
    g.beginPath();
    for (const k of [-0.5, 0.5]) {
      const off = k < 0 ? slip : -slip;
      for (const c of [-0.45, 0, 0.45]) {
        g.moveTo(c * r + off + r * 0.07, k * r);
        g.arc(c * r + off, k * r, r * 0.07, 0, Math.PI * 2);
      }
    }
    g.stroke();
    eyes(g, r, -0.5, 0.2, 0.07, false);
  },

  phason(g, r, rgb, p) {
    // Five fat and thin rhombs around a centre; the tiling flips as it turns.
    const turn = p.t * 0.9 + p.seed;
    body(g, rgb, 0.22, 0.9, 1.2);
    for (let i = 0; i < 5; i++) {
      const a = turn + (i * Math.PI * 2) / 5;
      const fat = (Math.floor(p.t * 1.5 + i + p.seed) % 2) === 0;
      const w = fat ? 0.42 : 0.22;
      g.save(); g.rotate(a);
      g.beginPath();
      g.moveTo(0, 0); g.lineTo(-w * r, -r * 0.55); g.lineTo(0, -r); g.lineTo(w * r, -r * 0.55); g.closePath();
      g.fillStyle = `rgba(${rgb},${fat ? 0.32 : 0.14})`;
      g.fill(); g.stroke();
      g.restore();
    }
    g.strokeStyle = p.wind > 0 ? `rgba(${HOT},0.9)` : `rgba(${rgb},0.6)`;
    g.lineWidth = 1.2 + p.wind * 2;
    poly(g, 5, r * (1.08 + p.wind * 0.2), turn); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.85)";
    g.beginPath(); g.arc(0, 0, r * 0.12, 0, Math.PI * 2); g.fill();
  },

  tender(g, r, rgb, p) {
    // A soft bell with a ring of beating cilia and a cross of light: it mends.
    const beat = Math.sin(p.t * 6 + p.seed);
    body(g, rgb, 0.18, 0.75);
    g.beginPath(); g.ellipse(0, 0, r * (0.85 + beat * 0.05), r * (0.85 - beat * 0.05), 0, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = `rgba(${rgb},0.6)`; g.lineWidth = 1;
    const n = 14;
    g.beginPath();
    for (let i = 0; i < n; i++) {
      const a = (i * Math.PI * 2) / n;
      const k = Math.sin(p.t * 9 + i * 0.9 + p.seed) * 0.25;
      g.moveTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85);
      g.lineTo(Math.cos(a + k) * r * 1.2, Math.sin(a + k) * r * 1.2);
    }
    g.stroke();
    g.fillStyle = `rgba(200,255,220,${(0.6 + 0.3 * Math.sin(p.t * 3 + p.seed)).toFixed(3)})`;
    g.fillRect(-r * 0.09, -r * 0.42, r * 0.18, r * 0.84);
    g.fillRect(-r * 0.42, -r * 0.09, r * 0.84, r * 0.18);
  },

  leech(g, r, rgb, p) {
    // A ringed worm, head first, with a toothed sucker that opens and closes.
    const segs = 6;
    for (let i = segs - 1; i >= 0; i--) {
      const yy = -r * 0.75 + i * r * 0.36;
      const sway = Math.sin(p.t * 4 - i * 0.7 + p.seed) * r * 0.16 * (i / segs);
      const w = r * (0.5 - i * 0.045);
      body(g, rgb, 0.2 + (i % 2) * 0.08, 0.8, 1.1);
      g.beginPath(); g.ellipse(sway, yy, w, r * 0.24, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    }
    const gape = 0.5 + 0.5 * Math.sin(p.t * 5 + p.seed);
    g.strokeStyle = `rgba(${rgb},0.95)`; g.lineWidth = 1.4;
    g.beginPath(); g.arc(0, -r * 0.82, r * (0.24 + gape * 0.1), 0, Math.PI * 2); g.stroke();
    g.fillStyle = "rgba(255,255,255,0.8)";
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI * 2) / 6 + p.t;
      const tx = Math.cos(a) * r * 0.22, ty = -r * 0.82 + Math.sin(a) * r * 0.22, tr = Math.max(0.8, r * 0.04);
      g.moveTo(tx + tr, ty);
      g.arc(tx, ty, tr, 0, Math.PI * 2);
    }
    g.fill();
  },

  ribbon(g, r, rgb, p) {
    // A strip that swims in a travelling wave: two edges, filled between.
    const L = r * 2.4, W = r * 0.32;
    const pts: Array<[number, number]> = [];
    for (let i = 0; i <= 12; i++) {
      const s = i / 12;
      const yy = -L * 0.4 + s * L;
      const xx = Math.sin(p.t * 6 - s * 6 + p.seed) * r * 0.45 * s;
      pts.push([xx, yy]);
    }
    g.beginPath();
    pts.forEach(([xx, yy], i) => { const w = W * (1 - i / 14); if (i) g.lineTo(xx - w, yy); else g.moveTo(xx - w, yy); });
    for (let i = pts.length - 1; i >= 0; i--) { const [xx, yy] = pts[i]; g.lineTo(xx + W * (1 - i / 14), yy); }
    g.closePath();
    body(g, rgb, 0.3, 0.85, 1.1);
    if (p.wind > 0) g.strokeStyle = `rgba(${HOT},0.9)`;
    g.fill(); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.4)"; g.lineWidth = 0.8;
    g.beginPath(); pts.forEach(([xx, yy], i) => (i ? g.lineTo(xx, yy) : g.moveTo(xx, yy))); g.stroke();
    eyes(g, r, -0.95, 0.12, 0.07, p.wind > 0);
  },

  sentinel(g, r, rgb, p) {
    // A dome of overlapping plates, and one great eye that opens when it means to strike.
    for (let i = 0; i < 7; i++) {
      const a = (i * Math.PI * 2) / 7 + p.seed * 0.1;
      body(g, rgb, 0.24, 0.85, 1.2);
      g.beginPath();
      g.moveTo(Math.cos(a - 0.5) * r * 0.55, Math.sin(a - 0.5) * r * 0.55);
      g.lineTo(Math.cos(a - 0.38) * r, Math.sin(a - 0.38) * r);
      g.quadraticCurveTo(Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, Math.cos(a + 0.38) * r, Math.sin(a + 0.38) * r);
      g.lineTo(Math.cos(a + 0.5) * r * 0.55, Math.sin(a + 0.5) * r * 0.55);
      g.closePath(); g.fill(); g.stroke();
    }
    body(g, rgb, 0.35, 0.9);
    g.beginPath(); g.arc(0, 0, r * 0.55, 0, Math.PI * 2); g.fill(); g.stroke();
    const open = p.strike ? 1 : p.wind > 0 ? 0.3 + p.wind * 0.7 : 0.15 + 0.08 * Math.sin(p.t * 1.3 + p.seed);
    g.fillStyle = p.wind > 0 || p.strike ? `rgba(${HOT},0.95)` : "rgba(240,255,255,0.9)";
    g.beginPath(); g.ellipse(0, -r * 0.05, r * 0.36, r * 0.36 * open, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = "rgba(10,10,20,0.9)";
    g.beginPath(); g.ellipse(0, -r * 0.05, r * 0.12, r * 0.12 * Math.max(0.3, open), 0, 0, Math.PI * 2); g.fill();
  },

  vesicle(g, r, rgb, p) {
    // A lipid bubble: two walls (the bilayer) and contents that swirl.
    body(g, rgb, 0.1, 0.85, 1.2);
    g.beginPath(); g.arc(0, 0, r, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = `rgba(${rgb},0.45)`; g.lineWidth = 0.9;
    g.beginPath(); g.arc(0, 0, r * 0.84, 0, Math.PI * 2); g.stroke();
    g.fillStyle = `rgba(${rgb},0.6)`;
    g.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = p.t * (1.2 + i * 0.3) + i * 1.7 + p.seed;
      const rr = r * (0.25 + 0.12 * i), cr = Math.max(1, r * 0.1);
      g.moveTo(Math.cos(a) * rr + cr, Math.sin(a) * rr);
      g.arc(Math.cos(a) * rr, Math.sin(a) * rr, cr, 0, Math.PI * 2);
    }
    g.fill();
    g.strokeStyle = "rgba(255,255,255,0.6)"; g.lineWidth = 1.2;
    g.beginPath(); g.arc(0, 0, r * 0.7, -2.4, -1.6); g.stroke();
    if (p.wind > 0) { g.strokeStyle = `rgba(${HOT},${(0.4 + p.wind * 0.5).toFixed(3)})`; g.lineWidth = 2; g.beginPath(); g.arc(0, 0, r * (1.1 - p.wind * 0.15), 0, Math.PI * 2); g.stroke(); }
  },

  mote(g, r, rgb, p) {
    const f = 0.5 + 0.5 * Math.sin(p.t * 17 + p.seed * 3);
    g.fillStyle = `rgba(${rgb},${(0.5 + f * 0.5).toFixed(3)})`;
    g.beginPath(); g.arc(0, 0, r * (0.6 + f * 0.3), 0, Math.PI * 2); g.fill();
    g.strokeStyle = `rgba(255,255,255,${(f * 0.7).toFixed(3)})`; g.lineWidth = 1;
    g.beginPath(); g.moveTo(-r, 0); g.lineTo(r, 0); g.moveTo(0, -r); g.lineTo(0, r); g.stroke();
  },

  husk(g, r, rgb, p) {
    // A heavy cracked shell; light from inside leaks out through the cracks,
    // brighter as it gathers itself. Six stubby legs row underneath.
    g.strokeStyle = `rgba(${rgb},0.7)`; g.lineWidth = Math.max(1.4, r * 0.1);
    g.beginPath();
    for (let i = 0; i < 3; i++) {
      for (const s of [-1, 1]) {
        const k = Math.sin(p.t * 4 + i * 1.3 + (s > 0 ? 1 : 0) + p.seed) * 0.25;
        g.moveTo(s * r * 0.55, (i - 1) * r * 0.45);
        g.lineTo(s * r * 1.1, (i - 1) * r * 0.45 + r * (0.2 + k));
      }
    }
    g.stroke();
    body(g, rgb, 0.3, 0.9, 1.8);
    g.beginPath(); g.ellipse(0, 0, r * 0.85, r, 0, 0, Math.PI * 2); g.fill(); g.stroke();
    const glow = 0.35 + 0.65 * Math.max(p.wind, p.strike ? 1 : 0, 0.15 + 0.1 * Math.sin(p.t * 2 + p.seed));
    g.strokeStyle = `rgba(255,${Math.round(150 + 90 * glow)},120,${glow.toFixed(3)})`;
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(-r * 0.2, -r * 0.95); g.lineTo(-r * 0.05, -r * 0.4); g.lineTo(-r * 0.3, 0); g.lineTo(-r * 0.1, r * 0.5);
    g.moveTo(-r * 0.05, -r * 0.4); g.lineTo(r * 0.35, -r * 0.2); g.lineTo(r * 0.5, r * 0.3);
    g.moveTo(-r * 0.3, 0); g.lineTo(-r * 0.7, r * 0.15);
    g.stroke();
    eyes(g, r, -0.7, 0.25, 0.08, p.wind > 0);
  },

  splitter(g, r, rgb, p) {
    // A cell partway through dividing: two lobes, a pinch, two nuclei drawing apart.
    const k = 0.5 + 0.5 * Math.sin(p.t * 1.6 + p.seed);
    const d = r * (0.35 + 0.2 * k);
    body(g, rgb, 0.2, 0.85, 1.3);
    g.beginPath(); g.arc(-d, 0, r * 0.62, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(d, 0, r * 0.62, 0, Math.PI * 2); g.fill(); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.55)"; g.lineWidth = 1;
    g.beginPath(); g.moveTo(0, -r * 0.5 * (1 - k * 0.6)); g.lineTo(0, r * 0.5 * (1 - k * 0.6)); g.stroke();
    g.fillStyle = `rgba(${rgb},0.85)`;
    for (const s of [-1, 1]) { g.beginPath(); g.arc(s * d * 1.1, 0, r * 0.18, 0, Math.PI * 2); g.fill(); }
    g.strokeStyle = `rgba(${rgb},0.4)`;
    g.beginPath(); g.moveTo(-d * 1.1, 0); g.lineTo(d * 1.1, 0); g.stroke();
  },

  // ── the player's own bodies (game/forms.ts) and the companion forms ───────

  strider(g, r, rgb, p) {
    // The body you start in: segmented, four pairs of paddles. Unchanged in
    // spirit from the first game, tidied, with a tier ring once anything grows.
    for (let i = 0; i < 4; i++) {
      const cy = (i - 1.5) * r * 0.43;
      const width = r * (0.65 - Math.abs(i - 1.5) * 0.1);
      body(g, rgb, 0.18, 0.85);
      g.beginPath(); g.ellipse(0, cy, width, r * 0.3, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      const kick = Math.sin(p.t * 5 + i + p.seed) * r * 0.13;
      g.beginPath();
      for (const sign of [-1, 1]) {
        g.moveTo(sign * width * 0.8, cy);
        g.quadraticCurveTo(sign * r, cy + kick, sign * r * 0.9, cy + r * 0.27 + kick);
      }
      g.stroke();
    }
    eyes(g, r, -0.38, 0.2, 0.07, false);
  },

  lancer(g, r, rgb, p) {
    // Grown from throwing: a spear of a body, swept fins, and a lance of light
    // at the front that lengthens with the tier.
    const tier = p.tier ?? 1;
    const lance = r * (0.5 + tier * 0.35);
    g.strokeStyle = `rgba(255,255,255,${(0.6 + 0.3 * Math.sin(p.t * 8)).toFixed(3)})`;
    g.lineWidth = 1.6;
    g.beginPath(); g.moveTo(0, -r * 0.9); g.lineTo(0, -r * 0.9 - lance); g.stroke();
    body(g, rgb, 0.24, 0.92, 1.4);
    g.beginPath();
    g.moveTo(0, -r * 1.0); g.quadraticCurveTo(r * 0.42, -r * 0.2, r * 0.22, r * 0.85);
    g.lineTo(0, r * 0.6); g.lineTo(-r * 0.22, r * 0.85); g.quadraticCurveTo(-r * 0.42, -r * 0.2, 0, -r * 1.0);
    g.closePath(); g.fill(); g.stroke();
    for (let i = 0; i < 1 + tier; i++) {
      const yy = -r * 0.1 + i * r * 0.32;
      const flap = Math.sin(p.t * 7 + i) * r * 0.08;
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(s * r * 0.3, yy);
        g.lineTo(s * r * (0.95 + i * 0.08), yy + r * 0.45 + flap); g.lineTo(s * r * 0.24, yy + r * 0.2);
        g.closePath(); g.fill(); g.stroke();
      }
    }
    eyes(g, r, -0.55, 0.12, 0.07, false);
  },

  diver(g, r, rgb, p) {
    // Grown from diving between planes: a clear bell with its own gas vesicle
    // inside, and trailing streamers that lengthen with the tier.
    const tier = p.tier ?? 1;
    const breathe = 1 + 0.06 * Math.sin(p.t * 3);
    for (let i = 0; i < 3 + tier * 2; i++) {
      const tx = (i - (2 + tier) / 2) * r * 0.25;
      const sway = Math.sin(p.t * 3 + i * 1.3) * r * 0.25;
      g.strokeStyle = `rgba(${rgb},0.55)`; g.lineWidth = 1;
      g.beginPath(); g.moveTo(tx, r * 0.3);
      g.bezierCurveTo(tx + sway, r * 0.8, tx - sway, r * 1.2, tx + sway * 0.6, r * (1.4 + tier * 0.3));
      g.stroke();
    }
    body(g, rgb, 0.14, 0.85, 1.4);
    g.beginPath(); g.ellipse(0, -r * 0.1, r * 0.9 * breathe, r * 0.75 * breathe, 0, Math.PI, Math.PI * 2);
    g.quadraticCurveTo(0, r * 0.55, -r * 0.9 * breathe, -r * 0.1); g.fill(); g.stroke();
    g.strokeStyle = "rgba(255,255,255,0.75)"; g.lineWidth = 1.2;
    g.fillStyle = "rgba(255,255,255,0.12)";
    g.beginPath(); g.arc(0, -r * 0.35, r * 0.28 * breathe, 0, Math.PI * 2); g.fill(); g.stroke();
    g.beginPath(); g.arc(-r * 0.08, -r * 0.45, r * 0.07, 0, Math.PI * 2); g.stroke();
    eyes(g, r, -0.05, 0.3, 0.07, false);
  },

  mason(g, r, rgb, p) {
    // Grown from building: a hexagonal carapace etched with its own lattice,
    // which fills in further with the tier.
    const tier = p.tier ?? 1;
    body(g, rgb, 0.26, 0.92, 1.6);
    poly(g, 6, r, 0); g.fill(); g.stroke();
    g.strokeStyle = `rgba(${rgb},0.6)`; g.lineWidth = 0.9;
    poly(g, 6, r * 0.62, Math.PI / 6); g.stroke();
    if (tier >= 2) { poly(g, 6, r * 0.32, 0); g.stroke(); }
    g.fillStyle = `rgba(${rgb},0.85)`;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3 - Math.PI / 2;
      g.beginPath(); g.arc(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, Math.max(1, r * 0.07), 0, Math.PI * 2); g.fill();
    }
    const pulse = 0.5 + 0.5 * Math.sin(p.t * 2.5);
    g.strokeStyle = `rgba(255,255,255,${(0.25 + pulse * 0.4).toFixed(3)})`; g.lineWidth = 1.2;
    for (let i = 0; i < 6; i++) {
      const a = (i * Math.PI) / 3;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62); g.stroke();
    }
    for (const s of [-1, 1]) {
      const k = Math.sin(p.t * 5 + (s > 0 ? 0 : Math.PI)) * r * 0.1;
      g.strokeStyle = `rgba(${rgb},0.8)`; g.lineWidth = 1.6;
      g.beginPath(); g.moveTo(s * r * 0.85, -r * 0.3); g.lineTo(s * r * 1.25, -r * 0.55 + k); g.stroke();
    }
    eyes(g, r, -0.75, 0.2, 0.08, false);
  },

  phantom(g, r, rgb, p) {
    // Grown inside the matter: a body that is half standing wave. Its outline
    // is a set of node rings, and part of it is always somewhere else.
    const tier = p.tier ?? 1;
    const rings = 2 + tier;
    for (let i = rings; i >= 1; i--) {
      const rr = r * (i / rings) * (1 + 0.05 * Math.sin(p.t * 6 + i));
      g.strokeStyle = `rgba(${i % 2 ? rgb : "255,255,255"},${(0.35 + 0.5 * (i / rings)).toFixed(3)})`;
      g.lineWidth = 1.2;
      g.setLineDash([r * 0.25, r * 0.12]);
      g.lineDashOffset = p.t * 20 * (i % 2 ? 1 : -1);
      g.beginPath(); g.arc(0, 0, rr, 0, Math.PI * 2); g.stroke();
    }
    g.setLineDash([]);
    // the half that never came back: a ghost a little behind
    g.globalAlpha *= 0.35;
    body(g, rgb, 0.15, 0.6, 1);
    g.beginPath(); g.arc(Math.sin(p.t * 2) * r * 0.25, r * 0.35, r * 0.6, 0, Math.PI * 2); g.fill(); g.stroke();
    g.globalAlpha /= 0.35;
    g.fillStyle = "rgba(255,255,255,0.9)";
    g.beginPath(); g.arc(0, 0, r * 0.14, 0, Math.PI * 2); g.fill();
    eyes(g, r, -0.42, 0.22, 0.07, false);
  },

  weaver(g, r, rgb, p) {
    // The companion that weaves: a bell and four independent swimming tendrils.
    body(g, rgb, 0.18, 0.85);
    g.beginPath(); g.ellipse(0, -r * 0.15, r * 0.8, r * 0.52, 0, Math.PI, Math.PI * 2);
    g.quadraticCurveTo(r * 0.4, r * 0.45, -r * 0.8, -r * 0.15);
    g.fill(); g.stroke();
    for (let i = 0; i < 4; i++) {
      const tx = (i - 1.5) * r * 0.38;
      const sway = Math.sin(p.t * 3 + i * 1.7 + p.seed) * r * 0.3;
      g.beginPath(); g.moveTo(tx, 0);
      g.bezierCurveTo(tx + sway, r * 0.5, tx - sway, r, tx + sway * 0.5, r * 1.35);
      g.stroke();
    }
    eyes(g, r, -0.38, 0.2, 0.07, false);
  },

  warden(g, r, rgb, p) {
    // The companion that guards: articulated plates, open at the joints.
    body(g, rgb, 0.2, 0.85);
    for (let i = 0; i < 6; i++) {
      const a = i * Math.PI / 3 + Math.sin(p.t + p.seed) * 0.05;
      g.beginPath();
      g.moveTo(Math.cos(a - 0.4) * r * 0.65, Math.sin(a - 0.4) * r * 0.65);
      g.lineTo(Math.cos(a - 0.28) * r, Math.sin(a - 0.28) * r);
      g.lineTo(Math.cos(a + 0.28) * r, Math.sin(a + 0.28) * r);
      g.lineTo(Math.cos(a + 0.4) * r * 0.65, Math.sin(a + 0.4) * r * 0.65);
      g.closePath(); g.fill(); g.stroke();
    }
    eyes(g, r, -0.2, 0.2, 0.07, false);
  },
};

// app/water.ts — the water you are in, drawn as water.
//
// ANTINODE II. The first game drew the field and the bodies in it on black,
// which is honest about the physics and says nothing about the place. This
// module is the place: everything here is decoration, computed from nothing in
// game/, and it never changes what happens. It is drawn UNDER the field and the
// bodies (caustics, depth, suspended matter) and OVER them (ripples, bubbles),
// in world pixels, inside the camera transform drifter.ts already sets up.
//
//   DEPTH       each plane of the stack is its own water (game/strata.ts), so
//               each has its own colour: deep blue on the heavy floor, teal in
//               the middle, pale aqua under the ceiling.
//   CAUSTICS    light through the glass lid, focused by the moving surface of
//               the liquid into a net of bright lines that crawls.
//   SNOW        suspended matter drifting with the current, at three depths, so
//               the water has volume and moves even when nothing else does.
//   RIPPLES     every act in the water — a throw, a hit, a landing, your own
//               wake — sends out a ring with a bright crest and a dark trough.
//   EMISSION    you are a sound wave. Wavefronts leave you all the time,
//               brighter when the drive is up.
//   BUBBLES     the vesicle that carries you between planes, and what it
//               leaves behind when it collapses.

/** rgb strings for the floor, middle and ceiling water. */
const DEEP = [8, 26, 58];
const MID = [6, 52, 70];
const HIGH = [24, 78, 92];

/** The colour of a plane, fractional between planes, as "r,g,b". */
export function planeTint(plane: number, mode: number): string {
  const n = Math.max(1, mode);
  const f = n === 1 ? 0.5 : Math.max(0, Math.min(1, plane / (n - 1)));
  const lerp = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
  const c = f < 0.5 ? lerp(DEEP, MID, f * 2) : lerp(MID, HIGH, (f - 0.5) * 2);
  return c.join(",");
}

// ── caustics ────────────────────────────────────────────────────────────────

const TILE = 128;
const FRAMES = 24;
/** On screen a tile is this many times its buffer size: caustics are soft. */
const TILE_SCALE = 3;
const LOOP = 6; // seconds for the caustic pattern to come back round

interface Wavelet { kx: number; ky: number; w: number; p: number }

/** Integer wavevectors and frequencies, so the tile wraps in space AND time. */
function wavelets(seed: number): Wavelet[] {
  const out: Wavelet[] = [];
  const pick = [[2, 1], [-1, 3], [3, -2], [1, -3], [-3, -1], [2, 3]];
  for (let i = 0; i < 4; i++) {
    const [a, b] = pick[(i + seed) % pick.length];
    out.push({ kx: a, ky: b, w: (i % 2 === 0 ? 1 : -1) * (1 + (i % 3)), p: i * 1.7 + seed });
  }
  return out;
}

function causticFrames(): HTMLCanvasElement[] {
  const frames: HTMLCanvasElement[] = [];
  const a = wavelets(0), b = wavelets(2);
  const TAU = Math.PI * 2;
  for (let f = 0; f < FRAMES; f++) {
    const c = document.createElement("canvas");
    c.width = TILE; c.height = TILE;
    const g = c.getContext("2d");
    if (!g) break;
    const img = g.createImageData(TILE, TILE);
    const t = (f / FRAMES) * TAU;
    for (let y = 0; y < TILE; y++) {
      for (let x = 0; x < TILE; x++) {
        const u = (x / TILE) * TAU, v = (y / TILE) * TAU;
        let s1 = 0, s2 = 0;
        for (const q of a) s1 += Math.sin(q.kx * u + q.ky * v + q.w * t + q.p);
        for (const q of b) s2 += Math.sin(q.kx * u + q.ky * v + q.w * t + q.p);
        // Bright where the surface focuses light: thin ridges along the zero
        // crossings of the summed wave, two nets laid over one another.
        const r1 = Math.pow(Math.max(0, 1 - Math.abs(s1) / 2.2), 7);
        const r2 = Math.pow(Math.max(0, 1 - Math.abs(s2) / 2.2), 7);
        const i = Math.min(1, r1 + 0.6 * r2);
        const k = (y * TILE + x) * 4;
        img.data[k] = 210; img.data[k + 1] = 245; img.data[k + 2] = 255;
        img.data[k + 3] = Math.round(i * 255);
      }
    }
    g.putImageData(img, 0, 0);
    frames.push(c);
  }
  return frames;
}

// ── suspended matter ────────────────────────────────────────────────────────

interface Mote { x: number; y: number; z: number; ph: number }
interface Ripple { x: number; y: number; r: number; max: number; life: number; born: number; strength: number }
interface Bubble { x: number; y: number; vx: number; vy: number; r: number; life: number; born: number }

const MOTES = 120;

/** A soft round sprite, so a mote is a smudge of matter rather than a pixel. */
function softDot(): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = c.height = 16;
  const g = c.getContext("2d");
  if (g) {
    const r = g.createRadialGradient(8, 8, 0, 8, 8, 8);
    r.addColorStop(0, "rgba(220,240,255,1)");
    r.addColorStop(0.4, "rgba(200,230,255,0.45)");
    r.addColorStop(1, "rgba(200,230,255,0)");
    g.fillStyle = r;
    g.fillRect(0, 0, 16, 16);
  }
  return c;
}

export interface View { x: number; y: number; w: number; h: number }
/** Where the water is, in world pixels. */
export interface Pool { x: number; y: number; w: number; h: number }

export class Water {
  private frames: HTMLCanvasElement[] = [];
  /** The caustic net for this frame, mixed at a third of the view's size and
   *  stretched once: compositing it at full size, tile by tile, doubled the
   *  cost of drawing a frame on a software canvas. */
  private mix: HTMLCanvasElement | null = null;
  private mixCtx: CanvasRenderingContext2D | null = null;
  private dot: HTMLCanvasElement | null = null;
  private motes: Mote[] = [];
  private ripples: Ripple[] = [];
  private bubbles: Bubble[] = [];
  private t = 0;
  private wakeT = 0;
  /** 0..1 on landing, fading: the new water washing over the screen. */
  wash = 0;
  washTint = "6,52,70";

  constructor() {
    try {
      this.frames = causticFrames();
      this.dot = softDot();
      this.mix = document.createElement("canvas");
      this.mixCtx = this.mix.getContext("2d");
    } catch {
      // A page without canvas (a headless check) simply has no water drawn.
      this.frames = [];
    }
  }

  /** A ring through the water. `strength` 0..1 sets its brightness and width. */
  ripple(x: number, y: number, max: number, life: number, strength = 0.6): void {
    if (this.ripples.length > 90) this.ripples.shift();
    this.ripples.push({ x, y, r: 2, max, life, born: life, strength });
  }

  /** A burst of small bubbles leaving (x, y), world pixels. */
  fizz(x: number, y: number, n: number, speed = 60): void {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.3 + Math.random());
      const life = 0.5 + Math.random() * 0.7;
      this.bubbles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s,
        r: 1 + Math.random() * 2.6, life, born: life,
      });
    }
    if (this.bubbles.length > 220) this.bubbles.splice(0, this.bubbles.length - 220);
  }

  /** Landing: the screen fills with the new water for a moment. */
  arrive(tint: string): void {
    this.washTint = tint;
    this.wash = 1;
  }

  /**
   * Advance. `flow` is the current at a point in world pixels per second, and
   * `you` is where the pilot is with its speed, for the wake.
   */
  step(
    dt: number, view: View, flow: (x: number, y: number) => { x: number; y: number },
    you: { x: number; y: number; speed: number },
  ): void {
    this.t += dt;
    if (this.motes.length === 0) {
      for (let i = 0; i < MOTES; i++) {
        this.motes.push({
          x: view.x + Math.random() * view.w, y: view.y + Math.random() * view.h,
          z: 0.4 + Math.random() * 1.2, ph: Math.random() * 6.28,
        });
      }
    }
    for (const m of this.motes) {
      const f = flow(m.x, m.y);
      m.x += (f.x * m.z + Math.sin(this.t * 0.7 + m.ph) * 3) * dt;
      m.y += (f.y * m.z + Math.cos(this.t * 0.5 + m.ph * 1.3) * 3) * dt;
      // Wrap around the view, so the snow is always there wherever you look.
      if (m.x < view.x - 20) m.x += view.w + 40;
      if (m.x > view.x + view.w + 20) m.x -= view.w + 40;
      if (m.y < view.y - 20) m.y += view.h + 40;
      if (m.y > view.y + view.h + 20) m.y -= view.h + 40;
    }
    for (const r of this.ripples) r.life -= dt;
    this.ripples = this.ripples.filter((r) => r.life > 0);
    for (const b of this.bubbles) {
      b.x += b.vx * dt; b.y += b.vy * dt;
      b.vx *= 1 - 2.2 * dt; b.vy *= 1 - 2.2 * dt;
      b.life -= dt;
    }
    this.bubbles = this.bubbles.filter((b) => b.life > 0);
    if (this.wash > 0) this.wash = Math.max(0, this.wash - dt * 1.4);

    // A wake: moving through the water at speed leaves rings behind you.
    this.wakeT -= dt;
    if (you.speed > 160 && this.wakeT <= 0) {
      this.wakeT = 0.11;
      this.ripple(you.x, you.y, 26 + Math.min(40, you.speed * 0.04), 0.7, 0.28);
    }
  }

  /**
   * Under everything: the colour of this plane's water, lit from above where
   * you are, and the caustic net crawling over it. Call inside the camera
   * transform, before the field.
   */
  drawUnder(g: CanvasRenderingContext2D, view: View, pool: Pool, tint: string, light: { x: number; y: number }, drive: number): void {
    g.save();
    g.beginPath();
    g.rect(pool.x, pool.y, pool.w, pool.h);
    g.clip();

    // ONE BUFFER, STRETCHED ONCE. The colour of the water and the caustic net
    // are both soft, so they are painted together at a third of the view's
    // size and drawn in a single opaque copy — which costs about what the
    // black fill under the first game did. Composited separately at full size
    // they cost six milliseconds a frame on a software canvas.
    const m = this.mix, mc = this.mixCtx;
    if (m && mc) {
      const mw = Math.ceil(view.w / TILE_SCALE), mh = Math.ceil(view.h / TILE_SCALE);
      if (m.width !== mw || m.height !== mh) { m.width = mw; m.height = mh; }
      mc.globalCompositeOperation = "source-over";
      mc.globalAlpha = 1;
      mc.fillStyle = "#05070e";
      mc.fillRect(0, 0, mw, mh);
      // The water itself: lit where you are, falling off into its own depth.
      const lx = (light.x - view.x) / TILE_SCALE, ly = (light.y - view.y) / TILE_SCALE;
      const R = Math.max(mw, mh) * 0.8;
      const bg = mc.createRadialGradient(lx, ly, 3, lx, ly, R);
      bg.addColorStop(0, `rgba(${tint},0.95)`);
      bg.addColorStop(0.55, `rgba(${tint},0.55)`);
      bg.addColorStop(1, `rgba(${tint},0.22)`);
      mc.fillStyle = bg;
      mc.fillRect(0, 0, mw, mh);
      // Caustics: two neighbouring frames crossfaded, tiled, drifting.
      if (this.frames.length === FRAMES) {
        const ft = ((this.t / LOOP) * FRAMES) % FRAMES;
        const i0 = Math.floor(ft), i1 = (i0 + 1) % FRAMES, k = ft - i0;
        const ox = ((view.x - this.t * 9) / TILE_SCALE) % TILE;
        const oy = ((view.y - this.t * 5) / TILE_SCALE) % TILE;
        const sx0 = -((ox + TILE) % TILE), sy0 = -((oy + TILE) % TILE);
        const base = 0.06 + 0.06 * drive;
        mc.globalCompositeOperation = "lighter";
        for (const [frame, a] of [[i0, 1 - k], [i1, k]] as const) {
          mc.globalAlpha = base * a;
          for (let x = sx0; x < mw; x += TILE) {
            for (let y = sy0; y < mh; y += TILE) mc.drawImage(this.frames[frame], x, y);
          }
        }
        mc.globalAlpha = 1;
        mc.globalCompositeOperation = "source-over";
      }
      g.imageSmoothingEnabled = true;
      g.drawImage(m, 0, 0, mw, mh, view.x, view.y, mw * TILE_SCALE, mh * TILE_SCALE);
    }

    // Suspended matter: far motes small and dim, near ones large and soft.
    if (this.dot) {
      for (const m of this.motes) {
        const s = 1.5 + m.z * 3.2;
        const tw = 0.6 + 0.4 * Math.sin(this.t * 1.3 + m.ph);
        g.globalAlpha = (0.08 + 0.14 * (m.z - 0.4)) * tw;
        g.drawImage(this.dot, m.x - s, m.y - s, s * 2, s * 2);
      }
      g.globalAlpha = 1;
    }
    g.restore();
  }

  /**
   * You are a sound wave, and sound leaves you. Wavefronts expand from the
   * pilot all the time, closer together and brighter as the drive comes up.
   */
  drawEmission(g: CanvasRenderingContext2D, x: number, y: number, drive: number, rgb: string): void {
    const period = 1.25 - 0.55 * drive;
    const fronts = 4;
    for (let i = 0; i < fronts; i++) {
      const f = ((this.t / period) + i / fronts) % 1;
      const r = 10 + f * (70 + 40 * drive);
      const a = (1 - f) * (0.07 + 0.16 * drive);
      g.strokeStyle = `rgba(${rgb},${a.toFixed(3)})`;
      g.lineWidth = 1 + 1.5 * (1 - f);
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.stroke();
    }
  }

  /** Over the bodies: ripples and bubbles. */
  drawOver(g: CanvasRenderingContext2D): void {
    for (const r of this.ripples) {
      const f = 1 - r.life / r.born;
      const rad = r.r + (r.max - r.r) * (1 - (1 - f) * (1 - f));
      const a = (1 - f) * r.strength;
      // the trough, just inside the crest: light bent away from it
      g.strokeStyle = `rgba(0,8,18,${(a * 0.45).toFixed(3)})`;
      g.lineWidth = 2 + 3 * r.strength;
      g.beginPath(); g.arc(r.x, r.y, Math.max(0, rad - 3), 0, Math.PI * 2); g.stroke();
      // the crest, light bent toward it
      g.strokeStyle = `rgba(215,245,255,${(a * 0.7).toFixed(3)})`;
      g.lineWidth = 1 + 1.5 * r.strength;
      g.beginPath(); g.arc(r.x, r.y, rad, 0, Math.PI * 2); g.stroke();
    }
    for (const b of this.bubbles) {
      const a = b.life / b.born;
      g.strokeStyle = `rgba(230,250,255,${(0.55 * a).toFixed(3)})`;
      g.lineWidth = 1;
      g.beginPath(); g.arc(b.x, b.y, b.r, 0, Math.PI * 2); g.stroke();
      g.fillStyle = `rgba(255,255,255,${(0.7 * a).toFixed(3)})`;
      g.fillRect(b.x - b.r * 0.45, b.y - b.r * 0.55, 1.2, 1.2);
    }
  }

  /** On top of everything, in screen space: the new water washing in. */
  drawWash(g: CanvasRenderingContext2D, w: number, h: number): void {
    if (this.wash <= 0) return;
    const a = this.wash * this.wash * 0.55;
    g.fillStyle = `rgba(${this.washTint},${a.toFixed(3)})`;
    g.fillRect(0, 0, w, h);
  }
}

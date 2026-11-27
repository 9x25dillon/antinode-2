// game/court.ts — one throne per plane.
//
// ANTINODE II, ROADMAP SLICE 2 ("several bosses you build per level, one
// throne per plane").
//
// WHAT CHANGED. Antinode 1 had one throne, and its king was "big enough to
// stand in every plane". The sequel's planes are separate waters, so a king
// fed in one water now lives in that water only. Every plane of the stack has
// its own throne; you feed each one separately, and what you feed each one is
// what that king becomes. Crowning wakes every throne you fed at once.
//
// THE FIGHT. Only the king on YOUR plane fights. `run.throne` is always the
// throne of the plane you stand on (or, between planes, the one you left), so
// every older rule that reads `run.throne` (feeding, discharges, shots, the
// volley, taming) is automatically about the king in front of you. A king
// whose water you have left does not follow you: it waits on its throne and
// KNITS, slowly getting back what you took. Diving away from a fight is a
// dodge and a choice of which fight to take, never a free reset.
//
// THE END. A king that falls while others still stand leaves its plane quiet
// and pays out, but the world is only born when EVERY king you woke is down
// (killed or tamed). The next world is made from everything the court was fed,
// replayed as one sovereign, so splitting your cells across planes costs you
// nothing at birth: it only changes the fights.
//
// PHYSICS VERSUS GAMEPLAY. Thrones living in separate waters follows from
// planes being separate waters (strata.ts). The knit rate, the siting ring and
// the fall payout are gameplay and named as such.

import { cellFor } from "./lattice.js";
import { emptyThrone, feed, type Sovereign } from "./world.js";

// ── gameplay constants ──────────────────────────────────────────────────────

/** Fraction of its max HP an unattended king knits back per second. */
export const KING_KNIT = 0.02;
/** Ring radius planes 1.. are sited on around plane 0's throne, as a fraction
 *  of the pool's smaller side. */
export const COURT_RING = 0.3;
/** Score for a king that falls while others still stand, plus per unit mass. */
export const FALL_SCORE = 40;
export const FALL_SCORE_PER_MASS = 4;

// ── temperaments ────────────────────────────────────────────────────────────
//
// A COURT DIVIDES THE WATERS. When two or more kings wake together, each takes
// a temperament from where it stands in the stack: the floor is the densest,
// stiffest water and its king is a heavy WARDEN; the top is the lightest and
// its king a quick SKIRMISHER; anything between is a DUELIST. A lone king has
// no temperament and is exactly the king Antinode always had. The direction
// follows the stack (strata.ts: each plane up is lighter and softer); the
// multipliers are gameplay and named as such.

export type Temper = "warden" | "duelist" | "skirmisher";

export interface TemperSpec {
  name: string;
  /** Max-HP multiplier, applied when it wakes. */
  hp: number;
  /** Speed multiplier. */
  pace: number;
  /** Volley-interval multiplier (below 1 = more volleys). */
  tempo: number;
  /** Knit-rate multiplier while you are away. */
  knit: number;
  /** What it does, for the screen. */
  blurb: string;
}

export const TEMPERS: Readonly<Record<Temper, TemperSpec>> = {
  warden: { name: "WARDEN", hp: 1.35, pace: 0.7, tempo: 1.25, knit: 1.5, blurb: "HEAVY · SLOW · KNITS FAST" },
  duelist: { name: "DUELIST", hp: 1, pace: 1, tempo: 1, knit: 1, blurb: "EVEN" },
  skirmisher: { name: "SKIRMISHER", hp: 0.7, pace: 1.6, tempo: 0.7, knit: 0.5, blurb: "LIGHT · FAST · VOLLEYS OFTEN" },
};

/** The temperament plane `layer` of an `n`-plane stack gives its king. */
export function temperOf(layer: number, n: number): Temper {
  if (n <= 1) return "duelist";
  if (layer === 0) return "warden";
  if (layer === n - 1) return "skirmisher";
  return "duelist";
}

// ── signature moves ─────────────────────────────────────────────────────────
//
// SKIRMISHER: THE SKIP. Every SKIP_EVERY seconds it stops dead for SKIP_WARN
// (the tell: its halo flares and the lane it will take is drawn), then lunges
// sideways across your line at SKIP_SPEED times its pace, alternating sides.
// It moves itself as it always has (it drags itself toward you), so the
// physics rule is untouched; only the direction and timing are new.
//
// WARDEN: THE BRACE. While it winds up a volley it is planted, and planted it
// takes only WARDEN_BRACE of any damage. Hit it between volleys.

/** Seconds between a skirmisher's skips. */
export const SKIP_EVERY = 4.2;
/** Seconds it stands still and shows the lane before it skips. */
export const SKIP_WARN = 0.6;
/** Seconds the lunge lasts. */
export const SKIP_TIME = 0.32;
/** Lunge speed as a multiple of its own pace. */
export const SKIP_SPEED = 7;
/** Share of damage a bracing warden takes. */
export const WARDEN_BRACE = 0.45;

// DUELIST: THE PARRY. Every GUARD_EVERY seconds it raises a guard (GUARD_WARN
// to rise, shown as an arc forming on your side of it), and for GUARD_TIME
// any shot that reaches it is thrown straight back at you as one of its own
// arms. Shots while the guard is down land as always: time them.

/** Seconds between a duelist's guards. */
export const GUARD_EVERY = 4.6;
/** Seconds the guard takes to rise (it does not parry yet). */
export const GUARD_WARN = 0.45;
/** Seconds the guard is up and parrying. */
export const GUARD_TIME = 1.3;
/** A parried shot goes back this many times as fast as a volley arm. */
export const PARRY_SPEED = 1.35;

/** Step a duelist's guard. Returns true on the frame it starts to rise. */
export function stepGuard(k: Sovereign, dt: number): boolean {
  if (k.temper !== "duelist") return false;
  const g = k.guard ??= { cool: GUARD_EVERY, warn: 0, up: 0 };
  if (g.up > 0) { g.up = Math.max(0, g.up - dt); if (g.up === 0) g.cool = GUARD_EVERY; return false; }
  if (g.warn > 0) { g.warn = Math.max(0, g.warn - dt); if (g.warn === 0) g.up = GUARD_TIME; return false; }
  g.cool -= dt;
  if (g.cool > 0) return false;
  g.warn = GUARD_WARN;
  return true;
}

/** Is this king's guard up and parrying right now? */
export function parrying(k: Sovereign): boolean {
  return k.temper === "duelist" && (k.guard?.up ?? 0) > 0;
}

export type SkipPhase = "warn" | "skip" | null;

/**
 * Step a skirmisher's skip. Returns the velocity it moves at this frame when
 * the skip decides (stand still during the tell, lunge during the skip), or
 * null to move as usual. `fresh` is set true on the frame the tell begins.
 * `ready` false (winding a volley) holds a due tell back without stopping
 * the clock.
 */
export function stepSkip(
  k: Sovereign, you: { x: number; y: number }, speed: number, dt: number, ready = true,
): { v: { x: number; y: number } | null; phase: SkipPhase; fresh: boolean } {
  if (k.temper !== "skirmisher") return { v: null, phase: null, fresh: false };
  const s = k.skip ??= { cool: SKIP_EVERY, warn: 0, dash: 0, vx: 0, vy: 0, side: 1 };
  if (s.dash > 0) {
    s.dash = Math.max(0, s.dash - dt);
    return { v: { x: s.vx, y: s.vy }, phase: "skip", fresh: false };
  }
  if (s.warn > 0) {
    s.warn = Math.max(0, s.warn - dt);
    if (s.warn === 0) {
      s.dash = SKIP_TIME;
      s.cool = SKIP_EVERY;
    }
    return { v: { x: 0, y: 0 }, phase: "warn", fresh: false };
  }
  s.cool -= dt;
  // The clock always runs; a new tell waits until it is free to move.
  if (s.cool > 0 || !ready) return { v: null, phase: null, fresh: false };
  // The lane is fixed when the tell starts, so what you are shown is what it does.
  const hx = you.x - k.x, hy = you.y - k.y;
  const r = Math.hypot(hx, hy) || 1e-12;
  const sp = speed * SKIP_SPEED;
  // Across your line, slightly toward you: it cuts past, it does not retreat.
  s.vx = ((-hy * s.side) / r) * sp + (hx / r) * sp * 0.35;
  s.vy = ((hx * s.side) / r) * sp + (hy / r) * sp * 0.35;
  s.side = -s.side;
  s.warn = SKIP_WARN;
  return { v: { x: 0, y: 0 }, phase: "warn", fresh: true };
}

/** Where a skip under way (or shown) ends, for the screen. */
export function skipLane(k: Sovereign): { x: number; y: number } | null {
  const s = k.skip;
  if (!s || (s.warn <= 0 && s.dash <= 0)) return null;
  const left = s.warn > 0 ? SKIP_TIME : s.dash;
  return { x: k.x + s.vx * left, y: k.y + s.vy * left };
}

/** Share of damage this king takes right now (the warden's brace). */
export function braceOf(k: Sovereign, winding: boolean): number {
  return k.temper === "warden" && winding ? WARDEN_BRACE : 1;
}

/** The part of a Run the court reads and writes. */
export interface Courtly {
  court: Sovereign[];
  /** Which plane's throne `throne` is. */
  seat: number;
  throne: Sovereign;
  layer: number;
  bounds: { x: number; y: number; w: number; h: number };
}

/**
 * Where each plane's throne stands. Plane 0 stands at `first` (the landmark
 * siting in run.ts). The others stand on a ring around it, evenly spaced and
 * clamped inside the pool, so each plane's fight happens somewhere different.
 */
export function courtSites(
  first: { x: number; y: number }, n: number,
  b: { x: number; y: number; w: number; h: number }, margin: number,
): Array<{ x: number; y: number }> {
  const out = [first];
  const R = Math.min(b.w, b.h) * COURT_RING;
  for (let i = 1; i < n; i++) {
    const a = -Math.PI / 2 + ((i - 1) / Math.max(1, n - 1)) * Math.PI * 2;
    out.push({
      x: Math.min(Math.max(first.x + Math.cos(a) * R, b.x + margin), b.x + b.w - margin),
      y: Math.min(Math.max(first.y + Math.sin(a) * R, b.y + margin), b.y + b.h - margin),
    });
  }
  return out;
}

/** A fresh court of empty thrones, one per plane. */
export function newCourt(sites: Array<{ x: number; y: number }>): Sovereign[] {
  return sites.map((s) => emptyThrone(s.x, s.y));
}

/**
 * Keep `throne` pointing at the throne of the plane you stand on.
 *
 * `throne` is authoritative for the seat it came from: anything that replaced
 * the object (a save load, an older code path) is written back into the court
 * before the seat moves. Between planes (layer -1) the seat does not move.
 * Returns true when the seat changed.
 */
export function seatCourt(run: Courtly): boolean {
  if (run.court.length === 0) run.court.push(run.throne);
  if (run.seat < 0 || run.seat >= run.court.length) run.seat = 0;
  run.court[run.seat] = run.throne;
  if (run.layer < 0 || run.layer === run.seat || run.layer >= run.court.length) return false;
  run.seat = run.layer;
  run.throne = run.court[run.seat];
  return true;
}

/** Grow the court when the stack opens more planes (new thrones are empty). */
export function padCourt(run: Courtly, planes: number, margin: number): void {
  if (run.court.length >= planes) return;
  const sites = courtSites({ x: run.court[0].x, y: run.court[0].y }, planes, run.bounds, margin);
  for (let i = run.court.length; i < planes; i++) run.court.push(emptyThrone(sites[i].x, sites[i].y));
}

/** Is this king a fight right now? */
export function standing(k: Sovereign): boolean {
  return k.awake && k.hp > 0 && !k.fell;
}

/** Kings you woke that are still up. */
export function kingsLeft(court: Sovereign[]): number {
  return court.filter(standing).length;
}

/** Every king you woke is down, and at least one was woken. */
export function courtFallen(court: Sovereign[]): boolean {
  return court.some((k) => k.awake) && kingsLeft(court) === 0;
}

/** Any throne in the court has been fed. */
export function courtFed(court: Sovereign[]): boolean {
  return court.some((k) => k.fed.length > 0);
}

/**
 * Wake every throne that was fed. Returns how many woke. Two or more make a
 * court, and each king takes its plane's temperament.
 */
export function wakeCourt(court: Sovereign[]): number {
  let n = 0;
  for (const k of court) if (k.fed.length > 0) { k.awake = true; n++; }
  if (n < 2) return n;
  court.forEach((k, i) => {
    if (!k.awake) return;
    const t = temperOf(i, court.length);
    const spec = TEMPERS[t];
    k.temper = t;
    k.pace = spec.pace;
    k.tempo = spec.tempo;
    k.maxHp = Math.max(1, Math.round(k.maxHp * spec.hp));
    k.hp = k.maxHp;
  });
  return n;
}

/** Knit multiplier for a king's temperament. */
function knitOf(k: Sovereign): number {
  return k.temper && k.temper in TEMPERS ? TEMPERS[k.temper as Temper].knit : 1;
}

/** Kings you are not facing wait on their thrones and knit. */
export function knitAbsent(run: Courtly, dt: number): void {
  for (const k of run.court) {
    if (k === run.throne || !standing(k)) continue;
    k.hp = Math.min(k.maxHp, k.hp + k.maxHp * KING_KNIT * knitOf(k) * dt);
  }
}

/**
 * Everything the court was fed, as one sovereign: what the next world is made
 * from. Replays every helping in plane order so mass, freedom, the anchor and
 * the highest group all come out exactly as if one throne had eaten it all.
 * Stands where `at` stands (the last king to fall).
 */
export function unionOf(court: Sovereign[], at: Sovereign): Sovereign {
  const u = emptyThrone(at.x, at.y);
  for (const k of court) for (const hm of k.fed) feed(u, cellFor(hm));
  u.awake = true;
  u.hp = Math.min(u.maxHp, at.hp);
  return u;
}

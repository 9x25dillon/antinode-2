// game/super.ts — super structures stacked across water planes.
//
// ANTINODE II. Placing crystals on the SAME (x, y) lattice site across
// different water planes couples the channel's vertical BAW harmonics into a
// three-dimensional phononic structure. Nothing is chosen from a menu: the
// geometry of what you built decides what it becomes.
//
//   1. PILLAR (2+ planes stacked at one site)
//      A vertical resonator linking the planes it spans. Standing in one makes
//      plane hops free and twice as fast, widens the landing cavitation shock,
//      and restores drive stamina faster. A full-height pillar (3+ planes, or
//      every plane in the channel) is a MONOLITH that periodically pulses a
//      standing-wave ring pinning nearby hunters on every plane it spans.
//
//   2. WAVEGUIDE (2 nearby pillars sharing >= 2 planes)
//      A phononic channel between two pillars. Flung shots passing through it
//      accelerate, pierce harder, pin longer, and resonate an ECHO SHOT onto
//      the other shared water plane(s) at the same instant.
//
//   3. ACOUSTIC WALL (a full-height link, or any link in a 3+ pillar chain)
//      A phononic band-gap barrier stretched between pillars. King volley bolts
//      shatter against it on contact. Hunters trying to cross it are thrown
//      back by radiation pressure and pinned — and as always, nothing dies
//      except by being held.
//
// PHYSICS VERSUS GAMEPLAY. Grouping by lattice site and shared BAW planes is
// the geometry of the stack; the radii, boost multipliers, pulse period and
// hold times below are gameplay and named as such.

import { type Structure } from "./world.js";

// ── gameplay constants ──────────────────────────────────────────────────────

/** Radius of a Pillar's lift & stamina well, m. */
export const PILLAR_REACH = 58e-6;
/** Extra stamina regen multiplier while standing in a Pillar. */
export const PILLAR_STAMINA_BONUS = 0.55;
/** Seconds between a Monolith's standing-wave pinning pulses. */
export const PILLAR_PULSE_EVERY = 2.6;
/** Radius of a Monolith's pinning pulse, m. */
export const PILLAR_PULSE_REACH = 135e-6;
/** Seconds of pin hold landed by a Monolith pulse. */
export const PILLAR_PULSE_HOLD = 0.75;
/** Cavitation reach multiplier when launching from a Pillar. */
export const PILLAR_CAVITATION_MULT = 1.45;

/** Max distance between two Pillars to link into a Waveguide, in lattice pitches. */
export const WAVEGUIDE_MAX_PITCH = 2.75;
/** Half-width of a Waveguide corridor, m. */
export const WAVEGUIDE_WIDTH = 34e-6;
/** Speed multiplier when a flung shot enters a Waveguide. */
export const WAVEGUIDE_SPEED_MULT = 1.65;
/** Extra seconds of pin hold on a Waveguide-boosted shot. */
export const WAVEGUIDE_PIN_BONUS = 0.6;
/** Piercing speed retention for a Waveguide-boosted shot (base is 0.7). */
export const WAVEGUIDE_PIERCE = 0.92;
/** Extra slipstream speed along a Waveguide for the player, m/s. */
export const WAVEGUIDE_DRIFT = 65e-6;

/** Half-thickness of an Acoustic Wall barrier, m. */
export const WALL_THICKNESS = 22e-6;
/** Distance an Acoustic Wall shoves a hunter back, m. */
export const WALL_SHOVE = 36e-6;
/** Seconds of pin hold landed when a hunter hits an Acoustic Wall. */
export const WALL_HOLD = 0.85;

// ── types ───────────────────────────────────────────────────────────────────

export interface Pillar {
  /** Lattice site key "ix,iy". */
  key: string;
  x: number;
  y: number;
  /** Distinct sorted planes spanned by this vertical stack (length >= 2). */
  layers: number[];
  /** True when spanning all planes in the channel (or >= 3 planes). */
  monolith: boolean;
  /** Sum of stacked crystal strengths. */
  strength: number;
  cells: Structure[];
}

export interface Span {
  a: number;
  b: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  /** Planes shared by both endpoint pillars (length >= 2). */
  layers: number[];
  /** True when this waveguide span ALSO projects an Acoustic Wall. */
  wall: boolean;
}

export interface SuperNet {
  pillars: Pillar[];
  spans: Span[];
}

export const EMPTY_SUPERS: SuperNet = { pillars: [], spans: [] };

// ── geometry ────────────────────────────────────────────────────────────────

/**
 * Derive all Pillars, Waveguides and Acoustic Walls from the placed structures.
 * Pure and cheap (O(N + P^2) where P is the pillar count), so it never needs
 * to be stored in save files.
 */
export function computeSupers(
  structures: readonly Structure[],
  pitch: number,
  mode: number,
): SuperNet {
  if (structures.length < 2 || !(pitch > 0)) return EMPTY_SUPERS;

  const bySite = new Map<string, Structure[]>();
  for (const s of structures) {
    const ix = Math.round(s.x / pitch);
    const iy = Math.round(s.y / pitch);
    const key = `${ix},${iy}`;
    let list = bySite.get(key);
    if (!list) { list = []; bySite.set(key, list); }
    list.push(s);
  }

  const fullHeight = Math.max(3, Math.round(mode));
  const pillars: Pillar[] = [];

  for (const [key, cells] of bySite) {
    if (cells.length < 2) continue;
    const layerSet = new Set<number>();
    let sx = 0, sy = 0, strength = 0;
    for (const c of cells) {
      layerSet.add(c.layer);
      sx += c.x;
      sy += c.y;
      strength += c.strength;
    }
    if (layerSet.size < 2) continue;
    const layers = [...layerSet].sort((a, b) => a - b);
    pillars.push({
      key,
      x: sx / cells.length,
      y: sy / cells.length,
      layers,
      monolith: layers.length >= fullHeight,
      strength,
      cells,
    });
  }

  if (pillars.length < 2) return { pillars, spans: [] };

  const maxSpan = pitch * WAVEGUIDE_MAX_PITCH;
  const spans: Span[] = [];
  const adj: number[][] = pillars.map(() => []);

  for (let i = 0; i < pillars.length; i++) {
    for (let j = i + 1; j < pillars.length; j++) {
      const a = pillars[i], b = pillars[j];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < 1e-9 || d > maxSpan) continue;
      const shared = a.layers.filter((l) => b.layers.includes(l));
      if (shared.length < 2) continue;
      spans.push({
        a: i, b: j,
        x1: a.x, y1: a.y, x2: b.x, y2: b.y,
        layers: shared,
        wall: a.monolith && b.monolith,
      });
      adj[i].push(j);
      adj[j].push(i);
    }
  }

  // Any connected component of 3+ pillars also raises an Acoustic Wall along its spans.
  const visited = new Uint8Array(pillars.length);
  const compSize = new Int32Array(pillars.length);
  for (let i = 0; i < pillars.length; i++) {
    if (visited[i]) continue;
    const stack = [i];
    const group: number[] = [];
    visited[i] = 1;
    while (stack.length > 0) {
      const u = stack.pop()!;
      group.push(u);
      for (const v of adj[u]) {
        if (!visited[v]) { visited[v] = 1; stack.push(v); }
      }
    }
    for (const u of group) compSize[u] = group.length;
  }

  for (const sp of spans) {
    if (compSize[sp.a] >= 3) sp.wall = true;
  }

  return { pillars, spans };
}

// ── spatial queries ─────────────────────────────────────────────────────────

/** Closest point info from (px, py) to segment (x1, y1)-(x2, y2). */
export function pointToSegment(
  px: number, py: number,
  x1: number, y1: number,
  x2: number, y2: number,
): { dist: number; t: number; nx: number; ny: number; tx: number; ty: number } {
  const dx = x2 - x1, dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const len = Math.sqrt(len2) || 1;
  const tx = dx / len, ty = dy / len;
  const t = len2 > 1e-18 ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2)) : 0;
  const cx = x1 + dx * t, cy = y1 + dy * t;
  const rx = px - cx, ry = py - cy;
  const dist = Math.hypot(rx, ry);
  const nx = dist > 1e-12 ? rx / dist : -ty;
  const ny = dist > 1e-12 ? ry / dist : tx;
  return { dist, t, nx, ny, tx, ty };
}

/** The Pillar covering (x, y), optionally requiring it to span `layer`. */
export function pillarAt(
  net: SuperNet, x: number, y: number, layer?: number,
): Pillar | null {
  for (const p of net.pillars) {
    if (layer !== undefined && !p.layers.includes(layer)) continue;
    if (Math.hypot(p.x - x, p.y - y) <= PILLAR_REACH) return p;
  }
  return null;
}

/** The Waveguide span covering (x, y) on `layer`, or null. */
export function waveguideAt(
  net: SuperNet, x: number, y: number, layer: number,
): { span: Span; tx: number; ty: number } | null {
  for (const sp of net.spans) {
    if (!sp.layers.includes(layer)) continue;
    const hit = pointToSegment(x, y, sp.x1, sp.y1, sp.x2, sp.y2);
    if (hit.dist <= WAVEGUIDE_WIDTH) return { span: sp, tx: hit.tx, ty: hit.ty };
  }
  return null;
}

/** Whether (x, y) strikes an Acoustic Wall (pass `layer = null` for all-plane bolts). */
export function wallHit(
  net: SuperNet, x: number, y: number, layer: number | null, pad = 0,
): { span: Span; nx: number; ny: number } | null {
  const reach = WALL_THICKNESS + pad;
  for (const sp of net.spans) {
    if (!sp.wall) continue;
    if (layer !== null && !sp.layers.includes(layer)) continue;
    const hit = pointToSegment(x, y, sp.x1, sp.y1, sp.x2, sp.y2);
    if (hit.dist <= reach) return { span: sp, nx: hit.nx, ny: hit.ny };
  }
  return null;
}

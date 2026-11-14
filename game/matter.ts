// game/matter.ts — you, as the field that could not leave.
//
// ANTINODE II, SLICE 3. In the first game the bound field was somebody else:
// a mode stranded inside the matter by its own world's lattice, and you freed
// it from outside by building a crystal whose band gap held its frequency
// (bound.ts). Here you can go and BE it. Find it on the floor plane, sink into
// it, and you drop out of the water and into the matter as that mode.
//
// INSIDE, THE ONLY THING YOU ARE IS A FREQUENCY. The matter is a patchwork of
// phononic crystal domains, and what each one does to you is decided by one
// comparison against src/bands.ts:
//
//     its complete gap CONTAINS your frequency  -> a WALL. No propagating
//         solution exists in it at your frequency, so you cannot go in. And
//         for the same reason nothing of you can LEAK into it.
//
//     its gap does not                           -> a PASSBAND. You can travel
//         through it, and you can also radiate into it.
//
// That second half is the whole game. A mode is held together by what will not
// carry it. A corridor with walls on both sides is a waveguide: you travel
// along it and lose almost nothing. Open passband on every side is a mode
// radiating away: you dissolve in seconds. So the gap that imprisons you is
// also the only thing keeping you whole — which is the bound field's story told
// from the inside.
//
// RETUNING IS THE ONLY VERB. You do not choose where walls are; you choose your
// frequency, and every domain on the map answers at once. A corridor walled for
// one frequency is open field at another. Getting through is finding the right
// frequency for each stretch and changing it somewhere safe.
//
// AND THE THIRD DIMENSION IS A FREQUENCY TOO. The matter is a stack of three
// strata. Between two of them lies a slab, and a slab carries a mode across its
// thickness only at its own thickness resonance — fields.bawResonance, the
// same h = lambda/2 that sets the planes in the water. So you cannot climb. You
// tune to the slab's resonance and it carries you.
//
// PHYSICS VERSUS GAMEPLAY, named as elsewhere in this repo. The gaps are the
// plane-wave solver's own output for silica rods in this world's water, and the
// slab resonances are bawResonance; neither was tuned. The leak rates, speeds
// and the map are gameplay and say so.

import { type Medium } from "../src/gorkov.js";
import { completeGap } from "../src/bands.js";
import { bawResonance } from "../src/fields.js";
import { rng } from "./wave.js";
import { SKELETON } from "./bound.js";

// ── the map ─────────────────────────────────────────────────────────────────

export const COLS = 13;
export const ROWS = 9;
export const STRATA = 3;

/** Tile codes. Plain numbers so the map saves as JSON with no translation. */
export const OPEN = 0;      // no crystal: passband at every frequency
export const SOLID = 1;     // bedrock: a wall at every frequency
export const PORT = 2;      // the surface coupler: reach it and you radiate out free
export const CRYSTAL = 10;  // CRYSTAL + b is a domain of crystal type b

/**
 * Where each crystal type's gap sits, as a multiple of the bound frequency.
 *
 * Gameplay, the one design choice in the physics: which lattice constants the
 * matter is made of. Everything else follows from the solver. At a filling
 * fraction of 0.48 silica in water the complete gap is about 10 per cent wide,
 * so three types centred this far apart never overlap and each one walls a
 * different band.
 */
export const BAND_CENTRES = [0.78, 1.0, 1.25] as const;
export const FILL = 0.48;

/**
 * Slab thickness resonances, as a multiple of the bound frequency: the lift
 * from stratum 0 to 1, and from 1 to 2. They sit between the crystal bands, so
 * while you are tuned to a lift every crystal on the map is passband — which is
 * why lifts are cut into vaults of bedrock.
 */
export const LIFT_RATIOS = [0.88, 1.12] as const;
/** How close to a slab's resonance you must be for it to carry you, relative. */
export const LIFT_TOL = 0.025;
/** How long the slab takes to carry you across, s. Nothing leaks meanwhile. */
export const LIFT_TIME = 0.5;

/** The tuning range, as multiples of the bound frequency. */
export const TUNE_MIN = 0.62;
export const TUNE_MAX = 1.42;
/** Full-stick retune rate, bound frequencies per second. */
export const SLEW = 0.3;

/** Travel speed in tiles per second (the group velocity, as gameplay). */
export const SPEED = 3.2;
/** Your extent, in tiles. */
export const RADIUS = 0.3;

/** Coherence lost per second in a corridor: you cannot wander forever. */
export const LEAK_BASE = 0.008;
/** Lost per second per open side beyond two. Open field is 2 extra: 0.46/s. */
export const LEAK_PER_SIDE = 0.22;
/** Regained per second in a sealed cavity (no open side): a resonator. */
export const CAVITY_REGEN = 0.12;
/** Regained per second at a dead end (one open side): a resonator with one
 *  leaky mirror, which still stores more than it loses. Every vault is one. */
export const DEAD_END_REGEN = 0.04;
/** Lost when a retune closes the domain you are standing in around you. */
export const SQUEEZE = 0.35;

export interface Gap { lo: number; hi: number }

// ── what else lives in the matter ───────────────────────────────────────────
//
// Everything in here obeys the rule you do: it exists only where its domain
// carries waves. Retune its domain into a wall and it is HELD there — crushed,
// which is the only way anything dies in this game — and you take a little of
// it back. Gameplay, all of it, and named as such.

export type WraithKind = "scatterer" | "absorber" | "echo";

export interface Wraith {
  kind: WraithKind;
  x: number;
  y: number;
  layer: number;
  /** Where a scatterer is heading: a tile centre. */
  tx: number;
  ty: number;
  /** Seconds before it can touch you again. */
  cool: number;
  /** Seconds it has been held inside a wall. */
  held: number;
  alive: boolean;
}

/** A scatterer's speed, tiles per second: slower than you, so it can be outrun. */
export const SCATTER_SPEED = 1.5;
/** What a touch costs you. */
export const SCATTER_HIT = 0.18;
export const ECHO_HIT = 0.18;
/** An absorber drains this per second while you are within ABSORB_REACH tiles. */
export const ABSORB_RATE = 0.08;
export const ABSORB_REACH = 1.6;
/** How far behind you your echo follows, s. */
export const ECHO_DELAY = 2.5;
/** What crushing one gives back. */
export const CRUSH_GAIN = 0.08;
/**
 * How long a wall must hold one before it is crushed, s. Longer than a sweep
 * takes to cross a gap at full tuning speed (a 10% gap at 0.3/s is a third of
 * a second), so passing through a band on the way to another never kills
 * anything: crushing is something you choose to do and hold.
 */
export const CRUSH_TIME = 0.6;
/** After a touch, how long before it can touch you again, s. */
export const TOUCH_COOL = 2.5;

// ── the Keeper (stratum 3) ──────────────────────────────────────────────────
//
// The port does not open for free. Three cores pin it shut, each sitting in a
// domain of a different band near the top stratum's middle vault — the one
// place up there that is sealed at every tuning. Each core is crushed the
// matter's way, held in a wall for CRUSH_TIME, but only from within
// KEEPER_REACH: your frequency walls the whole stratum, but a mode only DRIVES
// what is near it. So you cycle through all three bands, and every band you
// leave is a corridor you just opened. While any core lives the Keeper pulses,
// and a pulse only misses you in a dead end or a sealed pocket. Gameplay, all of it.

export const KEEPER_REACH = 3.5;
/** Seconds between pulses, and the wind-up that telegraphs one. */
export const PULSE_EVERY = 5;
export const PULSE_WIND = 1.0;
/** How fast a pulse front travels, tiles/s, how far it goes, and what it costs. */
export const PULSE_SPEED = 5;
export const PULSE_RANGE = 7;
export const PULSE_HIT = 0.12;
/** Each live core drains this per second within CORE_REACH. */
export const CORE_DRAIN = 0.03;
export const CORE_REACH = 2.5;
/** What bringing the Keeper down gives back. */
export const KEEPER_GAIN = 0.3;

export interface Core { col: number; row: number; band: number; held: number; alive: boolean }

export interface Keeper {
  layer: number;
  cores: Core[];
  /** Its centre, tiles: where its body is drawn and its pulses start. */
  x: number;
  y: number;
  /** Seconds to the next pulse's wind-up ending; negative while a front is out. */
  beat: number;
  /** Radius of the pulse front in flight, tiles, or -1. */
  front: number;
  /** Whether this front already hit you. */
  struck: boolean;
}
/** Contact distance, tiles. */
export const TOUCH = 0.55;

/** One stop of the route the map was cut around: where, and what tuning. */
export interface Waypoint {
  layer: number;
  col: number;
  row: number;
  /** The tuning that walls the stretch ending here, rad/s. */
  omega: number;
}

export interface Matter {
  /** The bound frequency, rad/s — the frequency this world strands. */
  omega0: number;
  /** Your frequency now, rad/s. */
  omega: number;
  /** Complete gap of each crystal type, rad/s, from bands.completeGap. */
  gaps: Gap[];
  /** Lattice constant of each crystal type, m. */
  spacing: number[];
  /** Slab resonance per interface, rad/s. */
  lifts: number[];
  /** tiles[layer][row * COLS + col]. */
  tiles: number[][];
  /** Your position in tile units: tile (c, r) spans [c, c+1) x [r, r+1). */
  x: number;
  y: number;
  layer: number;
  /** 1 whole, 0 dissolved. */
  coherence: number;
  /** A slab carrying you, or null. */
  lift: { from: number; to: number; t: number } | null;
  /** The route the map was cut around, in order. Never shown; tests walk it. */
  route: Waypoint[];
  /** What else lives here. */
  wraiths: Wraith[];
  /** Where you have been, sampled, for your echo to follow. */
  trail: Array<{ x: number; y: number; layer: number; t: number }>;
  /** The port's guardian, or null once it is down (or on a map without one). */
  keeper: Keeper | null;
  t: number;
  outcome: "escaped" | "dissolved" | null;
}

/** What the matter reports back. The run turns these into its own events. */
export type MatterEv =
  | { kind: "squeezed" }
  | { kind: "touched"; by: WraithKind | "pulse" }
  | { kind: "pulse-wind" }
  | { kind: "core-crushed"; left: number }
  | { kind: "keeper-down" }
  | { kind: "crushed"; by: WraithKind; x: number; y: number }
  | { kind: "lifted"; layer: number }
  | { kind: "lift-refused"; text: string }
  | { kind: "escaped" }
  | { kind: "dissolved" };

export interface MatterInput {
  move: { x: number; y: number };
  /** -1..1, held: retune down or up. */
  tune?: number;
  /** -1, 0 or +1, edge-triggered: ask the slab below or above to carry you. */
  rise?: number;
  /** Multiplier on leakage (a grown PHANTOM leaks less). Absent is 1. Healing is untouched. */
  leak?: number;
  /** Multiplier on tuning speed. Absent is 1. */
  slew?: number;
}

// ── physics ─────────────────────────────────────────────────────────────────

/** The reference lattice the gap is solved at once and then scaled from. */
const A0 = 100e-6;

/**
 * Each crystal type's gap and lattice constant, for this water.
 *
 * Solved ONCE, at one lattice constant: a complete gap of a fixed geometry
 * scales exactly as 1/a (the wave equation has no length scale but a), so the
 * spacing that centres the gap on a target frequency is a ratio, not a search.
 */
export function crystalTypes(omega0: number, medium: Medium): { gaps: Gap[]; spacing: number[] } {
  const g0 = completeGap({ a: A0, geometry: "circle", fill: FILL, inclusion: SKELETON, matrix: medium }, 1, 2, 4);
  if (!g0) throw new Error("no complete gap at the matter's filling fraction in this water");
  const mid0 = (g0.lo + g0.hi) / 2;
  const gaps: Gap[] = [];
  const spacing: number[] = [];
  for (const k of BAND_CENTRES) {
    const a = (A0 * mid0) / (k * omega0);   // gap(a) = gap(A0) * A0 / a
    spacing.push(a);
    gaps.push({ lo: (g0.lo * A0) / a, hi: (g0.hi * A0) / a });
  }
  return { gaps, spacing };
}

/**
 * The slab resonances, rad/s.
 *
 * bawResonance at the fundamental: f = c / 2h. The bound frequency is the
 * Bragg frequency of the world's pitch, omega0 = pi c / pitch, so a slab
 * pitch / r thick resonates at exactly r * omega0.
 */
export function liftFrequencies(pitch: number, medium: Medium): number[] {
  return LIFT_RATIOS.map((r) => 2 * Math.PI * bawResonance({ width: pitch / r, medium, mode: 1 }));
}

export function tileAt(m: Matter, layer: number, col: number, row: number): number {
  if (layer < 0 || layer >= STRATA || col < 0 || col >= COLS || row < 0 || row >= ROWS) return SOLID;
  return m.tiles[layer][row * COLS + col];
}

/** Is this tile a wall to a mode at omega? */
export function wallAt(m: Matter, layer: number, col: number, row: number, omega = m.omega): boolean {
  const t = tileAt(m, layer, col, row);
  if (t === SOLID) return true;
  // While the Keeper stands, its cores pin the port shut.
  if (t === PORT) return !!m.keeper && m.keeper.layer === layer;
  if (t === OPEN) return false;
  const g = m.gaps[t - CRYSTAL];
  return omega > g.lo && omega < g.hi;
}

/** How many of a tile's four sides are passband at omega. */
export function openSides(m: Matter, layer: number, col: number, row: number, omega = m.omega): number {
  let n = 0;
  if (!wallAt(m, layer, col - 1, row, omega)) n++;
  if (!wallAt(m, layer, col + 1, row, omega)) n++;
  if (!wallAt(m, layer, col, row - 1, omega)) n++;
  if (!wallAt(m, layer, col, row + 1, omega)) n++;
  return n;
}

/** Coherence change per second on that tile: negative is leaking. */
export function leakRate(m: Matter, layer: number, col: number, row: number, omega = m.omega): number {
  const open = openSides(m, layer, col, row, omega);
  if (open === 0) return CAVITY_REGEN;
  if (open === 1) return DEAD_END_REGEN;
  return -(LEAK_BASE + LEAK_PER_SIDE * Math.max(0, open - 2));
}

/** Which interface a move from `layer` in direction `dir` crosses, or -1. */
function interfaceOf(layer: number, dir: number): number {
  const to = layer + dir;
  if (to < 0 || to >= STRATA) return -1;
  return dir > 0 ? layer : to;
}

/** Is omega close enough to that interface's slab resonance to be carried? */
export function onLift(m: Matter, iface: number, omega = m.omega): boolean {
  return iface >= 0 && Math.abs(omega - m.lifts[iface]) < LIFT_TOL * m.omega0;
}

// ── building one ────────────────────────────────────────────────────────────

/**
 * A matter, cut around a route that is guaranteed to get out.
 *
 * Each stratum is crossed in two stretches, each a corridor of OPEN tiles whose
 * sides are a crystal type that walls a different band. Every stretch ends in a
 * vault — a tile sealed by bedrock on its other sides — because that is where a
 * retune is safe: while you sweep through the frequencies between bands, every
 * crystal on the map is passband and only bedrock holds you. The last stretch
 * of the top stratum ends at the port. Everything off the route is noise:
 * domains of every type, open water and bedrock, so a wrong tuning puts you in
 * open field rather than in a tidy maze.
 */
export function buildMatter(seed: number, omega0: number, medium: Medium, pitch: number): Matter {
  const { gaps, spacing } = crystalTypes(omega0, medium);
  const lifts = liftFrequencies(pitch, medium);
  const rand = rng(seed);
  const pick = (n: number) => Math.floor(rand() * n);

  for (let attempt = 0; attempt < 200; attempt++) {
    const tiles: number[][] = [];
    for (let l = 0; l < STRATA; l++) {
      const layer: number[] = [];
      for (let i = 0; i < COLS * ROWS; i++) {
        const c = i % COLS, r = Math.floor(i / COLS);
        const edge = c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1;
        const u = rand();
        layer.push(edge ? SOLID : u < 0.5 ? CRYSTAL + pick(3) : u < 0.75 ? OPEN : SOLID);
      }
      tiles.push(layer);
    }

    // Start at the left, end at the right; each stratum's lift spot is the
    // next one's start, because a slab carries you straight up.
    const route: Waypoint[] = [];
    let at = { col: 1, row: 1 + pick(ROWS - 2) };
    let lastBand = -1;
    let ok = true;
    const start = { ...at };
    for (let l = 0; l < STRATA && ok; l++) {
      const end = l === STRATA - 1
        ? { col: COLS - 2, row: 1 + pick(ROWS - 2) }
        : { col: 2 + pick(COLS - 4), row: 1 + pick(ROWS - 2) };
      const mid = { col: 1 + pick(COLS - 2), row: 1 + pick(ROWS - 2) };
      const legA = lPath(at, mid, rand() < 0.5);
      const legB = lPath(mid, end, rand() < 0.5);
      const path = [...legA, ...legB.slice(1)];
      if (!simple(path) || path.length < 6) { ok = false; break; }
      let bA = pick(3);
      if (bA === lastBand) bA = (bA + 1) % 3;
      let bB = pick(3);
      if (bB === bA) bB = (bB + 1 + pick(2)) % 3;
      lastBand = bB;
      carve(tiles[l], legA, bA, legB, bB, path);
      const bandOmega = (b: number) => BAND_CENTRES[b] * omega0;
      route.push({ layer: l, col: mid.col, row: mid.row, omega: bandOmega(bA) });
      route.push({ layer: l, col: end.col, row: end.row, omega: bandOmega(bB) });
      if (l === STRATA - 1) tiles[l][end.row * COLS + end.col] = PORT;
      at = end;
    }
    if (!ok) continue;

    // Lift spots must be open on both sides of the slab, and sealed on the
    // stratum you arrive in except along its own corridor.
    const m: Matter = {
      omega0, omega: BAND_CENTRES[1] * omega0, gaps, spacing, lifts, tiles,
      x: start.col + 0.5, y: start.row + 0.5, layer: 0, coherence: 1,
      lift: null, route, t: 0, outcome: null, wraiths: [], trail: [], keeper: null,
    };
    m.omega = route[0].omega;
    if (!solvable(m)) continue;
    if (!guard(m, rand)) continue;
    populate(m, rand);
    return m;
  }
  throw new Error("could not cut a solvable matter");
}

type Cell = { col: number; row: number };

/**
 * Seat the Keeper: three cores, one per band, in domains within reach of the
 * top stratum's middle vault (route[4]) but never on the corridor or its walls,
 * so the route itself is unchanged. A noise tile is re-cut to the band it needs.
 * The map must still be solvable with the cores gone (the port opens then), and
 * every core must be crushable from the vault.
 */
function guard(m: Matter, rand: () => number): boolean {
  const l = STRATA - 1;
  const vault = m.route[2 * l];
  const layer = m.tiles[l];
  const isOpen = (c: number, r: number) => layer[r * COLS + c] === OPEN || layer[r * COLS + c] === PORT;
  const besideOpen = (c: number, r: number) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dc, dr]) => {
    const cc = c + dc, rr = r + dr;
    return cc >= 0 && rr >= 0 && cc < COLS && rr < ROWS && isOpen(cc, rr);
  });
  const spots: Cell[] = [];
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      const d = Math.hypot(c - vault.col, r - vault.row);
      if (d < 1.5 || d > KEEPER_REACH - 0.6) continue;
      if (isOpen(c, r) || besideOpen(c, r)) continue;   // not on a corridor, not one of its walls
      spots.push({ col: c, row: r });
    }
  }
  if (spots.length < 3) return false;
  const cores: Core[] = [];
  const bands = [0, 1, 2];
  for (const band of bands) {
    const c = spots.splice(Math.floor(rand() * spots.length), 1)[0];
    layer[c.row * COLS + c.col] = CRYSTAL + band;
    cores.push({ col: c.col, row: c.row, band, held: 0, alive: true });
  }
  const cx = cores.reduce((a, c) => a + c.col + 0.5, 0) / 3, cy = cores.reduce((a, c) => a + c.row + 0.5, 0) / 3;
  m.keeper = null;
  if (!solvable(m)) return false;
  m.keeper = { layer: l, cores, x: cx, y: cy, beat: PULSE_EVERY, front: -1, struck: false };
  return true;
}

/** The Keeper's turn: cores held in walls near you crack, the rest drain you, and it pulses. */
function keep(m: Matter, dt: number, ev: MatterEv[]): void {
  const k = m.keeper;
  if (!k || m.layer !== k.layer) return;
  for (const c of k.cores) {
    if (!c.alive) continue;
    const d = Math.hypot(c.col + 0.5 - m.x, c.row + 0.5 - m.y);
    const walled = d <= KEEPER_REACH && wallAt(m, k.layer, c.col, c.row);
    c.held = walled ? c.held + dt : Math.max(0, c.held - dt * 2);
    if (c.held >= CRUSH_TIME) {
      c.alive = false;
      m.coherence = Math.min(1, m.coherence + CRUSH_GAIN);
      ev.push({ kind: "core-crushed", left: k.cores.filter((q) => q.alive).length });
    } else if (d < CORE_REACH) {
      m.coherence -= CORE_DRAIN * dt;
    }
  }
  if (k.cores.every((c) => !c.alive)) {
    m.keeper = null;
    m.coherence = Math.min(1, m.coherence + KEEPER_GAIN);
    ev.push({ kind: "keeper-down" });
    return;
  }
  // The pulse: a wind-up you can read, then a front that sweeps outward.
  if (k.front < 0) {
    const was = k.beat;
    k.beat -= dt;
    if (was > PULSE_WIND && k.beat <= PULSE_WIND) ev.push({ kind: "pulse-wind" });
    if (k.beat <= 0) { k.front = 0; k.struck = false; }
    return;
  }
  k.front += PULSE_SPEED * dt;
  const d = Math.hypot(m.x - k.x, m.y - k.y);
  if (!k.struck && Math.abs(d - k.front) < 0.5) {
    k.struck = true;
    // A dead end or a sealed pocket is a resonator that shrugs the front off.
    if (openSides(m, m.layer, Math.floor(m.x), Math.floor(m.y)) > 1) {
      m.coherence -= PULSE_HIT;
      ev.push({ kind: "touched", by: "pulse" });
    }
  }
  if (k.front > PULSE_RANGE) { k.front = -1; k.beat = PULSE_EVERY; }
}

/**
 * Put life in it: per stratum, scatterers on open tiles away from where you
 * arrive, and absorbers in crystal domains beside the route but not walling it.
 * Each echo is one per stratum above the first, waiting at the arrival point
 * until you have been there long enough to have a past.
 */
function populate(m: Matter, rand: () => number): void {
  const vault = new Set<string>();
  for (const w of m.route) vault.add(`${w.layer},${w.col},${w.row}`);
  vault.add(`0,${Math.floor(m.x)},${Math.floor(m.y)}`);
  const arrive = [{ col: Math.floor(m.x), row: Math.floor(m.y) }, ...m.route.filter((_, i) => i % 2 === 1)];
  for (let l = 0; l < STRATA; l++) {
    const a = arrive[l];
    const open: Cell[] = [];
    const crystal: Cell[] = [];
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        const v = m.tiles[l][r * COLS + c];
        const far = Math.abs(c - a.col) + Math.abs(r - a.row) >= 4;
        if (v === OPEN && far && !vault.has(`${l},${c},${r}`)) open.push({ col: c, row: r });
        if (v >= CRYSTAL && far) crystal.push({ col: c, row: r });
      }
    }
    const take = (list: Cell[]) => list.splice(Math.floor(rand() * list.length), 1)[0];
    for (let i = 0; i < (l === STRATA - 1 ? 2 : 1) && open.length; i++) {
      const c = take(open);
      m.wraiths.push({ kind: "scatterer", x: c.col + 0.5, y: c.row + 0.5, layer: l, tx: c.col + 0.5, ty: c.row + 0.5, cool: 0, held: 0, alive: true });
    }
    // Absorbers sit in a domain of the one band this stratum's route does NOT
    // use, near the route: the right tuning never kills one, so crushing it
    // means giving up your own corridor walls for as long as it takes.
    const used = new Set(m.route.filter((w) => w.layer === l).map((w) => BAND_CENTRES.findIndex((k) => Math.abs(k * m.omega0 - w.omega) < 1e-6 * m.omega0)));
    const nearRoute = crystal.filter((c) => !used.has(m.tiles[l][c.row * COLS + c.col] - CRYSTAL)
      && m.route.some((w) => w.layer === l && Math.abs(w.col - c.col) + Math.abs(w.row - c.row) <= 3));
    if (nearRoute.length) {
      const c = take(nearRoute);
      m.wraiths.push({ kind: "absorber", x: c.col + 0.5, y: c.row + 0.5, layer: l, tx: 0, ty: 0, cool: 0, held: 0, alive: true });
    }
    if (l > 0) m.wraiths.push({ kind: "echo", x: a.col + 0.5, y: a.row + 0.5, layer: l, tx: 0, ty: 0, cool: ECHO_DELAY, held: 0, alive: true });
  }
}

/** An L-shaped Manhattan path, inclusive of both ends. */
function lPath(a: Cell, b: Cell, horizontalFirst: boolean): Cell[] {
  const out: Cell[] = [{ ...a }];
  const cur = { ...a };
  const walk = (axis: "col" | "row", to: number) => {
    while (cur[axis] !== to) {
      cur[axis] += Math.sign(to - cur[axis]);
      out.push({ ...cur });
    }
  };
  if (horizontalFirst) { walk("col", b.col); walk("row", b.row); } else { walk("row", b.row); walk("col", b.col); }
  return out;
}

/** No tile twice, and no tile touching the path except its own neighbours on it. */
function simple(path: Cell[]): boolean {
  const key = (c: Cell) => c.row * COLS + c.col;
  const index = new Map<number, number>();
  for (const [i, c] of path.entries()) {
    if (index.has(key(c))) return false;
    index.set(key(c), i);
  }
  for (const [i, c] of path.entries()) {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const j = index.get(key({ col: c.col + dc, row: c.row + dr }));
      if (j !== undefined && Math.abs(j - i) !== 1) return false;
    }
  }
  return true;
}

function carve(layer: number[], legA: Cell[], bA: number, legB: Cell[], bB: number, path: Cell[]): void {
  const key = (c: Cell) => c.row * COLS + c.col;
  const on = new Set(path.map(key));
  const flankOf = new Map<number, number>();
  const flank = (leg: Cell[], band: number) => {
    for (const c of leg) {
      for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const n = { col: c.col + dc, row: c.row + dr };
        if (n.col <= 0 || n.row <= 0 || n.col >= COLS - 1 || n.row >= ROWS - 1) continue;
        const k = key(n);
        if (on.has(k)) continue;
        const prev = flankOf.get(k);
        flankOf.set(k, prev === undefined || prev === band ? band : -1);
      }
    }
  };
  flank(legA, bA);
  flank(legB, bB);
  for (const [k, band] of flankOf) layer[k] = band < 0 ? SOLID : CRYSTAL + band;
  // Vaults: the start of the stratum, the change of stretch, and the end.
  const vaults = [legA[0], legB[0], legB[legB.length - 1]];
  for (const v of vaults) {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n = { col: v.col + dc, row: v.row + dr };
      if (n.col < 0 || n.row < 0 || n.col >= COLS || n.row >= ROWS) continue;
      if (!on.has(key(n))) layer[key(n)] = SOLID;
    }
  }
  for (const c of path) layer[key(c)] = OPEN;
}

/**
 * Can a mode get from the start to the port at all?
 *
 * A search over (stratum, tile, tuning), with tunings sampled at every band
 * centre and every lift, ignoring leakage. The constructed route always passes;
 * this is the check that nothing carved later closed it.
 */
export function solvable(m: Matter): boolean {
  // The Keeper's seal is not a wall for this question: `guard` only seats one
  // whose cores can all be crushed from the top vault, which is on the route.
  const keeper = m.keeper;
  m.keeper = null;
  try { return reachable(m); } finally { m.keeper = keeper; }
}

function reachable(m: Matter): boolean {
  const tunings = [...BAND_CENTRES.map((k) => k * m.omega0), ...m.lifts];
  const start = { l: m.layer, c: Math.floor(m.x), r: Math.floor(m.y) };
  const seen = new Set<string>();
  const queue: Array<{ l: number; c: number; r: number; w: number }> = [];
  for (let w = 0; w < tunings.length; w++) {
    if (!wallAt(m, start.l, start.c, start.r, tunings[w])) queue.push({ ...start, w });
  }
  while (queue.length) {
    const s = queue.shift()!;
    const k = `${s.l},${s.c},${s.r},${s.w}`;
    if (seen.has(k)) continue;
    seen.add(k);
    if (tileAt(m, s.l, s.c, s.r) === PORT) return true;
    const om = tunings[s.w];
    for (let w = 0; w < tunings.length; w++) {
      if (w !== s.w && !wallAt(m, s.l, s.c, s.r, tunings[w])) queue.push({ ...s, w });
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      if (!wallAt(m, s.l, s.c + dc, s.r + dr, om)) queue.push({ ...s, c: s.c + dc, r: s.r + dr });
    }
    for (const dir of [-1, 1]) {
      const iface = interfaceOf(s.l, dir);
      if (onLift(m, iface, om) && !wallAt(m, s.l + dir, s.c, s.r, om)) queue.push({ ...s, l: s.l + dir });
    }
  }
  return false;
}

// ── a frame ─────────────────────────────────────────────────────────────────

/** Would a body of RADIUS centred at (x, y) overlap a wall? */
function blocked(m: Matter, x: number, y: number): boolean {
  for (let c = Math.floor(x - RADIUS); c <= Math.floor(x + RADIUS); c++) {
    for (let r = Math.floor(y - RADIUS); r <= Math.floor(y + RADIUS); r++) {
      if (!wallAt(m, m.layer, c, r)) continue;
      // Circle against the tile's square.
      const nx = Math.max(c, Math.min(x, c + 1)), ny = Math.max(r, Math.min(y, r + 1));
      if (Math.hypot(x - nx, y - ny) < RADIUS) return true;
    }
  }
  return false;
}

/** The nearest tile centre that is passband now, within two tiles, or null. */
function nearestOpen(m: Matter): { x: number; y: number } | null {
  const c0 = Math.floor(m.x), r0 = Math.floor(m.y);
  let best: { x: number; y: number } | null = null;
  let bestD = Infinity;
  for (let dc = -2; dc <= 2; dc++) {
    for (let dr = -2; dr <= 2; dr++) {
      if (wallAt(m, m.layer, c0 + dc, r0 + dr)) continue;
      const x = c0 + dc + 0.5, y = r0 + dr + 0.5;
      const d = Math.hypot(x - m.x, y - m.y);
      if (d < bestD) { bestD = d; best = { x, y }; }
    }
  }
  return best;
}

/** Advance everything else living in the matter. */
function live(m: Matter, dt: number, ev: MatterEv[]): void {
  m.trail.push({ x: m.x, y: m.y, layer: m.layer, t: m.t });
  while (m.trail.length > 2 && m.trail[0].t < m.t - ECHO_DELAY - 0.5) m.trail.shift();
  for (const w of m.wraiths) {
    if (!w.alive) continue;
    if (w.cool > 0) w.cool = Math.max(0, w.cool - dt);
    // Held where nothing propagates, on your stratum, for long enough: crushed.
    // Your frequency is what makes the wall, so it only reaches where you are.
    const walled = w.layer === m.layer && wallAt(m, w.layer, Math.floor(w.x), Math.floor(w.y));
    w.held = walled ? w.held + dt : Math.max(0, w.held - dt * 2);
    if (walled) {
      if (w.held >= CRUSH_TIME) {
        w.alive = false;
        m.coherence = Math.min(1, m.coherence + CRUSH_GAIN);
        ev.push({ kind: "crushed", by: w.kind, x: w.x, y: w.y });
      }
      continue;   // held things do nothing else
    }
    if (w.kind === "scatterer") wander(m, w, dt);
    if (w.kind === "echo") {
      // It replays where you were ECHO_DELAY ago, on its own stratum only.
      if (w.layer !== m.layer) continue;
      const past = m.trail.find((p) => p.t >= m.t - ECHO_DELAY);
      if (!past || past.layer !== w.layer || m.t - m.trail[0].t < ECHO_DELAY) continue;
      w.x = past.x; w.y = past.y;
    }
    if (w.layer !== m.layer) continue;
    const d = Math.hypot(w.x - m.x, w.y - m.y);
    if (w.kind === "absorber") {
      if (d < ABSORB_REACH) m.coherence -= ABSORB_RATE * dt;
    } else if (d < TOUCH && w.cool <= 0) {
      m.coherence -= w.kind === "echo" ? ECHO_HIT : SCATTER_HIT;
      w.cool = TOUCH_COOL;
      ev.push({ kind: "touched", by: w.kind });
      if (w.kind === "scatterer") scatterAway(m, w);
    }
  }
}

/**
 * A touch is a scattering event, and a scattered phonon LEAVES: it is thrown to
 * a passband tile at least five tiles away on its stratum. That is also what
 * makes a one-tile corridor fair — a scatterer walled into your corridor with
 * you can cost you once, not every time you catch it up.
 */
function scatterAway(m: Matter, w: Wraith): void {
  const far: Array<[number, number]> = [];
  for (let r = 1; r < ROWS - 1; r++) {
    for (let c = 1; c < COLS - 1; c++) {
      if (wallAt(m, w.layer, c, r) || tileAt(m, w.layer, c, r) === PORT) continue;
      if (Math.abs(c + 0.5 - m.x) + Math.abs(r + 0.5 - m.y) >= 5) far.push([c, r]);
    }
  }
  if (!far.length) { w.alive = false; return; }
  const k = Math.floor(Math.abs(Math.sin(m.t * 91.7 + w.x * 13.1 + w.y * 7.3) * 43758.5453)) % far.length;
  w.x = w.tx = far[k][0] + 0.5;
  w.y = w.ty = far[k][1] + 0.5;
}

/** A scatterer drifts tile to tile through whatever is passband, never back the way it came unless it must. */
function wander(m: Matter, w: Wraith, dt: number): void {
  const dx = w.tx - w.x, dy = w.ty - w.y;
  const d = Math.hypot(dx, dy);
  const stepLen = SCATTER_SPEED * dt;
  if (d > stepLen) {
    // Its next tile may have become a wall while it was on the way: turn back.
    if (wallAt(m, w.layer, Math.floor(w.tx), Math.floor(w.ty))) { w.tx = Math.floor(w.x) + 0.5; w.ty = Math.floor(w.y) + 0.5; return; }
    w.x += (dx / d) * stepLen; w.y += (dy / d) * stepLen;
    return;
  }
  w.x = w.tx; w.y = w.ty;
  const c = Math.floor(w.x), r = Math.floor(w.y);
  const back = { c: c - Math.sign(dx), r: r - Math.sign(dy) };
  const options: Array<[number, number]> = [];
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    if (wallAt(m, w.layer, c + dc, r + dr)) continue;
    if (tileAt(m, w.layer, c + dc, r + dr) === PORT) continue;
    options.push([c + dc, r + dr]);
  }
  const forward = options.filter(([oc, or]) => !(oc === back.c && or === back.r));
  const pool = forward.length ? forward : options;
  if (!pool.length) return;
  // Deterministic from where it is and when: no hidden random stream to save.
  const k = Math.floor(Math.abs(Math.sin(c * 12.9898 + r * 78.233 + m.t * 0.37) * 43758.5453)) % pool.length;
  w.tx = pool[k][0] + 0.5; w.ty = pool[k][1] + 0.5;
}

export function stepMatter(m: Matter, input: MatterInput, dt: number): MatterEv[] {
  const ev: MatterEv[] = [];
  if (m.outcome || !(dt > 0)) return ev;
  m.t += dt;

  // A slab carrying you: nothing else happens, and nothing leaks.
  if (m.lift) {
    m.lift.t += dt;
    if (m.lift.t >= LIFT_TIME) {
      m.layer = m.lift.to;
      m.lift = null;
      ev.push({ kind: "lifted", layer: m.layer });
    }
    return ev;
  }

  // Retune. Walls answer at once, everywhere.
  const tune = Math.max(-1, Math.min(1, input.tune ?? 0));
  if (tune !== 0) {
    m.omega = Math.max(TUNE_MIN * m.omega0, Math.min(TUNE_MAX * m.omega0, m.omega + tune * SLEW * (input.slew ?? 1) * m.omega0 * dt));
  }

  // If the domain you are in just became a wall, it closes around you and
  // throws you out — you cannot exist where nothing propagates.
  if (wallAt(m, m.layer, Math.floor(m.x), Math.floor(m.y))) {
    const to = nearestOpen(m);
    m.coherence -= SQUEEZE;
    ev.push({ kind: "squeezed" });
    if (to) { m.x = to.x; m.y = to.y; } else m.coherence = 0;
  }

  // Ask a slab.
  if (input.rise) {
    const dir = input.rise > 0 ? 1 : -1;
    const iface = interfaceOf(m.layer, dir);
    const c = Math.floor(m.x), r = Math.floor(m.y);
    if (iface < 0) {
      ev.push({ kind: "lift-refused", text: dir > 0 ? "NO STRATUM ABOVE" : "NO STRATUM BELOW" });
    } else if (!onLift(m, iface)) {
      const want = m.lifts[iface] / m.omega0;
      ev.push({ kind: "lift-refused", text: `THE SLAB CARRIES ONLY AT ${want.toFixed(2)} - YOU ARE AT ${(m.omega / m.omega0).toFixed(2)}` });
    } else if (wallAt(m, m.layer + dir, c, r)) {
      ev.push({ kind: "lift-refused", text: "THE OTHER SIDE IS A WALL HERE" });
    } else {
      m.lift = { from: m.layer, to: m.layer + dir, t: 0 };
      return ev;
    }
  }

  // Travel, one axis at a time so walls slide rather than stick.
  const mx = input.move.x, my = input.move.y;
  const len = Math.hypot(mx, my);
  if (len > 0.05) {
    const s = (SPEED * dt * Math.min(1, len)) / len;
    if (!blocked(m, m.x + mx * s, m.y)) m.x += mx * s;
    if (!blocked(m, m.x, m.y + my * s)) m.y += my * s;
  }

  const rate = leakRate(m, m.layer, Math.floor(m.x), Math.floor(m.y));
  m.coherence = Math.min(1, m.coherence + (rate < 0 ? rate * (input.leak ?? 1) : rate) * dt);
  live(m, dt, ev);
  keep(m, dt, ev);

  if (tileAt(m, m.layer, Math.floor(m.x), Math.floor(m.y)) === PORT) {
    m.outcome = "escaped";
    ev.push({ kind: "escaped" });
  } else if (m.coherence <= 0) {
    m.coherence = 0;
    m.outcome = "dissolved";
    ev.push({ kind: "dissolved" });
  }
  return ev;
}

// game/protein.ts — from crystal to life: chains, folds, shells.
//
// ANTINODE II's spine. You are a sound wave building the universe, and the
// universe is built in rungs, each one a thing the rung below it cannot do:
//
//   GEOMETRY   motifs bind into point groups                    (the first game)
//   CRYSTAL    cells sit on a lattice and join into bodies       (the first game)
//   PROTEIN    identical cells strung into a CHAIN              (here)
//   FOLD       a chain, held, closes on itself into a RING      (here)
//   SHELL      identical rings close into a Platonic shell      (here)
//   LIFE       the icosahedron, which no crystal can ever make  (here)
//
// WHY FOLDING IS THE DOOR. A placed cell snaps to the lattice, and a lattice
// allows only 1-, 2-, 3-, 4- and 6-fold rotations (src/platonic.ts proves it).
// A ring of identical subunits is not on any lattice. It is a finite object,
// so it can have ANY number of sides, and a ring of five is the first five-fold
// thing that has ever existed in this water. Folding is how the game gets out
// of the crystallographic restriction, and it is the only way out.
//
// WHY THE NUMBERS ARE WHAT THEY ARE. A closed shell of identical subunits in
// identical surroundings has exactly as many subunits as its rotation group
// has elements. Rings of three close into a tetrahedral cage (4 trimers, 12
// cells), rings of four into an octahedral cage (6 tetramers, 24 cells), rings
// of five into an icosahedral capsid (12 pentamers, 60 cells). Rings of two
// and of six do not close at all — see `whyNoShell`. Nothing here is tuned;
// every count is the order of a group.
//
// WHAT A SHELL DOES. GAMEPLAY, and named as such: a finished shell is a
// structure that SINGS — it throws at hunters on its plane, the way you do,
// faster the bigger its group. And the capsid does the one thing nothing else
// in the water does: it makes more of what it is made of. Every so often a
// copy of its subunit cell appears in your rack. That is what life IS, and the
// moment it first happens is the moment this game is about.
//
// THE CHAPERONE. A chain does not fold on its own here: it folds while it is
// HELD in your trap, and drifts back open slowly when it is not. Cells really
// have cages for this (GroEL, a seven-fold ring, is the famous one). In this
// game the cage is your hand.

import { type Run, capturedAt, currentAt, trapNear, waterAt } from "./run.js";
import { advance } from "./wave.js";
import { together } from "./depth.js";
import { cellFor } from "./lattice.js";
import { type Shell, SHELLS, shellFor, whyNoShell } from "../src/platonic.js";
import { FLING_SPEED, FLING_LIFE } from "./fling.js";
import { type Particle } from "../src/gorkov.js";

/** The longest chain a hand can carry: a hexamer's worth. */
export const MAX_CHAIN = 6;
/** Seconds of being held for a chain to fold all the way. */
export const FOLD_TIME = 2.2;
/** How fast a chain drifts back open when nothing holds it, per second. */
export const UNFOLD_RATE = 0.12;
/** Extra distance at which two rings held near each other bind, m. */
export const BIND_GAP = 9e-6;
/** How far a finished shell reaches to throw at a hunter, m. */
export const SHELL_RANGE = 260e-6;
/** How near your trap a protein has to be for your closed hand to hold it, m.
 *  Proteins are bigger than motifs and sit on the node beside your trap rather
 *  than in it; the hand that folds them is the drive's whole focus. */
export const HAND_REACH = 70e-6;
/** How closed the hand must be to count: `you.grip` is 0 open, 1 a fist. */
export const HAND_GRIP = 0.5;
/** Seconds between a capsid's copies of itself. */
export const REPLICATE_TIME = 18;

/** Seconds between a finished shell's throws: a bigger group sings faster. */
export const SHELL_COOL: Readonly<Record<Shell, number>> = { T: 1.1, O: 0.8, I: 0.45 };

/** The rungs, bottom up. `run.epoch` is an index into this. */
export const RUNGS = ["GEOMETRY", "CRYSTAL", "PROTEIN", "FOLD", "SHELL", "LIFE"] as const;
export type Rung = (typeof RUNGS)[number];

/** What each rung means, said when you reach it. */
export const RUNG_LINES: Readonly<Record<Rung, string>> = {
  GEOMETRY: "YOU ARE A SOUND WAVE, AND YOU HAVE NOTICED",
  CRYSTAL: "A LATTICE AND A MOTIF · ONLY 1, 2, 3, 4 AND 6-FOLD ARE ALLOWED",
  PROTEIN: "IDENTICAL CELLS ON A STRING · HOLD IT AND IT WILL FOLD",
  FOLD: "A RING IS NOT A LATTICE · IT CAN HAVE ANY NUMBER OF SIDES",
  SHELL: "IDENTICAL PIECES IN IDENTICAL PLACES · AS MANY AS THE GROUP HAS ROTATIONS",
  LIFE: "FIVE-FOLD · NO CRYSTAL CAN EVER MAKE THIS · IT MAKES MORE OF ITSELF",
};

export type AssemblyKind = "chain" | "ring" | "shell";

export interface Assembly {
  id: number;
  kind: AssemblyKind;
  /** The point group of the identical subunit cell. */
  group: string;
  /** Chain length, which is the ring's order once it folds. */
  fold: number;
  /** Rings in it: 1 for a ring, more for a shell under construction. */
  n: number;
  x: number;
  y: number;
  layer: number;
  /** 0..1 for a chain. */
  folding: number;
  /** Seconds it has been in your hand, this hold. */
  held: number;
  /** Closed: a finished shell. It stays where it closed. */
  done: boolean;
  /** Seconds before its next throw, or before it may refuse again. */
  cool: number;
  /** Seconds toward its next copy (a capsid only). */
  made: number;
  /** For drawing. */
  spin: number;
}

/** The chain you are stringing together, before it goes into the water. */
export interface Chain { group: string; k: number }

/** Protein: dense and stiff against water, so it rides your nodes. */
const PROTEIN = { rho: 1350, c: 1700 };

/** How many subunit cells an assembly is made of. */
export function subunits(a: Assembly): number {
  return a.fold * a.n;
}

export function shellOf(a: Assembly): Shell | null {
  return shellFor(a.fold);
}

export function particleOfAssembly(a: Assembly): Particle {
  return { radius: 6e-6 * Math.cbrt(Math.max(1, subunits(a))), ...PROTEIN };
}

// ── the rungs ───────────────────────────────────────────────────────────────

/** Climb to `rung` if you are below it, and say so once. */
export function reach(run: Run, rung: number): void {
  if (rung <= run.epoch) return;
  run.epoch = rung;
  run.events.push({ kind: "epoch", rung });
}

// ── stringing a chain ───────────────────────────────────────────────────────

export type ChainResult = "added" | "none" | "mismatch" | "full" | "wrong-phase";

/**
 * Put a cell from the rack on the chain in your hand.
 *
 * IDENTICAL SUBUNITS ONLY. A shell closes because every piece is the same and
 * sits in the same kind of place; a chain of mixed cells has nothing to repeat.
 */
export function addToChain(run: Run, index: number): ChainResult {
  if (run.phase !== "settle" && run.phase !== "reign") return "wrong-phase";
  if (run.transit) return "wrong-phase";
  const c = run.cells[index];
  if (!c) return "none";
  if (run.chain && run.chain.group !== c.group.hm) return "mismatch";
  if (run.chain && run.chain.k >= MAX_CHAIN) return "full";
  run.cells.splice(index, 1);
  run.chain = run.chain ? { group: run.chain.group, k: run.chain.k + 1 } : { group: c.group.hm, k: 1 };
  run.events.push({ kind: "chain", group: run.chain.group, k: run.chain.k });
  return "added";
}

export type ReleaseResult = "released" | "none" | "short" | "wrong-phase";

/** Let the chain go into the water at your trap, on your plane. */
export function releaseChain(run: Run): ReleaseResult {
  if (run.phase !== "settle" && run.phase !== "reign") return "wrong-phase";
  if (run.transit) return "wrong-phase";
  const ch = run.chain;
  if (!ch) return "none";
  if (ch.k < 2) return "short";
  const a: Assembly = {
    id: run.nextId++, kind: "chain", group: ch.group, fold: ch.k, n: 1,
    x: run.aim.x, y: run.aim.y, layer: run.layer,
    folding: 0, held: 0, done: false, cool: 0, made: 0, spin: 0,
  };
  // Onto the node your hand would hold it on, not onto your own lattice point.
  const at = trapNear(run, run.aim.x, run.aim.y, particleOfAssembly(a), run.layer);
  a.x = at.x; a.y = at.y;
  run.assemblies.push(a);
  run.chain = null;
  run.events.push({ kind: "polymer", x: a.x, y: a.y, k: ch.k, group: ch.group });
  reach(run, 2);
  return "released";
}

/** Give the chain in your hand back to the rack, cell by cell. */
export function unstring(run: Run): number {
  const ch = run.chain;
  if (!ch) return 0;
  for (let i = 0; i < ch.k; i++) run.cells.push(cellFor(ch.group));
  run.chain = null;
  return ch.k;
}

// ── a frame of it ───────────────────────────────────────────────────────────

/** Everything proteins do in a frame: drift, be held, fold, bind, sing, copy. */
export function proteinStep(run: Run, dt: number): void {
  if (run.epoch < 1 && (run.cells.length > 0 || run.structures.length > 0)) reach(run, 1);
  if (run.assemblies.length === 0) return;
  const w = run.wave;
  const b = run.bounds;

  for (const a of run.assemblies) {
    a.spin += dt * (a.done ? 0.35 : 0.8);
    if (a.cool > 0) a.cool -= dt;
    if (a.done) { sing(run, a); replicate(run, a, dt); continue; }

    // A body in the water like any other: the field and the current move it.
    const p = particleOfAssembly(a);
    const lw = { ...w, medium: waterAt(run, a.y, a.layer) };
    const moved = advance(lw, a.x, a.y, p, dt);
    const cur = currentAt(run, a.x, a.y);
    a.x = moved.x + cur.x * dt;
    a.y = moved.y + cur.y * dt;
    a.x = Math.max(b.x + p.radius, Math.min(b.x + b.w - p.radius, a.x));
    a.y = Math.max(b.y + p.radius, Math.min(b.y + b.h - p.radius, a.y));

    // In your hand: on your plane, and either deep in a node you are driving or
    // inside the focus of a closed grip. See HAND_REACH.
    const near = Math.hypot(a.x - run.aim.x, a.y - run.aim.y) < HAND_REACH + p.radius;
    const inHand = together(a.layer, run.layer)
      && ((run.you.grip >= HAND_GRIP && near) || capturedAt(lw, a.x, a.y, p));
    a.held = inHand ? a.held + dt : 0;

    if (a.kind === "chain") {
      a.folding = inHand
        ? Math.min(1, a.folding + dt / FOLD_TIME)
        : Math.max(0, a.folding - UNFOLD_RATE * dt);
      if (a.folding >= 1) {
        a.kind = "ring";
        run.events.push({ kind: "folded", x: a.x, y: a.y, fold: a.fold, shell: shellFor(a.fold) });
        reach(run, 3);
      }
    }
  }
  bind(run);
}

/**
 * Rings meeting rings. Two pieces bind when they touch on the same plane and
 * at least one of them is in your hand — your trap is what brings them close
 * enough, the way it brings motifs together.
 */
function bind(run: Run): void {
  const list = run.assemblies;
  const gone = new Set<number>();
  for (let i = 0; i < list.length; i++) {
    const a = list[i];
    if (gone.has(a.id) || a.done || a.kind === "chain") continue;
    for (let j = i + 1; j < list.length; j++) {
      const o = list[j];
      if (gone.has(o.id) || o.done || o.kind === "chain") continue;
      if (a.layer !== o.layer) continue;
      if (a.held <= 0 && o.held <= 0) continue;
      const touch = particleOfAssembly(a).radius + particleOfAssembly(o).radius + BIND_GAP;
      if (Math.hypot(a.x - o.x, a.y - o.y) > touch) continue;

      const refuse = (text: string) => {
        if (a.cool > 0) return;
        a.cool = 1.5;
        run.events.push({ kind: "refuse", x: (a.x + o.x) / 2, y: (a.y + o.y) / 2, text });
      };
      if (a.fold !== o.fold) { refuse("RINGS OF DIFFERENT SIZES · A SHELL IS ONE KIND OF CORNER"); continue; }
      if (a.group !== o.group) { refuse("DIFFERENT CELLS · A SHELL IS ONE PROTEIN, REPEATED"); continue; }
      const shell = shellFor(a.fold);
      if (!shell) { refuse(whyNoShell(a.fold)); continue; }
      const need = SHELLS[shell].capsomers;
      if (a.n + o.n > need) { refuse(`TOO MANY · THE ${SHELLS[shell].solid} HAS ${need} CORNERS`); continue; }

      // The bigger piece keeps its place; the other joins it.
      const [keep, join] = a.n >= o.n ? [a, o] : [o, a];
      keep.n += join.n;
      keep.kind = "shell";
      gone.add(join.id);
      run.events.push({ kind: "assembled", x: keep.x, y: keep.y, n: keep.n, of: need, shell });
      if (keep.n === need) {
        keep.done = true;
        keep.cool = 0.6;
        run.events.push({ kind: "shell", x: keep.x, y: keep.y, shell, group: keep.group });
        reach(run, shell === "I" ? 5 : 4);
      }
      if (keep === o) break;   // a is gone; nothing more to test it against
    }
  }
  if (gone.size) run.assemblies = list.filter((x) => !gone.has(x.id));
}

/** A finished shell throws at the nearest hunter on its plane. */
function sing(run: Run, a: Assembly): void {
  if (a.cool > 0 || run.phase === "dead" || run.phase === "birth") return;
  const shell = shellOf(a);
  if (!shell) return;
  let best = null as null | { x: number; y: number; r: number };
  for (const e of run.entities) {
    if (e.faction !== "beast" || e.layer !== a.layer) continue;
    const r = Math.hypot(e.x - a.x, e.y - a.y);
    if (r < SHELL_RANGE && (!best || r < best.r)) best = { x: e.x, y: e.y, r };
  }
  if (!best) return;
  a.cool = SHELL_COOL[shell];
  const ux = (best.x - a.x) / (best.r || 1e-12), uy = (best.y - a.y) / (best.r || 1e-12);
  const out = particleOfAssembly(a).radius + 4e-6;
  run.shots.push({
    id: run.nextId++, x: a.x + ux * out, y: a.y + uy * out,
    vx: ux * FLING_SPEED * 0.9, vy: uy * FLING_SPEED * 0.9,
    life: FLING_LIFE, layer: a.layer, parts: [a.group], radius: 4e-6,
  });
  run.events.push({ kind: "sing", x: a.x, y: a.y, shell });
}

/** A capsid makes more of the protein it is made of. */
function replicate(run: Run, a: Assembly, dt: number): void {
  if (shellOf(a) !== "I" || run.phase === "dead" || run.phase === "birth") return;
  a.made += dt;
  if (a.made < REPLICATE_TIME) return;
  a.made = 0;
  run.cells.push(cellFor(a.group));
  run.events.push({ kind: "replicated", x: a.x, y: a.y, group: a.group });
}

/** Carry assemblies into a new world: same pieces, new water. */
export function carryAssemblies(run: Run): void {
  const b = run.bounds;
  const top = Math.max(1, run.world.mode) - 1;
  for (const a of run.assemblies) {
    a.layer = Math.max(0, Math.min(top, a.layer));
    a.x = Math.max(b.x, Math.min(b.x + b.w, a.x));
    a.y = Math.max(b.y, Math.min(b.y + b.h, a.y));
    a.held = 0;
  }
}

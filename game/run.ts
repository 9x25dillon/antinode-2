// game/run.ts — an aeon, and the one after it.
//
// SETTLE, CROWN, REIGN, BIRTH. You gather, you build, you crown something out
// of what you built, it turns on you, and its body is the next world.
//
// WHAT STAYS. A placed cell is a Structure and it does not go away. It projects
// holding points along its own group's in-plane directions — six for a 622,
// two for a 222 — and things collect at them whether or not you are there. Two
// motifs that collect at the same point MERGE without you, so a structure you
// left behind is quietly crafting while you are elsewhere, and you come back to
// find a cluster ready. That is the whole reason to build: the world works for
// you once you have made some of it.
//
// WHAT YOU CROWN. The throne takes cells. What you feed it is what it becomes —
// its group is the most symmetric thing you gave it, and its volley pattern is
// that group's symmetry seen from above, so a sixfold king throws six arms and
// you live in the gaps between them. Feeding it more makes it harder AND makes
// the world born from it richer. That trade is the only real decision here.
//
// HOW IT DIES. Your structures. Drive one and it charges, then discharges along
// its own lobes and is consumed. You take the world apart to kill the thing you
// crowned out of it, and what is left standing is what the next world inherits.
//
// No DOM. A pure function of (state, input, dt), so a bot can play whole aeons
// headlessly and the tests can tell whether any of this is actually a game.

import { type Resonance, constructIds, crossPhase, realm, resonanceStep, resonanceKill, resonanceBirth, wardHit } from "./resonance.js";
import { beast } from "./beasts.js";
import {
  type Bond, type Form, ADAPTATIONS, canBond, formFor, newBond, recruit, support, supported,
  tameTime,
} from "./ecology.js";
import { type Mitochondrion, metabolise } from "./organelles.js";
import {
  type Fray, type Gambit, GAMBIT_WIND, beginWind, charging, faltering, frayStep, gambitContact,
  hurtSovereign, newFray, resetFray, riposte, sovereignDrive, unleash, windLength,
} from "./combat.js";
import { allies, rushing, shielded } from "./allies.js";
import {
  type Evolution, type Trait, newEvolution, offerFor, phagocyteEvery, rankOf,
} from "./evolution.js";
import {
  type Body, autonomous, bodiesOf, gaitDirection, reaches, snap, walkSpeed,
} from "./body.js";
import { MAX_MODE, planes, reseat, together } from "./depth.js";
import { type Transit, carryBetween, cavitate, landNow, rise, waterLayer } from "./vesicle.js";
import { type Shot, fling, flyShots } from "./fling.js";
import { stratumWater } from "./strata.js";
import { type Assembly, type Chain, carryAssemblies, proteinStep } from "./protein.js";
import { type Shell } from "../src/platonic.js";
import { type Feature, EDGE_GAIN, features, flowAt } from "./chip.js";
import { type Plate, plates } from "./plates.js";
import { mediumAt, streamAt } from "./streams.js";
import { atTemperature, step as warm } from "./thermal.js";
import {
  type Bound, RELEASE_TIME, catches, crystalOf, gapOf, newBound, workableSpacing,
} from "./bound.js";
import {
  type Cell, BUILDABLE, assemble, cellFor, motif,
} from "./lattice.js";
import {
  type Wave, STAMINA_MAX, STAMINA_REGEN, advance, axisX, axisY, grip, localAmplitude, newWave,
  rng, streamingSpeed, wellDepth,
} from "./wave.js";
import {
  type Pilot, CRUISE_AMPLITUDE, DASH_COST, aimFor, beginDash, carry, concentrate, handed,
  newPilot,
} from "./pilot.js";
import {
  type Sovereign, type Structure, type World,
  cadence, emptyThrone, feed, firstWorld, isPrime, nextHelpingBuys, reachOf, sovereignInertia,
  sovereignParticle, sovereignSpeed, structureFrom, volley, worldFrom,
} from "./world.js";
import { type Medium, type Particle, WATER, contrastFactor } from "../src/gorkov.js";
import { trapPositions } from "../src/fields.js";
import { type Matter, buildMatter, stepMatter } from "./matter.js";
import { perks } from "./forms.js";
import {
  FALL_SCORE, FALL_SCORE_PER_MASS, courtFallen, courtFed, courtSites, kingsLeft, knitAbsent,
  newCourt, padCourt, seatCourt, skipLane, standing, stepGuard, stepSkip, unionOf, wakeCourt,
} from "./court.js";
import {
  type SuperNet, computeSupers, pillarAt, waveguideAt, wallHit,
  PILLAR_PULSE_EVERY, PILLAR_PULSE_HOLD, PILLAR_PULSE_REACH, PILLAR_STAMINA_BONUS,
  WAVEGUIDE_DRIFT, WALL_HOLD, WALL_SHOVE,
} from "./super.js";
import { towerScale, towerSpec, towerTick } from "./towers.js";
import { type Mem0ry, holdScale, mem0ryStep, newMem0ry, rebate, remember } from "./mem0ry.js";

// ── the space ───────────────────────────────────────────────────────────────

/**
 * The water you start in, m.
 *
 * Not the channel — the part of it your drive covers. A device is as wide as
 * its transducer, and yours grows: see `boundsFor`.
 */
export const ARENA_W = 900e-6;
export const ARENA_H = 660e-6;

/**
 * The whole channel, m. Two and a half millimetres by nearly two.
 *
 * This is a real chip rather than a big one — acoustofluidic devices are
 * centimetres of glass with channels a millimetre or two across — and at one
 * pixel to the micron it is about three screens wide and three deep.
 */
export const CHANNEL_W = 4200e-6;
export const CHANNEL_H = 3000e-6;

/**
 * What is etched into it, and the flow that comes off it.
 *
 * A MODULE CONSTANT, NOT RUN STATE, and that is the claim. Everything on `Run`
 * is born with a world and dies with it; the channel is the piece of glass all
 * of them happen inside. Putting the chip on the run would say the next aeon
 * gets a different one, and it does not — which is the entire reason there can
 * be a landmark here at all.
 */
export const CHIP: readonly Feature[] = features(CHANNEL_W, CHANNEL_H);

/**
 * The metal on the expedition chip. A module constant for the same reason CHIP
 * is one: it is glass, it outlives every world, and it is a map that stays a
 * map. An ordinary run is on bare glass and never asks it — see game/plates.ts
 * and `crossPhase`, which is the only reader.
 */
export const PLATES: readonly Plate[] = plates(CHANNEL_W, CHANNEL_H);

export {
  type Feature, EDGE_STANDOFF_FRAC, featureName, flowAt, nearestFeature,
} from "./chip.js";

/** What the glass is doing to the water at a point, m/s. */
/**
 * The world's own circulation at a point, m/s.
 *
 * ONE HOME, because it had two and they disagreed. `pilot.carry` measured the
 * cell from the pool's corner and `run.drift` measured it from the channel's,
 * so the player and everything else in the water were in DIFFERENT current
 * fields whenever the pool was smaller than the channel — which is every aeon
 * until you have opened the whole thing. In a 2000 um pool the player at the
 * centre is pushed one way at 16 um/s and the motifs beside them the other, and
 * a player reported being "drawn in a direction i couldnt figure out". They
 * were: the water they could see was not the water they were standing in.
 *
 * A single cell spanning the pool — zero in the middle, fastest at the walls,
 * turning over. It grows 1.4 um/s an aeon, so by the fifth it is 16 um/s, which
 * is a real fraction of what you can do about it.
 */
export function currentAt(
  run: Run, x: number, y: number,
): { x: number; y: number } {
  const b = run.bounds;
  const ca = (Math.PI * (x - b.x)) / b.w;
  const cb = (Math.PI * (y - b.y)) / b.h;
  return {
    x: run.world.current * Math.sin(ca) * Math.cos(cb),
    y: -run.world.current * Math.cos(ca) * Math.sin(cb),
  };
}

export function chipFlow(run: Run, x: number, y: number): { x: number; y: number } {
  return flowAt(CHIP, x, y, run.wave.amplitude);
}

/**
 * How much of the channel you can work in, given what you have built.
 *
 * IT OPENS AS THE ORGANISM DOES. A crystal of silica skeletons is a phononic
 * structure: it is what guides and confines a wave, which is the whole of the
 * bound field's story, and the region you can drive is the region your crystal
 * reaches into. So the water you can move in is a function of the largest body
 * you have made, and a player who has built nothing is in a pool the size of the
 * game as it has always been.
 *
 * Squared off rather than round because the lattice is, and clamped at the walls
 * of the actual channel because glass is glass.
 */
export interface Bounds { x: number; y: number; w: number; h: number }

/** The corner of the pool everything starts in. */
export const START = {
  x: (CHANNEL_W - ARENA_W) / 2,
  y: (CHANNEL_H - ARENA_H) / 2,
};

export function boundsFor(cells: number): Bounds {
  const grow = 1 + Math.max(0, cells - 2) * 0.16;
  const w = Math.min(CHANNEL_W, ARENA_W * grow);
  const h = Math.min(CHANNEL_H, ARENA_H * grow);
  // CENTRED IN THE CHANNEL, opening outward from where you started. Anchored at
  // a corner instead, the pool you begin in would sit against the glass and in
  // the wrong stream, so the water the world's whole balance was derived from
  // would not be the water you were standing in.
  return { x: (CHANNEL_W - w) / 2, y: (CHANNEL_H - h) / 2, w, h };
}
/**
 * How many motifs the water you have opened is carrying.
 *
 * `world.density` is a CONCENTRATION — its own doc says so, "it is a
 * suspension, how much is in it is a property of the water" — but it was being
 * spent as an absolute count, seeded once into the starting pool and then held
 * there by `motifs < density`. The channel is twenty-one times that pool's
 * area, so every motif in the game lived in the middle five per cent of it and
 * the rest was distilled water.
 *
 * That made `chip.ts`'s central claim false. It says a cavity "has been
 * gathering while you were elsewhere, and going to look is the reward for
 * going". Going was worth nothing — and NOT because the cavity was wrong: a
 * mote dropped at its rim is at the core in fifteen seconds at cruise and four
 * and a half at grip. There was simply never anything out there to gather.
 *
 * So: the same concentration, over the water you have actually opened. The
 * density figures tuned in world.ts stay exactly as valid, because the count
 * NEAR YOU does not change — what changes is that the outer channel now has
 * something in it, and a landmark can pay for the walk.
 *
 * THE CAP IS A BACKSTOP AND NOT A TUNING KNOB, and in the worlds this game
 * actually makes it never binds: the richest water is density 40, the whole
 * channel is 21.2 pools, and 848 is under it.
 *
 * It was briefly a real frame budget of 400. That was when `mergePass` compared
 * every pair — 636 motifs cost 8.5 ms a frame against a budget of 16.7, and the
 * outer water had to run at two thirds concentration to pay for it. The merge
 * pass is O(n) now (see `neighbourhood`), which measures at 1.4 ms for the same
 * 636 and 2.0 ms for a thousand, so the physical answer and the affordable one
 * stopped disagreeing and the cap stopped having anything to decide.
 *
 * The renderer needed the other half of that: it draws a trail as eight
 * separate strokes per motif, so `drifter.onCamera` culls to the view.
 */
export const MAX_SUSPENSION = 900;

/**
 * How fast the water carries more in, motifs per second.
 *
 * Derived, not chosen. The pool is `bounds.w` across and the water crosses it at
 * `world.current`, so its entire content is replaced every `bounds.w / current`
 * seconds — 90 s for the opening pool, 420 s for the whole channel. Carrying
 * `suspension` motifs, that is the rate they arrive at.
 *
 * WHAT IT REPLACED, and why. This used to be `motifs < suspension`, one motif
 * pushed per frame, which is sixty a second and never runs dry. It meant an
 * aeon's economy had no ceiling at all: the only limit was how many catchments
 * you owned. A 909 s report came back with 3440 cells built, 410 buildings
 * standing, and a throne that had never once been fed, because there was no
 * point at which gathering stopped paying better than the objective.
 *
 * TWO THINGS MOVE THE WATER PAST YOU and the first draft only counted one.
 * `world.current` is the co-flow; bulk acoustic streaming is the same order
 * (4.3 um/s at cruise, 14.4 gripping) and is driven by your own field. Both are
 * large-scale circulations rather than a pipe, but that does not matter here:
 * a circulation of scale L still exchanges the contents of a window smaller
 * than L, and your pool is that window.
 *
 * Leaving streaming out cost the opening its tail. Measured over ten seeds,
 * time to the first cell: with the old unbounded spring, worst 32 s and median
 * 25. Co-flow alone, worst 77 s and median 26 — the typical run was untouched
 * and the unlucky one doubled, which is the shape of fault that gets reported
 * as "I suck at this game" and never as a bug. With both terms, below.
 *
 * It also means gripping brings you more water, which is the same bargain the
 * chip already makes: drive harder and the glass does more.
 */
export function arrivalRate(run: Run): number {
  const past = run.world.current + streamingSpeed(run.wave.amplitude);
  return (suspension(run) * past) / run.bounds.w * (1 + 0.25 * rankOf(run, "prospect"));
}

/** The motif population the current pool should hold. */
export function suspension(run: Run): number {
  const area = run.bounds.w * run.bounds.h;
  // ANTINODE II: `density` is per PLANE. Every plane of the stack is its own
  // water with its own suspension in it, so a three-plane world carries three
  // times what a flat one did — otherwise the plane you stand on would hold a
  // third of the opening the first game was tuned around.
  const planes = Math.max(1, run.world.mode);
  return Math.min(
    MAX_SUSPENSION,
    Math.round(run.world.density * planes * (area / (ARENA_W * ARENA_H))),
  );
}

export const MAX_AMPLITUDE = 2.0e5;

/** Focus must stay well under the trap pitch or your hand is not one trap. */
export function focusFor(pitch: number): number { return pitch * 0.62; }

/**
 * The pressure a trap needs before it holds anything, Pa.
 *
 * Absolute, not a fraction of the envelope. What a body feels is the local
 * amplitude, and a wide weak lattice must not hold things three hundred
 * microns away merely because its envelope is flat out there. At cruise the
 * drive reaches this nowhere, so letting go of the grip really does let go of
 * everything — which is what makes gripping a decision.
 */
export const HOLD_PRESSURE = 1.3e5;
/**
 * How close to its trap a body has to be before your hand owns it.
 *
 * A quarter of the trap pitch, which is not a tolerance — it is the half-width
 * of the well and the offset where the pull is at its strongest. Inside it the
 * body is going one place and has no say in the matter, so that is what being
 * caught means.
 *
 * It was nine microns flat, and that left a ten-micron ring where a hunter was
 * deep inside your grip, on its way to your node, and still counted as free to
 * bite you — because touching starts at twenty-two. Every run died in it. The
 * old number was a snap tolerance from when the player was a cursor that could
 * simply be somewhere else.
 */
export function captureRadius(pitch: number): number { return pitch / 4; }
export const BIND_RADIUS = 24e-6;
export const BIND_DWELL = 0.26;

/**
 * How many touches you survive, and the mercy after one.
 *
 * Four was the number when the player was a cursor that could be somewhere else
 * the instant the mouse moved. A body cannot side-step: breaking contact means
 * gripping and outrunning the thing's own trap, which costs stamina and takes
 * about a second, so every mistake is longer and there have to be more of them
 * in the budget. The knockback below is part of the same accounting — a hit has
 * to buy back enough room to get the field up again, or the mercy simply ends
 * with the same body still standing on you.
 */
export const MAX_INTEGRITY = 6;
/** The integrity this run can hold: MAX_INTEGRITY, and one more per MEMBRANE. */
export function maxIntegrity(run: Run): number {
  return MAX_INTEGRITY + rankOf(run, "membrane");
}
export const IFRAME = 1.8;
/** How far a touch throws everything off you, m. */
export const KNOCKBACK = 150e-6;
export const AMBIENT = 1.0e-5;

/** How close your hand must be to drive a structure, m. */
export const DRIVE_RADIUS = 34e-6;
/** Stamina returned for taking something apart. */
export const KILL_REFUND = 22;

// ── wildlife ────────────────────────────────────────────────────────────────

export {
  type Beast, type Behaviour, BEASTS, beast,
} from "./beasts.js";

// ── entities ────────────────────────────────────────────────────────────────

export type Faction = "motif" | "beast";

export interface Entity {
  id: number;
  faction: Faction;
  species: string;
  parts: string[];
  x: number;
  y: number;
  ang: number;
  held: number;
  dwell: number;
  partner: number;
  flash: number;
  spin: number;
  trail: number[];
  /** Seconds of coil left before it commits. */
  wind: number;
  /** Seconds of strike left. */
  strike: number;
  /** The direction it committed to. A strike does not steer, which is the
   *  entire reason stepping out of one works. */
  sx: number;
  sy: number;
  /** Seconds before it may gather again. */
  cool: number;
  /** Which node plane is holding it up. The third dimension is an integer. */
  layer: number;
  /** Seconds of hold a companion has put on it. Like `held`, it takes the
   *  strike away; unlike `held`, it is not reset by your own field. */
  seized?: number;
  /** Seconds of grip your shots have landed on it. Antinode II: see fling.ts.
   *  It wears off, and it adds to `held` when the hunter is weighed. */
  pinned?: number;
}

/** A volley arm in flight. */
export interface Bolt {
  x: number; y: number; vx: number; vy: number; life: number; born: number;
  /** Caught in a burst and going back at the king. It no longer hurts you. */
  thrown?: boolean;
  /** Antinode II: the plane of the king that threw it. Arms travel in one
   *  water only; undefined (older saves) means every plane. */
  layer?: number;
}

// ── the run ─────────────────────────────────────────────────────────────────

export type Phase = "settle" | "reign" | "birth" | "dead";

export type Ev =
  /** What reached you. A post-mortem that cannot say WHY you died teaches
   *  nothing, and "you were hit six times" is not a reason. */
  | { kind: "hit"; x: number; y: number; cause: "struck" | "touched" | "volley" | Gambit }
  | { kind: "kill"; x: number; y: number; species: string; score: number }
  | { kind: "merge"; x: number; y: number }
  | { kind: "refuse"; x: number; y: number; text: string }
  | { kind: "crystal"; x: number; y: number; group: string }
  | { kind: "place"; x: number; y: number; group: string }
  | { kind: "fed"; group: string; bought: boolean }
  /** The throne's helping count landed on a prime. */
  | { kind: "prime"; n: number }
  | { kind: "lure"; x: number; y: number; group: string }
  /** A leech finished a building, or a tender put health back. */
  | { kind: "gnawed"; x: number; y: number; group: string }
  | { kind: "tended"; x: number; y: number; heal: number }
  | { kind: "crown"; group: string; mass: number }
  | { kind: "discharge"; x: number; y: number; group: string; damage: number }
  | { kind: "devour"; x: number; y: number; heal: number }
  | { kind: "volley"; x: number; y: number; arms: number }
  | { kind: "sovereign-hit"; x: number; y: number }
  | { kind: "wearing"; x: number; y: number }
  | { kind: "birth"; aeon: number; name: string }
  | { kind: "tuned"; caught: boolean }
  | { kind: "retune"; mode: number; layer: number }
  | { kind: "step"; x: number; y: number; cells: number }
  | { kind: "lift"; x: number; y: number; group: string }
  | { kind: "freed"; x: number; y: number }
  /** Antinode II, slice 3: you sank into the bound field and became it. */
  | { kind: "bound-in"; x: number; y: number }
  /** And came back out: through the port, or radiated away. */
  | { kind: "bound-out"; x: number; y: number; escaped: boolean }
  /** A retune closed the domain you were in around you. */
  | { kind: "squeezed" }
  /** A slab carried you to another stratum of the matter. */
  | { kind: "stratum"; layer: number }
  /** Something in the matter touched you, or you crushed it by retuning. */
  | { kind: "touched"; by: "scatterer" | "absorber" | "echo" | "pulse" }
  /** The Keeper on stratum 3: a pulse winding up, a core cracked, and it falling. */
  | { kind: "pulse-wind" }
  | { kind: "core-crushed"; left: number }
  | { kind: "keeper-down" }
  | { kind: "crushed"; by: "scatterer" | "absorber" | "echo" }
  | { kind: "dash"; x: number; y: number }
  | { kind: "coil"; x: number; y: number; species: string }
  | { kind: "strike"; x: number; y: number; species: string }
  | { kind: "aiming"; x: number; y: number; arms: number }
  | { kind: "spent" }
  | { kind: "guard"; x: number; y: number }
  | { kind: "tamed"; x: number; y: number }
  /** Antinode II court: a king fell (or was tamed) and others still stand. */
  | { kind: "king-fell"; layer: number; x: number; y: number; left: number; tamed: boolean }
  /** You arrived on a plane whose throne is not the one you just left. */
  | { kind: "court-seat"; layer: number; awake: boolean; fed: number }
  /** A skirmisher stopped to show the lane it is about to skip along. */
  | { kind: "skip-warn"; x: number; y: number; tx: number; ty: number }
  /** A bracing warden shrugged off part of a hit. */
  | { kind: "braced"; x: number; y: number }
  /** A duelist starts raising its guard. */
  | { kind: "guard-up"; x: number; y: number }
  /** A duelist's guard threw your shot back at you. */
  | { kind: "parried"; x: number; y: number }
  | { kind: "organelle"; x: number; y: number }
  /** An arm caught in a burst: thrown back, or absorbed while you offer a bond. */
  | { kind: "riposte"; x: number; y: number; thrown: boolean }
  | { kind: "riposte-hit"; x: number; y: number; damage: number }
  /** A king began a signature move. The wind-up is the telegraph. */
  | { kind: "gambit"; x: number; y: number; gambit: Gambit }
  /** It reached its bond line and stands open for a moment. */
  | { kind: "falters"; x: number; y: number }
  | { kind: "charge"; x: number; y: number }
  | { kind: "shock"; x: number; y: number }
  | { kind: "ally"; x: number; y: number; species: string; form: Form }
  | { kind: "call"; form: Form; x: number; y: number }
  | { kind: "repair"; x: number; y: number }
  | { kind: "mended"; x: number; y: number }
  | { kind: "evolved"; trait: Trait; rank: number; cost: number }
  | { kind: "resonance"; text: string }
  | { kind: "quadrature"; what: "tap"; x: number; y: number }
  | { kind: "death" }
  // ── Antinode II: MeM0_ rY (mem0ry.ts) ──
  /** An objective reduction: the coherent tubulins collapsed into a moment. */
  | { kind: "moment"; x: number; y: number; size: number }
  /** The workspace ignited: the field is broadcast to every plane. */
  | { kind: "ignite"; x: number; y: number }
  /** Two or more shells fell into step. */
  | { kind: "sync"; n: number }
  /** The reserve paid for one more life. */
  | { kind: "remembered"; x: number; y: number; cost: number; continues: number }
  /** Antinode II: a vesicle filled and you left your plane. */
  | { kind: "inflate"; from: number; to: number }
  | { kind: "landed"; layer: number; x: number; y: number }
  /** The vesicle collapsed under you: a cavitation front on the new plane. */
  | { kind: "cavitate"; x: number; y: number; caught: number }
  | { kind: "fling"; x: number; y: number; vx: number; vy: number }
  | { kind: "shot-hit"; x: number; y: number; species: string }
  | { kind: "shot-king"; x: number; y: number; damage: number }
  // ── Antinode II: from crystal to life (protein.ts) ──
  | { kind: "chain"; group: string; k: number }
  | { kind: "polymer"; x: number; y: number; k: number; group: string }
  | { kind: "folded"; x: number; y: number; fold: number; shell: Shell | null }
  | { kind: "assembled"; x: number; y: number; n: number; of: number; shell: Shell }
  | { kind: "shell"; x: number; y: number; shell: Shell; group: string }
  | { kind: "sing"; x: number; y: number; shell: Shell }
  | { kind: "replicated"; x: number; y: number; group: string }
  /** A new rung of the universe: an index into protein.RUNGS. */
  | { kind: "epoch"; rung: number }
  // ── Antinode II: super structures across planes (super.ts) ──
  | { kind: "pillar"; x: number; y: number; layers: number; monolith: boolean }
  | { kind: "waveguide"; x: number; y: number; wall: boolean }
  | { kind: "pillar-pulse"; x: number; y: number; caught: number }
  | { kind: "wall-block"; x: number; y: number; what: "bolt" | "beast" }
  | { kind: "waveguide-shot"; x: number; y: number; echoes: number }
  // ── Antinode II: crystal defense towers (towers.ts) ──
  | { kind: "tower-beam"; x1: number; y1: number; x2: number; y2: number; rgb: string }
  | { kind: "tower-pulse"; x: number; y: number; reach: number; rgb: string; caught: number }
  | { kind: "tower-block"; x: number; y: number; what: "bolt" | "beast" };

/**
 * How this run has been PLAYED, counted. Antinode II's body grows from these
 * (the evolution slice), so they are kept from the first frame.
 */
export interface Habits {
  /** Shots thrown. */
  flung: number;
  /** Shots that landed on anything. */
  hits: number;
  /** Times you changed plane on your own. */
  hops: number;
  /** Seconds spent between planes. */
  between: number;
  /** Cells placed as buildings. Antinode II, slice 4. */
  built: number;
  /** Times you sank into the bound field. Antinode II, slice 3. */
  dives: number;
  /** Times you got it out through the port. */
  escapes: number;
}

export interface Run {
  resonance: Resonance | null;
  bond: Bond;
  organelles: Mitochondrion[];
  /** The fight's own state: riposte tallies, gambits, snare, repair. */
  fray: Fray;
  /** What the organism has become between worlds. */
  evolution: Evolution;
  world: World;
  wave: Wave;
  /** You. A particle in the water, moved by nothing but the field. */
  you: Pilot;
  /** The other field: a mode this world's own lattice will not carry. */
  bound: Bound;
  /** ANTINODE II, slice 3: while you are inside the matter AS the bound field,
   *  its state; null in the water. See matter.ts. */
  matter: Matter | null;
  /** The crystal your buildings make, and its complete gap. Recomputed when
   *  what you have built changes, because it costs sixty milliseconds. */
  crystal: ReturnType<typeof crystalOf>;
  gap: ReturnType<typeof gapOf>;
  /**
   * How far apart the buildings of THIS water have to be, in metres.
   *
   * The objective is a frequency and the lever is a distance. Nobody can act on
   * megaradians per second, so it is inverted once when the world begins — it
   * costs about half a second and the answer cannot change inside a world.
   */
  spacing: { lo: number; hi: number } | null;
  /** What your buildings have joined into. Recomputed with the dispersion,
   *  because they are the same event: a body IS the crystal. */
  bodies: Body[];
  /** How much of the channel you can work in. It opens as the organism grows. */
  bounds: Bounds;
  phase: Phase;
  entities: Entity[];
  structures: Structure[];
  /**
   * How much of this world's water has been handed over.
   *
   * A suspension is a BATCH. It was being spent as a spring: the population was
   * topped back up to `suspension(run)` every frame a motif went missing, at up
   * to sixty a second, so gathering could never run the water dry and the only
   * limit on an aeon's economy was how fast you could pick things up. A report
   * came back at 909 s with 3440 cells built, 410 buildings standing, and a
   * throne that had never been fed — because there was no reason to ever stop.
   *
   * So this counts what the water has already given you, and it only rises when
   * the POOL DOES. Opening more water hands you the cells that were already
   * suspended in it; it does not conjure new ones into water you have already
   * been through.
   */
  delivered: number;
  /**
   * When this world began, in run seconds.
   *
   * Not `run.t`, which counts the whole run across aeons. Everything that asks
   * "how long have you refused to leave this water" needs the age of the WORLD.
   */
  bornAt: number;
  /**
   * The largest body this world has ever seen, in cells.
   *
   * The pool opens with your crystal — that is the phononic argument in
   * `boundsFor` — but it must not CLOSE when you spend it, and closing is
   * exactly what it did. Killing a king means discharging buildings, each
   * discharge deletes a structure, and `boundsFor` read the body live: a player
   * who fought their way from forty buildings down to two watched the pool go
   * from the whole channel to the opening arena, the chip from twelve features
   * in reach to none, and the water from 636 motifs to 30 — while a king with
   * 82 hp left stood in front of them.
   *
   * So the fight cannot defund you. You drove that water and it stays driven
   * for as long as this world lasts; a new world gets a new high-water mark
   * from what it inherits.
   */
  opened: number;
  /**
   * Whether the water you opened EBBS back when you spend the crystal.
   *
   * A difficulty, chosen before the run and never during it. False is the
   * forgiving reading and the default: you drove that water open and it stays
   * open while this world lasts. True is the strict one, and it is the older
   * behaviour — the pool is exactly what your standing crystal reaches into, so
   * every building you discharge closes the channel a little, the chip goes out
   * of reach, and the water thins while the fight is still going on.
   *
   * It is a real difference and not a modifier: on the strict setting, killing
   * a king costs you the world you would have inherited it in.
   */
  ebb: boolean;
  /**
   * Fractional motifs owed by the co-flow, carried between frames.
   *
   * The other half of the same correction, and the half a pure batch got wrong.
   * The pool is not a sealed jar — it is a region of a channel with three waters
   * flowing through it, so what you gather out IS replaced. Just not instantly.
   * See `arrivalRate`.
   */
  arriving: number;
  bolts: Bolt[];
  /** The throne of the plane you stand on: always one of `court`. */
  throne: Sovereign;
  /** Antinode II: one throne per plane, indexed by plane (court.ts). */
  court: Sovereign[];
  /** Which plane's throne `throne` is. */
  seat: number;
  /** Cells in hand, not yet placed or fed. */
  cells: Cell[];
  integrity: number;
  iframe: number;
  score: number;
  built: number;
  aeonsSurvived: number;
  t: number;
  spawnIn: number;
  events: Ev[];
  /** Which plane you are standing on, or BETWEEN (-1) while a vesicle carries
   *  you from one to the next. Nothing on any plane is `together` with -1. */
  layer: number;
  /** Antinode II: the move between planes in progress, if any. */
  transit: Transit | null;
  /** Seconds before another vesicle is ready. */
  vesicleCool: number;
  /** Antinode II: what you have thrown and is still moving. */
  shots: Shot[];
  /** Seconds before the next phase jump. */
  flingCool: number;
  habits: Habits;
  /** Antinode II: chains, rings and shells in the water (protein.ts). */
  assemblies: Assembly[];
  /** The chain you are stringing, not yet let go. */
  chain: Chain | null;
  /** How far up the universe you have built: an index into protein.RUNGS. */
  epoch: number;
  /** Antinode II: MeM0_ rY, the field of efficiency and optimism (mem0ry.ts). */
  mem0ry: Mem0ry;
  /**
   * A cell left in the water singing like you, and when it stops.
   *
   * WHAT IT IS FOR. Hunters and the king both come for YOU, and the one lever
   * the fight has ever had is where the king is standing — "you aim the king".
   * A lure is that lever made explicit and paid for in cells: while it stands,
   * everything that was walking toward you walks toward IT, which is how you
   * put a king in front of an arm without shoving it there yourself.
   */
  lure: { x: number; y: number; until: number } | null;
  /** Where the lattice is currently pointed — a quarter pitch off your body,
   *  in the direction you are driving. Derived, never set from outside. */
  aim: { x: number; y: number };
  rand: () => number;
  nextId: number;
}

export function startRun(seed = 1, ebb = false): Run {
  const world = firstWorld();
  const run: Run = {
    resonance: null,
    bond: newBond(),
    organelles: [],
    fray: newFray(),
    evolution: newEvolution(),
    world,
    wave: newWave(world.pitch, MAX_AMPLITUDE, focusFor(world.pitch), world.medium),
    you: newPilot(START.x + ARENA_W * 0.3, START.y + ARENA_H * 0.3),
    bound: newBound(world.pitch, world.medium,
      START.x + ARENA_W * 0.72, START.y + ARENA_H * 0.28),
    matter: null,
    crystal: null,
    gap: null,
    spacing: null,
    bodies: [],
    bounds: boundsFor(0),
    phase: "settle",
    entities: [],
    structures: [],
    delivered: 0,
    arriving: 0,
    bornAt: 0,
    opened: 0,
    ebb: false,
    bolts: [],
    throne: emptyThrone(START.x + ARENA_W / 2, START.y + ARENA_H / 2),
    court: [],
    seat: 0,
    cells: [],
    integrity: MAX_INTEGRITY,
    iframe: 0,
    score: 0,
    built: 0,
    aeonsSurvived: 0,
    t: 0,
    spawnIn: 3,
    layer: 0,   // the floor: the world's own water. See strata.ts.
    transit: null,
    vesicleCool: 0,
    shots: [],
    flingCool: 0,
    habits: { flung: 0, hits: 0, hops: 0, between: 0, built: 0, dives: 0, escapes: 0 },
    assemblies: [],
    chain: null,
    epoch: 0,
    mem0ry: newMem0ry((seed ^ 0x6d656d30) >>> 0, Math.max(1, world.mode)),
    lure: null,
    events: [],
    aim: { x: START.x + ARENA_W * 0.3, y: START.y + ARENA_H * 0.3 },
    rand: rng(seed),
    nextId: 0,
  };
  for (let i = 0; i < suspension(run); i++) run.entities.push(newMotif(run, true));
  run.delivered = suspension(run);
  run.spacing = workableSpacing(run.bound.omega, world.medium, reachOf(BUILDABLE[0]));
  run.ebb = ebb;
  run.court = newCourt(courtSites(
    { x: run.throne.x, y: run.throne.y }, Math.max(1, world.mode), run.bounds, THRONE_RADIUS));
  run.throne = run.court[0];
  return run;
}

// ── bodies ──────────────────────────────────────────────────────────────────

/**
 * A cluster is one particle.
 *
 * Volumes add; density and sound speed average by volume. A dimer is strongly
 * node-seeking and a girdle strongly antinode-seeking, so the 222 made of them
 * has a contrast near zero and barely answers the field at all. Building
 * something makes it harder to carry, and nobody wrote that rule.
 */
export function clusterParticle(parts: readonly string[]): Particle {
  let v = 0, mr = 0, mc = 0;
  for (const id of parts) {
    const p = motif(id).particle;
    const vi = p.radius ** 3;
    v += vi; mr += p.rho * vi; mc += p.c * vi;
  }
  if (v === 0) return { radius: 1e-6, rho: WATER.rho, c: WATER.c };
  return { radius: Math.cbrt(v), rho: mr / v, c: mc / v };
}

export function particleOf(e: Entity): Particle {
  return e.faction === "motif" ? clusterParticle(e.parts) : beast(e.species).particle;
}

export function labelOf(e: Entity): string {
  if (e.faction === "beast") return beast(e.species).label;
  const a = assemble(e.parts);
  if (e.parts.length === 1) return motif(e.parts[0]).label;
  return a.group ? `${a.group}  x${a.mass}` : `CLUSTER x${a.mass}`;
}

// ── spawning ────────────────────────────────────────────────────────────────

function edge(run: Run): { x: number; y: number } {
  if (run.rand() < 0.5) {
    return { x: run.bounds.x + (run.rand() < 0.5 ? 4e-6 : run.bounds.w - 4e-6),
      y: run.bounds.y + run.rand() * run.bounds.h };
  }
  return { x: run.bounds.x + run.rand() * run.bounds.w,
    y: run.bounds.y + (run.rand() < 0.5 ? 4e-6 : run.bounds.h - 4e-6) };
}

function blank(run: Run, faction: Faction, at: { x: number; y: number }): Entity {
  return {
    id: run.nextId++, faction, species: "", parts: [],
    x: at.x, y: at.y, ang: run.rand() * Math.PI * 2,
    held: 0, dwell: 0, partner: -1, flash: 0, spin: run.rand() * 6.28, trail: [],
    wind: 0, strike: 0, sx: 0, sy: 0, cool: 0,
    layer: Math.floor(run.rand() * Math.max(1, run.world.mode)),
  };
}

export function newMotif(run: Run, anywhere = false): Entity {
  const at = anywhere
    ? { x: run.bounds.x + 0.08 * run.bounds.w + run.rand() * 0.84 * run.bounds.w,
        y: run.bounds.y + 0.08 * run.bounds.h + run.rand() * 0.84 * run.bounds.h }
    : edge(run);
  const e = blank(run, "motif", at);
  e.parts = [run.world.pool[Math.floor(run.rand() * run.world.pool.length)]];
  return e;
}

export function newBeast(
  run: Run, species: string, at?: { x: number; y: number }, layer?: number,
): Entity {
  const e = blank(run, "beast", at ?? edge(run));
  e.species = species;
  // Something put at a particular SPOT is put on a particular plane too: the one
  // asked for, or yours. Only arrivals from the edge pick a plane at random.
  if (layer !== undefined) e.layer = layer;
  else if (at && run.layer >= 0) e.layer = run.layer;
  return e;
}

/**
 * Seconds between arrivals.
 *
 * Settling is the phase you are meant to BUILD in, so the water is nearly
 * empty: a beast now and then, something to watch for, not a siege. All the
 * pressure belongs to the reign, where it is a thing you crowned rather than
 * weather. A headless bot that tried to lay out a world under the old rate died
 * mid-construction on every seed and never crowned anything at all.
 */
/** How long a world can be gathered in before it starts filling up, seconds. */
export const STANDING = 150;

/**
 * How many hunters a world you will not leave is allowed to hold.
 *
 * Settling is deliberately quiet — see `spawnGap` — because it is the phase you
 * are meant to BUILD in, and that is right. What was missing is that it had no
 * END. A report came back at 909 s still in aeon 1: 3440 cells, 410 buildings,
 * the bound field freed, ONE hit taken, and a throne that had never been fed.
 * Nothing in the water ever asked the player to stop.
 *
 * So a water you refuse to leave fills up with what lives in it, one more every
 * STANDING seconds. That is not a difficulty curve bolted on; it is the only
 * thing standing water does. The first two minutes are exactly as calm as they
 * have always been, so the phase this protects is untouched — and it is capped
 * at a reign's own crowd, because settling must never be worse than the fight
 * it is preparing you for.
 */
export function settleCap(run: Run): number {
  const base = 1 + Math.floor(run.world.aeon / 3);
  const age = Math.max(0, run.t - run.bornAt);
  return Math.min(4 + Math.floor(run.world.aeon / 2), base + Math.floor(age / STANDING));
}

export function spawnGap(run: Run): number {
  const base = run.phase === "reign" ? 3.2 : 9.0;
  return Math.max(1.3, base - run.world.aeon * 0.3);
}

// ── stepping ────────────────────────────────────────────────────────────────

/**
 * A frame of intent, and nothing more.
 *
 * `move` is a stick: a direction with a magnitude in 0..1, which becomes the
 * offset of the trap from your body. It is not a velocity — there is no way to
 * ask this game to move you, only to ask it where to put the node.
 */
export interface Input {
  move: { x: number; y: number };
  grip: boolean;
  /** Edge-triggered: true on the frame the burst was asked for. */
  dash: boolean;
  /** Held throne button during combat: offer a bond instead of dealing damage. */
  tame?: boolean;
  /**
   * Cross-phase trim, -1..1: a phase shifter on the Y pair's feed. Read only on
   * a Resonant Expedition, and paid for in stored charge — see `crossPhase`.
   * Absent is zero, and zero is the field the glass writes.
   */
  trim?: number;
  /** Antinode II. -1, 0 or +1, edge-triggered: inflate a vesicle and change
   *  plane, down toward the floor or up toward the ceiling. */
  rise?: number;
  /** Antinode II. Held: the direction to throw in. Absent or zero, no shot. */
  fire?: { x: number; y: number };
  /** Antinode II, inside the matter. Held, -1..1: retune your own frequency. */
  tune?: number;
}

export function step(run: Run, input: Input, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return;
  const wet = !run.matter;
  stepWater(run, input, dt);
  // MeM0_ rY reads the frame's news, so it runs last, and only in the water:
  // inside the matter the water's clock is stopped, and so is its field.
  if (wet && !run.matter && run.phase !== "dead") mem0ryStep(run, input, dt);
}

function stepWater(run: Run, input: Input, dt: number): void {
  // Inside the matter the water does not exist for you, and it waits: its
  // clock does not run while you are not in it.
  if (run.matter) { inMatter(run, input, dt); return; }
  const prevT = run.t;
  run.t += dt;
  const w = run.wave;
  const you = run.you;
  const alive = run.phase !== "dead" && run.phase !== "birth";
  // ANTINODE II: firing closes the hand. A throw is a held body let go of, so
  // asking to throw is asking to hold first — one button gathers and fires.
  const firing = !!input.fire && (input.fire.x !== 0 || input.fire.y !== 0);
  const grips = input.grip || firing;
  holdCourt(run, dt);

  // You are a body before you are a player. The drive is set, the trap is put
  // where the stick asked, and then the water moves you along with everything
  // else standing in it.
  // The drive is computed for the water YOU are in, because that is the fluid
  // it is coupling into.
  // THE WATER WARMS. From what you asked for last frame, so the medium below is
  // already the water the temperature implies rather than a frame behind it.
  // Everything downstream inherits it without knowing: the contrast factor of
  // every body, what your trap can hold, the band gap the objective lives in.
  w.tC = warm(w.tC, w.amplitude, w.maxAmplitude, CRUISE_AMPLITUDE, dt);
  w.medium = waterAt(run, you.y, waterLayer(run));

  const wasSpent = w.spent;
  const beforeGrip = w.stamina;
  grip(w, grips && alive, dt);
  rebate(run, beforeGrip, STAMINA_MAX);
  // GILLS, if this run evolved it: the reservoir fills faster, and only while
  // it is filling — a hand that is closed is still spending.
  if (!grips && !w.spent && rankOf(run, "gills") > 0) {
    w.stamina = Math.min(STAMINA_MAX, w.stamina + STAMINA_REGEN * 0.25 * rankOf(run, "gills") * dt);
  }
  if (w.spent && !wasSpent) run.events.push({ kind: "spent" });

  const beforeDash = w.stamina;
  if (alive && input.dash && beginDash(you, w, input.move.x, input.move.y)) {
    rebate(run, beforeDash, STAMINA_MAX);
    // What a burst costs is the pilot's rule; what this run gives back of it is
    // SURGE and a Strider's RUSH, paid straight back so the pilot is untouched.
    const refund = rushing(run) ? DASH_COST : DASH_COST * 0.3 * rankOf(run, "surge");
    if (refund > 0) w.stamina = Math.min(100, w.stamina + refund);
    run.fray.burstCaught = false;
    run.events.push({ kind: "dash", x: you.x, y: you.y });
  }
  concentrate(you, w, grips && alive && !w.spent, dt);
  // The pairs' timing is set before the trap is pointed, because which half of
  // the checkerboard goes under your hand depends on it.
  crossPhase(run, alive ? input.trim ?? 0 : 0, dt);
  const trap = alive
    ? aimFor(you, w, input.move.x, input.move.y)
    : aimFor(you, w, 0, 0);
  run.aim.x = trap.x;
  run.aim.y = trap.y;
  // The glass moves the water, and you are standing in the water. It is
  // powered by the drive, so gripping makes every jet on the chip fiercer —
  // including the one you are trying to get out of.
  // The same water everything else is standing in — see `currentAt`, which used
  // to be computed twice, differently, in two modules.
  const cur = currentAt(run, you.x, you.y);
  const glass = chipFlow(run, you.x, you.y);
  // Where this frame started, for the one test that must not be sampled: a
  // burst crosses more water in a frame than the reach of a catch.
  const from = { x: you.x, y: you.y };
  carry(you, w, dt, run.bounds, { x: cur.x + glass.x, y: cur.y + glass.y });

  if (run.iframe > 0) run.iframe -= dt;
  carryBetween(run, dt);
  if (!alive) { drift(run, dt); return; }

  // ANTINODE II's two verbs. Changing plane before throwing, so a throw on the
  // frame you leave is refused rather than thrown from no plane at all.
  const beforeRise = w.stamina;
  if (input.rise && !(input.rise < 0 && sinkIntoBound(run))) rise(run, input.rise);
  if (w.stamina < beforeRise) rebate(run, beforeRise, STAMINA_MAX);
  if (input.fire && (input.fire.x !== 0 || input.fire.y !== 0)) fling(run, input.fire.x, input.fire.y);

  // arrivals
  run.spawnIn -= dt;
  if (run.spawnIn <= 0 && run.t >= run.world.calm) {
    run.spawnIn = spawnGap(run) * (0.7 + run.rand() * 0.6);
    const live = run.entities.filter((e) => e.faction === "beast").length;
    const cap = run.phase === "reign"
      ? 4 + Math.floor(run.world.aeon / 2)
      : settleCap(run);
    if (live < cap) {
      const table = run.resonance ? [...run.world.wildlife, realm(run.resonance).enemy, realm(run.resonance).enemy] : run.world.wildlife;
      run.entities.push(newBeast(run, table[Math.floor(run.rand() * table.length)]));
    }
  }
  // TWO DIFFERENT THINGS, and conflating them is what made the water a spring.
  // Opening the pool reaches water that ALREADY HAS CELLS IN IT, so that share
  // arrives at once. Replacing what you gathered out is the co-flow's job, and
  // the co-flow is slow.
  if (run.delivered < suspension(run)) {
    run.entities.push(newMotif(run));
    run.delivered++;
  } else {
    run.arriving += arrivalRate(run) * dt;
    if (run.arriving >= 1) {
      const standing = run.entities.filter((e) => e.faction === "motif").length;
      if (standing < suspension(run)) run.entities.push(newMotif(run));
      run.arriving -= 1;
    }
  }

  if (run.lure && run.t >= run.lure.until) run.lure = null;
  release(run, dt);
  walkBodies(run, dt);
  drift(run, dt);
  settle(run, dt);
  mergePass(run, dt);
  washOut(run, dt);
  crystallise(run);
  // Holding the bond button is an explicit ceasefire for your own weapons.
  if (!input.tame) driveStructures(run, dt);
  if (run.phase === "reign") reign(run, dt, !!input.tame);
  if (run.phase !== "reign" && run.phase !== "settle") return;
  support(run, dt);
  allies(run, dt);
  metabolise(run, dt);
  resonanceStep(run, dt, grips);
  // Before contact, so an arm that reaches you inside a burst is caught rather
  // than merely survived. A thrown arm can end the reign, and then nothing
  // after it has a fight to run in.
  riposte(run, !!input.tame, dt, from);
  if (run.phase !== "reign" && run.phase !== "settle") return;
  proteinStep(run, dt);
  flyShots(run, dt);
  stepSupers(run, dt, prevT, input.move);
  stepTowers(run, dt, prevT, !!input.tame);
  if (run.phase === "reign" && run.throne.awake && run.throne.hp <= 0 && !run.throne.fell) {
    if (kingFalls(run, false)) { birth(run); return; }
  }
  contact(run, dt);
  if (input.tame) bondWithSovereign(run, dt);
  else run.bond.progress = 0;
}

/**
 * The other field, getting out.
 *
 * It does not leave the instant the gap catches it. A mode has to build up in
 * the channel, and the seconds it takes are seconds you have to keep the
 * crystal standing — which is the whole of the tension, because the thing you
 * crowned eats buildings and every one it takes retunes the gap out from under
 * you.
 */
function release(run: Run, dt: number): void {
  const b = run.bound;
  if (b.free) return;

  if (catches(run.gap, b.omega)) {
    b.held += dt;
    if (b.held >= RELEASE_TIME) {
      b.free = true;
      run.score += 80;
      run.integrity = Math.min(maxIntegrity(run), run.integrity + 1);
      run.events.push({ kind: "freed", x: b.x, y: b.y });
    }
  } else if (b.held > 0) {
    b.held = Math.max(0, b.held - dt * 0.6);
  }
}

// ── the matter (Antinode II, slice 3) ──────────────────────────────────────

/** How close to the bound field you must be on the floor to sink into it, m. */
export const BOUND_REACH = 100e-6;
/** What getting it out yourself is worth: twice what building it free pays. */
export const ESCAPE_SCORE = 160;

/**
 * Sink into the bound field, if you are on it.
 *
 * Only from the floor plane, because the field is IN the matter and the floor
 * is the water touching it; only while it is still bound, because a freed
 * field has left. Returns false to let the ordinary sink happen (or refuse).
 */
export function sinkIntoBound(run: Run): boolean {
  const b = run.bound;
  if (b.free || run.matter || run.transit) return false;
  if (run.phase === "dead" || run.phase === "birth") return false;
  // Not during a fight: the water stops while you are in the matter, so a dive
  // would be a free pause with the king frozen mid-swing.
  if (run.phase === "reign") return false;
  if (run.layer !== 0) return false;
  if (Math.hypot(run.you.x - b.x, run.you.y - b.y) > BOUND_REACH) return false;
  const seed = Math.floor(run.rand() * 0x100000000);
  run.matter = buildMatter(seed, b.omega, run.world.medium, run.world.pitch);
  run.habits.dives++;
  run.events.push({ kind: "bound-in", x: b.x, y: b.y });
  return true;
}

/**
 * Why a dive would be refused right here, for the player to read; null when
 * you are not on the field or nothing stops you.
 */
export function diveRefusal(run: Run): string | null {
  const b = run.bound;
  if (b.free || run.layer !== 0) return null;
  if (Math.hypot(run.you.x - b.x, run.you.y - b.y) > BOUND_REACH) return null;
  if (run.phase === "reign") return "THE KING HOLDS THE WATER · NO DIVING INTO THE MATTER DURING A FIGHT";
  return null;
}

/**
 * A frame inside the matter. The water is frozen; the matter's own rules run
 * (matter.ts), and its outcome is settled here, in the run's terms.
 *
 * Escaping frees the field exactly as a built crystal would, and pays more.
 * Dissolving costs a point of integrity but never the last one: you radiated
 * away, nothing held you, and in this game nothing dies except by being held.
 */
function inMatter(run: Run, input: Input, dt: number): void {
  const m = run.matter!;
  const b = run.bound;
  const p = perks(run.habits);
  for (const e of stepMatter(m, { move: input.move, tune: input.tune, rise: input.rise, leak: p.matterLeak, slew: p.matterSlew }, dt)) {
    if (e.kind === "squeezed") run.events.push({ kind: "squeezed" });
    else if (e.kind === "lifted") run.events.push({ kind: "stratum", layer: e.layer });
    else if (e.kind === "lift-refused") run.events.push({ kind: "refuse", x: b.x, y: b.y, text: e.text });
    else if (e.kind === "touched") run.events.push({ kind: "touched", by: e.by });
    else if (e.kind === "crushed") run.events.push({ kind: "crushed", by: e.by });
    else if (e.kind === "pulse-wind" || e.kind === "keeper-down") run.events.push({ kind: e.kind });
    else if (e.kind === "core-crushed") run.events.push({ kind: "core-crushed", left: e.left });
  }
  if (!m.outcome) return;
  const escaped = m.outcome === "escaped";
  run.matter = null;
  run.you.x = b.x;
  run.you.y = b.y;
  run.iframe = Math.max(run.iframe, 1.5);
  if (escaped) {
    b.free = true;
    b.held = RELEASE_TIME;
    run.habits.escapes++;
    run.score += ESCAPE_SCORE;
    run.integrity = Math.min(maxIntegrity(run), run.integrity + 2);
    run.events.push({ kind: "freed", x: b.x, y: b.y });
  } else {
    run.integrity = Math.max(1, run.integrity - 1);
  }
  run.events.push({ kind: "bound-out", x: b.x, y: b.y, escaped });
}

// ── motion ──────────────────────────────────────────────────────────────────

function drift(run: Run, dt: number): void {
  const w = run.wave;
  const uStream = streamingSpeed(w.amplitude);
  const ix = indexStructures(run.structures);
  const scratch: Structure[] = [];

  for (const e of run.entities) {
    const p = particleOf(e);
    // Every body answers to the water IT is in, not the water you are in.
    const water = waterAt(run, e.y, e.layer);
    const lw = inWater(w, water);
    // The radiation part is stiff and is integrated as such; everything below
    // is a slow drift laid over the top of it.
    const moved = advance(lw, e.x, e.y, p, dt);
    let dx = 0, dy = 0;

    if (uStream > 0) {
      e.ang += (run.rand() * 2 - 1) * 5 * dt;
      dx += uStream * Math.cos(e.ang);
      dy += uStream * Math.sin(e.ang);
    }

    const cur = currentAt(run, e.x, e.y);
    dx += cur.x;
    dy += cur.y;

    // And the glass. Nothing here asks how big the thing is: a flow carries
    // whatever is in it. The size dependence is already in the room — `advance`
    // above put the radiation force on the same body this frame, and that force
    // goes as radius cubed while this drag goes as radius. A cell holds its node
    // against a jet and a mote does not, and neither of them was told to.
    const flow = flowAt(CHIP, e.x, e.y, w.amplitude);
    dx += flow.x;
    dy += flow.y;

    if (e.faction === "beast" && run.phase !== "birth") {
      const swim = together(e.layer, run.layer) ? hunt(run, e, dt) : { x: 0, y: 0 };
      dx += swim.x;
      dy += swim.y;
    }

    // What you built pulls on what answers to it, whether or not you are here —
    // on every plane the body it belongs to can reach.
    if (contrastFactor(p, water) > 0) {
      for (const s of nearStructures(ix, e.x, e.y, scratch)) {
        if (!s.serves.includes(e.layer)) continue;
        const grab = s.reach * 1.1;
        for (const [lx, ly] of s.lobes) {
          const qx = s.x + lx * s.reach - e.x;
          const qy = s.y + ly * s.reach - e.y;
          const r = Math.hypot(qx, qy);
          if (r > 1e-9 && r < grab) {
            const pull = (s.ruin ? 2.2e-5 : 4.4e-5) * (1 - r / grab);
            dx += (qx / r) * pull;
            dy += (qy / r) * pull;
          }
        }
      }
    }

    e.x = moved.x + dx * dt;
    e.y = moved.y + dy * dt;
    e.spin += dt * 1.5;

    const rad = p.radius;
    const b = run.bounds;
    if (e.x < b.x + rad) { e.x = b.x + rad; e.ang = Math.PI - e.ang; }
    if (e.x > b.x + b.w - rad) { e.x = b.x + b.w - rad; e.ang = Math.PI - e.ang; }
    if (e.y < b.y + rad) { e.y = b.y + rad; e.ang = -e.ang; }
    if (e.y > b.y + b.h - rad) { e.y = b.y + b.h - rad; e.ang = -e.ang; }

    e.trail.push(e.x, e.y);
    while (e.trail.length > 18) e.trail.shift();
    if (e.flash > 0) e.flash -= dt;
  }
}

/**
 * What the water is coming for: you, or the lure you left standing.
 *
 * ONE HOME, because it is asked by hunting, by ambushing, by the king's own
 * drag and by a charge's lane, and a lure that some of those believed in and
 * others did not would be a decoy that pulls a hunter off you and walks a king
 * onto you at the same time.
 */
export function prey(run: Run): { x: number; y: number } {
  const l = run.lure;
  return l && run.t < l.until ? l : run.you;
}

/** Seconds a lure stands for, and what it costs. */
export const LURE_TIME = 6;
export const LURE_COST = 1;

export type LureResult = "placed" | "none" | "wrong-phase";

/** Leave a cell behind to sing in your place. */
export function dropLure(run: Run, index: number): LureResult {
  if (run.phase !== "settle" && run.phase !== "reign") return "wrong-phase";
  const c = run.cells[index] ?? run.cells[0];
  if (!c) return "none";
  run.cells.splice(run.cells.indexOf(c), LURE_COST);
  run.lure = { x: run.you.x, y: run.you.y, until: run.t + LURE_TIME };
  run.events.push({ kind: "lure", x: run.you.x, y: run.you.y, group: c.group.hm });
  return "placed";
}

/** How near you have to be before a hunter gathers itself. */
export const STRIKE_RANGE = 120e-6;
/** And how long it must wait before doing it again. */
export const STRIKE_COOL = 1.5;

/**
 * A hunter's own swimming, which is the only part of it that is not physics.
 *
 * It walks at you until it is close enough to be worth committing, then it
 * STOPS and gathers, and then it goes — along the direction it had when it
 * committed, not the one you are at now. That last clause is the whole
 * mechanic: a strike is dodged by not being there any more, and a burst gets
 * you two hundred microns in seven frames.
 *
 * A body you have hold of does none of it. Being caught is not a damage state,
 * it is the removal of everything the thing was about to do.
 */
function hunt(run: Run, e: Entity, dt: number): { x: number; y: number } {
  const b = beast(e.species);
  if (b.behaviour === "drift") return { x: 0, y: 0 };

  // HELD IS HELD, AND IT COMES FIRST. A tender that went on mending while your
  // hand was closed on it would be the one body in the water outside the rule
  // the whole bestiary runs on.
  // ANTINODE II: a body your shots or your landing have pinned is held too,
  // until the pin wears off (fling.ts PIN_DECAY). That is what a hit is FOR.
  if (e.held > 0 || (e.seized ?? 0) > 0 || (e.pinned ?? 0) > 0) {
    e.wind = 0;
    e.strike = 0;
    e.dwell = 0;
    return { x: 0, y: 0 };
  }

  // THE TWO THAT DO NOT WANT YOU. A tender wants the thing you crowned and a
  // leech wants what you built, so neither of them is lured and neither of
  // them is dodged — both are answered by being held, like everything else.
  if (b.behaviour === "tend") return tend(run, e, dt);
  if (b.behaviour === "graze") return graze(run, e, dt);

  if (e.strike > 0) {
    e.strike = Math.max(0, e.strike - dt);
    return { x: e.sx * b.speed * b.surge, y: e.sy * b.speed * b.surge };
  }

  const at = prey(run);
  const hx = at.x - e.x, hy = at.y - e.y;
  const r = Math.hypot(hx, hy) || 1e-12;

  if (e.wind > 0) {
    e.wind = Math.max(0, e.wind - dt);
    if (e.wind === 0) {
      e.strike = b.strike;
      e.sx = hx / r;
      e.sy = hy / r;
      e.cool = STRIKE_COOL;
      run.events.push({ kind: "strike", x: e.x, y: e.y, species: e.species });
    }
    return { x: 0, y: 0 };   // it gathers, and while it gathers it is standing still
  }

  if (e.cool > 0) e.cool = Math.max(0, e.cool - dt);
  else if (b.wind > 0 && r < STRIKE_RANGE) {
    e.wind = b.wind;
    run.events.push({ kind: "coil", x: e.x, y: e.y, species: e.species });
    return { x: 0, y: 0 };
  }

  if (b.behaviour === "orbit") {
    const turn = e.species === "phason" && run.resonance ? (Math.sin(run.resonance.psi) >= 0 ? 1 : -1) : (e.id % 2 ? 1 : -1);
    const inward = r > STRIKE_RANGE * 0.9 ? 0.8 : 0.25;
    return { x: (hx * inward - hy * turn) / r * b.speed,
      y: (hy * inward + hx * turn) / r * b.speed };
  }
  if (b.behaviour === "ambush" && r > STRIKE_RANGE * 1.6) return { x: 0, y: 0 };
  return { x: (hx / r) * b.speed, y: (hy / r) * b.speed };
}

/** How near a tender has to be to mend the king, and how fast it mends. */
export const TEND_REACH = 40e-6;
export const TEND_RATE = 9;
/** How long a leech takes to finish a building, and how near it has to fasten. */
export const GNAW_TIME = 6;
export const GNAW_REACH = 22e-6;

/**
 * A tender, mending what you crowned.
 *
 * It only mends a king that is awake and still alive, and it cannot take one
 * past the bar it woke with. While your hand or a companion has hold of it, it
 * does nothing at all — `hunt` has already returned by then.
 */
function tend(run: Run, e: Entity, dt: number): { x: number; y: number } {
  const b = beast(e.species);
  const k = run.throne;
  const dx = k.x - e.x, dy = k.y - e.y;
  const r = Math.hypot(dx, dy) || 1e-12;
  if (r > TEND_REACH) return { x: (dx / r) * b.speed, y: (dy / r) * b.speed };
  if (k.awake && k.hp > 0 && k.hp < k.maxHp) {
    const heal = Math.min(TEND_RATE * dt, k.maxHp - k.hp);
    k.hp += heal;
    if (run.rand() < dt * 2) run.events.push({ kind: "tended", x: k.x, y: k.y, heal });
  }
  return { x: 0, y: 0 };
}

/**
 * A leech, gnawing at what you built.
 *
 * It fastens on the nearest arm tip it can reach on its own plane and eats the
 * building in GNAW_TIME seconds. Lifting the building out from under it works
 * as well as killing it, which is the cheaper answer and the one nobody thinks
 * of.
 *
 * AND STANDING THERE WORKS TOO, which nobody wrote: your idle lattice pins a
 * body of its contrast to the nearest node, and near you that out-pulls its
 * own swimming, so it cannot close on a tip you are standing over. A standing
 * wave is a fence — the same sentence pilot.ts is built on — and here it
 * happens to be a fence around your crystal.
 */
function graze(run: Run, e: Entity, dt: number): { x: number; y: number } {
  const b = beast(e.species);
  // AT AN ARM TIP, NOT AT THE MIDDLE. A building holds what it catches out at
  // its lobe tips — forty microns from its centre — and its own pull parks the
  // leech there, so a reach measured from the centre could never be closed and
  // the thing gnawed at nothing for ever.
  let target: Structure | null = null;
  let best = Infinity;
  let bx = 0, by = 0;
  const resonant = e.species === "dislocator" ? constructIds(run) : new Set<number>();
  const preferred = run.structures.filter(s => resonant.has(s.id) && s.serves.includes(e.layer));
  for (const s of preferred.length ? preferred : run.structures) {
    if (!s.serves.includes(e.layer)) continue;
    for (const [lx, ly] of s.lobes) {
      const tx = s.x + lx * s.reach, ty = s.y + ly * s.reach;
      const d = Math.hypot(tx - e.x, ty - e.y);
      if (d < best) { best = d; target = s; bx = tx; by = ty; }
    }
  }
  if (!target) { e.dwell = 0; return { x: 0, y: 0 }; }
  if (best > GNAW_REACH) {
    e.dwell = 0;
    const dx = bx - e.x, dy = by - e.y;
    const r = Math.hypot(dx, dy) || 1e-12;
    return { x: (dx / r) * b.speed, y: (dy / r) * b.speed };
  }
  e.dwell += dt;
  if (e.dwell >= GNAW_TIME) {
    e.dwell = 0;
    run.structures = run.structures.filter((s) => s !== target);
    run.events.push({ kind: "gnawed", x: target.x, y: target.y, group: target.hm });
    retune(run);
  }
  return { x: 0, y: 0 };
}

// ── being held ──────────────────────────────────────────────────────────────

/**
 * Is this body caught?
 *
 * Two conditions and they are different questions. The drive where it stands
 * has to be strong enough to own it at all, and it has to be inside the well
 * that leads to one of ITS OWN traps — nodes or antinodes according to the sign
 * of its contrast, which trapPositions already knows. Nothing here asks what
 * the body is, which is why the sovereign can be put through it.
 */
export function capturedAt(w: Wave, x: number, y: number, p: Particle): boolean {
  if (localAmplitude(w, x, y) < HOLD_PRESSURE) return false;
  const nx = nearest(trapPositions(axisX(w), p, CHANNEL_W), x);
  const ny = nearest(trapPositions(axisY(w), p, CHANNEL_H), y);
  if (nx === null || ny === null) return false;
  return Math.hypot(nx - x, ny - y) < captureRadius(w.pitch) + p.radius * 0.5;
}

/**
 * Whether a body is sitting on one of your lattice's nodes, held or not.
 *
 * ANTINODE II's ammunition test. `capturedAt` asks whether a node is DEEP
 * enough to hold a body against everything else; a phase jump does not care.
 * Flip the drive and everything sitting on a node is suddenly sitting on a
 * hill, so everything seated near you can be thrown, gripped or not.
 */
export function seated(run: Run, e: Entity): boolean {
  if (e.layer < 0) return false;
  const lw = inWater(run.wave, waterAt(run, e.y, e.layer));
  const p = particleOf(e);
  const nx = nearest(trapPositions(axisX(lw), p, CHANNEL_W), e.x);
  const ny = nearest(trapPositions(axisY(lw), p, CHANNEL_H), e.y);
  if (nx === null || ny === null) return false;
  return Math.hypot(nx - e.x, ny - e.y) < captureRadius(lw.pitch) + p.radius * 0.5;
}

/**
 * The nearest point where your lattice would hold a body like `p`, near (x, y).
 *
 * A body goes where its contrast sends it: node or antinode, and which one
 * depends on the body AND the water. Putting something down where YOU are puts
 * it on your own lattice, which for a body of the other sign is the one place
 * the field has nothing to say to it. Put it here instead.
 */
export function trapNear(run: Run, x: number, y: number, p: Particle, layer: number): { x: number; y: number } {
  const lw = inWater(run.wave, waterAt(run, y, layer));
  const nx = nearest(trapPositions(axisX(lw), p, CHANNEL_W), x);
  const ny = nearest(trapPositions(axisY(lw), p, CHANNEL_H), y);
  return { x: nx ?? x, y: ny ?? y };
}

/** The slowest a held body's clock may run, as a fraction of real time. */
export const HELD_FLOOR = 0.1;

function settle(run: Run, dt: number): void {
  const w = run.wave;
  const dead: Entity[] = [];

  for (const e of run.entities) {
    // Your hand is a spot in three dimensions and it is centred on your plane.
    if (!together(e.layer, run.layer)) { e.held = 0; continue; }
    const lw = inWater(w, waterAt(run, e.y, e.layer));
    if (!capturedAt(lw, e.x, e.y, particleOf(e))) {
      e.held = 0;
      continue;
    }
    if (e.faction !== "beast") { e.held += dt; continue; } // a motif has no species to ask
    // A deeper well comes apart faster, and a shallower one slower — in the
    // same proportion as the well, which out of quadrature is not one. Exactly
    // dt at quadrature, which is every ordinary run. Floored above zero,
    // because `held > 0` is also what tells a hunter it is held (see `hunt`)
    // and a body in your hand must never be free to strike from it.
    e.held += dt * Math.max(HELD_FLOOR, wellDepth(lw, e.x, e.y, particleOf(e)));
    // MeM0_ rY: in a strong field your hold takes things apart sooner.
    const holds = beast(e.species).hold * (1 - 0.2 * rankOf(run, "cilia")) * holdScale(run);
    if (e.held + (e.pinned ?? 0) >= holds) dead.push(e);
  }
  for (const e of dead) kill(run, e);
}

export function kill(run: Run, e: Entity): void {
  const b = beast(e.species);
  run.entities = run.entities.filter((x) => x !== e);
  run.score += b.score;
  resonanceKill(run, e.species);
  // Killing pays for itself: grip is the only offence and the only defence, so
  // running dry has to be recoverable by fighting rather than only by waiting.
  run.wave.stamina = Math.min(100, run.wave.stamina + KILL_REFUND);
  if (run.wave.stamina > 25) run.wave.spent = false;
  run.events.push({ kind: "kill", x: e.x, y: e.y, species: e.species, score: b.score });

  // PHAGOCYTE, if this run evolved it: what you take apart mends you, now and then.
  const every = phagocyteEvery(rankOf(run, "phagocyte"));
  if (Number.isFinite(every) && b.behaviour !== "drift") {
    run.evolution.kills++;
    if (run.evolution.kills >= every) {
      run.evolution.kills = 0;
      if (run.integrity < maxIntegrity(run)) {
        run.integrity++;
        run.events.push({ kind: "mended", x: e.x, y: e.y });
      }
    }
  }

  if (b.behaviour === "split") {
    for (let i = 0; i < 2; i++) {
      run.entities.push(newBeast(run, "mote", {
        x: e.x + (run.rand() * 2 - 1) * 20e-6,
        y: e.y + (run.rand() * 2 - 1) * 20e-6,
      }, e.layer));
    }
  }
}

// ── merging, and what your buildings do while you are away ──────────────────

/**
 * The buildings near a point, without asking about all of them.
 *
 * Two passes ask "which structures reach this spot?" for every entity in the
 * water — the pull in `drift` and the binding in `underStructure` — and both
 * were written when a player had twenty-six buildings. A report came back with
 * FOUR HUNDRED AND TEN of them and 636 motifs, which is a million distance
 * checks a frame in each pass: measured at 53.5 ms of simulation per frame,
 * so the game was running at nineteen frames a second before anything was
 * drawn, and the player was in slow motion without being told why.
 *
 * A building's influence stops at its arm tips plus their catch, so 2.1 reaches
 * from its centre bounds it. A grid of that pitch puts every structure that can
 * possibly matter in the nine squares around a point. It is rebuilt every frame
 * rather than cached because inserting 410 structures twice is nothing against
 * what it saves, and a cache would have to be invalidated by walking, lifting,
 * discharging and the king's appetite — four places to forget.
 */
interface Near {
  cell: number;
  grid: Map<number, Structure[]>;
}

function indexStructures(ss: readonly Structure[]): Near {
  let cell = 40e-6;
  for (const s of ss) cell = Math.max(cell, s.reach * 2.1);
  const grid = new Map<number, Structure[]>();
  for (const s of ss) {
    const key = (Math.floor(s.x / cell) + KEY_ORIGIN) * KEY_STRIDE
      + (Math.floor(s.y / cell) + KEY_ORIGIN);
    const at = grid.get(key);
    if (at) at.push(s);
    else grid.set(key, [s]);
  }
  return { cell, grid };
}

/** Fills `out` with the structures that could reach (x, y). Reuses the array,
 *  because this is called once per entity per pass per frame. */
function nearStructures(ix: Near, x: number, y: number, out: Structure[]): Structure[] {
  out.length = 0;
  const cx = Math.floor(x / ix.cell);
  const cy = Math.floor(y / ix.cell);
  for (let ox = -1; ox <= 1; ox++) {
    for (let oy = -1; oy <= 1; oy++) {
      const at = ix.grid.get((cx + ox + KEY_ORIGIN) * KEY_STRIDE + (cy + oy + KEY_ORIGIN));
      if (at) for (const s of at) out.push(s);
    }
  }
  return out;
}

/**
 * How wide a catch each of a building's arm tips has, as a fraction of its
 * holding radius.
 *
 * Exported for the reason LOBE_ARC and LOBE_RANGE were: the surface has to draw
 * the same region the rule is computed in. That comment says the player "was
 * shown a forty-micron stub and handed a three-hundred-micron gun"; this is the
 * same fault the other way round — an arm tip is drawn as a dot two pixels
 * across and binds anything inside twenty microns of it.
 *
 * It matters now in a way it did not before. A bubble cavity concentrates what
 * the water is carrying into a POINT, and a building holds along a RING of arm
 * tips, so whether a structure at a cavity farms or does nothing comes down to
 * whether one tip lands on the core. Measured, both at the same cavity with the
 * player idle on the far side of the channel for two minutes: a tip on the core
 * makes six cells, a tip fifty microns off makes none. That is a real decision
 * and it was invisible.
 */
export const HOLD_CATCH = 0.55;

/** True if this point is inside some structure's holding field. The hold points
 *  are computed inline rather than through `holdPoints`, which allocates an
 *  array per structure and was being called once per motif per frame. */
function underStructure(
  ix: Near, scratch: Structure[], x: number, y: number, layer: number,
): boolean {
  for (const s of nearStructures(ix, x, y, scratch)) {
    if (!s.serves.includes(layer)) continue;
    const catchR = s.reach * HOLD_CATCH;
    for (const [lx, ly] of s.lobes) {
      const hx = s.x + lx * s.reach - x;
      const hy = s.y + ly * s.reach - y;
      if (Math.hypot(hx, hy) < catchR) return true;
    }
  }
  return false;
}

/**
 * Everything within binding distance, without asking every pair.
 *
 * Two motifs can only bind inside BIND_RADIUS, so a grid of exactly that pitch
 * puts every possible partner in the nine cells around a mote and nowhere else.
 * The pairwise sweep this replaces was the whole reason the suspension had to
 * be capped: it was O(n^2), and at the 636 motifs a full channel asks for it
 * cost 8.5 ms a frame against a 16.7 ms budget. It is O(n) now and the cap is
 * gone, so the water carries the concentration it should.
 *
 * Order is preserved exactly — a mote still partners with the nearest candidate
 * of HIGHER index — because a merge consumes one of the pair and which one it
 * consumes decides where the survivor ends up. Same answer, less asking.
 */
function neighbourhood(ms: readonly Entity[]): Map<number, number[]> {
  const grid = new Map<number, number[]>();
  for (let i = 0; i < ms.length; i++) {
    const key = cellKey(ms[i].x, ms[i].y);
    const at = grid.get(key);
    if (at) at.push(i);
    else grid.set(key, [i]);
  }
  return grid;
}

/**
 * Which grid square a point is in, as one number.
 *
 * Multiplied rather than bit-shifted on purpose: a shift in JS is 32-bit
 * signed, and the offset that keeps negative coordinates in range would push
 * this past 2^31 and wrap. The channel is a couple of hundred squares across,
 * so the product stays small enough to be an exact integer in a double.
 */
const KEY_ORIGIN = 32768;
const KEY_STRIDE = 65536;
function cellKey(x: number, y: number): number {
  const cx = Math.floor(x / BIND_RADIUS) + KEY_ORIGIN;
  const cy = Math.floor(y / BIND_RADIUS) + KEY_ORIGIN;
  return cx * KEY_STRIDE + cy;
}

function mergePass(run: Run, dt: number): void {
  const ms = run.entities.filter((e) => e.faction === "motif");
  const gripping = handed(run.you);
  const gone = new Set<number>();
  const grid = neighbourhood(ms);
  const ix = indexStructures(run.structures);
  const scratch: Structure[] = [];
  const reach: Entity[] = [];

  for (let i = 0; i < ms.length; i++) {
    const a = ms[i];
    if (gone.has(a.id)) continue;
    let best: Entity | null = null;
    let bestR = BIND_RADIUS;
    reach.length = 0;
    const cx = Math.floor(a.x / BIND_RADIUS);
    const cy = Math.floor(a.y / BIND_RADIUS);
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const at = grid.get((cx + ox + KEY_ORIGIN) * KEY_STRIDE + (cy + oy + KEY_ORIGIN));
        if (!at) continue;
        for (const j of at) {
          if (j <= i) continue;                      // the same pair, once
          const b = ms[j];
          if (gone.has(b.id)) continue;
          if (!together(a.layer, b.layer)) continue; // not in the same trap at all
          const r = Math.hypot(a.x - b.x, a.y - b.y);
          if (r >= BIND_RADIUS) continue;
          reach.push(b);
          if (r < bestR) { bestR = r; best = b; }
        }
      }
    }
    if (!best) { a.dwell = 0; a.partner = -1; continue; }

    // A structure holds them together as well as your hand does. This is why
    // building is worth anything: what you left standing keeps working.
    const bound = gripping || underStructure(ix, scratch, a.x, a.y, a.layer);
    if (!bound) { a.dwell = 0; a.partner = -1; continue; }

    let mate = best;
    let asm = assemble([...a.parts, ...mate.parts]);

    // THE NEAREST ONE REFUSING IS NOT THE SAME AS NOTHING GOING. This took the
    // nearest partner, tried it, and gave up for the frame if it would not
    // join — so a pentamer standing one micron closer than a dimer stopped the
    // dimer from binding too. The RULE is "a pentamer joins nothing, ever",
    // which is the crystallographic restriction theorem and is correct. The
    // CODE was saying something much stronger and nobody wrote it down.
    //
    // WHAT IT IS WORTH, AND THE HONEST ANSWER IS "NOT CELLS". The shadowing is
    // real and was measured first: over three seeds at a settled pool of 848,
    // the share of binding opportunities lost to a nearer refuser is 2.9 per
    // cent in the first water and 8 per cent from the third on, once pentamers
    // are dissolved in it, with a quarter of every refusal holding a partner in
    // the same nine squares that was never asked.
    //
    // It does not come out the other end. A/B over four seeds and three waters,
    // 240 s each of a gripping player: 1106 -> 1096 cells, 826 -> 829,
    // 1178 -> 1183. That is noise, and it is in the file so that nobody spends
    // a session expecting this to be the thing that makes a late water gather.
    // A merge also needs BIND_DWELL of continuous partnership and a hand or a
    // building over it, and most of those shadowed opportunities were never
    // going to survive that.
    //
    // It is kept because the CODE was saying something the RULES do not, which
    // is its own reason, and because it costs nothing: it runs only on a
    // refusal, and `reach` is a reused array rather than a fresh one per motif
    // — see rule 14. Frame time over the same A/B was 1.104 -> 1.078 ms at the
    // sixfold water, which is to say unchanged.
    if (!asm.group && !asm.partial && reach.length > 1) {
      let joinR = Infinity;
      for (const b of reach) {
        if (b === best) continue;
        const r = Math.hypot(a.x - b.x, a.y - b.y);
        if (r >= joinR) continue;
        const other = assemble([...a.parts, ...b.parts]);
        if (other.group || other.partial) { joinR = r; mate = b; asm = other; }
      }
    }

    if (!asm.group && !asm.partial) {
      if (a.flash <= 0) {
        a.flash = 0.45; mate.flash = 0.45;
        run.events.push({
          kind: "refuse", x: (a.x + mate.x) / 2, y: (a.y + mate.y) / 2,
          text: asm.refusal ?? "unknown",
        });
      }
      const dx = a.x - mate.x, dy = a.y - mate.y, r = Math.hypot(dx, dy) || 1e-9;
      a.x += (dx / r) * 7e-6; a.y += (dy / r) * 7e-6;
      mate.x -= (dx / r) * 7e-6; mate.y -= (dy / r) * 7e-6;
      a.dwell = 0; a.partner = -1;
      continue;
    }

    if (a.partner === mate.id) a.dwell += dt;
    else { a.partner = mate.id; a.dwell = dt; }

    if (a.dwell >= BIND_DWELL) {
      a.parts = [...a.parts, ...mate.parts];
      a.x = (a.x + mate.x) / 2; a.y = (a.y + mate.y) / 2;
      a.dwell = 0; a.partner = -1; a.flash = 0.4;
      gone.add(mate.id);
      run.events.push({ kind: "merge", x: a.x, y: a.y });
    }
  }
  if (gone.size) run.entities = run.entities.filter((e) => !gone.has(e.id));
}

/**
 * What the water carries away again.
 *
 * THE OTHER HALF OF A FLOW, and it was missing. Arrivals became a rate when the
 * suspension stopped being a spring, but nothing ever left, and a channel that
 * only fills is not a channel. The consequence was slow and invisible:
 * everything usable gets consumed into cells, pentamers can be consumed by
 * NOTHING — the crystallographic restriction theorem, and the game says so —
 * so a long-lived water silts up with the one thing in it that cannot be used.
 * Measured before this existed: 35 per cent pentamers at a minute, 59 at seven,
 * 80 at fifteen. Gathering got quietly worse the longer you played and the only
 * symptom was a refusal count nobody could read.
 *
 * A particle's residence time is the pool's width over the speed the water
 * crosses it — the same figure `arrivalRate` is built from, used the other way
 * round, so what comes in and what goes out are the same physics and cannot
 * drift apart.
 *
 * WHAT IS HELD STAYS. That is the whole of what a trap is for, and it is what
 * makes this a rule about the game rather than a tax on it: your grip holds
 * things, a building's arm tips hold things, and anything already part-assembled
 * has begun to aggregate. Everything else is in transit and always was.
 */
function washOut(run: Run, dt: number): void {
  const past = run.world.current + streamingSpeed(run.wave.amplitude);
  if (past <= 0) return;
  const leaving = past / run.bounds.w;          // 1 / residence time
  if (leaving <= 0) return;

  const ix = indexStructures(run.structures);
  const scratch: Structure[] = [];
  const gone = new Set<number>();

  for (const e of run.entities) {
    if (e.faction !== "motif") continue;
    if (e.parts.length > 1) continue;           // already aggregating
    if (run.rand() >= leaving * dt) continue;
    if (capturedAt(run.wave, e.x, e.y, particleOf(e))) continue;
    if (underStructure(ix, scratch, e.x, e.y, e.layer)) continue;
    gone.add(e.id);
  }
  if (gone.size) run.entities = run.entities.filter((e) => !gone.has(e.id));
}

function crystallise(run: Run): void {
  const keep: Entity[] = [];
  for (const e of run.entities) {
    if (e.faction !== "motif") { keep.push(e); continue; }
    const asm = assemble(e.parts);
    if (asm.crystallises && asm.group) {
      run.cells.push(cellFor(asm.group));
      run.built++;
      run.score += 6;
      run.wave.stamina = 100;
      run.wave.spent = false;
      run.events.push({ kind: "crystal", x: e.x, y: e.y, group: asm.group });
    } else {
      keep.push(e);
    }
  }
  run.entities = keep;
}

// ── building ────────────────────────────────────────────────────────────────

/**
 * Recompute the dispersion of what you have built.
 *
 * Called whenever the set of structures changes and never otherwise: a
 * plane-wave expansion is sixty milliseconds, which is nothing on the frame you
 * place a building and impossible sixty times a second.
 */
/**
 * The lattice everything you build sits on, m.
 *
 * It is the spacing this water's bound field needs, so a properly made body and
 * a freed field stop being two problems. They were only ever two because the
 * placements were freehand and the player had to hit a twenty-micron band by
 * hand, twenty-six times, while being hunted.
 */
export function latticePitch(run: Run): number {
  return run.spacing ? (run.spacing.lo + run.spacing.hi) / 2 : run.world.pitch * 1.3;
}

/**
 * Recompute what is joined to what, without asking about dispersion.
 *
 * A body that WALKS keeps its spacing, so its band structure is unchanged and
 * there is no reason to spend sixty milliseconds finding that out again. Only a
 * change of shape needs the full retune.
 */
export function reshape(run: Run): void {
  const liveIds = new Set(run.structures.map((s) => s.id));
  for (const id of run.bond.limbReadyAt.keys()) if (!liveIds.has(id)) run.bond.limbReadyAt.delete(id);
  run.organelles = run.organelles.filter((o) => liveIds.has(o.hostId));
  if (run.resonance) run.resonance.constructs = run.resonance.constructs.filter(c => c.ids.every(id => liveIds.has(id)));
  const pitch = latticePitch(run);
  run.bodies = bodiesOf(run.structures, pitch);
  run.opened = Math.max(run.opened, run.bodies[0]?.cells.length ?? 0);
  run.bounds = boundsFor(run.ebb ? (run.bodies[0]?.cells.length ?? 0) : run.opened);
  for (const b of run.bodies) {
    const zs = reaches(b, pitch);
    for (const c of b.cells) c.serves = zs;
  }
}

/**
 * Organisms walking.
 *
 * A body big enough to work on its own follows you, one lattice site at a time,
 * along a direction its own symmetry has. It moves by having the lattice swept
 * under it, so its pace is set by trajectory.maxSweepSpeed at the drive its
 * furthest cell can actually feel — which means it only walks while you are
 * standing among it, and a big organism is slower than a small one because the
 * far end of a big one is always in weak field.
 *
 * A step is refused rather than half-taken. Every cell must have somewhere to
 * land: inside the arena, not on another body, not on the throne. A body that
 * cannot put all of itself down does not move, because a body that leaves part
 * of itself behind is not walking.
 */
function walkBodies(run: Run, dt: number): void {
  const pitch = latticePitch(run);
  let moved = false;

  for (const body of run.bodies) {
    if (!autonomous(body)) continue;

    const v = walkSpeed(body, run.wave);
    if (!(v > 0)) continue;

    const lead = body.cells[0];
    lead.gait += v * dt;
    if (lead.gait < pitch) continue;
    lead.gait = 0;

    const dir = gaitDirection(body, run.you.x, run.you.y);
    if (!dir) continue;

    // IT KEEPS A SITE CLEAR, MEASURED FROM ITS NEAREST CELL.
    //
    // Following to within one site of the player meant a large organism stood
    // on every lattice site around them and building stopped working. Measuring
    // the clearance from the body's CENTRE instead was worse and in the other
    // direction: a twelve-cell body has an extent of two hundred microns, so it
    // had to hang back four hundred and thirty — which is the far edge of what
    // the sweep can reach, and it stopped walking at all. Six hundred and twenty
    // steps in one run became three in the next.
    //
    // What has to stay clear is the ground around YOU, and that is one site
    // from whichever cell is nearest, whatever the size of the thing it belongs
    // to.
    // The rule is on the DESTINATION, not on where it is standing now: asked
    // before the step it walks from one and eight tenths of a site to nought
    // and eight, which is exactly the ground it was supposed to leave alone.

    const dx = Math.round(dir[0]) * pitch;
    const dy = Math.round(dir[1]) * pitch;
    if (dx === 0 && dy === 0) continue;

    const mine = new Set(body.cells);
    const ok = body.cells.every((c) => {
      const nx = c.x + dx, ny = c.y + dy;
      if (Math.hypot(nx - run.you.x, ny - run.you.y) < pitch * 1.2) return false;
      const b = run.bounds;
      if (nx < b.x || nx > b.x + b.w || ny < b.y || ny > b.y + b.h) return false;
      if (onThrone(run, nx, ny)) return false;
      return !run.structures.some(
        (o) => !mine.has(o) && o.layer === c.layer
          && Math.hypot(o.x - nx, o.y - ny) < pitch * 0.5);
    });
    if (!ok) continue;

    for (const c of body.cells) { c.x += dx; c.y += dy; }
    run.events.push({ kind: "step", x: body.x + dx, y: body.y + dy, cells: body.cells.length });
    moved = true;
  }

  if (moved) reshape(run);
}

export function retune(run: Run): void {
  const was = catches(run.gap, run.bound.omega);
  run.crystal = crystalOf(run.structures, run.world.medium);
  run.gap = gapOf(run.crystal);
  const pitch = latticePitch(run);
  run.bodies = bodiesOf(run.structures, pitch);
  run.opened = Math.max(run.opened, run.bodies[0]?.cells.length ?? 0);
  run.bounds = boundsFor(run.ebb ? (run.bodies[0]?.cells.length ?? 0) : run.opened);

  // WHAT A LEG IS FOR. A body that hangs a limb onto another plane can work
  // there, and every cell of it can — which is the first thing an organism does
  // that a heap of separate buildings cannot.
  for (const b of run.bodies) {
    const zs = reaches(b, pitch);
    for (const c of b.cells) c.serves = zs;
  }
  // Stacked crystals in a vertical Pillar couple across every plane the Pillar spans.
  for (const p of supersOf(run).pillars) {
    for (const c of p.cells) {
      const merged = new Set([...c.serves, ...p.layers]);
      c.serves = [...merged].sort((a, b) => a - b);
    }
  }
  const now = catches(run.gap, run.bound.omega);
  if (now !== was) run.events.push({ kind: "tuned", caught: now });
}

/** Current super structures (Pillars, Waveguides, Acoustic Walls) derived from placed cells. */
export function supersOf(run: Run): SuperNet {
  return computeSupers(run.structures, latticePitch(run), run.world.mode);
}

/** Step all cross-plane super structures: Pillar stamina & monolith pulses, Waveguide drift, Acoustic Wall shields. */
function stepSupers(run: Run, dt: number, prevT: number, move: { x: number; y: number }): void {
  const net = supersOf(run);
  if (net.pillars.length === 0) return;

  // 1. Pillar stamina well (vertical BAW coupling supports your drive)
  if (!run.transit && !run.wave.spent && pillarAt(net, run.you.x, run.you.y, run.layer)) {
    run.wave.stamina = Math.min(STAMINA_MAX, run.wave.stamina + STAMINA_REGEN * PILLAR_STAMINA_BONUS * dt);
  }

  // 2. Waveguide acoustic slipstream along the corridor axis
  if (!run.transit && (move.x !== 0 || move.y !== 0)) {
    const wg = waveguideAt(net, run.you.x, run.you.y, run.layer);
    if (wg) {
      const mr = Math.hypot(move.x, move.y) || 1;
      const dot = (move.x / mr) * wg.tx + (move.y / mr) * wg.ty;
      if (Math.abs(dot) > 0.25) {
        const sgn = dot >= 0 ? 1 : -1;
        const b = run.bounds;
        run.you.x = Math.max(b.x + 8e-6, Math.min(b.x + b.w - 8e-6, run.you.x + wg.tx * sgn * WAVEGUIDE_DRIFT * dt));
        run.you.y = Math.max(b.y + 8e-6, Math.min(b.y + b.h - 8e-6, run.you.y + wg.ty * sgn * WAVEGUIDE_DRIFT * dt));
      }
    }
  }

  // 3. Full-height Monolith periodic pinning pulse on every plane it spans
  if (Math.floor(prevT / PILLAR_PULSE_EVERY) < Math.floor(run.t / PILLAR_PULSE_EVERY)) {
    const dead: Entity[] = [];
    for (const p of net.pillars) {
      if (!p.monolith) continue;
      let caught = 0;
      for (const e of run.entities) {
        if (e.faction !== "beast" || !p.layers.includes(e.layer) || dead.includes(e)) continue;
        const d = Math.hypot(e.x - p.x, e.y - p.y);
        if (d > PILLAR_PULSE_REACH + particleOf(e).radius) continue;
        e.pinned = (e.pinned ?? 0) + PILLAR_PULSE_HOLD;
        e.wind = 0;
        e.strike = 0;
        e.flash = 0.35;
        caught++;
        const holds = beast(e.species).hold * (1 - 0.2 * rankOf(run, "cilia"));
        if (e.pinned + e.held >= holds) dead.push(e);
      }
      run.events.push({ kind: "pillar-pulse", x: p.x, y: p.y, caught });
    }
    for (const e of dead) if (run.entities.includes(e)) kill(run, e);
  }

  // 4. Acoustic Walls: shatter king volley bolts and repel/pin hunters
  const hasWalls = net.spans.some((sp) => sp.wall);
  if (!hasWalls) return;

  if (run.bolts.length > 0) {
    for (const bo of run.bolts) {
      if (bo.life <= 0 || bo.thrown) continue;
      if (wallHit(net, bo.x, bo.y, null, 6e-6)) {
        bo.life = 0;
        run.events.push({ kind: "wall-block", x: bo.x, y: bo.y, what: "bolt" });
      }
    }
    run.bolts = run.bolts.filter((bo) => bo.life > 0);
  }

  const wallDead: Entity[] = [];
  for (const e of run.entities) {
    if (e.faction !== "beast") continue;
    const hit = wallHit(net, e.x, e.y, e.layer, particleOf(e).radius);
    if (!hit) continue;
    e.x += hit.nx * WALL_SHOVE;
    e.y += hit.ny * WALL_SHOVE;
    e.pinned = (e.pinned ?? 0) + WALL_HOLD;
    e.wind = 0;
    e.strike = 0;
    if (e.flash <= 0.05) {
      run.events.push({ kind: "wall-block", x: e.x, y: e.y, what: "beast" });
    }
    e.flash = 0.4;
    const holds = beast(e.species).hold * (1 - 0.2 * rankOf(run, "cilia"));
    if (e.pinned + e.held >= holds) wallDead.push(e);
  }
  for (const e of wallDead) if (run.entities.includes(e)) kill(run, e);
}

/** Step every placed crystal's live local defense field (towers.ts). */
function stepTowers(run: Run, dt: number, prevT: number, taming: boolean): void {
  if (run.structures.length === 0) return;
  const hostIds = new Set([...run.organelles.map((o) => o.hostId), ...constructIds(run)]);
  const cilia = 1 - 0.2 * rankOf(run, "cilia");
  const dead: Entity[] = [];

  for (const s of run.structures) {
    if (hostIds.has(s.id)) continue;
    const spec = towerSpec(s.hm);
    const scale = towerScale(s);
    const reach = spec.reach * scale;

    if (spec.role === "bastion") {
      // 432 Anchor Bastion: shatters incoming King bolts and bounces hunters off.
      if (run.bolts.length > 0) {
        let hitBolt = false;
        for (const bo of run.bolts) {
          if (bo.life <= 0 || bo.thrown) continue;
          if (Math.hypot(bo.x - s.x, bo.y - s.y) <= reach + 6e-6) {
            bo.life = 0;
            hitBolt = true;
            run.events.push({ kind: "tower-block", x: bo.x, y: bo.y, what: "bolt" });
          }
        }
        if (hitBolt) run.bolts = run.bolts.filter((bo) => bo.life > 0);
      }
      if (taming) continue;
      for (const e of run.entities) {
        if (e.faction !== "beast" || !s.serves.includes(e.layer) || dead.includes(e)) continue;
        const dx = e.x - s.x, dy = e.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d > reach + particleOf(e).radius) continue;
        const ux = d > 1e-9 ? dx / d : 1, uy = d > 1e-9 ? dy / d : 0;
        e.x += ux * spec.shove * scale;
        e.y += uy * spec.shove * scale;
        e.pinned = (e.pinned ?? 0) + spec.pin * scale;
        e.wind = 0;
        e.strike = 0;
        if (e.flash <= 0.05) run.events.push({ kind: "tower-block", x: e.x, y: e.y, what: "beast" });
        e.flash = 0.4;
        if (e.pinned + e.held >= beast(e.species).hold * cilia) dead.push(e);
      }
      continue;
    }

    if (taming) continue;

    if (spec.role === "snare") {
      // Dihedral Node Snare: continuous local standing-wave hold inside reach.
      for (const e of run.entities) {
        if (e.faction !== "beast" || !s.serves.includes(e.layer) || dead.includes(e)) continue;
        if (Math.hypot(e.x - s.x, e.y - s.y) > reach + particleOf(e).radius) continue;
        e.pinned = (e.pinned ?? 0) + spec.pin * scale * dt;
        if (e.pinned > 0.35 && e.wind > 0) { e.wind = 0; e.cool = Math.max(e.cool, 0.6); }
        if (e.pinned + e.held >= beast(e.species).hold * cilia) dead.push(e);
      }
      continue;
    }

    if (!towerTick(s, prevT, run.t, spec.cadence)) continue;

    if (spec.role === "lance") {
      // Polar Pinning Lance: locks onto the nearest hunter on any served plane.
      let best: Entity | null = null;
      let bestD = reach;
      for (const e of run.entities) {
        if (e.faction !== "beast" || !s.serves.includes(e.layer) || dead.includes(e)) continue;
        const d = Math.hypot(e.x - s.x, e.y - s.y);
        if (d <= bestD + particleOf(e).radius) { bestD = d; best = e; }
      }
      if (!best) continue;
      const dx = best.x - s.x, dy = best.y - s.y;
      const d = Math.hypot(dx, dy) || 1;
      best.x += (dx / d) * spec.shove * scale;
      best.y += (dy / d) * spec.shove * scale;
      best.pinned = (best.pinned ?? 0) + spec.pin * scale;
      best.flash = 0.35;
      if (best.wind > 0) { best.wind = 0; best.cool = Math.max(best.cool, 0.7); }
      run.events.push({ kind: "tower-beam", x1: s.x, y1: s.y, x2: best.x, y2: best.y, rgb: spec.rgb });
      if (best.pinned + best.held >= beast(best.species).hold * cilia) dead.push(best);
    } else if (spec.role === "pulse") {
      // 23 Cubic Shock Pulse: omnidirectional radial pinning wave when enemies are near.
      let caught = 0;
      for (const e of run.entities) {
        if (e.faction !== "beast" || !s.serves.includes(e.layer) || dead.includes(e)) continue;
        const dx = e.x - s.x, dy = e.y - s.y;
        const d = Math.hypot(dx, dy);
        if (d > reach + particleOf(e).radius) continue;
        const ux = d > 1e-9 ? dx / d : 1, uy = d > 1e-9 ? dy / d : 0;
        e.x += ux * spec.shove * scale;
        e.y += uy * spec.shove * scale;
        e.pinned = (e.pinned ?? 0) + spec.pin * scale;
        e.wind = 0;
        e.strike = 0;
        e.flash = 0.35;
        caught++;
        if (e.pinned + e.held >= beast(e.species).hold * cilia) dead.push(e);
      }
      if (caught > 0) {
        run.events.push({ kind: "tower-pulse", x: s.x, y: s.y, reach, rgb: spec.rgb, caught });
      }
    }
  }

  for (const e of dead) if (run.entities.includes(e)) kill(run, e);
}

/**
 * Step the channel to another harmonic.
 *
 * The only thing that moves a trapped body in z. There is no swimming up: a
 * positive-contrast body sits on a node and stays there, so the way to a
 * different height is to put the node somewhere else — which moves EVERY plane
 * in the fluid and hands every body on one to whichever new plane is nearest.
 * It is a real manoeuvre on a real device and it moves the whole world, which
 * is what makes it a decision rather than a jump button.
 */
export function retuneChannel(run: Run, mode: number): boolean {
  const want = Math.max(1, Math.min(MAX_MODE, Math.round(mode)));
  if (want === run.world.mode) return false;
  // A retune moves the planes; a body between them has to be on one first.
  landNow(run);

  const zOf = (layer: number) => planes(run.world.mode)[
    Math.max(0, Math.min(planes(run.world.mode).length - 1, layer))];

  const move = (layer: number) => reseat(zOf(layer), want);
  run.layer = move(run.layer);
  for (const e of run.entities) e.layer = move(e.layer);
  for (const s of run.structures) s.layer = move(s.layer);

  run.world.mode = want;
  // THE BODY CHANGED SHAPE. Moving every cell between planes alters what is
  // joined to what — `joined` refuses a step of more than one layer, and a leg
  // is precisely a limb that spans two — so the bodies and the planes each cell
  // SERVES have to be rebuilt. They were not, which left `c.serves` stale after
  // every channel retune: `underStructure` and `drift` both test it, so a
  // building went on holding the plane it used to be on until the next time
  // anything was placed or lifted.
  reshape(run);
  run.events.push({ kind: "retune", mode: want, layer: run.layer });
  return true;
}

/**
 * The water at a point.
 *
 * A channel carries several fluids at once, side by side, not mixing — laminar
 * co-flow, which is how acoustofluidic separation is actually done. So the
 * medium is a function of WHERE YOU ARE, and since every question in this game
 * is the sign of a contrast factor against the medium, so is every answer.
 */
export function waterAt(run: Run, y: number, layer: number = waterLayer(run)): Medium {
  // Antinode II: the planes are a stack of different waters (strata.ts), and
  // the co-flowing streams run across each of them.
  const stack = stratumWater(run.world.medium, layer, run.world.mode);
  return atTemperature(mediumAt(stack, y, CHANNEL_H), run.wave.tC);
}

/** Which stream, for the surface and for saying where you are. */
export function streamOf(y: number): number {
  return streamAt(y, CHANNEL_H);
}

/** The same field, computed for a different fluid. */
function inWater(w: Wave, medium: Medium): Wave {
  return w.medium === medium ? w : { ...w, medium };
}

export const THRONE_RADIUS = 30e-6;

/**
 * Where the next throne stands.
 *
 * NOT THE MIDDLE OF THE CHANNEL. It was the middle in every aeon — literally
 * `START + ARENA/2`, which is the channel's exact centre — so the one place the
 * whole game converges on was the one place with no name. The chip is the only
 * thing here that outlives a world, and it was somewhere you COULD go and never
 * had to. A landmark nobody is made to visit is scenery.
 *
 * So the throne stands at the landmark nearest to WHERE THE LAST KING FELL.
 * Nothing about that is seeded: you chose it two phases ago by where you
 * finished the fight, and it is checkable afterwards, which is the difference
 * between a decision and a surprise. The first aeon has no last king and starts
 * in the middle — which is also the only water a player who has built nothing
 * can reach, and the clearance in chip.ts exists to keep that opening minute
 * free of weather.
 *
 * WHAT THIS COSTS THE KING, deliberately. A throne at a bubble cavity puts the
 * sovereign in the vortex, standing in the one place the water gathers — so the
 * farm you left there is now inside the 150 um it eats buildings from, and a
 * cavity stops being free. A throne at a sharp edge puts the fight in 360 um/s
 * of moving water. Neither is a rule that had to be written; both are what
 * happens when the fight is moved somewhere that already had physics.
 *
 * Only features in water you have actually opened are eligible. The site is
 * then clamped a throne's radius inside the pool, because a cavity mouth is ON
 * the wall and a throne has to be stood on to be fed.
 */
export function throneSite(
  run: Run, fellX: number, fellY: number,
): { x: number; y: number } {
  const b = run.bounds;
  let best: Feature | null = null;
  let bestR = Infinity;
  for (const f of CHIP) {
    if (f.x < b.x || f.x > b.x + b.w || f.y < b.y || f.y > b.y + b.h) continue;
    const r = Math.hypot(f.x - fellX, f.y - fellY);
    if (r < bestR) { bestR = r; best = f; }
  }
  if (!best) return { x: CHANNEL_W / 2, y: CHANNEL_H / 2 };
  const m = THRONE_RADIUS;
  return {
    x: Math.min(Math.max(best.x, b.x + m), b.x + b.w - m),
    y: Math.min(Math.max(best.y, b.y + m), b.y + b.h - m),
  };
}

export function onThrone(run: Run, x: number, y: number): boolean {
  return Math.hypot(x - run.throne.x, y - run.throne.y) < THRONE_RADIUS;
}

export type PlaceResult = "placed" | "none" | "too-close" | "occupied" | "wrong-phase";
export type FeedResult = "fed" | "none" | "off-throne" | "wrong-phase";

/**
 * Put a cell into the throne. Irreversible, and the decision the game is about.
 *
 * IT USED TO BE THE SAME BUTTON AS BUILDING, told apart by where you happened
 * to be standing — and the throne sits at the centre of the arena, which is
 * exactly where a player builds. The first run to reach it fed fifty-one cells
 * and placed twenty-five, crowned a sovereign with three thousand eight hundred
 * hit points, and could not have killed it with a hundred and nineteen perfect
 * discharges. Two thirds of that player's work went into the throne by accident
 * and nothing said a word about it.
 *
 * An action you cannot undo does not share a button with the one you do sixty
 * times a run.
 */
export function feedThrone(run: Run, index: number): FeedResult {
  if (run.phase !== "settle") return "wrong-phase";
  const c = run.cells[index];
  if (!c) return "none";
  if (!onThrone(run, run.you.x, run.you.y)) return "off-throne";

  // Asked BEFORE the helping goes in, because afterwards the throne it would
  // have been compared against is gone. The surface needs this to say whether
  // the one just given bought anything.
  const bought = nextHelpingBuys(run.throne, c, run.world.aeon).length > 0;
  feed(run.throne, c);
  run.cells.splice(index, 1);
  run.events.push({ kind: "fed", group: c.group.hm, bought });
  // A count that will not seat as a block comes back to you. See `isPrime`.
  if (isPrime(run.throne.fed.length)) {
    run.score += 20 * run.throne.fed.length;
    run.events.push({ kind: "prime", n: run.throne.fed.length });
  }
  return "fed";
}

/**
 * How many aligned discharges of what you are holding and standing on would be
 * needed to bring down what you have fed the throne so far.
 *
 * The number the player needs BEFORE they crown it, in the only terms that
 * matter. Infinity when there is nothing to do it with.
 */
export function dischargesToKill(run: Run): number {
  // AT THE EDGE OF SAFETY, WHICH IS THE NEAREST SHOT THAT KEEPS THE BUILDING.
  //
  // This said "at the muzzle" and defended it as "the one you can achieve". It
  // is not achievable, and a play report is what said so: 330 s, three
  // discharges, all three landed, and a king still on half its bar while this
  // function was answering TWO. A player who fires the number they were given
  // and watches nothing happen concludes the thing cannot be killed, which is
  // exactly what came back.
  //
  // The muzzle is inside DEVOUR_REACH. To collect that figure you have to stand
  // the building within 150 um of a king that eats buildings within 150 um, so
  // the number was quoting a price you can only pay by losing the gun — the
  // same pair `dischargeFalloff` was already written against, read the other
  // way round. The honest reference is the closest range at which the building
  // is still there afterwards, and that is DEVOUR_REACH by definition.
  //
  // Measured over the eleven cells it is 41 to 75 per cent of the muzzle — for
  // the 23 in that report, 124 against 192 — so this was optimistic by half
  // even before any aiming error.
  let best = 0;
  // WHAT THIS RUN'S ARMS ARE WORTH, not what a fresh one's would be. ARSENAL
  // and REFINE both move the number the player is shown, so they move it here.
  const evolved = (1 + 0.15 * rankOf(run, "arsenal")) * (1 + 0.03 * rankOf(run, "refine"));
  const organelleIds = new Set([...run.organelles.map((o) => o.hostId), ...constructIds(run)]);
  const hms = [
    ...run.structures.filter((s) => !organelleIds.has(s.id)).map((s) => s.hm),
    ...run.cells.map((c) => c.group.hm),
  ];
  for (const hm of hms) {
    const s = structureFrom(-1, hm, 0, 0);
    const range = s.reach * LOBE_RANGE;
    if (range <= DEVOUR_REACH) continue;      // it cannot outrange the mouth
    const fall = 1 - DEVOUR_REACH / range;
    best = Math.max(best, s.strength * DISCHARGE_GAIN * fall * evolved);
  }
  if (best <= 0) return Infinity;
  // HOW MANY MORE. While you are feeding the throne this is a forecast and the
  // full bar is the right question; once it is awake it is a fight, and the
  // right question is what is left. It used to answer with maxHp in both cases,
  // so a player who had ground a 270 hp king down to 82 — one discharge from
  // killing it — was still being told THREE, which is the difference between a
  // fight you are winning and one you cannot see the end of.
  const left = run.throne.awake ? Math.max(0, run.throne.hp) : run.throne.maxHp;
  return Math.ceil(left / best);
}

/** Put a cell on the ground. It never feeds — that is its own verb now. */
export function placeCell(run: Run, index: number): PlaceResult {
  if (run.phase !== "settle" && run.phase !== "reign") return "wrong-phase";
  if (run.transit) return "wrong-phase";   // on no plane, so nowhere to put it
  const c = run.cells[index];
  if (!c) return "none";

  if (onThrone(run, run.you.x, run.you.y)) return "too-close";

  // ON THE LATTICE, not where you were standing. A crystal is a lattice and a
  // motif; freehand placements are a heap.
  const at = snap(run.you.x, run.you.y, latticePitch(run));
  const b = run.bounds;
  if (at.x < b.x || at.x > b.x + b.w || at.y < b.y || at.y > b.y + b.h) return "too-close";
  for (const s of run.structures) {
    if (s.layer === run.layer && Math.hypot(s.x - at.x, s.y - at.y) < latticePitch(run) * 0.5) return "occupied";
  }
  const beforeSupers = supersOf(run);
  const s = structureFrom(run.nextId++, c.group.hm, at.x, at.y, run.layer);
  s.strength = Math.round(s.strength * perks(run.habits).buildStrength);
  run.structures.push(s);
  run.cells.splice(index, 1);
  run.score += s.strength * 2;
  run.events.push({ kind: "place", x: s.x, y: s.y, group: s.hm });
  run.habits.built++;
  retune(run);
  // Announce newly formed or upgraded cross-plane super structures.
  const afterSupers = supersOf(run);
  const pitch = latticePitch(run);
  const siteKey = `${Math.round(at.x / pitch)},${Math.round(at.y / pitch)}`;
  const prevPillar = beforeSupers.pillars.find((p) => p.key === siteKey);
  const nextPillar = afterSupers.pillars.find((p) => p.key === siteKey);
  if (nextPillar && (!prevPillar || nextPillar.layers.length > prevPillar.layers.length)) {
    run.score += nextPillar.monolith ? 60 : 25;
    run.events.push({
      kind: "pillar", x: nextPillar.x, y: nextPillar.y,
      layers: nextPillar.layers.length, monolith: nextPillar.monolith,
    });
  }
  const prevWallCount = beforeSupers.spans.filter((sp) => sp.wall).length;
  const nextWallCount = afterSupers.spans.filter((sp) => sp.wall).length;
  if (afterSupers.spans.length > beforeSupers.spans.length || nextWallCount > prevWallCount) {
    const sp = afterSupers.spans.find((x) =>
      afterSupers.pillars[x.a].key === siteKey || afterSupers.pillars[x.b].key === siteKey,
    ) ?? afterSupers.spans[afterSupers.spans.length - 1];
    if (sp) {
      run.score += sp.wall ? 50 : 30;
      run.events.push({
        kind: "waveguide",
        x: (sp.x1 + sp.x2) / 2,
        y: (sp.y1 + sp.y2) / 2,
        wall: sp.wall,
      });
    }
  }
  return "placed";
}

export type LiftResult = "lifted" | "nothing-there" | "wrong-phase";

/** How near a building you must be to take it back up, m. */
export const LIFT_RADIUS = 46e-6;

/**
 * Take a building back into your hand.
 *
 * Your trap can hold a body — that is the whole game — and a placed cell is a
 * body. There was never a reason you could put one down and not pick it up
 * again, and without it a mistake was permanent: a cell on the wrong site
 * stayed on the wrong site, and a crystal at the wrong spacing could only be
 * fixed by discharging your own buildings at nothing.
 *
 * It comes back as the cell it was, so nothing is lost but the time. The
 * skeleton redissolves; the lattice does not care.
 */
export function liftCell(run: Run): LiftResult {
  if (run.phase !== "settle" && run.phase !== "reign") return "wrong-phase";
  if (run.transit) return "wrong-phase";   // on no plane, so nowhere to put it

  let best: Structure | null = null;
  let bestD = LIFT_RADIUS;
  for (const s of run.structures) {
    if (!together(s.layer, run.layer)) continue;
    const d = Math.hypot(s.x - run.you.x, s.y - run.you.y);
    if (d < bestD) { bestD = d; best = s; }
  }
  if (!best) return "nothing-there";

  run.structures = run.structures.filter((s) => s !== best);
  run.cells.push(cellFor(best.hm));
  run.events.push({ kind: "lift", x: best.x, y: best.y, group: best.hm });
  retune(run);
  return "lifted";
}

export type CrownResult = "crowned" | "nothing-fed" | "wrong-phase";

/** Wake what you made. */
export function crown(run: Run): CrownResult {
  if (run.phase !== "settle") return "wrong-phase";
  if (!courtFed(run.court)) return "nothing-fed";
  wakeCourt(run.court);
  run.phase = "reign";
  run.spawnIn = 2;
  resetFray(run);
  // Named for the king that woke, which may stand on another plane than yours.
  const woke = run.throne.awake ? run.throne : run.court.find((k) => k.awake) ?? run.throne;
  run.events.push({ kind: "crown", group: woke.hm, mass: woke.mass });
  return "crowned";
}

/** How long a structure takes to charge, seconds. Bigger takes longer. */
/**
 * The fastest water this chip can make, m/s.
 *
 * Bulk streaming at the amplifier's ceiling times the sharp-edge ratio, which
 * is the flow right at a tip at full drive. Derived from the two figures that
 * already exist rather than measured off the geometry, so it cannot drift away
 * from them.
 */
const CHIP_FASTEST = streamingSpeed(MAX_AMPLITUDE) * EDGE_GAIN;

export function chargeTime(s: Structure): number {
  return 0.55 + s.strength * 0.075;
}

/**
 * Drive whatever structure your hand is on.
 *
 * Only while a king is awake — otherwise every pass over your own buildings
 * while gathering would burn them down. A full charge discharges along the
 * structure's own lobe directions and the structure is consumed.
 */
function driveStructures(run: Run, dt: number): void {
  if (run.phase !== "reign") {
    for (const s of run.structures) s.charge = Math.max(0, s.charge - dt * 0.6);
    return;
  }
  const driving = handed(run.you);
  const spent: Structure[] = [];
  const organelleIds = new Set([...run.organelles.map((o) => o.hostId), ...constructIds(run)]);
  const quicker = 1 - 0.25 * rankOf(run, "capacitor");

  const k = run.throne;
  const hunting = k.awake && k.hp > 0;

  for (const s of run.structures) {
    if (organelleIds.has(s.id)) { s.charge = 0; continue; }
    const near = Math.hypot(s.x - run.you.x, s.y - run.you.y) < DRIVE_RADIUS;
    if (driving && near) {
      s.charge = Math.min(1, s.charge + dt / (chargeTime(s) * quicker));
      // IT WAITS FOR A TARGET. This used to fire the instant the charge filled,
      // bearing or nothing — so a building you had held for a second and a half
      // was spent into empty water if the king stepped out of the arm while it
      // charged. A report came back with six discharges and two hits, 81
      // buildings standing, and a king at 549 of 830.
      //
      // Measured on that layout: only four of 81 buildings bear on the king at
      // any moment, and at 44 per cent of the positions it can stand in NOTHING
      // does. Against those odds, firing on a timer is not a skill test, it is
      // a coin toss that costs a building either way.
      //
      // This module already says what the rule was meant to be — "a building
      // cannot be aimed, so the only thing that can be aimed is the KING". A
      // loaded building holding until the king is in front of it IS that rule.
      // Letting go still drops the charge, so it cannot be banked.
      if (s.charge >= 1 && (!hunting || bearsOn(s, k.x, k.y))) spent.push(s);
    } else {
      // WHAT THE GLASS DOES TO IT. A building standing in a tip jet is being
      // worked on by water that YOU drove — chip.ts: "it is powered by your
      // drive", and streaming is the second-order flow of the same field — only
      // from somewhere you are not. So the water holds a charge in it, and a
      // building in the wall lanes is a rack that is already most of the way
      // there when you arrive.
      //
      // Normalised against the fastest water this chip can make, which is a
      // ratio of like to like rather than a new number: at a tip at full drive
      // it is one, eighty microns down the plume it is 0.79, and out at the end
      // of the reach it is nothing.
      //
      // IT NEVER FIRES ON ITS OWN. Discharging is still `driving && near` and
      // only that. A building that spent itself because it was standing in a
      // current would be spending it at whatever happened to be in front of it,
      // which is nothing you decided — and this game does not have anything
      // that goes off by itself.
      const f = chipFlow(run, s.x, s.y);
      const held = Math.min(1, Math.hypot(f.x, f.y) / CHIP_FASTEST);
      s.charge = Math.max(held, s.charge - dt * 0.35);
    }
  }
  for (const s of spent) discharge(run, s);
}

/**
 * The shape of what a building covers: half-angle of a lobe, and how far it
 * carries as a multiple of the structure's own holding radius.
 *
 * These were buried constants and the surface did not know them, so it drew
 * each building's arms out to its HOLDING radius — about forty microns — while
 * they actually reach seven times that. The player was shown a stub and given a
 * three-hundred-micron gun, which makes the one decision in the fight (where
 * the king is standing) unreadable. They are exported now because the renderer
 * has to draw the same cone the damage is computed in.
 */
export const LOBE_ARC = 0.55;
export const LOBE_RANGE = 7;
/** And how far the same discharge scours the wildlife. */
export const LOBE_SCOUR = 4;
/**
 * Damage per group-order, per arm that finds the king, AT THE BUILDING ITSELF.
 *
 * It used to be flat across the whole arm — the same 8 at three hundred microns
 * as at three — which made distance mean nothing and made "walk the king into
 * your arms" a binary rather than an aim. Now the arm falls off (see
 * `dischargeFalloff`) and this is what it is worth at the muzzle, so it is
 * doubled from the flat 8 it replaced: point blank is twice what it was, the
 * two are equal at 29 per cent of the arm's reach, and beyond that a shot is
 * worse than it used to be. Getting the king ONTO a building, rather than
 * merely somewhere in its cone, is now the difference.
 */
export const DISCHARGE_GAIN = 16;

/**
 * How much of a discharge survives the distance to the king, 0..1.
 *
 * LINEAR, and it was squared for one commit. Squared was chosen to match the
 * curve `chip.ts` uses for a tip jet's plume — one falloff in the repository
 * rather than two — which was a good reason about the wrong quantity. A plume
 * is a flow decaying into still water. This is a released field crossing a gap,
 * and the check that mattered was not consistency with the chip, it was the
 * OTHER radius in the same fight.
 *
 * The king eats buildings within 150 um of itself. A 32's arm carries 330. So
 * the squared curve put nine tenths of a discharge's worth inside the radius
 * that eats it, and good damage and a surviving building became mutually
 * exclusive — which is not a decision, it is a vice. A player reported that the
 * king's health "wouldn't go down" and was exactly right: seven discharges all
 * landed, for 61 damage, while it healed 144 off the eight buildings it took.
 * Its health went UP.
 *
 * Linear, the same arm is worth 52 at the edge of safety instead of 29 and 38
 * at two hundred microns instead of 15. Distance still costs — which is what
 * the falloff is for — but standing outside its mouth is now a way to fight
 * rather than a way to lose slowly.
 */
export function dischargeFalloff(s: Structure, x: number, y: number): number {
  const range = s.reach * LOBE_RANGE;
  const r = Math.hypot(x - s.x, y - s.y);
  if (r >= range) return 0;
  return 1 - r / range;
}

/**
 * Does one of this building's arms point at (x, y) from where it stands?
 *
 * The same test `discharge` makes, exported so the surface can draw the cones
 * and light the one that is live. A building cannot be aimed — its arms are its
 * group's own directions and they were fixed when you placed it — so the only
 * thing that can be aimed is the KING, and this is the function that says
 * whether you have finished aiming it.
 */
export function bearsOn(s: Structure, x: number, y: number): boolean {
  const dx = x - s.x, dy = y - s.y;
  if (Math.hypot(dx, dy) > s.reach * LOBE_RANGE) return false;
  const toward = Math.atan2(dy, dx);
  for (const [lx, ly] of s.lobes) {
    let d = Math.abs(Math.atan2(ly, lx) - toward);
    while (d > Math.PI) d = Math.abs(d - Math.PI * 2);
    if (d < LOBE_ARC) return true;
  }
  return false;
}

/**
 * A structure spends itself.
 *
 * It fires along the in-plane directions of its own group, so where you built
 * decides what you can hit: a two-lobed 222 is a line and has to be lined up,
 * a sixfold 622 covers the compass and barely has to be aimed. Damage is the
 * group order per arm that finds the king.
 */
export function discharge(run: Run, s: Structure): number {
  run.structures = run.structures.filter((x) => x !== s);
  retune(run);
  const k = run.throne;
  let damage = 0;

  if (k.awake && k.hp > 0) {
    const toKing = Math.atan2(k.y - s.y, k.x - s.x);
    const range = s.reach * LOBE_RANGE;
    if (Math.hypot(k.x - s.x, k.y - s.y) < range) {
      const fall = dischargeFalloff(s, k.x, k.y);
      for (const [dx, dy] of s.lobes) {
        const a = Math.atan2(dy, dx);
        let d = Math.abs(a - toKing);
        while (d > Math.PI) d = Math.abs(d - Math.PI * 2);
        if (d < LOBE_ARC) {
          damage += Math.round(s.strength * DISCHARGE_GAIN * fall * (1 + 0.15 * rankOf(run, "arsenal")));
        }
      }
    }
  }

  // it also scours the beasts standing in its arms
  const reach = s.reach * LOBE_SCOUR;
  for (const e of [...run.entities]) {
    if (e.faction !== "beast") continue;
    const r = Math.hypot(e.x - s.x, e.y - s.y);
    if (r > reach) continue;
    const a = Math.atan2(e.y - s.y, e.x - s.x);
    for (const [dx, dy] of s.lobes) {
      let d = Math.abs(Math.atan2(dy, dx) - a);
      while (d > Math.PI) d = Math.abs(d - Math.PI * 2);
      if (d < LOBE_ARC) { kill(run, e); break; }
    }
  }

  // WHAT LANDED, not what was aimed: a king at its bond line cannot be taken
  // below one, and the readout must say the number the bar moved by.
  damage = hurtSovereign(run, damage);
  if (damage > 0) run.events.push({ kind: "sovereign-hit", x: k.x, y: k.y });
  run.events.push({ kind: "discharge", x: s.x, y: s.y, group: s.hm, damage });
  if (k.awake && k.hp <= 0) topple(run);
  return damage;
}

// ── the reign ───────────────────────────────────────────────────────────────

export const BOLT_SPEED = 2.4e-4;
export const BOLT_LIFE = 3.4;

/** How long the king's arms are visible before they are thrown. */
export const VOLLEY_WIND = 0.55;

/**
 * Damage a second from holding the king in your bare hand.
 *
 * EVERYTHING IN THIS GAME DIES BY BEING HELD. That is the one rule the whole
 * bestiary runs on, and the sovereign was outside it for no better reason than
 * not being an Entity — which left a state with no path out of it at all: your
 * buildings are the only thing that hurt it, it EATS your buildings, and a
 * player who ran out was not in a hard fight, they were in an unwinnable one
 * while still alive. That is a worse thing to ship than a difficult boss.
 *
 * IT IS NOT TESTED THE WAY A VESICLE IS, AND THE REASON IS ITS SIZE. Being
 * caught means sitting inside one well, and a sovereign does not fit in one: it
 * is thirty-eight microns across against a node-to-antinode distance of
 * forty-four, so it spans very nearly the whole lattice and no single trap can
 * close on it. Put it through run.capturedAt and it is held three per cent of
 * the time by a player doing everything right, which is not a mechanic, it is a
 * coincidence. What can be said about a body bigger than the field's own
 * structure is only that the drive is working on it — so that is what is asked:
 * is it inside your concentrated hand at all.
 *
 * It is a poor way to kill something. It is done from inside the reach of its
 * own volley with nothing between you, and against anything but the smallest
 * king it is far slower than one building. A last resort that reads as one.
 *
 * HOW FAST IT IS, IS NEUMANN'S PRINCIPLE AGAIN. Two a second for each
 * independent piezoelectric component the king's own group is allowed — which
 * is the number of distinct ways a field can drive that symmetry at all. Order
 * and freedom pull against each other exactly, so a 222 has three components
 * and wears at six a second, a 622 has one and wears at two, and a 432 has none
 * and does not wear at all.
 *
 * The richer the thing you crowned, the less your hand can do to it. So the
 * trade the whole game is about survives its own last resort, and `anchored`
 * stops being an exception — it is this formula at zero. Nothing was balanced
 * to make either of those true.
 */
/**
 * How near a building has to be for the king to eat it, m.
 *
 * Named because it is half of a pair. The other half is how far a discharge
 * carries, and the two together decide whether there is any distance at which a
 * building can both hurt the king and survive doing it. There was not, for one
 * commit: a squared falloff put nine tenths of a discharge's worth inside this
 * radius, so a player's seven landed hits came to 61 damage while the king
 * healed 144 off the buildings it took. See `dischargeFalloff`, and the test
 * that holds the two of them to each other.
 */
export const DEVOUR_REACH = 150e-6;

export const WEAR_PER_COMPONENT = 2;

/**
 * How often a `wearing` event is pushed while your hand is on the king, per
 * second.
 *
 * Exported because the DIAGNOSIS reads that count as evidence of whether the
 * player ever used their hand, and a count is only evidence if you know what it
 * is a count of. It tested `wearing < 6`, which at six a second means "less
 * than one second of contact" — so the two play reports of 2026-09-06 that came
 * in at 10 and 8 ticks, a second and a third of grip across five and
 * twenty-three minutes, were both scored as having learned the hand and routed
 * past the advice about it. The count is a tick rate; divide by this to get
 * seconds, multiply by `wearRate` to get the only figure that means anything.
 */
export const WEAR_TICKS_PER_SECOND = 6;

/** Damage a second your hand does to this king, and it may well be none. */
export function wearRate(k: Sovereign): number {
  if (k.hm === "") return 0;
  return WEAR_PER_COMPONENT * cellFor(k.hm).freedom;
}

/** Is your hand on it right now? One source of truth, because the surface has
 *  to draw exactly the condition the damage is applied under. */
export function wearing(run: Run): boolean {
  const k = run.throne;
  return run.phase === "reign" && k.awake && k.hp > 0 && wearRate(k) > 0
    && localAmplitude(run.wave, k.x, k.y) >= HOLD_PRESSURE;
}

function reign(run: Run, dt: number, taming = false): void {
  const k = run.throne;
  // ANTINODE II: the throne on this plane may be empty, or its king already
  // down. Then nothing here fights; arms already thrown keep flying.
  if (!standing(k)) { flyBolts(run, dt); return; }
  const form = formFor(run.world.aeon);
  const adaptation = ADAPTATIONS[form];

  // Its volleys turn, so the gaps cannot be camped — but the spin STOPS while
  // it is winding up. A telegraph that is still rotating is not a telegraph, it
  // is a rumour: the arms you were shown have to be the arms it throws.
  // A gambit is drawn for longer than the volley it replaces, so the wind-up
  // it is planted for is longer too. See `windLength`.
  const winding = k.beat <= windLength(run);
  // A snared king is held whole, and a faltering one has stopped of its own
  // accord: no drag, no spin, no volley clock, and nothing eaten.
  const snared = run.fray.snare > 0 || faltering(run);
  if (!winding && !snared) k.spin += dt * 0.55;

  // it drags itself toward you, and plants itself to throw — unless a charge,
  // the daze after one, or a snare is deciding where it goes
  let dx: number, dy: number;
  const override = sovereignDrive(run);
  // A skirmisher's skip yields to a gambit or a snare, never the other way.
  const skip = override || snared
    ? null : stepSkip(k, prey(run), sovereignSpeed(k) * adaptation.speed, dt, !winding);
  if (!snared && stepGuard(k, dt)) run.events.push({ kind: "guard-up", x: k.x, y: k.y });
  if (skip?.fresh) {
    const lane = skipLane(k);
    if (lane) run.events.push({ kind: "skip-warn", x: k.x, y: k.y, tx: lane.x, ty: lane.y });
  }
  if (override) {
    dx = override.x;
    dy = override.y;
  } else if (skip?.v) {
    dx = skip.v.x;
    dy = skip.v.y;
  } else {
    const at = prey(run);
    const hx = at.x - k.x, hy = at.y - k.y;
    const r = Math.hypot(hx, hy) || 1e-12;
    const sp = sovereignSpeed(k) * adaptation.speed * (winding ? 0.2 : 1);
    dx = (hx / r) * sp;
    dy = (hy / r) * sp;
    if (form === "weaver" && !winding) {
      // Circle the player between casts; every cast still freezes its shown arms.
      dx = ((hx - hy * 1.4) / r) * sp;
      dy = ((hy + hx * 1.4) / r) * sp;
    }
  }

  // And the field acts on it, because it is a body in water like anything else
  // — unless you fed it something with no handle on it.
  //
  // Inertia is applied as a SHORTER STEP rather than a scaled velocity. They
  // are the same number in the limit, but a king is nineteen microns across and
  // its drift is stiff enough to ring at sixty frames a second, so it has to go
  // through the same substepping every other body does or it vibrates in place
  // instead of being drawn in.
  if (!k.anchored && !charging(run)) {
    const moved = advance(run.wave, k.x, k.y, sovereignParticle(k), dt / sovereignInertia(k));
    dx += (moved.x - k.x) / dt;
    dy += (moved.y - k.y) / dt;
  }
  const kb = run.bounds;
  k.x = Math.max(kb.x + 30e-6, Math.min(kb.x + kb.w - 30e-6, k.x + dx * dt));
  k.y = Math.max(kb.y + 30e-6, Math.min(kb.y + kb.h - 30e-6, k.y + dy * dt));

  // YOUR HAND, WHICH IS THE LAST THING YOU HAVE. Worked on by the drive like
  // anything else in the water, it comes apart — slowly, and only if you gave
  // it a handle to be held by.
  if (!taming && wearing(run)) {
    hurtSovereign(run, wearRate(k) * dt);
    if (run.rand() < dt * WEAR_TICKS_PER_SECOND) {
      run.events.push({ kind: "wearing", x: k.x, y: k.y });
    }
    if (k.hp <= 0) { topple(run); return; }
  }

  // it eats what you built
  if (!snared && run.structures.length > 0
    && run.rand() < dt * 0.075 * (1 - 0.3 * rankOf(run, "anneal"))) {
    let victim = run.structures[0];
    let vr = Infinity;
    for (const s of run.structures) {
      const d = Math.hypot(s.x - k.x, s.y - k.y);
      if (d < vr) { vr = d; victim = s; }
    }
    if (vr < DEVOUR_REACH) {
      run.structures = run.structures.filter((s) => s !== victim);
      const before = k.hp;
      k.hp = Math.min(k.maxHp, k.hp + victim.strength * 3);
      // The heal goes on the event because the surface has to SAY it. A report
      // came back with one discharge landed for 96 and four buildings eaten for
      // 144, and the player watched their only good hit disappear off a bar
      // that refilled without comment.
      run.events.push({ kind: "devour", x: victim.x, y: victim.y, heal: k.hp - before });
      retune(run);
    }
  }

  // volleys, in the shape of its own group — or, from the second world on and
  // no more than once every GAMBIT_GAP seconds, the king's own gambit (see
  // combat.ts). Which one it is is decided when the wind-up BEGINS, because
  // that is when the telegraph starts and what is drawn has to be what is thrown.
  const boltSpeed = BOLT_SPEED * adaptation.boltSpeed;
  if (!snared) {
    // WHAT IT IS GOING TO BE is decided a gambit's wind-up ahead, because that
    // is when a gambit's telegraph has to start. A plain volley draws its arms
    // at VOLLEY_WIND as it always has.
    if (k.beat > GAMBIT_WIND && k.beat - dt <= GAMBIT_WIND) beginWind(run);
    if (k.beat > VOLLEY_WIND && k.beat - dt <= VOLLEY_WIND
      && run.fray.next !== "charge" && run.fray.next !== "shock") {
      run.events.push({ kind: "aiming", x: k.x, y: k.y, arms: volley(k).length });
    }
    k.beat -= dt;
    if (k.beat <= 0) {
      k.beat = cadence(k) * adaptation.cadence;
      if (!unleash(run, boltSpeed)) {
        const arms = volley(k);
        for (const [dx, dy] of arms) {
          run.bolts.push({
            x: k.x, y: k.y, vx: dx * boltSpeed, vy: dy * boltSpeed,
            life: BOLT_LIFE, born: run.t, layer: run.seat,
          });
        }
        run.events.push({ kind: "volley", x: k.x, y: k.y, arms: arms.length });
      }
    }
  }
  frayStep(run, dt);
  flyBolts(run, dt);
}

function flyBolts(run: Run, dt: number): void {
  for (const b of run.bolts) {
    b.x += b.vx * dt; b.y += b.vy * dt; b.life -= dt;
  }
  run.bolts = run.bolts.filter(
    (bo) => bo.life > 0 && bo.x > run.bounds.x - 20e-6 && bo.x < run.bounds.x + run.bounds.w + 20e-6
      && bo.y > run.bounds.y - 20e-6 && bo.y < run.bounds.y + run.bounds.h + 20e-6);
}

// ── the court: one throne per plane (court.ts) ─────────────────────────────

/**
 * Keep `run.throne` on the plane you stand on, grow the court when the stack
 * opens, and let the kings you are not facing knit.
 */
function holdCourt(run: Run, dt: number): void {
  if (!run.court || run.court.length === 0) run.court = [run.throne];
  if (!Number.isInteger(run.seat)) run.seat = 0;
  padCourt(run, Math.max(1, run.world.mode), THRONE_RADIUS);
  if (seatCourt(run)) {
    // The old king's gambit belonged to that water; it does not follow you.
    resetFray(run);
    if (run.phase === "reign" || run.throne.fed.length > 0) {
      run.events.push({
        kind: "court-seat", layer: run.seat, awake: standing(run.throne), fed: run.throne.fed.length,
      });
    }
  }
  if (run.phase === "reign") knitAbsent(run, dt);
}

/** The king on your plane is down: the world is born if it was the last. */
export function topple(run: Run): void {
  if (kingFalls(run, false)) birth(run);
}

/**
 * The king on your plane is down (killed, or tamed when `tamed`). Returns true
 * when it was the last one standing and the world should be born.
 */
function kingFalls(run: Run, tamed: boolean, k: Sovereign = run.throne): boolean {
  // A bonded king lives; only a killed one is at zero.
  if (!tamed) k.hp = 0;
  const first = !k.fell;
  k.fell = true;
  if (courtFallen(run.court)) return true;
  if (!first) return false;
  // Out of the fight but alive: nothing that asks "is a king awake" sees it.
  if (tamed) k.awake = false;
  run.score += FALL_SCORE + k.mass * FALL_SCORE_PER_MASS;
  run.integrity = Math.min(maxIntegrity(run), run.integrity + 1);
  const layer = Math.max(0, run.court.indexOf(k));
  run.bolts = run.bolts.filter((b) => b.layer !== undefined && b.layer !== layer);
  if (k === run.throne) resetFray(run);
  run.events.push({
    kind: "king-fell", layer, x: k.x, y: k.y, left: kingsLeft(run.court), tamed,
  });
  return false;
}

/** A king on ANOTHER plane went down (a Waveguide echo shot reached it). */
export function kingDownAway(run: Run, k: Sovereign): void {
  if (run.phase !== "reign") return;
  if (kingFalls(run, false, k)) birth(run);
}

/** Holding the bond through the whole interval is required; damage interrupts it. */
export function bondWithSovereign(run: Run, dt: number): boolean {
  if (!canBond(run) || run.iframe > 0) {
    run.bond.progress = 0;
    return false;
  }
  run.bond.progress += dt * (supported(run, "resonator") ? 1.75 : 1);
  if (run.bond.progress < tameTime(run)) return false;
  recruit(run);
  run.events.push({ kind: "tamed", x: run.throne.x, y: run.throne.y });
  run.bolts = run.bolts.filter((b) => b.layer !== undefined && b.layer !== run.seat);
  run.bond.progress = 0;
  if (kingFalls(run, true)) birth(run);
  return true;
}

// ── being hit ───────────────────────────────────────────────────────────────

const TOUCH = 17e-6;
const BOLT_TOUCH = 13e-6;

function contact(run: Run, dt: number): void {
  // ANTINODE II: between planes you are on none, and everything that can hurt
  // you — a strike, a touch, an arm of the king's volley — travels on a plane.
  // The dive is the dodge. Arms already in flight pass through the gap.
  if (run.transit) return;
  const w = run.wave;
  let bite = 0;
  let drain = 0;
  let struck = false;
  let volleyed = false;

  // AT YOUR BODY, NOT AT YOUR TRAP. This was still measuring from run.aim, which
  // is the node a quarter pitch ahead of you in whatever direction you are
  // driving — a leftover from when the player WAS the cursor. Everything in the
  // water hunts run.you and was landing its hits on somewhere you are not, up
  // to twenty-two microns off and moving with the stick. It is exactly the kind
  // of thing that makes dying feel arbitrary and unreportable.
  for (const e of run.entities) {
    if (e.faction !== "beast") continue;
    if (e.held > 0) continue;   // a body you have hold of is not free to reach you
    if ((e.seized ?? 0) > 0) continue;   // nor is one your companion has
    const b = beast(e.species);
    if (!together(e.layer, run.layer)) continue;   // tens of microns apart in z
    if (Math.hypot(e.x - run.you.x, e.y - run.you.y) < TOUCH + particleOf(e).radius) {
      e.flash = 0.3;
      // ALL DAMAGE IS TELEGRAPHED, and this is where that was still untrue. A
      // hunter hurt you by being NEAR you, which is not something you can read
      // or answer — and since anything sharing your contrast is drawn into your
      // node by your own drive, gathering quietly filled your lap with things
      // that damaged you for existing. The first real run reported six of seven
      // hits taken that way and one from an actual strike.
      //
      // The strike is the attack. Outside it a hunter is a body in the water
      // and it shoves you, which is what a body in the water does.
      if (b.damage > 0) {
        if (e.strike > 0) { bite += b.damage; struck = true; }
      } else drain += b.drain;
    }
  }

  for (const b of run.bolts) {
    if (b.thrown || b.life <= 0) continue;   // yours now, going the other way
    if (b.layer !== undefined && b.layer !== run.layer) continue;   // another water's arm
    if (Math.hypot(b.x - run.you.x, b.y - run.you.y) < BOLT_TOUCH) {
      bite += 1; b.life = 0; volleyed = true;
    }
  }
  run.bolts = run.bolts.filter((b) => b.life > 0);

  // The king's own gambits: a charge down its lane, a shock front crossing you.
  const gambit = run.phase === "reign" ? gambitContact(run) : null;
  if (gambit) bite += 1;

  if (drain > 0) {
    w.stamina = Math.max(0, w.stamina - drain * dt);
    if (w.stamina <= 0) w.spent = true;
  }

  // The burst really is untouchable: you are crossing at four times cruise
  // speed and the thing reaching for you is not.
  // A Warden's AEGIS turns whatever reaches you while it lasts.
  if (bite > 0 && run.iframe <= 0 && run.you.iframe <= 0 && shielded(run)) {
    if (run.t - run.fray.turned > 0.3) run.events.push({ kind: "guard", x: run.you.x, y: run.you.y });
    run.fray.turned = run.t;
    bite = 0;
  }
  if (bite > 0 && run.iframe <= 0 && run.you.iframe <= 0 && wardHit(run)) {
    run.iframe = 0.35;
    run.events.push({ kind: "guard", x: run.you.x, y: run.you.y });
    bite = 0;
  }
  if (bite > 0 && run.iframe <= 0 && run.you.iframe <= 0) {
    run.integrity -= 1;
    run.iframe = IFRAME + 0.6 * rankOf(run, "chitin");
    run.fray.lastHit = run.t;
    run.events.push({
      kind: "hit", x: run.you.x, y: run.you.y,
      cause: gambit ?? (volleyed ? "volley" : struck ? "struck" : "touched"),
    });
    for (const e of run.entities) {
      if (e.faction !== "beast") continue;
      const dx = e.x - run.you.x, dy = e.y - run.you.y;
      const r = Math.hypot(dx, dy);
      if (r < 140e-6 && r > 1e-9) {
        e.x += (dx / r) * KNOCKBACK; e.y += (dy / r) * KNOCKBACK; e.held = 0;
      }
    }
    if (run.integrity <= 0 && remember(run)) {
      // MeM0_ rY: the wave remembers itself. Whole again, the hand full, and
      // the vesicle's collapse throws off whatever was on you.
      run.integrity = maxIntegrity(run);
      run.iframe = IFRAME * 1.5;
      run.wave.stamina = STAMINA_MAX;
      run.wave.spent = false;
      if (run.layer >= 0) cavitate(run);
    } else if (run.integrity <= 0) {
      run.integrity = 0;
      run.phase = "dead";
      run.events.push({ kind: "death" });
    }
  }
}

// ── birth ───────────────────────────────────────────────────────────────────

/**
 * The king is down, and the next world is its body.
 *
 * Everything about the new place comes out of what you fed it, so the world you
 * are about to live in is one you assembled two phases ago without knowing it.
 * Some of what you built survives as ruins — weaker, half taken, but standing.
 */
export function birth(run: Run): void {
  if (run.phase !== "reign") return;
  // ANTINODE II: the next world is everything the whole court was fed.
  const k = run.court.length > 1 ? unionOf(run.court, run.throne) : run.throne;
  run.throne = k;
  run.court = [k];
  run.seat = 0;
  const next = worldFrom(k, run.world.aeon + 1);
  run.phase = "birth";
  run.aeonsSurvived++;
  run.score += 40 + k.mass * 8;
  run.events.push({ kind: "birth", aeon: next.aeon, name: next.name });
  run.world = next;
  // Every king you end, by killing it or by bonding with it, is a chance for
  // the organism to change. The cards are dealt here and taken in `evolve`.
  run.evolution.taken = 0;
  run.evolution.offer = offerFor(run);
}

/** Step into the world that was just born. */
export function enterWorld(run: Run): void {
  if (run.phase !== "birth") return;
  const w = run.world;
  resonanceBirth(run);

  run.wave = newWave(w.pitch, MAX_AMPLITUDE, focusFor(w.pitch), w.medium);
  run.wave.stamina = 100;

  // What survives is what you did not spend, weakened into ruins.
  const keep = Math.round(run.structures.length * w.inheritance);
  run.structures = run.structures.slice(0, keep).map((s) => ({
    ...s, ruin: true, charge: 0, strength: Math.max(1, Math.round(s.strength / 2)),
  }));

  // WHERE THE LAST ONE FELL. The old king is still on `run.throne` here, which
  // is the only record of it, so the position is taken before anything replaces
  // it — and the throne itself is not placed until after `retune` below, since
  // the pool the player actually inherits is smaller than the one they just
  // fought in and a throne sited against the old one could land outside the
  // water and be impossible to feed.
  const fell = { x: run.throne.x, y: run.throne.y };
  // Antinode II: arrive standing on a plane of the new stack, with nothing in flight.
  landNow(run);
  run.layer = Math.max(0, Math.min(Math.max(1, w.mode) - 1, run.layer));
  run.vesicleCool = 0;
  run.shots = [];
  run.flingCool = 0;
  run.bound = newBound(w.pitch, w.medium,
    run.bounds.x + run.bounds.w * (0.2 + run.rand() * 0.6),
    run.bounds.y + run.bounds.h * (0.2 + run.rand() * 0.6));
  run.spacing = workableSpacing(run.bound.omega, w.medium, reachOf(BUILDABLE[0]));
  // A NEW WORLD IS NEW WATER, and the pool it opens with is whatever ruins came
  // through with you — not the high-water mark of the world you just left.
  run.opened = 0;
  retune(run);
  // What you folded comes with you: life is the one thing a new world inherits whole.
  carryAssemblies(run);
  const site = throneSite(run, fell.x, fell.y);
  run.court = newCourt(courtSites(site, Math.max(1, w.mode), run.bounds, THRONE_RADIUS));
  run.seat = Math.max(0, Math.min(run.court.length - 1, run.layer));
  run.throne = run.court[run.seat];
  run.bolts = [];
  run.lure = null;
  // NEW WORLD, NEW WATER. This is the only place the count resets, and that is
  // the whole of the pressure to crown: gather this world out and the only way
  // to more is through the throne.
  run.entities = run.entities.filter((e) => e.faction === "motif").slice(0, 6);
  for (let i = run.entities.length; i < suspension(run); i++) run.entities.push(newMotif(run, true));
  run.delivered = suspension(run);
  run.arriving = 0;
  run.bornAt = run.t;
  run.integrity = Math.min(maxIntegrity(run), run.integrity + 2);
  run.spawnIn = 4;
  run.bond.progress = 0;
  run.bond.tamed = false;
  run.bond.ally = null;
  run.bond.rushUntil = run.bond.aegisUntil = 0;
  run.evolution.offer = [];
  run.evolution.taken = 0;
  resetFray(run);
  run.phase = "settle";
}

// ── readouts ────────────────────────────────────────────────────────────────

export interface Readout {
  label: string;
  radius: number;
  contrast: number;
  goesTo: "NODE" | "ANTINODE";
  authority: number;
  hint: string;
}

export function readoutFor(run: Run, e: Entity): Readout {
  const p = particleOf(e);
  const phi = contrastFactor(p, waterAt(run, e.y, e.layer));
  const isBeast = e.faction === "beast";
  const asm = isBeast ? null : assemble(e.parts);
  return {
    label: labelOf(e),
    radius: p.radius,
    contrast: phi,
    goesTo: phi > 0 ? "NODE" : "ANTINODE",
    authority: (p.radius / 1.5e-6) ** 2,
    hint: isBeast
      ? beast(e.species).behaviour === "drift"
        ? "TOO SMALL TO HOLD"
        : phi > 0 ? "YOUR NODE REELS IT IN" : "HOLD IT IN AN ANTINODE"
      : asm && asm.group
        ? `${asm.group} AT ${asm.mass}/4`
        : asm && asm.partial ? "NEEDS AN AXIS" : "WILL NOT BIND",
  };
}

function nearest(list: number[], v: number): number | null {
  if (list.length === 0) return null;
  let best = list[0];
  for (const u of list) if (Math.abs(u - v) < Math.abs(best - v)) best = u;
  return best;
}

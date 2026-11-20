// game/vesicle.ts — how one body changes plane without moving the world.
//
// ANTINODE II. In the first game the only way to a different height was to
// retune the channel, which moves EVERY plane and every body on one. That is
// still in the game (`retuneChannel`). What is new is a way to move ALONE, and
// it is not a jump button. It is the sign.
//
// A BODY GOES WHERE ITS CONTRAST SENDS IT. Positive contrast: driven onto a
// pressure node, which is a plane. Negative contrast: driven onto a pressure
// ANTINODE, and in a BAW stack the antinodes sit exactly halfway between the
// planes. A gas body has an enormous negative contrast — that is why bubbles
// are the strongest acoustic scatterers there are — and some cells build gas
// vesicles for exactly the purpose of changing their buoyancy.
//
// SO THE MOVE IS THREE STEPS, AND ALL OF THEM ARE THE FIELD:
//
//   INFLATE   a vesicle fills; your contrast flips negative; the plane you were
//             standing on stops holding you and starts pushing you off.
//   BETWEEN   you are carried to the antinode between two planes. You are on no
//             plane at all, so nothing on any plane can touch you, and nothing
//             you held can stay held.
//   COLLAPSE  the vesicle empties, your contrast is positive again, and the
//             nearest plane takes you — the one on the side you leaned toward.
//
// It costs drive, because inflating anything in a MHz field costs drive, and it
// has a short recovery, because a collapsed vesicle has to be rebuilt.

// AND THE COLLAPSE IS A WEAPON. A gas body that collapses in a liquid does not
// go quietly: inertial cavitation sends out a pressure front, which is how
// ultrasound cleans, cuts and breaks cells open. Your vesicle collapses the
// moment the new plane takes you, so every landing is a shock on the plane you
// land on. Hunters near it are slammed outward and pinned for a moment — the
// same `pinned` hold a shot lands — which is what makes a dive an ATTACK as
// well as an escape: drop into the middle of a pack and it comes apart.

import { type Run, kill, particleOf, supersOf } from "./run.js";
import { beast } from "./beasts.js";
import { rankOf } from "./evolution.js";
import { perks } from "./forms.js";
import { PILLAR_CAVITATION_MULT, pillarAt } from "./super.js";

/** Seconds from inflation to landing. */
export const TRANSIT_TIME = 0.45;
/** Seconds after landing before another vesicle is ready. */
export const VESICLE_COOL = 0.25;
/** Stamina an inflation costs. */
export const VESICLE_COST = 10;
/** How far the collapse front reaches on the plane you land on, m. */
export const CAVITATION_REACH = 110e-6;
/** Seconds of hold the front lands on a hunter at your feet; less further out. */
export const CAVITATION_HOLD = 0.9;
/** How far the front throws a hunter at your feet, m. */
export const CAVITATION_SHOVE = 45e-6;
/** The plane index a body has while it is between planes. On no plane at all. */
export const BETWEEN = -1;

export interface Transit {
  from: number;
  to: number;
  /** Seconds since inflation. */
  t: number;
  /** True when launched inside a Pillar: free, twice as fast, wider landing shock. */
  fast?: boolean;
}

export type RiseResult = "rising" | "sinking" | "between" | "cooling" | "spent" | "no-plane" | "dead";

/** Whether you are between planes right now. */
export function inTransit(run: Run): boolean {
  return run.transit !== null;
}

/** 0 at inflation, 1 at landing. For drawing. */
export function transitProgress(run: Run): number {
  const tr = run.transit;
  if (!tr) return 0;
  const dur = tr.fast ? TRANSIT_TIME * 0.5 : TRANSIT_TIME;
  return Math.min(1, tr.t / dur);
}

/**
 * The plane whose water you are in. Between planes you are in the water of the
 * one you left until halfway, then the one you are falling into, because the
 * antinode is the boundary between them.
 */
export function waterLayer(run: Run): number {
  const tr = run.transit;
  if (!tr) return run.layer;
  const dur = tr.fast ? TRANSIT_TIME * 0.5 : TRANSIT_TIME;
  return tr.t < dur / 2 ? tr.from : tr.to;
}

/**
 * Inflate, toward the plane above (+1) or below (-1).
 *
 * Refused while between planes, while the last vesicle is still rebuilding,
 * when the drive is spent, and when there is no plane on that side — the floor
 * and ceiling are walls, and a wall is an antinode nothing sits on.
 */
export function rise(run: Run, dir: number): RiseResult {
  if (run.phase === "dead" || run.phase === "birth") return "dead";
  if (run.transit) return "between";
  if (run.vesicleCool > 0) return "cooling";
  const step = dir > 0 ? 1 : -1;
  const to = run.layer + step;
  if (to < 0 || to >= Math.max(1, run.world.mode)) return "no-plane";
  const p = pillarAt(supersOf(run), run.you.x, run.you.y, run.layer);
  const fast = !!p && p.layers.includes(to);
  const cost = fast ? 0 : VESICLE_COST * perks(run.habits).vesicleCost;
  if (run.wave.spent || run.wave.stamina < cost) return "spent";

  run.wave.stamina -= cost;
  run.transit = fast ? { from: run.layer, to, t: 0, fast: true } : { from: run.layer, to, t: 0 };
  run.layer = BETWEEN;
  run.habits.hops++;
  run.events.push({ kind: "inflate", from: run.transit.from, to });
  return step > 0 ? "rising" : "sinking";
}

/** Advance a transit. Called once a frame from `step`. */
export function carryBetween(run: Run, dt: number): void {
  if (run.vesicleCool > 0) run.vesicleCool = Math.max(0, run.vesicleCool - dt);
  const tr = run.transit;
  if (!tr) return;
  tr.t += dt;
  run.habits.between += dt;
  const dur = tr.fast ? TRANSIT_TIME * 0.5 : TRANSIT_TIME;
  if (tr.t < dur) return;
  const boosted = !!tr.fast;
  run.layer = tr.to;
  run.transit = null;
  run.vesicleCool = boosted ? VESICLE_COOL * 0.5 : VESICLE_COOL;
  run.events.push({ kind: "landed", layer: run.layer, x: run.you.x, y: run.you.y });
  cavitate(run, boosted);
}

/** The collapse front, on the plane you just landed on. */
export function cavitate(run: Run, boosted = false): number {
  const you = run.you;
  let caught = 0;
  const dead = [];
  const mult = boosted ? PILLAR_CAVITATION_MULT : 1;
  for (const e of run.entities) {
    if (e.faction !== "beast" || e.layer !== run.layer) continue;
    const dx = e.x - you.x, dy = e.y - you.y;
    const r = Math.hypot(dx, dy);
    const reach = CAVITATION_REACH * perks(run.habits).cavitationReach * mult + particleOf(e).radius;
    if (r > reach) continue;
    const f = 1 - r / reach;
    const ux = r > 1e-9 ? dx / r : 1, uy = r > 1e-9 ? dy / r : 0;
    e.x += ux * CAVITATION_SHOVE * f;
    e.y += uy * CAVITATION_SHOVE * f;
    e.pinned = (e.pinned ?? 0) + CAVITATION_HOLD * (0.35 + 0.65 * f);
    e.wind = 0;
    e.strike = 0;
    e.flash = 0.4;
    caught++;
    const holds = beast(e.species).hold * (1 - 0.2 * rankOf(run, "cilia"));
    if (e.pinned + e.held >= holds) dead.push(e);
  }
  for (const e of dead) if (run.entities.includes(e)) kill(run, e);
  run.events.push({ kind: "cavitate", x: you.x, y: you.y, caught });
  return caught;
}

/**
 * Put a body that is between planes onto one at once. For anything that has to
 * know you are ON a plane — a new world, a retune of the whole channel.
 */
export function landNow(run: Run): void {
  const tr = run.transit;
  if (!tr) return;
  run.layer = tr.to;
  run.transit = null;
}

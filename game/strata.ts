// game/strata.ts — each plane is its own water.
//
// ANTINODE II. In the first game the planes of a BAW mode were the same fluid
// at different heights, so depth decided only WHO could touch you. Here every
// plane is a different water, and that is not a level-design conceit either:
// it is one of the better-established results in acoustofluidics.
//
// ACOUSTIC RELOCATION OF INHOMOGENEOUS FLUIDS. Layer a denser, stiffer liquid
// (an iodixanol solution is the usual one) against a lighter one in a channel
// and drive it, and the acoustic body force does not mix them — it SORTS them,
// and holds the arrangement against gravity and against diffusion for as long
// as the drive is on. The radiation force on a fluid inhomogeneity has the same
// structure as the Gor'kov force on a particle: it is a contrast in density and
// compressibility, pushed where the energy density says. So a driven channel
// can carry a STACK of waters, one per plane, and the layers stay put.
//
// WHICH MEANS DEPTH IS DIFFERENT WATER. Everything in this game is decided by
// the sign of a body's contrast factor against the medium it is in. A hunter
// that is harmless on the light upper plane can be a node-seeker on the heavy
// floor plane and come straight into your lap. Your own body rides a different
// lattice on different planes. So travelling between planes is a choice of
// which rules you want to fight under, and that is the whole reason to travel.
//
// THE STACK IS STABLE ONLY ONE WAY UP. The densest water sits on the floor,
// which is plane 0 and the world's own water, and they lighten toward the
// ceiling. Gravity agrees with
// that ordering and the acoustic force holds it; an inverted stack would be the
// Rayleigh-Taylor instability, not a level.

import { type Medium } from "../src/gorkov.js";
import { carriable } from "./world.js";

/** Density step between neighbouring planes, kg/m^3. An iodixanol stack spans
 *  a few percent in density between adjacent layers; this is about that. */
export const STRATUM_RHO = 36;
/** Sound-speed step between neighbouring planes, m/s. Denser layers here are
 *  also stiffer, so both halves of the contrast factor move together. */
export const STRATUM_C = 110;

/**
 * How many steps a plane sits above the floor water.
 *
 * THE WORLD'S OWN WATER IS THE FLOOR. It is the densest fluid in the stack, so
 * it is the one at the bottom, and it is the plane you begin a world on: the
 * water every number in the first game was tuned in stays exactly that water,
 * and each plane above it is lighter and softer by one step.
 */
export function stratumOffset(layer: number, mode: number): number {
  const n = Math.max(1, Math.round(mode));
  return Math.max(0, Math.min(n - 1, Math.round(layer)));
}

/**
 * The water of one plane, given the water a point would otherwise have.
 *
 * Applied under the co-flowing streams (streams.ts), because the two are
 * independent: streams run side by side across the width, strata are stacked
 * across the height. Passed through `carriable`, as every reachable water must
 * be, so no plane can sit on the player's own iso-acoustic point.
 */
export function stratumWater(base: Medium, layer: number, mode: number): Medium {
  const k = stratumOffset(layer, mode);
  if (k === 0) return base;
  return carriable({ rho: base.rho - k * STRATUM_RHO, c: base.c - k * STRATUM_C });
}

/** What to call a plane, from the floor up. */
export function stratumName(layer: number, mode: number): string {
  const n = Math.max(1, Math.round(mode));
  if (n === 1) return "THE ONLY PLANE";
  const k = stratumOffset(layer, mode);
  if (k === 0) return "THE FLOOR WATER";
  if (k >= n - 1) return "THE CEILING WATER";
  return n === 3 ? "THE MIDDLE WATER" : k === 1 ? "THE LOWER WATER" : "THE UPPER WATER";
}

/** How many planes a world is driven at, in the sequel. Lives in depth.ts. */
export { FIRST_MODE } from "./depth.js";

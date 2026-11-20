// game/towers.ts — every placed crystal drives its own local acoustic field.
//
// ANTINODE II, ROADMAP SLICE 2 ("defense towers: each of the 11 crystal cells
// drives its own small field").
//
// NOTHING IS A STAT BLOCK. Each crystal's tower role is determined by the real
// crystallographic properties of its point group (`src/pointgroups.ts` and
// `src/neumann.ts`), the same ones that already govern crafting and crowning:
//
//   POLAR (1, 2, 3, 4, 6 — isPolar = true)
//     A polar crystal has a net axis and many piezoelectric components. It
//     drives a focused PINNING LANCE at the nearest hunter on any plane it
//     serves. Higher freedom (more piezoelectric components) fires faster.
//
//   DIHEDRAL (222, 32, 422, 622 — non-polar, piezoelectric, order <= 12)
//     Symmetric in-plane axes with no net dipole. It radiates a continuous
//     NODE SNARE around itself: hunters inside its reach are steadily pinned
//     and lose their strike wind-up.
//
//   CUBIC PIEZOELECTRIC (23 — tetrahedral, order 12, piezoelectric)
//     Isotropic in 3D yet still drivable. It emits a periodic SHOCK PULSE
//     ring that shoves every hunter within reach outward and pins them.
//
//   CUBIC NON-PIEZOELECTRIC (432 — octahedral, freedom = 0)
//     Zero piezoelectric components: the field cannot move it, so it is a
//     rigid acoustic reflector — an ANCHOR BASTION that shatters incoming
//     King volley bolts within its dome and bounces hunters back with a heavy
//     pin.
//
// PHYSICS VERSUS GAMEPLAY. The four classes come directly from `isPolar`,
// `isPiezoelectric` and `order`; the ranges, cadences and pin times below are
// gameplay and named as such. Every tower obeys the game's one rule: nothing
// dies except by being held (`e.pinned + e.held >= hold`).

import { isPiezoelectric, isPolar, pointGroup } from "../src/pointgroups.js";
import { independentComponents } from "../src/neumann.js";
import { type Structure } from "./world.js";

export type TowerRole = "lance" | "snare" | "pulse" | "bastion";

export interface TowerSpec {
  role: TowerRole;
  /** Short HUD/visual label. */
  name: string;
  /** Effective field radius, m. */
  reach: number;
  /** Seconds between shots/pulses (0 for continuous roles: snare & bastion). */
  cadence: number;
  /** Seconds of pin hold landed per shot/pulse, or per second for snare. */
  pin: number;
  /** Radial shove on hit, m (0 for snare). */
  shove: number;
  /** Accent RGB string for drawing. */
  rgb: string;
}

const SPEC_CACHE = new Map<string, TowerSpec>();

/** Compute the defense-tower spec for any of the 11 chiral point groups. */
export function towerSpec(hm: string): TowerSpec {
  const hit = SPEC_CACHE.get(hm);
  if (hit) return hit;

  const pg = pointGroup(hm);
  const polar = isPolar(pg);
  const piezo = isPiezoelectric(pg);
  const freedom = independentComponents(hm, "piezoelectric");

  let spec: TowerSpec;
  if (!piezo) {
    // 432: rigid acoustic reflector
    spec = {
      role: "bastion",
      name: "BASTION",
      reach: 96e-6,
      cadence: 0,
      pin: 1.05,
      shove: 42e-6,
      rgb: "255,215,110",
    };
  } else if (polar) {
    // 1, 2, 3, 4, 6: focused pinning lance; more piezoelectric freedom = faster fire
    const cadence = Math.max(0.55, 1.35 - freedom * 0.042);
    const reach = 175e-6 + pg.order * 12e-6;
    const pin = 0.55 + pg.order * 0.08;
    spec = {
      role: "lance",
      name: "LANCE",
      reach,
      cadence,
      pin,
      shove: 12e-6,
      rgb: "110,245,255",
    };
  } else if (pg.order >= 12 && hm === "23") {
    // 23: cubic tetrahedral shock pulse
    spec = {
      role: "pulse",
      name: "PULSE",
      reach: 155e-6,
      cadence: 1.75,
      pin: 0.9,
      shove: 34e-6,
      rgb: "180,150,255",
    };
  } else {
    // 222, 32, 422, 622: continuous standing-wave node snare
    const reach = 95e-6 + pg.order * 4.5e-6;
    const pin = 0.72 + pg.order * 0.04;
    spec = {
      role: "snare",
      name: "SNARE",
      reach,
      cadence: 0,
      pin,
      shove: 0,
      rgb: "115,235,190",
    };
  }

  SPEC_CACHE.set(hm, spec);
  return spec;
}

/** Whether a periodic tower fires on the step from `prevT` to `t`, staggered by structure id. */
export function towerTick(s: Structure, prevT: number, t: number, cadence: number): boolean {
  if (!(cadence > 0)) return false;
  const phase = (s.id * 0.37) % cadence;
  return Math.floor((prevT + phase) / cadence) < Math.floor((t + phase) / cadence);
}

/** Ruined structures from a prior aeon keep working, at half potency. */
export function towerScale(s: Structure): number {
  return s.ruin ? 0.55 : 1;
}

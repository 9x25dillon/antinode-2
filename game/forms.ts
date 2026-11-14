// game/forms.ts — the body you grow from what you do.
//
// ANTINODE II, SLICE 4 (first part). The roadmap's promise is that your body
// evolves from play instead of from a menu, and the counters for it have been
// recorded since slice 1 (run.habits). This file reads them and names the form
// your body has grown into, and how far.
//
// GAMEPLAY, NAMED AS SUCH. A form is how you are drawn, what the game calls
// you, and one perk that leans further into the habit that grew it (`perks`).
// The body you grew from throwing throws better; the one you grew from diving
// dives cheaper. Nothing here touches the physics in src/.
//
// Each form answers one habit, measured against a pace a run reaches in its
// first world if it leans that way. The strongest habit wins once it reaches
// that pace (tier 1), and the body grows again at three times it (tier 2).
// Nothing leaning anywhere stays a STRIDER, which is the body you start in.

import type { Habits } from "./run.js";

export type PlayerForm = "strider" | "lancer" | "diver" | "mason" | "phantom";

export interface Grown { form: PlayerForm; tier: 0 | 1 | 2; }

/** What each habit is measured against: the count that makes it a tier-1 form. */
export const PACE = {
  lancer: 40,     // shots thrown
  diver: 12,      // plane changes, with seconds between planes counting as half a hop each
  mason: 6,       // cells built
  phantom: 1.5,   // dives into the matter, escapes counting double
} as const;

export const FORM_NAME: Readonly<Record<PlayerForm, string>> = {
  strider: "STRIDER",
  lancer: "LANCER",
  diver: "DIVER",
  mason: "MASON",
  phantom: "PHANTOM",
};

export const FORM_LINE: Readonly<Record<PlayerForm, string>> = {
  strider: "THE BODY YOU START IN",
  lancer: "GROWN FROM THROWING - A SPEAR OF A BODY",
  diver: "GROWN FROM DIVING - IT CARRIES ITS OWN VESICLE",
  mason: "GROWN FROM BUILDING - A SHELL OF ITS OWN LATTICE",
  phantom: "GROWN INSIDE THE MATTER - PART OF IT NEVER CAME BACK",
};

/** Each form's habit, in multiples of its pace. */
export function leanings(h: Partial<Habits>): Record<Exclude<PlayerForm, "strider">, number> {
  return {
    lancer: (h.flung ?? 0) / PACE.lancer,
    diver: ((h.hops ?? 0) + 0.5 * (h.between ?? 0)) / PACE.diver,
    mason: (h.built ?? 0) / PACE.mason,
    phantom: ((h.dives ?? 0) + (h.escapes ?? 0)) / PACE.phantom,
  };
}

export function formOf(h: Partial<Habits>): Grown {
  let best: Exclude<PlayerForm, "strider"> | null = null;
  let score = 0;
  for (const [form, v] of Object.entries(leanings(h)) as Array<[Exclude<PlayerForm, "strider">, number]>) {
    if (v > score) { best = form; score = v; }
  }
  if (!best || score < 1) return { form: "strider", tier: 0 };
  return { form: best, tier: score >= 3 ? 2 : 1 };
}

/**
 * What a grown body is better at, as multipliers on the rules it touches.
 * One means unchanged; a strider changes nothing.
 */
export interface Perks {
  /** Shot launch speed (fling.ts). */
  shotSpeed: number;
  /** How long a shot pins what it hits. */
  pinHold: number;
  /** Stamina a vesicle costs (vesicle.ts). */
  vesicleCost: number;
  /** How far the landing shockwave reaches. */
  cavitationReach: number;
  /** Strength of a building you place (run.ts placeCell). */
  buildStrength: number;
  /** Coherence leaked inside the matter (matter.ts). */
  matterLeak: number;
  /** Tuning speed inside the matter. */
  matterSlew: number;
}

export const NO_PERKS: Readonly<Perks> = {
  shotSpeed: 1, pinHold: 1, vesicleCost: 1, cavitationReach: 1, buildStrength: 1, matterLeak: 1, matterSlew: 1,
};

/** Tier 1 and tier 2 values, per form. */
export const PERK_TABLE: Readonly<Record<Exclude<PlayerForm, "strider">, Partial<Record<keyof Perks, readonly [number, number]>>>> = {
  lancer: { shotSpeed: [1.25, 1.5], pinHold: [1.25, 1.5] },
  diver: { vesicleCost: [0.7, 0.5], cavitationReach: [1.3, 1.6] },
  mason: { buildStrength: [1.25, 1.5] },
  phantom: { matterLeak: [0.7, 0.5], matterSlew: [1.25, 1.5] },
};

/** One line per form, for the toast and the pause screen. */
export const PERK_LINE: Readonly<Record<PlayerForm, readonly [string, string]>> = {
  strider: ["", ""],
  lancer: ["SHOTS FLY 25% FASTER AND PIN 25% LONGER", "SHOTS FLY 50% FASTER AND PIN 50% LONGER"],
  diver: ["VESICLES COST 30% LESS · LANDINGS HIT 30% WIDER", "VESICLES COST HALF · LANDINGS HIT 60% WIDER"],
  mason: ["WHAT YOU BUILD IS 25% STRONGER", "WHAT YOU BUILD IS 50% STRONGER"],
  phantom: ["IN THE MATTER: 30% LESS LEAK, 25% FASTER TUNING", "IN THE MATTER: HALF THE LEAK, 50% FASTER TUNING"],
};

export function perks(h: Partial<Habits>): Perks {
  const grown = formOf(h);
  if (grown.form === "strider" || grown.tier === 0) return { ...NO_PERKS };
  const out: Perks = { ...NO_PERKS };
  for (const [k, v] of Object.entries(PERK_TABLE[grown.form]) as Array<[keyof Perks, readonly [number, number]]>) {
    out[k] = v[grown.tier - 1];
  }
  return out;
}

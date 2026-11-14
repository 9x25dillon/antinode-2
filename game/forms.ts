// game/forms.ts — the body you grow from what you do.
//
// ANTINODE II, SLICE 4 (first part). The roadmap's promise is that your body
// evolves from play instead of from a menu, and the counters for it have been
// recorded since slice 1 (run.habits). This file reads them and names the form
// your body has grown into, and how far.
//
// GAMEPLAY, AND FOR NOW ONLY A BODY. A form is how you are drawn and what the
// game calls you. It changes no rule yet; when forms start to carry abilities
// they will be added here, named, and tested like everything else.
//
// Each form answers one habit, measured against a pace a run reaches in its
// first world if it leans that way. The strongest habit wins once it reaches
// that pace (tier 1), and the body grows again at three times it (tier 2).
// Nothing leaning anywhere stays a STRIDER, which is the body you start in.

import { type Habits } from "./run.js";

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

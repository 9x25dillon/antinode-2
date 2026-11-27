// game/fling.ts — firing what you hold.
//
// ANTINODE II. The first game had one offence, and it was holding: a hunter in
// your hand comes apart, a hunter out of it does not. The sequel adds a ranged
// one, and it obeys the same rule — NOTHING MOVES BUT THE FIELD — because a
// shot here is not a bullet. It is something you were already holding, let go
// of in the most violent way a standing wave can let go of anything.
//
// THE PHASE JUMP. A body you hold sits on a pressure node. Step that pair of
// IDTs by half a period and every node becomes an antinode in the same
// instant: the body that was sitting in the bottom of a well is now sitting on
// top of a hill, a quarter pitch from the bottom of the next one, which is
// exactly where the radiation force is strongest. It goes. Acoustic tweezers
// throw particles like this on purpose; it is how a trap is emptied fast.
//
// AND THEN IT COASTS, AND STOPS. There is no inertia at this scale (see
// src/trajectory.ts — the momentum relaxation time is under a microsecond), so
// what carries a thrown body beyond the push is the push decaying, not the body
// keeping its speed. A shot slows from the moment it leaves, exponentially, and
// its range is its speed times that decay time. Nothing here flies forever.
//
// WHAT A HIT DOES. It does not do damage in hit points, because nothing in this
// water has hit points except the king. It does what a companion does: it is a
// grip from somewhere else. A motif slamming into a hunter pins it — the same
// `held` clock your own hand runs, kept on the hunter as `pinned`, and it comes
// apart when the two together reach what its species can take. A hunter caught
// mid-coil loses the strike, because a pinned body cannot commit to one.
//
// AMMUNITION IS THE WATER. You can only fire what is sitting on your nodes, on
// your own plane, within reach of the drive — held in your hand, or merely
// seated on the lattice around you, because the phase jump flips every node at
// once and does not ask which ones were deep. That is why gathering is still
// the first thing you do, and why a plane rich in motifs is worth travelling to.

import { type Run, type Entity, BOLT_LIFE, BOLT_SPEED, kill, kingDownAway, particleOf, seated, supersOf } from "./run.js";
import { PARRY_SPEED, parrying } from "./court.js";
import { beast } from "./beasts.js";
import { sovereignParticle } from "./world.js";
import { hurtSovereign, riposteDamage } from "./combat.js";
import { together } from "./depth.js";
import { rankOf } from "./evolution.js";
import { perks } from "./forms.js";
import {
  WAVEGUIDE_PIERCE, WAVEGUIDE_PIN_BONUS, WAVEGUIDE_SPEED_MULT, waveguideAt,
} from "./super.js";

/** Launch speed, m/s. A burst crosses about 1.8 mm/s; a shot leaves faster. */
export const FLING_SPEED = 2.4e-3;
/** The decay time of the push, s. Range is about FLING_SPEED * FLING_TAU. */
export const FLING_TAU = 0.5;
/** Seconds before a shot has spent itself entirely. */
export const FLING_LIFE = 1.2;
/** Below this speed a shot is just a motif in the water again, m/s. */
export const FLING_REST = 1.2e-4;
/** Seconds between shots: how fast the IDT phase can be stepped and restored. */
export const FLING_COOL = 0.075;
/** Stamina a phase jump costs. */
export const FLING_COST = 1.5;
/** Seconds of grip a hit lands, per motif in the shot. Most hunters come apart
 *  at two, a mote at one. */
export const FLING_HOLD = 0.9;
/** How far a hit carries the hunter along the shot, m: a fast body in viscous
 *  fluid drags what it meets, which is the only momentum this water has. */
export const FLING_SHOVE = 14e-6;
/** What a shot keeps of its speed after it takes something apart and goes on. */
export const FLING_PIERCE = 0.7;
/** How fast a pinned hunter works itself loose, seconds of pin per second. */
export const PIN_DECAY = 0.35;
/** A shot does this fraction of a caught-and-thrown arm to the king, per motif. */
export const FLING_KING_SHARE = 0.35;
/** How far from you a held motif may be and still be thrown, m. */
export const FLING_REACH = 70e-6;

export interface Shot {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  /** The plane it was thrown on. A shot never changes plane. */
  layer: number;
  /** What it is made of — the motif that was thrown. */
  parts: string[];
  radius: number;
  /** True once accelerated by a cross-plane Waveguide. */
  boosted?: boolean;
}

export type FlingResult = "flung" | "empty" | "cooling" | "between" | "spent" | "dead";

/**
 * Which body to throw.
 *
 * The one best lined up with the aim, among those on your plane, within reach,
 * and held or seated on a node, so a gathered cluster empties in the direction
 * you are pointing rather than in whatever order the array happens to be in.
 */
export function ammo(run: Run, ax: number, ay: number): Entity | null {
  let best: Entity | null = null;
  let score = -Infinity;
  for (const e of run.entities) {
    if (e.faction !== "motif") continue;
    if (!together(e.layer, run.layer)) continue;
    const dx = e.x - run.you.x, dy = e.y - run.you.y;
    const r = Math.hypot(dx, dy);
    if (r > FLING_REACH) continue;
    if (e.held <= 0 && !seated(run, e)) continue;
    const along = r > 1e-12 ? (dx * ax + dy * ay) / r : 0;
    const s = along - r / FLING_REACH;
    if (s > score) { score = s; best = e; }
  }
  return best;
}

/** Throw one held body along (ax, ay). The aim need not be normalised. */
export function fling(run: Run, ax: number, ay: number): FlingResult {
  if (run.phase === "dead" || run.phase === "birth") return "dead";
  if (run.transit) return "between";
  if (run.flingCool > 0) return "cooling";
  if (run.wave.spent || run.wave.stamina < FLING_COST) return "spent";
  const r = Math.hypot(ax, ay);
  if (!(r > 1e-9)) return "empty";
  const ux = ax / r, uy = ay / r;
  const e = ammo(run, ux, uy);
  if (!e) return "empty";

  run.entities = run.entities.filter((x) => x !== e);
  // A stronger drive throws harder: the force is linear in the energy density.
  const drive = 0.6 + 0.4 * Math.min(1, run.wave.amplitude / Math.max(1, run.wave.maxAmplitude));
  const speed = FLING_SPEED * drive * perks(run.habits).shotSpeed;
  run.shots.push({
    id: e.id, x: e.x, y: e.y, vx: ux * speed, vy: uy * speed,
    life: FLING_LIFE, layer: run.layer, parts: e.parts, radius: particleOf(e).radius,
  });
  run.wave.stamina -= FLING_COST;
  run.flingCool = FLING_COOL;
  run.habits.flung++;
  run.events.push({ kind: "fling", x: e.x, y: e.y, vx: ux, vy: uy });
  return "flung";
}

function fighting(run: Run): boolean {
  return run.phase === "reign" && run.throne.awake && run.throne.hp > 0;
}

/** What a shot of `parts` motifs does to the king. */
export function flingDamage(run: Run, parts: number): number {
  return Math.max(1, Math.round(riposteDamage(run) * FLING_KING_SHARE * Math.max(1, parts)));
}

/** Fly every shot one frame, and land what reaches something. */
export function flyShots(run: Run, dt: number): void {
  if (run.flingCool > 0) run.flingCool = Math.max(0, run.flingCool - dt);
  for (const e of run.entities) {
    if (e.pinned && e.pinned > 0) e.pinned = Math.max(0, e.pinned - PIN_DECAY * dt);
  }
  if (run.shots.length === 0) return;

  const decay = Math.exp(-dt / FLING_TAU);
  const pinHold = perks(run.habits).pinHold;
  const k = run.throne;
  const kingR = sovereignParticle(k).radius;
  const b = run.bounds;
  const dead: Entity[] = [];
  const net = supersOf(run);
  const echoes: Shot[] = [];

  for (const s of run.shots) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vx *= decay;
    s.vy *= decay;
    s.life -= dt;
    if (s.x < b.x || s.x > b.x + b.w || s.y < b.y || s.y > b.y + b.h) { s.life = 0; continue; }
    if (Math.hypot(s.vx, s.vy) < FLING_REST) { s.life = 0; continue; }

    // Cross-plane Waveguide: accelerate the shot and echo it onto the other shared planes.
    if (!s.boosted && net.spans.length > 0) {
      const wg = waveguideAt(net, s.x, s.y, s.layer);
      if (wg) {
        s.boosted = true;
        s.vx *= WAVEGUIDE_SPEED_MULT;
        s.vy *= WAVEGUIDE_SPEED_MULT;
        s.life = Math.max(s.life, FLING_LIFE);
        const others = wg.span.layers.filter((l) => l !== s.layer);
        for (const layer of others) {
          echoes.push({
            id: run.nextId++,
            x: s.x, y: s.y, vx: s.vx, vy: s.vy,
            life: s.life, layer, parts: [...s.parts], radius: s.radius, boosted: true,
          });
        }
        run.events.push({ kind: "waveguide-shot", x: s.x, y: s.y, echoes: others.length });
      }
    }

    for (const e of run.entities) {
      if (e.faction !== "beast" || !together(e.layer, s.layer) || dead.includes(e)) continue;
      const reach = s.radius + particleOf(e).radius + 4e-6;
      if (Math.hypot(e.x - s.x, e.y - s.y) > reach) continue;
      const info = beast(e.species);
      const bonus = s.boosted ? WAVEGUIDE_PIN_BONUS : 0;
      e.pinned = (e.pinned ?? 0) + FLING_HOLD * pinHold * Math.max(1, s.parts.length) + bonus;
      e.flash = 0.35;
      const sp = Math.hypot(s.vx, s.vy) || 1;
      e.x += (s.vx / sp) * FLING_SHOVE;
      e.y += (s.vy / sp) * FLING_SHOVE;
      // Caught mid-coil: the strike is lost. A pinned body cannot commit.
      if (e.wind > 0) { e.wind = 0; e.cool = Math.max(e.cool, 0.8); }
      run.habits.hits++;
      run.events.push({ kind: "shot-hit", x: e.x, y: e.y, species: e.species });
      const holds = info.hold * (1 - 0.2 * rankOf(run, "cilia"));
      if (e.pinned + e.held >= holds) {
        // PIERCING. What takes a body apart goes on through where it was.
        dead.push(e);
        const keep = s.boosted ? WAVEGUIDE_PIERCE : FLING_PIERCE;
        s.vx *= keep;
        s.vy *= keep;
      } else {
        s.life = 0;
      }
      break;
    }
    if (s.life <= 0) continue;

    // ANTINODE II court: each king stands in its own water. A shot hits the
    // king on the plane it travels in, so a Waveguide's echo shot can wound a
    // king on another plane while you fight this one.
    const target = run.court?.[s.layer] ?? k;
    if (target === k) {
      if (fighting(run) && s.layer === run.seat && Math.hypot(s.x - k.x, s.y - k.y) < kingR + s.radius
        && parrying(k)) {
        // THE PARRY: what you threw comes back at you as one of its arms.
        s.life = 0;
        const dx = run.you.x - k.x, dy = run.you.y - k.y;
        const r = Math.hypot(dx, dy) || 1e-12;
        const v = BOLT_SPEED * PARRY_SPEED;
        run.bolts.push({
          x: k.x + (dx / r) * kingR, y: k.y + (dy / r) * kingR,
          vx: (dx / r) * v, vy: (dy / r) * v, life: BOLT_LIFE, born: run.t, layer: run.seat,
        });
        run.events.push({ kind: "parried", x: s.x, y: s.y });
      } else if (fighting(run) && s.layer === run.seat && Math.hypot(s.x - k.x, s.y - k.y) < kingR + s.radius) {
        s.life = 0;
        const damage = hurtSovereign(run, flingDamage(run, s.parts.length));
        if (damage > 0) {
          run.habits.hits++;
          run.events.push({ kind: "shot-king", x: s.x, y: s.y, damage });
        }
      }
    } else if (run.phase === "reign" && target.awake && target.hp > 0
      && Math.hypot(s.x - target.x, s.y - target.y) < sovereignParticle(target).radius + s.radius) {
      s.life = 0;
      const damage = Math.min(target.hp, flingDamage(run, s.parts.length));
      target.hp -= damage;
      run.habits.hits++;
      run.events.push({ kind: "shot-king", x: s.x, y: s.y, damage });
      if (target.hp <= 0) kingDownAway(run, target);
    }
  }
  if (echoes.length > 0) run.shots.push(...echoes);
  for (const e of dead) if (run.entities.includes(e)) kill(run, e);
  run.shots = run.shots.filter((s) => s.life > 0);
}

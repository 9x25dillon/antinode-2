// test/sequel.test.ts — Antinode II's two new verbs: changing plane alone, and
// throwing what you hold. Both are held to the same rule the first game is:
// nothing moves but the field, and nothing dies except by being held.

import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  type Entity, type Input, type Run, ARENA_W, ARENA_H, START,
  newBeast, startRun, step, suspension, waterAt,
} from "../game/run.js";
import {
  BETWEEN, CAVITATION_REACH, TRANSIT_TIME, VESICLE_COOL, VESICLE_COST, rise, waterLayer,
} from "../game/vesicle.js";
import {
  FLING_COOL, FLING_SPEED, FLING_TAU, ammo, fling, flyShots,
} from "../game/fling.js";
import { STRATUM_RHO, stratumWater } from "../game/strata.js";
import { FIRST_MODE } from "../game/depth.js";
import { beast } from "../game/beasts.js";
import { restore, serialise, snapshot } from "../game/save.js";

const DT = 1 / 60;
const CENTRE = { x: START.x + ARENA_W / 2, y: START.y + ARENA_H / 2 };
const IDLE: Input = { move: { x: 0, y: 0 }, grip: false, dash: false };

function quiet(seed = 1): Run {
  const run = startRun(seed);
  run.entities = [];
  run.world.calm = 1e9;            // no arrivals: the test owns the water
  run.delivered = suspension(run);
  run.arriving = -1e9;
  run.you.x = CENTRE.x;
  run.you.y = CENTRE.y;
  return run;
}

function motifAt(run: Run, x: number, y: number, layer = run.layer): Entity {
  const e: Entity = {
    id: run.nextId++, faction: "motif", species: "", parts: ["a2"],
    x, y, ang: 0, held: 0.5, dwell: 0, partner: -1, flash: 0, spin: 0, trail: [],
    wind: 0, strike: 0, sx: 0, sy: 0, cool: 0, layer,
  };
  run.entities.push(e);
  return e;
}

function frames(run: Run, n: number, input: Input = IDLE): void {
  for (let i = 0; i < n; i++) { step(run, input, DT); run.events.length = 0; }
}

// ── the stack ───────────────────────────────────────────────────────────────

test("every world is a stack from the first, and you begin on its floor", () => {
  const run = startRun(1);
  assert.equal(run.world.mode, FIRST_MODE);
  assert.ok(FIRST_MODE >= 3, "travel needs somewhere to travel to");
  assert.equal(run.layer, 0);
  const layers = new Set(run.entities.map((e) => e.layer));
  assert.equal(layers.size, FIRST_MODE, "the suspension is spread over every plane");
});

test("each plane is a different water, lighter toward the ceiling", () => {
  const base = { rho: 997, c: 1497 };
  assert.deepEqual(stratumWater(base, 0, 3), base, "the floor is the world's own water");
  const up = stratumWater(base, 1, 3);
  const top = stratumWater(base, 2, 3);
  assert.ok(up.rho < base.rho && top.rho < up.rho, "the stack is stable only one way up");
  assert.ok(base.rho - top.rho >= STRATUM_RHO, "two steps up is at least one step lighter");
  const run = quiet();
  assert.notEqual(waterAt(run, CENTRE.y, 0).rho, waterAt(run, CENTRE.y, 2).rho);
});

// ── changing plane alone ────────────────────────────────────────────────────

test("a vesicle carries you, and only you, to the next plane", () => {
  const run = quiet();
  const other = motifAt(run, CENTRE.x + 200e-6, CENTRE.y, 0);
  const stamina = run.wave.stamina;
  assert.equal(rise(run, -1), "no-plane", "the floor is a wall");
  assert.equal(rise(run, +1), "rising");
  assert.equal(run.layer, BETWEEN, "between planes you are on none");
  assert.equal(run.wave.stamina, stamina - VESICLE_COST);
  assert.equal(rise(run, +1), "between", "one vesicle at a time");
  frames(run, Math.ceil(TRANSIT_TIME / DT) + 1);
  assert.equal(run.layer, 1);
  assert.equal(run.transit, null);
  assert.equal(other.layer, 0, "the world did not move with you");
  assert.equal(run.habits.hops, 1);
});

test("the vesicle has to rebuild before the next one", () => {
  const run = quiet();
  rise(run, +1);
  frames(run, Math.ceil(TRANSIT_TIME / DT) + 1);
  assert.equal(rise(run, +1), "cooling");
  frames(run, Math.ceil(VESICLE_COOL / DT) + 1);
  assert.equal(rise(run, +1), "rising");
});

test("between planes, nothing on a plane can reach you", () => {
  const run = quiet();
  const h = newBeast(run, "husk", { x: CENTRE.x, y: CENTRE.y });
  run.entities.push(h);
  h.wind = 0; h.strike = 0.3; h.sx = 1; h.sy = 0;
  rise(run, +1);
  const before = run.integrity;
  frames(run, 10);
  assert.equal(run.integrity, before);
});

test("you are in the water you are leaving until halfway, then the one you fall into", () => {
  const run = quiet();
  rise(run, +1);
  assert.equal(waterLayer(run), 0);
  frames(run, Math.ceil(TRANSIT_TIME / 2 / DT) + 1);
  assert.equal(waterLayer(run), 1);
});

test("an input asks for the move the same way the function does", () => {
  const run = quiet();
  step(run, { ...IDLE, rise: 1 }, DT);
  assert.notEqual(run.transit, null);
});

// ── throwing what you hold ──────────────────────────────────────────────────

test("you can only throw what is near you, on your own plane", () => {
  const run = quiet();
  assert.equal(fling(run, 1, 0), "empty");
  const far = motifAt(run, CENTRE.x + 20e-6, CENTRE.y, 1);
  assert.equal(ammo(run, 1, 0), null, "a motif on another plane is not in your hand");
  far.layer = 0;
  assert.equal(ammo(run, 1, 0), far);
  far.x = CENTRE.x + 400e-6; far.held = 0.3;
  assert.equal(ammo(run, 1, 0), null, "nor is one out of the drive's reach, however held");
});

test("a throw takes the held body that lines up with the aim", () => {
  const run = quiet();
  const right = motifAt(run, CENTRE.x + 20e-6, CENTRE.y);
  const left = motifAt(run, CENTRE.x - 20e-6, CENTRE.y);
  assert.equal(ammo(run, 1, 0), right);
  assert.equal(ammo(run, -1, 0), left);
});

test("a thrown body leaves fast and coasts to a stop, because nothing here has inertia", () => {
  const run = quiet();
  const m = motifAt(run, CENTRE.x + 10e-6, CENTRE.y);
  assert.equal(fling(run, 1, 0), "flung");
  assert.ok(!run.entities.includes(m), "it is a shot now, not a motif");
  assert.equal(run.shots.length, 1);
  const s = run.shots[0];
  const v0 = Math.hypot(s.vx, s.vy);
  assert.ok(v0 <= FLING_SPEED && v0 >= FLING_SPEED * 0.6);
  const x0 = s.x;
  for (let i = 0; i < 6; i++) flyShots(run, DT);
  assert.ok(Math.hypot(s.vx, s.vy) < v0, "the push decays");
  assert.ok(s.x > x0);
  for (let i = 0; i < 600 && run.shots.length; i++) flyShots(run, DT);
  assert.equal(run.shots.length, 0, "nothing flies forever");
  assert.ok(s.x - x0 < FLING_SPEED * FLING_TAU * 1.05, "range is speed times decay time");
});

test("the phase can only be jumped so fast, and a jump costs drive", () => {
  const run = quiet();
  motifAt(run, CENTRE.x + 10e-6, CENTRE.y);
  motifAt(run, CENTRE.x + 12e-6, CENTRE.y + 4e-6);
  const st = run.wave.stamina;
  assert.equal(fling(run, 1, 0), "flung");
  assert.ok(run.wave.stamina < st);
  assert.equal(fling(run, 1, 0), "cooling");
  for (let i = 0; i < Math.ceil(FLING_COOL / DT) + 1; i++) flyShots(run, DT);
  assert.equal(fling(run, 1, 0), "flung");
});

test("you cannot throw from between planes", () => {
  const run = quiet();
  motifAt(run, CENTRE.x + 10e-6, CENTRE.y);
  rise(run, +1);
  assert.equal(fling(run, 1, 0), "between");
});

test("a hit pins a hunter, breaks its coil, and enough of them take it apart", () => {
  const run = quiet();
  const h = newBeast(run, "husk", { x: CENTRE.x + 60e-6, y: CENTRE.y });
  run.entities.push(h);
  h.wind = 0.4;
  const shots = Math.ceil(beast("husk").hold / 0.5);
  let hits = 0;
  for (let i = 0; i < shots + 2 && run.entities.includes(h); i++) {
    run.flingCool = 0;
    h.x = CENTRE.x + 60e-6; h.y = CENTRE.y;
    motifAt(run, CENTRE.x + 8e-6, CENTRE.y);
    assert.equal(fling(run, 1, 0), "flung");
    for (let f = 0; f < 120 && run.shots.length; f++) {
      flyShots(run, DT);
      if (run.events.some((e) => e.kind === "shot-hit")) { hits++; run.events.length = 0; }
    }
    if (i === 0) {
      assert.equal(h.wind, 0, "a pinned body cannot commit");
      assert.ok((h.pinned ?? 0) > 0);
    }
  }
  assert.ok(!run.entities.includes(h), "held from a distance is still held");
  assert.ok(hits >= 2, "one shot is not enough for a husk");
  assert.ok(run.habits.flung >= hits && run.habits.hits === hits);
});

test("a shot passes beneath a hunter on another plane", () => {
  const run = quiet();
  const h = newBeast(run, "husk", { x: CENTRE.x + 60e-6, y: CENTRE.y }, 1);
  run.entities.push(h);
  motifAt(run, CENTRE.x + 8e-6, CENTRE.y);
  fling(run, 1, 0);
  for (let f = 0; f < 120 && run.shots.length; f++) flyShots(run, DT);
  assert.equal(h.pinned ?? 0, 0);
});

test("an input fires the same way the function does", () => {
  const run = quiet();
  motifAt(run, CENTRE.x + 10e-6, CENTRE.y);
  step(run, { ...IDLE, fire: { x: 1, y: 0 } }, DT);
  assert.equal(run.habits.flung, 1);
});

// ── the drastic half: the dive is a dodge and a weapon, shots go through ────

test("between planes even the king's arms pass you by", () => {
  const run = quiet();
  rise(run, +1);
  run.bolts.push({ x: run.you.x - 5e-6, y: run.you.y, vx: 2.4e-4, vy: 0, life: 2, born: run.t });
  const before = run.integrity;
  frames(run, 5);
  assert.equal(run.integrity, before);
});

test("landing collapses the vesicle, and the front slams and pins what is near", () => {
  const run = quiet();
  const near = newBeast(run, "husk", { x: CENTRE.x + 30e-6, y: CENTRE.y }, 1);
  const far = newBeast(run, "husk", { x: CENTRE.x + CAVITATION_REACH * 3, y: CENTRE.y }, 1);
  const below = newBeast(run, "husk", { x: CENTRE.x - 30e-6, y: CENTRE.y }, 0);
  run.entities.push(near, far, below);
  near.wind = 0.3;
  rise(run, +1);
  let caught = -1;
  for (let i = 0; i < Math.ceil(TRANSIT_TIME / DT) + 2; i++) {
    step(run, IDLE, DT);
    for (const e of run.events) if (e.kind === "cavitate") caught = e.caught;
    run.events.length = 0;
  }
  assert.equal(caught, 1, "only what is near, on the plane you land on");
  assert.ok((near.pinned ?? 0) > 0.5);
  assert.equal(near.wind, 0, "the front breaks its coil");
  assert.ok(near.x > CENTRE.x + 50e-6, "and throws it outward");
  assert.equal(far.pinned ?? 0, 0);
  assert.equal(below.pinned ?? 0, 0, "the plane you left felt nothing");
});

test("a shot that takes something apart goes on through it", () => {
  const run = quiet();
  const a = newBeast(run, "mote", { x: CENTRE.x + 50e-6, y: CENTRE.y });
  const b = newBeast(run, "mote", { x: CENTRE.x + 110e-6, y: CENTRE.y });
  run.entities.push(a, b);
  motifAt(run, CENTRE.x + 8e-6, CENTRE.y);
  fling(run, 1, 0);
  for (let f = 0; f < 120 && run.shots.length; f++) {
    a.y = b.y = CENTRE.y;
    flyShots(run, DT);
  }
  assert.ok(!run.entities.includes(a) && !run.entities.includes(b), "two motes, one shot");
});

// ── it is all written down ──────────────────────────────────────────────────

test("a run saved between planes with shots in the air picks up exactly", () => {
  const run = quiet(4);
  motifAt(run, CENTRE.x + 10e-6, CENTRE.y);
  fling(run, 1, 0);
  rise(run, +1);
  frames(run, 3);
  const text = serialise(snapshot(run, { build: "test", savedAt: "2026-11-11T00:00:00Z" }));
  const back = restore(text).run;
  // restore runs one trial frame on a copy, not on what it returns
  assert.deepEqual(back.transit, run.transit);
  assert.equal(back.shots.length, run.shots.length);
  frames(run, 40);
  frames(back, 40);
  assert.equal(back.layer, run.layer);
  assert.equal(back.layer, 1);
  assert.deepEqual(back.habits, run.habits);
  assert.equal(back.you.x, run.you.x);
});

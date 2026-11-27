// test/court.test.ts — one throne per plane: each plane's king is its own fight.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { type Input, bondWithSovereign, crown, enterWorld, startRun, step } from "../game/run.js";
import { TAME_TIME } from "../game/ecology.js";
import { cellFor } from "../game/lattice.js";
import { cadence, feed, sovereignSpeed } from "../game/world.js";
import {
  GUARD_EVERY, GUARD_WARN, KING_KNIT, SKIP_EVERY, SKIP_TIME, SKIP_WARN, WARDEN_BRACE, unionOf,
} from "../game/court.js";
import { hurtSovereign, windLength } from "../game/combat.js";
import { FLING_SPEED, flyShots } from "../game/fling.js";
import { restore, serialise, snapshot } from "../game/save.js";

const IDLE: Input = { move: { x: 0, y: 0 }, grip: false, dash: false };

function onPlane(run: ReturnType<typeof startRun>, layer: number): void {
  run.layer = layer;
  step(run, IDLE, 1 / 60);
}

describe("the court: one throne per plane", () => {
  it("puts one throne on every plane, each somewhere different", () => {
    const run = startRun(3);
    assert.equal(run.court.length, Math.max(1, run.world.mode));
    assert.ok(run.court.length >= 2, "the first world is a stack");
    assert.equal(run.throne, run.court[0]);
    const spots = new Set(run.court.map((k) => `${k.x.toFixed(7)},${k.y.toFixed(7)}`));
    assert.equal(spots.size, run.court.length, "no two thrones share a spot");
  });

  it("the throne you stand at follows your plane", () => {
    const run = startRun(4);
    onPlane(run, 1);
    assert.equal(run.seat, 1);
    assert.equal(run.throne, run.court[1]);
    onPlane(run, 0);
    assert.equal(run.throne, run.court[0]);
  });

  it("crowning wakes every throne that was fed, and only those", () => {
    const run = startRun(5);
    feed(run.court[0], cellFor("222"));
    feed(run.court[1], cellFor("4"));
    assert.equal(crown(run), "crowned");
    assert.equal(run.court[0].awake, true);
    assert.equal(run.court[1].awake, true);
    if (run.court[2]) assert.equal(run.court[2].awake, false);
  });

  it("two or more kings take their planes' temperaments; a lone king does not", () => {
    const lone = startRun(14);
    feed(lone.court[0], cellFor("222"));
    const hp = lone.court[0].maxHp;
    crown(lone);
    assert.equal(lone.court[0].temper, undefined);
    assert.equal(lone.court[0].maxHp, hp, "a lone king is the king it always was");

    const run = startRun(15);
    const n = run.court.length;
    for (const k of run.court) feed(k, cellFor("222"));
    const base = run.court[0].maxHp;
    crown(run);
    assert.equal(run.court[0].temper, "warden");
    assert.equal(run.court[n - 1].temper, "skirmisher");
    assert.ok(run.court[0].maxHp > base && run.court[n - 1].maxHp < base, "the floor's is heavier");
    assert.ok(sovereignSpeed(run.court[n - 1]) > sovereignSpeed(run.court[0]), "the top's is quicker");
    assert.ok(cadence(run.court[n - 1]) < cadence(run.court[0]), "and throws more often");
  });

  it("can crown from a plane whose own throne is empty", () => {
    const run = startRun(6);
    feed(run.court[1], cellFor("222"));
    assert.equal(crown(run), "crowned");
    assert.equal(run.phase, "reign");
  });

  it("a king that falls while another stands does not end the world", () => {
    const run = startRun(7);
    feed(run.court[0], cellFor("222"));
    feed(run.court[1], cellFor("222"));
    crown(run);
    const before = run.score;
    run.throne.hp = 0;
    step(run, IDLE, 1 / 60);
    assert.equal(run.phase, "reign", "one king still stands");
    assert.ok(run.events.some((e) => e.kind === "king-fell" && e.left === 1));
    assert.ok(run.score > before, "a fallen king pays out");

    // The last one falls: the world is born.
    onPlane(run, 1);
    run.throne.hp = 0;
    step(run, IDLE, 1 / 60);
    assert.equal(run.phase, "birth");
  });

  it("bonding one king while another stands keeps it alive and out of the fight", () => {
    const run = startRun(13);
    feed(run.court[0], cellFor("222"));
    feed(run.court[1], cellFor("222"));
    crown(run);
    const k = run.throne;
    k.hp = k.maxHp * 0.2;
    run.you.x = k.x; run.you.y = k.y;
    run.iframe = 0;
    assert.equal(bondWithSovereign(run, TAME_TIME * 2), true);
    assert.equal(run.phase, "reign", "the other king still stands");
    assert.ok(k.hp > 0, "the bonded king lives");
    assert.equal(k.awake, false, "and no longer fights");
    assert.ok(run.events.some((e) => e.kind === "king-fell" && e.tamed));
  });

  it("a king you are not facing knits back what you took", () => {
    const run = startRun(8);
    feed(run.court[0], cellFor("222"));
    feed(run.court[1], cellFor("622"));
    crown(run);
    const away = run.court[1];
    away.hp = away.maxHp * 0.5;
    for (let i = 0; i < 60; i++) step(run, IDLE, 1 / 60);
    const gained = away.hp - away.maxHp * 0.5;
    assert.ok(Math.abs(gained - away.maxHp * KING_KNIT) < away.maxHp * 0.005, `knit ${gained}`);
  });

  it("an empty throne on your plane does not fight", () => {
    const run = startRun(9);
    feed(run.court[1], cellFor("622"));
    crown(run);
    const k = run.court[0];
    const at = { x: k.x, y: k.y };
    for (let i = 0; i < 300; i++) step(run, IDLE, 1 / 60);
    assert.deepEqual({ x: k.x, y: k.y }, at, "an unwoken throne does not walk");
    assert.equal(run.bolts.filter((b) => b.layer === 0).length, 0, "and throws nothing");
  });

  it("a king's arms only reach you in its own water", () => {
    const run = startRun(10);
    feed(run.court[0], cellFor("622"));
    crown(run);
    onPlane(run, 1);
    run.bolts.push({ x: run.you.x, y: run.you.y, vx: 0, vy: 0, life: 1, born: run.t, layer: 0 });
    const integrity = run.integrity;
    run.iframe = 0;
    step(run, IDLE, 1 / 60);
    assert.equal(run.integrity, integrity, "an arm on plane 0 passes you on plane 1");
  });

  it("the next world is made from everything the court was fed", () => {
    const run = startRun(11);
    feed(run.court[0], cellFor("222"));
    feed(run.court[1], cellFor("622"));
    const u = unionOf(run.court, run.court[0]);
    assert.deepEqual(u.fed, ["222", "622"]);
    assert.equal(u.hm, "622");
    assert.equal(u.mass, run.court[0].mass + run.court[1].mass);

    crown(run);
    run.court[1].hp = 0;
    run.court[1].fell = true;
    run.throne.hp = 0;
    step(run, IDLE, 1 / 60);
    assert.equal(run.phase, "birth");
    assert.deepEqual(run.throne.fed, ["222", "622"]);
    enterWorld(run);
    assert.equal(run.court.length, Math.max(1, run.world.mode));
    assert.ok(run.court.every((k) => !k.awake && k.fed.length === 0), "a new world, a new empty court");
    assert.equal(run.throne, run.court[run.seat]);
  });

  it("saves and restores the court as one court", () => {
    const run = startRun(12);
    feed(run.court[0], cellFor("222"));
    feed(run.court[1], cellFor("4"));
    onPlane(run, 1);
    const back = restore(serialise(snapshot(run, { build: "test", savedAt: "2026-11-24T00:00:00.000Z" }))).run;
    assert.equal(back.court.length, run.court.length);
    assert.equal(back.seat, 1);
    assert.equal(back.throne, back.court[1], "the seat is the court's own throne, not a copy");
    assert.deepEqual(back.court[0].fed, ["222"]);
  });

  it("a skirmisher stops to show its lane, then skips along it", () => {
    const run = startRun(16);
    const n = run.court.length;
    for (const k of run.court) feed(k, cellFor("222"));
    crown(run);
    run.layer = n - 1;
    step(run, IDLE, 1 / 60);
    const k = run.throne;
    assert.equal(k.temper, "skirmisher");
    run.you.x = k.x + 150e-6; run.you.y = k.y;
    const dt = 1 / 60;
    let warnAt: { x: number; y: number } | null = null;
    let lane: { tx: number; ty: number } | null = null;
    for (let i = 0; i < 60 * (SKIP_EVERY + 1) && !warnAt; i++) {
      step(run, IDLE, dt);
      const ev = run.events.find((e) => e.kind === "skip-warn");
      if (ev && ev.kind === "skip-warn") { warnAt = { x: k.x, y: k.y }; lane = { tx: ev.tx, ty: ev.ty }; }
      run.events.length = 0;
    }
    assert.ok(warnAt && lane, "it gives a tell");
    for (let i = 0; i < Math.round(60 * (SKIP_WARN + SKIP_TIME)) + 2; i++) step(run, IDLE, dt);
    const moved = Math.hypot(k.x - warnAt!.x, k.y - warnAt!.y);
    assert.ok(moved > 40e-6, `it skipped (${(moved * 1e6).toFixed(0)} um)`);
    // It went where it said, give or take the field pulling on it.
    const miss = Math.hypot(k.x - lane!.tx, k.y - lane!.ty);
    assert.ok(miss < moved * 0.5, `along the lane it showed (missed by ${(miss * 1e6).toFixed(0)} um)`);
  });

  it("a warden winding a volley is braced and takes less damage", () => {
    const run = startRun(17);
    for (const k of run.court) feed(k, cellFor("622"));
    crown(run);
    const k = run.throne;
    assert.equal(k.temper, "warden");
    k.beat = 10;   // not winding
    const open = hurtSovereign(run, 10);
    k.beat = windLength(run) * 0.5;   // winding
    const braced = hurtSovereign(run, 10);
    assert.ok(Math.abs(braced - open * WARDEN_BRACE) < 1e-9, `${braced} vs ${open}`);
    assert.ok(run.events.some((e) => e.kind === "braced"));
  });

  it("a duelist's guard throws a shot back; with the guard down the shot lands", () => {
    const run = startRun(18);
    for (const k of run.court) feed(k, cellFor("622"));
    crown(run);
    run.layer = 1;
    step(run, IDLE, 1 / 60);
    const k = run.throne;
    assert.equal(k.temper, "duelist");
    run.you.x = k.x + 150e-6; run.you.y = k.y;
    const shoot = () => run.shots.push({
      id: run.nextId++, x: k.x + 18e-6, y: k.y, vx: -FLING_SPEED, vy: 0, life: 1, layer: run.seat,
      parts: ["a2"], radius: 3e-6, boosted: false,
    });

    // Guard down: the shot lands.
    k.guard = { cool: GUARD_EVERY, warn: 0, up: 0 };
    const hp = k.hp;
    shoot(); flyShots(run, 1 / 60);
    assert.ok(k.hp < hp, "an unguarded shot hurts it");

    // Guard up: the shot comes back as one of its arms, aimed at you.
    k.guard = { cool: 0, warn: 0, up: 1 };
    const before = k.hp, bolts = run.bolts.length;
    shoot(); flyShots(run, 1 / 60);
    assert.equal(k.hp, before, "a parried shot does no harm");
    assert.equal(run.bolts.length, bolts + 1, "it comes back");
    const b = run.bolts[run.bolts.length - 1];
    assert.ok(b.vx > 0 && b.layer === run.seat, "toward you, in its own water");
    assert.ok(run.events.some((e) => e.kind === "parried"));
  });

  it("a duelist raises its guard on a clock, with a tell first", () => {
    const run = startRun(19);
    for (const k of run.court) feed(k, cellFor("222"));
    crown(run);
    run.layer = 1;
    step(run, IDLE, 1 / 60);
    let raised = -1;
    for (let i = 0; i < 60 * (GUARD_EVERY + 1) && raised < 0; i++) {
      step(run, IDLE, 1 / 60);
      if (run.events.some((e) => e.kind === "guard-up")) raised = i;
      run.events.length = 0;
    }
    assert.ok(raised >= 0, "the guard comes up");
    assert.ok((run.throne.guard?.warn ?? 0) > 0 && (run.throne.guard?.warn ?? 0) <= GUARD_WARN, "rising first");
  });
});

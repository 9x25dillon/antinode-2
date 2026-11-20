// test/super.test.ts — cross-plane super structures: Pillars, Waveguides, Acoustic Walls.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  type Entity, type Input, latticePitch, placeCell, startRun, step, supersOf,
} from "../game/run.js";
import { cellFor } from "../game/lattice.js";
import { TRANSIT_TIME, rise } from "../game/vesicle.js";
import { FLING_SPEED } from "../game/fling.js";
import { PILLAR_PULSE_EVERY, WAVEGUIDE_SPEED_MULT } from "../game/super.js";
import { restore, serialise, snapshot } from "../game/save.js";

const IDLE: Input = { move: { x: 0, y: 0 }, grip: false, dash: false };

function placeAt(run: ReturnType<typeof startRun>, x: number, y: number, layer: number, hm = "222"): string {
  run.layer = layer;
  run.you.x = x;
  run.you.y = y;
  run.cells.push(cellFor(hm));
  return placeCell(run, run.cells.length - 1);
}

describe("cross-plane super structures", () => {
  it("allows stacking crystals on different planes while still blocking same-plane overlap", () => {
    const run = startRun(11);
    const pitch = latticePitch(run);
    const x = run.bounds.x + pitch * 3;
    const y = run.bounds.y + pitch * 3;

    assert.equal(placeAt(run, x, y, 0), "placed");
    assert.equal(placeAt(run, x, y, 0), "occupied", "same plane still rejects overlap");
    assert.equal(placeAt(run, x, y, 1), "placed", "different plane stacks cleanly");

    const net = supersOf(run);
    assert.equal(net.pillars.length, 1);
    assert.deepEqual(net.pillars[0].layers, [0, 1]);
    assert.equal(net.pillars[0].monolith, false);
    assert.ok(run.events.some((e) => e.kind === "pillar" && e.layers === 2 && !e.monolith));

    // Stack a 3rd plane -> full-height Monolith
    assert.equal(placeAt(run, x, y, 2), "placed");
    const full = supersOf(run);
    assert.equal(full.pillars.length, 1);
    assert.equal(full.pillars[0].monolith, true);
    assert.ok(run.events.some((e) => e.kind === "pillar" && e.layers === 3 && e.monolith));
    // Every cell in the pillar serves all stacked planes
    for (const c of full.pillars[0].cells) {
      assert.deepEqual(c.serves, [0, 1, 2]);
    }
  });

  it("Pillar makes plane hops free and twice as fast", () => {
    const run = startRun(12);
    const pitch = latticePitch(run);
    const x = run.bounds.x + pitch * 3;
    const y = run.bounds.y + pitch * 3;
    placeAt(run, x, y, 0);
    placeAt(run, x, y, 1);

    run.layer = 0;
    run.you.x = x;
    run.you.y = y;
    const staminaBefore = run.wave.stamina;
    assert.equal(rise(run, 1), "rising");
    assert.equal(run.wave.stamina, staminaBefore, "pillar hop costs 0 stamina");
    assert.equal(run.transit?.fast, true);

    // Lands in half the normal transit time
    step(run, IDLE, TRANSIT_TIME * 0.55);
    assert.equal(run.transit, null);
    assert.equal(run.layer, 1);
  });

  it("Waveguide accelerates shots and spawns cross-plane echo shots", () => {
    const run = startRun(13);
    const pitch = latticePitch(run);
    const x1 = run.bounds.x + pitch * 3;
    const y1 = run.bounds.y + pitch * 3;
    const x2 = x1 + pitch * 2;
    const y2 = y1;

    placeAt(run, x1, y1, 0);
    placeAt(run, x1, y1, 1);
    placeAt(run, x2, y2, 0);
    placeAt(run, x2, y2, 1);

    const net = supersOf(run);
    assert.equal(net.pillars.length, 2);
    assert.equal(net.spans.length, 1);
    assert.equal(net.spans[0].wall, false, "two 2-plane pillars form a waveguide, not yet a wall");
    assert.ok(run.events.some((e) => e.kind === "waveguide" && !e.wall));

    // Fire a shot right through the midpoint of the waveguide on plane 0
    const mx = (x1 + x2) / 2;
    run.shots.push({
      id: run.nextId++,
      x: mx, y: y1,
      vx: FLING_SPEED, vy: 0,
      life: 1.0, layer: 0, parts: ["dimer"], radius: 6e-6,
    });
    run.events = [];
    step(run, IDLE, 0.016);

    const boosted = run.shots.filter((s) => s.boosted);
    assert.equal(boosted.length, 2, "original shot + 1 echo shot on plane 1");
    assert.ok(boosted.some((s) => s.layer === 0));
    assert.ok(boosted.some((s) => s.layer === 1));
    assert.ok(boosted[0].vx > FLING_SPEED * (WAVEGUIDE_SPEED_MULT - 0.15));
    assert.ok(run.events.some((e) => e.kind === "waveguide-shot" && e.echoes === 1));
  });

  it("Acoustic Wall shatters king volley bolts and pins/repels hunters", () => {
    const run = startRun(14);
    const pitch = latticePitch(run);
    const x1 = run.bounds.x + pitch * 3;
    const y1 = run.bounds.y + pitch * 3;
    const x2 = x1 + pitch * 2;
    const y2 = y1;

    // Two 3-plane Monoliths raise an Acoustic Wall between them
    for (const l of [0, 1, 2]) {
      placeAt(run, x1, y1, l);
      placeAt(run, x2, y2, l);
    }
    const net = supersOf(run);
    assert.equal(net.spans.length, 1);
    assert.equal(net.spans[0].wall, true);

    const sp = net.spans[0];
    const mx = (sp.x1 + sp.x2) / 2;
    const my = (sp.y1 + sp.y2) / 2;
    // Add a king bolt hitting the wall
    run.bolts.push({ x: mx, y: my, vx: 0, vy: 100e-6, life: 2, born: run.t });
    // Add a hunter right on the wall on plane 1
    const hunter: Entity = {
      id: run.nextId++, faction: "beast", species: "mote",
      x: mx, y: my + 5e-6, ang: 0, layer: 1,
      parts: ["mote"], held: 0, dwell: 0, partner: -1, spin: 0,
      pinned: 0, wind: 0.4, strike: 0, sx: 0, sy: 0, cool: 0, flash: 0,
      trail: [],
    };
    run.entities.push(hunter);
    run.events = [];

    step(run, IDLE, 0.016);

    assert.equal(run.bolts.length, 0, "king volley bolt shattered by Acoustic Wall");
    assert.ok(run.events.some((e) => e.kind === "wall-block" && e.what === "bolt"));
    assert.ok(run.events.some((e) => e.kind === "wall-block" && e.what === "beast"));
    // Either the mote was pinned & dissolved or shoved back with pinned > 0
    if (run.entities.includes(hunter)) {
      assert.ok((hunter.pinned ?? 0) > 0);
      assert.ok(Math.abs(hunter.y - my) > 20e-6);
    }
  });

  it("Monolith emits periodic pinning pulse and survives save/load round-trip", () => {
    const run = startRun(15);
    const pitch = latticePitch(run);
    const x = run.bounds.x + pitch * 3;
    const y = run.bounds.y + pitch * 3;
    for (const l of [0, 1, 2]) placeAt(run, x, y, l);

    // Save and restore: super structures are derived cleanly with zero schema change
    const raw = serialise(snapshot(run, { build: "test", savedAt: "2026-11-19T00:00:00Z" }));
    const { run: restored } = restore(raw);
    const net = supersOf(restored);
    assert.equal(net.pillars.length, 1);
    assert.equal(net.pillars[0].monolith, true);

    // Step across a pulse boundary
    restored.t = PILLAR_PULSE_EVERY - 0.01;
    restored.events = [];
    step(restored, IDLE, 0.05);
    assert.ok(restored.events.some((e) => e.kind === "pillar-pulse"));
  });
});

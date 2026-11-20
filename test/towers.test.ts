// test/towers.test.ts — crystal defense towers across all 11 chiral point groups.

import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { BUILDABLE, cellFor } from "../game/lattice.js";
import { towerSpec } from "../game/towers.js";
import { type Entity, type Input, latticePitch, placeCell, startRun, step } from "../game/run.js";

const IDLE: Input = { move: { x: 0, y: 0 }, grip: false, dash: false };

function makeBeast(run: ReturnType<typeof startRun>, species: string, x: number, y: number, layer = 0): Entity {
  return {
    id: run.nextId++, faction: "beast", species,
    x, y, ang: 0, layer,
    parts: [species], held: 0, dwell: 0, partner: -1, spin: 0,
    pinned: 0, wind: 0.4, strike: 0, sx: 0, sy: 0, cool: 0, flash: 0,
    trail: [],
  };
}

function placeTower(run: ReturnType<typeof startRun>, hm: string, x: number, y: number, layer = 0): void {
  run.layer = layer;
  run.you.x = x;
  run.you.y = y;
  run.cells.push(cellFor(hm));
  assert.equal(placeCell(run, run.cells.length - 1), "placed");
}

describe("crystal defense towers", () => {
  it("classifies all 11 chiral point groups from crystallographic properties", () => {
    assert.equal(BUILDABLE.length, 11);
    for (const hm of ["1", "2", "3", "4", "6"]) {
      assert.equal(towerSpec(hm).role, "lance", `${hm} is polar -> lance`);
    }
    for (const hm of ["222", "32", "422", "622"]) {
      assert.equal(towerSpec(hm).role, "snare", `${hm} is dihedral -> snare`);
    }
    assert.equal(towerSpec("23").role, "pulse", "23 is cubic piezo -> pulse");
    assert.equal(towerSpec("432").role, "bastion", "432 is non-piezo -> bastion");
    // Higher piezoelectric freedom fires faster (1 has 18 components vs 6 has 4)
    assert.ok(towerSpec("1").cadence < towerSpec("6").cadence);
  });

  it("polar Lance turret fires pinning beam at nearby hunter", () => {
    const run = startRun(21);
    const pitch = latticePitch(run);
    placeTower(run, "1", run.bounds.x + pitch * 3, run.bounds.y + pitch * 3, 0);
    const s = run.structures[0];
    const beast = makeBeast(run, "faceter", s.x + 60e-6, s.y, 0);
    run.entities.push(beast);
    run.events = [];

    // Step across at least one full cadence
    for (let i = 0; i < 60; i++) step(run, IDLE, 0.02);
    assert.ok(run.events.some((e) => e.kind === "tower-beam"), "lance fired a beam");
    assert.ok(!run.entities.includes(beast) || (beast.pinned ?? 0) > 0, "hunter pinned or dissolved");
  });

  it("dihedral Snare continuously pins hunters inside its zone and respects ceasefire", () => {
    const run = startRun(22);
    const pitch = latticePitch(run);
    placeTower(run, "622", run.bounds.x + pitch * 3, run.bounds.y + pitch * 3, 0);
    const s = run.structures[0];
    const beast = makeBeast(run, "faceter", s.x + 30e-6, s.y, 0);
    run.entities.push(beast);

    // Ceasefire (taming) holds fire
    step(run, { ...IDLE, tame: true }, 0.2);
    assert.equal(beast.pinned ?? 0, 0, "snare respects bond ceasefire");

    // Normal step pins continuously
    step(run, IDLE, 0.5);
    assert.ok((beast.pinned ?? 0) > 0.2, "snare pins hunter inside its aura");
  });

  it("23 Pulse tower shoves and pins nearby hunters", () => {
    const run = startRun(23);
    const pitch = latticePitch(run);
    placeTower(run, "23", run.bounds.x + pitch * 3, run.bounds.y + pitch * 3, 0);
    const s = run.structures[0];
    const beast = makeBeast(run, "faceter", s.x + 40e-6, s.y, 0);
    run.entities.push(beast);
    run.events = [];

    for (let i = 0; i < 100; i++) step(run, IDLE, 0.02);
    assert.ok(run.events.some((e) => e.kind === "tower-pulse" && e.caught >= 1));
  });

  it("432 Anchor Bastion deflects king volley bolts and bounces hunters", () => {
    const run = startRun(24);
    const pitch = latticePitch(run);
    placeTower(run, "432", run.bounds.x + pitch * 3, run.bounds.y + pitch * 3, 0);
    const s = run.structures[0];
    run.bolts.push({ x: s.x + 20e-6, y: s.y, vx: -50e-6, vy: 0, life: 2, born: run.t });
    const beast = makeBeast(run, "faceter", s.x + 30e-6, s.y, 0);
    run.entities.push(beast);
    run.events = [];

    step(run, IDLE, 0.016);
    assert.equal(run.bolts.length, 0, "432 bastion shattered the incoming king bolt");
    assert.ok(run.events.some((e) => e.kind === "tower-block" && e.what === "bolt"));
    assert.ok(run.events.some((e) => e.kind === "tower-block" && e.what === "beast"));
    assert.ok(beast.x > s.x + 55e-6, "hunter bounced outward");
  });
});

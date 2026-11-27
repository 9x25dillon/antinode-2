// test/mem0ry.test.ts — MeM0_ rY: the maths as maths, then the field in a run.

import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  GOLDEN, PCI_STAR, branchingRatio, burst, calm, coherentAmplitude, complexity, complexityGate,
  continueCost, criticality, decoherence, diffuse, drift, efficiency, fieldBound, kuramoto,
  lockedOrder, lz76, meanLength, newGrid, observe, optimism, order, phiProxy, reductionTime,
  screening, stepTubes, workspaceStep,
} from "../src/mem0ry.js";
import {
  type Ev, type Input, type Run, ARENA_H, ARENA_W, START, maxIntegrity, newBeast, startRun, step, suspension,
} from "../game/run.js";
import {
  CONTINUE_BASE, ETA_MAX, NX, NY, V_G, V_S, F_C0, F_R, cellOf, holdScale, nextCost, remember,
} from "../game/mem0ry.js";
import type { Assembly } from "../game/protein.js";
import { rng } from "../game/wave.js";
import { migrate, restore, serialise, snapshot, SAVE_VERSION } from "../game/save.js";

const DT = 1 / 60;
const IDLE: Input = { move: { x: 0, y: 0 }, grip: false, dash: false };
const GRIP: Input = { move: { x: 0, y: 0 }, grip: true, dash: false };
const CENTRE = { x: START.x + ARENA_W / 2, y: START.y + ARENA_H / 2 };

function quiet(seed = 1): Run {
  const run = startRun(seed);
  run.entities = [];
  run.world.calm = 1e9;
  run.delivered = suspension(run);
  run.arriving = -1e9;
  run.you.x = CENTRE.x;
  run.you.y = CENTRE.y;
  return run;
}

function play(run: Run, input: Input, seconds: number, seen: Ev[] = []): Ev[] {
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    step(run, input, DT);
    seen.push(...run.events);
    run.events.length = 0;
  }
  return seen;
}

// ── the field ───────────────────────────────────────────────────────────────

test("the field diffuses without losing anything through its walls", () => {
  const g = newGrid(10, 8);
  g.v[3 * 10 + 4] = 100;
  for (let i = 0; i < 600; i++) diffuse(g, 0.8, Infinity, [], DT);
  const total = g.v.reduce((a, b) => a + b, 0);
  assert.ok(Math.abs(total - 100) < 1e-9, `no-flux walls keep it all (${total})`);
  assert.ok(g.v[0] > 0, "and it reaches the corner");
});

test("the field fades without a source and settles under one, never past tau * S", () => {
  const g = newGrid(6, 6);
  g.v.fill(5);
  for (let i = 0; i < 60 * 30; i++) diffuse(g, 0.8, 6, [], DT);
  assert.ok(Math.max(...g.v) < 5 * Math.exp(-29 / 6), "it is not a free permanent buff");

  const h = newGrid(6, 6);
  const src = new Array(36).fill(0.5);
  for (let i = 0; i < 60 * 60; i++) diffuse(h, 0.8, 6, src, DT);
  for (const v of h.v) assert.ok(v <= fieldBound(6, 0.5) + 1e-9 && v > 2.9, `steady near tau*S: ${v}`);
  assert.ok(Math.abs(screening(0.8, 6) - Math.sqrt(4.8)) < 1e-12);
});

// ── microtubules and Orch-OR ────────────────────────────────────────────────

test("dynamic instability: bounded when catastrophes win, and the mean length is Dogterom–Leibler's", () => {
  assert.ok(drift(V_G, V_S, F_C0, F_R) < 0);
  assert.ok(drift(1, 1, 0.01, 0.5) > 0, "and unbounded when growth wins");
  assert.equal(meanLength(1, 1, 0.01, 0.5), Infinity);
  const want = meanLength(V_G, V_S, F_C0, F_R);
  assert.ok(Math.abs(want - 40) < 1e-9);

  const draw = rng(9);
  const tubes = Array.from({ length: 200 }, () => ({ L: 20, growing: true }));
  let sum = 0, n = 0;
  for (let i = 0; i < 60 * 600; i++) {
    stepTubes(tubes, V_G, V_S, F_C0, F_R, DT, draw);
    if (i > 60 * 200 && i % 60 === 0) { for (const t of tubes) sum += t.L; n += tubes.length; }
  }
  // Lengths floor at zero and renucleate, which the formula ignores, so allow some slack.
  assert.ok(Math.abs(sum / n - want) / want < 0.2, `simulated mean ${sum / n} vs ${want}`);
});

test("warm water decoheres faster, and a bigger coherent mass collapses sooner", () => {
  assert.ok(decoherence(0.05, 45) > 7 * decoherence(0.05, 25));
  assert.equal(decoherence(0.05, 25, 8), 0.05 + 8);
  assert.ok(reductionTime(400, 200) < reductionTime(400, 100));
  assert.equal(reductionTime(400, 0), Infinity);
});

// ── synchrony ───────────────────────────────────────────────────────────────

test("Kuramoto: identical oscillators lock, and a Lorentzian crowd locks only past K_c = 2 gamma", () => {
  const same = [0.1, 2, 4, 5.5];
  for (let i = 0; i < 60 * 20; i++) kuramoto(same, [1, 1, 1, 1], 1, DT);
  assert.ok(order(same).r > 0.999);
  assert.ok(Math.abs(coherentAmplitude(same) - 4) < 1e-2, "locked: the amplitude is N");

  const draw = rng(3);
  const N = 400, gamma = 0.3;
  const omega = Array.from({ length: N }, () => gamma * Math.tan(Math.PI * (draw() - 0.5)));
  const run = (K: number) => {
    const th = Array.from({ length: N }, () => draw() * 2 * Math.PI);
    let r = 0;
    for (let i = 0; i < 60 * 60; i++) { const o = kuramoto(th, omega, K, DT); if (i > 60 * 40) r += o.r; }
    return r / (60 * 20 - 1);
  };
  assert.ok(run(0.3) < 0.2, "below K_c it stays incoherent");
  const above = run(1.5);
  assert.ok(Math.abs(above - lockedOrder(1.5, gamma)) < 0.12, `above K_c: ${above} vs ${lockedOrder(1.5, gamma)}`);
});

// ── the workspace ───────────────────────────────────────────────────────────

test("the workspace ignites on strong input, tires, and ignites again", () => {
  const ws = { w: 0, a: 0 };
  let ignitions = 0, peak = 0;
  for (let i = 0; i < 60 * 30; i++) { if (workspaceStep(ws, 0.6, DT)) ignitions++; peak = Math.max(peak, ws.w); }
  assert.ok(peak > 0.9, "all-or-none");
  assert.ok(ignitions >= 2, `adaptation makes discrete ignitions (${ignitions})`);
  const off = { w: 0, a: 0 };
  for (let i = 0; i < 60 * 30; i++) assert.equal(workspaceStep(off, 0.3, DT), false, "half-synced is not enough");
});

test("a burst needs intent and the world together, and nothing under the anaesthetic", () => {
  assert.ok(burst(1, 1, 1) > 0.98);
  assert.ok(burst(1, 0, 1) < 0.01 && burst(0, 1, 1) < 0.01);
  assert.equal(burst(1, 1, 0), 0);
});

// ── criticality and complexity ──────────────────────────────────────────────

test("the edge of chaos pays best", () => {
  assert.equal(criticality(1), 1);
  assert.ok(criticality(0.6) < 0.2 && criticality(1.4) < 0.5);
  assert.equal(criticality(0), 0);
  assert.equal(branchingRatio([2, 2, 2, 0, 4, 2]), (2 + 2 + 0 + 2) / (2 + 2 + 2 + 4));
  assert.equal(branchingRatio([0, 0]), 1);
});

test("LZ76 counts Kaspar & Schuster's example, and spam scores under PCI*", () => {
  const ks = "0001101001000101".split("").map(Number);
  assert.equal(lz76(ks), 6);
  const draw = rng(5);
  const varied = Array.from({ length: 96 }, () => Math.floor(draw() * 9));
  const spam = new Array(96).fill(6);
  assert.ok(complexity(varied, 9) > 0.8);
  assert.ok(complexity(spam, 9) < 0.15);
  assert.ok(complexityGate(complexity(spam, 9)) < 0.05 && complexityGate(complexity(varied, 9)) > 0.99);
  assert.ok(Math.abs(complexityGate(PCI_STAR) - 0.5) < 1e-12);
});

// ── integration ─────────────────────────────────────────────────────────────

test("Phi' is zero when a cut is free and grows with integration", () => {
  const spread = [0, 1.1, 2.2, 3.3];
  const apart = [{ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, { x: 9, y: 0, z: 0 }, { x: 10, y: 0, z: 0 }];
  assert.equal(phiProxy(apart, spread, 2), 0, "two pieces: a free cut");
  const line = [0, 1, 2, 3].map((x) => ({ x, y: 0, z: 0 }));
  const clump = [0, 1, 2, 3].map((x) => ({ x: x * 0.1, y: 0, z: 0 }));
  assert.ok(phiProxy(clump, spread, 2) > phiProxy(line, spread, 1.5), "complete beats a chain");
  assert.ok(phiProxy(clump, spread, 2) > phiProxy(clump, [0, 0, 0, 0], 2), "differentiated beats uniform");
});

// ── prediction ──────────────────────────────────────────────────────────────

test("a steady world stops surprising you; a changed one surprises you again", () => {
  const b = { mu: 0, pi: 1, F: 0.5 };
  for (let i = 0; i < 200; i++) observe(b, 1);
  assert.ok(Math.abs(b.mu - 1) < 0.05);
  const settled = calm(b.F);
  observe(b, 4);
  assert.ok(calm(b.F) < settled);
});

// ── spending ────────────────────────────────────────────────────────────────

test("efficiency saturates, optimism is bounded, and continues cost the golden ratio", () => {
  assert.ok(efficiency(1e9, ETA_MAX) < ETA_MAX);
  assert.equal(efficiency(0), 0);
  assert.ok(optimism(1e9) <= 1 && optimism(0) === 0);
  assert.equal(continueCost(0), 40);
  assert.ok(Math.abs(continueCost(3) / continueCost(2) - GOLDEN) < 1e-12);
});

// ── in a run ────────────────────────────────────────────────────────────────

test("a run is born with an empty field on every plane", () => {
  const run = startRun(4);
  assert.equal(run.mem0ry.planes.length, Math.max(1, run.world.mode));
  for (const g of run.mem0ry.planes) {
    assert.equal(g.v.length, NX * NY);
    assert.ok(g.v.every((v) => v === 0));
  }
  assert.equal(run.mem0ry.reserve, 0);
});

test("idling in empty water makes no field", () => {
  const run = quiet(2);
  play(run, IDLE, 10);
  // Intent and world are both near zero, so their coincidence is a rounding error.
  assert.ok(run.mem0ry.planes.every((g) => g.v.every((v) => v < 1e-3)));
  assert.ok(run.mem0ry.eta < 1e-3);
  assert.equal(run.mem0ry.ignitions, 0);
});

test("a strong field makes your grip cheaper and your hold quicker", () => {
  const plain = quiet(6);
  const lit = quiet(6);
  // Stand in a field without anything else changing.
  const cell = cellOf(lit.you.x, lit.you.y);
  play(plain, GRIP, 0.5);
  lit.mem0ry.planes[0].v[cell] = 50;
  lit.mem0ry.eta = 0.55;
  const s0 = lit.wave.stamina;
  step(lit, GRIP, DT);
  const spentLit = s0 - lit.wave.stamina;
  const p0 = plain.wave.stamina;
  step(plain, GRIP, DT);
  const spentPlain = p0 - plain.wave.stamina;
  assert.ok(spentPlain > 0, "gripping costs something");
  assert.ok(spentLit < spentPlain * 0.6, `rebated: ${spentLit} vs ${spentPlain}`);
  assert.ok(holdScale(lit) < 1);
  assert.ok(lit.mem0ry.eta > 0.4, "the field under you is what eta reads");
});

test("the microtubules start at PROTEIN and their collapses are moments", () => {
  const run = quiet(8);
  run.epoch = 2;
  const seen = play(run, IDLE, 20);
  assert.ok(run.mem0ry.tubes.length >= 2);
  const moments = seen.filter((e) => e.kind === "moment");
  assert.ok(moments.length >= 2, `objective reductions happened (${moments.length})`);
  assert.ok(run.mem0ry.planes[0].v.some((v) => v > 0), "and each one left field behind");

  const before = quiet(8);
  play(before, IDLE, 20);
  assert.equal(before.mem0ry.tubes.length, 0, "no tubes below the PROTEIN rung");
});

function shell(run: Run, fold: number, dx: number): Assembly {
  return {
    id: run.nextId++, kind: "shell" as Assembly["kind"], group: "23", fold, n: fold === 3 ? 4 : fold === 4 ? 6 : 12,
    x: CENTRE.x + dx, y: CENTRE.y, layer: 0, folding: 1, held: 0, done: true, cool: 1e9, made: 0, spin: 0,
  };
}

test("finished shells fall into step once the field feeds their coupling", () => {
  const run = quiet(11);
  run.assemblies = [shell(run, 3, -60e-6), shell(run, 4, 0), shell(run, 3, 60e-6)];
  for (const a of run.assemblies) run.mem0ry.planes[0].v[cellOf(a.x, a.y)] = 2;
  // Keep the coupling fed while they find each other.
  let seen: Ev[] = [];
  for (let i = 0; i < 20; i++) {
    for (const a of run.assemblies) run.mem0ry.planes[0].v[cellOf(a.x, a.y)] = Math.max(2, run.mem0ry.planes[0].v[cellOf(a.x, a.y)]);
    seen = play(run, IDLE, 1, seen);
  }
  assert.equal(run.mem0ry.shells.length, 3);
  assert.ok(run.mem0ry.K > 1, `K ${run.mem0ry.K}`);
  assert.ok(run.mem0ry.r > 0.9, `locked: r = ${run.mem0ry.r}`);
  assert.ok(seen.some((e) => e.kind === "sync"));
  assert.ok(run.mem0ry.phi > 0, "three shells within reach are integrated");
});

function mobbed(seed: number, reserve: number): { run: Run; seen: Ev[] } {
  const run = quiet(seed);
  run.integrity = 1;
  run.mem0ry.reserve = reserve;
  const seen: Ev[] = [];
  for (let i = 0; i < 60 * 30 && run.phase !== "dead"; i++) {
    if (run.entities.filter((e) => e.faction === "beast").length < 6) {
      const table = run.world.wildlife;
      run.entities.push(newBeast(run, table[i % table.length], { x: run.you.x + 20e-6, y: run.you.y }));
    }
    step(run, IDLE, DT);
    seen.push(...run.events);
    run.events.length = 0;
    if (seen.some((e) => e.kind === "remembered")) break;
  }
  return { run, seen };
}

test("with nothing in reserve the run ends; with enough, the wave remembers itself", () => {
  const poor = mobbed(13, 0);
  assert.equal(poor.run.phase, "dead");

  const rich = mobbed(13, 100);
  const back = rich.seen.find((e) => e.kind === "remembered");
  assert.ok(back, "the reserve paid");
  assert.notEqual(rich.run.phase, "dead");
  assert.equal(rich.run.integrity, maxIntegrity(rich.run));
  assert.equal(rich.run.mem0ry.continues, 1);
  assert.ok(Math.abs(rich.run.mem0ry.reserve - (100 - CONTINUE_BASE)) < 1, "it cost the base");
  assert.ok(Math.abs(nextCost(rich.run) - CONTINUE_BASE * GOLDEN) < 1e-9, "and the next costs phi times more");
});

test("remember refuses when the reserve is short", () => {
  const run = quiet(1);
  run.mem0ry.reserve = CONTINUE_BASE - 1;
  assert.equal(remember(run), false);
  assert.equal(run.mem0ry.continues, 0);
});

// ── saving ──────────────────────────────────────────────────────────────────

const STAMP = { build: "test", savedAt: "2026-11-27T00:00:00Z" };

test("the field, its reserve and its random stream survive a save exactly", () => {
  const run = quiet(21);
  run.epoch = 2;
  play(run, GRIP, 6);
  run.mem0ry.reserve = 33.5;
  const back = restore(serialise(snapshot(run, STAMP))).run;
  assert.deepEqual(back.mem0ry, run.mem0ry);
  play(run, IDLE, 3);
  play(back, IDLE, 3);
  assert.deepEqual(back.mem0ry, run.mem0ry, "and it plays on identically");
});

test("a version-5 save migrates to an empty field", () => {
  const run = quiet(22);
  const file = JSON.parse(serialise(snapshot(run, STAMP)));
  file.version = 5;
  delete file.run.mem0ry;
  const up = migrate(file);
  assert.equal(up.version, SAVE_VERSION);
  const back = restore(up).run;
  assert.equal(back.mem0ry.reserve, 0);
  assert.equal(back.mem0ry.planes.length, Math.max(1, back.world.mode));
});

test("a save whose field is the wrong size is refused", () => {
  const run = quiet(23);
  const file = JSON.parse(serialise(snapshot(run, STAMP)));
  file.run.mem0ry.planes[0].v.pop();
  assert.throws(() => restore(file), /mem0ry\.planes\[0\] is the wrong size/);
});

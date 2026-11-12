// test/protein.test.ts — the ladder, played: chain, fold, shell, life.

import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  type Input, type Run, ARENA_W, ARENA_H, START, enterWorld, newBeast, startRun, step, suspension,
} from "../game/run.js";
import {
  type Assembly, FOLD_TIME, MAX_CHAIN, REPLICATE_TIME, RUNGS, addToChain, proteinStep, releaseChain, unstring,
} from "../game/protein.js";
import { flyShots } from "../game/fling.js";
import { cellFor } from "../game/lattice.js";
import { SHELLS } from "../src/platonic.js";
import { restore, serialise, snapshot, migrate, SAVE_VERSION } from "../game/save.js";

const DT = 1 / 60;
const CENTRE = { x: START.x + ARENA_W / 2, y: START.y + ARENA_H / 2 };
const IDLE: Input = { move: { x: 0, y: 0 }, grip: false, dash: false };
const GRIP: Input = { move: { x: 0, y: 0 }, grip: true, dash: false };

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

/** Close your hand over (x, y), as a gripping player whose trap is there. */
function hold(run: Run, x: number, y: number): void {
  run.you.grip = 1;
  run.aim.x = x;
  run.aim.y = y;
}

function rack(run: Run, hm: string, n: number): void {
  for (let i = 0; i < n; i++) run.cells.push(cellFor(hm));
}

function piece(run: Run, kind: Assembly["kind"], fold: number, n: number, x: number, y: number, group = "2"): Assembly {
  const a: Assembly = {
    id: run.nextId++, kind, group, fold, n, x, y, layer: run.layer,
    folding: kind === "chain" ? 0 : 1, held: 0, done: false, cool: 0, made: 0, spin: 0,
  };
  run.assemblies.push(a);
  return a;
}

// ── stringing ───────────────────────────────────────────────────────────────

test("a chain is identical cells, strung one at a time from the rack", () => {
  const run = quiet();
  rack(run, "2", 3);
  rack(run, "3", 1);
  assert.equal(addToChain(run, 0), "added");
  assert.equal(addToChain(run, 0), "added");
  assert.deepEqual(run.chain, { group: "2", k: 2 });
  assert.equal(run.cells.length, 2);
  assert.equal(addToChain(run, 1), "mismatch", "a 3 on a chain of 2s");
  assert.equal(run.cells.length, 2, "and the refused cell stays in the rack");
  assert.equal(unstring(run), 2);
  assert.equal(run.cells.length, 4);
});

test("a chain has a longest, and one cell is not one", () => {
  const run = quiet();
  rack(run, "2", MAX_CHAIN + 1);
  assert.equal(addToChain(run, 0), "added");
  assert.equal(releaseChain(run), "short");
  for (let i = 1; i < MAX_CHAIN; i++) addToChain(run, 0);
  assert.equal(addToChain(run, 0), "full");
  assert.equal(releaseChain(run), "released");
  assert.equal(run.assemblies.length, 1);
  assert.equal(run.assemblies[0].fold, MAX_CHAIN);
  assert.equal(run.epoch >= 2, true, "PROTEIN");
});

// ── folding ─────────────────────────────────────────────────────────────────

test("a chain folds into a ring only while your grip holds it, and drifts open when not", () => {
  const run = quiet();
  rack(run, "2", 5);
  for (let i = 0; i < 5; i++) addToChain(run, 0);
  for (let i = 0; i < 10; i++) step(run, IDLE, DT);   // let the trap settle where you are
  releaseChain(run);
  const a = run.assemblies[0];
  for (let i = 0; i < 30; i++) step(run, IDLE, DT);
  assert.equal(a.folding, 0, "an open hand folds nothing");
  let folded = false;
  for (let i = 0; i < Math.ceil((FOLD_TIME * 2) / DT) && !folded; i++) {
    step(run, GRIP, DT);
    folded = run.events.some((e) => e.kind === "folded");
    run.events.length = 0;
  }
  assert.ok(folded, "held, it folds");
  assert.equal(a.kind, "ring");
  assert.equal(run.epoch, 3, "FOLD");
});

// ── shells ──────────────────────────────────────────────────────────────────

test("rings bind only in your hand, and only to their own kind", () => {
  const run = quiet();
  piece(run, "ring", 3, 1, CENTRE.x, CENTRE.y);
  piece(run, "ring", 3, 1, CENTRE.x + 10e-6, CENTRE.y);
  run.you.grip = 0;
  proteinStep(run, DT);
  assert.equal(run.assemblies.length, 2, "nobody brought them together");
  hold(run, CENTRE.x, CENTRE.y);
  proteinStep(run, DT);
  assert.equal(run.assemblies.length, 1);
  assert.equal(run.assemblies[0].n, 2);
  assert.equal(run.assemblies[0].kind, "shell");

  const run2 = quiet();
  piece(run2, "ring", 3, 1, CENTRE.x, CENTRE.y);
  piece(run2, "ring", 4, 1, CENTRE.x + 10e-6, CENTRE.y);
  hold(run2, CENTRE.x, CENTRE.y);
  proteinStep(run2, DT);
  assert.equal(run2.assemblies.length, 2, "a trimer and a tetramer do not make a corner");
});

test("hexamers tile flat: they never close a shell, and the game says why", () => {
  const run = quiet();
  piece(run, "ring", 6, 1, CENTRE.x, CENTRE.y);
  piece(run, "ring", 6, 1, CENTRE.x + 10e-6, CENTRE.y);
  hold(run, CENTRE.x, CENTRE.y);
  proteinStep(run, DT);
  assert.equal(run.assemblies.length, 2);
  const why = run.events.find((e) => e.kind === "refuse");
  assert.ok(why && why.kind === "refuse" && /TWELVE PENTAMERS/.test(why.text));
});

for (const [fold, shell, rung] of [[3, "T", 4], [4, "O", 4], [5, "I", 5]] as const) {
  test(`${SHELLS[shell].capsomers} rings of ${fold} close the ${SHELLS[shell].solid}, of ${SHELLS[shell].order} cells`, () => {
    const run = quiet();
    const need = SHELLS[shell].capsomers;
    const core = piece(run, "ring", fold, 1, CENTRE.x, CENTRE.y);
    for (let i = 1; i < need; i++) {
      hold(run, core.x, core.y);
      piece(run, "ring", fold, 1, core.x + 8e-6, core.y);
      proteinStep(run, DT);
    }
    assert.equal(run.assemblies.length, 1);
    const s = run.assemblies[0];
    assert.equal(s.n, need);
    assert.equal(s.done, true);
    assert.equal(s.fold * s.n, SHELLS[shell].order);
    assert.ok(run.events.some((e) => e.kind === "shell" && e.shell === shell));
    assert.equal(run.epoch, rung, RUNGS[rung]);
    // and one more is too many
    piece(run, "ring", fold, 1, s.x + 8e-6, s.y);
    hold(run, s.x, s.y);
    proteinStep(run, DT);
    assert.equal(s.n, need, "a closed shell takes no more");
  });
}

test("a finished shell sings at hunters on its plane", () => {
  const run = quiet();
  const s = piece(run, "shell", 4, 6, CENTRE.x, CENTRE.y);
  s.done = true;
  const h = newBeast(run, "husk", { x: CENTRE.x + 120e-6, y: CENTRE.y });
  run.entities.push(h);
  const other = newBeast(run, "husk", { x: CENTRE.x - 120e-6, y: CENTRE.y }, 2);
  run.entities.push(other);
  for (let i = 0; i < 60 * 4 && run.entities.includes(h); i++) {
    proteinStep(run, DT);
    flyShots(run, DT);
    h.x = CENTRE.x + 120e-6; h.y = CENTRE.y;
  }
  assert.ok(!run.entities.includes(h), "it took the hunter apart");
  assert.ok(run.entities.includes(other), "and left the one on another plane alone");
});

test("the capsid makes more of what it is made of: life", () => {
  const run = quiet();
  const s = piece(run, "shell", 5, 12, CENTRE.x, CENTRE.y, "622");
  s.done = true;
  const before = run.cells.length;
  for (let t = 0; t < REPLICATE_TIME + 0.1; t += 0.1) proteinStep(run, 0.1);
  assert.equal(run.cells.length, before + 1);
  assert.equal(run.cells[run.cells.length - 1].group.hm, "622");
  const cage = quiet();
  const o = piece(cage, "shell", 4, 6, CENTRE.x, CENTRE.y);
  o.done = true;
  for (let t = 0; t < REPLICATE_TIME * 2; t += 0.1) proteinStep(cage, 0.1);
  assert.equal(cage.cells.length, 0, "an octahedral cage is not alive");
});

test("a new world inherits what you folded", () => {
  const run = quiet();
  const s = piece(run, "shell", 3, 4, CENTRE.x, CENTRE.y);
  s.done = true;
  s.layer = 2;
  run.phase = "birth";
  run.world = { ...run.world, mode: 3 };
  enterWorld(run);
  assert.equal(run.phase, "settle");
  assert.equal(run.assemblies.length, 1, "life is the one thing a new world inherits whole");
  assert.equal(run.assemblies[0].done, true);
  const b = run.bounds;
  assert.ok(s.x >= b.x && s.x <= b.x + b.w && s.y >= b.y && s.y <= b.y + b.h, "inside the new water");
  assert.ok(s.layer >= 0 && s.layer < run.world.mode);
});

// ── saving ──────────────────────────────────────────────────────────────────

test("a run mid-fold saves and picks up exactly", () => {
  const run = quiet(5);
  rack(run, "222", 4);
  for (let i = 0; i < 4; i++) addToChain(run, 0);
  releaseChain(run);
  rack(run, "222", 2);
  addToChain(run, 0);
  for (let i = 0; i < 20; i++) step(run, GRIP, DT);
  const back = restore(serialise(snapshot(run, { build: "t", savedAt: "2026-11-11T00:00:00Z" }))).run;
  for (let i = 0; i < 40; i++) { step(run, GRIP, DT); step(back, GRIP, DT); }
  assert.deepEqual(back.assemblies, run.assemblies);
  assert.deepEqual(back.chain, run.chain);
  assert.equal(back.epoch, run.epoch);
});

test("a save from before the ladder loads, and lands on the right rung", () => {
  const run = quiet(6);
  rack(run, "2", 2);
  const file = snapshot(run, { build: "t", savedAt: "2026-11-11T00:00:00Z" }) as unknown as Record<string, unknown>;
  const old = JSON.parse(JSON.stringify(file));
  old.version = 1;
  delete old.run.assemblies; delete old.run.chain; delete old.run.epoch;
  const up = migrate(old);
  assert.equal(up.version, SAVE_VERSION);
  const back = restore(JSON.stringify(up)).run;
  assert.deepEqual(back.assemblies, []);
  assert.equal(back.chain, null);
  assert.equal(back.epoch, 1, "it had cells, so it had reached CRYSTAL");
});

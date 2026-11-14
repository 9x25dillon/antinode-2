// test/forms.test.ts — the body grows from what you do (game/forms.ts).

import { strict as assert } from "node:assert";
import { test } from "node:test";

import { FORM_LINE, FORM_NAME, PACE, formOf } from "../game/forms.js";
import { startRun } from "../game/run.js";
import { restore, serialise, snapshot } from "../game/save.js";

const none = { flung: 0, hits: 0, hops: 0, between: 0, built: 0, dives: 0, escapes: 0 };

test("a body that leans nowhere stays a strider", () => {
  assert.deepEqual(formOf(none), { form: "strider", tier: 0 });
  assert.deepEqual(formOf({ ...none, flung: PACE.lancer - 1 }), { form: "strider", tier: 0 });
});

test("each habit, at its pace, grows its own form, and grows it again at three times", () => {
  assert.deepEqual(formOf({ ...none, flung: PACE.lancer }), { form: "lancer", tier: 1 });
  assert.deepEqual(formOf({ ...none, hops: PACE.diver }), { form: "diver", tier: 1 });
  assert.deepEqual(formOf({ ...none, built: PACE.mason }), { form: "mason", tier: 1 });
  assert.deepEqual(formOf({ ...none, dives: 1, escapes: 1 }), { form: "phantom", tier: 1 });
  assert.deepEqual(formOf({ ...none, built: PACE.mason * 3 }), { form: "mason", tier: 2 });
});

test("the strongest habit wins, measured against its own pace", () => {
  // 80 throws is twice the lancer pace; 9 cells is one and a half masons.
  assert.equal(formOf({ ...none, flung: 80, built: 9 }).form, "lancer");
  assert.equal(formOf({ ...none, flung: 50, built: 9 }).form, "mason");
});

test("every form has a name and a line", () => {
  for (const f of ["strider", "lancer", "diver", "mason", "phantom"] as const) {
    assert.ok(FORM_NAME[f] && FORM_LINE[f]);
  }
});

test("a version-3 save gains the new habits at zero and keeps the old ones", () => {
  const run = startRun(3);
  run.habits.flung = 17;
  const file = JSON.parse(serialise(snapshot(run, { build: "test", savedAt: "2026-11-14T00:00:00Z" })));
  file.version = 3;
  delete file.run.habits.built; delete file.run.habits.dives; delete file.run.habits.escapes;
  const back = restore(JSON.stringify(file)).run;
  assert.deepEqual(back.habits, { ...none, flung: 17 });
});

// ── what a grown body is better at ─────────────────────────────────────────

import { NO_PERKS, PERK_TABLE, perks } from "../game/forms.js";
import { VESICLE_COST, rise } from "../game/vesicle.js";
import { buildMatter, stepMatter, OPEN, SOLID, COLS, ROWS, STRATA } from "../game/matter.js";
import { boundFrequency } from "../game/bound.js";

test("a strider has no perks; every grown form has one, and tier 2 goes further", () => {
  assert.deepEqual(perks(none), NO_PERKS);
  for (const [form, table] of Object.entries(PERK_TABLE)) {
    for (const [k, [t1, t2]] of Object.entries(table)) {
      assert.ok(t1 !== 1 && Math.abs(t2 - 1) > Math.abs(t1 - 1), `${form}.${k} does not grow`);
    }
  }
  assert.equal(perks({ ...none, flung: PACE.lancer }).shotSpeed, 1.25);
  assert.equal(perks({ ...none, flung: PACE.lancer * 3 }).shotSpeed, 1.5);
});

test("a diver's vesicle costs less stamina", () => {
  const cost = (habits: typeof none) => {
    const run = startRun(9);
    Object.assign(run.habits, habits);
    run.wave.stamina = 100;
    assert.equal(rise(run, 1), "rising");
    return 100 - run.wave.stamina;
  };
  assert.equal(cost(none), VESICLE_COST);
  assert.ok(Math.abs(cost({ ...none, hops: PACE.diver }) - VESICLE_COST * 0.7) < 1e-9);
});

test("a phantom leaks less inside the matter, and tunes faster", () => {
  const W = { rho: 998, c: 1483 }, P = 88e-6;
  const open = () => {
    const m = buildMatter(1, boundFrequency(P, W), W, P);
    m.wraiths = [];
    m.tiles = Array.from({ length: STRATA }, () => Array.from({ length: COLS * ROWS }, (_, i) => {
      const c = i % COLS, r = Math.floor(i / COLS);
      return c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1 ? SOLID : OPEN;
    }));
    m.x = 6.5; m.y = 4.5; m.coherence = 1;
    return m;
  };
  const a = open(), b = open();
  for (let i = 0; i < 30; i++) {
    stepMatter(a, { move: { x: 0, y: 0 }, tune: 1 }, 1 / 60);
    stepMatter(b, { move: { x: 0, y: 0 }, tune: 1, leak: 0.5, slew: 1.5 }, 1 / 60);
  }
  assert.ok(Math.abs((1 - b.coherence) - 0.5 * (1 - a.coherence)) < 1e-9, "leak not halved");
  assert.ok(Math.abs((b.omega - b.omega0) - 1.5 * (a.omega - a.omega0)) < 1e-6 * a.omega0, "slew not 1.5x");
});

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

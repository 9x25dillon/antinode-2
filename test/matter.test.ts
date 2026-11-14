// test/matter.test.ts — Antinode II, slice 3: you as the bound field.
//
// Three kinds of claim. The PHYSICS claims (where the gaps are, where the slabs
// resonate) are checked against the solver and the formula they come from. The
// RULE claims (walls, leaks, squeezes, lifts) are checked one at a time on maps
// built by hand. And the PROMISE — every map the game cuts can be escaped by a
// mode that plays it right, with the real leak rates — is checked by a bot that
// walks the route on many seeds.

import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  type Matter, type Wraith, KEEPER_REACH, PULSE_EVERY, PULSE_HIT, PULSE_SPEED, ABSORB_RATE, CRUSH_GAIN, CRUSH_TIME, ECHO_DELAY, SCATTER_HIT, BAND_CENTRES, COLS, CRYSTAL, LEAK_BASE, LIFT_RATIOS, LIFT_TIME, OPEN, PORT, ROWS, SOLID, SQUEEZE,
  STRATA, buildMatter, crystalTypes, leakRate, liftFrequencies, openSides, solvable, stepMatter, wallAt,
} from "../game/matter.js";
import { boundFrequency } from "../game/bound.js";
import {
  type Input, type Run, ARENA_W, ARENA_H, BOUND_REACH, ESCAPE_SCORE, START, diveRefusal, startRun, step, suspension,
} from "../game/run.js";
import { restore, serialise, snapshot } from "../game/save.js";

const DT = 1 / 60;
const WATER = { rho: 998, c: 1483 };
const PITCH = 88e-6;
const OMEGA0 = boundFrequency(PITCH, WATER);

// ── a bot that plays the route ───────────────────────────────────────────────

/** Cheapest tile path on the current stratum at the current tuning, leaky tiles penalised. */
function pathTo(m: Matter, col: number, row: number): Array<[number, number]> | null {
  const start: [number, number] = [Math.floor(m.x), Math.floor(m.y)];
  const cost = new Map<string, number>([[start.join(), 0]]);
  const prev = new Map<string, [number, number]>();
  const open: Array<[number, number, number]> = [[0, ...start]];
  while (open.length) {
    open.sort((a, b) => a[0] - b[0]);
    const [d, c, r] = open.shift()!;
    if (c === col && r === row) {
      const out: Array<[number, number]> = [[c, r]];
      let k = `${c},${r}`;
      while (prev.has(k)) { const p = prev.get(k)!; out.unshift(p); k = p.join(); }
      return out;
    }
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const n: [number, number] = [c + dc, r + dr];
      if (wallAt(m, m.layer, n[0], n[1])) continue;
      const nd = d + 1 + (openSides(m, m.layer, n[0], n[1]) > 2 ? 6 : 0);
      if (nd < (cost.get(n.join()) ?? Infinity)) {
        cost.set(n.join(), nd); prev.set(n.join(), [c, r]); open.push([nd, ...n]);
      }
    }
  }
  return null;
}

function tuneTo(m: Matter, target: number, log: string[]): void {
  for (let i = 0; i < 2000 && Math.abs(m.omega - target) > 1e-4 * m.omega0; i++) {
    const want = (target - m.omega) / (0.3 * m.omega0 * DT);
    for (const e of stepMatter(m, { move: { x: 0, y: 0 }, tune: Math.max(-1, Math.min(1, want)) }, DT)) log.push(e.kind);
    if (m.outcome) return;
  }
}

function walkTo(m: Matter, col: number, row: number, log: string[]): void {
  const path = pathTo(m, col, row);
  assert.ok(path, `no path on stratum ${m.layer} to ${col},${row}`);
  for (const [c, r] of path.slice(1)) {
    for (let i = 0; i < 600; i++) {
      const dx = c + 0.5 - m.x, dy = r + 0.5 - m.y;
      if (Math.hypot(dx, dy) < 0.06) break;
      for (const e of stepMatter(m, { move: { x: dx, y: dy } }, DT)) log.push(e.kind);
      if (m.outcome) return;
    }
  }
}

/** Play the route the map was cut around. Returns what happened. */
function playRoute(m: Matter): string[] {
  const log: string[] = [];
  for (const [i, w] of m.route.entries()) {
    tuneTo(m, w.omega, log);
    if (m.outcome) return log;
    walkTo(m, w.col, w.row, log);
    if (m.outcome) return log;
    // At the top stratum's middle vault: crush the Keeper's three cores, one band each.
    if (i === 2 * (STRATA - 1) && m.keeper) {
      for (const c of m.keeper.cores) {
        tuneTo(m, BAND_CENTRES[c.band] * OMEGA0, log);
        for (let t = 0; t < 1 && m.keeper && c.alive && !m.outcome; t += DT) {
          for (const e of stepMatter(m, { move: { x: 0, y: 0 } }, DT)) log.push(e.kind);
        }
      }
    }
    const endOfStratum = i % 2 === 1 && w.layer < STRATA - 1;
    if (endOfStratum) {
      tuneTo(m, m.lifts[w.layer], log);
      for (const e of stepMatter(m, { move: { x: 0, y: 0 }, rise: 1 }, DT)) log.push(e.kind);
      for (let t = 0; t < LIFT_TIME + 0.1 && !m.outcome; t += DT) {
        for (const e of stepMatter(m, { move: { x: 0, y: 0 } }, DT)) log.push(e.kind);
      }
    }
  }
  return log;
}

/** A hand-built matter: every tile `fill`, bedrock border, you in the middle of stratum 0. */
function handMade(fill: number): Matter {
  const m = buildMatter(1, OMEGA0, WATER, PITCH);
  m.tiles = Array.from({ length: STRATA }, () => Array.from({ length: COLS * ROWS }, (_, i) => {
    const c = i % COLS, r = Math.floor(i / COLS);
    return c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1 ? SOLID : fill;
  }));
  m.x = 6.5; m.y = 4.5; m.layer = 0; m.coherence = 1; m.lift = null; m.outcome = null;
  m.wraiths = []; m.trail = []; m.keeper = null;
  m.omega = OMEGA0;
  return m;
}

const set = (m: Matter, layer: number, c: number, r: number, v: number) => { m.tiles[layer][r * COLS + c] = v; };

// ── physics ─────────────────────────────────────────────────────────────────

test("each crystal type's gap is centred where it was asked for, and no two overlap", () => {
  const { gaps } = crystalTypes(OMEGA0, WATER);
  for (const [i, k] of BAND_CENTRES.entries()) {
    const g = gaps[i];
    assert.ok(g.lo < k * OMEGA0 && k * OMEGA0 < g.hi, `type ${i} does not wall its own centre`);
    assert.ok(Math.abs((g.lo + g.hi) / 2 - k * OMEGA0) < 1e-9 * OMEGA0, "the 1/a scaling is not exact");
    if (i > 0) assert.ok(gaps[i - 1].hi < g.lo, `types ${i - 1} and ${i} overlap`);
  }
});

test("a slab pitch/r thick resonates at exactly r times the bound frequency, outside every gap", () => {
  const lifts = liftFrequencies(PITCH, WATER);
  const { gaps } = crystalTypes(OMEGA0, WATER);
  for (const [i, r] of LIFT_RATIOS.entries()) {
    assert.ok(Math.abs(lifts[i] / OMEGA0 - r) < 1e-12);
    for (const g of gaps) assert.ok(!(lifts[i] > g.lo && lifts[i] < g.hi), "a lift sits inside a gap");
  }
});

// ── the promise ─────────────────────────────────────────────────────────────

test("every map the game cuts is solvable, starts you somewhere you can stand, and has a port on top", () => {
  for (let seed = 1; seed <= 40; seed++) {
    const m = buildMatter(seed, OMEGA0, WATER, PITCH);
    assert.ok(solvable(m), `seed ${seed} is not solvable`);
    assert.ok(!wallAt(m, 0, Math.floor(m.x), Math.floor(m.y)), `seed ${seed} starts you in a wall`);
    assert.ok(m.tiles[STRATA - 1].includes(PORT), `seed ${seed} has no port`);
    assert.equal(m.route.length, 2 * STRATA);
  }
});

test("a mode that plays the route escapes every map, with coherence to spare", () => {
  let worst = 1;
  for (let seed = 1; seed <= 25; seed++) {
    const m = buildMatter(seed, OMEGA0, WATER, PITCH);
    m.wraiths = [];                   // the map's own promise, before anything living is added
    const log = playRoute(m);
    assert.equal(m.outcome, "escaped", `seed ${seed}: ${m.outcome ?? "still inside"} on stratum ${m.layer}, log ${log.join(" ")}`);
    assert.ok(!log.includes("squeezed"), `seed ${seed}: the route squeezed`);
    assert.ok(!log.includes("lift-refused"), `seed ${seed}: a lift was refused on the route`);
    worst = Math.min(worst, m.coherence);
  }
  assert.ok(worst > 0.5, `worst coherence at the port was ${worst.toFixed(2)}`);
});

test("the same map with the wrong tuning is open field, and open field dissolves you", () => {
  const m = buildMatter(3, OMEGA0, WATER, PITCH);
  // Tune to a lift: no crystal walls anything, so every corridor is open field.
  m.omega = m.lifts[0];
  const log: string[] = [];
  walkTo(m, m.route[0].col, m.route[0].row, log);
  for (let t = 0; t < 20 && !m.outcome; t += DT) stepMatter(m, { move: { x: 1, y: 0.3 } }, DT);
  assert.notEqual(m.outcome, "escaped");
});

// ── the rules ───────────────────────────────────────────────────────────────

test("open passband on every side dissolves a mode within three seconds", () => {
  const m = handMade(OPEN);
  let t = 0;
  let ev: string[] = [];
  while (!m.outcome && t < 10) { ev = stepMatter(m, { move: { x: 0, y: 0 } }, DT).map((e) => e.kind); t += DT; }
  assert.equal(m.outcome, "dissolved");
  assert.ok(ev.includes("dissolved"));
  assert.ok(t < 3, `took ${t.toFixed(2)} s`);
});

test("a corridor walled by a gap leaks only the base rate; a sealed cavity heals", () => {
  const m = handMade(SOLID);
  for (let c = 2; c <= 10; c++) set(m, 0, c, 4, OPEN);           // a corridor
  for (let c = 2; c <= 10; c++) { set(m, 0, c, 3, CRYSTAL + 1); set(m, 0, c, 5, CRYSTAL + 1); }
  m.omega = BAND_CENTRES[1] * OMEGA0;                             // walls tuned on
  assert.ok(Math.abs(leakRate(m, 0, 6, 4) + LEAK_BASE) < 1e-12);
  m.omega = BAND_CENTRES[0] * OMEGA0;                             // walls tuned off
  assert.ok(leakRate(m, 0, 6, 4) < -0.4, "an unwalled corridor should be open field");

  const cav = handMade(SOLID);
  set(cav, 0, 6, 4, OPEN);
  cav.coherence = 0.5;
  for (let i = 0; i < 60; i++) stepMatter(cav, { move: { x: 0, y: 0 } }, DT);
  assert.ok(cav.coherence > 0.6, `cavity coherence ${cav.coherence}`);
});

test("you cannot walk into a wall, and the same domain lets you through off its gap", () => {
  const m = handMade(SOLID);
  for (let c = 2; c <= 10; c++) set(m, 0, c, 4, OPEN);
  set(m, 0, 8, 4, CRYSTAL + 1);
  m.omega = BAND_CENTRES[1] * OMEGA0;
  for (let i = 0; i < 180; i++) stepMatter(m, { move: { x: 1, y: 0 } }, DT);
  assert.ok(m.x < 8, `walked into a wall, x=${m.x}`);
  m.omega = BAND_CENTRES[2] * OMEGA0;
  for (let i = 0; i < 180; i++) stepMatter(m, { move: { x: 1, y: 0 } }, DT);
  assert.ok(m.x > 9, `blocked off-gap, x=${m.x}`);
});

test("retuning a domain shut around you squeezes you out of it, and it costs", () => {
  const m = handMade(OPEN);
  set(m, 0, 6, 4, CRYSTAL + 2);                                  // you stand in a type-2 domain
  m.omega = BAND_CENTRES[1] * OMEGA0;                            // its gap is elsewhere: passband
  assert.ok(!wallAt(m, 0, 6, 4));
  const before = m.coherence;
  const ev: string[] = [];
  for (let i = 0; i < 120 && !ev.includes("squeezed"); i++) {
    ev.push(...stepMatter(m, { move: { x: 0, y: 0 }, tune: 1 }, DT).map((e) => e.kind));
  }
  assert.ok(ev.includes("squeezed"));
  assert.ok(before - m.coherence >= SQUEEZE - 0.05);
  assert.ok(!wallAt(m, 0, Math.floor(m.x), Math.floor(m.y)), "still inside the wall");
});

test("a slab carries you only at its resonance, takes its time, and leaks nothing meanwhile", () => {
  const m = handMade(SOLID);
  set(m, 0, 6, 4, OPEN);
  set(m, 1, 6, 4, OPEN);
  m.omega = OMEGA0;
  const refused = stepMatter(m, { move: { x: 0, y: 0 }, rise: 1 }, DT);
  assert.equal(refused[0]?.kind, "lift-refused");
  assert.match((refused[0] as { text: string }).text, /0\.88/);
  assert.equal(m.layer, 0);

  m.omega = m.lifts[0];
  m.coherence = 0.5;
  stepMatter(m, { move: { x: 0, y: 0 }, rise: 1 }, DT);
  assert.ok(m.lift);
  let t = 0;
  const ev: string[] = [];
  while (m.lift && t < 2) { ev.push(...stepMatter(m, { move: { x: 0, y: 0 } }, DT).map((e) => e.kind)); t += DT; }
  assert.equal(m.layer, 1);
  assert.ok(ev.includes("lifted"));
  assert.ok(Math.abs(t - LIFT_TIME) < 2 * DT);
  assert.equal(m.coherence, 0.5);

  assert.equal(stepMatter(m, { move: { x: 0, y: 0 }, rise: 1 }, DT)[0]?.kind, "lift-refused",
    "the next slab up resonates at its own frequency, not the one you came through");
});

// ── in the run ──────────────────────────────────────────────────────────────

const IDLE: Input = { move: { x: 0, y: 0 }, grip: false, dash: false };

function onTheBound(seed = 1): Run {
  const run = startRun(seed);
  run.entities = [];
  run.world.calm = 1e9;
  run.delivered = suspension(run);
  run.arriving = -1e9;
  run.layer = 0;
  run.you.x = run.bound.x + 20e-6;
  run.you.y = run.bound.y;
  return run;
}

test("sinking on the bound field from the floor takes you into the matter; elsewhere it does not", () => {
  const far = onTheBound();
  far.you.x = far.bound.x + 3 * BOUND_REACH;
  step(far, { ...IDLE, rise: -1 }, DT);
  assert.equal(far.matter, null);

  const run = onTheBound();
  step(run, { ...IDLE, rise: -1 }, DT);
  assert.ok(run.matter, "did not go in");
  assert.ok(run.events.some((e) => e.kind === "bound-in"));
  assert.equal(run.matter!.omega0, run.bound.omega, "you are the bound field's frequency, not another");

  const t = run.t;
  const hunterless = START.x + ARENA_W + ARENA_H;   // keep the compiler honest about the imports
  assert.ok(hunterless > 0);
  for (let i = 0; i < 120; i++) step(run, IDLE, DT);
  assert.equal(run.t, t, "the water's clock ran while you were in the matter");
});

test("getting out through the port frees the field and pays more than building it free", () => {
  const run = onTheBound(4);
  const score = run.score;
  step(run, { ...IDLE, rise: -1 }, DT);
  const m = run.matter!;
  playRoute(m);                       // the matter's own rules, driven directly
  assert.equal(m.outcome, "escaped");
  step(run, IDLE, DT);                // the run settles the outcome
  assert.equal(run.matter, null);
  assert.ok(run.bound.free);
  assert.equal(run.score - score, ESCAPE_SCORE);
  assert.ok(run.events.some((e) => e.kind === "bound-out" && e.escaped));
});

test("dissolving costs a point of integrity but never the last one", () => {
  const run = onTheBound(5);
  run.integrity = 1;
  step(run, { ...IDLE, rise: -1 }, DT);
  run.matter!.coherence = 0.001;
  // Open field everywhere inside the border: nothing holds you.
  run.matter!.tiles[run.matter!.layer] = run.matter!.tiles[run.matter!.layer].map((_, i) => {
    const c = i % COLS, r = Math.floor(i / COLS);
    return c === 0 || r === 0 || c === COLS - 1 || r === ROWS - 1 ? SOLID : OPEN;
  });
  for (let i = 0; i < 30 && run.matter; i++) step(run, IDLE, DT);
  assert.equal(run.matter, null);
  assert.equal(run.integrity, 1, "nothing dies except by being held");
  assert.ok(!run.bound.free);
  assert.ok(run.events.some((e) => e.kind === "bound-out" && !e.escaped));
});

test("a run saved inside the matter comes back inside it, exactly", () => {
  const run = onTheBound(6);
  step(run, { ...IDLE, rise: -1 }, DT);
  for (let i = 0; i < 30; i++) step(run, { ...IDLE, move: { x: 1, y: 0 }, tune: 0.3 }, DT);
  const back = restore(serialise(snapshot(run, { build: "test", savedAt: "2026-11-14T00:00:00Z" }))).run;
  assert.deepEqual(back.matter, run.matter);
});

test("a version-2 save loads, in the water", () => {
  const run = onTheBound(7);
  const file = JSON.parse(serialise(snapshot(run, { build: "test", savedAt: "2026-11-14T00:00:00Z" })));
  file.version = 2;
  delete file.run.matter;
  const back = restore(JSON.stringify(file)).run;
  assert.equal(back.matter, null);
});

// ── what lives in the matter ────────────────────────────────────────────────

const wraith = (kind: Wraith["kind"], x: number, y: number, layer = 0): Wraith =>
  ({ kind, x, y, layer, tx: x, ty: y, cool: 0, held: 0, alive: true });
const IDLE_M = { move: { x: 0, y: 0 } };

test("with everything alive, a route-follower that never dodges still escapes every map", () => {
  let worst = 1;
  for (let seed = 1; seed <= 25; seed++) {
    const m = buildMatter(seed, OMEGA0, WATER, PITCH);
    assert.ok(m.wraiths.some((w) => w.kind === "scatterer") && m.wraiths.some((w) => w.kind === "echo"));
    playRoute(m);
    assert.equal(m.outcome, "escaped", `seed ${seed}: ${m.outcome}`);
    worst = Math.min(worst, m.coherence);
  }
  assert.ok(worst > 0.1, `worst coherence ${worst.toFixed(2)}`);
});

test("a wall must HOLD a creature to crush it: sweeping past its band does not", () => {
  const m = handMade(OPEN);
  set(m, 0, 9, 4, CRYSTAL + 1);
  m.wraiths = [wraith("absorber", 9.5, 4.5)];
  m.x = 3.5;                                            // out of its reach
  m.omega = BAND_CENTRES[0] * OMEGA0;
  // A full-speed sweep from the low band to the high one crosses its gap in passing.
  for (let i = 0; i < 200 && m.omega < BAND_CENTRES[2] * OMEGA0; i++) stepMatter(m, { ...IDLE_M, tune: 1 }, DT);
  assert.ok(m.wraiths[0].alive, "a sweep crushed it");
  // Park in its gap: it is held, and after CRUSH_TIME it is gone, and you get some back.
  m.omega = BAND_CENTRES[1] * OMEGA0;
  m.coherence = 0.5;
  const ev: string[] = [];
  let t = 0;
  let jump = 0;
  while (m.wraiths[0].alive && t < 3) {
    const before = m.coherence;
    ev.push(...stepMatter(m, IDLE_M, DT).map((e) => e.kind));
    jump = m.coherence - before;
    t += DT;
  }
  assert.ok(!m.wraiths[0].alive && ev.includes("crushed"));
  assert.ok(Math.abs(t - CRUSH_TIME) < 3 * DT, `took ${t.toFixed(2)} s`);
  assert.ok(jump > CRUSH_GAIN * 0.8, `crushing it gave back ${jump.toFixed(3)}`);
});

test("your frequency only walls your own stratum, so it only crushes there", () => {
  const m = handMade(OPEN);
  set(m, 1, 9, 4, CRYSTAL + 1);
  m.wraiths = [wraith("absorber", 9.5, 4.5, 1)];
  m.omega = BAND_CENTRES[1] * OMEGA0;
  for (let i = 0; i < 120; i++) stepMatter(m, IDLE_M, DT);
  assert.ok(m.wraiths[0].alive);
});

test("an absorber drains you only within its reach", () => {
  const m = handMade(SOLID);
  for (let c = 2; c <= 10; c++) set(m, 0, c, 4, OPEN);
  set(m, 0, 6, 3, CRYSTAL + 2);
  m.omega = BAND_CENTRES[0] * OMEGA0;                  // its domain is passband: it lives
  m.wraiths = [wraith("absorber", 6.5, 3.5)];
  m.x = 2.5;
  const far = m.coherence;
  for (let i = 0; i < 60; i++) stepMatter(m, IDLE_M, DT);
  const farLoss = far - m.coherence;
  m.x = 6.5; m.coherence = 1;
  for (let i = 0; i < 60; i++) stepMatter(m, IDLE_M, DT);
  const nearLoss = 1 - m.coherence;
  assert.ok(nearLoss - farLoss > ABSORB_RATE * 0.9, `near ${nearLoss} far ${farLoss}`);
});

test("touching a scatterer costs once and throws it far away", () => {
  const m = handMade(OPEN);
  m.wraiths = [wraith("scatterer", 6.9, 4.5)];
  const before = m.coherence;
  const ev = stepMatter(m, IDLE_M, DT).map((e) => e.kind);
  assert.ok(ev.includes("touched"));
  assert.ok(before - m.coherence >= SCATTER_HIT - 0.02);
  const w = m.wraiths[0];
  assert.ok(Math.abs(w.x - m.x) + Math.abs(w.y - m.y) >= 5, "it stayed close");
  assert.ok(!wallAt(m, 0, Math.floor(w.x), Math.floor(w.y)));
});

test("scatterers never walk into a wall, whatever you tune", () => {
  for (let seed = 1; seed <= 8; seed++) {
    const m = buildMatter(seed, OMEGA0, WATER, PITCH);
    m.coherence = 1e9;                                 // the test is about them, not you
    for (let i = 0; i < 60 * 30; i++) {
      const tune = Math.sin(i * 0.01 + seed);
      const before = m.wraiths.map((w) => [Math.floor(w.x), Math.floor(w.y)].join());
      stepMatter(m, { move: { x: 0, y: 0 }, tune }, DT);
      for (const [j, w] of m.wraiths.entries()) {
        if (!w.alive || w.kind !== "scatterer") continue;
        const now = [Math.floor(w.x), Math.floor(w.y)].join();
        if (now !== before[j] && w.cool <= 0) {
          assert.ok(!wallAt(m, w.layer, Math.floor(w.x), Math.floor(w.y)), `seed ${seed}: a scatterer entered a wall at ${now}`);
        }
      }
    }
  }
});

test("your echo follows ECHO_DELAY behind you, and catches you if you stop", () => {
  const m = handMade(SOLID);
  for (let c = 1; c <= 11; c++) set(m, 1, c, 4, OPEN);
  m.layer = 1; m.x = 1.5; m.y = 4.5;
  m.wraiths = [{ ...wraith("echo", 1.5, 4.5, 1), cool: ECHO_DELAY }];
  for (let i = 0; i < 60 * 2; i++) stepMatter(m, { move: { x: 1, y: 0 } }, DT);
  const ev: string[] = [];
  for (let i = 0; i < 60 * 4 && !ev.includes("touched"); i++) ev.push(...stepMatter(m, IDLE_M, DT).map((e) => e.kind));
  assert.ok(ev.includes("touched"), "standing still, your echo never reached you");
});

test("you cannot dive into the matter during a fight, and the game says why", () => {
  const run = onTheBound(11);
  run.phase = "reign";
  assert.match(diveRefusal(run) ?? "", /FIGHT/);
  step(run, { ...IDLE, rise: -1 }, DT);
  assert.equal(run.matter, null, "a dive froze the king");
  run.phase = "settle";
  assert.equal(diveRefusal(run), null);
  step(run, { ...IDLE, rise: -1 }, DT);
  assert.ok(run.matter, "out of a fight, the dive still works");
});

test("a save whose matter has a corrupted lattice spacing is refused", () => {
  const run = onTheBound(12);
  step(run, { ...IDLE, rise: -1 }, DT);
  const file = JSON.parse(serialise(snapshot(run, { build: "test", savedAt: "2026-11-14T00:00:00Z" })));
  file.run.matter.spacing = [1, 2];
  assert.throws(() => restore(JSON.stringify(file)), /spacing/);
});

// ── the Keeper ──────────────────────────────────────────────────────────────

test("every map seats a Keeper on the top stratum: three cores, one per band, within reach of its vault", () => {
  for (let seed = 1; seed <= 30; seed++) {
    const m = buildMatter(seed, OMEGA0, WATER, PITCH);
    const k = m.keeper!;
    assert.ok(k && k.layer === STRATA - 1, `seed ${seed}: no keeper`);
    assert.deepEqual(k.cores.map((c) => c.band).sort(), [0, 1, 2]);
    const vault = m.route[2 * (STRATA - 1)];
    for (const c of k.cores) {
      assert.ok(Math.hypot(c.col - vault.col, c.row - vault.row) <= KEEPER_REACH, `seed ${seed}: a core is out of reach`);
      assert.equal(m.tiles[k.layer][c.row * COLS + c.col], CRYSTAL + c.band);
    }
  }
});

test("the port is a wall while the Keeper stands, and opens when its last core cracks", () => {
  const m = buildMatter(2, OMEGA0, WATER, PITCH);
  const port = m.route[m.route.length - 1];
  assert.ok(wallAt(m, port.layer, port.col, port.row), "the port was open with the Keeper alive");
  const vault = m.route[2 * (STRATA - 1)];
  m.layer = STRATA - 1; m.x = vault.col + 0.5; m.y = vault.row + 0.5; m.wraiths = [];
  const ev: string[] = [];
  for (const c of [...m.keeper!.cores]) {
    m.omega = BAND_CENTRES[c.band] * OMEGA0;
    for (let i = 0; i < 60 && m.keeper && c.alive; i++) ev.push(...stepMatter(m, { move: { x: 0, y: 0 } }, DT).map((e) => e.kind));
  }
  assert.equal(ev.filter((e) => e === "core-crushed").length, 3);
  assert.ok(ev.includes("keeper-down"));
  assert.equal(m.keeper, null);
  assert.ok(!wallAt(m, port.layer, port.col, port.row), "the port stayed shut");
});

test("a core out of reach cannot be crushed, however long you hold its band", () => {
  const m = buildMatter(3, OMEGA0, WATER, PITCH);
  const c = m.keeper!.cores[0];
  m.layer = STRATA - 1; m.wraiths = [];
  // A spot on the stratum that is far from the core: the opposite corner.
  m.x = c.col < COLS / 2 ? COLS - 1.5 : 1.5; m.y = c.row < ROWS / 2 ? ROWS - 1.5 : 1.5;
  m.coherence = 1e9;
  m.omega = BAND_CENTRES[c.band] * OMEGA0;
  for (let i = 0; i < 180; i++) stepMatter(m, { move: { x: 0, y: 0 } }, DT);
  assert.ok(c.alive);
});

test("a pulse is telegraphed, then hits you in a corridor but not in a dead end", () => {
  const hit = (sealedSides: number) => {
    const m = handMade(SOLID);
    m.layer = STRATA - 1;
    for (let c = 2; c <= 10; c++) set(m, m.layer, c, 4, OPEN);
    if (sealedSides === 1) set(m, m.layer, 7, 4, SOLID);          // make (6,4) a dead end
    m.keeper = { layer: m.layer, cores: [{ col: 1, row: 1, band: 0, held: 0, alive: true }], x: 2.5, y: 4.5,
      beat: PULSE_EVERY, front: -1, struck: false };
    m.x = 6.5; m.y = 4.5;
    const ev: string[] = [];
    const before = m.coherence;
    for (let t = 0; t < PULSE_EVERY + 6 / PULSE_SPEED + 0.5; t += DT) ev.push(...stepMatter(m, { move: { x: 0, y: 0 } }, DT).map((e) => e.kind));
    return { ev, lost: before - m.coherence };
  };
  const corridor = hit(2), deadEnd = hit(1);
  assert.ok(corridor.ev.includes("pulse-wind") && corridor.ev.indexOf("pulse-wind") < corridor.ev.indexOf("touched"));
  assert.ok(corridor.lost >= PULSE_HIT, `corridor lost ${corridor.lost}`);
  assert.ok(!deadEnd.ev.includes("touched"), "a dead end did not shelter you");
});

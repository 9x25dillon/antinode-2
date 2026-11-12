// test/platonic.test.ts — the restriction, and the three shells that close.

import { strict as assert } from "node:assert";
import { test } from "node:test";

import {
  PHI, SHELLS, capsomerSites, highestOrder, latticeAllows, rotationGroup, rotationOrder,
  shellFor, solidEdges, whyNoShell,
} from "../src/platonic.js";
import { determinant, operations } from "../src/symmetry.js";

test("the crystallographic restriction: a lattice allows 1, 2, 3, 4 and 6-fold, and nothing else", () => {
  const allowed = [];
  for (let n = 1; n <= 24; n++) if (latticeAllows(n)) allowed.push(n);
  assert.deepEqual(allowed, [1, 2, 3, 4, 6]);
  assert.equal(latticeAllows(5), false, "five-fold: 2cos(72°) = 1/PHI, not an integer");
  assert.ok(Math.abs(2 * Math.cos((2 * Math.PI) / 5) - (PHI - 1)) < 1e-12);
});

test("every one of the 32 crystal point groups obeys it", () => {
  const all = ["1", "-1", "2", "m", "2/m", "222", "mm2", "mmm", "4", "-4", "4/m", "422", "4mm", "-42m", "4/mmm",
    "3", "-3", "32", "3m", "-3m", "6", "-6", "6/m", "622", "6mm", "-6m2", "6/mmm", "23", "m-3", "432", "-43m", "m-3m"];
  for (const hm of all) {
    for (const m of operations(hm)) {
      if (determinant(m) < 0) continue;   // the proper part is what has an order
      assert.ok(latticeAllows(rotationOrder(m)), `${hm} has a ${rotationOrder(m)}-fold rotation`);
    }
  }
});

test("the shells have as many rotations as subunits: 12, 24, 60", () => {
  assert.equal(rotationGroup("T").length, 12);
  assert.equal(rotationGroup("O").length, 24);
  assert.equal(rotationGroup("I").length, 60);
  for (const s of ["T", "O", "I"] as const) {
    const info = SHELLS[s];
    assert.equal(info.order, rotationGroup(s).length);
    assert.equal(info.capsomers * info.fold, info.order, "capsomers times their fold is the group");
    for (const m of rotationGroup(s)) assert.ok(Math.abs(determinant(m) - 1) < 1e-9, "all proper: a shell is chiral");
  }
});

test("T and O are crystal groups; I has five-fold axes, which no crystal can", () => {
  assert.equal(highestOrder(rotationGroup("T")), 3);
  assert.equal(highestOrder(rotationGroup("O")), 4);
  assert.equal(highestOrder(rotationGroup("I")), 5);
  assert.equal(SHELLS.I.crystallographic, false);
  assert.ok(rotationGroup("I").some((m) => !latticeAllows(rotationOrder(m))));
  assert.ok(rotationGroup("O").every((m) => latticeAllows(rotationOrder(m))));
  // and they are the same groups as the crystal ones of the same name
  assert.equal(operations("23").length, rotationGroup("T").length);
  assert.equal(operations("432").length, rotationGroup("O").length);
});

test("the capsomer sites are the Platonic solids, computed rather than listed", () => {
  const count = (s: "T" | "O" | "I") => [capsomerSites(s).length, solidEdges(s).length];
  assert.deepEqual(count("T"), [4, 6], "tetrahedron: 4 vertices, 6 edges");
  assert.deepEqual(count("O"), [6, 12], "octahedron: 6 vertices, 12 edges");
  assert.deepEqual(count("I"), [12, 30], "icosahedron: 12 vertices, 30 edges");
  for (const s of ["T", "O", "I"] as const) {
    for (const v of capsomerSites(s)) assert.ok(Math.abs(Math.hypot(...v) - 1) < 1e-9);
    // Euler: V - E + F = 2, with F = 2E/3 for triangular faces
    const V = capsomerSites(s).length, E = solidEdges(s).length;
    assert.equal(V - E + (2 * E) / 3, 2);
  }
});

test("rings of 3, 4 and 5 close; dimers and hexamers do not, and say why", () => {
  assert.equal(shellFor(3), "T");
  assert.equal(shellFor(4), "O");
  assert.equal(shellFor(5), "I");
  assert.equal(shellFor(2), null);
  assert.equal(shellFor(6), null);
  assert.match(whyNoShell(6), /TWELVE PENTAMERS/);
  assert.match(whyNoShell(2), /NO CORNER/);
});

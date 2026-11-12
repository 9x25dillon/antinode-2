// platonic.ts — the shapes a lattice cannot make, and the ones only a shell can.
//
// Everything else in src/ lives on a LATTICE. A crystal is a lattice and a
// motif, so the 32 point groups are the only symmetries a crystal can have,
// and that is not a list somebody wrote down. It is a theorem.
//
// THE CRYSTALLOGRAPHIC RESTRICTION. Write a rotation in the basis of the
// lattice it preserves. It maps lattice vectors to lattice vectors, so every
// entry of its matrix is an integer, so its trace is an integer. Trace does not
// depend on the basis, and in an orthonormal one a rotation by 2pi/n has trace
// 1 + 2cos(2pi/n). So 2cos(2pi/n) must be an integer, which it is for
// n = 1, 2, 3, 4, 6 and for nothing else. Five-fold gives 2cos(72°) = 0.618…,
// which is the golden ratio less one. No crystal can have it. Ever.
//
// A SHELL IS NOT A LATTICE. A closed shell built from N identical pieces, each
// sitting in an identical place, has exactly as many pieces as its rotation
// group has elements, and there are only three such groups that close into a
// polyhedron (the Platonic ones; the cyclic and dihedral families are rings and
// drums, not shells):
//
//   T   12 rotations   tetrahedral   4 trimers on the 3-fold axes
//   O   24 rotations   octahedral    6 tetramers on the 4-fold axes
//   I   60 rotations   icosahedral   12 pentamers on the 5-fold axes
//
// T and O are crystallographic — they are the chiral cubic groups 23 and 432
// already in symmetry.ts — so a crystal can build the tetrahedron and the
// octahedron. I is not. It contains five-fold rotations, so the dodecahedron
// and icosahedron are FORBIDDEN to every crystal, and the only things in
// nature that build them are proteins: a virus capsid is an icosahedral shell
// of sixty copies of one folded protein. That is why this file exists: the
// last Platonic solid is the threshold between geometry and life, and only
// something that folds can cross it.
//
// Real examples, for the curious: the Dps protein cage is a tetrahedral
// 12-mer, ferritin is an octahedral 24-mer, and a T=1 virus capsid (satellite
// tobacco necrosis virus, for one) is an icosahedral 60-mer.

import { type Mat3, closeGroup, multiply, trace } from "./symmetry.js";

export const PHI = (1 + Math.sqrt(5)) / 2;

export type Vec3 = readonly [number, number, number];

/** Rotation by `angle` about `axis` (need not be unit length): Rodrigues. */
export function rotationAbout(axis: Vec3, angle: number): Mat3 {
  const n = Math.hypot(axis[0], axis[1], axis[2]);
  const [x, y, z] = [axis[0] / n, axis[1] / n, axis[2] / n];
  const c = Math.cos(angle), s = Math.sin(angle), t = 1 - c;
  return [
    [t * x * x + c, t * x * y - s * z, t * x * z + s * y],
    [t * x * y + s * z, t * y * y + c, t * y * z - s * x],
    [t * x * z - s * y, t * y * z + s * x, t * z * z + c],
  ];
}

/** The order of a proper rotation, read off its trace. The identity is 1. */
export function rotationOrder(m: Mat3): number {
  const cos = Math.max(-1, Math.min(1, (trace(m) - 1) / 2));
  const angle = Math.acos(cos);
  if (angle < 1e-6) return 1;
  return Math.round((2 * Math.PI) / angle);
}

/**
 * Whether an n-fold rotation can preserve any lattice at all.
 *
 * The theorem above, computed: 2cos(2pi/n) has to be an integer. True for
 * 1, 2, 3, 4 and 6 and false for everything else, five included.
 */
export function latticeAllows(n: number): boolean {
  if (!Number.isInteger(n) || n < 1) return false;
  const v = 2 * Math.cos((2 * Math.PI) / n);
  return Math.abs(v - Math.round(v)) < 1e-9;
}

export type Shell = "T" | "O" | "I";

const C2Z: Mat3 = [[-1, 0, 0], [0, -1, 0], [0, 0, 1]];
const C3_111: Mat3 = [[0, 0, 1], [1, 0, 0], [0, 1, 0]];
const C4Z: Mat3 = [[0, -1, 0], [1, 0, 0], [0, 0, 1]];
/** A five-fold axis through a vertex of the icosahedron whose vertices are
 *  the cyclic permutations of (0, ±1, ±PHI) — the orientation in which the
 *  tetrahedral group above is a subgroup of I, so T sits inside I exactly. */
const C5: Mat3 = rotationAbout([0, 1, PHI], (2 * Math.PI) / 5);

export interface ShellInfo {
  shell: Shell;
  name: string;
  /** The solid whose vertices the capsomers sit on. */
  solid: string;
  /** Order of the rotation group: how many identical subunits close it. */
  order: number;
  /** The rotational order of the axis each capsomer sits on: trimer, tetramer, pentamer. */
  fold: number;
  /** How many capsomers: order / fold. */
  capsomers: number;
  /** The Hermann-Mauguin symbol. */
  hm: string;
  /** Can a crystal have this symmetry? */
  crystallographic: boolean;
  /** A real protein that builds this. */
  nature: string;
}

export const SHELLS: Readonly<Record<Shell, ShellInfo>> = {
  T: {
    shell: "T", name: "TETRAHEDRAL CAGE", solid: "TETRAHEDRON", order: 12, fold: 3, capsomers: 4,
    hm: "23", crystallographic: true, nature: "the Dps protein cage",
  },
  O: {
    shell: "O", name: "OCTAHEDRAL CAGE", solid: "OCTAHEDRON", order: 24, fold: 4, capsomers: 6,
    hm: "432", crystallographic: true, nature: "ferritin",
  },
  I: {
    shell: "I", name: "ICOSAHEDRAL CAPSID", solid: "ICOSAHEDRON", order: 60, fold: 5, capsomers: 12,
    hm: "532", crystallographic: false, nature: "a virus capsid",
  },
};

/** Which shell a ring of `fold` identical subunits can close into, if any. */
export function shellFor(fold: number): Shell | null {
  if (fold === 3) return "T";
  if (fold === 4) return "O";
  if (fold === 5) return "I";
  return null;
}

/**
 * Why a ring of `fold` cannot close a shell on its own. Two real reasons.
 *
 * A dimer has an axis and no corner, so identical dimers make chains and
 * sheets. Hexamers TILE FLAT: six equilateral pieces meet with no curvature
 * left over, and by Euler's formula a closed shell of hexagons and pentagons
 * needs exactly twelve pentagons whatever else it has — which is why every
 * large virus and every fullerene has twelve five-fold corners.
 */
export function whyNoShell(fold: number): string {
  if (fold <= 2) return "A DIMER HAS NO CORNER · RINGS OF 3, 4 OR 5 CLOSE INTO SHELLS";
  if (fold === 6) return "HEXAMERS TILE FLAT · A CLOSED SHELL NEEDS TWELVE PENTAMERS";
  return "NO PLATONIC SHELL HAS THAT CORNER";
}

const GROUP_CACHE = new Map<Shell, Mat3[]>();

/** Every rotation of a Platonic group, closed from its generators. */
export function rotationGroup(shell: Shell): Mat3[] {
  const hit = GROUP_CACHE.get(shell);
  if (hit) return hit;
  const gens = shell === "T" ? [C2Z, C3_111] : shell === "O" ? [C4Z, C3_111] : [C2Z, C3_111, C5];
  const ops = closeGroup(gens, 120);
  GROUP_CACHE.set(shell, ops);
  return ops;
}

function apply(m: Mat3, v: Vec3): Vec3 {
  return [
    m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
    m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
    m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
  ];
}

/** The axis a capsomer sits on, in the orientation the generators use. */
function capsomerAxis(shell: Shell): Vec3 {
  if (shell === "T") return [1, 1, 1];
  if (shell === "O") return [0, 0, 1];
  return [0, 1, PHI];
}

const SITE_CACHE = new Map<Shell, Vec3[]>();

/**
 * Where the capsomers go: the orbit of one capsomer axis under the group,
 * normalised. That orbit IS the Platonic solid's vertex set — four for the
 * tetrahedron, six for the octahedron, twelve for the icosahedron — and it is
 * computed rather than listed, the same way shape.ts computes a cell's arms.
 */
export function capsomerSites(shell: Shell): Vec3[] {
  const hit = SITE_CACHE.get(shell);
  if (hit) return hit;
  const a = capsomerAxis(shell);
  const n = Math.hypot(a[0], a[1], a[2]);
  const unit: Vec3 = [a[0] / n, a[1] / n, a[2] / n];
  const out: Vec3[] = [];
  for (const m of rotationGroup(shell)) {
    const v = apply(m, unit);
    if (!out.some((u) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < 1e-6)) out.push(v);
  }
  SITE_CACHE.set(shell, out);
  return out;
}

/** The solid's edges: every pair of vertices at the shortest distance there is. */
export function solidEdges(shell: Shell): Array<[number, number]> {
  const v = capsomerSites(shell);
  let shortest = Infinity;
  for (let i = 0; i < v.length; i++) {
    for (let j = i + 1; j < v.length; j++) {
      shortest = Math.min(shortest, Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]));
    }
  }
  const out: Array<[number, number]> = [];
  for (let i = 0; i < v.length; i++) {
    for (let j = i + 1; j < v.length; j++) {
      const d = Math.hypot(v[i][0] - v[j][0], v[i][1] - v[j][1], v[i][2] - v[j][2]);
      if (d < shortest * 1.001) out.push([i, j]);
    }
  }
  return out;
}

/** The highest rotational order anywhere in a group. */
export function highestOrder(ops: readonly Mat3[]): number {
  let best = 1;
  for (const m of ops) best = Math.max(best, rotationOrder(m));
  return best;
}

/** Spin a point for drawing: about y by `a`, then tilted about x by `b`. */
export function spin(v: Vec3, a: number, b: number): Vec3 {
  const r = multiply(rotationAbout([1, 0, 0], b), rotationAbout([0, 1, 0], a));
  return apply(r, v);
}

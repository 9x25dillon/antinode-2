// mem0ry.ts — the maths of MeM0_ rY, the field of efficiency and optimism.
//
// docs/MEM0RY_FIELD.txt is the design and its reasons. This file is the pure
// half: every generator's equation, written once, with no knowledge of the
// game. game/mem0ry.ts wires it to a run.
//
// These are game mechanics INSPIRED by theories of consciousness (Orch-OR,
// IIT, the global workspace, predictive processing, and the rest). None of the
// theories is established and several disagree; we borrow the shape of each
// idea, the way the sequel borrows a feel from flOw. The maths itself is
// standard and is tested as maths.
//
// Pure functions over plain numbers. Game units: seconds, grid cells.

import { symmetricEigen } from "./linalg.js";

const TAU = 2 * Math.PI;

export function sigmoid(x: number): number {
  return 1 / (1 + Math.exp(-x));
}

// ── the field ───────────────────────────────────────────────────────────────

/** One plane's grid, row-major, `nx * ny` cells. Plain numbers so it saves. */
export interface Grid { nx: number; ny: number; v: number[] }

export function newGrid(nx: number, ny: number): Grid {
  return { nx, ny, v: new Array(nx * ny).fill(0) };
}

/**
 * One explicit step of screened diffusion with no-flux walls:
 *
 *     dM/dt = D * Lap(M) - M / tau + S
 *
 * `src` is added per cell (same layout as the grid) and may be shorter than
 * the grid's cells — missing entries are zero. Stable while D*dt <= 1/4.
 */
export function diffuse(g: Grid, D: number, tau: number, src: ArrayLike<number>, dt: number): void {
  const { nx, ny, v } = g;
  const out = new Array<number>(v.length);
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      const c = v[k];
      const l = i > 0 ? v[k - 1] : c;
      const r = i < nx - 1 ? v[k + 1] : c;
      const u = j > 0 ? v[k - nx] : c;
      const d = j < ny - 1 ? v[k + nx] : c;
      const lap = l + r + u + d - 4 * c;
      out[k] = Math.max(0, c + dt * (D * lap - c / tau + (src[k] ?? 0)));
    }
  }
  for (let k = 0; k < v.length; k++) v[k] = out[k];
}

/** Screening length: how far one source reaches, in cells. */
export function screening(D: number, tau: number): number {
  return Math.sqrt(D * tau);
}

/** The steady field can never exceed this when every source is <= sMax. */
export function fieldBound(tau: number, sMax: number): number {
  return tau * sMax;
}

// ── 4.1 microtubules: dynamic instability (Dogterom & Leibler 1993) ─────────

export interface Tube { L: number; growing: boolean }

/** Mean drift of a two-state tube. Negative: bounded lengths. */
export function drift(vg: number, vs: number, fc: number, fr: number): number {
  return (vg * fr - vs * fc) / (fc + fr);
}

/** Mean length in the bounded phase, or Infinity when it grows without limit. */
export function meanLength(vg: number, vs: number, fc: number, fr: number): number {
  const den = vs * fc - vg * fr;
  return den > 0 ? (vg * vs) / den : Infinity;
}

/** Advance tubes one step. `rand` draws in [0, 1). Returns how many grow. */
export function stepTubes(
  tubes: Tube[], vg: number, vs: number, fc: number, fr: number, dt: number, rand: () => number,
): number {
  let growing = 0;
  for (const t of tubes) {
    if (t.growing) { if (rand() < fc * dt) t.growing = false; }
    else if (rand() < fr * dt) t.growing = true;
    t.L = Math.max(0, t.L + (t.growing ? vg : -vs) * dt);
    if (t.L === 0) t.growing = true;   // a tube that shrank away nucleates again
    if (t.growing) growing++;
  }
  return growing;
}

// ── 4.1 Orch-OR: coherence and objective reduction ──────────────────────────

/**
 * Decoherence rate. Warm water decoheres faster: one e-fold per 10 C above
 * 25 C. `extra` is any other loss (a hit, being between planes).
 */
export function decoherence(gamma0: number, tC: number, extra = 0): number {
  return gamma0 * Math.exp((tC - 25) / 10) + extra;
}

/** Penrose's tau = hbar / E_G, with E_G proportional to the coherent mass C:
 *  tau = H / C, H = hbar / eps_g in tubulin*seconds. */
export function reductionTime(H: number, C: number): number {
  return C > 0 ? H / C : Infinity;
}

// ── 4.2 synchrony: Kuramoto oscillators ─────────────────────────────────────

/** r e^{i psi} = mean of e^{i theta}. */
export function order(theta: readonly number[]): { r: number; psi: number } {
  const n = theta.length;
  if (n === 0) return { r: 0, psi: 0 };
  let c = 0, s = 0;
  for (const t of theta) { c += Math.cos(t); s += Math.sin(t); }
  return { r: Math.hypot(c, s) / n, psi: Math.atan2(s, c) };
}

/** One Euler step of d theta_i/dt = omega_i + K r sin(psi - theta_i).
 *  Phases are kept in [0, 2 pi). Returns the order parameter used. */
export function kuramoto(theta: number[], omega: readonly number[], K: number, dt: number): { r: number; psi: number } {
  const o = order(theta);
  for (let i = 0; i < theta.length; i++) {
    const t = theta[i] + (omega[i] + K * o.r * Math.sin(o.psi - theta[i])) * dt;
    theta[i] = ((t % TAU) + TAU) % TAU;
  }
  return o;
}

/** Infinite-N steady state for a Lorentzian of half-width gamma:
 *  K_c = 2 gamma and r = sqrt(1 - K_c / K) above it. */
export function lockedOrder(K: number, gamma: number): number {
  const Kc = 2 * gamma;
  return K > Kc ? Math.sqrt(1 - Kc / K) : 0;
}

/** CEMI: amplitude of N unit sources summed with their phases, |sum e^{i theta}|.
 *  N r exactly: sqrt(N)-ish when incoherent, N when locked. */
export function coherentAmplitude(theta: readonly number[]): number {
  return order(theta).r * theta.length;
}

// ── 4.3 global workspace: ignition with adaptation ──────────────────────────

export interface Workspace { w: number; a: number }

export const WORKSPACE = { tauW: 0.3, beta: 8, J: 1.1, theta: 0.7, gA: 0.8, tauA: 3 };

/** One step. Returns true on the frame it ignites (crosses 0.5 upward). */
export function workspaceStep(ws: Workspace, input: number, dt: number, p = WORKSPACE): boolean {
  const before = ws.w;
  const drive = sigmoid(p.beta * (p.J * ws.w + input - p.theta - p.gA * ws.a));
  ws.w += ((-ws.w + drive) / p.tauW) * dt;
  ws.a += ((ws.w - ws.a) / p.tauA) * dt;
  return before <= 0.5 && ws.w > 0.5;
}

// ── 4.5 dendritic integration: coincidence ──────────────────────────────────

/** A burst needs top-down (apical) AND bottom-up (basal), both in [0, 1].
 *  `coupled` is 0 under the anaesthetic (between planes). */
export function burst(apical: number, basal: number, coupled: number, k = 10): number {
  return coupled * sigmoid(k * (apical - 0.5)) * sigmoid(k * (basal - 0.5));
}

// ── 4.6 criticality ─────────────────────────────────────────────────────────

/** Peaks at 1 when the branching ratio is exactly 1. */
export function criticality(sigma: number, s = 0.25): number {
  if (!(sigma > 0)) return 0;
  const l = Math.log(sigma);
  return Math.exp(-(l * l) / (2 * s * s));
}

/** Beggs–Plenz estimator over time bins: sum n[t+1] / sum n[t], counting only
 *  bins with activity as ancestors. 1 when there is nothing to judge. */
export function branchingRatio(bins: readonly number[]): number {
  let anc = 0, des = 0;
  for (let i = 0; i + 1 < bins.length; i++) {
    if (bins[i] > 0) { anc += bins[i]; des += bins[i + 1]; }
  }
  return anc > 0 ? des / anc : 1;
}

// ── 4.7 PCI: Lempel–Ziv complexity ──────────────────────────────────────────

/** LZ76 phrase count (Kaspar & Schuster's algorithm). */
export function lz76(s: readonly number[]): number {
  const n = s.length;
  if (n < 2) return n;
  let i = 0, k = 1, l = 1, c = 1, kmax = 1;
  for (;;) {
    if (s[i + k - 1] === s[l + k - 1]) {
      k++;
      if (l + k > n) { c++; break; }
    } else {
      if (k > kmax) kmax = k;
      i++;
      if (i === l) {
        c++;
        l += kmax;
        if (l + 1 > n) break;
        i = 0; k = 1; kmax = 1;
      } else k = 1;
    }
  }
  return c;
}

/** Normalised complexity: LZ76 * log_k(n) / n, clamped to [0, 1].
 *  0.5 until there is enough to judge. */
export function complexity(s: readonly number[], alphabet: number): number {
  const n = s.length;
  if (n < 16) return 0.5;
  return Math.min(1, (lz76(s) * Math.log(n)) / Math.log(alphabet) / n);
}

/** The clinical cutoff PCI* ~ 0.31 (Casarotto 2016), used as a gate. */
export const PCI_STAR = 0.31;
export function complexityGate(pci: number, width = 0.05): number {
  return sigmoid((pci - PCI_STAR) / width);
}

// ── 4.8 IIT: a Phi proxy over what you built ────────────────────────────────

/**
 * Integration: the Fiedler value of the normalised Laplacian of the graph
 * (edge when two points are within `reach`). 0 when any cut is free — an
 * isolated node, or the graph falling into pieces. Differentiation: the
 * normalised entropy of the phases in six bins. Phi' = lambda2 (0.3 + 0.7 H).
 */
export function phiProxy(
  pts: readonly { x: number; y: number; z: number }[], phases: readonly number[], reach: number,
): number {
  const n = pts.length;
  if (n < 2) return 0;
  const A: number[][] = pts.map(() => new Array(n).fill(0));
  const deg = new Array(n).fill(0);
  for (let i = 0; i < n; i++) {
    for (let j = i + 1; j < n; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y, pts[i].z - pts[j].z);
      if (d < reach) { A[i][j] = A[j][i] = 1; deg[i]++; deg[j]++; }
    }
  }
  if (deg.some((d) => d === 0)) return 0;
  const L = A.map((row, i) => row.map((a, j) => (i === j ? 1 : 0) - a / Math.sqrt(deg[i] * deg[j])));
  const lam2 = Math.max(0, symmetricEigen(L).values[1]);
  return lam2 * (0.3 + 0.7 * phaseEntropy(phases));
}

export function phaseEntropy(phases: readonly number[], bins = 6): number {
  const n = phases.length;
  if (n < 2) return 0;
  const h = new Array(bins).fill(0);
  for (const p of phases) {
    const t = ((p % TAU) + TAU) % TAU;
    h[Math.min(bins - 1, Math.floor((t / TAU) * bins))]++;
  }
  let H = 0;
  for (const c of h) if (c > 0) { const q = c / n; H -= q * Math.log(q); }
  return H / Math.log(bins);
}

// ── 4.9 predictive processing: free energy ──────────────────────────────────

export interface Belief { mu: number; pi: number; F: number }

/** Gaussian variational free energy for one observation. */
export function freeEnergy(eps: number, pi: number): number {
  return 0.5 * pi * eps * eps - 0.5 * Math.log(pi);
}

/** Update the belief with one observation; `F` is a running average. */
export function observe(b: Belief, obs: number, kappa = 0.3, rate = 0.1, avg = 0.15): void {
  const eps = obs - b.mu;
  b.mu += (kappa * b.pi * eps) / (1 + b.pi);
  b.pi = Math.min(20, Math.max(0.05, b.pi + rate * (1 / Math.max(0.05, eps * eps) - b.pi)));
  b.F += avg * (freeEnergy(eps, b.pi) - b.F);
}

/** How unsurprised you are, in (0, 1). */
export function calm(F: number): number {
  return sigmoid(-(F - 0.5));
}

// ── 4.10 attention schema ───────────────────────────────────────────────────

/** Smaller self-model error -> closer to 1. */
export function selfModel(err: number, e0 = 0.2): number {
  return 1 / (1 + err / e0);
}

// ── 5. what M buys ──────────────────────────────────────────────────────────

/** Efficiency: saturating, never reaching etaMax. */
export function efficiency(M: number, etaMax = 0.6, half = 0.8): number {
  return M > 0 ? (etaMax * M) / (M + half) : 0;
}

/** Optimism from the reserve, in [0, 1). */
export function optimism(R: number, R0 = 40): number {
  return R > 0 ? Math.tanh(R / R0) : 0;
}

export const GOLDEN = (1 + Math.sqrt(5)) / 2;

/** What the k-th continue costs: R0 * phi^k. */
export function continueCost(k: number, R0 = 40): number {
  return R0 * GOLDEN ** k;
}

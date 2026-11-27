// mem0ry.ts — MeM0_ rY, the field of efficiency and optimism, wired to a run.
//
// The design is docs/MEM0RY_FIELD.txt; the maths is src/mem0ry.ts. Every
// generator there is a small dynamical system here, fed by what the run is
// doing, and all of them feed one screened-diffusion field M per plane.
//
// THE PHYSICS RULE HOLDS. M never moves anything. It changes numbers only:
// what stamina costs, how fast it comes back, how long a hold must last, and a
// reserve that can pay for one more life. The acoustic field is still the only
// force in the game.
//
// Its randomness is its own stream (`seed`), so adding the field did not
// change a single draw of `run.rand` and every older test plays as it did.

import {
  type Belief, type Grid, type Tube, type Workspace,
  burst, calm, coherentAmplitude, complexity, complexityGate, continueCost,
  criticality, decoherence, diffuse, efficiency, kuramoto, newGrid, observe, optimism,
  phiProxy, selfModel, stepTubes, workspaceStep,
} from "../src/mem0ry.js";
import type { Shell } from "../src/platonic.js";
import type { Input, Run } from "./run.js";
import { rng } from "./wave.js";
import { shellOf } from "./protein.js";
import { waterLayer } from "./vesicle.js";

// ── the numbers (docs/MEM0RY_FIELD.txt, section 11) ─────────────────────────

/** The grid over the whole channel, per plane: 100 um cells. */
export const NX = 42;
export const NY = 30;
const CH_W = 4200e-6;   // = run.CHANNEL_W; restated so this module has no
const CH_H = 3000e-6;   // top-level dependency on run.ts (it imports us)
export const D_M = 0.8;          // cells^2 / s
export const TAU_M = 6;          // s

export const N_MT_MAX = 8;
export const V_G = 0.6, V_S = 6;             // rings / s
export const F_C0 = 0.02, F_R = 0.05;        // 1 / s
export const K_STAB = 0.5;
export const H_OR = 400;                     // hbar / eps_g, tubulin * s
export const GAMMA_0 = 0.05;                 // 1 / s at 25 C
export const GAMMA_BETWEEN = 8;
export const OR_DEPOSIT = 0.06;              // field per coherent tubulin, at the moment

export const OMEGA0 = 2 * Math.PI;           // rad / s
export const PITCH: Readonly<Record<Shell, number>> = { T: -0.08, O: 0, I: 0.06 };
export const K0 = 0.2, K_GAIN = 2.5, K_MAX = 2.5;

export const SHELL_SOURCE = 8;
export const DIT_SOURCE = 6;
/** 4.4 recurrent processing: per body your hand holds, up to RPT_CAP of them. */
export const RPT_SOURCE = 3;
export const RPT_CAP = 3;
/** The least criticality can multiply by: missing is punished, not fatal. */
export const CRIT_FLOOR = 0.3;
/** Pseudo-counts that pull the branching ratio toward 1 when there is little to judge. */
export const SIGMA_PRIOR = 2;
export const BROADCAST = 0.004;

export const RHO = 0.5;
export const TAU_R = 600;
export const R0 = 40;
/** What the first continue costs; each after it costs GOLDEN times more.
 *  Tuned from bot play: a good five minutes earns about one. */
export const CONTINUE_BASE = 25;
export const ETA_MAX = 0.6;

/** One habit symbol every this many seconds; this many kept for PCI. */
export const SYMBOL_EVERY = 0.25;
export const SYMBOLS = 96;
export const ALPHABET = 20;
/** Activity bins for the branching ratio. */
export const BIN = 0.5;
export const BINS = 20;
/** Shells this close (with planes counted as distance) are joined, for Phi. */
export const PHI_REACH = 300e-6;
export const PLANE_GAP = 150e-6;
/** Rung the microtubules start at: PROTEIN. */
export const TUBE_RUNG = 2;

// ── the state ───────────────────────────────────────────────────────────────

export interface Oscillator { id: number; theta: number }

export interface Mem0ry {
  /** Its own random stream's state. */
  seed: number;
  /** One field per plane. */
  planes: Grid[];
  // 4.1 microtubules and Orch-OR
  tubes: Tube[];
  coherent: number;
  action: number;
  moments: number;
  pulse: number;
  // 4.2 synchrony
  shells: Oscillator[];
  r: number;
  K: number;
  locked: boolean;
  // 4.3 workspace
  ws: Workspace;
  ignitions: number;
  // 4.5 dendrites
  apical: number;
  basal: number;
  /** 4.4: bodies your hand holds this frame, capped. */
  echo: number;
  // 4.6 criticality: causes and consequences per bin
  bins: number[];
  causes: number[];
  binT: number;
  sigma: number;
  // 4.7 complexity
  symbols: number[];
  symT: number;
  symbolNow: number;
  pci: number;
  // 4.8 integration
  phi: number;
  phiT: number;
  // 4.9 prediction
  belief: Belief;
  obsT: number;
  // 4.10 self-model
  schema: number;
  selfErr: number;
  // what it buys
  quality: number;
  here: number;
  eta: number;
  reserve: number;
  omega: number;
  continues: number;
}

export function newMem0ry(seed: number, planes = 1): Mem0ry {
  return {
    seed: seed >>> 0,
    planes: Array.from({ length: Math.max(1, planes) }, () => newGrid(NX, NY)),
    tubes: [],
    coherent: 0, action: 0, moments: 0, pulse: 0,
    shells: [], r: 0, K: K0, locked: false,
    ws: { w: 0, a: 0 }, ignitions: 0,
    apical: 0, basal: 0, echo: 0,
    bins: [], causes: [], binT: 0, sigma: 1,
    symbols: [], symT: 0, symbolNow: 0, pci: 0.5,
    phi: 0, phiT: 0,
    belief: { mu: 0, pi: 1, F: 0.5 }, obsT: 0,
    schema: 0, selfErr: 0,
    quality: 1, here: 0, eta: 0, reserve: 0, omega: 0, continues: 0,
  };
}

// ── where things are on the grid ────────────────────────────────────────────

export function cellOf(x: number, y: number): number {
  const i = Math.min(NX - 1, Math.max(0, Math.floor((x / CH_W) * NX)));
  const j = Math.min(NY - 1, Math.max(0, Math.floor((y / CH_H) * NY)));
  return j * NX + i;
}

/** M at a point of a plane. */
export function fieldAt(m: Mem0ry, x: number, y: number, layer: number): number {
  const g = m.planes[layer];
  return g ? g.v[cellOf(x, y)] : 0;
}

// ── the habit stream ────────────────────────────────────────────────────────

/**
 * What was done this frame, as a symbol in [0, ALPHABET): which way you were
 * going (still, or one of four) times what your hand was doing (open, gripping,
 * firing, or a burst / plane change). Gripping while you roam is varied play;
 * standing still holding fire is one symbol over and over, and reads as spam.
 */
function symbolFor(input: Input): number {
  const { x, y } = input.move;
  const way = Math.hypot(x, y) < 0.2 ? 0 : Math.abs(x) > Math.abs(y) ? (x > 0 ? 1 : 2) : (y > 0 ? 3 : 4);
  const f = input.fire;
  const hand = input.dash || input.rise ? 3 : f && (f.x !== 0 || f.y !== 0) ? 2 : input.grip ? 1 : 0;
  return hand * 5 + way;
}

const CAUSE = new Set(["fling", "cavitate", "kill"]);
const CONSEQUENCE = new Set(["shot-hit", "shot-king", "kill"]);
const NEAR = new Set(["hit", "kill", "strike", "shot-hit", "cavitate", "guard"]);

function angleDiff(a: number, b: number): number {
  const d = ((a - b + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI;
  return d;
}

/** A small stable per-id detune, so two shells of one kind are not identical. */
function detune(id: number): number {
  const h = Math.imul(id + 0x9e37, 0x85ebca6b) >>> 0;
  return ((h % 1000) / 1000 - 0.5) * 0.04;
}

// ── one frame ───────────────────────────────────────────────────────────────

/**
 * Advance the field one frame. Reads this frame's events (call it after the
 * frame's other steps and before the surface drains them).
 */
export function mem0ryStep(run: Run, input: Input, dt: number): void {
  const m = run.mem0ry;
  const draw = rng(m.seed);
  const planes = Math.max(1, run.world.mode);
  while (m.planes.length < planes) m.planes.push(newGrid(NX, NY));
  if (m.planes.length > planes) m.planes.length = planes;
  const you = run.you;
  const layer = Math.min(planes - 1, Math.max(0, waterLayer(run)));
  const between = run.layer < 0;
  const here = cellOf(you.x, you.y);

  // ---- what happened this frame ----
  let causes = 0, consequences = 0, near = 0, hit = false;
  for (const e of run.events) {
    if (CAUSE.has(e.kind)) causes++;
    if (CONSEQUENCE.has(e.kind)) consequences++;
    if (e.kind === "hit") hit = true;
    if (NEAR.has(e.kind) && "x" in e && "y" in e
      && Math.hypot((e as { x: number }).x - you.x, (e as { y: number }).y - you.y) < 220e-6) near++;
  }

  // ---- 4.7 the habit stream and its complexity ----
  // The window's symbol is its most active frame: a burst outranks a shot,
  // a shot a grip, a grip an open hand.
  const sym = symbolFor(input);
  if (Math.floor(sym / 5) >= Math.floor(m.symbolNow / 5)) m.symbolNow = sym;
  m.symT += dt;
  if (m.symT >= SYMBOL_EVERY) {
    m.symT -= SYMBOL_EVERY;
    m.symbols.push(m.symbolNow);
    if (m.symbols.length > SYMBOLS) m.symbols.splice(0, m.symbols.length - SYMBOLS);
    m.symbolNow = 0;
    m.pci = complexity(m.symbols, ALPHABET);
  }
  const gate = complexityGate(m.pci);

  // ---- 4.6 criticality: consequences per cause ----
  if (m.bins.length === 0) { m.bins.push(0); m.causes.push(0); }
  m.bins[m.bins.length - 1] += consequences;
  m.causes[m.causes.length - 1] += causes;
  m.binT += dt;
  if (m.binT >= BIN) {
    m.binT -= BIN;
    const c = m.causes.reduce((a, b) => a + b, 0);
    const q = m.bins.reduce((a, b) => a + b, 0);
    m.sigma = (q + SIGMA_PRIOR) / (c + SIGMA_PRIOR);
    m.bins.push(0); m.causes.push(0);
    if (m.bins.length > BINS) { m.bins.shift(); m.causes.shift(); }
  }
  const crit = CRIT_FLOOR + (1 - CRIT_FLOOR) * criticality(m.sigma);

  // ---- 4.9 prediction: how many hunters are about ----
  m.obsT += dt;
  if (m.obsT >= 0.5) {
    m.obsT -= 0.5;
    let live = 0;
    for (const e of run.entities) if (e.faction === "beast") live++;
    observe(m.belief, live / 4);
  }
  const unsurprised = calm(m.belief.F);

  // ---- 4.10 self-model: a schema of where your hand points ----
  const att = Math.atan2(run.aim.y - you.y, run.aim.x - you.x);
  m.schema += angleDiff(att, m.schema) * Math.min(1, dt / 0.4);
  m.selfErr += (Math.abs(angleDiff(att, m.schema)) / Math.PI - m.selfErr) * Math.min(1, dt / 2);
  const self = selfModel(m.selfErr);

  // ---- 4.1 microtubules and objective reduction ----
  if (run.epoch >= TUBE_RUNG) {
    const want = Math.min(N_MT_MAX, 2 + run.assemblies.length);
    while (m.tubes.length < want) m.tubes.push({ L: 5 + draw() * 10, growing: true });
    const fc = F_C0 / (1 + K_STAB * m.here);
    const growing = stepTubes(m.tubes, V_G, V_S, fc, F_R, dt, draw);
    const gamma = decoherence(GAMMA_0, run.wave.tC, between ? GAMMA_BETWEEN : 0);
    if (hit) m.coherent *= 0.3;
    m.coherent = Math.max(0, m.coherent + (13 * V_G * growing - gamma * m.coherent) * dt);
    m.action += (m.coherent / H_OR) * dt;
    if (m.action >= 1) {
      m.moments++;
      m.pulse = Math.min(1.5, m.pulse + m.coherent / 250);
      if (!between) m.planes[layer].v[here] += OR_DEPOSIT * m.coherent;
      run.events.push({ kind: "moment", x: you.x, y: you.y, size: m.coherent });
      m.coherent = 0;
      m.action = 0;
    }
  }
  m.pulse *= Math.exp(-dt);

  // ---- 4.2 synchrony over the finished shells ----
  const done = run.assemblies.filter((a) => a.done && shellOf(a) !== null);
  const ids = new Set(done.map((a) => a.id));
  m.shells = m.shells.filter((o) => ids.has(o.id));
  for (const a of done) {
    if (!m.shells.some((o) => o.id === a.id)) m.shells.push({ id: a.id, theta: draw() * 2 * Math.PI });
  }
  const byId = new Map(done.map((a) => [a.id, a]));
  if (m.shells.length > 0) {
    let atShells = 0;
    for (const o of m.shells) {
      const a = byId.get(o.id)!;
      atShells += fieldAt(m, a.x, a.y, Math.max(0, a.layer));
    }
    m.K = Math.min(K_MAX, K0 + K_GAIN * (atShells / m.shells.length));
    const theta = m.shells.map((o) => o.theta);
    const omega = m.shells.map((o) => OMEGA0 * (1 + PITCH[shellOf(byId.get(o.id)!)!] + detune(o.id)));
    m.r = kuramoto(theta, omega, m.K, dt).r;
    m.shells.forEach((o, i) => { o.theta = theta[i]; });
    const lockedNow = m.shells.length >= 2 && m.r > 0.9;
    if (lockedNow && !m.locked) run.events.push({ kind: "sync", n: m.shells.length });
    m.locked = lockedNow;
  } else { m.r = 0; m.K = K0; m.locked = false; }

  // ---- 4.8 integration over the shells (twice a second: an eigenproblem) ----
  m.phiT += dt;
  if (m.phiT >= 0.5) {
    m.phiT -= 0.5;
    const pts = m.shells.map((o) => { const a = byId.get(o.id)!; return { x: a.x, y: a.y, z: a.layer * PLANE_GAP }; });
    m.phi = phiProxy(pts, m.shells.map((o) => o.theta), PHI_REACH);
  }

  // ---- 4.3 the workspace ----
  if (workspaceStep(m.ws, 0.6 * m.r + 0.5 * Math.min(1, m.pulse), dt)) {
    m.ignitions++;
    run.events.push({ kind: "ignite", x: you.x, y: you.y });
  }

  // ---- 4.5 dendrites: intent and world, coincident ----
  const intent = input.grip || (!!input.fire && (input.fire.x !== 0 || input.fire.y !== 0)) ? 1 : 0;
  m.apical += (intent - m.apical) * Math.min(1, dt / 0.5);
  m.basal = Math.min(1, m.basal * Math.exp(-dt / 1.5) + 0.35 * near);
  const dit = burst(m.apical, m.basal, between ? 0 : 1);

  // ---- 4.4 recurrent processing: what your hand holds answers back ----
  // Lamme: a feed-forward sweep is not enough; the loop closing is. Your field
  // goes out, a held body sits in it and scatters it back. Holding is the
  // game's first verb, so this is the source that is there from the start.
  let held = 0;
  if (!between) for (const e of run.entities) if (e.held > 0 && e.layer === run.layer) held++;
  m.echo = Math.min(RPT_CAP, held);

  // ---- the sources, and the field ----
  const integ = m.shells.length < 2 ? 1 : 0.5 + 0.5 * Math.min(1, m.phi * 2);
  const Q = crit * gate * integ * (0.5 + 0.5 * unsurprised) * (0.5 + 0.5 * self);
  m.quality = Q;
  const broadcast = m.ws.w > 0.5 ? BROADCAST * m.ws.w * Q : 0;
  // CEMI: |sum e^{i theta}| / N = r per shell, so locked shells are loud.
  const perShell = m.shells.length > 0
    ? SHELL_SOURCE * (coherentAmplitude(m.shells.map((s) => s.theta)) / m.shells.length) * Q : 0;
  for (let p = 0; p < m.planes.length; p++) {
    const src = new Array<number>(NX * NY).fill(broadcast);
    if (p === layer && !between) src[here] += (DIT_SOURCE * dit + RPT_SOURCE * m.echo) * Q;
    for (const o of m.shells) {
      const a = byId.get(o.id)!;
      if (a.layer !== p) continue;
      src[cellOf(a.x, a.y)] += perShell;
    }
    diffuse(m.planes[p], D_M, TAU_M, src, dt);
  }

  // ---- what it buys ----
  m.here = between ? m.here * Math.exp(-dt) : m.planes[layer].v[here];
  m.eta = efficiency(m.here, ETA_MAX);
  m.reserve = Math.max(0, m.reserve + (RHO * m.here * gate - m.reserve / TAU_R) * dt);
  m.omega = optimism(m.reserve, R0);
  m.seed = draw.state;
}

// ── spending it ─────────────────────────────────────────────────────────────

/** What the next continue costs. */
export function nextCost(run: Run): number {
  return continueCost(run.mem0ry.continues, CONTINUE_BASE);
}

/**
 * The wave remembers itself. Called where the run would end: if the reserve
 * holds what the next continue costs, it is paid and the run goes on.
 */
export function remember(run: Run): boolean {
  const m = run.mem0ry;
  const cost = nextCost(run);
  if (m.reserve < cost) return false;
  m.reserve -= cost;
  m.continues++;
  m.omega = optimism(m.reserve, R0);
  run.events.push({ kind: "remembered", x: run.you.x, y: run.you.y, cost, continues: m.continues });
  return true;
}

/**
 * Stamina, rebated and boosted. `before` is the stamina before something
 * changed it: a spend is rebated by eta, a refill is boosted by omega.
 */
export function rebate(run: Run, before: number, cap: number): void {
  const w = run.wave;
  const d = w.stamina - before;
  if (d < 0) w.stamina = Math.min(cap, w.stamina - d * run.mem0ry.eta);
  else if (d > 0) w.stamina = Math.min(cap, w.stamina + d * run.mem0ry.omega);
}

/** How long a hold must last, times this. */
export function holdScale(run: Run): number {
  return 1 - run.mem0ry.eta / 2;
}

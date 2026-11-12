// app/life.ts — drawing the ladder from crystal to life.
//
// Chains, rings and shells (game/protein.ts) drawn as what they are: beads on a
// string that curl into a ring as they fold, rings that sit on the corners of a
// Platonic solid, and the solid itself turning slowly in the water — its
// vertices computed from the rotation group in src/platonic.ts, never drawn by
// hand. The big moments (a new rung, a shell closing, the first capsid) are
// drawn here too, in screen space.

import { type Run } from "../game/run.js";
import { RUNGS, RUNG_LINES, particleOfAssembly, shellOf } from "../game/protein.js";
import { type Shell, SHELLS, capsomerSites, solidEdges, spin } from "../src/platonic.js";

const MONO = `"IBM Plex Mono", ui-monospace, Menlo, monospace`;
const PX = 1e6;

/** A colour per chiral point group, so a chain shows what it repeats. */
const GROUP_RGB: Readonly<Record<string, string>> = {
  "1": "200,210,220", "2": "120,225,245", "222": "120,190,255", "4": "160,255,214",
  "422": "110,240,170", "3": "255,140,190", "32": "255,120,150", "6": "190,150,255",
  "622": "170,120,255", "23": "255,201,74", "432": "255,170,90",
};
export function groupRgb(hm: string): string { return GROUP_RGB[hm] ?? "220,230,240"; }

/** Gold for five-fold: the colour of the thing no crystal can make. */
const FIVE = "255,214,110";

function ringColour(fold: number, hm: string): string {
  return fold === 5 ? FIVE : groupRgb(hm);
}

/** Bead positions for a chain `folding` of the way into a ring of k. */
function beads(k: number, folding: number, ang: number, s: number): Array<[number, number]> {
  const e = folding * folding * (3 - 2 * folding);
  const r = s / (2 * Math.sin(Math.PI / Math.max(3, k)));
  const out: Array<[number, number]> = [];
  for (let i = 0; i < k; i++) {
    const lx = (i - (k - 1) / 2) * s, ly = Math.sin(i * 1.3 + ang * 2) * s * 0.3 * (1 - e);
    const a = ang + (i / k) * Math.PI * 2;
    const rx = Math.cos(a) * r, ry = Math.sin(a) * r;
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const sx = lx * ca - ly * sa, sy = lx * sa + ly * ca;
    out.push([sx + (rx - sx) * e, sy + (ry - sy) * e]);
  }
  return out;
}

/** A closed polygon of k beads: a ring, or a capsomer on a shell. */
function drawRing(g: CanvasRenderingContext2D, x: number, y: number, k: number, r: number, ang: number, rgb: string, a: number): void {
  g.strokeStyle = `rgba(${rgb},${(0.85 * a).toFixed(3)})`;
  g.lineWidth = 1.4;
  g.beginPath();
  for (let i = 0; i <= k; i++) {
    const t = ang + (i / k) * Math.PI * 2;
    const px = x + Math.cos(t) * r, py = y + Math.sin(t) * r;
    if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
  }
  g.stroke();
  g.fillStyle = `rgba(${rgb},${a.toFixed(3)})`;
  for (let i = 0; i < k; i++) {
    const t = ang + (i / k) * Math.PI * 2;
    g.beginPath(); g.arc(x + Math.cos(t) * r, y + Math.sin(t) * r, Math.max(1.4, r * 0.28), 0, Math.PI * 2); g.fill();
  }
}

/**
 * A Platonic solid, turning: its edges, and a capsomer on each of the first
 * `filled` corners. The corners are the orbit of one capsomer axis under the
 * rotation group, so the picture is the group.
 */
export function drawSolid(
  g: CanvasRenderingContext2D, shell: Shell, x: number, y: number, R: number,
  turn: number, filled: number, rgb: string, alpha: number,
): void {
  const verts = capsomerSites(shell).map((v) => spin(v, turn, 0.45 + 0.2 * Math.sin(turn * 0.3)));
  const fold = SHELLS[shell].fold;
  for (const [i, j] of solidEdges(shell)) {
    const za = (verts[i][2] + verts[j][2]) / 2;
    const depth = 0.45 + 0.55 * (za + 1) / 2;
    g.strokeStyle = `rgba(${rgb},${(alpha * depth * 0.75).toFixed(3)})`;
    g.lineWidth = 1 + depth;
    g.beginPath();
    g.moveTo(x + verts[i][0] * R, y + verts[i][1] * R);
    g.lineTo(x + verts[j][0] * R, y + verts[j][1] * R);
    g.stroke();
  }
  verts.forEach((v, i) => {
    const depth = 0.4 + 0.6 * (v[2] + 1) / 2;
    const vx = x + v[0] * R, vy = y + v[1] * R;
    if (i < filled) {
      drawRing(g, vx, vy, fold, Math.max(2.5, R * 0.16), turn * 1.7 + i, rgb, alpha * depth);
    } else {
      g.fillStyle = `rgba(${rgb},${(alpha * depth * 0.3).toFixed(3)})`;
      g.beginPath(); g.arc(vx, vy, 1.6, 0, Math.PI * 2); g.fill();
    }
  });
}

/** Every chain, ring and shell in the water. World pixels, camera already set. */
export function drawAssemblies(g: CanvasRenderingContext2D, run: Run, viewPlane: number, t: number): void {
  for (const a of run.assemblies) {
    const x = a.x * PX, y = a.y * PX;
    const near = Math.max(0.18, 1 - Math.abs(a.layer - viewPlane) * 0.7);
    const rgb = ringColour(a.fold, a.group);
    const r = particleOfAssembly(a).radius * PX;
    if (a.held > 0 && !a.done) {
      g.strokeStyle = `rgba(255,255,255,${(0.25 * near).toFixed(3)})`;
      g.lineWidth = 1;
      g.beginPath(); g.arc(x, y, r + 6 + Math.sin(t * 8) * 1.5, 0, Math.PI * 2); g.stroke();
    }
    if (a.kind === "chain" || a.kind === "ring") {
      const pts = beads(a.fold, a.kind === "ring" ? 1 : a.folding, a.spin, 6.5);
      g.strokeStyle = `rgba(${rgb},${(0.6 * near).toFixed(3)})`;
      g.lineWidth = 1.5;
      g.beginPath();
      pts.forEach(([bx, by], i) => (i === 0 ? g.moveTo(x + bx, y + by) : g.lineTo(x + bx, y + by)));
      if (a.kind === "ring") g.closePath();
      g.stroke();
      g.fillStyle = `rgba(${rgb},${(0.95 * near).toFixed(3)})`;
      for (const [bx, by] of pts) { g.beginPath(); g.arc(x + bx, y + by, 2.6, 0, Math.PI * 2); g.fill(); }
      if (a.kind === "chain") {
        // how far it has folded, as an arc closing around it
        g.strokeStyle = `rgba(255,255,255,${(0.5 * near).toFixed(3)})`;
        g.lineWidth = 1.2;
        g.beginPath(); g.arc(x, y, r + 10, -Math.PI / 2, -Math.PI / 2 + a.folding * Math.PI * 2); g.stroke();
      } else if (a.fold === 5) {
        g.globalCompositeOperation = "lighter";
        g.fillStyle = `rgba(${FIVE},${(0.16 * near).toFixed(3)})`;
        g.beginPath(); g.arc(x, y, r + 8, 0, Math.PI * 2); g.fill();
        g.globalCompositeOperation = "source-over";
      }
      continue;
    }
    const shell = shellOf(a);
    if (!shell) continue;
    const R = r * 1.25 + (a.done ? 4 + Math.sin(t * 2.2) * 1.5 : 0);
    if (a.done) {
      g.globalCompositeOperation = "lighter";
      const glow = g.createRadialGradient(x, y, 0, x, y, R * 2.2);
      glow.addColorStop(0, `rgba(${rgb},${(0.28 * near).toFixed(3)})`);
      glow.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = glow;
      g.beginPath(); g.arc(x, y, R * 2.2, 0, Math.PI * 2); g.fill();
      g.globalCompositeOperation = "source-over";
    }
    drawSolid(g, shell, x, y, R, a.spin, a.n, rgb, near * (a.done ? 1 : 0.8));
    if (!a.done) {
      g.font = `700 9px ${MONO}`;
      g.textAlign = "center";
      g.fillStyle = `rgba(${rgb},${(0.9 * near).toFixed(3)})`;
      g.fillText(`${a.n}/${SHELLS[shell].capsomers}`, x, y + R + 13);
      g.textAlign = "left";
    }
  }
}

/** The chain you are stringing: beads trailing behind you. */
export function drawChainInHand(g: CanvasRenderingContext2D, run: Run, t: number): void {
  const ch = run.chain;
  if (!ch) return;
  const x = run.you.x * PX, y = run.you.y * PX;
  const rgb = ringColour(ch.k, ch.group);
  const r = 26;
  g.strokeStyle = `rgba(${rgb},0.45)`;
  g.lineWidth = 1.2;
  g.beginPath();
  for (let i = 0; i < ch.k; i++) {
    const a = t * 1.6 + i * 0.5;
    const bx = x + Math.cos(a) * r, by = y + Math.sin(a) * r;
    if (i === 0) g.moveTo(bx, by); else g.lineTo(bx, by);
  }
  g.stroke();
  g.fillStyle = `rgba(${rgb},0.95)`;
  for (let i = 0; i < ch.k; i++) {
    const a = t * 1.6 + i * 0.5;
    g.beginPath(); g.arc(x + Math.cos(a) * r, y + Math.sin(a) * r, 3, 0, Math.PI * 2); g.fill();
  }
}

/** The ladder, bottom-centre of the HUD: how far up the universe you are. */
export function drawLadder(g: CanvasRenderingContext2D, epoch: number, W: number, H: number, t: number): void {
  g.save();
  g.font = `700 9px ${MONO}`;
  g.textAlign = "left";
  const gap = 14;
  const widths = RUNGS.map((r) => g.measureText(r).width);
  const total = widths.reduce((s, w) => s + w, 0) + gap * (RUNGS.length - 1);
  let x = (W - total) / 2;
  const y = H - 52;
  RUNGS.forEach((r, i) => {
    const on = i <= epoch;
    const now = i === epoch;
    g.fillStyle = now
      ? `rgba(255,236,170,${(0.75 + 0.25 * Math.sin(t * 3)).toFixed(3)})`
      : on ? "rgba(160,255,214,0.75)" : "rgba(120,150,170,0.32)";
    g.fillText(r, x, y);
    if (i < RUNGS.length - 1) {
      g.fillStyle = "rgba(120,150,170,0.35)";
      g.fillText("›", x + widths[i] + gap / 2 - 3, y);
    }
    x += widths[i] + gap;
  });
  g.restore();
}

export interface Moment { title: string; line: string; sub: string; shell: Shell | null; life: number; max: number; big: boolean }

/** A new rung, as a moment. */
export function momentFor(rung: number): Moment {
  const name = RUNGS[rung];
  const life = name === "LIFE";
  return {
    title: name,
    line: RUNG_LINES[name],
    sub: life ? "THE LAST PLATONIC SOLID · FORBIDDEN TO EVERY CRYSTAL · BUILT BY WHAT FOLDS"
      : name === "SHELL" ? "THE TETRAHEDRON AND THE OCTAHEDRON ARE STILL CRYSTAL SHAPES · THE ICOSAHEDRON IS NOT"
        : name === "FOLD" ? "RINGS OF 3, 4 AND 5 CLOSE INTO SHELLS · BRING THEM TOGETHER IN YOUR GRIP"
          : name === "PROTEIN" ? "GRIP THE CHAIN AND HOLD IT · YOUR HAND IS THE CHAPERONE"
            : name === "CRYSTAL" ? "TAP FOLD TO STRING IDENTICAL CELLS · HOLD FOLD TO LET THE CHAIN GO"
              : "",
    shell: life ? "I" : name === "SHELL" ? "O" : null,
    life: life ? 6 : 3.2,
    max: life ? 6 : 3.2,
    big: life,
  };
}

/** A shell closing, as a moment of its own. */
export function momentForShell(shell: Shell): Moment {
  const s = SHELLS[shell];
  return {
    title: s.name,
    line: `${s.capsomers} ${s.fold === 3 ? "TRIMERS" : s.fold === 4 ? "TETRAMERS" : "PENTAMERS"} · ${s.order} SUBUNITS · GROUP ${s.hm}`,
    sub: `THE SHAPE OF ${s.nature.toUpperCase()} · IT SINGS AT ANYTHING THAT COMES FOR IT`
      + (shell === "I" ? " · AND IT MAKES MORE OF ITSELF" : ""),
    shell, life: 3.6, max: 3.6, big: shell === "I",
  };
}

/** Screen space, over everything. */
export function drawMoment(g: CanvasRenderingContext2D, m: Moment, W: number, H: number, t: number): void {
  const f = m.life / m.max;
  const fadeIn = Math.min(1, (m.max - m.life) / 0.35);
  const a = Math.min(fadeIn, Math.min(1, m.life / 0.8));
  g.save();
  if (m.big) {
    g.fillStyle = `rgba(2,6,14,${(0.62 * a).toFixed(3)})`;
    g.fillRect(0, 0, W, H);
  } else {
    const band = g.createLinearGradient(0, H * 0.22, 0, H * 0.58);
    band.addColorStop(0, "rgba(2,6,14,0)");
    band.addColorStop(0.5, `rgba(2,6,14,${(0.55 * a).toFixed(3)})`);
    band.addColorStop(1, "rgba(2,6,14,0)");
    g.fillStyle = band;
    g.fillRect(0, H * 0.22, W, H * 0.36);
  }
  const cy = m.big ? H * 0.4 : H * 0.4;
  if (m.shell) {
    const rgb = m.shell === "I" ? FIVE : "160,255,214";
    const R = m.big ? 120 + 10 * Math.sin(t * 1.4) : 70;
    g.globalCompositeOperation = "lighter";
    drawSolid(g, m.shell, W / 2, cy, R, t * 0.6, SHELLS[m.shell].capsomers, rgb, a * (m.big ? 1 : 0.55));
    g.globalCompositeOperation = "source-over";
  }
  g.textAlign = "center";
  g.globalAlpha = a;
  g.font = `700 ${m.big ? 54 : 34}px ${MONO}`;
  g.fillStyle = m.big ? `rgb(${FIVE})` : "rgba(240,252,255,0.97)";
  const ty = m.big ? H * 0.4 + 150 : cy + 6;
  g.fillText(m.title, W / 2, ty);
  g.font = `600 ${m.big ? 14 : 12}px ${MONO}`;
  g.fillStyle = "rgba(160,255,214,0.95)";
  g.fillText(m.line, W / 2, ty + (m.big ? 30 : 24));
  if (m.sub) {
    g.font = `600 10px ${MONO}`;
    g.fillStyle = "rgba(200,220,235,0.8)";
    g.fillText(m.sub, W / 2, ty + (m.big ? 52 : 42));
  }
  g.globalAlpha = 1;
  g.restore();
  void f;
}

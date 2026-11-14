// test/matter.browser.mjs — Antinode II slice 3, inside the matter, in a real browser.
//
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs CHROMIUM_PATH=/path/to/chrome \
//   node test/matter.browser.mjs
//
// Desktop and phone: sinking on the bound field from the floor takes you in,
// tuning moves your frequency, travel moves you, the slab carries you, the
// port brings you out with the field freed. Screenshots go to $SHOTS.

import { strict as assert } from "node:assert";
import { pathToFileURL } from "node:url";
import { join, dirname } from "node:path";

const { chromium } = await import(process.env.PLAYWRIGHT_MODULE ?? "playwright");
const root = join(dirname(new URL(import.meta.url).pathname), "..");
const page_url = pathToFileURL(join(root, "app/antinode.html")).href;
const shots = process.env.SHOTS ?? root;
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
let checks = 0;
const check = (ok, what) => { assert.ok(ok, what); checks++; console.log(`ok ${checks} - ${what}`); };
const state = (page, f, arg) => page.evaluate(f, arg);
/** A press the game cannot miss: Playwright's press is shorter than a frame. */
const press = async (page, key, ms = 60) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };

/** Stand on the bound field, on the floor plane, with nothing around. */
const toTheBound = (page) => state(page, () => {
  const run = window.drifter.state;
  run.entities = [];
  run.layer = 0;
  run.you.x = run.bound.x + 10e-6;
  run.you.y = run.bound.y;
});

/** Put the mode on stratum 3, one tile from the port, tuned so the way is open (Keeper already down). */
const besideThePort = (page) => state(page, () => {
  const m = window.drifter.state.matter;
  m.keeper = null;
  const last = m.route[m.route.length - 1];
  m.layer = last.layer;
  m.lift = null;
  m.omega = last.omega;
  // Walk back along the corridor one tile: the neighbour of the port that is open.
  const COLS = 13;
  for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const c = last.col + dc, r = last.row + dr;
    if (m.tiles[m.layer][r * COLS + c] === 0) { m.x = c + 0.5; m.y = r + 0.5; return { dc: -dc, dr: -dr }; }
  }
  return null;
});

// ── a desktop ───────────────────────────────────────────────────────────────
{
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(page_url);
  await page.waitForTimeout(300);
  await page.locator("#game").click();
  await page.waitForTimeout(200);
  check(await state(page, () => window.drifter.screen === "play"), "a run begins");

  await toTheBound(page);
  await page.waitForTimeout(120);
  await page.screenshot({ path: join(shots, "matter-desktop-at-bound.png") });
  await toTheBound(page);
  await press(page, "PageDown");
  await page.waitForTimeout(100);
  check(await state(page, () => window.drifter.state.matter !== null), "PAGE DOWN on the bound field takes you into the matter");
  await page.waitForTimeout(400);
  await page.screenshot({ path: join(shots, "matter-desktop-inside.png") });

  const w0 = await state(page, () => window.drifter.state.matter.omega);
  await press(page, "KeyX", 500);
  const w1 = await state(page, () => window.drifter.state.matter.omega);
  check(w1 > w0, `holding X tunes up (${(w0 / 1e6).toFixed(2)} -> ${(w1 / 1e6).toFixed(2)} Mrad/s)`);
  await press(page, "KeyZ", 500);
  check(await state(page, () => window.drifter.state.matter.omega) < w1, "holding Z tunes down");

  // The mouse steers ON THE BOARD inside the matter: point right of the mode and it goes right.
  {
    const before = await state(page, () => {
      const m = window.drifter.state.matter;
      // a long open run to the right, so the move is not stopped by a wall
      m.y = Math.floor(m.y) + 0.5;                     // centred in its row
      for (let c = 1; c < 12; c++) m.tiles[m.layer][Math.floor(m.y) * 13 + c] = 0;
      m.x = 3.5; m.wraiths = []; return m.x;
    });
    const box = await page.locator("#game").boundingBox();
    // Board layout in the 900x660 view: 53 px tiles from (105, 64). Aim at
    // tile column 10.5 on the mode's own row, so the move is purely sideways.
    const rowY = await state(page, () => window.drifter.state.matter.y);
    const vx = 105 + 10.5 * 53, vy = 64 + rowY * 53;
    await page.mouse.move(box.x + (vx / 900) * box.width, box.y + (vy / 660) * box.height);
    await page.waitForTimeout(400);
    const after = await state(page, () => window.drifter.state.matter.x);
    check(after > before + 0.3, `the mouse steers on the board (x ${before.toFixed(2)} -> ${after.toFixed(2)})`);
    await page.mouse.move(box.x - 50, box.y - 50);   // leave the canvas: steering stops
    await page.waitForTimeout(100);
  }

  const dir = await besideThePort(page);
  check(dir !== null, "the port has an open neighbour on the route");
  await page.waitForTimeout(100);
  await page.screenshot({ path: join(shots, "matter-desktop-port.png") });
  const key = dir.dc > 0 ? "KeyD" : dir.dc < 0 ? "KeyA" : dir.dr > 0 ? "KeyS" : "KeyW";
  await press(page, key, 700);
  await page.waitForTimeout(150);
  const out = await state(page, () => ({ inside: window.drifter.state.matter !== null, free: window.drifter.state.bound.free }));
  check(!out.inside && out.free, "walking into the port brings you out and frees the field");
  await page.waitForTimeout(300);
  await page.screenshot({ path: join(shots, "matter-desktop-out.png") });
  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
  await context.close();
}

// ── a phone ─────────────────────────────────────────────────────────────────
{
  const phone = { viewport: { width: 844, height: 390 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 };
  const context = await browser.newContext(phone);
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(page_url);
  await page.waitForTimeout(300);
  const box = await page.locator("#game").boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height * 0.18);
  await page.waitForTimeout(200);
  check(await state(page, () => window.drifter.screen === "play"), "a run begins on a phone");

  await toTheBound(page);
  await page.waitForTimeout(100);
  await page.locator("#touch .menu .depth").nth(1).tap();
  await page.waitForTimeout(150);
  check(await state(page, () => window.drifter.state.matter !== null), "SINK on the bound field takes you in");
  await page.waitForTimeout(200);
  const tune = page.locator("#touch .trim button");
  check(await tune.first().isVisible(), "tune buttons appear inside the matter");
  check((await tune.nth(1).innerText()).startsWith("TUNE"), "and they say TUNE, not TRIM");
  const w0 = await state(page, () => window.drifter.state.matter.omega);
  const b = await tune.nth(1).boundingBox();
  await page.touchscreen.tap(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.dispatchEvent("#touch .trim button >> nth=1", "pointerdown");
  await page.waitForTimeout(400);
  await page.dispatchEvent("#touch .trim button >> nth=1", "pointerup");
  check(await state(page, () => window.drifter.state.matter.omega) > w0, "holding TUNE ▶ tunes up");
  await page.screenshot({ path: join(shots, "matter-phone-inside.png") });
  check(errors.length === 0, `no page errors (${errors.join(" | ")})`);
  await context.close();
}

await browser.close();
console.log(`${checks} checks passed`);

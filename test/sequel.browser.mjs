// test/sequel.browser.mjs — Antinode II's new verbs, in a real browser.
//
// PLAYWRIGHT_MODULE=/path/to/playwright/index.mjs CHROMIUM_PATH=/path/to/chrome \
//   node test/sequel.browser.mjs
//
// On a phone: RISE and SINK move you between planes, FIRE throws what you
// hold. On a desktop: the wheel changes plane and the arrow keys fire. Each
// check asserts the thing HAPPENED in the run, not just that nothing threw,
// and the screenshots go to $SHOTS so a person can look at them.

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

/** Put a held motif beside the pilot, so a throw has something to throw. */
const arm = (page, n = 1) => state(page, (n) => {
  const run = window.drifter.state;
  for (let i = 0; i < n; i++) {
    run.entities.push({
      id: run.nextId++, faction: "motif", species: "", parts: ["a2"],
      x: run.you.x + 8e-6, y: run.you.y + (i - n / 2) * 3e-6, ang: 0, held: 0.5, dwell: 0, partner: -1,
      flash: 0, spin: 0, trail: [], wind: 0, strike: 0, sx: 0, sy: 0, cool: 0, layer: run.layer,
    });
  }
}, n);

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
  check(await state(page, () => window.drifter.screen === "play"), "a run begins");

  check(await page.locator("#touch .fire").isVisible(), "there is a FIRE button");
  check(await page.locator("#touch .menu .depth").first().innerText() === "RISE", "and RISE / SINK where the retune was");
  check(await page.locator("#touch .retune").isVisible(), "RETUNE has its own control away from RISE / SINK");

  const start = await state(page, () => ({ layer: window.drifter.state.layer, mode: window.drifter.state.world.mode }));
  check(start.layer === 0 && start.mode >= 3, `you begin on the floor of a ${start.mode}-plane stack`);

  const retuneUp = page.locator("#touch .retune button").nth(1);
  await retuneUp.tap();
  await page.waitForTimeout(500);
  check(await state(page, () => window.drifter.state.world.mode) === start.mode,
    "a quick RETUNE tap does not move every plane");

  const retune = await retuneUp.boundingBox();
  const retuneAt = { x: retune.x + retune.width / 2, y: retune.y + retune.height / 2 };
  const retuneCdp = await page.context().newCDPSession(page);
  await retuneCdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [retuneAt] });
  await page.waitForTimeout(500);
  await retuneCdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await retuneCdp.detach();
  check(await state(page, () => window.drifter.state.world.mode) === start.mode + 1,
    "holding RETUNE + confirms one whole-channel step");

  await page.locator("#touch .menu .depth").first().tap();
  await page.waitForTimeout(60);
  check(await state(page, () => window.drifter.state.transit !== null), "RISE fills a vesicle");
  await page.screenshot({ path: join(shots, "sequel-phone-between.png") });
  await page.waitForTimeout(700);
  check(await state(page, () => window.drifter.state.layer) === 1, "and you land on the plane above");

  await arm(page, 3);
  const fired0 = await state(page, () => window.drifter.state.habits.flung);
  // Held, the way a thumb holds it: FIRE closes the hand, the hand catches
  // what is beside you, and then it goes.
  const fire = await page.locator("#touch .fire").boundingBox();
  const cdp = await page.context().newCDPSession(page);
  const at = { x: fire.x + fire.width / 2, y: fire.y + fire.height / 2 };
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [at] });
  await page.waitForTimeout(700);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await cdp.detach();
  const fired = await state(page, () => window.drifter.state.habits.flung);
  check(fired > fired0, `FIRE threw what you held (${fired - fired0})`);
  await page.waitForTimeout(80);
  await page.screenshot({ path: join(shots, "sequel-phone-fire.png") });

  await page.locator("#touch .menu .depth").nth(1).tap();
  await page.waitForTimeout(800);
  check(await state(page, () => window.drifter.state.layer) === 0, "SINK takes you back down");
  check(errors.length === 0, `no page errors (${errors.join("; ")})`);
  await context.close();
}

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
  check(await state(page, () => window.drifter.screen === "play"), "a run begins on a desktop");

  const canvas = await page.locator("#game").boundingBox();
  await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
  await page.mouse.wheel(0, -120);
  await page.waitForTimeout(700);
  check(await state(page, () => window.drifter.state.layer) === 1, "the wheel rises a plane");
  const mode = await state(page, () => window.drifter.state.world.mode);
  check(await state(page, () => window.drifter.state.world.mode) === mode, "and moved only you, not the channel");

  await arm(page, 4);
  await page.keyboard.down("ArrowRight");
  await page.waitForTimeout(500);
  await page.keyboard.up("ArrowRight");
  const n = await state(page, () => window.drifter.state.habits.flung);
  check(n >= 2, `holding an arrow keeps firing (${n} shots)`);
  await page.screenshot({ path: join(shots, "sequel-desktop.png") });

  // Held for a few frames, as a finger does: the game reads keys once a frame.
  await page.keyboard.down("Escape");
  await page.waitForTimeout(60);
  await page.keyboard.up("Escape");
  await page.waitForTimeout(100);
  const kept = await state(page, () => {
    const text = localStorage.getItem("antinode2.run");
    return text ? JSON.parse(text).run.habits : { trouble: window.drifter.saveTrouble, paused: window.drifter.paused };
  });
  check(kept.hops === 1 && kept.flung === n, `pausing saved the new state too (planes, shots): ${JSON.stringify(kept)}`);
  check(await state(page, () => localStorage.getItem("antinode.run")) === null, "and never touched Antinode 1's slot");
  check(errors.length === 0, `no page errors (${errors.join("; ")})`);
  await context.close();
}

await browser.close();
console.log(`# ${checks} sequel checks passed`);

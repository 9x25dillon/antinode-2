// test/court.browser.mjs — the court in a real browser: one throne per plane.
//
// Run:  PLAYWRIGHT_MODULE=... CHROMIUM_PATH=/usr/bin/chromium taskset -c 0-3 node test/court.browser.mjs
// Screenshots go to $SHOTS (default: the repo root) so a person can look at them.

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

const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
await page.goto(page_url);
await page.waitForTimeout(300);
await page.locator("#game").click();
await page.waitForTimeout(200);
check(await state(page, () => window.drifter.screen === "play"), "a run begins");

const court = await state(page, () => window.drifter.state.court.length);
check(court === await state(page, () => window.drifter.state.world.mode), `one throne per plane (${court})`);

// Feed plane 1 and plane 2 their own kings (by hand: the feed button needs a
// cell in the rack and standing on the throne, which the unit tests cover).
await state(page, () => {
  const run = window.drifter.state;
  const give = (k, hm, order) => {
    k.fed.push(hm); k.hm = hm; k.mass += order; k.maxHp = 30 + k.mass * 10; k.hp = k.maxHp;
  };
  give(run.court[0], "222", 4);
  give(run.court[1], "622", 12);
  run.you.x = run.court[0].x + 120e-6;
  run.you.y = run.court[0].y;
});
await page.waitForTimeout(200);
await page.screenshot({ path: join(shots, "court-fed.png") });

await state(page, () => window.drifter.doCrown());   // the crown button's own handler
await page.waitForTimeout(400);
await page.screenshot({ path: join(shots, "court-reign.png") });
check(await state(page, () => window.drifter.state.court.filter((k) => k.awake).length) === 2, "two kings woke");
check(await state(page, () => window.drifter.state.court[0].temper) === "warden", "the floor's king is a warden");

// Bring down plane 1's king: the world goes on.
await state(page, () => { window.drifter.state.throne.hp = 0; });
await page.waitForTimeout(300);
check(await state(page, () => window.drifter.state.phase) === "reign", "one king down, the fight goes on");
await page.screenshot({ path: join(shots, "court-one-down.png") });

// Rise to plane 2, where the other king waits.
const canvas = await page.locator("#game").boundingBox();
await page.mouse.move(canvas.x + canvas.width / 2, canvas.y + canvas.height / 2);
await page.mouse.wheel(0, -120);
await page.waitForTimeout(800);
check(await state(page, () => window.drifter.state.layer) === 1, "rose to plane 2");
check(await state(page, () => window.drifter.state.throne === window.drifter.state.court[1]),
  "the throne you face is plane 2's");
await page.screenshot({ path: join(shots, "court-plane2.png") });

await state(page, () => { window.drifter.state.throne.hp = 0; });
await page.waitForTimeout(400);
check(await state(page, () => window.drifter.state.phase) !== "reign", "the last king down ends the reign");
check(errors.length === 0, `no page errors (${errors.join("; ")})`);
await context.close();
await browser.close();
console.log(`# ${checks} court checks passed`);

# Hand-off — Antinode II (the sequel)

## Resume here
**Newest close:** 11 November 2026, ~20:45 PST · Claude Code / Opus 5.5 · session `42098115`
**Where things stand:** Antinode II lives in `~/antinode-2`, its own git repo (package `com.k1ll.antinode2`, save slot `antinode2.run`). Three slices are built and tested:
- 3 layers, each its own water; you travel between them alone and can fire what you hold
- harder-hitting moves and water graphics
- the crystal → protein → fold → Platonic shell → **icosahedral capsid (LIFE)** ladder

Committed locally (`bc57413` baseline, then the sequel commit). **Not on GitHub yet.** `~/antinode` (Antinode 1, live Play closed test) was not changed by this session.
**Decision needed:** whether to create a private GitHub repo `antinode-2` and push. Reply "create it and push" or "keep it local".
**Start with:**
1. `cd ~/antinode-2 && npm run build`, then open `app/antinode.html` in a browser and play. Nobody has played slice 2 (the ladder) yet.
2. Read `docs/SEQUEL.md`: the vision, roadmap, every slice as built, and the inspiration rule.
3. Ask the owner what happened in their playtest (died where? did FOLD make sense?), then tune.

## Progress track (newest first)
| Date | Session | Shipped (hash / PR) | State after |
|---|---|---|---|
| 2026-11-11 | Opus 5.5 `42098115` | Slice 2, the ladder: `src/platonic.ts`, `game/protein.ts`, `app/life.ts`; save v2 with migration | Chains, folding, T/O/I shells; shells are towers; the capsid replicates. Unplayed by the owner |
| 2026-11-11 | Opus 5.5 `42098115` | Slice 1b, drastic: stronger piercing shots, the dive dodges everything, cavitation on landing, `app/water.ts` graphics | Owner had died in round 2 on slice 1; retuned blind |
| 2026-11-11 | Opus 5.5 `42098115` | Slice 1: `game/strata.ts`, `vesicle.ts`, `fling.ts`; FIRE / RISE / SINK controls | Owner played it, died in round 2 |
| 2026-11-11 | Opus 5.5 `42098115` | Repo started: `bc57413` = Antinode at `fb9a74d` unchanged; sequel commit on top | Local only |

## In flight
- **`docs/MEM0RY_FIELD.txt`** (untracked, 46 KB): written by a *different* session (`ee6a46c5`, 19:53–20:00), where the owner asked for "a text file for later reference" about consciousness research claims and an efficiency field called "MeM0_rY". Not committed here because this session didn't write it. Left: the owner says whether it belongs in the repo.

## Decisions (why things are the way they are)
- 2026-11-11 **Sequel in a new repo, not a branch of `~/antinode`:** Antinode 1 is a live paid Play test. New package ID and save slot, so neither can overwrite the other.
- 2026-11-11 **Keep the physics rule** (owner's choice): nothing moves but the field, and things die by being held. Shots are held bodies thrown by a phase jump. A hit *pins*, it doesn't do damage. Layer travel is a gas vesicle flipping your contrast. The landing shockwave is real inertial cavitation.
- 2026-11-11 **flOw and Geometry Wars are inspiration for mechanics and feel only.** Never their names, art, creatures or look (written into `docs/SEQUEL.md`).
- 2026-11-11 **Plane 0 (the floor) is the world's own water;** planes above are lighter and softer. This kept every Antinode 1 balance number valid on the starting plane.
- 2026-11-11 **Motif density counts per plane, but the total cap stays 900:** 1,900 motifs measured 3.6 ms/frame of simulation on desktop, too much for phones. So once the whole channel is open, each plane is thinner.
- 2026-11-11 **FIRE also grips; ammo is anything sitting on a node near you** (`fling.ts` `seated`), not only the one gripped trap. Otherwise you got about one shot per catch.
- 2026-11-11 **Shell sizes are group sizes, not tuning:** T/O/I have 12/24/60 rotations, so 4 trimers, 6 tetramers, 12 pentamers. Hexamers and dimers refuse, with the real reason.
- 2026-11-11 **Gripping hand = chaperone:** a protein within 70 µm of your trap while you grip counts as held (`protein.ts` `HAND_REACH`). Proteins sit on the node *beside* your trap, outside the 55 µm focus, so strict node capture never held them.
- 2026-11-11 **Save version 2** with a 1→2 migration, so slice-1 saves still load.

## Dead ends (don't retry without new information)
- Releasing a chain at `run.aim` while standing still put it on your own antinode, where a protein feels zero force; it never moved or folded. Fixed with `run.ts` `trapNear`.
- Compositing caustics as full-size tiles cost about 6 ms/frame in software rendering. Now painted with the water colour into one buffer at a third of the size (`water.ts`).
- Playwright `keyboard.press` is shorter than a frame, so the game can miss it. Use down / wait 60 ms / up in browser tests.

## Open questions (settle these first)
- Is round 2 survivable now? The retune after the owner's death was blind (no telemetry from their run). Settle it by watching a playtest, or with `drifter.report()` pasted from the browser console.
- Is 60 cells for the icosahedron a good pace? Nobody has played to it. Settle by playtest, or a headless bot run measuring cells per minute.
- Does it hold 60 fps on the Pixel? Draw time is 15.7 ms vs Antinode 1's 10.7 ms, measured in software-rendered Chromium. GPU canvases should be cheaper, but this is unmeasured on device.
- Shell shots also damage the king, so towers help in boss fights. Is that intended balance?
- Android: `packaging/android/build.sh` would still sign with Antinode 1's upload key in `~/.config/antinode`. Decide on a separate key before any Play upload.

## State (verified 20:30–20:45 PST)
- **antinode-2** `main`: 2 local commits, no remote. `docs/MEM0RY_FIELD.txt` untracked (see In flight).
- **antinode** `main` (Antinode 1): clean, but **2 commits behind origin**. PR #1 "Package Antinode for itch.io" (`b7fa7af`, merge `8f2a461`) was merged at 15:55 by another session. `~/antinode/Hand_off.md` (2 Nov) doesn't mention it; that project's next session should `git pull` and update its hand-off.

## Project health
- Checks: typecheck PASS; `npm test` 380/380 PASS in 7.4 min at 20:41 PST (`checks.sh --run` cuts tests off at its 300 s limit, so run `npm test` directly). No CI (no remote).
- Browser suites (manual, need Playwright): `test/drifter-phone.browser.mjs` 16/16, `test/sequel.browser.mjs` 16/16. Run with `PLAYWRIGHT_MODULE=/home/kill/astro-aae/frontend/node_modules/playwright/index.mjs CHROMIUM_PATH=/usr/bin/chromium node test/<file>`.
- The test suite takes about 7 minutes now (three planes triple the motifs in the playability tests).
- Fragile spots:
  - `app/drifter.ts` `drawVesicle` spawns bubbles from inside a draw call (render mutates state; harmless but untidy)
  - the whole-channel retune is keyboard-only (`[` `]`, Shift + wheel)
  - FOLD on gamepad is L3, which is the forge during an Expedition

## Next steps, in order
1. Settle the GitHub question (Decision needed).
2. Owner playtest of slices 1b and 2, on desktop and on the Pixel. Collect where they died and what was confusing.
3. Tune from that: fire rate and shot power, vesicle cost, the 60-cell icosahedron pace.
4. Bosses: one throne per plane, built from what you feed it (the original wishlist; see `docs/SEQUEL.md` roadmap).
5. Super structures: shells and crystals stacked through planes.
6. Body evolution from `run.habits` (already counted: flung, hits, hops, between).
7. Ladder past LIFE: the shells that carry instructions, then cells and organisms, plus T>1 capsids (hexamers *with* 12 pentamers).

## One-shot check
    bash ~/.claude/skills/hanoffed/scripts/scan.sh --root ~/antinode-2
    bash ~/.claude/skills/hanoffed/scripts/checks.sh ~/antinode-2 --run

## Rules that still apply
- Never change `~/antinode` for sequel work; it's the live Play app (see its own `Hand_off.md` for its rules: keystore, testers, promo codes).
- Physics rule: nothing moves but the field; nothing dies except by being held. New features fit inside it.
- No copying flOw or Geometry Wars content or look.
- The owner is new to this: one next action at a time, in plain words. They want changes to feel **drastic**, not subtle.

## Vocabulary so far
See `~/.claude/skills/hanoffed/vocabulary.md`. Newest: juice, vertical slice (Claude Opus 5.5, 2026-11-11).

## Opening prompt for next session (edit the brackets)
> Read `~/antinode-2/Hand_off.md` and run its one-shot check. I played it: [where I died / what felt weak / did FOLD make sense]. Tune that first, then [bosses per plane / keep climbing the ladder]. Stipulate: live work; make it drastic. When we wrap up: /hanoffed ~/antinode-2.

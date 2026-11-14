# Hand-off — Antinode II (the sequel)

## Resume here
**Newest close:** 14 November 2026, evening PST · Claude Code / Opus 5.5 · session `fcd73900`
**Where things stand:** Slice 3 is built and merged to local `main` (`d96a6c3`): you can sink into the bound field and play *as* it inside the matter (retune to travel, walls are band gaps, strata are crossed at a slab's resonance, creatures die only when held in a wall). Your body now grows a form from your habits (lancer, diver, mason, phantom), each with a perk; every enemy species has its own animated model; the matter hums at your frequency. Evening: the boss-fight dive exploit is closed, the matter has its own boss (the Keeper, sealing the port with three cores) and lesson cards, and mouse steering inside the matter is fixed. Unit tests and 3 browser suites pass (counts in Project health). **First playtest, 14 Nov evening:** the owner "didn't make it very far" but liked what they played. Where they stopped, and why, is not known yet; ask first. On GitHub since 14 Nov: https://github.com/9x25dillon/antinode-2 (PRIVATE), `main` level with origin.
**Decision needed:** none.
**Start with:**
1. `cd ~/antinode-2 && npm run build`, then open `app/antinode.html` in Firefox: the owner prefers it over Chrome.
2. Ask the owner where that first run stopped (died in the water? never found the bound field? dissolved in the matter?). "Didn't get far" from a player who liked it usually means the start is too hard or too unclear, so look at the opening minutes first.
3. Play one dive all the way to the Keeper; tune from what you see (Next steps 1–2).

## Progress track (newest first)
| Date | Session | Shipped (hash / PR) | State after |
|---|---|---|---|
| 2026-11-14 | Opus 5.5 `fcd73900` | Evening: dive refused in fights; the Keeper; matter lessons; mouse steering on the board; audit | Matter has a boss and an ending. Unplayed |
| 2026-11-14 | Opus 5.5 `fcd73900` | `d96a6c3` perks per form; matter hum; batched model strokes | Forms change play, not just looks. Unplayed |
| 2026-11-14 | Opus 5.5 `fcd73900` | `bdb85f0` slice 3 "into the matter"; forms from habits; model per species; save v4 | Matter playable end to end in tests and a browser. Unplayed |
| 2026-11-11 | Opus 5.5 `42098115` | Slice 2, the ladder (`src/platonic.ts`, `game/protein.ts`, `app/life.ts`); save v2 | Chains, folding, T/O/I shells, capsid replicates. Unplayed |
| 2026-11-11 | Opus 5.5 `42098115` | Slice 1b: piercing shots, dive dodges all, cavitation landing, `app/water.ts` | Owner died in round 2 on slice 1; retuned blind |
| 2026-11-11 | Opus 5.5 `42098115` | Slice 1: planes as waters, vesicle travel, firing | Owner played it |
| 2026-11-11 | Opus 5.5 `42098115` | Repo started: `bc57413` = Antinode at `fb9a74d` | Local only |

## In flight
- Nothing on a branch. `sequel/slice-3-matter` is fully merged into `main` and kept (not deleted).
- **`docs/MEM0RY_FIELD.txt`** (untracked, from another session on 11 Nov): still waiting on the owner to say whether it belongs in the repo.

## Decisions (why things are the way they are)
- 2026-11-14 **The sequel is "be the bound field", built on the depth that already existed.** Owner asked to mix "3D depth" with "you are the bound field"; slice 1's planes already were the depth, so the new part is playing as `bound.ts`'s trapped mode.
- 2026-11-14 **The matter is pure (`game/matter.ts` has no import from `run.ts`)** so its rules are tested on hand-built maps. The run only enters, steps and settles it (`run.ts` `sinkIntoBound`, `inMatter`).
- 2026-11-14 **Walls come from the real solver:** `bands.completeGap` for silica in this water at fill 0.48, solved once and scaled as 1/a. Rejected: tuned per-level numbers. Gaps at 0.74–0.82, 0.95–1.05, 1.19–1.31 × bound frequency.
- 2026-11-14 **Strata are crossed at `bawResonance` of a slab pitch/r thick (exactly r × bound frequency, r = 0.88, 1.12).** So depth is a frequency, not a button.
- 2026-11-14 **Creatures die only when HELD in a wall for 0.6 s** (`CRUSH_TIME`), longer than a full-speed sweep takes to cross a gap. Rejected: instant crush, because bots killed 7–9 of 11 per map by accident.
- 2026-11-14 **A touched scatterer scatters ≥5 tiles away.** Rejected: knock-back recoil, because in a one-tile corridor you kept catching it and took 4–5 hits (a bot dissolved on seed 36).
- 2026-11-14 **Dissolving costs 1 integrity but never the last:** nothing held you, and nothing dies except by being held.
- 2026-11-14 **Dives are refused during a fight** rather than letting the water run: your body has left the water, so a running king would have nothing to fight. Rejected: running water.
- 2026-11-14 **The Keeper is the matter's boss, not a per-plane throne:** one throne per plane means refactoring the single `run.throne` (49 references in `run.ts`) before anyone has played the current fight. The Keeper lives entirely in `game/matter.ts`. Rejected for now: per-plane thrones.
- 2026-11-14 **Cores crack only from within 3.5 tiles,** so the Keeper is a place you go to, not a frequency you dial from anywhere.
- 2026-11-14 **Mason perk is +25%/+50%, not ×2:** structure strength drives discharge damage to the king.
- 2026-11-14 **Work went on a branch first,** then fast-forwarded to `main` at wrap-up. Earlier history was direct to `main`; either is fine for this repo.
- 2026-11-11 decisions still stand: new repo/package/save slot so Antinode 1 is never touched; keep the physics rule; flOw and Geometry Wars inspire mechanics and feel only; plane 0 is the world's own water; motif cap 900; save version bumps always come with a migration. Full reasons in `Hand_off-2026-11-11-claude-opus.md`.

## Dead ends (don't retry without new information)
- **Knock-back for scatterers:** repeat hits in corridors (see Decisions).
- **Instant crush:** accidental kills (see Decisions).
- **`pkill -f <pattern>`** kills the shell running it when the pattern is in its own command line (exit 144, twice on 2026-11-14). Stop by PID.
- **A zsh glob that matches nothing aborts the whole command.** On 2026-11-14 `ls -d ~/*ntinode* ~/*equel*` died on the second glob, this repo was missed, and files were copied over it (restored from git, no loss). Use `[ -e path ]` or `find`.
- **Benchmarks back to back on this i9:** times climb about 20% a pass as it throttles. Compare only the first, coolest pair, and don't stack runs.
- Older ones (Playwright `keyboard.press`, full-size caustics) are in the 11 Nov archive.

## Open questions (settle these first)
- Is the matter fun, and is it readable without the doc? Settle by the owner playing one dive.
- Is the Keeper too easy? A bot cracks all three cores from the vault every time; a human's slower tuning and the pulses are the only pressure. Settle by playing.
- Does it hold frame rate on the Pixel? New models cost about +2 ms a frame with 120 beasts, software-rendered. Unmeasured on device.
- Does the hum sound right? Headless browsers play no audio; nobody has heard it.
- Does the dive work during a Resonant Expedition? Not tested.
- Slice 2 questions from 11 Nov still open: is round 2 survivable, is 60 cells right for the icosahedron, should shell shots hurt the king.

## State (verified 13:21–13:30 PST)
- **antinode-2** `main` pushed to private `origin` (github.com/9x25dillon/antinode-2) on 14 Nov, ~13:40 PST. No CI workflows. `sequel/slice-3-matter` points at `d96a6c3`.
- **~/kgirl-teach/isentrope** (not a git repo): an unfinished drill trainer for a different project (Isentrope chiller console); parked. See memory `project_isentrope`.

## Project health
- Checks (run by hand, evening 14 Nov): typecheck PASS (both configs); `npm test` 416/416 PASS (~5 min on 4 cores; `checks.sh --run` cuts it off at 300 s, so run `npm test` directly); browser suites PASS: `matter` 14, `sequel` 16, `drifter-phone` 16.
- Run browser suites with `PLAYWRIGHT_MODULE=/home/kill/astro-aae/frontend/node_modules/playwright/index.mjs CHROMIUM_PATH=/usr/bin/chromium taskset -c 0-3 node test/<name>.browser.mjs`.
- Fragile spots:
  - The browser test hard-codes the matter board layout (53 px tiles from (105, 64) in the 900×660 view, `test/matter.browser.mjs`); change `board()` in `app/matter-view.ts` and that check must follow.
  - Scatterer wandering uses a sine hash of position and time (`game/matter.ts:636`): deterministic and saveable, but not a proper random stream.
  - Android `build.sh` still signs with Antinode 1's key in `~/.config/antinode`. Choose a separate key before any upload.

## Next steps, in order
1. Owner playtest of slices 1b, 2 and 3 on desktop, then the Pixel. Ask where they died and what was confusing.
2. Tune from that: leak rates, creature and Keeper numbers in `game/matter.ts`, perk sizes in `game/forms.ts`.
3. Matter polish: the touch layout check on a real phone (lesson cards are in).
4. Bosses per plane in the water (roadmap in `docs/SEQUEL.md`; needs the throne refactor), then super structures across planes.

## One-shot check
    bash ~/.claude/skills/hanoffed/scripts/scan.sh --root ~/antinode-2
    bash ~/.claude/skills/hanoffed/scripts/checks.sh ~/antinode-2 --run   # then: npm test (the full suite outlasts its 300 s cap)

## Rules that still apply
- Never change `~/antinode` for sequel work; it's the live Play app (its own `Hand_off.md` has its rules: keystore, testers, promo codes).
- Physics rule: nothing moves but the field; nothing dies except by being held. Every new feature fits inside it, and gameplay numbers say they are gameplay.
- No copying flOw or Geometry Wars content or look.
- The owner is new to this: one next action at a time, in plain words. They want changes to feel **drastic**, not subtle, and they get bored by long verification-only stretches: build visible things, verify alongside.
- The owner uses Firefox; the Chrome extension is often not connected.
- Cap CPU for browser tests (`taskset -c 0-3`); the i9 throttles.
- Check that a folder exists before creating a project in it.

## Vocabulary so far
See `~/.claude/skills/hanoffed/vocabulary.md`. Newest: degenerate strategy, thermal throttling (Claude Opus 5.5, 2026-11-14).

## Opening prompt for next session (edit the brackets)
> Read `~/antinode-2/Hand_off.md` and run its one-shot check. I played it: [where I died / what the matter felt like / which creatures I couldn't read]. Tune what I reported first, then [bosses per plane / more matter]. Stipulate: live work, make it drastic. When we wrap up: /hanoffed ~/antinode-2.

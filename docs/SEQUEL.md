# Antinode II — design notes

Antinode II is the sequel to Antinode (`~/antinode`, `com.k1ll.antinode`). It starts from Antinode's source and keeps its one rule: **nothing moves but the sound field, and nothing dies except by being held.** Every feature below is built inside that rule.

## Inspiration, and the line we don't cross

The owner asked for the feel of **flOw** and **Geometry Wars**, and of fast, beautiful top-down open-world games in general. We borrow *mechanics and feel*, never content:

- **From flOw:** sinking and rising between depths that each hold their own life; an organism whose body grows from what it does; a calm that turns into a hunt.
- **From Geometry Wars:** twin-stick firing (move with one stick, shoot with the other); fast, readable fights; bright bursts when things come apart.
- **Never:** their names, creatures, art, music, level layouts or overall look. Antinode II's look comes from its own physics: the pressure lattice, contrast colours (node = cyan, antinode = pink), standing-wave rings.

## What the game is about

*Told by the owner, 2026-11-11.* You are a sound wave that has become conscious, and you're building the universe. You start with geometry, build proteins out of it, fold them, and keep folding until you can make organisms, and so on upward. That's why the game rests on crystallographic maths: making Platonic geometry out of interactions is the fun of it.

### The ladder (built in slice 2: `src/platonic.ts`, `game/protein.ts`, `app/life.ts`)

Each rung is something the existing maths already knows how to say:

1. **Geometry.** Motifs bind into point groups, as in Antinode 1. The Platonic solids are the top of this rung: the tetrahedron (group 23) and the cube and octahedron (group 432) are crystallographic, so a crystal can be built from them.
2. **Crystals.** Cells sit on a lattice and join into bodies (`game/body.ts`). Of the 32 point groups, only the 11 chiral ones are allowed, because a chiral world can't build mirror images (`src/sohncke.ts`).
3. **Proteins.** Chains of chiral cells. A protein is a crystal's unit cell that has learned to be a string.
4. **Folding.** A chain folds into a shape. Its shape is a point group again, but now one that crystals are **forbidden** to have.
5. **The icosahedron, where life starts.** A crystal can never have five-fold symmetry (the crystallographic restriction), so the dodecahedron and icosahedron (group 532) can't be built as a crystal. Proteins can build them: virus shells are icosahedral, made of 60 copies of one folded protein. So the last Platonic solid is the threshold between chemistry and life, and only folded proteins can cross it.
6. **Organisms.** Shells that carry instructions, then cells, then bodies. The player's own body evolves the same way (slice 4).

## Roadmap

| Slice | What | State |
|---|---|---|
| 1 | Planes as separate waters; travel between them alone; firing what you hold | **Built** |
| 1b | Make it drastic: much stronger shots that pierce, diving dodges everything, landing releases a cavitation shockwave; water graphics (`app/water.ts`) | **Built** |
| 2 | **The ladder from crystal to life:** chains, folding, Platonic shells, the icosahedral capsid. Finished shells defend their plane like towers; the capsid replicates | **Built** |
| 3 | **Into the matter:** sink into the bound field and become it; travel the matter by retuning your own frequency; slabs between strata carry you only at their thickness resonance | **Built** (2026-11-14) |
| 2 | Defense towers: each of the 11 crystal cells drives its own small field (`game/towers.ts`) | **Built** (2026-11-19) |
| 2 | **The court:** one throne per plane, each fed and crowned into its own king (`game/court.ts`) | **Built** (2026-11-24) |
| 3 | Super structures: crystals stacked through planes: pillars, waveguides, walls that sound can't pass (`game/super.ts`) | **Built** (2026-11-19) |
| 4a | **Forms from play:** your body is drawn as the form your strongest habit grew (lancer, diver, mason, phantom), tier 1 at its pace and tier 2 at three times. Looks only | **Built** (2026-11-14) |
| 4b | **Forms carry perks:** lancer shots fly faster and pin longer; diver vesicles cost less and land wider; mason buildings are stronger; phantom leaks less and tunes faster in the matter | **Built** (2026-11-14) |
| 5 | **MeM0_ rY:** a field of efficiency and optimism fed by game versions of consciousness theories (microtubules and Orch-OR, synchrony, the global workspace, IIT, PCI and more). It rebates stamina, shortens holds, and banks a reserve that pays for continues (`game/mem0ry.ts`, design in `docs/MEM0RY_FIELD.txt`) | **Built** (2026-11-27) |
| — | Retune on touch and gamepad (keyboard only for now: `[` `]`, Shift + wheel) | Open |
| — | Tune pace on a real phone (Pixel): shot speed, fire rate, vesicle cost, motif budget | Open |

## Slice 1, as built

### Planes are different waters — `game/strata.ts`
A driven channel can hold a *stack* of liquids and keep them from mixing. That's real ("acoustic relocation of inhomogeneous fluids"). Plane 0, the floor, is the world's own water. Each plane above is lighter and softer by one step (`STRATUM_RHO` 36 kg/m³, `STRATUM_C` 110 m/s). Since everything in the game depends on the sign of a contrast factor against the local water, a hunter that's harmless on one plane can come straight for you on another.

Every world is a stack from the start: `FIRST_MODE = 3` planes (in `game/depth.ts`). Motif `density` counts per plane, and the total is capped at `MAX_SUSPENSION` (900) to protect phone frame rate. 1,900 motifs cost about 3.6 ms/frame on the desktop; phones are slower. As a result, a fully opened stack is thinner per plane than Antinode 1's flat channel.

### Changing plane alone — `game/vesicle.ts`
Your body fills a gas vesicle, its contrast flips negative, and it's pushed to the antinode between planes. When the vesicle collapses, the next plane takes you. It costs 12 stamina, takes 0.5 s, and needs 0.3 s to rebuild. While you're between planes you're on no plane (`run.layer = -1`): nothing on any plane can touch you, and you can't hold, build or fire. Only you move. The old whole-channel retune (`retuneChannel`) still exists.

### Firing what you hold — `game/fling.ts`
A half-period phase jump turns every node into a hill. Anything sitting on a node near you (within 70 µm, on your plane) is thrown. A shot leaves at up to 1.5 mm/s and slows with a 0.42 s decay, so its range is about 0.6 mm. Nothing flies forever. A hit pins a hunter (`pinned` adds to `held`), breaks a coil in progress, and enough pins take the hunter apart. The king is big enough to stand in every plane, so shots hit it from any plane. **Holding FIRE also grips**, so one button gathers and throws.

### Controls
| | Keyboard / mouse | Gamepad | Touch |
|---|---|---|---|
| Fire | Arrow keys (aim), L or middle-click (along your heading) | Right stick (twin-stick), RB | FIRE (held) |
| Rise / sink | Wheel, Page Up / Page Down | D-pad up / down | RISE / SINK |
| Retune whole channel | `[` `]`, Shift + wheel | — | — |

Grip moved off RB, so RT alone grips. During an Expedition the right stick still trims the cross-phase, and RB fires.

### Saving
Unchanged mechanism (`game/save.ts`, `app/persist.ts`): the run autosaves on a timer, on pause, at each new world, and when the tab is hidden. Every new field (transit, shots, cooldowns, habits) is plain data and is saved with the run. The save slot is `antinode2.run` (schema `antinode2.save`), so it can never overwrite an Antinode 1 run.

## Slice 1b, as built: more drastic

The owner died in round two of slice 1 and asked for the additions to feel far stronger.

- **Shots** (`fling.ts`): speed 2.4 mm/s (was 1.5), decay 0.5 s, so the range is about 1.2 mm. One shot every 0.075 s. A hit adds 0.9 s of hold, so most hunters die in two hits and a mote in one. A hit shoves the hunter 14 µm. A shot that destroys something keeps going at 70% speed (piercing). It does 35% of a riposte to the king. A **pinned hunter can't coil or strike** until the pin wears off (0.35 s per second).
- **The dive dodges everything** (`run.ts` `contact`): between planes nothing can hurt you, not even the king's volleys, which pass through the gap.
- **Landing is an attack** (`vesicle.ts` `cavitate`): the vesicle collapses on landing (inertial cavitation) and sends a shockwave across the new plane. Hunters within 110 µm are thrown outward, lose any strike in progress, and are pinned for up to 0.9 s. Weakened ones die. The move is cheaper (10 stamina, 0.45 s, 0.25 s recovery).
- **Water graphics** (`app/water.ts`, decoration only, never changes the rules):
  - each plane has its own colour (deep blue floor, teal middle, pale aqua top), lit from where you are
  - a crawling net of caustic light, and floating particles at three depths drifting with the current
  - ripples with a bright crest and dark trough from every throw, hit, kill and landing, plus a wake behind you
  - wavefronts leaving your body all the time, because you are a sound wave
  - the bubble that carries you, with its highlight and a trail of small bubbles
  - landing: the camera breathes in while you travel and punches on landing, the screen washes with the new water's colour, and the plane's name appears large
- **Cost:** about +5 ms per frame in a software-rendered browser (15.7 ms against Antinode 1's 10.7). The caustics and water colour are painted at a third of full size and stretched once. On real devices canvases are drawn by the GPU, but still measure on the Pixel.

## Slice 2, as built: from crystal to life

**The maths** (`src/platonic.ts`, tested in `test/platonic.test.ts`):
- **The crystallographic restriction, computed.** An n-fold rotation can keep a lattice only if 2cos(2π/n) is a whole number. That holds for n = 1, 2, 3, 4 and 6 and nothing else. The test checks every rotation in all 32 crystal point groups against it.
- **The three Platonic rotation groups** T, O and I are generated by the existing group-closing code in `symmetry.ts`. Their sizes are 12, 24 and 60. The icosahedral group I contains five-fold rotations, which a lattice can't have.
- **Capsomer sites are computed, not listed.** They're where one axis lands under every rotation of the group, and that set *is* the solid's corners: 4, 6 and 12 vertices, with 6, 12 and 30 edges. The test also checks Euler's formula (V − E + F = 2).
- **Rings that can't close a shell, and why:** dimers have no corner; hexamers tile flat (closing any shell needs exactly 12 pentagons, by Euler).

**The game** (`game/protein.ts`):

| Rung | How you get there |
|---|---|
| GEOMETRY | Start of the run |
| CRYSTAL | Your first cell |
| PROTEIN | **FOLD** (tap): string the selected rack cell onto the chain you're carrying. All cells must be the same kind, up to 6. **FOLD** (hold 0.4 s): release the chain onto the nearest node your hand holds |
| FOLD | Grip the chain for 2.2 s and it closes into a ring of k. Released, it slowly unfolds. Your gripping hand acts as the chaperone (anything within 70 µm of your trap counts as held) |
| SHELL | Bring identical rings together in your grip. 4 trimers make a tetrahedral cage (12 cells), 6 tetramers an octahedral cage (24 cells) |
| LIFE | 12 pentamers make the **icosahedral capsid (60 cells)**: the full-screen moment |

- **Finished shells sing:** they fire at the nearest hunter on their own plane within 260 µm, every 1.1 s (T), 0.8 s (O) or 0.45 s (I). These are the towers from the original wishlist.
- **The capsid replicates:** every 18 s, a copy of its subunit cell appears in your rack. That's life.
- **Shells carry over** into the next world.
- **Refusals are explained** in-game: a ring of a different size, a different cell, too many pieces, a dimer, a hexamer.

**Controls:** FOLD is G on keyboard, L3 on gamepad (in an Expedition L3 stays the forge), and a FOLD button on touch.

**Saving:** the save format went from version 1 to 2. Older saves are migrated on load (no proteins yet, rung set from whether you had made cells). The save check also refuses proteins that name a cell type that doesn't exist.

**What it looks like** (`app/life.ts`):
- beads on a string that curl into a ring as the chain folds
- shells as slowly turning 3D wireframes, with a k-gon on each filled corner
- five-fold always drawn in gold
- the ladder along the bottom of the HUD
- a big moment for each new rung and each shell closing; LIFE gets a giant golden icosahedron over the darkened water

**Not tuned yet:** an icosahedron costs 60 cells, so it's a late-run goal. Whether that's the right pace needs play.

### Tests
- `test/sequel.test.ts`: the new rules, including an exact save-and-restore mid-hop with shots in the air.
- `test/sequel.browser.mjs`: rise, sink and fire on a phone and a desktop in a real browser, and that pausing saves them.
- Six Antinode 1 tests assumed a flat first world. Each was updated in place, with a comment saying why.

## Slice 3, as built: into the matter (2026-11-14)

*Asked for by the owner, 2026-11-14:* mix "the third dimension" with "you are the bound field". The depth half already existed (slice 1's planes), so the new part is playing as the field from `game/bound.ts`: a mode its world's own lattice won't carry.

**Getting in** (`game/run.ts` `sinkIntoBound`): stand on the bound field on the floor plane (within `BOUND_REACH`, 100 µm) and SINK. The water freezes, and its clock stops while you're away. A prompt under the field says how.

**The rules** (`game/matter.ts`, pure, no dependency on the run):
- The matter is 3 strata of 13 × 9 tiles: bedrock (always a wall), open (never a wall), the port, and crystal domains of three types.
- **A crystal domain is a wall exactly when its complete band gap contains your frequency.** The gaps are `bands.completeGap` for silica rods in this world's water at fill 0.48, solved once and scaled as 1/a. Gaps sit at 0.74–0.82, 0.95–1.05 and 1.19–1.31 of the bound frequency; lattice spacings are 152, 118 and 95 µm in the first water.
- **You leak through open sides.** Two open sides (a waveguide) leaks 0.008/s. Each side past two adds 0.22/s, so open field dissolves you in about 2 s. One open side (a dead end) heals 0.04/s, and a sealed cavity heals 0.12/s.
- **Retuning is the verb:** Z / X, right stick, or the TUNE buttons on touch, at 0.3 of the bound frequency per second, from 0.62 to 1.42. Retune a domain you are standing in into its own gap and it **squeezes** you out: −0.35 coherence.
- **Strata:** the slab between two strata carries you only at its thickness resonance, `bawResonance` for a slab pitch/r thick, which is exactly r × the bound frequency (0.88 and 1.12). RISE / SINK there; it takes 0.5 s and nothing leaks meanwhile.
- **Getting out:** reach the port on stratum 3. That frees the field (as a built crystal would) and pays 160, twice the built-free reward, plus 2 integrity. Dissolving costs 1 integrity but never the last one, because nothing held you, and in this game nothing dies except by being held.

**Maps** are cut around a guaranteed route: two stretches per stratum, each a corridor walled by a different crystal type, ending in vaults sealed by bedrock (the safe places to retune, since between bands every crystal is passband). Everything else is noise. A search over (stratum, tile, tuning) checks each map is solvable before it's used.

**Saves:** version 3. A run saved inside the matter restores inside it; v2 files migrate in the water.

**Tests:** `test/matter.test.ts` (15): the gap and slab physics against the solver and formula, every rule on hand-built maps, 40 seeds solvable, a bot that plays the route on 25 seeds and escapes each with more than half its coherence, and the run integration and save round trip. `test/matter.browser.mjs` (13 checks): enter, tune, port and exit on desktop; enter and TUNE buttons on a phone.

**Not done yet:** nobody has played it. No sound design beyond reused cues. Gamepad tuning uses the right stick and is untested on a real pad.

### What lives in the matter (2026-11-14, same day)
Everything in the matter obeys the rule you do: it exists only where its domain carries waves. **Hold it in a wall** (your frequency inside its domain's gap, on your stratum, for 0.6 s) and it is crushed: +0.08 coherence. 0.6 s is longer than a full-speed sweep takes to cross a gap, so passing through a band never kills anything by accident.
- **Scatterer** (gold spinning spark): wanders passband tile to tile, never into a wall. A touch costs 0.18 and *scatters* it at least 5 tiles away, so a scatterer walled into your corridor costs you once, not every time you catch it. 1 per stratum, 2 on the top one.
- **Absorber** (black hole, purple ring): sits in a domain of the one band your stratum's route does not use, near the route. It drains 0.08/s within 1.6 tiles and shows a tether while it does. Killing it means tuning away from your own corridor walls for 0.6 s.
- **Echo** (magenta rings): on strata 2 and 3, your own reflection replays your path 2.5 s behind. It catches you if you stop too long (0.18).

Balance check (`test/matter.test.ts`): a bot that follows the route and never dodges escapes all 25 seeds; over 40 seeds the median coherence at the port was 0.75 and the worst 0.14.

## Graphics pass (2026-11-14)
- **Every enemy has its own model** (`app/bestiary.ts`): faceter (cut gem, blades open on the wind-up), dislocator (hexagon slipping along its glide plane), phason (five-fold rhombs that re-tile), tender (ciliated bell with a cross of light), leech (ringed worm, toothed sucker), ribbon (travelling-wave strip), sentinel (plated dome, one eye that opens to strike), vesicle (bilayer bubble), mote (flicker), husk (cracked shell leaking light, six legs), splitter (cell pinching in two). Wind-up and strike change each model; held bodies tremble. Bodies under 5 px draw as a dot.
- **Player forms** (`game/forms.ts`, drawn in `app/bestiary.ts`): strider, lancer, diver, mason, phantom, plus the companion forms weaver and warden. A toast announces when your body grows. New habit counters `built`, `dives`, `escapes` (save version 4, migrated).
- **Inside the matter** (`app/matter-view.ts`): walls flare as they switch on and shimmer away as they switch off; current runs through passband; rods twinkle; deep dust in the background; your mode is drawn as the crossed standing-wave pair, with a wavelength set by your frequency.
- Budget: paths only, no per-body gradients or shadows, and strokes of one style share one path. With 120 beasts on screen and software rendering, a frame costs about 2 ms more than before the models (28.5 vs 26.4 ms median, first and coolest pass; later passes drift as the i9 throttles). Not yet measured on the Pixel.

## Perks and sound (2026-11-14, later)
- **Perks** (`game/forms.ts` `perks`, multipliers read by `fling.ts`, `vesicle.ts`, `run.ts placeCell` and the matter): tier 1 / tier 2. Lancer: shot speed and pin time ×1.25 / ×1.5. Diver: vesicle cost ×0.7 / ×0.5, landing reach ×1.3 / ×1.6. Mason: building strength ×1.25 / ×1.5 (strength drives discharge damage, so this is kept modest). Phantom: matter leak ×0.7 / ×0.5, tuning speed ×1.25 / ×1.5. The growth toast says what the new body is good at.
- **The matter hum** (`app/sfx.ts` `matterHum`): inside the matter you are heard as a tone whose pitch is your frequency's ratio to the bound frequency times 165 Hz, so retuning is audible. A beating second voice roughens it in proportion to how fast you are leaking. It is silent in the water, paused, or between screens. Unheard by anyone yet: headless browsers do not play sound.


## The Keeper, and fixes (2026-11-14, evening)
- **No dives during a fight.** The water stops while you are in the matter, so diving mid-reign froze the king: a free pause. `sinkIntoBound` now refuses during `reign`, and the field's prompt and the SINK refusal say why (`diveRefusal`).
- **The Keeper** (`game/matter.ts` `guard`, `keep`): the top stratum's port is sealed (a wall) while three cores live, one per band, each in a domain within 2.9 tiles of that stratum's middle vault, which is sealed at every tuning. A core cracks when held in a wall for `CRUSH_TIME` **from within 3.5 tiles**: your frequency walls the whole stratum, but a mode only drives what is near it. Live cores drain 0.03/s within 2.5 tiles. Every 5 s the Keeper's eye turns gold for 1 s, then a pulse front sweeps 7 tiles at 5 tiles/s and costs 0.12, unless you are in a dead end or sealed pocket. The last core gives back 0.3 and opens the port. The dial marks each live core's band. Map solvability treats the seal as breakable (guaranteed by placement). A route-following bot that cracks the cores from the vault escapes all 40 seeds (median coherence 0.78, worst 0.24).
- **Mouse steering in the matter** was steering toward a point in the WATER, so a mouse player drifted in a direction unrelated to the board. It now aims at the tile under the pointer (`app/matter-view.ts` `tileUnder`).
- **Lesson cards** inside the matter, once each: YOU ARE A FREQUENCY, OPEN FIELD LEAKS, THE WAY UP IS A FREQUENCY, HOLD IT IN A WALL, THE KEEPER.
- **Save audit** now checks the matter's lattice spacings, route and Keeper.

## The court — `game/court.ts` (built 2026-11-24)

Every plane of the stack has its own throne, each standing somewhere different (plane 1 where the old throne stood, the others on a ring around it). You feed each throne separately, standing on its plane; what you feed each one is the king it becomes. Crowning (from any plane) wakes every throne that was fed.

- **Only the king on your plane fights.** `run.throne` is always the throne of the plane you stand on, so every older rule (feeding, discharges, shots, volleys, taming) is about the king in front of you. A king's arms travel in its own water only, so changing plane dodges them.
- **A king you leave knits** back 2% of its max HP a second (`KING_KNIT`). Changing plane is a choice of fight, not a free reset.
- **A king that falls while others stand** pays score, gives +1 integrity, and leaves its plane quiet. The world is born only when every king you woke is down (killed or bonded).
- **Waveguide echo shots** travel on the other plane and can wound the king there while you fight this one.
- **The next world is made from everything the court was fed**, replayed as one sovereign (`unionOf`), so splitting cells across planes changes the fights, never the inheritance.
- **Temperaments** (only when two or more kings wake together; a lone king is unchanged): the floor's king is a **Warden** (×1.35 HP, ×0.7 speed, volleys ×1.25 apart, knits ×1.5), the top plane's a **Skirmisher** (×0.7 HP, ×1.6 speed, volleys ×0.7 apart, knits ×0.5), any plane between a **Duelist** (unchanged). The direction follows the stack, which gets lighter going up; the numbers are gameplay (`TEMPERS`).
- **Signature moves** (court.ts): the **Skirmisher skips**: every 4.2 s it stops for 0.6 s and shows its lane ("SKIP!"), then lunges across your line at 7× its pace. The **Warden braces**: while winding a volley it takes 45% damage (gold shell, "BRACED"). The **Duelist parries**: every 4.6 s its guard rises (0.45 s) and stays up 1.3 s; a shot that reaches it then comes back at you as one of its arms ("PARRIED"). Hit it with the guard down.
- Save version 5: a v4 file's one throne becomes plane 1's; the other thrones are put up empty on the first step.

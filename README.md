# MURMURATION LINE: lead 41 storks, morph 4 formations, thread 36 rings across 3 dawn legs, ride 18 thermals, out-ring the rival flock, S-grade water landing

[![make.fun](https://make.fun/badge/best-flight-game-20261220-1200.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![rank](https://make.fun/badge/best-flight-game-20261220-1200/goodghost1/best-flight-game-20261220-1200-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)
[![reward](https://make.fun/badge/best-flight-game-20261220-1200/goodghost1/best-flight-game-20261220-1200-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261220-1200)

**You do not fly one bird. The 41-bird flock is the aircraft, and changing
its shape changes your speed, turn rate, stamina and ring-gate width.**

You are the lead stork of a migratory flock crossing wetlands, rice
terraces and a storm coast at dawn. **Morph between 4 formations in
flight** — every morph visibly re-flows all 40 followers into the new
shape:

| Formation | Shape | Flight effect | Best for |
|---|---|---|---|
| **1 V** | Wide echelon | Balanced speed, wide gate, gentle drain | Gold rings |
| **2 ARROW** | Narrow spear | Fast, narrow gate, hungry wings | Teal speed gates |
| **3 BALL** | Tight murmuration ball | Sharp turns, flock rests and recovers | Violet BALL gates |
| **4 RIBBON** | Wide sine wave | Widest gate, climbs thermals hardest | Thermal rings, ring edges |

Across **3 dawn legs**, each its own mission with its own ring composition,
gate order, rival pace and thermal strength — Wetland Dawn teaches the
morph, Terrace Gold is thermal- and rose-ring-heavy with stronger lift,
Storm Coast is speed-gate-heavy in rain cells against a faster rival —
you thread
**36 target rings**: gold rings pay, rose rings refill stamina,
violet formation gates pay full points only in their named shape, and teal
speed gates want their printed knots. **18 thermal spirals** rise over warm
water — ride one to climb and feed the flock. Consecutive rings stack a
**combo to x5** that a miss snaps and a 28-second timer fades; a
**PERFECT centre thread** pays half again, an edge graze can startle a
bird out of the flock, and each counted thermal lets a rested straggler
rejoin. The next-three-rings queue in the HUD makes morph planning
visible, and gate width blends with the morph, so the shape must exist
before it earns the catch. Stamina is the flock's shared heart:
ARROW, flapping and rain cells drain it, BALL and thermals restore it, and
an exhausted flock sheds tired birds to the reeds one by one. A tan rival
flock crosses the sky on its own ring pace — out-ring it for a bonus.
Radio calls from Sari at the reed station and Bimo at the lighthouse talk
you home, gusts shove the line sideways, and each leg ends with a
**water landing on the buoy-lit pond**: slow, centred and gentle for an
S grade, with **7 goals** checked per leg and **8 collectible stamps**
(First V, Spearhead, Murmuration, Wide Ribbon, Thermal Rider, Combo x5,
Rival Beaten, Soft Splash) across the migration.

The chase view keeps the lead bird large in frame over recognisable
terrain — mirror wetlands, terrace steps, a winding river, villages,
trees, mountain silhouettes and the landing water — with lit instruments
hugging the frame edges so the flight view owns the screen: speed and
altitude tapes, a heading strip, stamina and flock counters, formation
chips, an artificial horizon with vario and wind, an approach plate on
final, and one bottom counter strip tracking rings, combo, thermals,
rival, next objective and course progress. Title, briefing, pause, help,
splashdown report and crash screens complete the loop, with synthesised
wind, wingbeat, morph-whoosh, chime, splash and generative dawn-chorus
audio that thickens with your combo — no files, no network. A gamepad
works too: left stick steers, A flaps, B dives.

The four screenshots show all four formations and all three legs, in
order: **cover** — V formation approaching a gold ring over the Wetland
Dawn, rival flock labelled crossing high; **ribbon** — the wide sine
ribbon at the violet RIBBON gate over Terrace Gold, thermal spiral
labelled; **storm** — ARROW spear at 83 kt toward the teal speed gate
in Storm Coast rain; **approach** — the flock compressed into BALL for the Storm Coast finale,
slowing over the buoy-lit landing water with the approach plate lit.

## Play

Static files, no network, keyboard and mouse. Serve the folder and open
the game:

```
node serve.ts        # then open http://localhost:8080
```

Arrows/WASD bank and pitch (or hold the mouse / touch to steer, wheel or
two-finger tap morphs; on touch screens FLAP/DIVE/MORPH/PAUSE buttons appear), 1/2/3/4 morph formation, Q/E cycle, Space flap,
Shift dive, C camera (chase/wide/close), P pause, M mute, H help, Enter launch/next,
R refly. Screenshot staging lives at
`?shot=cover|ribbon|storm|approach|ball|title` and `?shot=autotest` flies leg 1
start to finish with the autopilot; `?auto=1` is a live autopilot demo.

## Layout

- `game/js/config.js` — `FORMATIONS` physics table, `formationSlot()`, 3 legs, goals, stamps
- `game/js/state.js` — `morphTo()`, thermal lift and stamina economy in `update()`, `ringCrossed()`, `finishLanding()` splashdown grading
- `game/js/render.js` — `slotScreen()` follower morph interpolation, `drawLeadBird()` lead stork, projected terrain, rival flock, thermal spirals
- `game/js/hud.js` — edge-hugging lit tapes, heading strip, formation chips, counter strip
- `game/js/screens.js` — title, briefing with forecast, pause, help, splashdown and crash reports
- `game/js/input.js` — keyboard, mouse, touch and gamepad steering
- `game/js/audio.js` — synthesised wind, flap, morph, chime, splash and generative music
- `game/js/autopilot.js` — `autopilotIntent()` policy and `stageShot()` fixed-seed screenshot staging (cover/ribbon/storm/approach)
- `game/js/rng.js` — deterministic course layout and screenshot seeds
- `game/js/main.js` — fixed-step loop, layered rendering, screen flow
- `serve.ts` — tiny local static server for playing from the repo
- `main.ts` — hands game/ and screenshots/ in with the dossier

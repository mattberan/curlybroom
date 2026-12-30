# CurlyBroom — Design Doc

_Last updated: 2026-12-04 — renamed CurlyBroom; shot builder (v0.4)_

A training simulator for **curling sweeping**. It's not a scored game: you practise by repeating fixed throws until you can sweep them where they need to go. Built with Three.js in the browser.

## Pillars
1. **Sim-accurate physics is the product.** Nothing is exaggerated in normal play. Every number is calibrated against real-world benchmarks and kept in one tunable config.
2. **Deterministic throws.** Each scenario's throw is identical on every attempt, so the only variable is *your sweeping*. That's how the game teaches what sweeping does.
3. **Teaching mode is separate.** Exaggerated effects, slow motion and overlays live only in Teaching mode, never in Sim mode.
4. **No score.** Feedback comes from what happened (where it stopped, the ghost comparison, a sweep timeline), not from points.

## Modes
- **Sweep drills:** an AI skip calls ("Sweep!", "Off!", "Curl!", "Straight!"). You sweep, and an AI partner sweeper follows the same calls.
- **Skip:** you call the shot (broom, weight, turn) on the ice, then call the AI sweepers. Teaches reading the stone from the house. (v0.7 merged the old Skip drills and Call the shot modes into this one.)
- **Teaching mode** (toggle, works in both): exaggeration slider, slow motion, heat/friction overlay, predicted path, unswept ghost.

## Controls (sweeping)
- **W (tap):** weight on the broom. Taps per second = how hard you lean on the handle; ~6/s = chest over the broom head (full pressure).
- **S (hold):** come off the broom.
- **Mouse left/right:** stroke direction. Centre = straight across the path; magnets at ±45°, the directional sweet spot. **A / D** snap to −45° / 0 / +45°.
- **F:** broom head long-ways (parallel to the path) = centre "channel" sweep: speed without pushing the line.
- **Tab:** switch between the two sweepers. Kai stands on the skip's left and pushes toward the skip's right; Rowan the opposite.
- Normally one sweeper is **primary** (named by the skip). Both sweep only when the stone needs to go straight and further.
- Fatigue: hard sweeping drains stamina, which lowers effectiveness.

## Skip calls
OFF · SWEEP! (both) · "<name>! CURL!" (primary sweeps 45° toward the curl) · "<name>! STRAIGHT!" (primary sweeps 45° away from the curl) · CURL/STRAIGHT — HARD (primary directional + the other for weight).

## Physics model (custom, no generic engine)
- **Fixed timestep (e.g. 240 Hz), seeded, deterministic.** Required for identical replays and ghosts.
- **Stone:** about 19 kg, running band of about 12–13 cm, and spin (rotation rate and direction).
- **Ice friction:** a low base friction coefficient that varies slightly with speed. Calibrated to standard measures: hog-to-hog split time and hog-to-tee draw time.
- **Curl:** modelled on *how* real stones behave, not on any theory of why they curl. It's an empirical model fitted to observed behaviour:
  - lateral drift grows as the stone slows (most of the curl happens late);
  - total curl depends only weakly on rotation rate in the normal 2–4 rotation range, and very fast spin curls less;
  - a typical draw curls roughly 1–1.5 m (to verify).
- **Sweeping:** brushing adds heat to a strip of ice just ahead of the stone. Heat ∝ pressure × stroke rate × proximity, and it decays over a few seconds. Warmer ice has lower friction, so the stone goes further **and** curls less. A draw can gain roughly 2–4 m (to verify).
  - **Directional sweeping:** at 45° with the head perpendicular to the stroke, heavy pressure melts a channel that pushes the stone toward the stroke direction (~0.3 m over a full draw for one sweeper by default). A long-ways head in the centre adds speed without pushing the line.
  - **Spin:** more rotation runs straighter for longer, but still curls as it slows.
- **Collisions:** stone-to-stone impacts that are nearly elastic, with a tunable restitution value and a small transfer of spin. These cover takeouts, raises, tap-backs and freezes.
- **Ice:** one consistent championship sheet. It never varies between scenarios, but it can be tuned on the Settings page (draw time, curl, sweep effect, directional effect, bounce).
- Every "to verify" number gets researched and checked against sources in Stage 1 before we tune.

## Shot builder (the menu)
The menu has an overhead view of the house from the thrower's end. You click the target, then the skip's broom (where the thrower aims; you usually aim outside the target and let it curl in). Drag anything to move it. Turn is a switch, and weight (light ↔ heavy relative to the target) and spin are sliders. The unswept path is drawn live, including what it hits, and a dotted ring shows the perfect broom. The challenges are Open ice, Button, Block, Sneak around, Takeout, Freeze and Full house; each places stones relative to the target and the line. The classic drills are presets that load into the builder. Every built throw is deterministic.

## Win conditions
The rule, the "To win" text and the AI skip's objective all come from `src/goals.js`. The green ring is the scoring zone, normally 25 cm in radius. Freeze, Tap-Back, Raise, Heavy Draw and takeouts have their own rules. `test/goals.test.js` plays every drill the way the menu loads it: following the skip must win, for the AI crew and for an imperfect player on either broom.

## Skip mode: calling the shot
The skip sets the line with the broom (A D) and shows weight by moving a glowing band up and down the sheet to the spot where the stone should stop (W S). Past the back line, the band steps through the takeout weights: hack, control, normal and peel. Q flips the turn.

- **The starting call is never right.** It begins 25–50 cm off the broom and 0.6–1.5 m off on weight (or a different takeout weight). Retrying the same shot keeps your call.
- **Sweep range, not a path.** While calling, a translucent cyan area shows where a good delivery of the call can go: one edge is nobody sweeping, the other is both sweepers hard the whole way. P hides it. The call panel and weight label stay hidden unless Caps Lock is on. Nothing is shown once the stone is thrown, and there is no unswept-path overlay anywhere in the game.
- **The thrower.** *Scripted*: the builder's throw becomes the thrower's mistake (its weight error and its line relative to the perfect broom), applied around whatever you call, so presets keep their meaning and every attempt is the same. *Human*: a fresh small random miss each throw.

## Phones and tablets
`src/touch.js`, used when the device has no mouse (or with `?touch=1`). Skip mode only for now. Drag sideways for the broom and up or down for the weight; past the back line the drag steps through takeouts. Calls, turn, view (High / Low / Line) and Throw are buttons in a dock beside the ice: the 3D view is sized to the space left over, so nothing covers the house. The menu is a list of shots, with the builder behind a button. Next: scrub-to-sweep, then a home screen app.

## Training (opt-in)
A guided tour started from the menu ("New here? Try the training") or the help screen. It's never shown automatically. Twelve short steps on real throws (`src/tutorial.js`): watch a throw your teammates sweep, tap W, hold S, broom angle, follow the skip on a throw 1 m light, brooms up near stones, then skip mode (broom, weight band, sweep range, calls). Practice steps move on by themselves once done. Every step can be skipped, Back replays the previous step, and Esc or ✕ returns to the menu with your settings unchanged. The training throws are counter-clockwise open-ice draws; a test checks the sweep throw needs sweeping and is makeable by a crew following the skip.

## Scenario system
Each scenario is a JSON file containing: stones already on the sheet, the throw (release speed, line, spin), the ice profile, the target, and the AI skip's call logic.

Starter library:
- **Weight:** light (sweep hard and early), heavy (stay off), right weight (judge it).
- **Curl:** over-curling (sweep late to hold it straight), under-curling (stay off and let it fall).
- **Guards:** come around a guard (sweep to keep it from over-curling into the guard).
- **Contact:** freeze (stop touching a stone), tap-back, nose hit / takeout, raise.
- **Traffic:** a port, a double guard, a crowded house, and drawing behind cover.
- **Random Busy End:** a seeded random layout of 4–9 stones plus an open spot. Every layout is checked so a perfect throw makes it cleanly and the AI crew can sweep the preset short throw into the green.

Feedback after each attempt: ghost replay of your previous attempt and of the unswept stone, a sweep timeline (when and how hard you swept), and where it stopped compared with the target.

## Visuals
Realistic sheet: pebbled, reflective ice, painted house rings, granite stones. The rink (`src/render/arena.js`) is modelled on a real six-sheet club: cream walls, glulam beams, white ducts, alternating blue and red houses, scoreboards and flags at the far end, a lounge window behind the thrower. No real club or sponsor marks. Curlers are simple and stylized at first. Four views, C forward and X back, stopping at each end: sweeper (default in Sweep drills), skip (default in Skip mode), skip low (just above the ice), and see the line (low, locked onto the stone's exact current heading, for judging line rather than weight).

## Build stages (small, each one playable)
0. **Scaffold:** Vite + Three.js, a regulation-size sheet, cameras.
1. **Physics core:** headless deterministic simulation, Node tests calibrated against researched benchmarks, debug top-down view.
2. **Sweeping:** mouse and key controls, heat field, a visible brush, fatigue.
3. **Scenarios:** JSON loader, the first 5 drills, reset, ghost replays, sweep timeline.
4. **AI skip and partner:** calls (text, then audio), and an AI sweeper that follows calls.
5. **Skip drills:** you call, the AI sweepers respond.
6. **Visual pass:** ice shader, reflections, lighting, curler models.
7. **Teaching mode:** exaggeration, slow motion, overlays.
8. **More scenarios.**

## Reference: ProStoneCurling (what it does and our angle)
- It's a portrait mobile game made in Godot. Sweeping is three tap buttons (Sweep Outside / Center / Inside), and each one bends or extends the path by a fixed amount. Modes are Famous, Training, Takeout and Chaos.
- Ideas worth adopting (our own art, not copied): a dotted trail showing the stone's path, a mini-map of the house in the corner, and a clean top-down view of the house.
- **Where we differ:** our sweeping is continuous and physical rather than discrete taps. Pressure, stroke rate, brush placement, timing and fatigue all matter, sweepers follow calls, and the size of each effect is realistic. Directional (side) sweeping has only a small effect under modern brush rules, so we won't show the big bends their arrows suggest.

## Open questions
- ~~Name~~ → **CurlyBroom** (decided 2026-12-04).

## Brooms up near other stones

Sweepers can't sweep between two stones that are almost touching. When another stone sits just ahead of the moving stone (within about 0.35 m of the gap and overlapping its line), all sweeping stops and the sweepers lift their brooms beside the stone. In sweep mode the player isn't marked down for this.

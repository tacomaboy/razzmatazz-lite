<!-- Status: plan only, not built (2026-11-21). Written by Codex (gpt-6.2-astra, medium effort, read-only) to avoid clashing with the mobile and station work in progress; build it once those land. -->

# Flight school before Mara’s call

Razz leaves the starter-ship page in the hull they chose. The ship’s computer lights up on comms. “PREFLIGHT RECORD MISSING. WE CAN FIX THAT. TAKE THE HELM.” A short course loops back to the nearest dockable station. Budget **five minutes**, with up to three more for practice. Pause offers **SKIP TUTORIAL** from the first flight frame.

## The flight

The computer speaks once on entry to each step. The HUD keeps the objective and current control hint visible after the portrait clears. Each step advances on the result in the right column.

| Step | Ship computer | HUD objective and completion |
|---|---|---|
| 1 · Helm | “TURN TOWARD THE BEACON. GIVE HER SOME THRUST.” | **FLY TO THE BEACON.** Place it slightly off the bow in clear space. Register steering and forward thrust, then entry within 80 units. |
| 2 · Boost | “KEEP THRUST ON. ADD BOOST. THERE IS ROOM.” | **BOOST PAST THE BEACON.** Move the marker ahead. Count half a second of actual boosted flight and crossing the marker radius, in either order. |
| 3 · Guns | “TRAINING DRONE AHEAD. POINT THE NOSE AT IT. ONE HIT WILL DO.” | **HIT THE PRACTICE DRONE.** Count a primary shot from Razz striking the marked drone. Flash its hull and leave it available. |
| 4 · Missile | “KEEP THE DRONE IN YOUR SIGHT UNTIL THE LOCK TONE. THEN LAUNCH.” | **LOCK AND LAUNCH.** Require a completed lock and a missile actually launched at that drone. The Morvak fighter has missiles. For the Helios shuttle and Ossar transport, announce “SIMULATED LAUNCHER ONLINE FOR THIS EXERCISE” and enable one training launch. |
| 5 · Special | Morvak: “FACE THE DRONE. CATCH IT WITH THE SALVAGE HARPOON.” Helios: “ENGAGE SOLAR VEIL. YOUR SIGNAL SHOULD DISAPPEAR.” Ossar: “HOLD THE MASS DRIVER CONTROL UNTIL THE SLUG CLEARS THE NOSE.” | **USE [SPECIAL NAME].** Require tether attached, veil activated, or slug fired respectively. Bring the drone back within the harpoon’s forward arc and range. |
| 6 · Evasion | “ROLL ONCE. THE INSTRUMENTS ARE BOLTED DOWN.” | **PERFORM A BARREL ROLL.** Count an accepted roll in either direction. If boost is low, show **LET BOOST RECHARGE**, then restore the gesture hint. |
| 7 · Instruments | “OPEN THE SECTOR MAP TO FIND PORT. THE JOURNAL KEEPS YOUR ORDERS.” | **OPEN MAP · OPEN JOURNAL.** Check off each overlay when it actually opens, in either order. Advance after both close. |
| 8 · Dock | “APPROACH [STATION]. REQUEST DOCKING WHEN THE STATION ANSWERS.” | **DOCK AT [STATION].** Mark the nearest eligible station at step entry. Finish when `World.dock` sets `pilot.docked` to that station. Mara’s first transmission plays over the port scene. |

## Control prompts

Use one action lookup per input mode. The columns below give the player-facing wording. Follow the last deliberately used source, ignore stick drift and synthetic keyboard events, and update the current hint without replaying the line. Touch wording follows the named control so it also works left-handed.

| Action | Keyboard + mouse | Touch | Gamepad |
|---|---|---|---|
| Steer / thrust | A/D TURN · W THRUST | PUSH FLIGHT STICK TOWARD BEACON | PUSH LEFT STICK TOWARD BEACON |
| Boost | HOLD W + SHIFT | PUSH STICK + HOLD BOOST | PUSH LEFT STICK + HOLD LT |
| Aim / fire | POINT MOUSE · HOLD LEFT CLICK | HOLD AIM AREA · DRAG TO AIM | AIM RIGHT STICK · HOLD RT |
| Lock / missile | AIM UNTIL TONE · PRESS F | TAP DRONE · WAIT FOR TONE · TAP MISSILE | AIM UNTIL TONE · PRESS B |
| Special | PRESS Z | TAP SPECIAL | PRESS X |
| Mass driver | HOLD Z UNTIL FIRED | HOLD SPECIAL UNTIL FIRED | HOLD X UNTIL FIRED |
| Roll | DOUBLE-TAP A OR D | FLICK FLIGHT STICK SIDEWAYS ACROSS THE BOW | FLICK LEFT STICK SIDEWAYS ACROSS THE BOW |
| Map / journal | M / J | TAP MAP / JOURNAL | D-PAD UP / DOWN |
| Dock | ENTER AT DOCK PROMPT | TAP DOCK | PRESS A AT DOCK PROMPT |
| Pause / skip | ESC → SKIP TUTORIAL | PAUSE → SKIP TUTORIAL | START → SKIP TUTORIAL |

## Integration and safety

- **Entry and exit.** `src/ui/opening.ts` already supplies `ship`, `flags` and `log`. In `src/main.ts`, have the **new** branch of `act` request deferred story startup through `fresh`. `World` currently calls `story.start()` in its constructor, so changing only `if (opening.done)` would let Mara start early. Give this new-game path a dormant story through opening and training. Keep `world.chooseStarter` in the existing handoff, copy the flags/log before clearing `opening`, then start training. One idempotent exit cleans up and calls `world.story.begin(flags, log)`. Preserve `src/game/story.ts` beat `call`, its choices, and the existing docked comms handling.
- **State and input.** Add `src/game/tutorial.ts` for the ordered steps, copy, prompt tables, waypoint and step-local evidence. Keep one optional instance on `World`. Consume merged controls and accepted simulation events. Use `src/core/controls.ts`, `touch.ts`, `gamepad.ts` and the `main.ts` input merge being built under `docs/mobile-plan.md`. Observe map/journal transitions in the UI frame because overlays stop simulation. Add the conditional single-player action in `src/ui/gameMenu.ts`. Give pause/skip priority even inside an overlay or docking animation. On skip, close tutorial overlays and safely resolve an in-progress approach.
- **Range isolation.** In `src/game/world.ts`, defer initial merchant seeding in `loadSector` and hold `traffic` for this fresh sector until exit. Spawn a marked, stationary, unarmed `makeShip` target. Bypass its `think` and weapon AI. Let `hostile`, `lockCandidate` and `updateLock` recognize it for pilot targeting. Intercept practice impacts before `damage`, `grief` or `kill` can award kills, standing or loot. Suppress pilot damage from every source, including collisions, and isolate collateral hits and mining rewards. Allow map inspection while gating warp, jump, boarding and premature docking. Remove training bolts, locks, tethers and transient effects before restoring traffic, boost and special readiness.
- **Equipment and HUD.** Use `World.control` and `fireMissile` for the training launcher without editing shared hull definitions in `src/game/races.ts`. Observe successful effects in `src/game/specials.ts` and `World.startManeuver` after `ComboReader` or a gesture supplies the roll. In `src/ui/menus.ts`, reuse `drawComms` and `drawObjective`; give the computer a distinct instrument-face portrait in `src/ui/portraits.ts`. Expose the training waypoint through `World.objectivePos()` for the existing marker and minimap. Preserve the separate `me.tracked` / `jobPos` contract marker.
- **Saves.** At tutorial entry capture a clean starter checkpoint. During training, `World.saveState()` emits that checkpoint plus optional pending opening flags/log in `src/game/save.ts`. `World.loadState()` consumes the payload and begins Mara’s call at the clean launch position. Saving leaves the live exercise running. Finish docking before its queued autosave writes. Existing saves, Continue, hosts and guests never enter training.

## Verification and build order

1. **Lifecycle and saves, ½ day.** Extend `tools/story/world.ts` under `npm run test:story`. Verify silence before exit, all three hulls, skip at every step, repeated exit, opening-dependent Mara dialogue, checkpoint round-trip, legacy saves and multiplayer exclusion.
2. **Range and objectives, 1 day.** Drive a real headless `World` through each completion condition. Check misses, partial locks, early driver release, rejected rolls and dock requests leave the step pending. Exercise collisions and sustained fire without the harness’s hull refill. Check standing, kills, loot, traffic, cleanup and post-exit spawning.
3. **Comms, controls and playtesting, 1 day.** Verify prompt switching and overlay progress headlessly. In browser, test all starters, beat-timed firing, offscreen guidance, skip during approach and Mara’s first line in port. On phone and Bluetooth pad, check simultaneous aim/launch, mirrored controls, portrait clearance and course duration. Recheck input and station hooks after concurrent changes land.

**Open decision.** Should launcherless pilots practice a simulated launch? **Recommended: yes.** It teaches the lock tone on every route while preserving the chosen hull’s equipment. The main pacing risk is travel time in the Ossar transport. Size the course using that hull first.


## Built since: the warship and boarding lessons (2026-11-21)

After the dock step (no longer the last) the cabinet swaps in a sim destroyer of Razz's race, then boards a holo frigate. Ten steps more, eighteen in all; the end card, the rank and LEAVE THE SIMULATOR count them all. The sim world is still thrown away afterwards, so the real game starts in the chosen hull.

| Step | Done when |
|---|---|
| 9 · Warship | A quarter turn on the helm AND a roll refused (TOO HEAVY FOR STUNTS). |
| 10 · Turrets | Hits on the frigate, and two batteries fired (she sits 55 degrees off the bow, inside the starboard arc; turning toward her brings the helm gun in). The line covers the beat, the dotted arcs and the WEAPONS list. |
| 11 · Target | Picked by hand (middle button, a tap, T). A lock made by pointing does not count. |
| 12 · Lock | A missile homing on her while the lock holds (the launcher fires blind without one; that does not count). |
| 13 · Shields | Her shields knocked to zero (only the shields: her hull is never touched). |
| 14 · Board | She is brought alongside, shields held down; Razz goes aboard. |
| 15 · Deck | Walked, ran until the breath bar dipped, and fired. |
| 16 · Use | The bridge's locked door hacked open (E, then the arrows). The line explains the badges. |
| 17 · Capture | The bridge console hacked AND both crewmen down. |
| 18 · Airlock | Back out through the hatch: SIMULATION COMPLETE. Out earlier, the boarding starts over from step 14. |

The training deck is `BoardingSetup.sim`: two ordinary crewmen (one on the bridge), only the bridge door locked, no cargo or locker credits, machines that only flash, and a boarder who is never hurt. Nothing aboard is paid out (World.endBoarding). Boarding on foot reads the keyboard and mouse only for now, so the touch and pad hints say so.

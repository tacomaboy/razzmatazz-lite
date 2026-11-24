# Review: world area

## Progress
- [x] save, keep, economy, quests, pilot, story, trench (read)
- [x] world.ts: all but mounts (2340-2640) and the mirror (7430+), covered by test:titans and test:net
- [x] tutorial, titans, gear, outfit, port, arcadePlay, difficulty, spindle (skimmed specials, berth)
- [x] cleanup; full test run green on the final code (all suites, NET_SEEDS=6, review, build)

## Findings (checks in tools/review/world.ts)
1. MEDIUM world.ts control(): a boost lit before docking/warp/gate/death stayed `boosting` (fly() drained the
   meter in port, no refill). Fixed: the early-return branch puts the boost out.
2. MEDIUM keep.ts cleanPilot(): dropped paint (paid GOLD/CHROME), hullMax (hull share then read against
   LEGACY_HULL), razzLook, razzTone from a guest's kept/offered pilot. Fixed: carried, range-checked.
3. LOW world.ts objectivePos(): on a planet surface a station/planet/escort beat's marker fell back to the
   surface's dead gate at (-20000,-20000). Fixed: null on a surface.
4. MEDIUM world.ts respawnPilot(): a pilot shot down mid-maneuver kept `maneuver`; after the respawn a flip
   flew on, setting the new ship's heading and velocity from before the death. Fixed: cleared on respawn.

## Cleanups
- removed dead exports PIRATE_RACES (races.ts), BOSS_NAME (story.ts)
- world.ts: two doc comments stacked over the wrong method (spinGate, spindleWanted) put back; the empty
  "Wrecks" section header moved to the wreck methods; double blank lines
- trench.ts end(): drops the run's scrape timers and hitBy (held ships after the run)

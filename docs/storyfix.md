# Story fix: a fair, warned and winnable endgame

The brief: deaths never decide an ending; warn before decisive fights and wait for READY; story fights
survive surface trips; a winnable finale (waves, allies, the Bellows boarding window, payouts, per-difficulty
tuning); endings that match the route (docs/story-review.md changes 4-6); a way on after THE LONG GAME.

## Design (shared by items 1 and 2)

- A beat with `decisive` (hunted, double_cross, trench_run, ashgrave, and the new `reckoning`) warns in its
  contact's lines what is at stake and carries a recommendation (`rec`) from the balance sim. After the
  conversation, the contact asks for READY: READY / NOT YET / a concession (let them have it). Nothing spawns
  and no clock runs until READY. NOT YET closes the channel; the prompt comes back when Razz launches from a
  dock, or on ENTER in flight. The HUD and journal mark the beat DECISIVE with the recommendation.
- Being shot down in a decisive beat is a retry: the hunters withdraw, Razz recovers at the last dock as
  usual, the beat goes back to waiting for READY (the contact says the other side waits). The Seam's
  countdown running out is a retry too (the ward holds).
- Endings that a death used to decide are now reached by the concession on the READY prompt (a choice), so
  every ending stays reachable: hunted -> HAND IT OVER (shard_taken), double_cross -> RUN (end_pawn),
  trench_run / ashgrave -> LET HIM GO (end_escape).

## What changed, by item

1. story.ts `retry` (death in a decisive beat, or the Seam's `woke`): ships withdraw (storyDismiss, allies too),
   clock reset, back to waiting; the contact asks again 6 s after Razz is back in flight. trench.ts ends the run
   on a retry (`storyTry`). Escort deaths are no longer "shot down": `mara:alone` / `mara:pod` and `logAlone`.
2. `Decisive` on hunted, double_cross, trench_run, ashgrave, reckoning: stake lines in the beat, READY / NOT YET /
   concession, `rec`. HUD (menus.ts drawObjective) and journal (quests.ts) mark DECISIVE. ENTER in flight hails
   (main.ts); launching from a dock hails (story.ts `wasFlying`). The Spindle takes Razz only after READY.
3. world.ts `keepStoryFight`: tail / enforcers / hauler / Ashgrave missing while their beat is under way are
   sent in again 4 s after Razz is back in open space (the Ashgrave as hurt as she left: `bossKept`).
4. Enforcer waves (difficulty.ts `pack`, `escort`, `enfHull`; `ENFORCER_GAP` 10 s). Allies (story.ts `ALLIES`,
   world.ts `spawnAllies`, tag 'ally', AI after the Ashgrave; count as Razz's side for damage; the Ashgrave's
   batteries take the nearest of Razz's side). New talk beat `rally` (who comes, Tallow's favour). Bellows window
   (`placeAshgrave(..., bellows)`, `bellowsT`), boarding hint line (world.ts `boardHint`, main.ts). Payout
   `STORY_PAY` 500 a chapter. Ashgrave per difficulty: `ashHull`, `ashShield`, `ashDmg`, `bellows`.
5. Epilogue and proof are Line[] (custody: HAS_SHARD / NO_SHARD / OPENED, core: cache_lost:fail). THE LONG GAME
   says the campaign is over. Recorder find saved at once (entryFlags/entryLog). `proof:copies`. Corwin's line in
   the Seam (waypoint through the next plate's gap, +8 bars). Slipped past the broodmother logged as such.
   Deacon's tail line reads `hull:*` (storyHull). Tallow's favour settled/refused in `rally`, echoed in endings.
6. Chapter 6 THE LONG GAME: long_call (Locke) -> long_trail (DEEPHOLD, Cinder Veil) -> long_found (allies) ->
   reckoning (decisive boss, the Maw, off TITAN'S MAW) -> end_reckoning "A RECKONING AT THE MAW" (or the
   concession -> end_loose "A LOOSE END"). Story.longGame reopens 60 s after THE LONG GAME, 20 s after loading.

## Progress

- [x] 1 Deaths never decide
- [x] 2 Warn + READY gate
- [x] 3 Story fights stay put
- [x] 4 Winnable finale (numbers: docs/balance.md "The finale"; reckoning Ashgrave patched to ASH_PATCHED 0.7)
- [x] 5 Endings that match the route
- [x] 6 After THE LONG GAME
- [x] Tests: tools/storyfix/test.ts added; test:story, test:trench updated to the new rules; all suites run (see final report)

# Review: on foot (boarding, decks, hive, bugs, scenes)

## Progress
- [x] boarding.ts (read in full)
- [x] boardingDeck.ts furnish + helpers (layout/paint skimmed: deterministic, covered by sig checks)
- [x] hiveDeck.ts, bugs.ts
- [x] ui/scenes/*, walk/room/base scenes, barTalk, traderLines, portraits, boardingArt, hiveArt (helper pass + spot checks)
- [x] tools/review/foot.ts (fails on HEAD, passes with fixes)
- [x] final test sweep: tsc clean, every suite OK, NET_SEEDS=6 6/6, review file OK, build OK

## Fixes
1. MEDIUM bugs.ts `lancer`: kept a pilot who went into the hive / landed / boarded / was stowed as its prey for
   ever (only dead or cloaked let it go), circling and diving on the spot while the rest of the party flew free.
   Now drops prey that is stowed or berthed/landed (hostileTo).
2. LOW boarding.ts `hackDone`: in a shared interior the host's own boarder finishing a hack after a guest had
   opened the lock / taken the bridge ran it again (second 'U' or 'C', banner, alert, capture credit moved to
   the host). Now a no-op when already done, and it closes the host's own panel on that lock.
3. LOW boarding.ts `hackFail`: alarmT = 6 cut a breached reactor's alarm (1e9) short. Now max (as the mirror).
4. LOW (latent) ui/scenes/kit.ts `rect`: wholly off the left edge on row 0 filled to a negative end (counts from
   the end of the surface: most of the picture painted). Now returns when nothing is on the surface.

## Cleanups (~40 lines)
- boarding.ts: removed unused FOOT_DEVICE_REST; drawRoomCard's orphaned doc comment back on it.
- boardingDeck.ts: merged generateDeck's two stacked doc comments.
- kit.ts: removed unused `wash`, `ctext`; razz.ts: unused `razzSmallH`; dead re-exports `disc` (props),
  `textWidth` (rooms), `TAU` (planetLand); planet.ts: dead `void ...` line and unused `f`.
- barTalk.ts: its compass table duplicated quests.ts `compass`; uses that.
- stage.ts: armory comment now names shipyards too (sellsArms types 1, 3, 7).

## Not changed (noted)
- roomScene seed is `seed*31 + room.length*977` (rooms of equal name length share it); the comment's promise is
  only "not the concourse's", which holds. ARCADE sign uses the LAUNCH icon (no arcade icon: new art).
- Negative ctx.seed would break planet.ts shuffle / rooms `% 97`; menus only builds non-negative seeds.
- Crew path buffer 512: a longer BFS path keeps its goal end; no deck is that long.

## Other areas
- MEDIUM src/game/gear.ts:111 `sellsArms` / src/ui/menus.ts:367: a surface city of type 1 (AMBERFALL, IRONDEEP), 3 or 7
  is not `st.planet`, so it is offered 'armory', but buildPlanet (sets/planet.ts) lays no armory hotspot and
  handleScene only reaches services through hotspots: the armory cannot be reached there. Fix: `sellsArms`
  also excludes `st.city`, or (a feature, in this area) planet.ts gets a gun shop spot.

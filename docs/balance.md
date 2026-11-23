# Combat balance

Measured by `npm run balance` (tools/balance/sim.ts): every test in src/game/scenarios.ts, 12 seeds each, fought headless in open space.
The world's AI flies the NPCs; a scripted player bot flies the pilots (closing, circling, leading its shots, missiles on a lock, boost).
Side A is listed first in each name (lawful, or the pilots); side B are raiders.

- **length**: first shot to the last kill (median, and the 20th-80th percentile); a draw runs to the test's time limit.
- **A / B / draw**: who won (a side wins when the other has nothing left alive within reach).
- **winner left**: the winners' survivors, and their mean hull and shield left.
- **accuracy**: hits / shots (a flak pellet is a shot), side A / side B.
- **to shields**: the share of all damage dealt that shields soaked up.
- **shields down**: how long a ship that died fought on with her shields down (median): the boarding window.
- **dps A / B**: damage each side dealt a second over the fight (shields and hull).

| test | length | A / B / draw | winner left | accuracy A / B | to shields | shields down | dps A / B |
|---|---|---|---|---|---|---|---|
| **PLAYER FIGHTER V PIRATE FIGHTER** (before) | 1s (1s-2s) | 100% / 0% / 0% | 1.0 at 100% hull, 98% shield | 60% / 3% | 36% | 0s | 49 / 0 |
| **PLAYER FIGHTER V PIRATE FIGHTER** (after) | 11s (10s-21s) | 83% / 17% / 0% | 1.0 at 90% hull, 82% shield | 71% / 61% | 51% | 6s | 19 / 10 |
| **FIGHTER V SHUTTLE** (before) | 297s (297s-297s) | 8% / 0% / 92% | 1.0 at 100% hull, 100% shield | 89% / 87% | 94% | 150s | 1 / 1 |
| **FIGHTER V SHUTTLE** (after) | 37s (26s-42s) | 100% / 0% / 0% | 1.0 at 100% hull, 98% shield | 76% / 64% | 57% | 22s | 14 / 1 |
| **FIGHTER V FIGHTER** (before) | 12s (6s-34s) | 100% / 0% / 0% | 1.0 at 38% hull, 42% shield | 80% / 68% | 51% | 11s | 5 / 4 |
| **FIGHTER V FIGHTER** (after) | 24s (19s-26s) | 58% / 33% / 8% | 1.0 at 27% hull, 5% shield | 77% / 67% | 53% | 16s | 15 / 15 |
| **PLAYER SHUTTLE V PIRATE FIGHTER** (before) | 2s (2s-3s) | 100% / 0% / 0% | 1.0 at 73% hull, 16% shield | 74% / 57% | 45% | 1s | 27 / 16 |
| **PLAYER SHUTTLE V PIRATE FIGHTER** (after) | 36s (31s-40s) | 92% / 8% / 0% | 1.0 at 88% hull, 94% shield | 66% / 44% | 60% | 16s | 9 / 6 |
| **2 FIGHTERS V FRIGATE** (before) | 34s (29s-39s) | 0% / 100% / 0% | 1.0 at 99% hull, 89% shield | 99% / 83% | 73% | 23s | 4 / 6 |
| **2 FIGHTERS V FRIGATE** (after) | 67s (51s-74s) | 58% / 42% / 0% | 1.3 at 51% hull, 71% shield | 98% / 93% | 52% | 31s | 23 / 8 |
| **3 FIGHTERS V FRIGATE** (before) | 45s (38s-47s) | 0% / 100% / 0% | 1.0 at 88% hull, 60% shield | 99% / 91% | 70% | 25s | 6 / 7 |
| **3 FIGHTERS V FRIGATE** (after) | 33s (31s-35s) | 100% / 0% / 0% | 3.0 at 78% hull, 64% shield | 97% / 92% | 44% | 20s | 42 / 12 |
| **PLAYER FIGHTER V 2 PIRATES** (before) | 2s (2s-2s) | 0% / 100% / 0% | 1.0 at 98% hull, 64% shield | 53% / 64% | 39% | 0s | 40 / 35 |
| **PLAYER FIGHTER V 2 PIRATES** (after) | 21s (12s-24s) | 50% / 50% / 0% | 1.3 at 65% hull, 61% shield | 69% / 60% | 46% | 8s | 22 / 16 |
| **3 PLAYER FIGHTERS V FRIGATE** (before) | 4s (4s-4s) | 100% / 0% / 0% | 3.0 at 91% hull, 66% shield | 78% / 57% | 37% | 1s | 104 / 9 |
| **3 PLAYER FIGHTERS V FRIGATE** (after) | 18s (14s-19s) | 100% / 0% / 0% | 3.0 at 95% hull, 69% shield | 99% / 89% | 40% | 11s | 82 / 10 |
| **FRIGATE V DESTROYER** (before) | 60s (49s-62s) | 17% / 83% / 0% | 1.0 at 32% hull, 11% shield | 99% / 95% | 50% | 46s | 12 / 12 |
| **FRIGATE V DESTROYER** (after) | 93s (88s-94s) | 0% / 100% / 0% | 1.0 at 96% hull, 22% shield | 99% / 97% | 66% | 68s | 11 / 20 |
| **2 FRIGATES V DESTROYER** (before) | 35s (33s-35s) | 100% / 0% / 0% | 2.0 at 72% hull, 56% shield | 99% / 92% | 47% | 23s | 25 / 16 |
| **2 FRIGATES V DESTROYER** (after) | 149s (137s-183s) | 67% / 33% / 0% | 1.4 at 25% hull, 67% shield | 98% / 98% | 48% | 93s | 20 / 24 |
| **3 FRIGATES V CRUISER** (before) | 48s (46s-55s) | 100% / 0% / 0% | 2.1 at 33% hull, 27% shield | 100% / 99% | 41% | 32s | 32 / 28 |
| **3 FRIGATES V CRUISER** (after) | 158s (148s-162s) | 100% / 0% / 0% | 2.3 at 34% hull, 100% shield | 100% / 98% | 49% | 105s | 31 / 35 |
| **CRUISER V BATTLECRUISER** (before) | 82s (69s-86s) | 8% / 92% / 0% | 1.0 at 33% hull, 4% shield | 100% / 99% | 43% | 50s | 30 / 25 |
| **CRUISER V BATTLECRUISER** (after) | 202s (184s-211s) | 0% / 100% / 0% | 1.0 at 51% hull, 0% shield | 99% / 99% | 47% | 127s | 30 / 30 |
| **PLAYER CRUISER V PIRATE GANG** (before) | 50s (43s-55s) | 100% / 0% / 0% | 1.0 at 42% hull, 1% shield | 92% / 99% | 41% | 4s | 24 / 24 |
| **PLAYER CRUISER V PIRATE GANG** (after) | 128s (119s-143s) | 100% / 0% / 0% | 1.0 at 38% hull, 34% shield | 71% / 98% | 41% | 11s | 28 / 27 |
| **PLAYER DREADNOUGHT V TITAN** (before) | 130s (119s-250s) | 0% / 100% / 0% | 2.4 at 98% hull, 81% shield | 67% / 87% | 49% | 3s | 26 / 43 |
| **PLAYER DREADNOUGHT V TITAN** (after) | 228s (176s-481s) | 0% / 100% / 0% | 2.7 at 83% hull, 79% shield | 75% / 95% | 46% | 7s | 44 / 70 |

## What changed in the balance pass, and why

- **Hull and shields** (src/game/races.ts): light hulls (fighter, shuttle, transport, freighter) x2; the frigate x3;
  the destroyer x4; the cruiser, battlecruiser, carrier and dreadnought x3. Turrets land well under their paper damage
  (they must slew and bear, and shields come back between volleys), so warships needed more than light hulls for their
  fights to reach the target lengths. Titans, elites and the story's ships follow their class.
- **Shield recharge** (src/game/outfit.ts `shieldRegenOf`): still 12% of the shield a second after 2.5 s unhit, but
  capped at 60 a second (was 30), so a capital's bigger shield is not slower to come back than it was.
- **The AI** (src/game/world.ts `think`):
  - A nose-gunned hull used to steer 0.35 rad off her foe in the mid band (just outside her own 0.3 rad firing arc),
    and to circle nose to tail at half thrust when close. Two light hulls could knife-fight for minutes without a
    shot (FIGHTER V SHUTTLE was a draw every time). She now slides past inside her arc and breaks away at full burn
    when too close.
  - A warship inside her standoff steered only 60-77 degrees off her foe, which still closed the range, and ended hull
    to hull where few turrets bear. She now opens out inside it, circles broadside at it, and closes beyond it,
    measured off her foe's hull.
- **Turret lasers** (src/game/world.ts `updateMounts`): a laser is a beam that lands the instant it fires, but NPC
  turrets led it as if it were a 950 u/s bolt, missing anything small and fast. They now lay it on the target (the
  frigate's hit rate on fighters went from about 50% to 95%).
- **The destroyer** (src/game/weapons.ts): a pair of beam lasers aft of her cannons. Her three cannons (40-degree
  arcs) rarely bore together, and a frigate beat her 1 on 1. The new mounts come after the old in the layout, so a
  saved fitting keeps its hardpoints.
- **Money**: repairs are priced per class (`repair` in races.ts) so a full repair costs what it did; a capital's
  bounty counts her hull at the same worth, so it is unchanged too. Saves now record what the hull was out of, and an
  older save's hull loads at the same share of the new, tougher one (src/game/save.ts `loadedHull`).
- **Kept as they were**: every gun's damage per shot and rate, missiles, the specials, NPC fire rates, the tutorial's
  drone and holo frigate (they have their own numbers).

## Third pass: longer duels, a slight player edge

(The table above is after this pass.) A lone pirate fighter now lasts about 11 s against a pilot, not 2 s, and
wins about one duel in six. Light-hull missiles do most of the damage on both sides: an NPC fighter seldom has her
nose on a pilot long enough to land many bolts.

- **The sim** (tools/balance/sim.ts): fighter-duel went to side A every seed. Two causes, neither a numbers
  problem. (1) Race specials: Helios's Solar Veil (a hurt Helios cloaks and her foe loses her). Light hulls now fight
  without specials in the sim (the player bot never uses its own); warships keep theirs. (2) Side B is a pirate,
  and a pirate below a fifth of her hull turns tail and holds her fire for good (`think`), so her foe shoots her in
  the back. That is the game's rule and stays. In a test the world flies on both sides, the pirate is tagged so she
  fights on like the patrol. With a pilot on side A she still runs. The mirror match is now 58% / 33% / 8% draws.
- **Light hulls** (races.ts): x2 hull and shields: fighter 180 / 100, shuttle 240 / 120, transport 380 / 160,
  freighter 800 / 240. `repair` is halved to 0.25, so a full repair costs what it did. A light hull's bounty never
  counted her hull.
- **The pilot's guns** (outfit.ts `FIXED`): laser 3 a shot (was 6), cannon 7.5 (was 15). Their pace on the beat
  grid is unchanged. The missile rack fires every 4 beats when held (was 2; `rackBeats` in world.ts).
- **NPC light hulls** (world.ts, `LIGHT_*` beside `BEAT_GUNS`): one profile against any target. Reload 1.6x the
  class's (was 2.6x), so a pirate fighter fires about 3 bolts a second. Shell 1.1x the class's gun (was 0.8x).
  Aim spread is unchanged. A missile every 2.75 s (was 4.5), launched from 60 out (was 160: a pilot who stayed
  close never saw one). Warships are as they were.
- **The AI**: a nose-gunned hull that breaks off after a pass runs out to three times her standoff before she turns
  in again (`extending`). Breaking off only to her standoff, she turned straight back in and circled her foe at point
  blank, never bearing.
- **Tests moved**: `test:musical` (a held rack's beat gap: 2 to 4). `test:net` (the guest's prey starts at 6 hull,
  not 12, for half-weight shots; what she drops is cleared after, as the guest flew over her gun crate and the
  salvaged gun upset the port's armory count). `tools/mp/specials.ts` is back as it was before the second pass.
- **Not met**: shuttle-pirate is 92% to the shuttle, not 50-65%. The bot's shuttle turns on the spot and keeps its
  nose on the pirate, who keeps circling and lands few bolts. The pirate's gun numbers barely move that. The levers
  left are the shuttle's own turn or hull, or a pirate that slows to turn inside her foe. coop-frigate is 18 s,
  just short of 20. player-duel is 83% (10 seeds of 12), one seed over 80%.

Play any test in the game: add `?scenario=<key>` to the URL (for example `?scenario=fighter-duel`). It is a
throwaway world, never saved; the pilot flies side A's first ship.

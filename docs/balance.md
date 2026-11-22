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
| **PLAYER FIGHTER V PIRATE FIGHTER** (after) | 15s (10s-28s) | 100% / 0% / 0% | 1.0 at 90% hull, 25% shield | 69% / 63% | 61% | 13s | 17 / 7 |
| **FIGHTER V SHUTTLE** (before) | 297s (297s-297s) | 8% / 0% / 92% | 1.0 at 100% hull, 100% shield | 89% / 87% | 94% | 150s | 1 / 1 |
| **FIGHTER V SHUTTLE** (after) | 48s (42s-59s) | 100% / 0% / 0% | 1.0 at 91% hull, 75% shield | 68% / 82% | 69% | 35s | 12 / 4 |
| **FIGHTER V FIGHTER** (before) | 12s (6s-34s) | 100% / 0% / 0% | 1.0 at 38% hull, 42% shield | 80% / 68% | 51% | 11s | 5 / 4 |
| **FIGHTER V FIGHTER** (after) | 35s (22s-55s) | 100% / 0% / 0% | 1.0 at 38% hull, 46% shield | 50% / 69% | 62% | 33s | 11 / 9 |
| **PLAYER SHUTTLE V PIRATE FIGHTER** (before) | 2s (2s-3s) | 100% / 0% / 0% | 1.0 at 73% hull, 16% shield | 74% / 57% | 45% | 1s | 27 / 16 |
| **PLAYER SHUTTLE V PIRATE FIGHTER** (after) | 132s (86s-230s) | 0% / 100% / 0% | 1.0 at 88% hull, 94% shield | 68% / 78% | 80% | 111s | 2 / 7 |
| **2 FIGHTERS V FRIGATE** (before) | 34s (29s-39s) | 0% / 100% / 0% | 1.0 at 99% hull, 89% shield | 99% / 83% | 73% | 23s | 4 / 6 |
| **2 FIGHTERS V FRIGATE** (after) | 93s (83s-113s) | 58% / 42% / 0% | 1.2 at 33% hull, 71% shield | 98% / 97% | 55% | 62s | 15 / 9 |
| **3 FIGHTERS V FRIGATE** (before) | 45s (38s-47s) | 0% / 100% / 0% | 1.0 at 88% hull, 60% shield | 99% / 91% | 70% | 25s | 6 / 7 |
| **3 FIGHTERS V FRIGATE** (after) | 59s (53s-61s) | 100% / 0% / 0% | 3.0 at 65% hull, 59% shield | 98% / 96% | 49% | 37s | 25 / 12 |
| **PLAYER FIGHTER V 2 PIRATES** (before) | 2s (2s-2s) | 0% / 100% / 0% | 1.0 at 98% hull, 64% shield | 53% / 64% | 39% | 0s | 40 / 35 |
| **PLAYER FIGHTER V 2 PIRATES** (after) | 30s (12s-43s) | 25% / 75% / 0% | 1.3 at 60% hull, 38% shield | 67% / 57% | 54% | 20s | 14 / 11 |
| **3 PLAYER FIGHTERS V FRIGATE** (before) | 4s (4s-4s) | 100% / 0% / 0% | 3.0 at 91% hull, 66% shield | 78% / 57% | 37% | 1s | 104 / 9 |
| **3 PLAYER FIGHTERS V FRIGATE** (after) | 10s (8s-10s) | 100% / 0% / 0% | 3.0 at 98% hull, 75% shield | 96% / 82% | 38% | 5s | 149 / 9 |
| **FRIGATE V DESTROYER** (before) | 60s (49s-62s) | 17% / 83% / 0% | 1.0 at 32% hull, 11% shield | 99% / 95% | 50% | 46s | 12 / 12 |
| **FRIGATE V DESTROYER** (after) | 93s (88s-94s) | 0% / 100% / 0% | 1.0 at 96% hull, 22% shield | 99% / 97% | 66% | 68s | 11 / 20 |
| **2 FRIGATES V DESTROYER** (before) | 35s (33s-35s) | 100% / 0% / 0% | 2.0 at 72% hull, 56% shield | 99% / 92% | 47% | 23s | 25 / 16 |
| **2 FRIGATES V DESTROYER** (after) | 149s (137s-183s) | 67% / 33% / 0% | 1.4 at 25% hull, 67% shield | 98% / 98% | 48% | 93s | 20 / 24 |
| **3 FRIGATES V CRUISER** (before) | 48s (46s-55s) | 100% / 0% / 0% | 2.1 at 33% hull, 27% shield | 100% / 99% | 41% | 32s | 32 / 28 |
| **3 FRIGATES V CRUISER** (after) | 158s (148s-162s) | 100% / 0% / 0% | 2.3 at 34% hull, 100% shield | 100% / 98% | 49% | 105s | 31 / 35 |
| **CRUISER V BATTLECRUISER** (before) | 82s (69s-86s) | 8% / 92% / 0% | 1.0 at 33% hull, 4% shield | 100% / 99% | 43% | 50s | 30 / 25 |
| **CRUISER V BATTLECRUISER** (after) | 202s (184s-211s) | 0% / 100% / 0% | 1.0 at 51% hull, 0% shield | 99% / 99% | 47% | 127s | 30 / 30 |
| **PLAYER CRUISER V PIRATE GANG** (before) | 50s (43s-55s) | 100% / 0% / 0% | 1.0 at 42% hull, 1% shield | 92% / 99% | 41% | 4s | 24 / 24 |
| **PLAYER CRUISER V PIRATE GANG** (after) | 136s (115s-165s) | 100% / 0% / 0% | 1.0 at 48% hull, 37% shield | 73% / 98% | 43% | 14s | 26 / 23 |
| **PLAYER DREADNOUGHT V TITAN** (before) | 130s (119s-250s) | 0% / 100% / 0% | 2.4 at 98% hull, 81% shield | 67% / 87% | 49% | 3s | 26 / 43 |
| **PLAYER DREADNOUGHT V TITAN** (after) | 240s (189s-437s) | 0% / 100% / 0% | 2.4 at 85% hull, 84% shield | 76% / 96% | 47% | 21s | 40 / 64 |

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

A pilot's nose guns deal about three times an NPC fighter's damage a second (two lasers on the beat against one
NPC bolt every 0.44 s), so a pilot still kills a lone fighter in seconds. That is the player's edge, kept on
purpose. If duels against pilots should run longer still, the levers are light-hull hull and NPC fighter fire rate.

Play any test in the game: add `?scenario=<key>` to the URL (for example `?scenario=fighter-duel`). It is a
throwaway world, never saved; the pilot flies side A's first ship.

## Second pass: longer duels, the player's slight edge kept

The player's guns, shots, missiles and specials are untouched. Hulls take more shots and the NPC shoots back harder.

- **Light hulls** (races.ts): fighter 178 hull / 99 shield, shuttle 235 / 128, transport 375 / 158, freighter 790 / 237
  (about 1.9x the first pass; the shuttle only 1.3x a fighter, since it cannot out-turn one). `repair` per class was
  scaled down by the same factor, so a full repair and a capital's bounty cost what they did.
- **NPC light-hull fire** (world.ts, `LIGHT_*` constants beside `BEAT_GUNS`): a nose-gunned NPC reloads at 0.35x the class's
  (was 2.6x) and her shell is 1.3x (was 0.8x) against a player's hull, 2.3x against another NPC (so AI duels do not drag),
  and 1.0x at 1.2x reload against a warship (so 2-3 fighters v frigate stay near the first pass). Her missiles come
  every 12 s (was 4.5 s). Warships are as they were.
- **Tests moved**: `tools/mp/specials.ts` (Leech Spores): the launcher starts at `hullMax - 120` rather than 5, and the three
  fighters it kills start at 90 hull, the hull a fighter had when it was written.
- **Not met**: shuttle-pirate (the scripted bot's shuttle lands ~2 dps on a pirate fighter and loses; at turn 4.0 it
  reached ~50% but ran 200 s, and a faster turn breaks `test:mp`'s wingman), and coop-frigate (3 player fighters
  do ~150 dps to a frigate, so 30-60 s would need ~4x frigate hull, which moves every capital test).

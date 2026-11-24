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
| **PLAYER FIGHTER V PIRATE FIGHTER** (before) | 16s (15s-23s) | 100% / 0% / 0% | 1.0 at 96% hull, 86% shield | 73% / 57% | 53% | 10s | 20 / 7 |
| **PLAYER FIGHTER V PIRATE FIGHTER** (after) | 21s (18s-26s) | 50% / 50% / 0% | 1.0 at 34% hull, 8% shield | 83% / 68% | 41% | 13s | 15 / 15 |
| **FIGHTER V SHUTTLE** (before) | 20s (19s-22s) | 100% / 0% / 0% | 1.0 at 100% hull, 95% shield | 77% / 71% | 53% | 14s | 13 / 1 |
| **FIGHTER V SHUTTLE** (after) | 17s (12s-19s) | 100% / 0% / 0% | 1.0 at 100% hull, 86% shield | 57% / 80% | 52% | 15s | 15 / 3 |
| **FIGHTER V FIGHTER** (before) | 33s (30s-35s) | 58% / 42% / 0% | 1.0 at 22% hull, 4% shield | 79% / 81% | 57% | 22s | 14 / 14 |
| **FIGHTER V FIGHTER** (after) | 26s (18s-34s) | 42% / 58% / 0% | 1.0 at 19% hull, 2% shield | 74% / 79% | 52% | 23s | 15 / 15 |
| **PLAYER SHUTTLE V PIRATE FIGHTER** (before) | 43s (31s-45s) | 92% / 8% / 0% | 1.0 at 67% hull, 89% shield | 69% / 45% | 52% | 21s | 9 / 5 |
| **PLAYER SHUTTLE V PIRATE FIGHTER** (after) | 15s (13s-17s) | 0% / 100% / 0% | 1.0 at 81% hull, 6% shield | 85% / 66% | 52% | 9s | 11 / 15 |
| **2 FIGHTERS V FRIGATE** (before) | 86s (66s-216s) | 67% / 25% / 8% | 1.3 at 49% hull, 88% shield | 99% / 94% | 65% | 35s | 17 / 5 |
| **2 FIGHTERS V FRIGATE** (after) | 27s (25s-30s) | 100% / 0% / 0% | 2.0 at 95% hull, 76% shield | 99% / 92% | 41% | 15s | 49 / 7 |
| **3 FIGHTERS V FRIGATE** (before) | 35s (34s-37s) | 100% / 0% / 0% | 3.0 at 80% hull, 64% shield | 97% / 93% | 45% | 22s | 40 / 13 |
| **3 FIGHTERS V FRIGATE** (after) | 21s (19s-21s) | 100% / 0% / 0% | 3.0 at 98% hull, 88% shield | 99% / 89% | 40% | 10s | 68 / 7 |
| **PLAYER FIGHTER V 2 PIRATES** (before) | 32s (16s-37s) | 50% / 50% / 0% | 1.3 at 65% hull, 82% shield | 75% / 62% | 49% | 11s | 17 / 15 |
| **PLAYER FIGHTER V 2 PIRATES** (after) | 10s (8s-11s) | 0% / 100% / 0% | 2.0 at 94% hull, 58% shield | 81% / 63% | 48% | 4s | 15 / 38 |
| **3 PLAYER FIGHTERS V FRIGATE** (before) | 21s (19s-22s) | 100% / 0% / 0% | 3.0 at 96% hull, 72% shield | 99% / 94% | 42% | 12s | 66 / 11 |
| **3 PLAYER FIGHTERS V FRIGATE** (after) | 56s (52s-58s) | 100% / 0% / 0% | 3.0 at 84% hull, 97% shield | 99% / 89% | 44% | 42s | 25 / 8 |
| **FRIGATE V DESTROYER** (before) | 92s (85s-99s) | 0% / 100% / 0% | 1.0 at 96% hull, 26% shield | 99% / 99% | 66% | 67s | 11 / 20 |
| **FRIGATE V DESTROYER** (after) | 95s (92s-97s) | 0% / 100% / 0% | 1.0 at 95% hull, 23% shield | 100% / 99% | 66% | 70s | 11 / 20 |
| **2 FRIGATES V DESTROYER** (before) | 152s (145s-183s) | 83% / 17% / 0% | 1.4 at 20% hull, 83% shield | 98% / 99% | 48% | 98s | 20 / 24 |
| **2 FRIGATES V DESTROYER** (after) | 153s (141s-254s) | 67% / 33% / 0% | 1.3 at 25% hull, 67% shield | 98% / 99% | 48% | 96s | 16 / 19 |
| **3 FRIGATES V CRUISER** (before) | 153s (145s-165s) | 100% / 0% / 0% | 2.5 at 34% hull, 100% shield | 100% / 99% | 49% | 103s | 31 / 35 |
| **3 FRIGATES V CRUISER** (after) | 148s (144s-154s) | 92% / 8% / 0% | 2.7 at 36% hull, 92% shield | 100% / 99% | 49% | 96s | 29 / 32 |
| **CRUISER V BATTLECRUISER** (before) | 205s (164s-256s) | 8% / 92% / 0% | 1.0 at 49% hull, 8% shield | 99% / 100% | 48% | 124s | 29 / 30 |
| **CRUISER V BATTLECRUISER** (after) | 189s (164s-223s) | 0% / 100% / 0% | 1.0 at 55% hull, 0% shield | 99% / 99% | 48% | 120s | 29 / 31 |
| **PLAYER CRUISER V PIRATE GANG** (before) | 144s (129s-166s) | 100% / 0% / 0% | 1.0 at 22% hull, 35% shield | 71% / 99% | 39% | 13s | 28 / 28 |
| **PLAYER CRUISER V PIRATE GANG** (after) | 124s (107s-129s) | 83% / 17% / 0% | 1.6 at 21% hull, 31% shield | 81% / 100% | 37% | 24s | 31 / 39 |
| **PLAYER FIGHTER V FRIGATE** | 129s (105s-214s) | 0% / 100% / 0% | 1.0 at 90% hull, 85% shield | 99% / 80% | 83% | 113s | 7 / 6 |
| **UPGRADED FIGHTER V FRIGATE** | 114s (78s-159s) | 50% / 50% / 0% | 1.0 at 53% hull, 92% shield | 99% / 90% | 62% | 84s | 12 / 6 |
| **UPGRADED FIGHTER V PIRATE FIGHTER** | 14s (11s-16s) | 100% / 0% / 0% | 1.0 at 91% hull, 32% shield | 73% / 59% | 56% | 9s | 25 / 15 |
| **UPGRADED FIGHTER V ASHGRAVE** | 38s (26s-43s) | 0% / 100% / 0% | 1.0 at 100% hull, 99% shield | 100% / 49% | 78% | 20s | 11 / 17 |
| **UPGRADED DREADNOUGHT V ASHGRAVE** | 118s (115s-123s) | 100% / 0% / 0% | 1.0 at 93% hull, 39% shield | 99% / 99% | 48% | 76s | 115 / 55 |
| **3 UPGRADED CRUISERS V ASHGRAVE** | 62s (61s-62s) | 100% / 0% / 0% | 3.0 at 90% hull, 62% shield | 98% / 97% | 41% | 34s | 218 / 72 |
| **PLAYER DREADNOUGHT V TITAN** (before) | 257s (167s-508s) | 0% / 100% / 0% | 2.3 at 83% hull, 68% shield | 80% / 95% | 49% | 8s | 47 / 61 |
| **PLAYER DREADNOUGHT V TITAN** (after) | 343s (228s-368s) | 0% / 100% / 0% | 2.2 at 81% hull, 81% shield | 81% / 96% | 48% | 6s | 51 / 64 |

## Difficulty: the duels at every level

The difficulty pass's tests at each level (difficulty.ts), 12 seeds each. The main table above is at NORMAL.

### EASY

| test | length | A / B / draw | winner left | accuracy A / B | to shields | shields down | dps A / B |
|---|---|---|---|---|---|---|---|
| **PLAYER FIGHTER V PIRATE FIGHTER** | 23s (21s-23s) | 100% / 0% / 0% | 1.0 at 95% hull, 78% shield | 60% / 61% | 50% | 16s | 16 / 5 |
| **PLAYER FIGHTER V FRIGATE** | 181s (110s-204s) | 0% / 100% / 0% | 1.0 at 87% hull, 74% shield | 99% / 80% | 83% | 141s | 7 / 5 |
| **UPGRADED FIGHTER V FRIGATE** | 143s (101s-178s) | 50% / 50% / 0% | 1.0 at 24% hull, 65% shield | 99% / 88% | 63% | 116s | 13 / 5 |
| **UPGRADED FIGHTER V PIRATE FIGHTER** | 15s (14s-16s) | 100% / 0% / 0% | 1.0 at 100% hull, 96% shield | 59% / 52% | 46% | 10s | 24 / 4 |
| **UPGRADED FIGHTER V ASHGRAVE** | 45s (36s-61s) | 0% / 100% / 0% | 1.0 at 100% hull, 98% shield | 100% / 52% | 81% | 25s | 13 / 15 |
| **UPGRADED DREADNOUGHT V ASHGRAVE** | 102s (98s-104s) | 100% / 0% / 0% | 1.0 at 95% hull, 62% shield | 99% / 98% | 43% | 65s | 135 / 42 |
| **3 UPGRADED CRUISERS V ASHGRAVE** | 55s (53s-55s) | 100% / 0% / 0% | 3.0 at 96% hull, 75% shield | 98% / 96% | 39% | 28s | 248 / 52 |

### NORMAL

| test | length | A / B / draw | winner left | accuracy A / B | to shields | shields down | dps A / B |
|---|---|---|---|---|---|---|---|
| **PLAYER FIGHTER V PIRATE FIGHTER** | 21s (18s-26s) | 50% / 50% / 0% | 1.0 at 34% hull, 8% shield | 83% / 68% | 41% | 13s | 15 / 15 |
| **PLAYER FIGHTER V FRIGATE** | 129s (105s-214s) | 0% / 100% / 0% | 1.0 at 90% hull, 85% shield | 99% / 80% | 83% | 113s | 7 / 6 |
| **UPGRADED FIGHTER V FRIGATE** | 114s (78s-159s) | 50% / 50% / 0% | 1.0 at 53% hull, 92% shield | 99% / 90% | 62% | 84s | 12 / 6 |
| **UPGRADED FIGHTER V PIRATE FIGHTER** | 14s (11s-16s) | 100% / 0% / 0% | 1.0 at 91% hull, 32% shield | 73% / 59% | 56% | 9s | 25 / 15 |
| **UPGRADED FIGHTER V ASHGRAVE** | 38s (26s-43s) | 0% / 100% / 0% | 1.0 at 100% hull, 99% shield | 100% / 49% | 78% | 20s | 11 / 17 |
| **UPGRADED DREADNOUGHT V ASHGRAVE** | 118s (115s-123s) | 100% / 0% / 0% | 1.0 at 93% hull, 39% shield | 99% / 99% | 48% | 76s | 115 / 55 |
| **3 UPGRADED CRUISERS V ASHGRAVE** | 62s (61s-62s) | 100% / 0% / 0% | 3.0 at 90% hull, 62% shield | 98% / 97% | 41% | 34s | 218 / 72 |

### HARD

| test | length | A / B / draw | winner left | accuracy A / B | to shields | shields down | dps A / B |
|---|---|---|---|---|---|---|---|
| **PLAYER FIGHTER V PIRATE FIGHTER** | 19s (15s-20s) | 42% / 58% / 0% | 1.0 at 44% hull, 9% shield | 80% / 66% | 43% | 12s | 16 / 17 |
| **PLAYER FIGHTER V FRIGATE** | 138s (100s-171s) | 0% / 100% / 0% | 1.0 at 95% hull, 69% shield | 100% / 74% | 85% | 95s | 7 / 6 |
| **UPGRADED FIGHTER V FRIGATE** | 97s (73s-115s) | 8% / 92% / 0% | 1.0 at 55% hull, 60% shield | 99% / 90% | 64% | 50s | 11 / 7 |
| **UPGRADED FIGHTER V PIRATE FIGHTER** | 15s (14s-17s) | 100% / 0% / 0% | 1.0 at 92% hull, 26% shield | 70% / 60% | 58% | 9s | 23 / 15 |
| **UPGRADED FIGHTER V ASHGRAVE** | 30s (24s-54s) | 0% / 100% / 0% | 1.0 at 100% hull, 98% shield | 100% / 45% | 78% | 17s | 11 / 18 |
| **UPGRADED DREADNOUGHT V ASHGRAVE** | 139s (129s-143s) | 100% / 0% / 0% | 1.0 at 91% hull, 18% shield | 99% / 99% | 52% | 91s | 99 / 62 |
| **3 UPGRADED CRUISERS V ASHGRAVE** | 69s (68s-70s) | 100% / 0% / 0% | 3.0 at 80% hull, 49% shield | 98% / 96% | 42% | 39s | 195 / 97 |

### ACE

| test | length | A / B / draw | winner left | accuracy A / B | to shields | shields down | dps A / B |
|---|---|---|---|---|---|---|---|
| **PLAYER FIGHTER V PIRATE FIGHTER** | 16s (14s-19s) | 8% / 92% / 0% | 1.0 at 55% hull, 0% shield | 85% / 67% | 45% | 10s | 13 / 21 |
| **PLAYER FIGHTER V FRIGATE** | 96s (66s-116s) | 0% / 100% / 0% | 1.0 at 98% hull, 87% shield | 99% / 70% | 82% | 72s | 6 / 8 |
| **UPGRADED FIGHTER V FRIGATE** | 119s (84s-139s) | 17% / 83% / 0% | 1.0 at 65% hull, 64% shield | 99% / 84% | 73% | 82s | 11 / 9 |
| **UPGRADED FIGHTER V PIRATE FIGHTER** | 15s (12s-18s) | 92% / 8% / 0% | 1.0 at 69% hull, 17% shield | 78% / 62% | 53% | 9s | 23 / 19 |
| **UPGRADED FIGHTER V ASHGRAVE** | 35s (20s-53s) | 0% / 100% / 0% | 1.0 at 100% hull, 99% shield | 100% / 40% | 76% | 22s | 7 / 20 |
| **UPGRADED DREADNOUGHT V ASHGRAVE** | 157s (153s-162s) | 100% / 0% / 0% | 1.0 at 75% hull, 2% shield | 98% / 98% | 50% | 106s | 87 / 76 |
| **3 UPGRADED CRUISERS V ASHGRAVE** | 78s (76s-85s) | 100% / 0% / 0% | 3.0 at 76% hull, 49% shield | 99% / 95% | 42% | 45s | 170 / 119 |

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

## Third pass: longer duels, a slight player edge

(On the old fleet, before the redesign.) A lone pirate fighter lasted about 11 s against a pilot, not 2 s, and
won about one duel in six. Light-hull missiles do most of the damage on both sides: an NPC fighter seldom has her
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

## Fourth pass: the redesigned fleet

(The table above is after this pass.) The new ship models are up to twice as wide, so hit circles grew, and the
nose guns, placed a quarter of a hull's width either side, sat further out.

- **No kills after the merge** (`test:mp`, `test:net`). Two causes, neither in the numbers:
  - Nose guns fired parallel to the aim line from their muzzles (src/game/world.ts `fireGun`, `fireFixed`).
    An ixara fighter's muzzles sit 4.5 units out, wider than a dreyne fighter's hit radius (4), so both bolts could
    pass either side of her. They now converge where the pilot aims (`converge`: the cursor, else the lock or
    selected ship, else 250 out). An NPC's guns converge on her target. Every race's pilot now kills every race's
    pirate fighter with nose guns alone in 12-30 s.
  - `test:net`'s prey had a 6-hull, 0-shield setup, but her shields could come back. The maneuver flares draw a
    different count of random numbers now, so the dice made her a race whose special refills her shield. Her
    shield maximum is now 0 as well (a test fix). In the docking test a world merchant was already on a pad, so it
    is sent off first. In `test:mp` the chase bot now keeps her foe and goes for fighters first. Turning on the
    nearest hostile each frame, she spread her fire over frigates and fighters. Before the merge she also got only
    one kill.
- **Light hulls** (races.ts): the pilot's dps rose by a third on the wide hulls (16-19 to 23-25). The fighter goes
  to 225 / 125 (was 180 / 100; `repair` 0.2, so a full repair costs what it did). The shuttle goes to 140 / 70 (was
  240 / 120; `repair` 0.43).
- **A pilot's light rack** (world.ts `PILOT_RACK`): each missile does 0.65 of its 45. Most of a pilot's damage was
  her missiles, so cutting the nose guns barely moved a duel. The rack's pace on the beat is unchanged.
- **NPC light hulls** (world.ts `LIGHT_MIS`): a missile every 3.0 s (was 2.75). Two pirates' missiles decide
  player-2pirates.
- **Not met**: player-duel is 100% to the pilot (16 s). A pirate fighter has a pilot in her 0.3 rad arc on fewer than
  1 frame in 10. She breaks off inside her standoff and a chasing pilot sits on her tail, so a pilot takes ~7 dps
  from her (her missile), whatever her gun, arc or missile range. A wider NPC arc, a heavier shell and missiles
  from point blank were all tried and changed nothing. The lever left is in `think`: a pirate that turns to bear
  instead of extending. shuttle-pirate is 83-92% to the shuttle (24 / 12 seeds), down from 100% on the new fleet.

Play any test in the game: add `?scenario=<key>` to the URL (for example `?scenario=fighter-duel`). It is a
throwaway world, never saved; the pilot flies side A's first ship.

## Fifth pass: difficulty, and an AI that fights back

The user, after playing the fourth pass: ship battles were still too easy. "It should be pretty dang hard, but
possible, for me to take a frigate solo. But I would need to have upgrades." The targets, on NORMAL:

| test | target | measured (tuning, 32 seeds) |
|---|---|---|
| stock fighter (Mk I guns, no upgrades) v pirate fighter | 15-25 s, player wins 60-70% | about 21 s, 70% |
| stock fighter v frigate | player almost never wins (under 10%) | 0% |
| upgraded fighter (Mk III guns; shields III, engines II, thrusters III, boost II) v frigate | 2-3 min, player wins 30-40% | about 2 min, 35-40% |
| a lone (upgraded) fighter v the Ashgrave | cannot win | 0% |
| an upgraded dreadnought, or three upgraded cruisers, v the Ashgrave | can win | 100% |

The tables above are the full run: in the main table, (before) is the fourth pass as it is live and (after) this pass
at NORMAL; then the difficulty pass's tests at each level.

- **The AI** (src/game/world.ts `think`): a nose-gunned hull no longer makes a pass and runs out to three times her
  standoff (she had a pilot in her arc on under 1 frame in 10, so dealt ~7 dps whatever her guns). She holds her nose
  on her foe's lead (how much she leads is the difficulty's), eases off inside a few hundred units to turn inside him
  rather than overshoot, holds the range and trades fire with her nose on, opens out a couple of hundred units at a
  burn when the two would circle nose to tail, burns to close, jinks out of his arc when he sits on her tail, and
  breaks off (`breakAt`) to get her shields back when hurt. A gang splits up (`team`): the first in draws him, the
  others swing round to his flank and tail first (`gangSlot`). She now has a pilot in her arc about 3 frames in 10.
  Warships hold range and turn broadside as before; their turrets lag a quick target on EASY.
- **The player bot** (tools/balance/sim.ts `bot`), a decent player: against a fighter it turns with her, holds range
  with its nose on her, uses a fast 180 when overshot, a flip or a roll when she sits on its tail, flares when a seeker
  closes, boost to close, missiles on a lock. Against a warship it closes at a burn, holds a couple of hundred units off
  nose-on edging round her, flips back when it passes her, pulls out of her reach when its own shields are gone and
  comes back when they are up, but presses on through her shields-down window (unless its hull is low). It never uses
  its race special. A good human with specials and better judgement should do a little better than these numbers.
- **Damage on the pilots' side** (world.ts `damage`, difficulty.ts): NPC on NPC is untouched, so the world's own wars
  and the capital-ship tests stand. Against the pilots: `dmg` scales what NPC light hulls deal them, `wdmg` what NPC
  warships deal their light hulls, `taken` what pilots deal NPC light hulls, `armour` what gets through an NPC
  warship's shields to her hull from a pilot's light hull (fighter guns scratch a frigate: her shields go down at the
  usual rate, which is the window, but her hull takes a quarter on NORMAL), and `cap` warship on warship (1 on
  NORMAL). Armour is what makes the frigate a 2-3 minute fight rather than 50 s once the bot learned to stay on her.

### Difficulty

Picked on a new game's last page and in OPTIONS > DIFFICULTY (any time); saved with the game (NORMAL is not
written, so a save keeps the fields it always had); a new game starts at the last one picked. In a session the
host's rules: the sector wire carries it (PROTOCOL 19), a guest sees it in OPTIONS, locked. The player's own ship and
numbers never change. Every level flies the same AI; the level sets how well:

| | EASY | NORMAL | HARD | ACE |
|---|---|---|---|---|
| nose-gun scatter (rad) / firing arc | 0.12 / 0.22 | 0.08 / 0.30 | 0.05 / 0.34 | 0.035 / 0.36 |
| turret lag (1: the game's own lead) | 1.6 | 1 | 0.8 | 0.6 |
| lead / steering / rethink every | none / 1.6 / 1.2x | 0.6 / 2.4 / 0.75x | 0.9 / 3 / 0.5x | full / 3.4 / 0.35x |
| breaks off below (hull, shields down) | 60% | 35% | 30% | 25% |
| gangs flank / boost / jink off a tail | no / yes / never | yes / yes / some | yes / yes / often | yes / yes / always |
| reload / missile reload | 1.15 / 1.3 | 1 / 1 | 0.9 / 0.85 | 0.8 / 0.75 |
| dmg / wdmg / taken / armour / cap | 1.3 / 0.85 / 1.25 / 0.3 / 0.85 | 1.65 / 0.92 / 1.2 / 0.25 / 1 | 1.85 / 1.1 / 1.1 / 0.22 / 1.15 | 1.9 / 1.4 / 1 / 0.2 / 1.3 |

ACE earns its place as the level where an upgraded fighter v a frigate is a long shot (about 10%) and a stock fighter
loses most duels: for players who have the game down. Tuning targets met at 32 seeds: EASY upgraded v frigate 56%,
HARD 19% (duel 44%), ACE 9% (duel 3%). Sixteen seeds swing a win rate by 10-20 points: read the tables with that in
mind. `DOVR='{"dmg":1.5}' DIFF=1 SCEN=player-duel npm run balance` overrides a level's fields to try a change.

### New tests (scenarios.ts)

- `player-frigate` PLAYER FIGHTER V FRIGATE, `ace-frigate` UPGRADED FIGHTER V FRIGATE, `ace-duel` UPGRADED FIGHTER V
  PIRATE FIGHTER, `fighter-ashgrave`, `dread-ashgrave`, `party-ashgrave` (the story's last boss, `World.placeAshgrave`).
  `up: true` on a pilot fits Mk III guns and the upgrades above (`upgrade` in scenarios.ts).

### Not met, and side effects

- **PLAYER SHUTTLE V PIRATE FIGHTER** went from 92% to the pilot to 0%, and **PLAYER FIGHTER V 2 PIRATES** from 50%
  (32 s) to 0% (10 s). A pirate fighter that fights back outguns a stock shuttle, and two that flank kill a stock
  fighter fast. That is the brief's "pretty dang hard", but the shuttle is the opening's default hull: a new player
  on NORMAL should upgrade (or pick a fighter) before taking on pirates, or play EASY. If it is too much, NORMAL's
  `dmg` (1.65) is the knob: at 1.35 the stock fighter wins about 90% of duels.
- NPC fighters that stay on a frigate kill her much faster: 2 FIGHTERS V FRIGATE 86 s to 27 s, COOP FRIGATE 21 s to
  56 s (three pilots fighting through her armour). Warship-v-warship tests are as before.
- The full run is 12 seeds a test: ace-frigate read 50% there and 41% at 32 seeds; the HARD and ACE duels likewise
  swing 10-20 points. The tuning numbers above are the steadier ones.


### Overnight: the starter shuttle (2026-11-23)
The fifth pass left a stock shuttle losing every duel to a pirate fighter on NORMAL (0%, 15 s), and a new game
starts in one. Its hull and shields went from 140/70 to 300/150 (its repair rate from 0.43 to 0.2, so a full repair
costs what it did). `SEEDS=24 SCEN=shuttle-pirate`: 67% to the shuttle, 45 s. It stays slower than a fighter and
carries no missiles: a hauler that can hold its own, not a dogfighter.

## The finale (the story's endgame, 2026-11-24: docs/storyfix.md)

Measured by `FIN=1 SEEDS=8 npm run balance` (tools/balance/sim.ts, the FINALE list), 8 seeds a fight, at every level.
Fought as the story stages them: Halvarn's enforcers in waves (difficulty.ts `pack`: one fighter at a time on EASY
and NORMAL, two together on HARD and ACE; then the frigate, with an escort fighter on ACE; ten seconds between
waves; `enfHull` 0.6 / 0.75 / 0.9 / 1), and the Ashgrave out of the Seam with her shields out for the Bellows'
window (`bellows` 60 / 45 / 35 / 25 s) and Razz's allies with her (world-flown, after her; "2 allies" is a frigate
and a fighter, what Reyes's patrol or Mara and Deacon bring). The Ashgrave: `ashHull` 0.4 / 0.5 / 0.5 / 0.6 and
`ashShield` 0.45 / 0.6 / 0.7 / 0.8 of a Helios dreadnought's; `ashDmg` 0.4 / 0.55 / 0.65 / 0.8 on Razz's side.
The reckoning's Ashgrave (after THE LONG GAME) is patched: 0.7 of that, shields up. A fight counts as won only if
Razz's own ship comes through it. The bot never boards and never uses specials: boarding in the Bellows' window
wins the fight outright, so these are floors. The warship bot leads with its battery's shot speed (FIN only).

| fight | EASY | NORMAL | HARD | ACE |
|---|---|---|---|---|
| FIGHTER (SHIELDS MK I) V ENFORCER WAVES | 25% | 0% | 0% | 0% |
| UPGRADED FIGHTER (MK III) V ENFORCER WAVES | 100% | 75% | 0% | 0% |
| DESTROYER (SHIELDS MK I) V ENFORCER WAVES | 100% | 100% | 100% | 0% |
| FRIGATE (MK I or MK III) V ENFORCER WAVES | 0% | 0% | 0% | 0% |
| DESTROYER (SHIELDS MK I) + 2 ALLIES V ASHGRAVE | 100% | 88% | 0% | 0% |
| UPGRADED DESTROYER + 2 ALLIES V ASHGRAVE | 100% | 100% | 88% | 0% |
| UPGRADED DESTROYER ALONE V ASHGRAVE | 100% | 100% | 0% | 0% |
| UPGRADED FRIGATE + 2 ALLIES V ASHGRAVE | 100% | 0% | 0% | 0% |
| UPGRADED FRIGATE + 4 ALLIES V ASHGRAVE | 100% | 75% | 0% | 0% |
| UPGRADED DREADNOUGHT + 2 ALLIES V ASHGRAVE | 100% | 100% | 100% | 100% |
| RECKONING: DESTROYER (SHIELDS MK I) + 2 ALLIES | 100% | 0% | 0% | 0% |
| RECKONING: UPGRADED DESTROYER + 2 ALLIES | 100% | 100% | 0% | 0% |

Before (docs/story-review.md): stock and upgraded frigates lost all 16 Ashgrave fights on NORMAL; the Ashgrave had
9,576 hull and 3,888 shields on every level. Now (NORMAL) 0.5 of a dreadnought's hull, her shields out for 45 s.

Not met: the frigate bot cannot hit the enforcers' fighters with its turrets at any level (it fires; its shots
miss), so the enforcer recommendation is a destroyer or an upgraded fighter. A frigate with two allies loses to the
Ashgrave on NORMAL unless it boards her in the window (the bot does not); with four allies it wins 75%.

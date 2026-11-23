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

## Progress (difficulty / AI / new-game job; working notes, trimmed when done)

Plan: (1) World.difficulty (0 EASY .. 3) + `DIFF` table in world.ts; (2) light-hull AI turns and fights in `think`;
(3) sim: difficulty arg, upgraded pilots in scenarios, better bot; (4) balance; (5) options + save + net;
(6) opening: race page then class page (any class) then difficulty; starter money per class; (7) tests, notes.
- [ ] 1  [ ] 2  [ ] 3  [ ] 4  [ ] 5  [ ] 6  [ ] 7

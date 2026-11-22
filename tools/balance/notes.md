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

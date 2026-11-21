# Race specials

Every race builds one powerful device into its ships. A ship has its race's special, so a pilot who
takes command of a captured ship of another race gets that race's special. Press **Z** to use it
(in flight, not docked, landed, boarding, warping or jumping). NPC ships use theirs too, by simple
rules (below), and always with a visible tell, so the player can read and answer them.

| Race | Special | What it does | Lasts | Recharge |
|---|---|---|---|---|
| Helios | **SOLAR VEIL** | Cloak. Nothing can see or lock you: AI ships lose you as a target, missile locks break, missiles in flight lose track. Your shots stay visible, and a faint heat shimmer shows within 160 units. Being hit does not break it. Docking, boarding or jumping ends it. | 10 s | 45 s |
| Nadir | **NULL PULSE** | An electromagnetic pulse, radius 650 units: every other ship in range loses its shields and cannot recharge them for 5 s. Missiles in the blast fizzle. Party members are spared. A lawful ship caught in it counts as one hit toward its grudge (docs: aggro). | instant (5 s effect) | 40 s |
| Ossar | **MASS DRIVER** | A rail gun along the nose only. Hold Z: it charges for 0.8 s (a growing glow at the bow, a rising whine), then fires a slug that hits the first ship on the line within 3,000 units for heavy damage (180 + 60 x hull class), half of it straight through shields. Releasing early cancels the charge (no recharge spent). | 0.8 s charge | 25 s |
| Dreyne | **GILDED AEGIS** | Shields refilled to full at once, plus a 25% overcharge that bleeds away over 5 s. | instant | 30 s |
| Vex | **AMBUSH LUNGE** | Blink 500 units straight ahead (shortened so you never land inside a hull, station, rock or gate), leaving an afterimage. For 3 s after, your guns do double damage. | instant (3 s buff) | 20 s |
| Thyren | **LEECH SPORES** | Six spores seek the nearest hostiles within 900 units (spread over up to three targets), latch on and drain 8 hull a second each for 6 s, ignoring shields. Half of what they drain mends your hull. | 6 s | 35 s |
| Kaelos | **PRISM WARD** | A faceted crystal shell: incoming bolts (not missiles, not the mass driver) are reflected back along their path at whoever fired them, with their damage. | 4 s | 30 s |
| Morvak | **SALVAGE HARPOON** | A grapple at your selected target, or else the nearest hostile in a 30-degree cone ahead, within 1,200 units. A tether holds for 6 s: the target's top speed drops 70%, and the lighter of the two ships is reeled toward the heavier (so a harpoon on a capital ship pulls you in to board it). | 6 s | 30 s |
| Ixara | **SWARM CALL** | Three drone fighters (five from a frigate or larger) launch and fight for you: your target first, else the nearest hostile. Small, fast and fragile. They leave when their time is up or you dock or jump. | 25 s | 60 s |

Numbers are a starting point: tune them in one table (`SPECIALS` in `src/game/specials.ts`).

## Rules for all

- One special per ship, from its race. The recharge runs whether or not you fly; it starts ready.
- A special in use, and its recharge, show on the HUD next to the ship status: name, a bar, and the key
  (`Z SOLAR VEIL`, then `READY` with a short flash on the next beat when it comes back).
- Each special has a sound and a visual that everyone in a session sees and hears: the cloak's
  shimmer, the pulse's expanding ring, the mass driver's beam and shockwave, the aegis's gold flash,
  the lunge's afterimage, the spores' green trails and latched glow, the prism's faceted shell and
  bouncing bolts, the harpoon's tether line, the drones.
- No friendly fire in sessions: pulse, spores, reflected bolts, harpoon and drones never touch a party
  member's ship.
- Multiplayer: the host runs every special (a guest's Z is a request, like a maneuver). Mirrors are told
  what they need to draw: who is cloaked (teammates see a cloaked teammate as a faint ghost so they can
  find them; everyone else sees only the shimmer), effects with a position and a time, tethers and
  latched spores by the ships they join, drones as ordinary ships.

## NPCs

NPC ships with a special use it when it makes sense, at 1.5x the recharge, and only frigates and larger
use the strongest (mass driver, null pulse, swarm). The tell (charge glow, a comm line from the ship,
`HELIOS RAIDER VANISHES`) always comes first, so a player can react:

- Solar Veil: to escape, below 35% hull, or to close on a target.
- Null Pulse: when two or more hostiles are inside the radius, or its target's shields are above half.
- Mass Driver: when the target is within 3 degrees of the nose and inside 2,500 units (the 0.8 s charge
  is the warning).
- Gilded Aegis: when its shields drop below 25%.
- Ambush Lunge: to close a gap of 900 units or more on its target.
- Leech Spores: when a hostile is within 900 units and its hull is below 70%.
- Prism Ward: when three or more bolts are about to hit it.
- Salvage Harpoon: on a target that is running away or faster than it.
- Swarm Call: when it engages.

## As built

Where the game settles something the table leaves open, or differs from it:

- The recharge starts when the special is over (a veil's 45 s begin as the cloak drops); for the ones
  that are over at once it starts at once. A new ship (bought, or a prize) starts ready.
- An NPC's tell is a ring closing on her, a glow and a line to the pilots she is hostile to, 0.6 s
  before the special goes off (`NPC_TELL`). The mass driver's tell is its 0.8 s charge, and she
  holds her nose still while it charges: the line it will fire along can be read and left.
- NPC ships launch fewer spores: one from a light hull, two from a frigate up (`npcCount`,
  `npcHeavyCount`). Six on a lone pilot is 288 hull straight through the shields, death to anything
  below a destroyer. A jink's flares shake off spores still in flight, as they do missiles, and
  spores die with the ship that launched them.
- The mass driver's slug stops at a rock (and breaks it), as bolts do.
- A null pulse or a harpoon from an NPC touches only ships she is hostile to.
- When the two ships are the same size, it is the harpooned one that is reeled in.
- A drone's kill is its pilot's; a drone shot down is worth nothing to anyone.
- A ship under escort, and Mara Vann's, never cloaks: her escort has to be able to see her.

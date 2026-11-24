# Charging points aboard (and in the hive)

"If my battery dies while boarded, I am toast": a boarder's battery (`av.charge` / `av.cap`) runs the SUIT
rebuild, the air by a hull breach and the energy guns. Charging points give a flat battery somewhere to go.

## Design as built

- **Placement** (`src/game/charge.ts` `placeChargePoints`, called last by `generateDeck` and `generateHive`
  on their own random stream seeded from the deck seed: the rest of the deck is laid out exactly as before;
  `Deck.taps: ChargeSpot[]`, {tx, ty, side, room} like a locker). Count by size: frigate 1, the next two
  classes 2, the rest (and titans / massive derelicts, and the hive) 3. Rooms by where her power would be:
  engines / reactor 6, quarters / armoury 5, shields / weapons / mess 4, cargo 3, bridge 2, corridors only
  when no room is left. Each point: a free floor tile against a straight stretch of wall, not by a door,
  machine, locker, pod, console, medkit, the item or the hatch, at least 5.5 tiles from any hull breach,
  in a room reached from the entry without a locked door (a hive: without a sealed membrane; ordinary
  membranes are shot through), never in the entry room, one per room, spread apart. The floor tile stays
  walkable (the tap is on the wall).
- **Hive**: crystal nodes (`buildChargeNode`, hiveArt.ts) in side chambers (K_TUNNEL), then larders, a nest
  only if nothing else will do; never the mouth or the heart.
- **Using one** (`Boarding.recharge`, run in `stepAvatar` for every boarder the host steps): USE held
  (`FootControls.hold`: E down, pad X held, touch USE held), standing still within CHARGE_REACH (6.5 units)
  of the point's tile, the point up, the battery not full. After CHARGE_WIND (0.6 s) the charge flows at
  cap / CHARGE_FILL (5 s for an empty battery of any size). Moving, letting go, or a hit (`tapLock` until
  USE is let go) stops it. A full battery puts the point down for CHARGE_COOL (20 s): its meter and lamp go
  dim/amber and fill back up. Unlimited uses.
- **Look**: wall tap (`buildChargeTap`, boardingArt.ts) with a 4-segment meter (filling while in use,
  recovering while cooling), a lamp and socket; a floor glow pulsing on the beat (`worldBeat.kick`), bright
  while in use, dim while cooling; sparks drawn toward the boarder; a hum (`bCharge`, pitch rising) and
  `shieldUp` + BATTERY FULL when full.
- **Finding them**: on the deck map always (cyan, dim while cooling). Under LOW_BATT (25%) the nearest one
  by walking distance (ready ones first; `chargeDistances` / `nearestCharge`) blinks on the map and the HUD
  points to it: over it when in view `BATTERY LOW - HOLD E HERE` (X on a pad, USE on touch: `useKey()`),
  else an edge arrow `BATTERY LOW - CHARGING POINT 14M`; flat, `BATTERY FLAT - ...`. The prompt at a point:
  `E - HOLD TO RECHARGE BATTERY`, `CHARGING 64% - KEEP HOLDING E`, `CHARGING POINT COMING BACK UP 12`.
  The BATT bar flashes white while filling.
- **Co-op**: the host decides. A guest's held USE rides the foot controls' flags (bit 16; session.ts
  decodes it; its clamp on the flags went from 15 to 31, so an older host would read bit 16 as run + fire
  + aim + busy). The mirror runs its own boarder's charge the same way to show it at once; its battery
  reconcile allows the host's figure to lag by 0.6 s of fill while charging. A point going down is the
  event `['T', i]`; a joining guest gets each point's cool in `BoardWire.taps`. The deck sig includes the
  points. **Both sides must run the same build** (new furniture in generated decks, a new event and flag):
  the release should bump PROTOCOL.
- **Balance**: points are kept away from breaches, so a breach plus a flat battery still kills a boarder who
  stays in the vacuum (lifeSupport unchanged).

## Tests and stills

- `tools/charge/test.ts` (npx rolldown tools/charge/test.ts --file .gallery/charge.mjs --platform node && node .gallery/charge.mjs):
  1008 ship decks (classes 4..9 and DECK_MASSIVE, every race, plain / hull / derelict, damage and party varied)
  and 200 hives; same-seed determinism; wind-up, fill rate, let go, walk off, hit lock, fill-up, cooldown,
  unlimited uses, a pad's held X; the pointer picks the nearest by walking and skips one coming back up; a
  breach with a flat battery still kills; a guest charges in a shared hive over MemoryNet.
- `tools/charge/stills.ts` renders 480x270 (saved 2x) into gallery/charge: tap_idle, tap_in_use, tap_cooling,
  hive_node_idle, hive_node_in_use, low_{keys,pad,touch}_{offscreen,inview}, flat_keys_offscreen.

## Progress

- [x] charge.ts placement + generators + Deck.taps
- [x] Boarding: recharge, prompts, HUD pointer, minimap, art, glow, light in the dark, sound, net flag/event/wire/sig
- [x] pad / touch held USE
- [x] tools/charge/test.ts (OK)
- [x] stills looked at
- [x] full suite run: all OK, tsc and build clean

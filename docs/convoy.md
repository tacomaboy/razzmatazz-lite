# Convoy jump (escorts on the client's drive)

The map was spread to 2.5x (docs/spread.md) and escort runs under thrust got long. Now a pilot who warps with the ship
they escort close by takes her along: the client's drive carries the pair of them, and the route's ambushes become
interdictions.

## Design as built

- **Convoy range:** `CONVOY_RANGE = 1500` world units, hull edge to hull edge (`world.convoyShip(pilot)`: the pilot's
  escorted ship, alive, not captured, within 1500 + both half-sizes).
- **Whose escort:** `world.escortOfPilot(pilot)`: the freighter of a contract the pilot holds (`escortOf`, owner by
  `ownerOf`), or, for the host, Mara's LANTERN (`tag === 'vip'`). Other pilots warp on their own.
- **The jump:** `startWarp` records `warp.convoy` (host side). Any warp target works; the nav menu puts
  `CONVOY TO <her destination>` first while escorting. During align and charge she swings onto the bearing and slows
  with the pilot (her own helm waits: `convoyHeld` in the ship AI); in the run-up she matches the pilot; at the flash she
  is placed beside the pilot in formation (off the right side, a little astern) carrying the same speed. A holding
  freighter (waiting off the station) is under way the moment the convoy charges.
- **Cost:** none. `warpBlock` skips the cooldown and fuel checks and `warpFuel` reads 0 while she is in range; the jump
  burns no fuel and sets no `warpCool`. The HUD says `CONVOY JUMP - THE CLIENT'S DRIVE` (comms line at the start, and
  under the WARP DRIVE CHARGING bar); the nav detail says it too, or `SHE IS OUT OF CONVOY RANGE - FUEL n` when she is not.
- **Out of range:** an ordinary warp on the pilot's fuel and cooldown; she is left, and the existing rules apply
  (holding / lagging, waiting for the pilot, the contract fails if she is lost or left at the gate).
- **She is lost during the charge:** the warp breaks off (`CONVOY LOST - WARP BROKEN OFF`), no fuel burned.
- **Interdictions:** the route's ambush thresholds are unchanged (`escortPlan`: one ambush at 0.5 of the route, two at
  0.33 and 0.66). `interdictAt` walks the jump's line (64 steps) and finds where her route progress would pass the next
  threshold; the convoy drops out there (`warp.interdicted`), the ambush springs (`ambushConvoy`, shared with flying:
  same count and size, Mara's +1 COMBINE INTERCEPTORS, half the raiders go for the pilot) with the raiders placed round
  the convoy 900-1200 out, inside the mass lock, so the next charge is the long one unless they are cleared or shaken
  off. Comms: `CONVOY INTERDICTED - n RAIDERS CLOSING`, then `CONVOY INTERDICTED - CLEAR THEM, THEN JUMP ON`.
  `s.ambushes` counts them, so each happens once whether jumped or flown. Mass lock counts hostiles near her too.
- **Flying:** unchanged (`escortHolds` springs the same ambushes from ahead).
- **Mara's run:** the same code (vip). No change to story.ts.
- **Prompts:** in flight, with her in range and no hostiles near: `M - CONVOY TO <dest>` (keys; pad glyph via
  `keys(..., 'flight')`; `MAP - ...` by touch).
- **Co-op / wire:** no wire change. The guest asks for a warp as before; the host decides convoy by range. The
  freighter's escort link is already on the wire, so a guest's own world works out the menu entry, the no-fuel display
  and the HUD line (`convoyWarp` on a mirror). Her move arrives as an ordinary ship snap.

## Progress

- [x] world.ts: range, convoy jump, no cost, formation arrival, interdictions, shared ambush code.
- [x] HUD (menus.ts), nav detail (map.ts), flight prompt (main.ts).
- [x] Guest side: her destination comes from the contract (`convoyDest`), since `dest` is not on the wire.
- [x] tools/convoy/test.ts: OK. A whole 16.3k-unit escort (Shipyard Delta -> Hex Exchange, one interdiction, fights
  not counted): 10.3 s by convoy against 246.5 s flying alongside her under thrust.
- [x] All required suites OK (including test:net and NET_SEEDS=6 test:net); tsc clean; npm run build OK.

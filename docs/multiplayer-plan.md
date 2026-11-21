# Multiplayer plan

Status: **draft, not started.** Work begins after the new story and opening (Razz, the attorney's call,
the starter ship, the branching campaign) have landed, because the first phase touches the same files.

## Goal

A co-op mode for friends: one player hosts a session from the title menu, gets a 6-character code, and
up to three friends join with it. Everyone flies in the same sector, fights, trades, takes contracts,
boards ships and crews each other's capital ships, all on the music's one beat.

Kept deliberately simpler than the original Razzmatazz (Unity Netcode with host / join / dedicated
server, LAN discovery and IP entry, walkable FTL-style crew decks with room bonuses, group invites).
We keep its good ideas (shared combat, friends crewing a capital ship) and drop the rest.

## Decisions

All taken (2026-11-20):
- **No story in multiplayer at first.** Multiplayer is a sandbox (trading, contracts, side jobs,
  bounties, boarding, exploring). A co-op story comes last (phase 6).
- **The host saves the whole session.** Saving the game on the host (a save slot from the pause menu,
  or an autosave) writes the world and every pilot in it (each friend's ship, credits, cargo, fits,
  armory, contracts and standing), and loading that save hosts the same session again: friends who
  rejoin under the same name get their pilot back where they left it.
- **Up to 4 players.**
- **The host's browser is the server.** No game server to run or pay for; the session ends when the
  host leaves.
- **The party travels together.** One sector at a time; when the host takes a gate, everyone goes.
- **Per-player money, cargo, contracts, armory and standing**; markets, pirate threat and the world
  itself are shared.
- **No friendly fire.**

## Architecture

### Host-authoritative, peer to peer
The host runs the `World` exactly as single player does, with one `Pilot` per player (see "The
multi-pilot world"). Guests do not simulate the world: they send their controls and draw what the
host tells them, predicting only their own ship.

- **Transport:** WebRTC data channels, one per guest, to the host. Two channels: unreliable and
  unordered for snapshots and controls, reliable and ordered for events and requests.
- **Signaling:** a tiny lookup service turns a code into a connection: the host registers the code
  with its connection offer, a guest fetches the offer and posts its answer. Options: a small
  Cloudflare Worker with a Durable Object per room (ours, free tier), or the PeerJS library and its
  public broker for a prototype. Public STUN servers handle most home networks; some NAT pairs need a
  TURN relay, which costs a little. Adding a dependency, creating a service account or deploying
  anything needs the user's go-ahead first.
- **Dev transport:** a `BroadcastChannel` between two tabs of the same browser on localhost, behind the
  same `Transport` interface, so phases 1 and 2 can be built and tested with no server at all.
- **Codes:** 6 characters from `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (no 0/O, 1/I), about a billion
  codes; a code dies when its host closes.
- **Hosting the game itself:** friends need a public URL (a static site, e.g. Cloudflare Pages, plus
  the signaling service). A deployment step for later, with the user's approval.

### What travels
Content is seeded, so guests build the sector themselves (planets, stations, gate, starting rocks,
voxel models) from its seed; only what changes goes over the wire.

| Direction | Channel | What |
|---|---|---|
| Guest → host | unreliable, ~60 Hz | The pilot's controls for the frame: thrust/steer, boost, reverse, aim point, fire, missile, lock, sequence number |
| Guest → host | reliable | Requests: dock, board, take command, join crew, buy/sell/fit/accept, journal track, gate vote, chat |
| Host → guest | unreliable, ~20 Hz | Snapshot of nearby ships: id, position, velocity, heading, hull, shield, flags (boosting, captured, systems down), turret yaws; the guest's own ship with the last control sequence it applied |
| Host → guest | reliable | Events: ship spawned/destroyed, bolt fired (with its beat time), hits, explosions, pickups spawned/taken, rocks broken, messages for that pilot, request results, the pilot's own state when it changes (credits, cargo, missions, armory, fits) |

Bolts are ballistic, so a "fired" event is enough for guests to fly them locally; hits and kills come
from the host. Particles, sounds, the camera, music and HUD are local and driven by events.

Rough budget: ~40 bytes per ship × 60 ships × 20 Hz ≈ 48 KB/s per guest before culling to ships near
that guest; the host uploads that per guest.

### Prediction and smoothing
- **Own ship:** the guest runs the same flight code (`fly`) on its own inputs immediately, keeps the
  inputs the host has not acknowledged, and on each snapshot resets to the host's state and replays
  them; any leftover error is blended out over 150 ms.
- **Everything else:** drawn 100 ms in the past, interpolated between the two snapshots around it.

### The beat in multiplayer
Every song already runs on one 116 BPM transport, which is what makes this work. Each guest measures its
clock offset to the host (a few pings, keep the lowest round trip) and starts its music transport on the
host's epoch, so bar lines and sixteenths line up across players to within a few milliseconds, while
each player still hears their own scene's song (flight, combat, port, boarding).

Weapons stay beat-locked: the host decides shots on the shared sixteenth grid and stamps each "fired"
event with its beat time; every client schedules the sound at its own time for that beat, snapped to
its own song's hi-hat within that sixteenth, so a shot sounds on the hat for everyone. Boost pulses and
refills work the same way.

### Background tabs
Browsers stop `requestAnimationFrame` in hidden tabs, which would stop the host's world. The host's
simulation must keep ticking on a timer (or a worker) when its tab is hidden, rendering only when
visible.

## The multi-pilot world (phase 1)

Today the `World` has one player: `this.player` appears 87 times in `world.ts` and `world.player` 30
times elsewhere, and the pilot's state is world fields. Phase 1 moves that state into a `Pilot`:

**Per pilot:** `ship` (today `player`), `credits`, `kills`, `standing`, `cargo`, `cargoCost`,
`missions`, `tracked`, `armory`, fits, `fuel`, `warpCool`, `docked`, `dockPrompt`, `dockedEvent`,
`lastDock`, `lastDockSector`, `deadTimer`, `selected`, `lock`, `lockOn`, `lockT`, `lockTickT`,
`boostSpent`, `gatePrompt`, `gateTooFast`, `warp`, `dockSeq`, `boardPrompt`, `commandPrompt`,
`boardSeq`, `aimInArc`, `edgeHit` (and its touch state), the evasive `maneuver` and its cooldowns (and each
guest's combo reader runs on their own client, sending the maneuver it calls as a request), the gun and missile control state (`pfire`,
`gunHeld`, `slotNext`, `slotLast`, `pmissile`, `paimX/Y/Valid`, `steerCmd`), and `messages` addressed to
that pilot. Plus `id`, `name` and a colour.

**Shared:** ships, bolts, pickups, stations, wrecks and their loot, rocks, the sector and gate, `time`,
`wave`/`waveKills`, distress calls, the beat clock, the routes that are open, the story (single player
only), and the cosmetic particles and booms (each client keeps its own).

**API:** everything that acts for "the pilot" takes a `Pilot` (`control(p, input)`, `dock(p, st)`,
`buy(p, …)`, `fitGun(p, …)`, `takeCommand(p, …)`, …); ships remember which pilot flies them; kill credit,
bounties and standing go to the pilot whose bolt it was; `canHit` lets no pilot hit another.
`main.ts` keeps a `localPilot` for the camera, HUD, menus, music scene and danger.

**Done when** single player plays exactly as before with one pilot, and a debug toggle adds a second,
AI-flown or keyboard-split pilot in the same world.

## What changes in multiplayer

| Feature | Multiplayer |
|---|---|
| Pause (P), journal, map, port menus, story comms freezing space | Nothing freezes. They become overlays; while one is open the pilot's ship holds station. A docked ship is safe and hidden. |
| Story | Off in v1: no story beats, no story ships, every gate route open. Phase 6 adds a co-op story. |
| Opening scenes and starter ship | The starter ship choice doubles as the join screen's ship pick; the cinematic is single-player only. |
| Docking, markets, shipyard, outfit, contracts | Per pilot, through requests to the host; prices react to everyone's trades. |
| Side jobs, escorts, distress calls | Per pilot (an escort freighter belongs to the pilot who signed for it); anyone may help. |
| Gates | The host leads: the gate prompt for guests reads "THE HOST TAKES THE PARTY THROUGH". When the host jumps, everyone in the sector jumps with them. |
| Warp drive | Per pilot. |
| Boarding | Space keeps running; see phase 5. |
| Taking command of a prize | Whoever asks first while alongside. |
| Death | The pilot respawns at their last dock as now; the others play on. |
| Difficulty | Ambushes, raids and wave sizes scale with the party's combined combat rating. |
| Saves | Saving on the host (save slots and autosave) writes the whole session: the world plus every pilot, keyed by name. Loading it hosts that session again, and a friend rejoining under the same name gets their pilot back. Guests keep no save of their own. |
| Music | Local per player (their own scene and danger), on the shared clock. |

## Phases

Each phase ends playable.

1. **Multi-pilot world** (no networking). The refactor above. Biggest and riskiest piece.
2. **Lobby and connection.** Title menu gains HOST GAME (choose a world or start a sandbox, shows the
   code and the players) and JOIN GAME (enter the code, a name, pick a starter ship). Flying, fighting,
   pickups and deaths together in one sector, names and colours over friends' ships and on the
   minimap, the shared music clock, a short chat line. Dev transport first, then WebRTC and signaling.
   *Done when* two tabs on localhost, then two machines, fly and fight together with shots on the beat.
3. **Ports, travel and saves.** Docking, trading, shipyard, outfit, contracts and side jobs per pilot;
   party gate travel; the host saving and loading the whole session (SaveData gains a `pilots` list
   beside the world's own state).
4. **Crewing capital ships.** Fly alongside a friend's frigate or bigger and press Enter to JOIN CREW:
   your ship is stowed aboard and you take a seat:
   - **Helm** (the owner): flies, fires the forward guns.
   - **Gunners** (1 to 3 seats by class): each takes a battery (port, starboard, or point defence and
     launchers), aims it with the mouse inside its mounts' arcs and fires on the beat; the HUD shows
     those arcs. Unmanned batteries stay on automatic.
   - **LAUNCH** puts your own ship back alongside. Later: a guest can launch from a carrier as one of
     its wing fighters and dock again to repair.
   Mounts gain a controller (a pilot or the AI). No walkable crew deck, room bonuses or power
   management.
5. **Co-op boarding.** Space keeps running while a party is aboard: the target is grappled (engines
   dead while the tube is attached) but her turrets still fire unless the weapons are destroyed, so
   friends outside defend the latched ships. Up to four boarders on foot together, each with their own
   camera; the host runs the crew AI against all of them; a reactor overload sends everyone aboard
   running. `Boarding` gains several avatars and per-avatar input.
6. **Co-op story.** Either party "operations" built from the campaign's set pieces (the enforcers, a raid
   on the Ashgrave), or a host-led campaign where the host's choices and the party's mission results
   steer the new branching story. Decide when we get here.

## Testing

- Phase 1: the existing playthrough tests and saves keep passing; a scripted two-pilot run.
- Phase 2 on: two tabs on localhost over the dev transport (automated), then two machines; measured
  snapshot size, bandwidth per guest, clock offset and beat alignment (shots within a few ms of the hat
  on both clients); a soak with 4 pilots in a large fight for frame time on the host.

## Risks and open questions

- **The refactor** touches nearly everything in `world.ts` and the HUD; regressions in single player are
  the main risk. Do it in small steps with the game playable throughout.
- **Host load:** the host simulates for everyone and renders its own view; a big fight with 4 pilots
  must stay inside the frame budget.
- **Connectivity:** without a TURN relay some friends will not be able to connect.
- **Privacy:** peer to peer shows players' IP addresses to each other (fine among friends; say so in
  the lobby).
- Open: how phase 6 (the co-op story) should work.

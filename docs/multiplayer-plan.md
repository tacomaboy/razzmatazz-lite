# Multiplayer plan

Status: **phases 1 (the multi-pilot world), 2 (lobby and connection), 3 (ports, travel and saves),
4 (crewing capital ships) and 5 (co-op boarding) are built**; see "As built" under each for where
they differ from this plan. Phase 2 has been played in two tabs over both transports; phases 3, 4
and 5 have been tested headless (`npm run test:mp`, `npm run test:net`) and still need playing in
two browsers. Nothing
has been tried on two machines yet.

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

### As built

Phase 1 is in the tree: `src/game/pilot.ts` (the `Pilot` class and the `Controls` a pilot sends),
`World.pilots` / `host` / `local`, and every per-pilot field above moved off `World`. What differs
from the list above, and what the later phases should know:

- **Also per pilot:** `jammed` (the nebula is where the pilot is), `boostPaidLine` / `boostPulse`,
  `boarding` (the interior a pilot is inside), `auto` (flown by the world; see the wingman).
- **The gate jump stays on the world.** `world.jump` is the host's: `gatePrompt` / `gateTooFast` are
  per pilot, `requestJump(pilot)` from anyone but the host only says "THE HOST TAKES THE PARTY
  THROUGH", and `loadSector` brings every pilot out of the far gate, fanned out. `world.jumping(pilot)`
  says whether the gate has a pilot's controls: the host from the moment it charges, the rest only
  for the transit, so guests fly on while the host's drive spins up. A guest who is docked, landing
  or aboard a ship when the host jumps is simply pulled out and brought along (phase 3 warns and
  launches a docked pilot while the gate charges).
- **Ships:** `Ship.pilot` (who flies it), `Ship.provokedBy` (a lawful ship is angry at the pilot who
  shot it, not at the party), `Ship.saboteur` (whose boarders breached the reactor: the kill is
  theirs), and `Ship.escortOf` is now the contract itself, not an index into one player's list.
  `canHit`: nothing a pilot or a pilot's carrier wing fires hits another pilot or their wing.
- **Messages and sounds:** `world.tell(pilot, …)` puts a line on one pilot's feed, `world.say(…)` on
  everyone's (sector news: entering a sector, a route opening, pirate activity rising, a wreck on
  sensors, a pilot joining). Sounds of a pilot's own ship and interface go through `world.hear(pilot,
  …)` and play only for `world.local`; sounds out in space are still placed with `sfx()`. Phase 2
  turns both into events for the pilot's client.
- **Whose job is it:** contracts, side jobs and distress calls are on one pilot's books
  (`world.ownerOf`), and the owner is paid whoever in the party does the work (kills the quarry,
  flies through the pods, clears the raiders). A distress call goes to one flying pilot at random.
  An escorted freighter waits for the pilot who signed for her. Wreck sensors are shared: one pilot
  finding a wreck puts it on everyone's chart.
- **Sizing for the party:** `world.partyRating` (every pilot's hull together) rates a job's risk and
  decides whether an ambush brings a frigate; each pilot beyond the strongest adds one raider (two
  if they fly a warship) to convoy ambushes and to raids, and raises the cap on raiders in the
  sector by the same. Raids pick one pilot out in the open. With one pilot all of it is as it was.
- **The story** has an `active` flag. A world made with `{ multiplayer: true }` switches it off for
  good: no beats, no contact, no story ships, `unlocked()` true for every route. In a single-player
  world it follows the host; the debug wingman does not switch it off.
- **What stops space** goes through `world.stopped(overlay)` (pause, journal, map, and being aboard
  a boarded ship, all from `main.ts`) and the world's own `commsHold` (raids and distress calls wait
  while a story contact talks). Both are false in a multiplayer world, and `main.ts` then lets the
  world run on with the local pilot's controls at rest. Port menus never stopped space; only the
  story's clocks wait while the host is docked.
- **Saves:** `world.pilotState(pilot)` / `world.loadPilot(data, pilot?)` carry one pilot's own state
  (`PilotSave` in `save.ts`: name, hull and its damage, fits, armory, credits, kills, cargo and its
  cost, standing, fuel, contracts and side jobs, place, last dock). `SaveData` is a `PilotSave` (the
  host's, flat, without the name) plus the world's fields, so single-player saves are unchanged in
  both directions. Phase 3 adds `pilots: PilotSave[]` beside it and calls `loadPilot(d)` (no second
  argument: it adds the pilot) for each friend who rejoins.
- **The local pilot:** `main.ts` takes `const me = world.local` once a frame; the HUD, menus,
  journal, map and target panel read `world.local`. They still take the `World`, so a guest's
  client (which has no World of its own) needs either a mirror World fed by snapshots or these
  screens moved onto a narrower view; decide in phase 2.
- **The wingman:** `world.addPilot({ auto: 'wingman' })` (`razz.addPilot()` in the console) adds a
  pilot the world flies through the same `control()` a player uses: it holds station off the host's
  quarter, fights what is hostile near either of them, and warps after a host who has warped away.
  `world.removePilot(pilot)` takes any pilot but the host out again (a disconnect, later).
- **One boarding party per ship** for now: a second pilot is refused while another is alongside or
  aboard (phase 5 lifts it).

Checked with `npm run test:mp` (two pilots in one headless world, the multiplayer flag, the
wingman, single-player saves and a save from before there were pilots), `npm run test:story`, and
`npm run trace:sp`: a 19,000-frame scripted single-player session (flight, maneuvers, trade,
contracts, outfitting, fights, warp, boarding, a prize, a carrier, death, a gate, save and load,
an escort) whose trace of the whole world was identical, line for line, before and after the move
to pilots (sha1 `9b663ff3547d2c1ff301ac063cf0bd88e35557e1` at the time).

## Lobby and connection (phase 2): as built

Files: `src/net/protocol.ts` (the messages), `src/net/session.ts` (`HostSession`, `GuestSession`),
`src/net/memory.ts` (an in-process transport for tests), the mirror in `src/game/world.ts` (the
section at its foot, and the `mirror` flag), the shared beat in `src/audio/music.ts`
(`epochMs`, `alignEpoch`), the menus in `src/ui/gameMenu.ts`, and the wiring in `src/main.ts`.

- **Sessions.** HOST GAME makes a `{ multiplayer: true }` world, a code and a `HostSession`; a
  guest's hello (name, starter hull) becomes `world.addPilot`. JOIN makes a `{ mirror: true }` world
  and a `GuestSession`. WebRTC by default; `?net=local` uses the BroadcastChannel between tabs. Four
  pilots; a fifth is refused with a reason, as is a different protocol version. Guests may join after
  launch. A guest leaving (or their line dropping) removes their pilot, their ship jumping out; the
  host closing (or closing its tab) sends everyone back to their title with the reason. Two pilots
  of one name are told apart with a number.
- **The guest's world is a mirror World**, not a narrower view: every screen reads it as it reads the
  host's. `World.update` on a mirror runs `updateMirror` instead: prompts, the lock and the flight
  of the local pilot's ship; every other ship posed where the session put it; rocks, shots and
  pickups carried on; particles. `damage`, `damageRock`, the respawn, rock shoving, wreck sensors,
  the gate jump's phases and the first traffic are skipped behind the same flag, and `tell`/`hear`
  are hushed while the mirror guesses (the host's line is on its way), except the sounds a mirror
  works out itself (`PREDICTED_SFX`: the boost and the lock tones). Single player and the host do
  not take any of these paths (`npm run trace:sp` is unchanged: the same sha1 as before).
- **What the host tells.** A `WorldTap` on the host's world reports lines for a pilot's feed, sounds
  of a pilot's own ship, and kills, as they happen. Everything else the session reads off the world:
  ships, pickups and rocks that came or went since the last look (by id), rocks whose drift changed,
  shots fired since the last frame (`world.takeBolts`), the pilots, each pilot's own state when it
  changes (credits, kills, fuel, cargo, standing, armory, fits), the wave, wrecks found and the gate
  jump. No hooks were needed in the simulation beyond the tap's three.
- **Rocks are told, not seeded.** The plan had guests build rocks from the sector's seed, but a rock's
  model, size and drift come from the world's one random stream, whose state depends on everything
  before; drawing them from a stream of their own would have moved single player. So the host sends
  its rocks when a guest joins (about 18 KB for Origin Reach, in messages of 150), then only the
  broken ones, their pieces, and the ones something shoved. Stations, planets, the gate, the nebula
  and the wrecks do come from the definitions.
- **Snapshots** go 20 times a second: the guest's own ship (with the last controls the host had
  applied and how long it had flown on them), the ships within 3200 units of it and every pilot's,
  the rest one snapshot in ten, and the shots fired near it. A ship is about 24 bytes: id, position
  in quarter units, heading in hundredths, flags (alive, boosting, captured, angry at you, hunting
  you, throttle); hull and shield only when they change (three times over, since a snapshot may be
  lost) and once a second regardless; a maneuver's roll and pitch while one runs. Velocity is not
  sent: the mirror takes it from two samples.
- **Shots travel in the snapshot** (unreliable), not as reliable events: a lost one is a missing
  streak, never a missed hit, and they are the bulk of what happens in a fight.
- **Prediction.** Controls go every frame with a sequence number, the latest maneuver and its
  count (so a lost frame does not lose a roll). The host flies each pilot on the newest it has, holds
  them 250 ms if none arrive, then lets go; a missile press in a frame the host skipped is kept. The
  mirror keeps the frames the host has not acknowledged and, at each snapshot, flies them again from
  the host's state (what is left of the acknowledged frame first), then eases the difference in with
  a 50 ms time constant; more than 220 units (a respawn, the end of a warp) is taken at once. While
  the host flies the ship (shot down, warping, in the gate) or a maneuver runs, the mirror follows
  the host's word instead.
- **Everything else is shown 100 ms in the past**, between two snapshots; a far ship (two samples
  a second) carries on along its last leg. Ships that go, kills, broken rocks and taken pickups
  wait that 100 ms too, so they happen when the picture has caught up.
- **The beat.** A guest pings the host (every 250 ms at first, then every 3 s) and each answer
  carries the host's beat epoch (`music.epochMs()`: when its beat 0 sounded). The guest's music
  moves its bar lines onto the host's (`music.alignEpoch`): a big difference by skipping ahead less
  than a bar, once, and the drift after by fractions of a millisecond. Bar numbers stay each
  player's own (the title's and the menus' timing hang on them); only the grid is shared. The host
  stamps the shots in a snapshot with the time of the sixteenth they were fired on; the guest plays
  them on its own next sixteenth (its hi-hat, if its song has one there), and puts the streak in
  flight a frame before. A guest's own shots are fired by its mirror on its own beat at once, and
  the host's copies of them are not drawn twice.
- **Background tabs.** A worker ticks 30 times a second; while the tab is hidden and a session is
  on, the world is stepped from those ticks (nothing drawn), with the local controls at rest.
- **In the game.** Esc opens the menu over a running world (RESUME, OPTIONS, LEAVE or CLOSE
  SESSION); P does nothing. A session never writes the single player's autosave. Guests can warp
  (the nav map asks the host) and select targets; at a port, a prize or a ship to board they are
  told it comes in a later update. The host can still dock, board and take the gate: when it jumps,
  each guest is sent the new sector whole and their mirror changes with it.

Measured by `npm run test:net` (a host, guests at 60 and 120 frames a second, a line of 40 to 55 ms
each way with 5% of unreliable messages lost):
- a guest's own ship is on average 2 units (4 at worst) from where the host will have it, weaving
  under boost; snapshots ask for corrections of under 4 units; at rest the two agree to 0.3;
- ships near a guest are drawn 0.07 units on average (0.9 at worst) from where the host had them
  100 ms before;
- a fight with 34 ships in the sector, 16 of them near the guest: 11.9 KB/s from host to guest (all
  of it snapshots), 2.1 KB/s from guest to host; quiet space with 23 ships about: 4.1 KB/s;
  describing the sector on joining: 17.7 KB;
- the beat: the guest's count of the host's beat is within 4.2 ms on that line (the clock
  estimate's error, at worst half the jitter; between two tabs the clock sync measured 0.05 ms), and
  a guest's transport started at another time on another audio clock lands 0.3 ms from where that
  estimate puts it, its bar count never going back.

Not done in phase 2, for the phases after:
- A guest's docking, ports, contracts, boarding and prizes (phase 3 and on). Their own state is
  already sent; the requests are not there.
- The gate for guests is the host's jump only; nobody is asked first (as phase 1 left it).
- Saving a session, and rejoining as the same pilot.
- Chat.
- On a mirror: turrets on other ships swing only onto the shots they fire; shots do not pass
  through a friend who is mid-roll; a ship's systems knocked out by boarders, and a label that
  changes (a prize), are not sent.
- A hidden guest tab keeps its link but does not catch up on what it missed drawing; it is right
  again within a snapshot of coming back.
- Not yet tried: two real browsers, two machines, a relay (TURN) for the NAT pairs that need one, a
  soak with four pilots for the host's frame time.

## Ports, travel and saves (phase 3): as built

Files: `src/game/port.ts` (port actions), `World.portDo`, `missionId`, `sessionState` /
`loadSession` / `rejoin` / `benched` and the new wires and `mirror*` methods in
`src/game/world.ts`, the requests and events in `src/net/protocol.ts` (protocol 2) and
`src/net/session.ts`, `SessionSave` in `src/game/save.ts`, the menus in `src/ui/menus.ts`,
`src/ui/journal.ts` and `src/ui/gameMenu.ts`, and the wiring in `src/main.ts`.

- **Docking is asked for, and shown everywhere.** `beginDock` on a mirror sends `['r', 'dock',
  station]`; the host checks the pilot is really there and starts the sequence. Whenever any
  pilot's docking state changes (the phase, the station, docked or not) the host sends every guest
  a `'d'` event: the phase with its clock and length, the pad, where the glide began and the
  speed carried in, the mode (pad, berth, planet) and how the station is turned. A mirror runs
  `updateDock` / `updateLanding` (the same code) for every pilot from that, but never moves on
  to the next phase by itself: it waits at the end of one for the host's next word (about a tenth
  of a second). So the guest sees their own approach, touchdown, clamps and lift-off, friends see
  it too (in phase 2 a docked host hung at flight height on a guest's screen), a planet landing
  dives and fades as in single player, and `dockedEvent` opens the guest's base. Launching is
  `undock` on the mirror: it asks the host and starts the lift-off at once.
- **Port actions.** The port menus and the journal no longer call `world.buy(world.local, ...)`
  and its like; they call `world.port.do(verb, args, then)` (eighteen verbs: buy, sell, buyShip,
  fitGun, buySpare, fitSpare, storeGun, upgradeGun, stripGun, sellSpare, acceptMission, takeJob,
  abandon, track, repair, refuel, buyRound, undock). In single player and on the host, `port`
  calls `World.portDo(pilot, verb, args)`, which checks the arguments (a good that exists, a gun
  this port sells, a hull this yard builds) and calls the same per-pilot method as before, so the
  result is there at once. A guest's session swaps in a `port` that sends `['r', 'port', n, verb,
  ...args]`; the host runs `portDo` for that guest's pilot and answers in one message with
  whatever it changed (a new hull's ship, a job's ships and pods, the pilot's own state, the port)
  and then `['pr', n, text, ok]`, which calls the menu back: the line flashes and the
  quartermaster reacts about a tenth of a second after the key. Nothing is predicted: a guest's
  purchase waits for the host.
- **The port a guest is in.** While docked, a guest is sent `'pt'` when it changes: the stock of
  every station in the sector (prices are fixed by the definitions; stock is what moves), and the
  docked station's contract board and barkeep's jobs. Trades by anyone show within a quarter of a
  second.
- **Contracts and side jobs.** A mission has a number on the host (`World.missionId`, kept in a
  WeakMap so saves and the single-player trace are untouched); boards and requests use it, since
  a list index may be stale by the time a request lands. Each guest is sent their own books
  (`'mi'`) whenever they change, checked every snapshot: every job with its progress (a scan in
  twentieths of a second, a distress clock in whole seconds), the tracked one, and for each the
  ids of what it hangs on: the escorted freighter (and whether she is holding or lagging), the
  quarry or the ship calling for help, the cargo pods; a salvage job marks its wreck. The mirror
  keeps one object per number, so the journal, `jobPos`, `jobStatus` and the HUD's waypoint
  read it as they read the host's world. Completion, failure, payment and their lines and sounds
  come from the host as before (the tap).
- **The gate.** As phase 1 left it (the host leads, `requestJump` tells a guest so), plus: while
  the gate charges, any pilot who is docked or landed is warned and launched (`undock`), and a
  pilot still on a docking autopilot is told they are going along; `loadSector` then brings
  everyone out together and each guest is sent the new sector, their own state, their books and
  the port state afresh. A mirror's `loadSector` no longer touches missions.
- **Saves.** `World.sessionState()` is `saveState()` (the world and the host's pilot, exactly a
  single-player save) plus `session: true`, `hostName` and `pilots`: a `PilotSave` with
  `name` and `sector` for every guest flying and for everyone on the bench. `loadSession` is
  `loadState` plus filling `world.benched` (name to saved pilot). A guest's hello looks the
  name up there (`rejoin`): found, `loadPilot` brings them in where they were (beside the host
  if the party has changed sector since), with their side jobs' ships and pods spawned again;
  not found, a fresh pilot. A guest who leaves goes onto the bench as they were, so dropping out
  and back in mid-session returns the same pilot, and absent friends stay in every later save.
  Slots are `razz.session.auto|1|2|3` in local storage (`writeSession` / `readSession` /
  `describeSession`); the single player's `razz.save.*` are not read or written by a session.
  The host's pause menu has SAVE GAME (slots 1 to 3); the autosave slot is written when anyone
  docks, when the party arrives in a sector, and when the session closes or the host's tab goes.
  HOST GAME has LOAD SESSION, listing sector, pilots and date. Escort and distress contracts are
  not kept, as in single player.
- **From phase 2's list.** Shots pass through a friend mid-roll on a mirror too (by the roll the
  host says the maneuver adds); a ship's label and knocked-out systems are sent when they change
  (`'s~'`); Esc (or BACK) while connecting calls the join off; T opens a line of chat (48
  characters of the game's font, sent as a request and put on everyone's feed in the pilot's
  colour by `World.chat`).
- **Guests and boarding.** Still the host's: a guest alongside a ship to board or a prize reads
  BOARDING IS HOST-ONLY FOR NOW. A guest's black-box job therefore needs the host to board the
  wreck (the job moves on for its owner, who hands the box in).

Checked by `npm run test:net` (now 148 checks): a guest docks at a station (the phases and the
drop to the pad seen on both mirrors) and lands on a planet; buys and sells (credits, cargo and
stock on the host and on the guest), is refused what is not sold, buys a hull, fits a gun, buys a
spare, repairs, refuels, stands a round; accepts contracts, takes a side job (its pods on the
mirror, its waypoint where the host has it), gives one up, tracks another, completes a bounty and
is paid, works the side job; chat; a ship's label and systems; the host jumps with one guest
landed and one in the ring (warned, launched, everyone out of the far gate within 130 units,
state kept); the session saved through `writeSession` and read back, single-player slots
untouched; a guest who leaves and rejoins a sector later; a new host loading the save, the same
name getting their credits, hull, cargo, guns, armory and jobs back in place, a new name starting
fresh, an absent friend staying in the save. Single player: `npm run trace:sp` is identical
(sha1 `9b663ff3547d2c1ff301ac063cf0bd88e35557e1`), `test:mp` and `test:story` pass.

Not done in phase 3, for later:
- Not played in a browser yet: the guest's port screens, the pause menu's SAVE GAME, LOAD SESSION
  and chat were only type-checked and exercised through the headless session.
- Port actions are not predicted: over a slow line a guest waits for each answer.
- A friend's fitted guns (the turrets on a hull they refitted) are not sent to the other mirrors.
- A pilot who rejoins has their hunt's quarry spawned again; the old one may still be flying.
- The feed keeps a line four seconds, chat included; there is no chat history.
- A guest's standing with a race going hostile while docked is not specially handled.
- Boarding, prizes and crewing for guests (phases 4 and 5).

## Crewing capital ships (phase 4): as built

Files: the "Crewing a friend's warship" section of `src/game/world.ts` (`crewable`, `joinCrew`,
`leaveCrew`, `unseat`, `clearCrew`, `gunnerControl`), the batteries at its head (`mountBattery`,
`crewSeats`, `seatOf`, `gunnerOf`), `Ship.crew` / `Ship.stowed`, `Pilot.crewOf` / `crewPrompt`,
the manned branch of `updateMounts`, `mirrorMount` / `mirrorYaws` on the mirror, the `'crew'` and
`'launch'` requests and the turret yaws in `src/net/session.ts` and `protocol.ts` (protocol 3), the
prompt, controls, arcs and crew panel in `src/main.ts` and `src/ui/hud.ts`, LAUNCH in
`src/ui/gameMenu.ts`.

- **Joining.** A pilot within 90 units of a friend's warship's hull (frigate or bigger), within 90
  of her speed, in a hull shorter than hers, with a seat free and her owner in flight (not docking,
  boarding, warping or in the gate), has `crewPrompt` and reads ENTER - JOIN <NAME>'S CREW. It
  comes before the dock, board and command prompts. `joinCrew` on the host seats them; on a mirror
  it asks (`['r', 'crew', ship id]`), and the host checks the pilot is really there, with room for
  the line's delay. Nobody can switch crew joining off, and the debug wingman's ship cannot be
  crewed (so single player never sees the prompt).
- **The stowed ship stays in `world.ships`**, flagged `stowed` and put where the warship is every
  frame. Taking it out of the list would have meant a second kind of pilot (one without a ship in
  the world) everywhere a pilot's ship is read: saves, snapshots, the mirror's pilots, the gate's
  roll call. Instead `Pilot.berthed` counts crewing, which already keeps a ship from being shot,
  chased, shoved, offered a dock or a gate and from picking things up; the update loop, the
  renderer, the minimap, the chart, the ship bars, target picking and the snapshot skip `stowed`.
  So the stowed ship is exactly as it was when its pilot launches: hull, shields, guns, cargo, fuel.
- **Seats.** `CREW_SEATS`: frigate 1, destroyer and cruiser 2, battlecruiser, carrier and
  dreadnought 3. A mount's battery (`mountBattery`): flak and launchers are POINT DEFENCE AND
  LAUNCHERS; the spinal rail, anything on the centreline and anything bearing within 45 degrees of
  the bow are the HELM's; the rest are PORT or STARBOARD by the side of the hull they sit on. The
  seats are the batteries that have a gun in them, in the order port, starboard, point defence, up
  to the class's number (`crewSeats`), and a gunner's seat is their place in `ship.crew`, so when
  one leaves the rest move up and are told their new battery. With the standard fits: a frigate
  seats one (her port laser), a destroyer two (her stern launcher stays with the helm), a cruiser
  two, a battlecruiser and a dreadnought three, and **a carrier one**, not three: she carries only
  flak and launchers, which is one battery.
- **Who fires what.** In `updateMounts` a mount with a gunner takes the gunner's aim point and
  trigger (a launcher: the gunner's own lock, on their missile key, which stands for 0.3 s so it
  catches the next hi-hat); every other mount is as it was, the helm's or automatic. So the owner
  still fires everything nobody has taken, not only the forward guns. Shots keep the hi-hat grid
  and the mount's arc and traverse. A gunner's shot carries `by`; the hit, the kill, the bounty,
  the bounty contract's count and the standing (or the blame for shooting a lawful ship) are the
  gunner's, not the owner's. Unmanned batteries are unchanged, and nothing here runs for a ship
  with no crew: `npm run trace:sp` is identical (sha1 `9b663ff3547d2c1ff301ac063cf0bd88e35557e1`).
- **Launch.** Enter while crewing, or LAUNCH on the Esc menu (`leaveCrew`; a guest asks). The ship
  comes out off the warship's beam (starboard and port in turn by seat, further aft for each pair),
  on her heading at her velocity. Not during the gate's transit.
- **The rules chosen.**
  - *Docking:* the crew are launched automatically, each in their own ship, the moment the owner
    begins to dock or land (and are told why). Staying aboard would have meant a port screen for a
    pilot who is not docked. The same when the owner boards a ship, takes a prize, changes hulls or
    leaves the session.
  - *Warp and the gate:* the crew ride along (the stowed ships go where she goes; the far sector is
    described to the mirrors with the crew still aboard). Guns are silent while she warps or jumps.
  - *Destroyed:* the crew are thrown clear in their own ships, alive: shields gone, the hull at 65%
    of its full strength at most, moving out from the wreck at 140 and tumbling.
  - *Kill credit:* to the gunner whose shot it was, with the bounty.
  - *Saves:* seats are not kept. A session saved with a crew aboard stores each gunner in their own
    ship at the place they would launch to, so loading (or rejoining) puts them alongside.
- **Network.** The controls message is unchanged: the aim point, the trigger and the missile key
  every pilot already sends are a gunner's too (the host flies a berthed pilot on none of them, and
  now hands them to `gunnerControl`). New: the two requests; `PilotWire` carries the warship
  crewed and the place among her gunners (sent with the pilots whenever it changes); a shot carries
  its gunner's id, so the owner's mirror, which does not draw the host's copies of its own shots,
  does draw its gunners'; a ship's state (`'s~'`) carries a pilot's warship's fitted guns, so the
  batteries are the same on every machine (this closes "a friend's fitted guns are not sent" from
  phase 3, for warships); and each snapshot has a seventh part, the turret yaws of every pilot's
  warship (the guest's own only while friends work some of its guns), sent when they change, three
  times over, and once a second. Turret yaws were not sent before: phase 2 only swung a turret onto
  the shots it fired. A mirror eases turrets onto the host's yaws, turns the local gunner's own
  battery at once on the local aim (`mirrorMount`), and on the owner's mirror leaves a friend's
  battery to the host. A gunner's shots are not predicted: they come from the host, on the beat.
- **The view and HUD.** The local pilot's view ship is `me.crewOf ?? me.ship`: the camera, the
  cockpit, the ship panel's hull and shields, the minimap, the shield alarm, the engine sound and
  the combat music follow the warship. Top left: GUNNER - <BATTERY>, the helm and each seat with
  its pilot's name in their colour, and under the gunner's own seat each of their mounts with a
  reload bar; the owner sees the same list under YOUR CREW. Each of a gunner's mounts has its arc
  drawn from the turret (two dotted edges and a dotted sweep, orange while the cursor is outside
  it) and a line along the barrel that grows as it reloads. On a mirror the reload is counted from
  the shots the host reports.

Checked by `npm run test:mp` (45 new checks in one world: the prompt and its conditions, one seat
on a frigate, the port battery firing only inside its arc on the gunner's aim while the helm's guns
follow the helm, the gunner's kill and bounty, launching alongside in the same state, three gunners
on a dreadnought filling port, starboard and point defence and moving up when one leaves, the
launchers firing at the gunner's lock, a warp and a gate jump with the crew aboard, a session saved
and loaded with a crew aboard, the launch before docking, the crew thrown clear, a guest's warship,
owner or gunner leaving the session, the wingman's ship not offered) and `npm run test:net` (43
new checks over the lossy line: a guest joins the host's frigate from their mirror and kills with
her port battery, both mirrors show the turrets where the host has them (0.001 to 0.002 rad out), the gunner's own
predicted turret too, the mount's reload on the gunner's mirror, launching, two gunners on a dreadnought
re-balancing on every mirror, a warp, the dreadnought destroyed, the party's jump with a gunner
aboard, then a guest's frigate with the host and with another guest at her guns, the owner's mirror
drawing its gunner's shots beside its own, and the gunner launched when the owner docks).

Not done in phase 4, for later:
- Not played in a browser: the prompt, the arcs, the crew panel, the gunner's view and LAUNCH on
  the Esc menu were type-checked and their world and session sides tested headless, not seen.
- A carrier seats one gunner (see Seats). Launching from a carrier as one of its wing fighters and
  docking again to repair, from the plan, is not built.
- A gunner's shots wait for the host (about a round trip, then the next sixteenth); only their
  turret is predicted.
- A gunner's arcs are drawn in the top, iso and third-person views, not in the cockpit view; aim
  is still limited to 1400 units from the warship's centre, as the owner's is.
- A light hull's refitted nose guns are still not sent to other mirrors (they do not show).
- The crew prompt comes before the dock prompt, so beside a friend's warship inside a station's
  ring Enter joins her crew rather than docking.

## Co-op boarding (phase 5): as built

Files: `src/game/boarding.ts` (avatars, the shared interior and the mirror of it), `pilotLook` and
`buildPilotRing` in `src/game/boardingArt.ts` (a boarder in their pilot's colour), `Ship.raid`,
`Pilot.stranded`, `latched`, `grappled`, `updateRaids`, `knockOut`, `shipRef` / `shipByRef`,
`mirrorBoard`, `spawnPrey` and the changed `beginBoard`, `updateBoard`, `endBoarding`, `capture`,
`takeCommand`, `boardTube`, `pilotWire` and `mirrorPilots` in `src/game/world.ts`, the requests,
events and the deck in the snapshot in `src/net/session.ts` and `protocol.ts` (protocol 4), the
wiring in `src/main.ts`, the markers in `drawShipBars` (`src/ui/menus.ts`).

- **Avatars.** Everything that was the one boarder's (place, health, suit, stamina, gun, death) is
  an `Avatar`; the interior has a list of them. Single player has one, whose tally is the
  interior's `result`, and runs as before from `update`: `npm run trace:board` (a scripted boarder
  on eight ships: fights, lockers, pods, hacked doors and a bridge, wrecked machines, a reactor
  blast, deaths, two derelicts, two cases with the picture drawn) is identical line for line before
  and after (sha1 `3dc4e379a398ab1ce80d47100ee5b92daee7f50a`), as is `npm run trace:sp`
  (`9b663ff3547d2c1ff301ac063cf0bd88e35557e1`). Input goes through one `FootCommand` a frame
  (`update` makes it from the keys and calls `frame`; tests call `frame`).
- **One interior a ship, on the host.** In a multiplayer world the first pilot through the tube
  makes `ship.raid = new Boarding(setup, { shared: true })` and every boarder's `pilot.boarding` is
  that object; `World.update` steps every raid (`updateRaids`), whether or not the host is aboard.
  `step` walks each avatar on the controls it was last given, then the crew, doors, shots, pickups
  and the reactor. The host player's own `update` only reads their keys, runs their hacking panel
  and camera, and sets their avatar's controls. With no one screen to go by, a crewman holds fire
  unless he is within half a view of his target (115 by 70 units) instead of "on screen".
- **Crew and loot.** A crewman's target is the nearest boarder in sight (within the three seconds
  after a hit, the one who shot him counts as 40% nearer); shots, alarms and wrecks alert as before
  from wherever they happen. A shot remembers whose it was: the kill (and a breached reactor) is
  theirs. Landed credits drift to the nearest boarder in sight and go to whoever touches them; a
  medkit to the first hurt boarder in reach; a pod's goods and the quest item to whoever opens or
  takes them. Each avatar has its own tally, applied to its pilot when they leave (or die).
- **What the party does counts at once** (single player still applies it on leaving): a wrecked
  system goes into `ship.down` the same frame (so her guns fall silent or her shields are gone for
  good out in space); the bridge taken captures her then (`capture(pilot, ship, share)`: the prize
  split evenly among the boarders on their feet, rounded to 10 CR; the kill count, the bounty
  contract and the standing to the pilot who took it); a breached reactor sets her space countdown
  to the interior's plus 2.5 s, and everyone is told.
- **The rules chosen.**
  - *Grappled:* with a tube on her (a pilot cutting in or aboard) she flies as adrift.
  - *Her guns:* keep firing at pilots outside; they cannot target, and her shots cannot hit, a ship
    latched to her own hull. Everyone else hostile can: a boarder's ship is no longer sheltered
    while they are aboard (`latched`), unlike a docked one.
  - *She cannot be shot out from under a party:* with a raid aboard her hull holds at 1.
  - *Stranded:* a boarder whose latched ship is destroyed stays aboard (no respawn while
    `pilot.boarding` is set), is told, and the airlock then puts them in an escape pod:
    `respawnPilot(pilot, true)`, so their last dock (or the gate), a sound ship, a tenth of their
    credits and the cargo gone, their loot from aboard kept.
  - *Death aboard, or still aboard at zero:* that pilot's ship is destroyed where it is latched (or,
    stranded, they simply wait out the same recovery) and they respawn as from any death; the rest
    carry on. If she blows up with boarders aboard for any other reason they are lost with her.
  - *The prize:* nobody takes her helm while anyone is aboard; afterwards whoever asks first.
  - *Closing:* the last boarder off closes the interior (a breached ship then has at most the 9 s
    single player gives); boarding her again builds a new one from her state, as single player does.
  - *Leaving the session or the party's jump* takes a pilot off the deck.
- **Network.** New requests: `board` and `command` (a ship by `shipRef`: her id, or minus her place
  among the sector's wrecks) and `bd` (aboard: `use` at the airlock, a locker, a pod or the item;
  `hackOk` / `hackFail` with the lock). The host checks the pilot or the avatar is where it says,
  with room for the line. `PilotWire` carries each pilot's boarding phase, ship, flank and place
  along her keel, so every mirror shows the approach, the tube, who is aboard what and who is
  stranded. A guest coming aboard gets `b+` with the setup (seed, hull, damage, systems down, a
  derelict's item and log) and the state (locks, machines, lockers, pods, pickups, crew, avatars,
  the countdown) and builds `new Boarding(setup, { mirror: true })`: the deck is deterministic
  given the setup and the hull's voxel footprint, and a checksum of tiles and crew says so
  (`mismatch`). Then `b` events (a door unlocked, a locker or pod opened, a machine wrecked, a kill,
  pickups thrown and taken, the capture, a line or a sound for one boarder or all, who came and
  went) and an eighth part of each snapshot: the reactor's seconds, the alarm, the guest's own
  avatar (the last frame of controls applied and for how long, place, health, suit, stamina, kills,
  loot), the other boarders, the crewmen that changed (twice over, the far ones one snapshot in
  four, everyone every two seconds), the machines' health when it changes, and the shots fired.
  Up: `['f', seq, walk, flags, aim]` every frame instead of the ship's controls.
- **The mirror.** The guest's avatar walks at once on its own keys with the same collision code;
  each snapshot puts it at the host's place and walks the unacknowledged frames again, easing the
  difference in over 50 ms (more than 30 units at once). Its own shots fly at once and the host's
  copies of them are not drawn. Doors open and close locally from where everyone stands; pickups
  tumble locally from how they were thrown; the crew and the other boarders are drawn between
  samples 100 ms back, and shots wait that long too. The hacking panel runs on the guest's machine
  (its own sequence and clock); only how it came out is sent, and the host refuses it if the
  boarder is not at the lock or the bridge is not clear. Shots on a mirror only show.
- **While aboard** a guest is sent the ships in space one snapshot in four and no space shots.
- **The view.** Party list under the boarder's panel (names in colour, health, HACK or DOWN), then
  YOUR SHIP with her shield and hull, UNDER FIRE while she is hit, SHIP LOST - POD AT AIRLOCK when
  stranded; name tags over the other boarders; their dots on the deck map; the world's messages and
  chat on the boarder's feed; T and Esc work aboard in a session. In space: the tube from every
  latched ship, and `<NAME> IS ABOARD <SHIP>` over the boarded hull (`- SHIP UNDER FIRE`, flashing,
  or `IS STRANDED ABOARD`).

Checked by `npm run test:mp` (52 new checks in one world: one interior for two, latched and
grappled, space running, her turrets firing at the pilot outside and not at the latched ships,
silent once fire control is wrecked, the crew's choice of target, kill credit, credits and medkits,
a door hacked for all and refused from afar, the prize split, leaving, the helm, a breach with one
out and one lost, a latched ship shot at and shot away, the escape pod, a death aboard, the hull
floor, a pilot leaving the session aboard, and single player's interior still its own) and
`npm run test:net` (69 new checks over the 40 to 55 ms line with 5% loss: host and guest board one
frigate; the guest's mirror has the same deck, crew, doors and lockers; the guest walks, fights,
hacks doors and the bridge on their own screen; the prize split and the guest taking her helm; two
guests on a destroyer while the host fights outside and her turrets fire at the host; the breach,
one out and one lost; a raider hitting a latched ship, seen by the pilot outside and on the
boarder's HUD; stranded, looting, the escape pod; a death aboard; a wreck boarded from a mirror).
Measured there:
- a guest's own avatar runs 1.6 units (3.7 at most) ahead of the host's at a walk of 34 units a
  second; the host's word asks for corrections of about 3 units at most; at rest they agree;
- the crew are drawn 0.04 units on average (2 at worst) from where the host had them 100 ms before;
- aboard a destroyer with 9 crew, two boarders fighting and 23 ships outside: about 6 KB/s from the
  host to a guest aboard (all of it snapshots) and 1.4 KB/s from that guest to the host, against
  11.9 and 2.1 for a guest in a fight in space.
(`test:net` was already not the same run every time from its port section on; the new checks hold
across repeated runs.)

Not done in phase 5, for later:
- Not played in a browser: the party HUD, the name tags, the markers in space, chat and the Esc
  menu aboard were drawn headless to pictures and type-checked, not played.
- The deck map is each boarder's own (rooms a friend has walked are not revealed to the others).
- Boarders do not block each other or shots; they all enter on the same spot at the airlock.
- A guest's hacking panel is trusted for the keys (the host checks only place and the bridge).
- A boarder's tally of kills and loot reaches their HUD with the snapshot; a pod's goods only as
  the line on the feed.
- Seats, raids and strandings are not kept in a save: a session saved with a party aboard stores
  each boarder in their ship at her flank (a stranded one in a ship with no hull left).
- A big ship's interior with every crewman walking has not been measured (a dreadnought has 25).
- If a guest's deck does not match the host's (`mismatch`: only if their ship models differ) it is
  noted on the object, not shown or handled.
- A crewman's fire rule in a session (half a view from his target) is not the player's real view.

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
| Boarding | Space keeps running; up to four board the same ship and share her interior. See phase 5, as built. |
| Crewing a friend's warship | Enter alongside a friend's frigate or bigger: your ship is stowed aboard and you work a battery; Enter again launches. See phase 4, as built. |
| Taking command of a prize | Whoever asks first while alongside, once nobody is aboard her. |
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
   steer the new branching story. Built as the host's campaign, played by the party: party votes on
   replies, a ready check before decisive fights, full rewards for everyone (docs/coop-story.md).

## Testing

- Phase 1: the existing playthrough tests and saves keep passing; a scripted two-pilot run
  (`npm run test:mp`), and the single-player trace (`npm run trace:sp`) unchanged across the refactor.
  Run the trace before and after any later change to the simulation that should leave single player alone.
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
- Phase 6 (the co-op story) was decided and built: docs/coop-story.md.

# Planet flight, the bug fight and the hive: plan

The request: "I would like to be able to fly my ship on some of the planets, and we could add this to
the story. You have to fly down to the planet and attack giant flying alien bugs (in your ship). Then
land and enter a cave where you have to uncover something in the alien hive."

This is a plan only, and no game code changes with it. It is written against the code as it stands on
`cx-planet` (commit 3b7c83d). Each part names the file, class or function it hooks into, and reuses
existing code wherever that code already does most of the job.

The shape in one paragraph: a **surface** is a new kind of flight space, loaded the way a sector is
loaded (`World.loadSector`) but built from the planet. It is a bounded square of air over a
procedural, height-banded terrain, which a new `TerrainRenderer` ray-casts per pixel the way
`PlanetRenderer` does spheres. You get there by the planet landing's dive (`World.updateLanding`),
cut over by the existing `cutFade`. The bugs are ordinary `Ship`s with a `fauna` field and their own
brain, so damage, locks, missiles, pickups and the network snapshots all come for free. The hive is
a `Boarding` with a cave deck generator and bug crew, so co-op, mirrors, touch and gamepad on foot
come for free as well. The story adds one optional detour to chapter 4 on **LUMEN SHARD** (Azure
Spur), which Dr. Sena Locke calls in.

---

## 1. Flying on a planet

### 1.1 What a surface is

New file **`src/world/surface.ts`**:

```ts
export interface SurfaceDef {
  planet: string;          // PlanetDef.name it belongs to
  sector: number;          // the sector it hangs in
  seed: number;
  kind: PlanetKind;        // palette, weather, life (from the PlanetDef)
  atmo: number;            // sky / haze tint (PlanetDef.atmo, or DEF_ATMO in planetLand.ts)
  bounds: [number, number, number, number]; // flight box in world units, e.g. 5000..11400 square
  sites: { name: string; x: number; y: number; kind: 'hive' | 'pad' }[];
  spires?: { x: number; y: number; r: number; count: number }[]; // obstacles (rock fields)
  weather: 'clear' | 'haze' | 'storm' | 'spores' | 'ash' | 'snow';
}
export const SURFACES: SurfaceDef[] = [ /* LUMEN SHARD first; see section 4 */ ];
export class Surface { /* heightfield, band masks, tile textures; built once and cached */ }
```

A surface flies on the same ecliptic plane as space (ships at z = 0). The ground lies **below** the
plane (z between about -320 and -90), just as planets already hang below it. So none of the flight
code (`World.fly`, `control`, `think`, the maneuvers) has to learn about altitude. Terrain can never
reach the flight plane. Anything tall enough to fly into, such as crystal spires or rock stacks, is an
ordinary rock from `World.addRock` with the crystal models (`ROCK_CRYSTAL` in `models.ts`), placed
from `spires` the way `FieldDef` places asteroid fields. Collisions (`collideStatic`, `damageRock`)
and the network's rock wires are already done.

**How it loads.** The plan is a pseudo-sector rather than a bubble inside the real sector. `World`
gets `surface: Surface | null` and `enterSurface(def)` / `leaveSurface()` beside `loadSector`.
`enterSurface` clears stations, traffic, rocks and shots exactly as `loadSector` does. It keeps the
pilots, credits, cargo, story and fits, places the party in formation at the descent point, and
builds the surface's rocks and its fauna. The `Sector` it stands on is built from a synthetic
`SectorDef` with no planets, stations or nebula regions and a gate with `links: []`, placed outside
the bounds. `sectorAt` caches it under an index of 100 + the surface number. There are 17
`SECTORS[...]` reads (9 in world.ts, 2 in main.ts, 3 in menus.ts, 3 in quests.ts). Each needs a
`sectorDefOf(i)` helper or a guard. I chose this over a bubble at far-off coordinates because traffic
spawns (`traffic`, `spawnPirates`, `spawnMerchant`), warp targets and the nebula lookups would all
need guards there too, and the pseudo-sector also reuses the gate jump's "everyone arrives together"
machinery and its network wire (section 5).

**Bounds.** `edgeContact` and the barrier clamp read the constant `SECTOR`. They should read a World
field `bounds` (default `[0, 0, SECTOR, SECTOR]`; the surface sets its own). The message becomes "THE
STORM WALL TURNS YOU BACK". The sky barrier is drawn with `render/barrier.ts` tinted to the
atmosphere, or as a wall of cloud.

### 1.2 The descent (from orbit, through the atmosphere)

The descent reuses the landing's look. `World.beginDock` and `updateLanding` already fly a ship from
orbit down to a planet: line up (phase 1), the nose-down dive with re-entry flame particles and the
`'reentry'` sound (phase 2), then clamp.

- **Prompt.** A planet with a `SurfaceDef` gets a "DESCEND TO LUMEN SHARD" prompt when the host is over
  its disc (the same test as `distanceTo(name, 'planet') < 0`). It is built like `gatePrompt`, in
  `updatePrompts`. Only the host can take the party down, the same rule as `requestJump`: a guest is
  told "HOST TAKES THE PARTY DOWN". It also shows on the warp target list (`warpTargets`) as
  "LUMEN SHARD (SURFACE)".
- **Ports on planets with a surface (fixed 2026-11-28).** Every planet with a port also has a surface,
  and at first the orbit port's landing circle (0.45r) sat in the middle of the disc and took Enter
  first, while the warp to "X (PORT)" stopped inside it: players nearly always landed straight into the
  port's scene and never flew the planet. Now `World.descendsTo` decides: for the host (outside the
  flight sim) a planet with a surface is gone down to, anywhere over its disc, and its port is its main
  city on the surface (`buildCities`: `alias`, the same market seed, contracts settled through
  `portIs`). The nav list and the sector map read "X (SURFACE)" and stop at 0.6r (`planetTarget`);
  too fast over the disc, the host is told "SLOW DOWN TO DESCEND". A guest, who cannot lead the
  descent, still lands at the orbit port ("LAND ON X", "X (PORT)"), and is launched and taken down when
  the host descends. A planet with a port and no surface is landed on from orbit by everyone. The
  prompt words are `ui/landPrompt.ts`; `tools/planetfix/test.ts` checks it all.
- **Sequence.** Add `SurfaceSeq` on `Pilot` (phase, t, dur, the same shape as the jump state). Phases 1
  and 2 call the body of `updateLanding` (factor it out as `flyDive(p, d, k)`), so the dive, the
  shrinking `size`, the pitch and the flame sheath are the same code. At k of about 0.75 of the dive
  the screen whites out to the haze colour (main.ts `cutFade`, tinted), `enterSurface` runs, and the
  ship comes out of the cloud deck: `rig` zoom starts far out and eases in, the clouds part, and the
  ground fades up out of the haze. The whole party plays the same sequence at once, with the same
  call-out as `startJump`.
- **Leaving.** "CLIMB TO ORBIT" is offered anywhere on the surface once no bug is within about 900 units
  (so you cannot escape a fight with one key), plus an automatic climb at the storm wall if the host
  holds into it for 2 s. The climb reverses the lift-off (`updateLanding` phase -1: nose-high, flame
  sheath). Then `leaveSurface` calls `loadSector(def.sector, false)` and places the party just off the
  planet's disc, flying outward.
- **Death on a surface.** `respawnPilot` puts the pilot back in orbit (in the parent sector) the usual
  way. In single player that means leaving the surface. In a session, a guest who dies respawns at the
  descent point on the surface, because the World holds only one space.
- **Saves.** `saveState` records the parent sector and the planet's orbit, never the surface, so a load
  puts you in orbit and the story beat replays (beats already replay on load: `Story.resume`).

### 1.3 Drawing the ground: `src/render/terrain.ts`

`TerrainRenderer` stands in for `Backdrop`, `SunFx` (disc only), `PlanetRenderer` and `NebulaGas` in
main.ts's frame when `world.surface` is set. It is the same slot as `sectorGfx(i)`: give it a
`surfaceGfx(i)` cache alongside it.

- **Ground: a scrolling tiled terrain layer in height bands.** The heightfield is `Noise2D` (core/noise.ts)
  fBm over the bounds, quantized into **4 to 5 flat bands** (lowland, mid, high, peak; an ocean or lava
  sea is band 0). Each band is a horizontal plane at its own z. Per pixel, intersect the camera ray
  (`Camera` gives the ray for the ortho/perspective blend, as `PlanetRenderer` uses it) with the band
  planes from the top down. The first plane whose band mask is set at the hit (x, y) wins. Cliffs fall
  out where a ray passes a higher plane's edge and hits a lower one; colour them with the band's
  darker "wall" ramp for a terraced pixel-art look. That is at most 5 plane tests and one texture fetch
  per pixel, with no ray march.
- **Textures.** Per band there is a 256×256 tiling texture baked once per surface from noise through a
  palette by planet kind. Take the colours from `planetLand.ts` (`DEF_ATMO`, the ground and haze
  colours its `paintLand` uses) and from `planets.ts`'s kind palettes, so the surface matches the
  port's landscape and the globe seen from orbit. Light is flat bands (the planets.ts rule: no
  dithering on the lighting), using the sector's `sun.travel`.
- **Depth and shadows.** Write `fb.depth` (ids = 0), so the sprite stacks depth-test against the ground.
  Ships cast their shadow on it through `fb.shadow` (StackRenderer already fills it), and a
  ship's shadow on the ground is what reads its height. `outlinePass` works unchanged.
- **Haze and fog.** Blend toward the `atmo` haze by camera depth. This matters in third-person, which
  looks out to a horizon.
- **Sky.** Where no plane is hit (third-person, first-person), draw a vertical gradient of the
  atmosphere (`atmo` to a darker zenith) with the sun disc from `SunFx.drawBody`. A world without air
  (`atmo < 0`, e.g. VELLARA B) keeps the normal `Backdrop` starfield above a black horizon.
- **Clouds as parallax.** Two dithered cloud planes: a low one between the ground and the ships (z ≈ -60,
  which bugs can hide in) and a high thin one above (z ≈ +220, drawn at low density and faded out in
  top-down so it never hides the ship). Each is a scrolling tiled noise mask with a wind drift, drawn
  with the `BAYER4` ordered dither. The clouds go after the stacks for the high layer and before them
  for the low one, so ships pass between them. Weather adds particles (rain streaks, spores, ash, snow)
  through the existing `Particles`, near the camera only.
- **Minimap.** `buildSectorImage` gets a surface version: a band-coloured chart of the heightfield with
  the sites marked.

### 1.4 Camera and controls

They are unchanged. `CameraRig` presets (top-down, isometric, third, first) follow the ship as they
do in space. Only `maxDepth` in main.ts (12000/7000) is cut to the bounds' diagonal, and the
background camera rule (`backgroundK`) is reused for the sky gradient. The flight controls
(`World.control`, the touch stick in `core/touch.ts`, the gamepad in `core/gamepad.ts`), the
maneuvers, boost, missiles and specials all carry over. Warp (`startWarp`) is blocked on a surface
("TOO MUCH AIR") via `warpBlock`, and the gate prompt never appears.

---

## 2. The bug fight

### 2.1 Bugs are ships

Bugs are `Ship`s made by `makeShip` with a new field `fauna: BugKind | null`. Their role is a new
`ROLE_FAUNA`, treated as hostile to everyone. That brings bolts (`updateBolts`), damage
(`World.damage`), locks (`lockCandidate`), missiles, health bars, `kill`, pickups (`dropPickup`) and
the network's `shipWire` / `mirrorShip` for nothing. Their behaviour lives in a new
**`src/game/bugs.ts`** (a `BUGS` table of numbers, like `SPECIALS`, plus `thinkBug(world, s, dt)`),
called from `World.think` when `s.fauna` is set.

Guards are needed where a ship is assumed to have a race and a crew. Each one is small, but the list
is long: `hostile` / `angryAt` (always hostile, no standing), `adjustStanding` on a kill (none),
`boardable` / `commandable` / `crewable` (never), the NPC specials in `specials.ts` (none), `cool` /
`tooStrong` / fleeing (bugs never flee, except the broodmother at the end of a phase), `traffic`
counts, `startVisit` (never), comms lines and `say`, and capture or surrender in `kill` (none).
`hostile` gets a `ROLE_FAUNA` early-out. The `race` field is set to a placeholder for palette lookups
only.

### 2.2 The kinds

| Bug | Size | Behaviour | Attack |
| --- | --- | --- | --- |
| **Skitter** (gnat swarm) | ~16 texels, fighter-sized, small | boids: separation, alignment and cohesion round a swarm centre that drifts toward the nearest pilot; 8 to 14 per swarm | **bite**: contact damage on overlap (capsule test as in `collide`), 0.6 s cooldown each, ignores the first 30% of shields |
| **Spitter** | ~30 texels | holds 350 to 550 out, strafes, keeps the low cloud between itself and you when it can | **acid glob**: a slow bolt (new bolt kind) that arcs (drawn z bump), splashes in a small radius, and leaves *corrosion*, a hull damage-over-time that shields do not stop for 4 s |
| **Lancer** (diver) | ~40 texels | circles high (drawn at z +140, small and see-through below the high cloud); its **shadow** on the ground marks where it will strike, then it telegraphs (screech plus wing flare, 0.8 s) | **dive**: a straight ram through the flight plane, heavy damage. The maneuvers' i-frames (barrel roll, fast 180 in `maneuvers.ts`) dodge it, which is what makes them useful here |
| **Broodmother** (boss) | ~140 texels, cruiser-sized | three phases at 100/66/33% hull. Her weak points are **gland sacs**, built as `Mount`s with an acid "weapon" so `updateMounts`/`fireMount` aim and fire them. She launches skitters through `carrierWing`/`launchDrone`. Between phases she shrieks (camera shake), dives into the low cloud and comes out elsewhere | acid volleys from the sacs, skitter waves, a lancer-style dive in phase 3. Bursting each sac stuns her briefly and takes a chunk off her hull |

Skitters take most of the air. Spitters and lancers make the fight more than a turning contest.
Swarms sit **at the hive's mouth and in roaming packs**, so there is always something in the sky but
it thickens near the site.

### 2.3 How they are drawn

They are drawn as voxel sprite stacks, the same pipeline the ships use.

- **New Blender generators** in `tools/models/bugs/` alongside `tools/models/ships/`: `skitter.py`,
  `spitter.py`, `lancer.py`, `broodmother.py`, built with the same `geometry.py` helpers (shared or
  copied), and a `build.py` that writes GLBs to `tools/models/out/`. Each takes a **wing pose** (up,
  mid, down) and writes three GLBs per bug.
- **`tools/voxelize.mjs`** gets a bug list (`id -> texel length`) next to `LENGTH`, writing
  `public/models/bug_<kind>_<pose>.json`, with an emissive palette entry for eyes, acid sacs and
  glowing veins. `shipModels.voxelModel(id)` loads them like any hull.
- **Animation**: the wings flap by swapping `inst.model` between the three pose models each frame. It is
  cheap because the models are cached and splat counts are equal. Lancers fold their wings to a fourth
  pose for the dive. The broodmother's sacs swell (instance scale) before they fire.
- Fallback (and for gallery speed): a code-painted `StackCanvas` skitter in `models.ts`, like the
  rocks, so phase 2 is not blocked on Blender.
- Kills: instead of `explode`'s fireball, a burst of chitin `debris` and acid-green `sparks` with a
  splat decal on the ground (a short-lived dark blot in the terrain pass).

### 2.4 Damage, rewards, difficulty

- **Numbers** go in `BUGS` (hp, speed, turn, bite, acid, dive) and are scaled by a **difficulty term**:
  `0.8 + 0.25 * sector.threat`, multiplied by the party size (as `BoardingSetup.party` does for crews:
  more bugs and a little tougher, never more hp per bug than 1.5×).
- **Rewards**: each kill pays a bounty through `dropPickup` credits (skitter 15, spitter 60, lancer 90,
  broodmother 1500, split among the party the way the boarding prize money is). Chitin and acid drops
  can be a new cargo good **XENO RESIN** (sold best at research stations). See the open questions.
- **Spawning** uses `spawnStoryShips('swarm' | 'brood')` while a story beat runs (section 4), otherwise
  the surface's own ambient spawner (a `traffic`-like budget: at most 24 skitters alive, packs
  respawning out of sight). The cap is also the network and phone budget (section 5).

---

## 3. Landing and the hive cave

### 3.1 Landing at the site

The hive site is a clearing at the cave mouth (a `SurfaceDef.sites` entry, a band-0 basin with a
resin crust). Over it, once no bug is within 600 units, the prompt reads "LAND AT THE HIVE". It is
built like `beginBoard` and runs on the same `BoardSeq` machinery: a short autopilot flare-down
(`flyDive` with a short `dur`, size shrinking to `LAND_SIZE`), then the pilot is on foot. While
someone is on foot their ship sits at the site and is **untargetable**: `thinkBug` skips a ship
whose pilot is in the hive. (A boarder's ship in space can still be shot today, see `World.latched`,
so this is a deliberate difference.) The flight space keeps running for anyone still
flying.

### 3.2 The hive is a Boarding

`Boarding` already does everything an on-foot raid needs: a tile deck with path finding (`findPath`),
enemies that see, alert, chase and shoot (`updateCrew`), doors, pickups, medkits, a quest item
(`setup.item`, `result.item`), co-op shared interiors and mirrors (`step`, `control`, `mirrorSnap`),
touch and gamepad on foot, and the derelicts' dark-with-a-helmet-lamp look. The hive reuses all of
that.

- **`BoardingSetup.hive?: { kind: PlanetKind; item: string; brood: boolean }`.** When it is set, the
  constructor calls a new **`generateHive(seed, party, kind)`** in a new `src/game/hiveDeck.ts`
  instead of `generateDeck`, and `paintHive` instead of `paintDeck`. It returns the same `Deck`
  interface, so `Boarding` needs no change to its walking, collision, line of sight or path code.
- **Cave layout.** A cellular-automata cave (fill, 4 to 5 smoothing passes, flood-fill, keep the biggest
  region) on a grid about the size of a cruiser deck (`HULL_LEN`-like: about 60×40 tiles). The
  chambers are flood regions that become `Room`s with new kinds: `K_MOUTH` (the entrance, standing in
  for `K_AIRLOCK`), `K_TUNNEL` (corridor), `K_NEST` (egg chambers), `K_LARDER` (cocoons, the loot), and
  `K_HEART` (the deepest chamber: the relic and, if `brood`, a hive queen on foot). The heart is placed
  by **path distance** from the mouth, the same way the bridge sits at the far end of the keel. The
  generator keeps `generateDeck`'s "try sub-seeds until every check passes" loop (connected,
  item reachable, the heart deepest).
- **Resin walls instead of locked doors.** `DoorSpot`s at chamber necks become **resin membranes**:
  closed doors with hp that you shoot or burn through, in place of the hacking panel (`startHack` is not
  offered; `hitMachine`-style damage opens them). One or two of them are *sealed* and open only when the
  nest chamber behind them is cleared, which gives the cave its keys and locks.
- **Eggs and growths.** The `machines` slots become **egg clutches** (wreckable like a system machine:
  `hitMachine`, `fxWreck`). An egg near an avatar hatches a skitterling after a wobble telegraph.
  Destroying every clutch in a nest stops it spawning and unseals its membrane. **Glowing growths** use
  the derelicts' `lamps` list. Their emissive caps (the bioluminescent fungus and crystal veins painted
  in `paintHive`) are the only light besides the helmet lamp, through the derelict draw path. Lockers
  become **cocoons** (credits, medkits, sometimes a dead Combine surveyor's kit; section 4).
- **Art (`boardingArt.ts`).** `paintHive` does an organic floor (resin and chitin ramp by planet kind,
  e.g. LUMEN SHARD is violet resin over crystal) and wall caps of uneven height (`WALL_Z` ±3 by noise)
  instead of straight plating. The `STYLES` slot for the hive is a new style with motif `'hive'`. On
  foot the **bug enemies** need a `buildBugSet`, analogous to `buildFigureSet`: low six-legged crawl
  frames (`WALK_FRAMES` of them), a rear-up attack pose and a dead pose, painted in code at
  `FIG_SCALE`.
- **Bug enemies on foot.** `Crew` gets bug types beside 0 guard, 1 heavy, 2 officer:
  - **crawler**: rushes and **bites** (a melee state: close in, a 0.4 s wind-up with `fxWindUp`, a lunge);
  - **spitter**: keeps cover (the `cover` grid already exists) and lobs acid (`spawnBolt`, slow, with a
    puddle that hurts for 3 s);
  - **guardian** (heavy): armoured front, so shoot it from behind or the side; it charges.
  Bugs never surrender (`bridgeCrew`/hands-up does not apply) and they track by **sound** as well as
  sight (`alert` with a bigger radius on gunfire), so stealth matters a little.
- **Uncover something.** The relic in `K_HEART` is the derelicts' quest item (`itemCell`,
  `fxItem`, `result.item`), with one change: it is **embedded in resin**. Using it starts a 6 s "cut it
  free" hold (the hack panel's progress UI reused, `updateHack`, without the minigame), during which
  the queen and the walls wake and crawlers pour in from the nests. That is the climax: hold the
  chamber with your friends. What the relic is depends on the story (section 4).

### 3.3 Leaving

Walk back to the mouth (`K_MOUTH`, the airlock's role: `use` there leaves). Leaving with the relic
first asks "LEAVE NOW?", as the airlock does when it is time to go (commit c781896). The avatar is back
in the ship at the site, and the flare-up reuses the lift-off. `endBoarding` (or a sibling
`endHive`) reads `BoardingResult`: `item`, `kills` and `loot` pay out, and `died` sends the pilot back
to orbit with the relic lost (section 4's fail route). Flying out of the atmosphere is the normal
"CLIMB TO ORBIT".

---

## 4. The story

### 4.1 Where it fits

The story data is the `BEATS` graph in `src/game/story.ts`. Chapter 4, **THE DISCOVERY**, runs
`archivist` (Dr. Sena Locke at Research Station Helix) → `graxis_run` → `cache_found` or `cache_lost`
→ chapter 5's `offer` (Halvarn of the Brightline Combine). The cache is pre-collapse and is "a
monopoly on jump drives for a century". AZURE SPUR opens at stage 6 (`unlockBeat: 6`), which is
exactly when chapter 4 starts. Its uninhabited **LUMEN SHARD** (`kind: 'crystal'`, violet `atmo
0xb8a0ff`, no port) is the natural place, and Locke's own people (Kaelos) run THALASSA's research port
in the same sector.

**The planet: LUMEN SHARD.** Its weather is `'spores'` (glittering crystal dust), with violet resin over
blue-white crystal and spires rising from the high bands. MIREBLOOM (toxic, CINDER VEIL) and VERIDIA
SUMP (toxic, THE MAW) are good later hives for side jobs (phase 5), but their gates open too late for
chapter 4.

### 4.2 What "uncover something" means for the plot

**Corwin's recorder and the Combine's lost survey.** Locke's decoding found a second ping from Corwin's
ship, from LUMEN SHARD, three days before Graxis. Corwin went down there first, because the cache's
coordinates were carved into a pre-collapse **beacon** on the Shard that the hive has grown around
(the bugs feed on its glow). He left his flight recorder in the resin. The Combine sent a survey team
down after him. The bugs got them, but their **kill order for Corwin** is still on the dead team
leader, in a cocoon in the heart chamber.

What Razz cuts free is **the recorder, with the Combine's order** (story item `'CORWIN'S RECORDER'`).
It gives proof that Halvarn's Combine killed Corwin. That is flag `hive:proof`, which chapter 5
already has room to use: Halvarn's `offer` lines can react to it ("You've been digging in places that
bite, Razz."), it can open a new reply in `offer_terms` (blackmail or exposure), and the endings'
epilogues can say the order went public. It also explains *how* Corwin found Graxis, a loose end in
the current lines.

### 4.3 The beats

They go between `cache_found`/`cache_lost` and `offer`. They are **optional** and stay out of the
critical path:

1. **`hive_call`** (talk, contact `locke`, chapter 4, stage 7). "Before you go. Corwin pinged my array
   twice. The first ping came from LUMEN SHARD, from *the ground*." Replies: **"I'LL GO DOWN."**
   (`go: 'hive_descent'`) / **"WHAT'S DOWN THERE?"** (Locke: a Kaelos survey lost a drone there to
   "something with wings") / **"NOT NOW."** (`go: 'offer'`, sets `hive:skipped`).
   A reply's `go` already routes a talk beat (`Choice.go`).
2. **`hive_descent`** (contact `locke`). "Clear the sky over the hive". `trigger: 'pirates'`, `spawn:
   'swarm'`, with `amount` the broodmother (1, via the kill tag `'brood'`). This reuses the
   `pirates` trigger and `onKill(tag)` unchanged. `spawnStoryShips` returns `false` until the host is on
   LUMEN SHARD's surface, the existing "not in the sector they fly in" retry. `failOnDeath: true`
   goes to `fail: 'hive_lost'`.
3. **`hive_cave`** (contact `locke`). "Find what Corwin left". New `trigger: 'hive'` with `target: 'LUMEN
   SHARD'`. `Story.onEvent` gains `'uncovered'` (resolve ok) and `'lost'` reuse (died or left without
   the relic: fail). The world sends them from `endBoarding` when the hive's `result.item` is set or
   not. `next: 'hive_found'`, `fail: 'hive_lost'`.
4. **`hive_found`** (talk, `locke`, then `mara` for one line). It plays the recorder: Corwin's own voice,
   and the order with Halvarn's seal. Sets `hive:proof`. `next: 'offer'`.
5. **`hive_lost`** (talk, `locke`): "The hive took it back. Get out of there, Razz." Sets `hive:fail`.
   `next: 'offer'`.

Since `Story.resolve` pays `250 * chapter` per beat, that gives 1000 CR per done beat in chapter 4,
plus the bug bounties and the hive loot. Option for the user: a unique reward from the relic, such as a
"BEACON SHARD" special charge or a resin-coated hull finish (`metal.ts` finishes exist).

**Code the story needs.** `Trigger` gets `'hive'`. `Spawn` gets `'swarm' | 'brood'`. A beat gets an
optional `sector` (or a lookup of the target's sector), because `objectivePos` assumes the story lives
in ORIGIN REACH ("head for the gate home"). With `sector: 2` it points at the gate to AZURE SPUR, then
the planet, then the hive site while on the surface. `distanceTo(name, 'planet')` needs to look in the
right sector. The journal (`ui/journal.ts`) and the HUD objective text work off `objective` unchanged.
`tools/story/routes.ts` walks every route automatically. It needs to know how to settle `'hive'`
(`settle('ok' | 'fail')`) and that `'swarm'` ships exist.

**Who calls Razz.** Dr. Sena Locke throughout (the archivist, already chapter 4's voice), Mara for one
line when the recorder plays, and Halvarn's reaction in chapter 5.

---

## 5. Multiplayer and mobile

### 5.1 The party flies down together (host authority)

- The descent is a party move like the gate jump. `startJump` takes everyone, and the host's
  `sectorWire` tells mirrors which sector (`mirrorSector`: `if (w.i !== this.sectorIndex)
  this.loadSector(...)`). Extend `SectorWire` with the surface index, so a mirror calls `enterSurface`
  the same way. Pilots docked in port when the host descends are handled as the jump handles them
  (tools/mp/net.ts phase 3 already tests "one guest in port and one flying, everyone arrives
  together"). The host's dive plays on every mirror, as `mirrorDock` plays docking.
- Bugs are host-simulated ships, so they arrive on guests as ordinary `ShipWire`s with one extra field
  (fauna kind and wing pose phase). Acid globs go through `mirrorBolt` with a kind. Corrosion travels
  in `shipState`. The broodmother's sacs are mounts, already mirrored (`mirrorMount`).
- **The shared hive** is exactly the co-op boarding: the first pilot to land creates the interior with
  `new Boarding(setup, { shared: true })` (stored on the `Surface`, as `Ship.raid` is for a ship). Each
  pilot who lands joins it (`join`), and the host's `updateRaids` steps it whoever is aboard. Guests
  build the mirror from the same setup (the cave comes out identical from the seed) and get
  `mirrorState`, events and snapshots. `party` sizes the brood. The relic credit goes to the host's
  story (the story follows pilot 0) and the loot is split as the prize money is.
- What has to be added: the surface index in `SectorWire`, the fauna fields in `ShipWire`, the shared
  hive's lookup (`mirrorBoard` today finds a ship by ref; the hive needs a surface ref), and the
  descend/climb requests from guests (refused politely, as `requestJump` refuses).

### 5.2 Touch and gamepad

- Flight is unchanged (`core/touch.ts` stick, aim and fire, the BOOST/SPECIAL/MISSILE column, gestures
  to maneuvers, `core/gamepad.ts`). The new prompts (DESCEND, LAND, CLIMB) are the existing prompt
  button (A on a pad, the prompt key on keys). Dodging a lancer's dive is a swipe gesture, which
  already maps to the maneuvers.
- On foot it is the boarding's controls: left stick walks, the right side aims and fires, USE (where E
  was). Cutting the relic free is a held USE with the progress ring, already how hacking reads on
  touch.
- The touch HUD (`ui/touchHud.ts`) needs nothing new except a boss bar layout that does not collide with
  the right-thumb zone.

### 5.3 Phones

- The terrain pass is cheap by construction: at most 5 plane tests and one tile fetch per pixel at the
  internal resolution, with no per-pixel noise at runtime (all baked into the band masks and tiles at
  `enterSurface`). Budget 2 ms on a mid phone. The cloud planes are a mask lookup and a dither test.
- The sprite budget: the 24-skitter cap, three wing-pose models per bug at small texel counts (16 to 40),
  and the broodmother at about 140 texels (a cruiser-sized splat load). On low tiers the
  `particles.count` guards (already used: `< 8000`) drop the weather density.
- Memory: the surface's baked textures (5 × 256² × 4 B ≈ 1.3 MB plus masks) are dropped on
  `leaveSurface`, and the parent sector is rebuilt on return, like any jump.
- Measure it: a `tools/gallery/surface.ts` frame-time run like `tools/models/stations/frametime.ts`,
  plus the adaptive-resolution path in `docs/mobile-plan.md` if it exists by then.

---

## 6. Phases

Each phase ships on its own, behind the previous one, and adds its own checks. The scripts follow
package.json's pattern (`rolldown ... --platform node && node ...`).

### Phase 1: flying on a planet (L, about 1,800 lines)
Includes `surface.ts`, `render/terrain.ts`, `World.enterSurface/leaveSurface`, the `bounds` field,
the descent and climb sequences (`flyDive` factored out of `updateLanding`), the main.ts
`surfaceGfx` branch, spire rocks, the minimap, the save rule, and the mirrors following.
LUMEN SHARD only, and no bugs yet: you can fly down, sightsee and climb out.
- `gallery:surface`: each planet kind's terrain × the four camera views × weather, plus a descent
  strip (frames of the dive into the cloud deck).
- `test:surface`: a headless World descends, flies to the bounds and is turned back, climbs out,
  saves on the surface and loads in orbit; warp and the gate are blocked.
- tools/mp/net.ts: the host descends with a guest flying and one in port, and everyone arrives; the
  same for the climb.
- Risks: the 17 `SECTORS[...]` reads and anything else that assumes a real sector (the gate,
  `this.sector.planets`, `nebDensity`), which is the main reason this is L. The look of the bands from
  third-person (the horizon) may need iteration.

### Phase 2: the bug fight (L, about 1,500 lines plus models)
Includes `bugs.ts` (`BUGS`, `thinkBug`, boids, bite, acid, dive, the broodmother's phases),
`ROLE_FAUNA` and its guards, the acid bolt and corrosion, the Blender generators and voxelize
entries, the wing-pose swaps, the kill effects, bounties, the ambient spawner, and `ShipWire` fauna
fields.
- `gallery:bugs`: turntables of each bug at each wing pose (from the GLB → voxel JSON), a swarm over
  terrain, and the broodmother's three phases.
- `test:bugs`: a swarm finds the pilot and bites through shields; a spitter keeps its range; a lancer's
  shadow comes before its dive and a barrel roll dodges it; the broodmother changes phase at 66/33%
  and her skitters spawn; bounties pay and split; difficulty scales with party and threat; nothing
  ever surrenders, is boarded or changes standing.
- `test:aggro` must still pass, since it covers the `hostile`/`angryAt` changes.
- Risks: the guard list in section 2.1 (a missed one shows up as a bug talking on comms or a bug you
  can board). The network bytes with 24 skitters, which tools/mp/net.ts measures. Boids at 20 Hz
  snapshots may jitter on guests, so they may need the mirrors' smoothing tuned.

### Phase 3: the hive (M-L, about 1,600 lines)
Includes `hiveDeck.ts` (`generateHive`, `paintHive`), `BoardingSetup.hive`, the bug crew types and
`buildBugSet`, resin membranes, egg clutches and hatching, cocoons, growth lamps, the relic and its
cut-free hold, the landing site and `LAND` prompt, the shared hive on the `Surface`, and the mirrors.
- `gallery:hive`: like `gallery:boarding`: the mouth, a nest, the larder and the heart, by helmet lamp
  and growth glow, on a few seeds and two planet kinds.
- `test:hive`: 200 seeds each give a connected cave with the relic reachable and the heart deepest,
  membranes on necks, sealed ones opening when their nest is cleared, and eggs hatching only near an
  avatar. `tools/mp/boardbot.ts` walks a host and a guest from the mouth to the relic in a shared hive
  and back out (the bot works on any interior via `any`).
- Risks: `Boarding` is 3,500 lines of ship-specific assumptions (the bridge, systems, the reactor
  overload, `capture`). The hive path must turn these off cleanly rather than fork the file.

### Phase 4: the story (S-M, about 400 lines)
Includes the five beats, the `'hive'` trigger, the `'uncovered'` event, the `swarm`/`brood` spawns, the
beat `sector`, `objectivePos` and `distanceTo` across sectors, `hive:proof` echoes in chapter 5 lines
and epilogues, and the journal records.
- `test:story`: `routes.ts` covers the new routes (skip, done, failed in the air, failed in the
  hive) and still finds no dead ends or loops, at most three replies, and lines that fit the comms box.
  `tools/story/world.ts` gets a real World running `hive_descent` (no spawn until on the surface) and
  `hive_cave` (the relic resolves it, death fails it).
- Risks: low. The graph is data, and the route walker catches mistakes.

### Phase 5 (optional): more hives and polish (M)
Includes bar jobs for bug hunts on MIREBLOOM and VERIDIA SUMP (`quests.ts` job kinds, `spawnJob`),
more `SURFACES`, the XENO RESIN good, ground units (a few spitter nests on the ground you strafe), and
the phone frame-time pass. Tests: the quests' existing headless checks, `test:touch`-style checks for
any new HUD.

### Open questions for the user
1. Story placement: should the hive be **optional** (as planned) or a **required** step of chapter 4?
   Is the reveal ("Corwin's recorder with the Combine's kill order") the right "something", or would
   you rather it be the pre-collapse beacon itself (a bigger lore turn about where jump drives came
   from)?
2. Planet: is **LUMEN SHARD** (violet crystal world, AZURE SPUR) the right choice, or would you prefer
   a swampier bug world such as MIREBLOOM? That one would mean moving the beat to chapter 5 or opening
   CINDER VEIL earlier.
3. Can you fly over **every** planet eventually (a generic surface per kind), or only story and job
   planets? Gas giants would need a "cloud sea" variant with no ground.
4. Rewards: a new trade good (XENO RESIN), a unique special or finish from the relic, or credits only?
5. Bug models: Blender generators (richer, slower to make) or code-painted stacks (faster, simpler),
   or Blender for the broodmother only?
6. Dying in the hive: the plan sends you to orbit and fails the beat. Is a no-retry failure right
   here, matching the story's rule, or should the hive allow another try?

## Decisions (from the user, 22 November)
1. The hive is an **optional** chapter 4 detour; what Razz uncovers is **Corwin's recorder with the
   Combine's kill order** (`hive:proof`).
2. The planet is **LUMEN SHARD** (AZURE SPUR).
3. To start with, only **story and job planets, and the inhabited ones (below)**, are flyable; every planet
   (gas giants as cloud seas) can come later.
4. Rewards: **credits plus a new XENO RESIN trade good**.
5. Bug models: **Blender generators** (tools/models, voxelized like the ships and stations).
6. Dying in the hive: **a retry**: Razz wakes in orbit and can fly down again (the beat does not fail).
7. **New: cities.** The user: "I would like to have some planets have more than one city, I want to have a
   good reason to fly ON the planet." Inhabited planets get two to four cities on their surface, each a
   port of its own (its own market prices, contracts, standing, services), so flying down and between
   them is worth it: trade runs city to city, surface-only contracts (deliveries, escorts, patrols over
   the surface), and the planet's main port is one of them. Phase 1 builds the surface flight with these
   cities; LUMEN SHARD (no cities, the bugs) follows in phase 2.


## Progress (phase 2: the bug fight)

Phase 2 is done (23 November). What was built:
- src/game/bugs.ts: BUGS, bugsScale (difficulty x threat x party, hull capped at 1.5x), the brains (skitter boids
  and bites, spitter range and acid, lancer mark / flare / dive, broodmother phases, sacs, waves, charge), acid
  globs (Bolt.k 7) and corrosion, kill effects and splats, bounties split among the party, XENO RESIN drops, the
  ambient spawner over a hive (SurfaceDef.hive), stand-in models (used only if the voxel files are missing).
- World hooks and guards (hostile, think, canHit, damage, kill, boardable, commandable, capture, shipFx, bolts,
  loadSector, story spawns 'swarm' / 'brood'); ShipWire kind field, SF_FAUNA snapshot word, PROTOCOL 21;
  G_RESIN in economy.ts; terrain splats; sfx screech / spit / splat / squish; main.ts loads and draws them.

- Models: tools/models/bugs (parts.py on the ships' kit; skitter, spitter, lancer, broodmother, sac; build.py
  writes bug_<kind>_<pose>.glb and each bug's shared bounds), voxelize.mjs BUG_LENGTH entries, public/models/bug_*.json.
- npm run test:bugs; npm run gallery:bugs (pictures in gallery/bugs/). Old tests adjusted for the bugs and the
  seventh good (test:surface, test:mp pilots, test:net's hold clamp).

Departures from the plan: the broodmother's sacs are their own instances (bugs.ts Sac), not Mounts, so a burst
one can be taken away and the turret code never has to know about acid; bounties are paid straight to the party
(split like prize money) rather than as credit pickups; the spitter does not hide in a low cloud (it holds its
range and strafes); there is no camera shake on her shriek.

Next (phase 3): the hive cave (section 3). The story spawns 'swarm' and 'brood' are ready for phase 4's beats.

## Progress (phase 3: the hive)

Built (23 November), all in this worktree:
- src/game/hiveDeck.ts: generateHive (chambers on a tree of tunnels from the mouth, CA roughening, membranes in
  necks, a sealed one into the heart (and sometimes a larder) held by a nest, clutches, cocoons, spires, growths,
  the brood with eggs and the heart's burrowers; sub-seeds until every check passes), paintHive (uneven rock,
  resin, crystal veins, daylight at the mouth), hiveCapZ.
- src/game/hiveArt.ts: buildBugSet (crawler, spitter, guardian, queen: crawl cycle, rear-up, dead), membranes and
  their rims, clutches, cocoons, the relic in resin, growths; hivePalette per planet kind.
- src/game/boarding.ts: BoardingSetup.hive; the ship parts off (all systems down, no console, no dock); bug AI
  (bite, charge, acid globs and puddles, guardian front armour, sound carries 1.5x), ST_EGG eggs and burrowers,
  hatching near a boarder, membranes shot through, seals withering when the nest is cleared, the relic's held
  6 s cut that wakes the heart, bounties and resin; HUD, room cards, the cave's lighting; mirrors (wire, snapshot,
  events 'hw' 'hh' 'hm' 'hc' 'hx').
- World: LAND AT THE HIVE prompt (no bug within 600), beginHive / updateHiveSeq / enterHive / endHive, the shared
  hive (World.hiveRaid), relic pay and hiveRelics, onHiveRelic hook for phase 4; pilot wire carries the phase;
  guest request 'hive'; PROTOCOL 22. main.ts prompt and key. bugs.ts skips pilots in the hive.
- npm run test:hive, npm run gallery:hive (gallery/hive, gallery/hive-iso); tools/mp/boardbot.ts works a hive.

Done: every listed test prints OK (test:net with NET_SEEDS=6 too), tsc and the build pass; pictures in gallery/hive and gallery/hive-iso.

Departures: the shared hive lives on World.hiveRaid, not on the Surface (Surfaces are cached across visits); in a
session a pilot who dies in the hive comes to in their ship at the mouth (the party shares one sky, so only single
player wakes in orbit); the relic pays its carrier 1200 CR and the story hook (onHiveRelic) follows the host; the
relic is called RELIC until phase 4 names it; bugs on foot are code-painted (hiveArt.ts), not Blender models; a
sealed membrane withers by itself when its nest is cleared (it is not then shot through); burrowers wake one by
one from the heart's walls rather than pouring in from the nests.

## Progress (phase 4: the story)

Built (23 November), all in this worktree; every listed test prints OK (test:net with NET_SEEDS=6 too), tsc and the build pass.
- src/game/story.ts: the detour between cache_found / cache_lost and offer: hive_call (Locke: Corwin's first ping
  came from the ground on LUMEN SHARD; I'LL GO DOWN / WHAT'S DOWN THERE? / NOT NOW, which sets hive:skipped),
  hive_wings (the Kaelos drone's last frame; go down or not now), hive_descent (pirates, spawn 'brood', amount 1,
  sector 2, failOnDeath), hive_cave (trigger 'hive', target LUMEN SHARD, sector 2, failOnDeath: shot down over the
  hive fails it, dying on foot does not), hive_found (Locke plays the recorder and reads the order under Halvarn's
  seal; sets hive:proof), hive_mara (Mara, one beat), hive_lost (sets hive:fail). Trigger 'hive', Beat.sector,
  Beat.proof (an ending's epilogue adds it with hive:proof), onEvent('uncovered') (flags recorder and hive:proof;
  the 'hive' beat, or hive_descent if Razz slipped past the broodmother, resolves once the channel is closed; a
  find off the detour goes in the journal and hive_call then only offers to play it). Chapter 5: Halvarn's offer
  line and YOU KILLED HIM answer, a new offer_terms reply (I HAVE YOUR KILL ORDER), a hunted line, a line in each
  ending and a proof sentence on each epilogue.
- World: relicOf (LUMEN SHARD's relic is CORWIN'S RECORDER; prompts, HUD and room cards use the item's name),
  relicTaken (session set or the story's recorder flag, so a save keeps the hive empty), endHive sends 'uncovered',
  the 'brood' spawn adopts a broodmother already up, any broodmother kill counts for the beat (bugs.ts killed),
  storyDismiss leaves bugs in place, distanceTo and objectivePos follow Beat.sector (gate, planet, then the beat's
  bugs or THE HIVE on the surface; nothing on another surface).
- Tests: routes.ts walks the detour way by way (skipped, done, failed in the air, failed in the hive, found early,
  found past the broodmother) and the proof echoes; tools/story/world.ts runs a real World through hive_descent
  and hive_cave (death a retry, the recorder resolves it, saves keep it); test:hive names the recorder.

Departures: two extra talk beats (hive_wings, so WHAT'S DOWN THERE? can still decline; hive_mara, Mara's own
beat because a beat has one contact); hive_descent spawns the broodmother (amount 1, tag 'brood') rather than a
swarm; "failed in the hive" is being shot down over the hive during hive_cave (death on foot is the user's retry);
sessions run without the story (as before), so there is no host/guest story traffic and PROTOCOL is unchanged.

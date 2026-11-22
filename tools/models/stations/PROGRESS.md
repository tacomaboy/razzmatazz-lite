# Stations: progress and judging log

Eight station types built as this game's own Blender models, in the fleet's look (bold colour
blocks, crisp shapes, emissive lights). Second pass (2026-11-21): every one redesigned as a real
SPACE station (nothing may look like it stands on, or was built on, the ground), with moving parts.

## How to run (from the project root)

    sh tools/models/stations/run.sh [type ...]   # Blender build -> voxelize to out/stations/vox -> audit -> gallery
    sh tools/models/stations/run.sh --publish    # audit the staged models, then copy them (and parts) to public/models
    node tools/judge.mjs --dir gallery/stations --only _a   # the vision judge on the moment-a pictures
    npx rolldown tools/models/stations/frametime.ts --file .gallery/frametime.mjs --platform node && node .gallery/frametime.mjs

- `kit.py`: solids in texels (1 Blender unit = 1 voxel texel), landing decks (`deck_disc`,
  `deck_rect`, flush-tiled; `stripe` widens the hazard stripes for small-scale decks), rocks (pointed
  poles, no flat caps), and the space vocabulary: `axial`/`tube`/`capsule` (modules along any line),
  `truss`, `solar`, `fins` (radiators), `spire` (the underside's point).
- `style.py`: a `Style` draws the shared pieces (module, drum, tank, ring, spire) and may override
  paints. Type modules lay a station out and call `build(k, S)`; a race style for the next run is a
  Style subclass registered in `STYLES`, built with `build.py -- trading:thyren` (model id
  `station_trading_thyren`, with its own parts). Layout and styling are separate.
- `build.py`: exports `tools/models/out/stations/station_<type>.glb`, one GLB per moving part
  (`station_<type>_<part>.glb`) and `station_<type>.parts.json` (pivots in Blender's frame, motion,
  particle emitters). All git-ignored.
- `tools/voxelize.mjs`: voxelizes parts at the station's texel scale, then writes the game's sidecar
  `<model>.parts.json` (`id`, `kind: 'parts'`, each part's model, pivot offset from the station
  model's pivot in its axes, pivot inside the part, fixed yaw in the game's convention, motion; the
  emitters). `--publish` copies all `station_*.json` (stations, parts, sidecars).
- `check.mjs`: size vs what each replaces (radius and horizontal reach within 10%, parts included at
  rest), the deck and the docking autopilot's pads, berths, specks, silhouettes, and the new
  no-flat-bottom rule: the lowest layer at most 6 texels across (a point: spire, antenna, engines),
  and no level slab seen from below (eroded by 3 texels so open girder lattices do not count)
  covering more than 20% of the footprint.
- Rule learnt: the autopilot lands on the highest level spot. Anything taller than the deck must
  be thin (3 texels or less across). Rule learnt: a deck top exactly on a texel boundary (den at
  scale .6, deck 50 -> 30.0) splits into two levels and is not found; and fine black/yellow stripes
  at small scale average into brown boundary texels.
- `tools/gallery/stations.ts` (`npm run gallery:stations`; `STATIONS_DIR=` for the staging folder):
  each type in its first sector, tinted for that owner, against that sector's sky (nebula, stars,
  sun body and glare), isometric (fitted) and chase (the pilot drops back until the whole station,
  spire included, is in frame), at three moments (a 3 s, b 7.5 s, c 8.3 s) with parts posed and
  emitters run.

## The parts system (src/game/stationParts.ts)

Declared in a generator: `with k.part('name', x, y, z, yaw=..., <motion>):` builds the part about its
own pivot; `k.fx('flame' | 'sparks' | 'dust', x, y, z, dx, dy, dz, rate)` adds an emitter. Motion:
`spin` (rad/s, `axis` 'z' or the part's 'x'), `sweep` + `period` (+ `phase`), fixed `tilt` (about the
part's X), `slide` (+ `chase` for a run-and-jump-back), `bob`, `blink`/`duty`, `beat` (lights on the
music's beat). The game loads the sidecar with the station models (main.ts; tests and tools get it
through `addVoxelFile`), `World.loadSector` makes the part instances (tinted like the station, the
station's object id), `World.animateStations` poses them from `world.time` every update (host and
guests alike, nothing networked) and runs the emitters near a pilot (a cosmetic hash, not the game's
RNG); main.ts draws them only while the station is on screen. Cost (frametime.ts, iso approach):
+0.2-0.45 ms per station drawn (+13-38% of that station's draw), all eight 10.3 -> 12.5 ms.

## Designs (second pass)

| type | design | parts |
|---|---|---|
| trading | drum hub, deck on top, cargo wheel on spokes and under-braces, four round docking collars, docking spire below | docking ring with cargo pods (spin), guide lights running up to the pad (chase slide), spire beacon (beat) |
| military | stepped octagonal keep, deck on the crown, long armoured keel spike, tapered bastion wings to pointed battery pods (2 gun, 2 missile), hangars | 2 twin-gun turrets (sweep), radar (spin), keel beacon (beat) |
| research | spindle: six round-bottomed lab capsules with domes, three antenna masts, open core cage, instrument spire | sensor ring (spin), dome lights (beat), core crystal (spin + bob) |
| shipyard | open space dock: four longerons, square bulkheads, X-braced flanks, a capital hull under construction on cradle arms, control block with deck tapering to a spire | 2 gantry cranes (slide), weld lights (fast blink) + 2 spark emitters |
| refinery | cracking column through a floating triangular truss, spherical tanks astride the frame, hanging capsule tanks, raking flare stacks, finned spine and spire | centrifuge (spin), flare flames (flicker) + 2 flame emitters, warning lights (beat) |
| sensor | octagonal spine widest at the dish arms, deck at the crown, three lattice masts, blue-and-gold solar wings, downward listening dish and spike | 3 dishes (tilted, panning), mast tips (beat) |
| mining | mottled asteroid girded by a clamp collar with grapple claws, a spine through the rock carrying the deck module, cage arms to a thruster pod (flame emitters) below | drill bit (spin about its axis) + dust emitter, 2 ore barges (bob), mooring lights (beat) |
| den | spiked-mine asteroid: toothed, furnace-lit maw with red eye ports (a skull face), hangar mouth opposite, hazard collar, eight long spikes, raked engine nacelles, diamond-turned scrap deck, thruster bells and antenna below | twin-gun turret (sweep), searchlight (sweep), warning lights (beat); exhaust flames |

## Rounds (second pass; judge qwen3.8:27b, overall / detail / identity; moment-a pictures)

### Round 1 (all 16)
- iso: trading 9, military 9, research 9, shipyard 9, refinery 9, sensor 8, mining 9, den 7.
- third (chase pulled back 2.1 radii, too far): trading 8, military 9, research 9, shipyard 8,
  refinery 8, sensor 9, mining 8, den 4 ("too small and indistinct").
- Before judging, by eye: mining's deck stood on four struts over the rock (a table again): replaced
  by a spine skewered through the rock. Refinery tanks speckled: faceted (3 steps).
- Fixed after: the chase camera now fits (closest distance with the whole station in frame); den
  rebuilt (dominant rock, big glowing cave mouth, six big spikes, smaller deck share); sensor given
  colour (blue-and-gold solar wings, gold band); shipyard cranes made tall yellow gantries.

### Round 2 (chase views, sensor / den / shipyard iso)
- third: trading 9, military 8, research 9, shipyard 9, refinery 9, sensor 8, mining 9, den 6.
  iso: sensor 9, den 8, shipyard 9.
- Fixed: military's slanted armour ribs dropped out into dark speckle at range: removed, window
  slits and plate seams instead. Sensor dishes given a colour band. Den: a toothed maw with red eye
  ports on the approach side, a hangar mouth opposite. Station models now keep Blender's axes in the
  voxelizer (alongX: false; a quarter turn had put the den's maw on the far side). Chase camera
  starts closer.

### Round 3 (all 16)
- iso: trading 9, military 9, research 9, shipyard 9, refinery 9, sensor 8, mining 8, den 7.
- third: trading 9, military 9, research 9, shipyard 8, refinery 9, sensor 9, mining 8, den 7.
- Fixed: shipyard control block plain: panel bays, window rows, stripe. Sensor shaft flat: gold
  collars and red marker lights. Mining rock dull: darker facet patches (kit.rock patches); its
  tethered fragment read as "floating debris": removed (mooring lights pulse instead). Den: fins and
  cans gone (clutter), lighter rock, longer spikes, deck turned 45 degrees (it had drifted to 74% IoU
  with the mining platform's silhouette).

### Round 4 (den, mining, sensor, shipyard)
- den 8 / 7, mining 9 / 8, sensor 9 / 9, shipyard 9 / 8 (iso / third).
- Fixed: thruster bells bigger with flame emitters (den, mining); container stacks inside the
  shipyard frame. The chase fit now includes the posed parts (a barge near the camera had hidden the
  rock); mining's barges swung 60 degrees so the approach sees the rock and its thrusters.

### Round 5 (den, mining, shipyard)
- den 8 / 8, mining 9 / 9, shipyard 9 / 9.
- Den: two engine nacelles raking aft with exhaust; round 6: iso 8, third 5 ("generic sci-fi hub",
  on a picture barely changed from the 8).

### Final round (all 16, unchanged pictures)
- iso: trading 9, military 9, research 9, shipyard 9, refinery 9, sensor 9, mining 8, den 8.
- third: trading 9, military 8, research 9, shipyard 9, refinery 9, sensor 8, mining 9, den 8.
- Best per view across rounds: every type 9 / 9 except the den (8 / 8).

## Status

All eight built, audited (check.mjs OK, including the no-flat-bottom rule: every lowest layer 2-4
texels across, no slab underneath over 1% of the footprint), published with parts to public/models,
wired into the game. Tests: tsc, test:mp, test:story, test:specials, test:touch OK, build OK.

Judge: the scorer swings by a point between runs on the same picture (military chase 9 -> 8, sensor
chase 9 -> 8, mining iso 9 -> 8 with nothing changed); its notes on those are generic (empty sky,
no foreground, flat lighting) rather than about the station. The den stalls at 8: it is small
(radius ~85 world units, built at twice detail), and at that size the judge reads its rock, spikes
and deck as one mass; five rounds of real changes moved it from 7 / 4 to 8 / 8. Next for the den:
a bolder single silhouette (fewer, larger shapes; maybe a big ring or sail) rather than more detail.

## Docking points

Each generator ends with its docking points: `k.pad(name, x, y, deck_z, face)` (light hulls; she flies
in against `face`, swings round as she settles, and lifts off nose first the way she came) and
`k.berth(name, x, y, z, face)` (capital hulls; a collar on the rim, the hull alongside it on the
outboard side, in from astern and out ahead). build.py writes them into the parts sidecar and the
voxelizer turns them into model texels (`points` in `<station>.parts.json`, yaws clockwise from above
like the parts'); world.ts `dockPoints` / `dockPose` fly ships to them. check.mjs (points) wants pads
level on the deck with nothing standing by them, collars within 4 texels of the station with a
cruiser clear alongside (a destroyer at the den), every glide in from the gate clear, and no hulls
overlapping. Placed by scanning the voxels (contact radius by height): the military outpost's
berths are on its Y arms only (the X arm tips stand up into a glide), the refinery's and sensor
array's sit just under the deck rim (lower down, tanks, flare stacks and dishes are in the way),
and the den's is over its turret. Pads: trading 4, military 4, sensor 3, the rest 2; berths:
trading 4, sensor 3, den 1, the rest 2.

## Half size (2026-11-21)

"Way too big": STATION_SCALE 4.5 -> 2.25 (world.ts, check.mjs, gallery/stations.ts; the code-built
fallbacks halved too). The models are unchanged; height under the flight plane, dock range, parts
and emitters all follow the instance scale. Ships keep their size, so every docking point was
re-fitted in the generators (a scan of the voxels for level deck room and hull-clear berth poses,
then check.mjs): every pad takes anything up to a frigate (the den's up to a transport); berths
stand 2-3 texels out from the hull so a cruiser (a destroyer at the den) lies clear alongside.
Pads: trading 4, military 4, sensor 3, research/shipyard/refinery/mining 2, den 1 (was 2); berths
unchanged in number (shipyard: one off the side, one off the closed end; military: off the X arms,
low down; sensor and refinery: lower on the hull).

# Stations: progress and judging log

Eight station types rebuilt as this game's own Blender models, in the fleet's look (bold colour
blocks, crisp shapes, emissive lights), replacing the original game's station GLBs and the
code-built refinery, mining platform and den.

## How to run (from the project root)

    sh tools/models/stations/run.sh [type ...]   # Blender build -> voxelize to out/stations/vox -> audit -> gallery
    sh tools/models/stations/run.sh --publish    # audit the staged models, then copy them to public/models
    node tools/judge.mjs --dir gallery/stations --only iso_far   # the vision judge, a few pictures per round

- `kit.py`: solids in texels (1 Blender unit = 1 voxel texel), landing decks (`deck_disc`,
  `deck_rect`: flush-tiled so markings stay crisp), rocks. `build.py`: exports
  `tools/models/out/stations/station_<type>.glb` (git-ignored). One module per type.
- Voxelized at one texel per unit (`texel: 1`, authored paint swatches) by `tools/voxelize.mjs`;
  a type without a GLB falls back to the original game's model.
- Drawn at STATION_SCALE 4.5 world units per texel; the den is built at twice the detail and
  drawn at half that (STATION_DETAIL in world.ts).
- `check.mjs`: size vs what each replaces (radius and horizontal reach within 10%), a landing deck
  that the docking autopilot's pad search (findPad, copied) always picks for fighter / freighter /
  frigate footprints from eight bearings, berths reaching the hull, specks, silhouette overlap.
- Rule learnt: the autopilot lands on the highest level spot. Anything taller than the deck must
  be thin (3 texels or less across, e.g. masts, flare stacks) or it becomes the pad.
- `tools/gallery/stations.ts` (`npm run gallery:stations`; `STATIONS_DIR=` to read the staging
  folder): top, isometric and chase views, on approach and close up, two owner-race tints.

## Designs

| type | design |
|---|---|
| trading | drum hub with the deck on top, cargo ring on four spokes stacked with bright containers, four beacon-lit docking arms |
| military | stepped armoured octagonal keep, deck on the crown, four bastion arms with twin-gun battery towers, lit hangar mouths, red armour bands |
| research | spindle: ring of six lab pods with glass domes, three antenna-array masts, slim column up to a round deck, glowing core under |
| shipyard | 262-long open slipway: low armoured walls, three A-frame gantry cranes, a capital hull on the ways (bare ribs at the bow, weld lights), control block with the deck at the stern |
| refinery | octagonal process platform, cracking tower crowned by the deck, three spherical tanks, upright tank banks, pipes, two flare stacks |
| sensor | tapering tower with the deck at the crown, three big tilted dishes on outriggers, three lattice masts above the deck, a listening dish under |
| mining | gantry bridge over a captured asteroid held by grapple claws, drill rig, ore conveyors to two hoppers, control house with the deck |
| den | asteroid with a red-and-black hazard collar, scrap spikes, raked red raider fins, bolted-on cans, a scaffold deck on top, twin-gun turret, ram spar, red lights (never tinted) |

## Rounds

Judge: `node tools/judge.mjs` (qwen3.8:27b), overall / detail / identity, on the approach shots.
It docks every picture for the black background (the game draws its sky separately) and for not
seeing the transport (a few pixels on a 1000-unit station): those notes are ignored.

### Round 1 (iso_far, third_near)
- iso_far: trading 9/9/9, military 9/8/9, research 8/7/9, shipyard 3/3/2, refinery 8/7/8,
  sensor 8/7/9, mining 5/6/5, den 3/3/2. third_near 2-4 for all: close-up chase shots of a
  station this big show a wall or a crown; from round 2 the chase shots judged are on approach.
- Fixed: shipyard did not read as one (an orange ladder): lower walls, three tall A-frame gantry
  cranes instead of five low arches, a capital hull on the ways (painted stern, bare ribs forward,
  weld lights). Decks "indistinct from the platform": darker deck, glowing aim ring / frame on
  every deck. Den "an unrecognizable blob": brighter rock, red-and-black hazard collar, a ring of
  scrap spikes, bigger turret, ram-spiked spar, hazard-yellow can; its antenna had poked up
  through its own deck (the audit caught it). Mining rock lighter. Military upper tier ribbed,
  with a window band.

### Round 2 (iso_far, third_far)
- iso_far: trading 8, military 9, research 8, shipyard 4 (old hull, rendered before the fix),
  refinery 8, sensor 8, mining 5 ("deck too small and cluttered"), den 5 (up from 3).
- third_far 1-6: the gallery zoomed the chase view out until the station was specks (a framing
  bug, fixed: the chase approach now stands a fixed way past the rim at the game's zoom).
- Also fixed: sensor dishes speckled (a finely curved shell): two flat facets now. Trading ring
  plain from above: panel seams and a crane gantry over each container yard (kept under the
  deck: anything flat above it becomes the pad). Shipyard hull reshaped into a real ship: arrow
  plan, stepped decks, stripe, bridge tower, engine bells. Long stations turned in the gallery so
  the chase camera sees their length.

### Round 3 (iso_far all, third_far for four)
- iso_far: trading 8, military 9, research 9, shipyard 7, refinery 8, sensor 8, mining 8, den 5.
- third_far: military 8, mining 5, refinery 5, shipyard 3 (the pictures look right; the notes
  are about the empty sky and the tiny transport).
- Fixed: mining deck widened (52 x 42), its corner lights moved off the pad. Refinery platform
  floor given its own colour (it shared the deck grey). Den: two raked red raider fins.

### Round 4 (den, refinery, mining)
- den iso 4 ("a floating rock"; it looks better to me than round 3), refinery iso 9, refinery
  third 5 ("deck indistinct"), mining iso 8. No real movement: stopped here.

## Status

All eight types DONE: built, voxelized, audited (check.mjs OK), published to public/models, and
wired into the game (STATION_MODEL lists all eight; models.ts serves the voxel refinery, mining
platform and den, falling back to the code-built ones if a file is missing; the den is drawn at
half scale, built at twice the detail; the sensor array is now at the normal scale).
Final judge scores (iso approach): trading 8, military 9, research 9, shipyard 7, refinery 9,
sensor 8, mining 8, den 4-5. Weakest: the den (small by design, radius ~85 world units, so it
reads as a lump at range); next would be a stronger silhouette at that size.

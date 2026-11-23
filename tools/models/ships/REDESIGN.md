# Fleet redesign: a different ship for every race

## Why

User review 3 (2026-11-22): "For the ships, I want to see more variation. They all have a very similar
shape. Each race should have a really different style. The color schemes are fine though, its more that
the geometry is still very generic feeling."

The cause is structural. The sleek pass (review 1) rebuilt all nine races on one kit, `sleek.py`, whose
core is a lofted dart, and `check.mjs` holds all 90 hulls to one envelope: beam .50/.40/.33 of length,
height at most .25, a pointed nose, the front third inside a dart. So the races differ in trim and livery,
not in form: seen from above, every ship is an arrowhead.

Do not fall back to review 1's complaint either: "They look blunt and simple." The first pass was stacked
boxes. The new shapes must be distinct AND crafted: layered, tapered where it suits the race, detailed at
the class's scale, never a plain brick.

## What stays

- **Colours.** `liveries.py` SWATCHES and the seven roles (hull, light, accent, dark, glass, engine,
  glow), used as today, so liveries, finishes and the palette check keep working.
- **The pipeline.** Blender generator per race -> GLB (nose -X, up +Z) -> `tools/voxelize.mjs` (LENGTH
  per class: 20, 22, 30, 52, 72, 84, 120, 180, 260, 340) -> `public/models/<race>_<class>.json`.
  `wip.mjs <race> [class]` for work in progress, `wip.mjs <race> --publish` only for a finished race.
- **The game's contracts** (check.mjs keeps them for every ship):
  - exhausts: 1-4 emissive clusters in the aft fifth, visible from behind;
  - turret mounts: every LAYOUTS hardpoint lands on hull (`mountPoints` in `src/game/weapons.ts` puts a
    hardpoint on the top surface at its station along the keel, 0.7 of the half-beam out, walking inward
    if that spot is open). Centreline hardpoints (side 0) need deck on the centreline at their station:
    an open well, ladder gap or ring hole there must be bridged;
  - one connected body (no floating parts: join crystals, pods and tentacles with real hull);
  - a valid voxel file in the race's palette.
- **One family per race.** The ten classes read as one family, growing in size and complexity, with
  carriers' launch bays visible and battlecruisers and dreadnoughts heavily armed.
- **An obvious front.** The player reads heading from the silhouette at a glance, so every ship, radial
  and clustered ones included, has an unmistakable bow. Engines stay at the stern.
- **No game code changes** (`src/`). If a shape needs one, stop and say why.

## Budgets the game imposes

- **Beam.** Collision radius is `0.36 x voxel width x scale` (`Ship` constructor in world.ts), so wide hulls
  are bigger targets and need more room at berths. Beam at most .90 of length for any race, at most .70
  for cruiser and up.
- **Height.** The sprite-stack renderer draws one slice per voxel of height, so height costs frame time on
  every big ship. Height at most .40 of length, at most .30 for cruiser and up unless the race's look
  depends on it (then say so and measure it with `tools/models/stations/frametime.ts` or an equivalent).
- **Voxel count.** Per class, at most about 1.5x today's fleet average. Record today's numbers first.
- **Resolution.** Nothing thinner than ~1.5 voxels at the class's length (a 20-voxel fighter has no room
  for spikes, lattices or legs one voxel thick: they break into dots). Open frames, trusses and legs
  are for classes long enough to draw them solid.

## The design languages

Each race differs from every other on several axes at once: plan shape, side profile, section, bow,
symmetry, and line. These are starting points: refine them, but keep each race's axes distinct.

| Race | Plan (from above) | Side | Section | Bow | Symmetry | Line |
|---|---|---|---|---|---|---|
| Helios | crescent or cross: a spear through a halo | spires amidships | round-shouldered | spear point | mirror | arcs and rays |
| Nadir | ladder: modules on a truss spine | low, stacked | cylinders and square frames | blunt docking collar | mirror | straight, modular |
| Vex | hook or sickle | low blade | thin blade | uneven forked jaw | strongly asymmetric | hooked curves, spikes |
| Ossar | U or tuning fork around an open well | deep, chunky | chamfered box | twin tool arms | mirror | heavy straight, chamfered |
| Thyren | manta or ray, tentacles trailing | flat, smooth hump | lens, round | rounded lip | mirror | curves only |
| Kaelos | star: shards radiating from a core | shards above and below | faceted prisms | longest shard | mirror about the keel | facets only, no curves |
| Morvak | irregular clump of bolted-on parts | ragged, uneven | mixed | salvage maw | deliberately irregular | mixed, crooked |
| Dreyne | slim teardrop with outriggers | tall decks, high tail fins | oval | round bulbous prow | mirror | long speed lines |
| Ixara | segmented insect with legs | humped segments | ellipsoids | mandibles | mirror | segmented |

- **Helios, sun cathedrals** (conquest and faith; gold, ivory, orange). Built from circles and rays.
  - Small hulls: a crescent wing whose horns sweep forward past the cockpit, around a central spear, a
    sun disc behind the canopy.
  - Capitals: a long spear nave with radiating buttress fins, a flat halo ring around the drive section
    framing the engines (reads at once from above), pinnacles along the spine, a sunburst fan at the
    stern. The dreadnought is a cathedral: nave, transept arms, spire. Carrier: twin crescent flight decks.
- **Nadir, void tenders** (survival in the long dark; lilac-grey, violet lights). Function over form.
  - A truss spine with pressure spheres and cylinders clamped along it, flat radiator panels set square
    (not swept), a blunt docking collar at the bow, gaps between modules.
  - Small hulls: a pressure-sphere cockpit, a short spine, an engine block and a radiator pair (lander-like).
  - Capitals: a long truss with rows of mismatched-length modules, a habitat drum, radiator wings.
  - Utilitarian, not plain: vary module sizes, band them, light them.
- **Vex, ambushers** (red, black). Push the asymmetry much further than today.
  - One flank carries a long sickle blade curving forward like a claw, the other a short stub with the
    drive. The bow is an uneven fork, a jaw with a long and a short prong. Black spikes rake back.
  - Capitals: a hooked scimitar with a hanging mantis claw arm and a second, smaller hook.
- **Ossar, yard tugs and dock frames** (cyan, hazard yellow). Working machines.
  - Two heavy pontoons joined at the stern by the engine block and along their length by gantry bridges,
    an open well between them (holding containers on cargo hulls), tool arms forward (claws, a cutting
    disc, a drill), cranes standing up, exposed girders, hazard bands.
  - Small hulls: a tug, a fat cab on a short wide body with two push-arms forward.
  - Capitals: a floating shipyard frame. Chamfer every block and step the decks, so it reads as heavy
    engineering, not a brick.
- **Thyren, living ships** (purple, green bioluminescence). No straight lines, no sharp corners.
  - A wide flat mantle with a scalloped edge, a rounded front lip with small glowing eyes, a dorsal ridge,
    tentacles trailing from the stern (two to eight by class, curling a little, glowing tips). The
    engines are glowing siphons under the mantle's trailing edge.
  - Capitals: a leviathan with a ribbed back and a trailing tentacle mass. Carrier: a jellyfish bell with
    brood sacs hanging beneath.
- **Kaelos, grown crystal** (ice blue, white). Facets only: no curves at all.
  - A central bipyramid core (the glowing memory stone) with hexagonal prism shards growing from it at
    fixed angles (30, 60, 90 degrees), shards above and below as well as to the sides, the longest
    pointing forward. From above, a star or snowflake.
  - Capitals: a geode cluster, many shards of varied lengths with satellite crystals joined by thin
    light bridges (solid at the class's resolution).
- **Morvak, scrap built** (orange, rust, teal patchwork). Deliberately irregular.
  - A core from an old hull section, mismatched engines of different sizes, girders and cable runs, a big
    salvage maw at the bow (open jaws or a magnet scoop), parts that do not match port to starboard.
    Salvaged parts may borrow other races' shapes (a Nadir module, a Helios fin stub), repainted.
  - Capitals: a mobile scrapyard with crane booms and a glowing smelter stack.
  - Seed the irregularity per class, so a rebuild gives the same ship.
- **Dreyne, art-deco liners** (cream, gold, burgundy). Elegant and slim (beam at most .40).
  - A long rounded hull of revolution with a round bulbous prow, tiered promenade decks stepping up,
    tall tail fins, gold speed lines along the side, outrigger pods on pylons.
  - Small hulls: a teardrop sports yacht with one tall fin. Capitals: a liner with stacked decks and a
    gilded prow ornament.
- **Ixara, hive bodies** (mint, teal, gold). Unmistakably insects.
  - Separate head, thorax and abdomen with pinched waists, mandibles at the bow, splayed legs (as thick
    as the class allows), wing covers.
  - Each class a different insect: fighter a wasp, shuttle and transport beetles with round wing covers,
    freighter an ant with a swollen abdomen, frigate and destroyer a hornet and a mantis, cruiser and up
    horned stag beetles, carrier a hive queen with honeycomb brood sacs.

## Checks: from one envelope to nine identities

- **Retire the SLEEK envelope** in `check.mjs` (beam .50/.40/.33, height .25, dart nose) and replace it
  with per-race rules: beam and height ranges inside the budgets above, plus each race's signature
  measured on the voxels, so a later edit cannot drift back to a dart. For example:
  - Vex: port and starboard plan areas differ by at least 25%, and the bow is forked (a gap across the
    front tenth);
  - Ossar: an open well or notch in the plan;
  - Ixara: at least two waists where the body's beam drops sharply between segments;
  - Dreyne: a round prow (its front twentieth is a quarter to a half of the beam), beam at most .40;
  - Nadir: a blunt bow;
  - Thyren: a wide plan and no straight edges longer than a few voxels;
  - Kaelos: height from shards above and below;
  - Helios: a crescent or ring, wider than the spear behind the bow;
  - Morvak: measurable irregularity.
  Define these precisely and keep every ship inside them.
- **Distinctness.** Add a lineup measure:
  - per class, each race's plan silhouette (top view) and side silhouette, normalised to the hull's
    length and centred;
  - the pairwise overlap (intersection over union) of every two races, printed as a matrix.
  - Measure today's fleet first (expect it high), then aim for no two races in a class above about .70 in
    plan view, and LOOK as well: a number cannot judge style.
- **Lineup sheets** (`views.ts`): `gallery/ships/lineup-<class>.png`, the nine races in a row in top,
  side and three-quarter views plus a silhouette row (dark on light). The silhouettes decide it.
- Engines, mounts, connectivity, palette and voxel validity as today.

## A local art judge, as well as your own eye (the user asked for it)

`tools/judge.mjs` already shows pictures to a local vision model and scores them against a rubric, and
with `--pairs <tag>` asks how different two pictures are. Use it on the ships, locally (never `--gemini`).

- **Model.** `qwen3.8:27b` in Ollama, the default. It is already loaded on the GPU as Smart Context's
  trimmer, so judging evicts nothing. Never pass `--model` with another Ollama model: loading one evicts
  the trimmer and stalls the user's sessions. If Ollama is down, start it with
  `powershell -ExecutionPolicy Bypass -File "C:\Users\jason\Desktop\LLM Projects\Razzmatazz\tools\start_ollama.ps1"`.
- **Ship rubrics.** Its rubrics are written for places (rooms, stations). Add `--rubric ships` without
  changing the default behaviour:
  - per ship, 1-10: silhouette (does the shape read at game size), bow (is the front obvious), identity
    (does it match its race's design language, given as the picture's description, and look unlike a
    generic sci-fi ship), family (would you place it with its race), craft (clean pixel shapes, no noise),
    overall; plus "best" and "worst" (the first thing to fix);
  - per pair, the same class from two races: "different" 1-10 for SHAPE (1 = the same hull, 10 = two
    unrelated designs) and "same", what they share that they should not.
- **Pictures.** A `gallery/ships/judge/` set (written by `views.ts` or a sibling script) with a
  `manifest.json`:
  - each ship at about the size the game shows it, in three-quarter view and top view, tagged
    `{ race, cls, view }`, its `what` the race's design language from the table above;
  - for pairs, a greyscale copy of each picture, so the judge compares shapes, not the race colours
    (the user's complaint is geometry).
  Run `node tools/judge.mjs --dir gallery/ships/judge --rubric ships --pairs race`.
- **Use.** The local model is slow (about half a minute a picture) and lenient (a harsher judge once
  scored the same pictures much lower), so:
  - judge today's fleet once in phase 0 as the baseline;
  - while iterating, judge only the ships you changed (`--only`);
  - judge the full 27-ship lineup at the end of phase 2;
  - treat its "worst" notes as a fix list, and where you disagree with it, say why in PROGRESS.md.
- **Targets at the end of phase 2.**
  - Per ship: overall and identity at least 7 on average, no ship below 5 on any score.
  - Per pair: "different" at least 7 on average, no pair below 5, and every score clearly above today's
    baseline.
  - Put the judge's report (`judge.md`) beside the lineup sheets for the user's review.

## Phases

0. **Baseline.** Today's lineup sheets and overlap matrix into `gallery/ships/before/`, today's voxel
   counts and heights per class, and the local judge's scores for today's fighters, frigates and cruisers.
1. **Kit.** New primitives in a new `kit.py` (leave `sleek.py` working until no race uses it):
   - rings, arcs and radial arrays (Helios);
   - truss beams, cylinders and spheres with end caps, square panels (Nadir);
   - chamfered boxes and girder frames (Ossar);
   - smooth blobs or superellipsoids and tapered tubes along a curve (Thyren, Ixara);
   - prisms and bipyramids at any angle (Kaelos);
   - seeded bolt-on placement (Morvak);
   - bodies of revolution and tall fins (Dreyne);
   - segmented bodies with pinched joints and jointed legs (Ixara).
   Each voxelizes clean at the smallest class that uses it.
2. **Lineup prototype, then STOP for review.**
   - Fighter, frigate and cruiser for all nine races (27 ships), built with `wip.mjs` (never published).
   - Lineup sheets for those three classes, the overlap matrix and the judge's scores before and after,
     PROGRESS.md updated.
   - Then stop: the user reviews the direction before the other 63 ships are built.
3. **The rest, after the user's OK.** Race by race, all ten classes; publish a race only when all ten
   pass, and the judge has scored all ten against the targets. Carriers' bays, heavy hulls' armament.
4. **Integration.** The whole fleet through check.mjs. Then the parts of the game that read hull shapes:
   - station berths and pads (`tools/models/stations/check.mjs`, `npm run gallery:stations`);
   - boarding decks, which take the boarded hull's footprint (`npm run gallery:boarding`: every class
     from frigate up still gives a sensible deck);
   - titans, which are scaled dreadnoughts and carriers (`npm run gallery:titans`);
   - cockpit views, cutscenes and the hangar turntable (`npm run gallery:cockpits`, `gallery:scenes`,
     `gallery:opening`);
   - the test suites and `npm run build`. A test that depends on a hull's exact size may need its numbers
     moved: move them minimally in `tools/mp/` and say which.

## Done means

All 90 ships rebuilt to their race's language and published, every check passing, the overlap matrix,
the local judge and the lineup sheets showing nine clearly different families, the user having approved the phase 2 lineup, and
PROGRESS.md recording the design per race. Update BRIEF.md's SLEEK section to point here: it described one
envelope for everyone, which this replaces.

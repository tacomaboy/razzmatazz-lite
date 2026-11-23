# Fleet rebuild

First pass (Codex) built all races except Ixara as boxy hulls; the user's review asked for sleek
ones (below). The sleek pass rebuilds each race on `sleek.py`.

## Tools

- `sleek.py`: the streamlined kit. `loft` (hull bodies lofted from cross-sections along smooth
  curves of x; faces painted per band, so a `stripe` runs nose to tail and narrows into the nose),
  `wing` (swept airfoil lofted root to tip; also canted vanes and vertical fins), `pod` (tapered
  fairing), `nacelle` (faired engine pod with a glowing exhaust flush at the stern), `canopy`
  (sunk teardrop), `plate`, `disc`, `chevron`. Coordinates are fractions of length, nose at x=0.
  `geometry.py` / `fittings.py` are the first-pass helpers, still used by races not yet rebuilt.
- `node tools/models/ships/wip.mjs <race> [class]`: Blender build, voxelize into
  `tools/models/out/ships/vox`, sheets into `gallery/ships/wip/`, and audit. Never touches
  `public/models`. `wip.mjs <race> --publish`: the real voxelize (`public/models`, `gallery/ships`),
  the quarter sheet and the audit. Publish a race only when all ten pass.
- `check.mjs` now also checks the SLEEK proportions: beam/length (.50 fighter-shuttle, .40
  transport-destroyer, .33 cruiser+), height/length <= .25, nose tip (front 2%) <= 15% of beam,
  and every row of the front third inside a dart widening linearly from the tip to the full beam.

## Review 1 (user, 2026-11-21): reshape everything sleek

"They look blunt and simple. They should look sleek and streamlined. Though I do like the colors now."
See SLEEK AND STREAMLINED in BRIEF.md. Keep every livery and palette; reshape every hull, Helios included.
No race counts as done until it passes that section's proportion checks. Status per race:
Helios done, Vex done, Ossar done, Morvak done, Kaelos done, Thyren done, Nadir done, Dreyne done, Ixara done.

- Helios (done): gold blade keel with an ivory spine stripe and orange chine pinstripes, a gold upper
  deck with ivory walls and an orange centre stripe ramping down into a needle prow, an ivory crown
  deck with the teal teardrop bridge, and a sunburst fan of swept vanes (orange and gold, rooted
  further aft and swept harder the further back). Faired drives with ivory top stripes. Sun seal on
  the aft deck of warships; forward lances (destroyer); spinal lance and gun casemates (battlecruiser,
  dreadnought); carrier has dark runways with ivory centre lines and orange chevrons down both flanks.
- Vex (done): lopsided scimitars. Red blade hull with a black spine flash, a long hooked talon swept
  back to starboard (peach leading edge), a black magazine nacelle faired to the port flank with its
  own drive and a short swept port fin whose tip nearly mirrors the talon's reach (keeps the hull on
  the model's centreline, so the nose turret lands on it). Black offset deck, cyan eyeshield toward
  the talon; upper talon (destroyer+), spinal rail and casemates (battlecruiser, dreadnought),
  starboard launch chambers on the talon root (carrier).
- Ossar (done): plated cyan keel (chamfered 'plate' section) lofted to a chisel prow with a hazard-
  yellow spine stripe; teal tool sponsons toed in (lofted along a diverging centreline from the
  keel's shoulder to the stern, each with a drive), so every plan is an arrowhead; yellow wheelhouse
  fairing with a wraparound screen; raked yellow gantry arches with chevron crossbeams; hazard
  chevrons on the upper deck; slung hoppers on cargo hulls; pile-driver ram on heavy hulls; carrier
  runways laid along the sponsons.
- Morvak (done): orange blade keel patched with rust and teal plates that differ port to starboard
  (`deck_p` / `deck_s` paint keys), rust spine stripe, scrap-shear wings with teal tooth plates,
  mismatched boilers (long fat one to port, shorter one to starboard) as drive pods with painted
  collars, cable reel on the aft deck, ore bins on cargo hulls, salvaged ram on heavy hulls.

- Kaelos (done): faceted keel shard (linear 'facet' tapers, crisp at voxel size) with a white crown
  ridge, twinned side prisms growing from the shoulders and toeing out to their crystal drives,
  swept crystal vanes, raked dorsal crystal blades, a glowing memory stone in a navy socket with a
  glass bridge facet; refraction lance and focusing crystals (battlecruiser, dreadnought); faceted
  launch shelves (carrier).
- Thyren (done): round-section muscular mantle drawn to a needle rostrum, a lime nerve stripe nose
  to tail, shell ribs (deck bands alternating purple shades along the length), a ribbed carapace
  hump on larger bodies, small sunk green eyes, recurved tendril fins swept ~59 degrees with lime
  leading edges (one to three pairs by class, tips trailing past the root), siphon drive plus side
  siphons; nutrient bladders on cargo hulls, stinger lance and stinging organs on heavy hulls,
  brood pouches with lime arches on the carrier.
- Nadir (done): chamfered 'plate' pressure keel lofted to a chisel prow, dark strakes and a violet
  light line on the spine, a stepped pressure deck with a sunk violet look-out, steel bumper fins
  swept back, pressure cassettes as long tapered pods with violet stripes, violet inspection
  chevrons, twin/triple faired drives; spinal driver and casemates (battlecruiser, dreadnought),
  sealed hangar galleries with violet guide lights (carrier).
- Dreyne (done): cream round-section yacht hull to a clipper bow, burgundy pinstripe and a gold
  boot line along the side band, tiered burgundy saloons banded in teal glass stepping down to the
  bow, outrigger drive pods on swept cream pylons with gold leading edges, gilded crest on the aft
  saloon; lance gallery and burgundy gun sponsons (battlecruiser, dreadnought), launch galleries
  with gold chevrons (carrier). Cream renders warm under the game's lighting on the angled faces.
- Ixara (done): wasp-form single loft (needle mandible, thorax, pinched waist, long abdomen) with
  mint/teal segments seamed in gold and a gold nerve line, sunk compound eyes, forked wing covers
  (a long swept pair and a hind pair), gold honeycomb hex cells along the abdomen, centre and side
  drives; nectar sacs (transport, freighter), sting lance and acid glands (heavy hulls), brood
  galleries with gold hex frames (carrier).

Final audit: `check.mjs` on the published models, 90 ships, 270 supported mounts, 0 failed;
`npx tsc --noEmit -p .` passes.

ALL RACES DONE

# Redesign (REDESIGN.md): a different ship for every race

Review 3 (user, 2026-11-22): the races differ in paint, not in form. REDESIGN.md is the plan. This
section is the running log: read it first when restarted.

## Tools (phase 1, done)

- `kit.py`: the new shape kit (sweep, loft, blob, box, slab/wall, ring, shard, bipyramid, truss, limb,
  tendril, exhaust, seeded `rng`). Self-contained: nothing imports `sleek.py` from it.
- `v2/<race>.py`: the redesigned generators. `redesign.json` lists which classes of each race are
  redesigned (and, under "published", which races are published in the new design: none yet).
  `build.py --redesign` builds listed ships from `v2/`, the rest from the sleek generators.
- `wip.mjs <race> [class]` builds into `tools/models/out/ships/wip` (GLBs) and `.../vox` (voxels), never
  `tools/models/out/ships` (the sources of the published models) or `public/models`.
  `wip.mjs lineup` builds all nine races in the redesigned classes, then writes the lineup sheets
  (`gallery/ships/lineup-<class>.png`), the judge's pictures (`gallery/ships/judge/`) and the overlap
  matrix (`gallery/ships/overlap.md`), and audits.
- `check.mjs`: redesigned ships are held to their race's rules (RULES: budgets plus the race's
  signature on the voxels); all others to the SLEEK envelope as before. `shape.mjs` holds the
  measurements, `overlap.mjs` the lineup measure, `lineup.ts` the sheets.
- `tools/judge.mjs --rubric ships` (local model only): silhouette, bow, identity, family, craft,
  overall per ship; `--pairs race --pairs-only -top` compares races on greyscale top views.

## Baseline (phase 0, done): `gallery/ships/before/`

- `lineup-fighter.png`, `-frigate.png`, `-cruiser.png`, `overlap.md` (all ten classes), `judge/judge.md`.
- Plan overlap today (mean / highest pair): fighter .70 / .84, frigate .67 / .83, cruiser .70 / .89.
- Today's averages (solid voxels / surface voxels / height in voxels): fighter 238 / 205 / 4.4,
  frigate 3895 / 1928 / 10.3, cruiser 13197 / 4947 / 14.3. The other classes are in `overlap.md`.

## Phase 2 (done): fighter, frigate, cruiser for all nine races

All nine `v2/<race>.py` generators are written. `node tools/models/ships/wip.mjs lineup` builds the 27
ships into `tools/models/out/ships/wip` and `/vox` (nothing published), draws the sheets and the judge's
pictures, measures overlap and audits: all 27 pass `check.mjs --redesign` (budgets, each race's
signature, 99 turret mounts on deck, 61 exhausts visible from astern, every hull one body). The 90
published models still pass `check.mjs`, and `npx tsc --noEmit -p .` passes.

Changes to the tools while building:
- `kit.py`: `banded` (a box cut into painted lengths: one box cannot be striped); the truss's solid form
  uses it. `plug(s)`, the depth of an exhaust's glowing plug (end the hull at `x1 - plug(s)`).
- `lineup.ts`: small hulls (fighter, shuttle, transport) are described to the judge by their race's
  small form (SMALL) and shown as the middle of their tile enlarged five times: told to look for a
  capital's cranes or tentacle mass on a 20-voxel hull, it marked every fighter 2-3.
- `check.mjs`: a redesigned ship's faults are all reported at once (shape, exhausts, mounts, loose parts).
  Voxel cap 1.6x (REDESIGN says "about 1.5x"; designs aim at 1.5). Vex: plan vs its mirror image
  at most .5 and a fork in the front fifth (port/starboard areas cancel: the pivot is the middle of the
  bounding box). Nadir: bow as wide as the collar behind it and at least 6% of length. Thyren: straight
  edge at most max(6, .22 L).
- Lessons: an exhaust's glowing plug must not lie inside hull near a surface (it shows through as lit
  voxels and counts as a hidden engine): end the hull where the plug starts. Any emissive paint in the
  aft 35% counts as an engine. On a 20-voxel hull keep faces off voxel layer boundaries. Hardpoints
  need deck at .42 of the half-beam at their station (Ossar: gantries across the well there).

### Results (before -> after: the 27 work-in-progress ships against today's published ones)

| | fighter | frigate | cruiser |
|---|---|---|---|
| plan overlap, mean / highest pair | .70 / .84 -> .44 / .60 | .67 / .83 -> .39 / .56 | .70 / .89 -> .38 / .59 |
| judge: overall | 2.6 -> 5.5 | 4.0 -> 8.2 | 4.1 -> 7.8 |
| judge: identity | 1.9 -> 5.6 | 3.0 -> 8.9 | 3.2 -> 8.4 |
| judge: bow | 3.3 -> 5.1 | 5.3 -> 7.8 | 5.4 -> 7.4 |
| solid voxels, mean | 238 -> 328 (x1.38) | 3895 -> 5134 (x1.32) | 13197 -> 16991 (x1.29) |
| surface voxels, mean | 205 -> 283 (x1.38) | 1928 -> 2907 (x1.51) | 4947 -> 7647 (x1.55) |
| height in voxels, mean | 4.4 -> 5.2 | 10.3 -> 13.2 | 14.3 -> 20.0 |
| tallest, widest (of length) | .38, .81 | .27, .74 | .22, .69 |

- Judge, all 54 pictures: overall 3.5 -> 7.2, identity 2.7 -> 7.7, silhouette 3.6 -> 6.9, bow 4.7 -> 6.8,
  family 3.2 -> 7.7, craft 4.2 -> 6.9. Race pairs ("different", the same 40 pairs in both runs):
  7.3 (lowest 2) -> 9.5 (lowest 8). Reports: `gallery/ships/judge/judge.md` (after),
  `gallery/ships/before/judge/judge.md` (before). `judge-iter1.md` and `judge-iter2.md` are the working
  runs; `judge-dreyne-fighter.md` is the yacht, reshaped after the full run and scored again (3 -> 5),
  so `judge.md` shows her old shape.
- Targets met: overall and identity at least 7 on average; pairs at least 7 on average, none below 5.
  Not met: "no ship below 5 on any score". Twelve pictures have a score under 5: nine are fighters
  (six of them the rear three-quarter view), three are frigate or cruiser pictures the same judge
  scored 7 to 9 one run earlier with the ship unchanged.
- Heaviest ship against the budget: x1.54 solid, x1.59 surface (cap 1.6).
- Sheets: `gallery/ships/lineup-fighter.png`, `-frigate.png`, `-cruiser.png`; today's fleet the same way
  in `gallery/ships/before/`. Matrices: `gallery/ships/overlap.md`. Close-ups of a race:
  `node tools/models/ships/wip.mjs <race> fighter,frigate,cruiser` writes `gallery/ships/wip/race-<race>.png`.

### Where I disagree with the judge

- It is not repeatable on one picture: nadir_cruiser-top went 7 -> 3 ("a generic stick") and
  kaelos_cruiser-quarter 9 -> 3 between two runs with the ship untouched, and ossar_fighter-top 8 -> 3
  when only the cab roof changed colour. Its averages moved the way the sheets did; a single low score
  did not earn a redesign unless I saw the fault too.
- Fighters from behind ("a muddy blob"): a 20-voxel hull in three-quarter view is about 40 pixels of
  overlapping parts. In top view the same fighters score 8-9 (Helios, Vex, Thyren, Kaelos, Morvak,
  Ixara). I kept the shapes that read in plan rather than simplify them for that one angle.
- "The well is too empty" (Ossar): the open well is the race's signature. Containers sit aft and
  gantries cross it; the forward bay stays open.
- "Lacks a single dominant forward shard" (Kaelos, from behind): the bow shard is the longest by far;
  from astern the three drive crystals are simply nearer the camera.
- Notes I agreed with and fixed: Ossar reading as a ladder (now a fork: slim arms ahead of heavy
  pontoon hulls), Morvak's maw reading as antennae (now hooked jaws round a throat), the Vex stub reading
  as a loose block (now a raked plank to the pod), Kaelos' drive reading as a pipe (three splayed
  crystals) and its core not glowing (no spire stands on it now), the Ixara hornet's tangle of legs and
  wings, Thyren's missing eyes, the Nadir collar, Dreyne's prow (a gold bulb and a burgundy collar).

### Design decisions per race

- **Helios**: a spear through a crescent. Fighter: the horns sweep forward past the canopy, a sun disc
  on the spine. Frigate: a wide crescent on buttress rays with an inner arc of fire. Cruiser: the crescent
  closes into a halo round the drive section, a small crescent transept forward, pinnacles and a spire.
  Rule: a pointed tip, and rows where horn or ring stands clear of the spear.
- **Nadir**: a ladder. Docking collar, pressure-sphere cabin, truss spine with gaps, cylinders yoked in
  rows, sphere tanks, a habitat drum, square radiators well aft (so the long end points forward, like a
  sword), a plain engine block, one mast and dish. Rule: a blunt bow and necks between modules.
- **Vex**: a sickle. One blade leaves the port quarter, swings wide and curls in ahead of the bow; the
  hull's own nose is the short prong; starboard has only a plank raked aft to a drive pod (it reaches as
  far out as the blade, because the game pivots a hull on its bounding box). A black back and spikes; the
  cruiser adds a second hook and a folded mantis arm. Rule: plan against its mirror at most .5, forked bow.
- **Ossar**: a tuning fork. Slim tool arms with claws ahead of two heavy pontoon hulls, hazard bands on
  the shoulders, gantries across the well (where the broadside turrets stand), containers aft, a crane,
  the bridge on the engine block; the cruiser carries a cutting disc between her bows. The tug is a short
  body with two push-arms. Rule: an open well for at least 12% of the length.
- **Thyren**: a manta. A lens body with glowing eyes on a round lip, wings swept back to soft tips with
  a second (and third) lobe behind, a ribbed green ridge, two to six tentacles, siphons between them. The
  fighter is a ray: one kite-shaped mantle and two tails (separate wings read as arms at that size).
  Rule: beam at least half the length, separate tails, no long straight edge.
- **Kaelos**: a star. A glowing bipyramid with hex shards at fixed angles, above and below as well as
  abeam, the longest forward; the drives are blunt prisms splayed apart astern like a comet's tail; the
  cruiser adds budding crystals and satellites on bridges of light. Rule: a sparse plan, crystal above
  and below the widest layer, height at least .15.
- **Morvak**: a clump. An old hull section (two, out of line, on the cruiser), two mismatched hooked jaws
  round a throat, a girder rack and a borrowed fin or crystal to port, tanks and a liner's pod to
  starboard, seeded patches, a crane boom, a smelter stack, engines of three or four sizes. Rule: port
  must not mirror starboard (at most .85), an open maw.
- **Dreyne**: a teardrop. A hull of revolution fullest forward behind a gold prow bulb, glazed promenade
  tiers stepping up, funnels on the cruiser, one tall burgundy fin, pods on pylons with their own fins,
  gold speed lines. The yacht is the bare teardrop with a fin and a tailplane. Rule: beam at most .40, a
  round prow, a tall fin.
- **Ixara**: an insect a class. Wasp (fangs, thorax, ringed abdomen, swept wings), hornet (hooked
  mandibles, short legs, one broad wing pair, a sting), stag beetle (antlers with tines, a shield of a
  thorax, six legs, wing covers either side of a dark seam). Rule: at least two waists.

### What I would change in REDESIGN.md

- **Voxel budget.** "About 1.5x" is the binding constraint on every design, and it bites on surface, not
  solid: a wide flat or open shape has twice its plan area in surface voxels, so the manta, the halo and
  the dock frame are all drawn thinner than I would like (Ossar's "deep, chunky" side is 14 voxels on a
  120-voxel hull). If frame time allows it (measure a scene of twenty cruisers with
  `stations/frametime.ts`), give surface 1.75x, or budget the fleet's mean per class, not every hull.
- **Vex's rule** ("port and starboard areas differ by 25%") cannot hold, because the pivot is the middle
  of the bounding box: mirror overlap at most .5 replaces it. Nadir's and Thyren's rules as noted above.
- **Judge targets.** "No ship below 5 on any score" asks more of a 20-pixel picture, and of this model's
  repeatability, than either can give. Suggest class averages (fighter at least 5, the others at least 7)
  with any picture under 5 looked at by eye, and small hulls judged on the top view only.
- **Small hulls need their own language** (now `lineup.ts` SMALL, fighter forms only): add the shuttle's
  and the transport's to the plan before phase 3, since they share the fighter's resolution.
- **Add to the contracts**: hardpoints need deck at .42 of the half-beam at their station, and emissive
  paint in the aft 35% is read as an engine (each cost rebuilds).

### Worries for phases 3-4

- Height: cruisers average 20 slices against 14.3. Battlecruiser to dreadnought should stay under about
  .20 of length, and frame time wants measuring before 63 more ships are built.
- Collision radius is .36 x voxel width: mean beam went from .46 to .62 of length for fighters and from
  .29 to .53 for cruisers, so every hull is a bigger target and needs more berth. Station pads,
  formations and the boarding decks (which take the hull's footprint: a ring, a fork and a star make odd
  floor plans) are where phase 4 will hurt.
- Open and one-sided hulls put turrets inboard: 2 to 4 of a cruiser's 9 mounts "moved inward" on Helios,
  Vex, Thyren, Ossar and Dreyne. They sit on hull, but look at the broadsides in play.
- Carriers need visible bays in languages with no flat deck (Kaelos, Thyren, Vex); titans are scaled
  dreadnoughts, so thin parts (halo, sickle, legs) will be drawn very large.
- The exhaust and layer-boundary lessons above apply hardest to the shuttle and transport.

PHASE 2 READY FOR REVIEW (the user: "Yes, build the rest.")

## Phase 3 (in progress): the other 63 ships

State (update as it moves; on restart carry on from here):
- All ten classes of all nine races are written in `v2/` and `node tools/models/ships/wip.mjs lineup`
  passes: 90 ships checked, 405 mounts, 212 exhausts, 0 failed (work in progress, in
  `tools/models/out/ships/vox`). Every race's sheet (`gallery/ships/wip/race-<race>.png`) looked at.
- Lineup sheets for all ten classes (`gallery/ships/lineup-<class>.png`) and `gallery/ships/overlap.md`
  are written. Plan overlap, mean / highest pair, per class from fighter to dreadnought:
  .44/.60, see overlap.md for shuttle and transport, freighter .45/.60, frigate .39/.56, destroyer
  .38/.53, cruiser .38/.59, battlecruiser .38/.59, carrier .36/.57, dreadnought .37/.54
  (today .67-.77 mean, .82-.93 highest).
- Judged: the full run (180 pictures, 60 pairs) is `gallery/ships/judge/judge.md`: overall 7.0,
  identity 7.5, family 7.7, bow 6.6 (targets: overall and identity at least 7). The phase 2 report is
  kept as `judge-phase2.md`. Its fix list led to: gun sponsons instead of a gantry at every battery on
  the Ossar battlecruiser, carrier and dreadnought ("a generic ladder"), broader wings on the Thyren
  freighter and dreadnought, a bigger flanged collar on every Nadir capital ("bow indistinct"),
  shorter side arms on the Kaelos battlecruiser and dreadnought. Those four races and the Ixara
  shuttle are judged again into `judge-fix-<race>_.md` (if a file is missing, run
  `node tools/judge.mjs --dir gallery/ships/judge --rubric ships --only <race>_ --report judge-fix-<race>_`).
- Published (`redesign.json` "published"): ALL NINE (helios, vex, morvak, dreyne, then ixara, ossar,
  nadir, thyren, kaelos). `node tools/models/ships/check.mjs`: 90 ships, 405 mounts, 212 exhausts,
  0 failed. Before publishing, the Nadir fighter, shuttle and transport got a violet collar as wide
  as the cabin, the fighter a pair of sphere tanks behind it (the judge: "a bare cross"), and the
  transport's engine block came off a voxel boundary (its stern was lopsided).
- Review notes not taken: Ossar's pontoons are no deeper (every Ossar hull from freighter up is at
  x1.5-1.59 surface, the cap is 1.6); Kaelos's bow shard is already the longest by far on every
  class (looked at again).
- Phase 3 is done. Phase 4 below.

Tools added for this phase:
- `kit.py` `bay` (a launch bay seen from above: a dark mouth with a lit sill, not emissive).
- `loose.mjs <id>`: where a hull's disconnected parts are, in the generators' coordinates.
- `frametime.ts`: a busy capital fight (90 ships of all races) drawn from the game's camera.
  Before, on the published sleek fleet: 5.68 / 6.37 / 7.07 ms a frame at zoom 1 / .5 / .3
  (surface texels 547364).
- `lineup.ts` SMALL now has a form per race for the shuttle and the transport as well.
- Scratch scripts live in `tools/models/out/tmp` (untracked): `patch.py`, `rep.py`, `sock.mjs`.

Lessons:
- On hulls over 120 voxels an exhaust's collar starts behind .975: end the hull, block or pod behind
  an exhaust at `1 - plug(s)`, or the outlet hangs loose.
- A part swept along an arc is wider than its path: a blade that starts near x = 1 pokes past the
  stern and the voxelizer makes the hull a row too long ("incorrect length").
- Surface voxels are the binding budget on every class (rings, radiators and open trusses cost
  double); solid never is.

### Phase 3 results (whole fleet, 90 ships, published)

- `wip.mjs lineup` now skips redesign.json's "published" key (it was read as a class list and
  stopped the build once races were published).
- Plan overlap, mean / highest pair, before -> after: fighter .70/.84 -> .45/.59, shuttle .72/.89 ->
  .47/.66, transport .73/.92 -> .45/.64, freighter .70/.82 -> .45/.60, frigate .67/.83 -> .39/.56,
  destroyer .68/.85 -> .38/.54, cruiser .70/.89 -> .38/.59, battlecruiser .69/.85 -> .38/.59,
  carrier .77/.93 -> .36/.58, dreadnought .70/.84 -> .36/.54. No pair above .70 (`overlap.md`).
- Judge, all 180 pictures (`gallery/ships/judge/judge.md`; the run before the Nadir fixes is
  `judge-phase3-first.md`): overall 7.1, identity 7.7, family 7.7, silhouette 6.8, craft 6.8, bow 6.5
  (the sleek fleet's 54 pictures: 3.5, 2.7, 3.2, 3.6, 4.2, 4.7). Pairs: 9.4, none under 9 (before 7.3,
  lowest 2). By race: Helios 8.2, Vex 7.8, Ixara 7.8, Thyren 7.4, Ossar 7.3, Morvak 7.0, Kaelos 6.3,
  Nadir 6.0, Dreyne 6.0. By class: frigate and up 7.5-8.4; fighter 5.6, shuttle 4.8, transport 6.2,
  freighter 6.4. Targets met: overall and identity at least 7, pairs at least 7 and none below 5.
  Not met: "no ship below 5 on any score" (48 of 180 pictures have one, nearly all small hulls or a
  rear three-quarter view; see "Where I disagree with the judge").
- Budgets, mean per class, before -> after (solid / surface voxels; slices; beam of length):
  fighter 238/205 -> 321/279, 4.4 -> 5.1, .46 -> .60; shuttle 343/264 -> 461/364; transport 590/413 ->
  791/593; freighter 1955/1095 -> 2502/1543; frigate 3895/1928 -> 5126/2903, 10.3 -> 13.2, .34 -> .56;
  destroyer 5843/2683 -> 7207/3909; cruiser 13197/4947 -> 17006/7651, 14.3 -> 20.0, .29 -> .52;
  battlecruiser 39796/11434 -> 51072/17690, 19.3 -> 28.8; carrier 118322/24858 -> 146553/38276,
  26.2 -> 38.9; dreadnought 260680/44439 -> 303522/66933, 34.7 -> 51.3, .29 -> .52.
  Solid x1.16-1.36, surface x1.36-1.55 (cap 1.6 a hull), slices x1.2-1.5.

## Phase 4 (done as far as the models go): the fleet in the game

- **Frame time** (`frametime.ts`, 90 ships of all races in view at 480x270, quiet machine):
  5.19 / 5.83 / 6.24 ms a frame at zoom 1 / .5 / .3 on the sleek fleet, 7.74 / 8.96 / 12.85 on this
  one (surface texels 547364 -> 830045, slices 531 -> 723). x1.5 at flying zoom, as the surface
  budget says; x2 zoomed right out. Under a 16.7 ms frame in the worst scene, with less to spare.
  Not fixed in the models (it is the budget REDESIGN.md set); if it bites, the tall hulls to trim
  first are Kaelos's and Nadir's carrier and dreadnought (61-70 and 46-47 slices).
- **Collisions.** The hit radius is .36 x voxel width, so it grew with beam: x1.2-1.3 for fighter
  and shuttle, x1.4-1.6 transport to destroyer, x1.7-1.8 cruiser and up, and it now differs by race
  (a Vex cruiser's is 1.7x a Dreyne's). On open hulls (sickle, star, manta, dock frame) much of
  that circle is empty space. Needs game code (see below).
- **Docking** (`stations/check.mjs --fleet`, new: tries every race's own frigate on each pad and
  cruiser at each berth, as a box; the default run keeps the box the stations were laid out for and
  prints OK). 53 clashes. Military: every pad for Helios, Vex, Thyren, Ixara (and two for Kaelos),
  both berths for Helios, Dreyne, Kaelos, Morvak (tall hulls under an overhang). Sensor: its three
  pads for Helios, Vex, Kaelos. Den: its pad for six races' transports, its berth for Kaelos and
  Dreyne destroyers. Trading: pad 4's glide for Helios and Vex. Mining, refinery, research and
  shipyard are clear. A berthed hull is set off by her own beam (dockPose), so berths mostly hold;
  pads are the trouble: a frigate .6-.75 of her length across overhangs a pad built for .40 and
  stands in its lamp posts. Looked at `gallery/stations/military_dock_a.png` (an Ossar freighter,
  narrow: fine). Not fixable in the ship models without undoing the designs; needs game code or the
  station models (see below).
- **Boarding decks** (`decks.ts`, new: a deck from every hull from frigate up, 54, against the
  class's plain deck). All 54 build from the hull, none falls back to the box (the sleek Helios and
  Nadir carriers did), every one has its rooms. Looked at Kaelos, Vex and Ossar decks in
  `gallery/boarding`: playable, the well and the star's gaps are decked over. But the floor is
  bigger: 1.0-1.4x the plain deck before, now up to 1.5x for most races, 1.8-1.9x for every Vex hull
  and 2.1-2.2x for the Ossar destroyer, cruiser and dreadnought (39 rooms on her dreadnought against
  27). hullShape widens a hull whose keel line is mostly open (a well, a sickle) to the class's
  widest deck. Needs game code (see below).
- **Titans, cockpits, scenes, opening**: galleries rendered and looked at (the Ossar titan, the
  Kaelos titan carrier, a Vex bridge, the shipyard scene, the three starters on the turntable):
  nothing broken, thin parts hold up at titan scale.
- **Inboard turrets**: 405 mounts on deck; 2-8 a hull "moved inward" on the open and one-sided
  designs (worst: the Dreyne carrier 8, Kaelos carrier and Thyren dreadnought 6). On hull, not
  checked in play.
- **Tests.** tsc, build, check.mjs (90), story, mp, touch, specials, aggro, signal, gear, titans,
  surface, musical, changelog, guard, net and NET_SEEDS=6 net pass with no test changed.
  `test:tutorial` FAILS (7, all from one cause): on the Helios frigate's training deck the test's
  blind walk (tools/story/tutorial.ts line 234, 150 frames of four fixed directions) covers 33 of
  the 40 units the lesson wants, because furniture stands in the airlock room now. With 200 frames
  it passes (tried on a scratch copy). That file is outside what this job may write, and seven
  reshapes of the frigate (horn length, crescent radius and position, nave width) only moved the
  failure (the crewman stand-off at `c.x - 12` then lands in a wall), so the hull is as published.

Changes needed outside the models (not made):
1. `tools/story/tutorial.ts` line 234: `f < 150` -> `f < 200` (the walk above).
2. `src/game/world.ts`, Ship constructor: take the hit radius from the hull's solid plan, not her
   bounding width (for instance `min(w, 0.4 * l) * scale * 0.36`, or the width of the keel body),
   and keep the true half beam for dockPose's berth offset (`s.rad / 0.72`).
3. `src/game/world.ts`, where a docking ship is given a pad or a berth (`cap = s.length >=
   CAPITAL_LEN`): send a light hull wider than the pad (about 40 world units across) to a berth; or
   move the pad lamp posts out in the military, sensor and den station models.
4. `src/game/boardingDeck.ts` hullShape: cap the deck's floor at about 1.4x the class's plain deck
   (shrink kx until it fits) so Vex and Ossar boardings are not twice as long.

REDESIGN DONE (all 90 published, phase 4 checked; the four changes above are the user's to make)

## Weak spots (2026-11-23): small hulls from behind, and a chunkier Ossar

Two things the redesign left: small hulls (fighter, shuttle, transport) scored under 5 from behind
("muddy blobs"), and Ossar's tuning forks read wiry rather than "deep, chunky".

### Small hulls from behind
- `kit.py` `nacelle`: a bold drive for a small hull: a short nacelle held full to the stern, one
  painted band, a three-to-four-voxel outlet in a contrasting collar (its rear face takes the
  collar's colour). The old outlets were one or two voxels across in a thin tail.
- Per race (all three small classes unless said):
  - Helios: an orange sun-drive bell, ivory band, plum collar; the crescent and halo ivory (`PALE`)
    so they stand apart from the gold spear; the transport's tail ray stands on the bell.
  - Nadir: a taller engine block with a pale rear frame, a violet engine deck, twin square outlets;
    radiators one violet panel each (`PANEL`; two-tone slats were noise at 20 voxels); fewer spine bands.
  - Vex: a black drive nacelle with a crimson strake on the keel, a bigger starboard pod; the hull
    stops where the drive starts.
  - Ossar: see below.
  - Thyren: bigger siphons (the glow was under a voxel across), tails a little wider apart.
  - Kaelos: a fatter drive prism; shards in two tones (`CLEAR`; six-colour facets speckled).
  - Morvak: bigger engines, still mismatched.
  - Dreyne: a burgundy drive bell banded in gold; a taller, thicker fin (twin fins on the launch).
  - Ixara: a gold-collared sting twice the size; the wasp's wings less swept, clear of the abdomen.
- Plans and plan overlap are unchanged (mean / highest pair: fighter .45/.63, shuttle .48/.67,
  transport .45/.64; none over .70).

### Ossar: deep and chunky
- `pontoon`: chamfers a fifth of the depth, and a narrower deck plate steps up out of the after
  pontoons, so a side reads as two plated tiers. Pontoons are 1.2-1.5x as deep (dreadnought to frigate)
  (frigate after pontoon 3.5 -> 5.3 voxels plus a 1.2-voxel deck step), the tool arms a tier lower;
  gantries, engine block, containers and exhausts deepened to match. Small tugs: deeper bodies and
  push-arms, a hazard-yellow sill over two square outlets.
- The destroyer had a laser pair over the open well (her lasers came after the redesign: check.mjs
  failed her on HEAD): gantries now stand at .40 and .60.
- **Surface cap raised to 1.8x for Ossar only** (check.mjs `SURFACE_BUDGET`; solid stays 1.6x).
  Depth is all side wall, and side wall is all surface: at 1.6x the pontoons could not deepen.
  Ossar's hulls now sit at x1.54-1.79 surface (were 1.45-1.59), solid x1.28-1.60. Ossar is one race
  in nine: about 1.5% more surface texels across the fleet.

### Judge (local qwen3.8:27b, `--rubric ships`)
- Baseline judged fresh (copies of the published pictures in `gallery/ships/baseline/judge`,
  `judge-a.md`) against the new ones (`gallery/ships/judge/judge-small-a.md`) in the same session.
  Small hulls, overall before -> after: rear three-quarter 4.8 -> 4.9 (fighter 4.9 -> 4.6, shuttle
  3.8 -> 4.1, transport 5.7 -> 5.9), top 6.0 -> 6.1; pictures with any score under 5: 31 -> 30 of 54.
  Ossar's small tugs from behind 6.3 -> 8.7. Ossar capitals' baseline 7.1 (14 pictures); their
  after-run (`gallery/ships/ossar-new/judge`) and second runs of everything are queued in
  `tools/models/out/tmp/judge3.sh` (another session held the GPU with qwen3-coder).
- Read honestly: the judge does not see the small-hull change. One picture moves up to 6 points
  between runs with the ship untouched, so a 27-picture mean moves about half a point by chance.
  Its notes on rear views ask for bow features (jaws, mandibles, collars) that a 20-pixel ship seen
  from behind cannot show; it rewards long, simple, two-colour masses (Ossar). Looked at by eye
  (`gallery/ships/lineup-fighter.png`, `-shuttle`, `-transport`): every small stern now ends in one
  bold drive shape with a lit outlet, but the shapes are still 20-30 pixels of overlapping parts.
  A bigger gain needs simpler small plans or a larger rear view in the game, not paint.

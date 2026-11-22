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

## Phase 2 (in progress): fighter, frigate, cruiser for all nine races

Status: generators being written. Next: `node tools/models/ships/wip.mjs lineup`, look, iterate.

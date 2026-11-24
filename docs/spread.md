# The spread: every sector laid out 2.5 times as large

The user asked for the maps spread out ("I meant 2.5x"): the distances between things in a sector are
2.5 times what they were; the things themselves keep their size.

## One constant, one place

`src/world/sector.ts`: `SPREAD = 2.5`, `BASE_SECTOR = 16384` (the first scale), `SECTOR = BASE_SECTOR * SPREAD`
(40960). `SECTORS` is still written at the first scale; `spreadSector()` spreads each definition once at load,
before the planets are grown and the stations stood off them. `layoutScale(i)` is SPREAD for a real sector,
1 for a planet's surface; `World.layout` is the same for the place loaded. Change SPREAD and everything below
follows (saves included).

## What scales (x SPREAD)

- The sector's width and so the barrier (`World.span`), the minimap and sector map (both read the span; the
  map's scale bar now says what a grid cell is: 10K).
- Planets', stations' and the gate's positions; nebula regions' centres and radii; rock fields' centres and
  radii. A field keeps its **density**: SPREAD x the radius and SPREAD^2 x the rocks (so it still reads as a
  field up close); the loose strays over the whole sector likewise (220 -> 1375).
- The nebula texture: `NEB_RES` (units per texel) is 8 x SPREAD and the bake reads its noise at the first
  scale, so the baked gas is the same 2048^2 texture, the same picture, larger (gas up close is 2.5x
  coarser per texel; memory unchanged).
- The star: its distance from the sector's middle (sun.ts), with its apparent size normalised to that.
- Wrecks (drawn on the first-scale layout, then spread: the same hulls in the same places), the massive
  derelict's clearances, titan patrol loops (centre margins, clearances, loop radius), story hunters'
  search radius (9000), distress calls' reach (6500) and convoy plans (a "long run" is > 7000).
- Barkeep job spots (`quests.ts spotNear`: distances and clearances), the survey of "the deep".
- `scenarios.ts openSpace` (the combat test's arena search).
- Landmarks (models of radius >= 300: stations, gate, titans) draw out to maxDepth x SPREAD (main.ts).

## What does not

Ship, station, planet, rock and gate sizes; weapon, lock, radar and dock ranges; MASS_LOCK; speeds; warp
charge times; encounter-scale AI distances (raids spawn 1300 off, patrol leashes, escorts' 1500/2200 lag);
the belt round a planet (a planet's size); the Spindle (it lies in GRAXIS's ring, which keeps its size);
planet surfaces and the Seam (their own boxes).

## Economy and timing

- `FUEL_RANGE = 3200 * SPREAD`: a jump costs the fuel it did.
- Rewards paid by distance (deliver/escort contracts, salvage, survey, recover) use the first-scale distance.
- The race to GRAXIS (story `graxis_run`) has 180 x SPREAD seconds; a distress call holds 170 s plus the run
  the spread adds at 100 u/s. Other story clocks are encounter-scale and unchanged.

## Saves and co-op

- `SAVE_VERSION = 2`; versions 1..2 are read. A pilot carries `layout` (the spread its positions were
  written at; none = 1). `save.ts spreadPilot` moves an older pilot to this layout as it loads (loadState,
  a session's benched pilots, a guest's offered kept pilot): within 3000 units of a base, planet or gate the
  pilot keeps their offset from it; elsewhere the spot is spread; missions' spots and markers are spread
  (surfaces never). `keep.ts` keeps `layout` on kept pilots and reads v1 backups.
- `PROTOCOL = 26`.

## Progress

- [x] sector.ts constant + spread pass; sun; world.ts; quests/economy; story; scenarios; main.ts depth; map label
- [x] saves (v2, spreadPilot, keep.ts), PROTOCOL 26
- [x] before/after maps (`gallery/map/`, before in `.gallery/before/gallery/map/`), ISO stills `gallery/spread/`
- [x] tools/spread/test.ts (all OK); `tools/spread/stills.ts` writes the ISO stills (SPREAD_TAG=before in a HEAD copy)
- [x] all suites OK (story, mp, tutorial, touch, pads, specials, aggro, signal, gear, titans, surface, musical,
  changelog, guard, views, bugs, audio, hive, trench, review, net, NET_SEEDS=6 net), tsc, build
- Test edits: `mp/pilots.ts` (a save now has `layout`; the pre-pilots save's place and jobs are compared
  spread), `pads/test.ts` (PROTOCOL 26), `surface/test.ts` (`span === SECTOR`, not 16384), `bugs/test.ts`
  (the co-op scene loaded the surface straight from space and kept Origin Reach coordinates, which only fit
  inside the 10240 surface by chance: the host is now set over the landing zone).

## Timings (from the spread test)

Edge to edge under thrust, stock engines, no boost: fighter 135 u/s 122 s -> 304 s; freighter 65 u/s
254 s -> 635 s; destroyer 58 u/s 282 s -> 706 s. Gate to Origin Reach's farthest base: fighter 77 -> 194 s,
freighter 162 -> 404 s. Warp (same fuel) is the way across; under thrust a crossing is a chore in a capital
hull. Merchant numbers are unchanged, so the lanes (2.5x longer) are sparser. Rocks per sector: 2154-3662
(fields at their old density); building all five sectors takes ~350 ms.

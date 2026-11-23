# First person in real 3D, and the turret seat

## What it looked like, and why it read as flat

Looked at: `npm run gallery:cockpits` (the 36 painted interiors) and a real scene rendered from the seat
(`gallery/cockpits/seat_before_cockpit.png`, `seat_before_bridge.png`).

- **The world outside was already true perspective.** `stack.ts` projects every voxel through the shared
  camera, and the FIRST-PERSON preset puts a perspective eye on the seat (72-80 degrees). Stations and ships
  ahead are near-large, far-small, and z-buffered. Nothing to rebuild there.
- **The interior was a flat picture.** `ui/cockpit` paints three screen-space layers and slides them a pixel
  or two against each other. The struts never move against the stars, have no thickness, and take no light.
- **The player's own ship was missing.** With the eye inside the hull the hull is simply not drawn; a painted
  wedge stands in for the nose. On a warship the foredeck and its turrets, the best depth cue there is, are gone.
- **The eye never moves.** It is bolted to one point, so nothing near ever shifts against anything far.
- **The horizon sat under the middle of the glass.** The interiors are painted to a vanishing point a third of
  the way down the screen; the camera looked almost level, so the fight sat low, just over the dash.
- **A gunner had no seat.** A friend crewing a battery who picked FIRST-PERSON got the helm's bridge, looking
  down the nose, with their own turrets out of sight.

## Options weighed

| | Look | Frame time | Effort |
|---|---|---|---|
| **Extend the splatter into the near field** (chosen) | Same voxels, light and outlines as every other view; the interior is the game's own art, now with depth | The hull adds about one screenful of overdraw whatever its size; frame and turret a few tens of thousands of small splats | Small: the projection, z-buffer, lighting and outline pass already exist |
| Voxel raycaster for first person | Crisp close up, but a second look for the same models, and a second lighting model to keep in step | Per-pixel DDA through a 340-long dreadnought grid on a phone: several ms, worst exactly where the view is busiest | Large: a new renderer, plus particles, beams, sky and planets redone against it |
| WebGL for this view only | Smoothest | Fast where there is a GPU | Largest: a second pipeline for sky, sun, nebula, planets, particles and HUD compositing, and the headless galleries and tests (which render in Node) could no longer see the view |

The splatter wins because the only thing it lacked was the near field: a near plane 3 units out and a 24-pixel
cap on splat size, both chosen for cameras that never come close.

## The design, as built

1. **Near field in the splatter** (`render/stack.ts`): four knobs on the renderer, `near` (world units),
   `splatMax` (pixels), `inside` (cull each texel by its own normal: the eye is inside the model's bounds) and
   `skip` (a box left undrawn because something finer is drawn there). They sit at 3, 24, false, null except
   inside `SeatView.drawOwn`, which puts them back. Every other draw runs the code it always ran.
2. **The ship you sit in is drawn** (`render/detail.ts`): hull voxels are 1-3 world units, far too coarse a
   few units from the eye, so the hull within 42 units of the seat is rebuilt once, up to four times finer
   (the grid read as a smooth field and cut at one half: edges round off, staircases become slopes), with a
   plating seam every two units, which closes up with distance and reads as a receding deck. Built the first
   time a seat is taken (35-70 ms, during the glide in), kept for the last three seats.
3. **The seat sits on the real hull** (`game/seat.ts`, `SeatView`): the helm's eye goes at the pilot's station,
   as low as keeps everything ahead (hull and forward turrets) a few degrees under the horizon. The glass round
   the station (the pilot's own canopy or bridge windows) is read as empty, so the eye sits where the glass was
   and looks along the bow. The view is tipped down until the horizon stands at the interior's painted vanishing
   point: the fight is in the middle of the window and the bow fills the glass under it.
   Fighters, shuttles and transports use a foredeck rebuilt up to six times finer. Their eyes sit one
   texel farther aft to give the short bow room to show through the glass.
4. **The window frame is extruded** (`ui/cockpit/frame3d.ts`): the painted struts, posts and side walls between
   the dash and the roof are lifted off the picture: each painted pixel becomes a point on a curved shell in
   front of the eye, and pixels along the glass get depth behind them (the strut's side, lit on the sun's side).
   From the head's rest position it projects back onto exactly the painted pixels, so all nine races' art is
   kept (`test:views` checks this to the pixel); when the head moves, the struts slide against the stars and
   the bow, turn in perspective and show their sides. Lamps and glows painted on the frame ride it. The dash,
   consoles and near controls are also lifted onto separate depths. The readouts move with the faces
   of their consoles and the ceiling panel stays painted.
5. **The head moves** (`SeatView.update`): into a turn, toward the aim, back under thrust and recoil. Only
   translation gives parallax (a turn of the head moves near and far alike), so the head is moved, never turned.
6. **The turret seat** (`game/seat.ts`, `game/seatTurret.ts`): a gunner in FIRST-PERSON sits over the first
   turret of their battery that turns, behind its axis. The stock 9 x 13 x 5 turret is swapped for one eight
   times finer in three pieces: a tub bolted to the deck (parapet, and an azimuth ring overhead with a mark
   every 15 degrees), which sweeps past as the view pans; the gun house; and the barrels, which run out to the
   middle of the view with the foresight at the muzzle, turn with the turret and slide back when they fire.
   The view pans toward the aim, faster the farther off it is, not at all within 3.5 degrees of the middle (a
   cursor held still is a steady shot), and stops at the mount's arc; the barrels follow the cursor at the
   gun's own traverse, so they are seen swinging onto it ahead of the view. The world starts a turret's shot at
   the stock muzzle down on the deck, so for a moment each of the gunner's own shots is drawn out of the seat's
   muzzle to the shot itself (`drawShots`). The warship's hull, her other turrets and the fight are all round.
   The sight shows reload for the selected mount and counts into its next firing line on the music grid.
   The helm of the same ship still gets the bridge (`SeatView.mountOf` is null unless the pilot crews her).

Solar Veil uses the exterior renderer's shifting ghost dither on own-seat geometry, with greater
coverage so the crew can still find the deck and barrel. The seat reads the same ship, mounts, shot
list and local aim that a guest already has.

## What stays as it is

- TOP-DOWN, ISOMETRIC and THIRD-PERSON: same presets, same draw path. Checked two ways: nine frames (three
  views at three zooms) checksummed, colour and depth, in a copy of HEAD and in this tree, identical; and
  `gallery:cockpits` redraws each view after a first-person frame and counts differing pixels (0).
- Controls: aim with the mouse, stick or thumb, fire as now. From the cockpit the aim is still a direction out
  from the ship; from a turret it is the same direction out from the turret; a pad aims from the middle of the view.
- `world.ts` exposes the existing fire-beat spacing to the sight. `protocol.ts` is unchanged.

## Review: every cockpit and bridge (cockpits job)

Looked at every race's fighter, shuttle, transport, freighter and frigate cockpit and cruiser and dreadnought
bridge from the real seat (`SHEET=1 npm run gallery:cockpits`, before the change).

Shared or near-identical:
- **One canopy for all 45 small-craft seats.** Two A-pillars converging on the roof, the same quarter-light
  mullions and roof bow; races differed only in colour, strut gauge (Nadir 1.25x, Ossar 1.15x) and Vex's thicker
  left pillar. The fighter, shuttle, transport and freighter of one race were the same frame with a lower roof.
- **One dash, pixel for pixel in layout.** Annunciator wing left, binnacle (status, shield, radar, hull, speed)
  in the middle, nav wing right, a radar hood in the middle of the glare shield: identical for every race and hull.
- **One overhead panel** on every hauler, with the same NAV LGT ENG FUEL COM IFF labels.
- **One bridge.** The same three panes (five on wide screens from the battlecruiser up) with posts at the same
  places; only the pane tops changed (round, pointed, chamfered, soft). One console row from 10% to 90% of the
  width, the same side consoles (radar left, nav right), the same railing and steps and captain's chair.
- **The frigate, a warship, had a fighter's cockpit.**

Hiding the ship:
- The dash lip stood at 67-71% of the height and the eye only 3-5 degrees above the hull ahead, so a small
  craft's bow was a sliver on the dash, and the radar hood sat exactly where the bow was.
- On a bridge (sill at 61-65%) the foredeck was a thin band at the horizon and the forward turrets edge-on or out
  of sight: the Helios cruiser showed one turret on the tip of her bow; the dreadnoughts' turrets were level with the eye.
- The frigate's forward turret sat right under the eye and filled the middle of the glass.

Read poorly: the bottom third of every bridge was the same picture at a glance; at 240 x 135 (the old sheets) the
dash's readouts were noise.

## The redesign, as built (cockpits job)

`src/ui/cockpit/design.ts` holds each race's glass, dash and bridge, scaled by hull; the painter (`cockpit.ts`,
`cockpit/dash.ts`, `cockpit/deck.ts`) builds them from it, and the seat (`game/seat.ts`) pitches to the same
horizon (`design.horizon`: 34% of the height in a cockpit, 30% on a bridge).

| Race | Cockpit (fighter: wraps over the head, thinnest frame; haulers: a roof, overhead panel, heavier posts) | Bridge (frigate two stations .. dreadnought five) |
|---|---|---|
| Helios | Lancet arches (a fighter: one great pointed arch with traceried ribs) over two gilt lecterns and a low altar with the sun-dish radar | Five lancets, the middle tallest; two raised galleries, the aisle open to the window, a throne |
| Nadir | Pressure-module panes with rounded corners over two bolted canisters and a radar puck on a bare sill | One long rounded module window, two posts (four on big hulls); a straight row; stepped plate consoles |
| Vex | A raked blade, toothed along the top, slanted pillars; one hooked claw on the left carries everything, the right drops away | Raked high on the left, toothed, leaning posts; stations swept in an arc, nearer and bigger on the left; radar right |
| Ossar | An armoured visor and a chin window between two hazard-striped blocks | A heavy chamfered grid with a transom; consoles in heavy blocks of two |
| Thyren | One organic lens with grown ribs over two swelling lobes and a bud | A great lens, two ribs; round pods, staggered; swelling side consoles |
| Kaelos | A faceted crown (a V of facets, diagonal facets) over two crystal shards and a diamond; the dash a V | A zigzag crown of facets; stations in a V pointing at the window; ridged side consoles |
| Morvak | A salvaged pane set crooked, a porthole, a small side light, welded braces; a crate, a tilted box, a radar on a pole, a lopsided block | Three windows that never matched, braced; stations of whatever size at whatever height; radar right |
| Dreyne | A stepped deco sunrise with gilt rays over two slim stepped towers and a clock | A wide stepped window, rays fanning from under the floor; one horseshoe desk |
| Ixara | A compound eye: a great central cell among large ones, over two honeycomb clusters | A honeycomb wall round a great central cell; hexagonal pods in two rows; hex shelf consoles |

Each race's radar sits in its own bezel (ring, plate, hexagon, diamond, spiked ring) and labels its overhead
switches in its own words. The ship in view: every dash and sill is lowest in the middle; the helm's eye rises
until everything of the hull ahead is 7 (cockpit) or 9 (bridge) degrees under the horizon and the forward turrets
13, so the foredeck and its turrets are seen from above, turning and firing, framed by the glass. A frigate's
helm moved aft to her bridge (15% of her length forward of centre), behind her forward turret.

Frame time, the gallery's scenes, best of five 60-frame runs, HEAD and this tree back to back (ms/frame):

| | cockpit 3D | bridge 3D | bridge, dreadnought | turret, cruiser |
|---|---|---|---|---|
| desktop 480 x 270 | 2.68 -> 2.63 | 3.08 -> 3.18 | 3.35 -> 3.39 | 2.62 -> 2.63 |
| phone 507 x 234 | 2.96 -> 2.47 | 2.85 -> 2.94 | 3.17 -> 3.21 | 2.57 -> 2.57 |

The same within noise; taking a seat for the first time still costs 19-38 ms. Before-and-after sheets:
`gallery/cockpits/before/sheet_*.png` (HEAD) against `gallery/cockpits/sheet_*.png`.

## Per-hull: a cockpit or bridge for every hull (per-hull job)

The user: "Each ship should have a different cockpit." Before, a race's four small craft were one canopy
with a lower roof and its six warships one room with more stations (`gallery/cockpits/before-hull/`).
Now the race gives the style (the shapes of its glass, its pods and stations, its materials) and the hull
gives the layout. The glass and station layouts are in `cockpit/design.ts` (`BRIDGE_HULLS`, `copilot`,
the per-hull roof and bars in `cockpitGlazing`, the hull layouts in `deckPlan`); the hull's own furniture
in `cockpit/hull.ts`, painted in the race's colours and trim.

| Hull | Glass and frame | What else makes it its own |
|---|---|---|
| Fighter | The canopy wraps over the head, the thinnest frame | A gunsight: the combiner glass on its projector at the middle of the glare shield, a pipper on it; a master-arm panel (guarded switch, hazard stripes); stick |
| Shuttle | A light roof; heavy door posts cut side windows for the pair of seats | The co-pilot beside the pilot on the right (their seat, their stick); the pilot's panel squeezed to the left; a ROUTE panel |
| Transport | A low, heavy cab roof with a skylight strip over its beam; overhead panel | The hold camera hung from the roof beam (crates in the hold); the HOLD board (bays lit as loaded, load and trim gauges); yoke |
| Freighter | The tallest glass: eyebrow windows over a transom, side windows either side | A co-pilot station (its own console with engine and systems screens, the co-pilot and their yoke); a four-lever throttle quadrant |
| Frigate | Walls close in (9% a side), a low ceiling | Two stations close together, a smaller helm chair, no rails |
| Destroyer | A narrow, tall window between splayed walls (20% a side), seams running to it | One station at each wall and the ATTACK console in the middle with its scope; no rails |
| Cruiser | The race's full window wall | The full command bridge: three stations, the pit's rails, the captain's chair, a crewman walking by |
| Battlecruiser | Armoured: two bolted bands across the glass leave three slits; heavy bars | Two wings of stations round the gunnery station (FIRE CTL, its scope, turret lamps) |
| Carrier | A well of glass in the middle down to 86% of the height, between the wings | The eye stands high over her flight deck (24 degrees, not 9: `game/seat.ts`), which fills the well; LAUNCH and RECOVER boards hung over the wings; the air boss's rail at the well, no chair |
| Dreadnought | The tallest window wall; a pennant over it | Two tiers: five stations below a lit balustrade right across the deck; on the upper tier the plot table (a hologram over it) between two officers; the admiral's chair |

The races still read from the style: the glass outlines (lancets, module panes, the raked blade, the visor,
the lens, the crown, the salvaged panes, the sunrise, the comb) are each race's at every hull, set in the
hull's opening; pods, stations, bezels, trims and materials are the race's.

## Progress

- [x] Per-hull job: glass, layouts and furniture per hull (Per-hull, above; `cockpit/hull.ts` new); all ten
      sheets rendered before (`gallery/cockpits/before-hull/`) and after (`gallery/cockpits/sheet_*.png`) and looked
      at seat by seat; the carrier's eye raised over her flight deck (`game/seat.ts`); `test:views`' crew check
      follows a station's own height (the dreadnought's upper tier); tsc, the whole test list, `test:net` (and six
      seeds), `build` pass; the other three views still unchanged. Frame time, HEAD against this tree, each the first
      of a back-to-back pair (the second run of a pair is always ~12% slower, unchanged paths too), ms/frame:
      desktop cockpit 3D 2.62 -> 2.64, bridge 3D 3.15 -> 3.18, dreadnought bridge 4.04 -> 3.43; phone 2.51 -> 2.47,
      2.96 -> 2.92, 3.23 -> 3.25: the same within noise.
- Left for later: some carriers (Helios, Vex, Kaelos) have little hull under the well, so it shows mostly space;
  the cruiser is the baseline command bridge, much as it was; the shuttle's and freighter's co-pilot is a head
  and shoulders at the right edge, small at 480 x 270.

- [x] Cockpits job: review (above); `cockpit/design.ts`; dash pods and slots; bridge stations; per-race bezels,
      side consoles and overhead labels; frigate on a bridge; horizon shared with the seat; eye raised over the
      foredeck; `test:views` speed probe moved to the new readouts; full-size sheets (`SHEET=fighter,bridge`,
      `SHEETS_ONLY=1` skips the rest of the gallery); frame time measured; tsc, the whole test list, `test:net`
      (and six seeds), `build` all pass; the other three views still 0 pixels different.
- Left for later: not flown by hand (no dev server); crew at the bridge stations are mostly hidden behind the
  near furniture, as before; a few haulers (Morvak, Dreyne freighters) show a glowing strip of their own hull
  across the view, now more visible from the higher eye.
- [x] Looked; plan; near-field knobs; `render/detail.ts`; `game/seat.ts`; `ui/cockpit/frame3d.ts`;
      `game/seatTurret.ts`; `cameraRig.seat`.
- [x] Wired into `src/main.ts`: seat placed before `rig.update`; `seat.drawOwn` where the own ship used to be
      skipped; `seat.drawShots` after the bolts; `head` in `cockpitView`; a gunner gets the sight and no dash;
      `castAim` out from the turret.
- [x] Gallery: `tools/gallery/seats.ts` (part of `gallery:cockpits`) writes `gallery/cockpits/seat_*.png`;
      `SHEET=1` adds `sheet_*.png`, every race's bridge, cockpit and turrets nine to a sheet.
- [x] `npm run test:views` (`tools/mp/views.ts`): all 90 hulls' helm seats, the interior at rest against the
      painted one, projected dash lighting and readout alignment, visible noses, the gunner's pan,
      arc, recoil and sight timing, and the cloak dither at both stations.
- [x] tsc, the test list, `test:net` (and six seeds), `build`.

Left for later, none of it blocking:
- Not flown by hand: there is no dev server in this job, so the pan's rates and dead zone, and the head's lean,
  are tuned from stills and numbers. `SeatView.update` holds every one of them.
- No changelog entry was written (other work is landing alongside).

## Measurements

Node, the gallery's scene (four ships, a station, sky, sun, interior), whole frame, best of five runs of
sixty frames. The machine was shared while these were taken, so the differences mean more than the totals.

| ms / frame | cockpit, before | cockpit, 3D | bridge, before | bridge, 3D | turret, cruiser | turret, dreadnought | bridge, dreadnought |
|---|---|---|---|---|---|---|---|
| desktop 480 x 270, quiet machine | 2.4 | 3.3 | 2.7 | 3.5 | 3.0 | 2.6 | 3.9 |
| desktop 480 x 270, busy machine | 3.9 | 5.6 | 4.1 | 5.3 | 4.3 | 3.9 | 6.3 |
| phone 507 x 234 (844 x 390 at 3x), busy machine | 4.2 | 5.3 | 3.8 | 5.4 | 4.4 | 4.0 | 6.0 |

So real 3D costs about 1 ms a frame at the helm (the frame's points, then the hull), and the turret seat (no painted
interior at all) costs a little less than the helm does. Taking a seat for the first time costs one frame of 35-70 ms.

## Finished seat timings

The same Node gallery scenes, best of five 60-frame runs, measured back-to-back on the baseline and
finished seat code. Image writes were skipped during this timing pass.

| ms/frame | Fighter cockpit | Cruiser bridge | Cruiser turret | Dreadnought turret | Dreadnought bridge |
|---|---|---|---|---|---|
| Desktop 480 × 270 | 4.90 → 4.31 | 5.50 → 5.13 | 4.26 → 4.03 | 3.83 → 3.83 | 5.96 → 5.09 |
| Phone 507 × 234 | 4.70 → 3.97 | 4.84 → 4.54 | 3.79 → 3.92 | 3.63 → 3.65 | 5.21 → 5.20 |

During a turn without fore-aft movement, each cabin texel still covers one pixel. Projecting those
texels directly pays for the extra dash surfaces in the timed scenes.

## Fixed to the hull (hull-roll job)

The eye ignored the hull's bank, roll and most of its pitch (`SeatView.update` took only the heading and
0.8 of a clamped pitch), so in every turn the bow and turrets tilted in the window while the painted cockpit
stayed level. Now the camera rolls (`Camera.roll`, a full basis: the right gets a z component; 0 in every
other view, so they compute exactly what they did) and the seat's view is the hull's own axes
(`StackRenderer.axes`), turned to the seat's bearing and tipped down, decomposed into yaw, pitch and roll
(`SeatView.orient`). Every consumer of the basis takes `rz`; the nebula's layers, which assumed one depth per
row, get an exact per-pixel path while rolled (`NebulaGas.rolled`).

Progress:
- [x] Camera roll; consumers (stack, backdrop, dust, stars, planets, sun, terrain splat, barrier, particles,
      beams, waypoints, nebula); sound pans by the level right (`lrx`); the rig passes the seat's roll and
      blends it without a jump; the seat's eye, the gunner's tub/barrels/shot streaks on the banked hull;
      the painted interior no longer sways with the bank from the 3D seat.
- [x] Stills: `SEATS=seat_hull_ npm run gallery:cockpits` writes `gallery/cockpits/seat_hull_<seat>_<pose>.png`
      (fighter cockpit, Ossar freighter, dreadnought bridge, cruiser gunner; at rest, banked 0.85, a quarter, half and
      three quarters through a barrel roll, half through a flip). Looked at: bow, foredeck, turrets and frame hold
      still, the station, ships, stars, sun and sky turn round them, the right way (a bank to starboard lifts the
      horizon on the right).
- [x] `test:views`: for four helms and a port gunner, points of the hull (bow, deck, turret pivots) land on the same
      pixel (< 1 px) at rest, banked either way, through a barrel roll, a flip, a kick and under thrust; a point
      fixed in space moves and the view's basis turns; the aim ray through a point's pixel finds the point; gliding
      into the seat mid-roll never jumps the roll; the other views never roll; the nebula's rolled path matches its
      row path (0 of 6190 gas pixels differ) and the gas turns with the view.
- [x] Also changed: the gunner's tub was posed with the mount's traverse added to the arc (`localYaw` copied from
      the turret): it is now bolted to the deck at the arc's middle, as described above. The gallery and
      `test:views` seat turrets as `World.poseTurrets` does (hull attitude, traverse as `localYaw`).
- Frame time (Node gallery scene, best of five 60-frame runs, HEAD -> this tree, ms): desktop cockpit 3D 3.05 -> 3.06,
  bridge 3D 3.66 -> 3.76, dreadnought bridge 3.96 -> 4.17; phone 2.88 -> 2.94, 3.42 -> 3.49, 3.75 -> 3.72: noise.
  Banked or rolled the same scenes cost about the same (cockpit banked 2.77, dreadnought a quarter rolled 4.36).
  The nebula (not in the gallery scene) costs more while rolled: in the thickest gas of sector 0 at 480 x 270,
  0.31 ms level, 1.0 ms banked 0.85, 0.7 ms on its side; it is per-pixel there (a row meets each layer at many
  depths), against the row path's patch skipping.
- Left for later: the rolled nebula could skip empty patches along a row (a row of the screen is a straight line
  on each layer, so the next patch edge is one division away); the warp and every turn now bank the view, which
  nobody has yet flown by hand.

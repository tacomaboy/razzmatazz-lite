# Helios fighter polygon cockpit

The Helios fighter's helm (race 0, class 0, the seat currently registered) is drawn as polygon geometry round the pilot's eye,
through the real camera, depth tested with the world. Every other seat keeps the painted interior (`test:views` checks
them to the pixel). The mesh draws after the scenery, own hull and shield ripple and before the HUD; her fine bow draws
with her hull.

This is prototype B, pass 4 (refined after a critique: hands moved out to the consoles and doubled, a brightness
flash and an impact arc for shield hits, a sun rim, a seated combiner, console detail and placards). The user picked B's look ("I actually like what you have done with this one ... having the
screens tilted inwards makes it feel more like a cockpit"; "Ships don't have bricks"), so pass 4 keeps it (clean
bevelled metal panels, the canopy struts with their gold fasteners, the screen housings toed in toward the pilot, the
side consoles, the radar ring in the middle, the warm tan and gold, the open view) and fixes what B got wrong.

## Files

- `src/game/cockpits/helios.ts` holds the Helios fighter's geometry, materials, instrument layout and fine bow.
- `src/game/cockpits/index.ts` selects the design by race and class.
- `src/game/cockpits/kit.ts` exports the design types and builders from `cockpitMesh.ts`, `cockpitInstruments.ts`,
  `cockpitJewels.ts` and `cockpitGloves.ts`. The ARM / SPC picture lives in `cockpitArm.ts`.
- `src/game/cockpit3d.ts` draws the cabin, pinned pictures, moving controls, combiner, shield flash, sun rim and bow.
  `cockpitStats` records the time spent in each pass.
- `src/render/mesh.ts`: the polygon rasteriser (near clip, 1/w depth, UV or pinned textures, stamps, `minDepth`).
- Changed: `src/game/seat.ts` (`drawOwn`'s `cut`), `src/main.ts` (the bow with her hull), `src/ui/cockpit/screens.ts`
  (`screenGlass`), `src/ui/cockpit/live.ts` (`drawWidgetAt`, `drawSparks`), `tools/gallery/seats.ts`,
  `tools/gallery/cockpit3d.ts`, `tools/mp/views.ts`.

## Geometry

Coordinates are the rest eye's right, up and forward (the view basis, tipped 15 degrees down from her nose). The canopy
is full size; the furniture is built larger and scaled by 0.53 (`cabinScale`), so it sits close round the eye. Faces are
flat convex polygons with one colour each. Closed solids (blocks, ribs, the controls' prisms) carry outward normals and
are culled when they face away (`solid`); open surfaces are drawn from either side.

Ships are metal: detail is panel seams with a bevel of light beside each, gilt inlay lines and beads, gilt studs (one
small proud square each: a pixel or two from the seat), vents, lamps. The dash's shelves have seams across, a gilt inlay
along them and studs by the lip; the housings' sides a seam, a bead along the front edge and studs; the side consoles'
panels studs at the corners and four lamps. No stone, no masonry.

## Screens: crisp text on toed-in glass

B's first pass sampled the pictures in perspective, so 3 x 5 lettering smeared. Now each picture is laid on its glass
**pixel for pixel**: texel = pixel - pin (`MeshRaster.pinX/pinY`). The glass is still the toed-in, tilted face of its
housing (the keystone the user likes); the picture's own rows stay level on the screen.

- `pinOf` finds, once, the largest picture-shaped rectangle that fits in each glass as seen from the rest eye (at
  480 x 270), and the 3D point of the glass seen at its middle. Each frame the picture's top left is where that point is
  seen, rounded, so it moves with true parallax as the head moves and keeps every pixel.
- The texture is the picture plus a margin of the picture's own glass grain (`screenGlass`: the same colours and
  (x + y) % 4 grain), so the keystone glass round the picture is one glass with it: the picture's edge does not show.
- The housings were made a little larger (screen half-extents 0.86 x 0.58 on the face) so an 88 x 48 picture fits the
  keystone with a margin; the size scales with the framebuffer's rows. The radar is the same: a 45-pixel disc pinned at
  the dish's middle, on its dark phosphor glass.
- `dash.rects` are the pictures as laid (mouse and touch paging).

## Small instruments

The painted dash's smaller readouts are real instruments in the 3D cockpit (pass 5), each a window recessed behind a
gilt bezel (its top and outer edges lit, its lower ones bronze, dark walls down to the glass), set into a plate of the
cabin's metal, its picture laid on the glass **pixel for pixel** like the main screens' (pinned: `pinOf` with the
picture's aspect). The pictures are the painted dash's own content, drawn into small textures each frame:

| instrument | where (rest view, 480 x 270) | picture | content |
| --- | --- | --- | --- |
| annunciator HUL SHD FUL / MSL LCK COM | the up-front panel under the gunsight (x 215-265, y 184-199) | 50 x 15 | `screens.ts drawAnn` |
| ARM / SPC with the RDY bar | a hood over the left screen housing's outboard half (x 88-128, y 144-159) | 40 x 15 | `cockpitArm.ts armFace` (labels and S_ARC / S_SPC lamps) + `live.ts` `arm` bar |
| NAV sector map | a hood over the right housing's outboard half (x 356-386, y 129-159) | 30 x 30 | `live.ts nav` (map, blips, the blinking mark, grid, NAV / SEC, warp rings) |
| throttle / speed strip (`45 ▮▮▮▮`) | a raised plate on the right housing's top lip, over the screen as on the painted dash (x 291-343, y 170-175) | 52 x 5 | `screens.ts drawStrip` |
| jewel lamps PWR ENG JAM | a raised plate on the left housing's top lip (x 140-193, y 172-180) | 3D lamps | inks 5-7, each its signal's colour and rhythm (`sig.ts`), labels engraved in light paint |

Where: the cabin had no free metal for them (under the housings is the consoles' cheeks and the throttle; the housings'
main glass is the least that fits the 88 x 48 picture in its keystone), so they go where a fighter has them and where
the view stays open: the annunciator on the **up-front panel**, the gunsight's projector grown into a panel facing the
pilot (its beat strip along the top; the radar dish, nearer the eye, hides its foot); ARM / SPC and NAV in two **hoods**,
the housings' faces carried up past their top lips at the same tilt and toe-in, standing in front of the canopy
columns' feet at the outer corners (the bow and the middle of the view are untouched); the strip and the jewel row on
plates along the housings' top lips beside the SHIP and TACT placards. Each window is the rectangle of the rest view
where its picture lands, carried onto its plate's plane (`onPlane`), so it fits its picture with a pixel to spare; the
plates, hoods and bezels are real geometry and move with true parallax as the head moves.

`Cockpit3d.instRects` reports where each picture landed. `dash.rects` keeps only the two main screens: the painted
dash's annunciator, nav, strip and ARM plate were never clickable either. The pictures are a fixed size in pixels (the
annunciator's cells are 17 x 8): on a much smaller framebuffer they are clipped by their glass. The gallery now gives the
views a nav chart (the first sector's, as the minimap builds it) so the NAV still shows a map; the painted references
get the same. Codex built the jewel row to a brief; the local model (qwen3-coder-next) wrote `armFace` to a spec.

## Hands and controls

The Helios fighter's right hand grips the side stick and the left grips the throttle. Both controls pivot outside the
screens. Their geometry is drawn at twice its built size about each pivot so the hands are legible at 480 × 270.
The stick keeps its ribbed boot, collar, hat and red trigger. The throttle has a quadrant and an amber boost button.

The dark brown leather in `cockpitGloves.ts` is built from rounded cross-sections. The fingers meet with a shallow
crease between their knuckle bumps and taper as they curl around the grip. Both thumbs rise from the inboard edge of
the palm and run along the pilot-facing side of the grip, clear of the curled fingers on the forward side. The stick
thumb rests at the left edge of the grip head beside the hat, while the throttle thumb hooks around the inboard side
of its handle. The throttle wrist angles into its raised cuff. Both blue-gray sleeves run back and down toward the pilot.
In `cockpit3d.ts`, the leather and sleeves use broad highlights and a soft reflected rim based on the angle to the
eye. They also pick up light from the sun, shield impacts and blasts.

The stick tilts with steer and pulls back with thrust. The right index finger curls onto the trigger while firing,
and the throttle and left hand sweep with the requested speed. `test:views` checks that the hands clear the screen
and instrument pictures in all 27 poses and occupy enough pixels to read at rest. It also checks that the right hand
follows steering, the left hand follows reverse, cruise and boost, and firing moves the trigger finger independently
of the throttle. At rest it checks for visible thumb leather over the inboard edge of each grip.

## The gunsight

A lancet of clear glass (`COMBINER`: half width 0.40, foot at 0.10, springing at 0.66, point at 0.97; resized by Codex to
a spec) in a solid gilt frame about 2 px wide, a bronze foot, on two gilt brackets some 2.5 px wide with a cross-bar,
standing on a projector housing on the glare shield's lip. The glass is stamped each frame (`MeshRaster.stamp`); only
what is brighter than the sky behind it takes a faint tint of the sight's amber, so space stays black through it. The
dotted ring, its four ticks and the live pipper (`drawWidgetAt`: closing with the lock, red with the lock in the guns'
arc) are drawn at infinity on her nose's line, clipped to the glass; the beat strip goes on the projector's face. The
ring is at infinity, so it moves on the glass by the head's lean (up to 0.2 across, 0.08 down): the glass is sized so
the WHOLE ring stays on it, and `test:views` checks the ring's four extremes (`probe.ringWhole`) at rest and in a hard
turn either way. (The critic asked for a lower point, 0.56: the ring's middle is seen at row 92 with a 15 px radius, so a
point that low would cut the ring's top even at rest. The glass was made taller instead, its foot lowered to 0.10.)

## Placards and console detail

Engraved gilt placards above the screens and under the radar (`PLACARDS` in `cockpits/helios.ts`: SHIP, TACT, RDR), lettered by
`Cockpit3d.placards()` in the game's 3 x 5 font, dark with a light bevel under each letter, only on cabin pixels (a hand
in front hides it). The side consoles carry inset bevelled panels, vent slots, toggle switches, lamps and a gilt sun-crest
plate; caution stripes by the throttle. Gilt studs now sit only in even rows along the dash lip (the scattered ones on
open faces are gone). Codex built these to a spec.

## Light

- Each face: a fill (0.54, a little more under a sun high over her deck: pass 4 had 0.44 to 0.64, which dimmed the whole
  cabin by a third under a low sun), a step up as soon as the sun reaches it and more full on,
  a little sky on faces turned up; banded to twelfths; shaded with `warmShade` (written by the local model,
  qwen3-coder-next, to a spec): under 1 toward umber, red kept longest and blue lost first; over 1 toward warm white.
  The world's `shade` darkens toward night blue and turned the tan grey and the gold olive.
- The screens and the lamps glow on the faces near them (worked out once per still face).
- **The shield's flash** is a flash, not a tint: a face's share is how far it stands on the hit's side (the far side
  none) times how much it faces the hit, and it goes all the way, on the faces nearest the hit, to a saturated cyan
  (#30e0ff) some four levels above where the face stood (`cyanAt(band(lv) + .35)`). `rim()` lays a white-cyan rim two
  pixels wide on the edges facing the hit, on its side of the screen. For its first 0.14 s `impact()` draws the hit on
  the canopy itself: an arc of white-cyan, broken into the shield's cells, with a fainter cyan band inside it, spreading
  over two or three bays of the glass on the hit's side, seen only through the glass. In `test:views`' hit the right
  third of the cabin is 29 levels brighter and 64 bluer, the left third unchanged.
- **A sun from the side or ahead** lays a warm-white rim (`rim(sun, ..., SUN_RIM, false)`) on every edge of the cabin
  turned to it, so a raking sun reads as sunlight (632 near-white cabin pixels under the gallery's low sun, 121 under its
  high sun behind). The critic asked for the sun's side to be brighter; the faces seen on that side face away from it
  (the inside of the left frame is in its own shade under a sun from the left), so the rim marks the sun's side instead
  of breaking the light.
- Blasts light the faces turned to them with fire.
- Shadows: none. With the gallery's suns the canopy ribs' shadows fall forward of the dash or behind the seat, never
  across it; a shadow pass would have cost time for nothing seen.

## Her bow

`cockpits/helios.ts`: her hull's nose (two coarse texels of gold) is left out of her hull from the seat (`SeatView.drawOwn`'s
`cut`, `BOW_CUT`, A's numbers: the same hull and seat) and a fine one drawn in its place with her hull, with her hull's id,
depth tested with the world: a pointed arch in section (ridge, upper facet, lower facet, chamfer, each lit by the sun on
its own, so a lit side and a shaded side), gold plating with dark seams across and a bevel of light aft of each (widened
against foreshortening so they stay a pixel), a crease of light along the folds, a panel line down each lower facet, a
gilt spine on the ridge (its two halves lit apart), an ivory lancet inlaid round it under a gilt bead, a gilt lip at the
crest; her livery on the chamfers (plum, an orange pinstripe, a dark line where the flank meets space). Outdoor light:
half the cabin's fill and a harder sun. B's furniture stands inside the hull's volume, so the bow records its depth no
nearer than 1.8 units (`MeshRaster.minDepth`): the cabin drawn after it always stands in front, and the bow shows in
the gaps (over the dash, between the screens).

## Gallery, checks and cost

```sh
npx rolldown tools/gallery/cockpit3d.ts --file .gallery/cockpit3d.mjs --platform node && node .gallery/cockpit3d.mjs
```

Six poses and their `before-` references, 480 x 270 and `@3x`, and `manifest.json` (the 3x pictures, neutral
descriptions: what the pose is, never what to look for). Options: `SET=<folder>`, `POSES=<regexp>`, `NO_BEFORE=1`,
`NO_TIME=1`, `RUNS=<n>`, `RECTS=1` (where the pictures landed), `STATS=1` (the cockpit's share by part).

`npm run build` passes as it is. Vite 8.3.8 warns that `vite.config.ts` imports `tools/signal/*` without file
extensions (its future 'native' config loader would refuse them); those are the hosting files, untouched by this work
(`git diff fb5ba54` shows nothing there), so the earlier note that the build passed only with `--configLoader runner` was
the environment of that run, not B's code.

`test:views` adds: the pictures land pixel for pixel at rest (0 pixels differ), and so does every small instrument's,
clear of the main pictures; every instrument is drawn whole on the frame in all 27 poses; the whole ring (its four extremes) is on
the combiner at rest and in a hard turn either way; her fine bow shows gold over the dash; no hand pixel in a picture or an instrument
(27 poses: head at rest and leaned either way, stick over either way and firing, throttle back, cruising, boosting); both
hands a good size at rest; the stick follows the steer; a shield hit from the right brightens the right third by more
than 20 levels and blues it, and leaves the left; a low sun changes the cabin and rims the edges turned to it; and, as
before, near clipping, depth, glass, perspective-correct sampling, the race/class selection and every other seat to the
pixel. The comm still is taken at frame 96, once the COM page has typed its line out.

Frame time, 480 x 270, the gallery's scene, best of five 60-frame runs, painted and polygon alternating; "turning": her
hull swings every frame. This machine is noisy (the same build moves 0.5 ms between runs), so B's first pass
(d31d86c, built from git into a scratch folder with the same timing code) was timed in the same sessions:

| ms over the painted cockpit | held still | turning |
| --- | ---: | ---: |
| pass 5, instruments (rest / bank-lock, final gallery run) | +1.59 / +1.43 | +1.51 / +1.35 |
| pass 5, the run before | +1.52 / +1.23 | +1.60 / +1.53 |
| refined pass 4, final gallery run (rest / bank-lock) | +1.84 / +1.31 | +1.54 / +1.35 |
| refined pass 4, three other runs this session | +1.47 to +1.76 | +1.72 to +2.07 |
| pass 4 before the refinement (its report) | +1.07 to +2.00 | +1.14 to +2.16 |
| pass 1 (pass 4's report, same sessions) | +0.74 to +1.19 | +0.95 to +1.14 |

Pass 5: the instruments' pictures cost about 0.02 ms a frame (`STATS=1`: `instruments`), their faces a few hundredths
more; painted 2.45 to 2.81 ms a frame, polygon 3.98 to 4.22. Pass 4's final run: the painted cockpit took 2.50 to 2.89 ms a frame and the polygon one 4.13 to 4.34. The refinement costs
some 0.3 ms: the hands are twice the size (four times the pixels) and inked round, and the consoles carry more faces.
The moving controls' glow from the screens and lamps is now worked out once per face like the still faces' (they move a
few pixels; nobody sees the difference), which paid back about 0.07 ms. Where it goes (`STATS=1`, ms a frame): cabin
faces 0.47 to 0.58, canopy glass, sight, rims and impact 0.45 to 0.52, hands and controls (with the outline and the
placards) 0.37 to 0.45, screens' pictures 0.09, bow 0.09, displays 0.06. The sun's rim runs only under a sun from the side
or ahead (not in the timed poses): a full-screen pass like the flash's rim, some 0.2 to 0.3 ms by its size; not measured.

## Judged

Gemini (`node tools/judge.mjs --dir gallery/cockpit3d --gemini --report judge-r<n>`), three runs each, the 3x pictures, the
same neutral manifest. Overall, mean of three runs (pass 1 judged from its stills, `cp-b-v1-stills`):

| pose | pass 5 (instruments) | refined pass 4 | pass 4 | pass 1 |
| --- | ---: | ---: | ---: | ---: |
| rest | 8.00 | 7.67 | 8.00 | 7.33 |
| bank-lock | 8.33 | 8.00 | 7.33 | 6.00 |
| shield-hit | 8.00 | 7.67 | 7.33 | 6.33 |
| sun-low | 8.00 | 8.33 | 8.00 | 7.67 |
| lean | 7.67 | 8.00 | 7.33 | 6.00 |
| comm | 8.33 | 8.00 | 8.00 | 7.67 |
| mean | 8.06 | 7.94 | 7.67 | 6.83 |

Pass 5's runs are `judge-i1..i3` (pass 4 refined: `judge-r1..r3`); the painted references 6.22 in them. No worst point of
pass 5 is about the instruments; several best points name the "readable" dash and instrument console.

The painted references: 5.89 (these runs). Not one of the refined stills' worst points is about the cockpit's hands,
bow, flash or screens: they are the world outside (the station's noisy pixels, the enemy's silhouette), the lean read as
"upright" (the head leans, not the ship), "no cast shadows" under the low sun, and once the combiner's frame.

## Next

- The instruments' pictures could scale with the framebuffer (the annunciator's cells are fixed at 17 x 8 today).
- A shadow pass for a sun from the side front (bands across the dash) if a pose ever has one.
- The canopy panes' tint costs 0.3 ms for a faint tint; a cheaper glass (or none on the small panes) would pay for more.

## Making a new cockpit

Give each fighter, shuttle and transport a cabin designed for its own hull and race. Start with the per-race glazing,
dash and bridge notes in [design.ts](../src/ui/cockpit/design.ts) and the race descriptions and class definitions in
[races.ts](../src/game/races.ts). Shape the canopy, instrument furniture and trim around that language and the
purpose of the hull. Ships are metal. Use seams, bevels, fasteners and vents in the plating. Keep stone, brick and
masonry out of the cabin.

The pilot is always human and wears the same leather gloves. Toe the main screen housings in toward the pilot and
leave enough room on their keystone glass for the pictures at their native pixel size. Keep a clear forward opening
over the ship's own bow. The aim ring should fit on the combiner at full lean, and the controls should clear every
display through their travel.

### Assemble the seat

Import from `src/game/cockpits/kit.ts`. Geometry uses right, up and forward in world units from the helm's rest eye.
Use convex, planar faces. The rest-view layout is 480 x 270 at 80 degrees and `F_REF` gives its focal length in pixels.

- `face`, `join`, `solid`, `block`, `slab` and `consoleShell` build the metalwork from the design's outlines.
  Use `ribPath` or `rib` for the canopy frame and `pane` for glazing. `strip`, `stud`, `vent`, `lamp` and
  `placardPlate` add trim and fittings. A placard anchor supplies its engraved text and two letter colours.
- `screenHousing` takes a mapping from across/down/depth to the toed-in housing's 3D coordinates. Tag the main
  display faces 0 and 1 and use `radarDish` for display 2. Set the main picture size and radar diameter for the seat.
  The renderer fits the pin once and draws the live pictures at one texel per pixel with parallax.
- Put the annunciator, ARM / SPC / RDY, NAV and speed strip anywhere they fit with `instrumentWindow`. Supply a
  `plane` and an `Instrument` with its centre in pixels relative to the rest view's centre. Positive y is down.
  Tag each glass face with `FIRST_INSTRUMENT + index` in the design's instrument list. `jewelLamp` uses the same
  placement convention. Reserve inks 1 through 4 for status lamps and use 5 through 8 for signal jewels.
- `buildControls(stickPivot, throttlePivot)` places the human hands and their controls. An optional paint function
  recolours the hardware. `combinerFrame` frames a convex outline whose first edge is the foot. Its inverse
  projection callback takes normalized right/up coordinates and returns a point on the glass. Return the outline
  and the projector anchor in the design so the renderer can clip the sight and place the beat strip.
- Build the bow's facets and livery from the target hull's geometry. `bowTransform` turns hull coordinates relative
  to the eye into cabin coordinates using the helm's tip from `seat.ts`. `bowPlating` adds parallel section facets
  and strips. For tapered sections project their own vertices and use `face`. Supply `bowCut` in hull texels
  relative to the hull pivot and choose `bowNear` so the bow depth stays behind the cabin.
- Supply a screen style and packed light colours using `hex()`. `shadeTable` caches a race's shade function at the
  renderer's twelve bands per unit of light. The renderer applies screen and lamp spill, the directional shield
  flash and the raking sun rim with the seat's geometry.

### Register and check it

Create `src/game/cockpits/<race>.ts` and export a `CockpitDesign` for each seat. The design supplies its screen
style, main picture size and bow cut, plus a `build()` function for its cabin, bow, controls, display and sight
anchors, and lighting. Add a `[R_RACE, C_CLASS, design]` entry to `cockpits/index.ts` for each exported seat.
The renderer builds each registered design on first use. Other seats use the painted cockpit.

```sh
npx rolldown tools/gallery/cockpit3d.ts --file .gallery/cockpit3d.mjs --platform node
RACE=3 CLS=2 node .gallery/cockpit3d.mjs
npm run test:views
```

The example selects the Ossar transport and writes to `gallery/cockpit3d/3-2/`. In PowerShell set
`$env:RACE = '3'` and `$env:CLS = '2'` before running Node. With neither selector, the gallery keeps its default
Helios fighter and output folder. The six poses have the same manifest format. A registered seat also gets painted
references, while an unregistered seat shows its current painted cabin.

The views suite iterates the registry. It checks the live pictures at rest, hand clearance through 27 poses, the
ring at full lean, a directional shield hit, a visible fine bow, low-sun lighting and the 4 ms cabin-and-hull
budget at 480 ? 270. Use the gallery's frame timings for the cost of the full scene. Inspect the 1x stills for
legibility and the 3x views for geometry where the head has moved.

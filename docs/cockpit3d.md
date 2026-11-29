# Helios fighter polygon cockpit

The Helios fighter's helm (race 0, class 0, the only seat changed) is drawn as polygon geometry round the pilot's eye,
through the real camera, depth tested with the world. Every other seat keeps the painted interior (`test:views` checks
them to the pixel). The mesh draws after the scenery, own hull and shield ripple and before the HUD; her fine bow draws
with her hull.

This is prototype B, pass 4. The user picked B's look ("I actually like what you have done with this one ... having the
screens tilted inwards makes it feel more like a cockpit"; "Ships don't have bricks"), so pass 4 keeps it (clean
bevelled metal panels, the canopy struts with their gold fasteners, the screen housings toed in toward the pilot, the
side consoles, the radar ring in the middle, the warm tan and gold, the open view) and fixes what B got wrong.

## Files

- `src/game/cockpitMesh.ts`: the cabin's faces (canopy, glazing, dash, housings, consoles, radar dish, lamps,
  combiner) and the face helpers (`face`, `join`, `block`, `rib`, `strip`, `solid`).
- `src/game/cockpitGloves.ts`: the stick, the throttle and the gloved hands on them (pivots, poses).
- `src/game/cockpitBow.ts`: her fine bow (`buildBow`, `BOW_CUT`).
- `src/game/cockpit3d.ts`: per frame: the cabin's frame, the light, the screens' pictures, the controls' poses, the
  sight, the flash's rim; `drawBow`; `warmShade`; `cockpitStats` (where the time goes).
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

## Hands and controls

`cockpitGloves.ts` (the boot and quadrant shapes started as Codex's; the hands were redone for the read). Eight-sided
prisms throughout. The right hand on a side stick (pivot 0.405, -0.975, 0.93): ribbed rubber boot, shaft, gold collar,
dark grip leaning forward with a gilt ring and a head, the hat, a red trigger on the inboard front. The left hand on the
throttle (axle -1.15, -0.925, 0.94): the quadrant with gilt rails and ticks, the lever, a chunky handle with a gold cap
and an amber button. The gloves are ivory leather (the Helios ivory; dark gloves vanished into the umber floor): each
finger a separate prism with a lighter top and an umber underside, a dark line between each two (the grip shows
through), a gilt stud on each knuckle, the thumb over the grip; a gold cuff, the plum flight-suit sleeve with an orange
piping. The stick tilts with steer and pulls back with thrust; the index finger curls onto the trigger while firing; the
throttle swings forward with the speed asked for. Everything is drawn 1.4 times its built size about the pivots.

The hands sit under the screens: their tops are as high as `test:views` lets them be (no hand pixel in a picture, head
at rest or leaned into a hard turn either way, the stick over either way, the throttle back to boosting).

## The gunsight

A small lancet of clear glass on two slender gilt posts over a projector on the glare shield's lip (`COMBINER`). The
glass is stamped each frame (`MeshRaster.stamp`); only what is brighter than the sky behind it takes a faint tint of the
sight's amber, so space stays black through it. The dotted ring, its four ticks and the live pipper (`drawWidgetAt`:
closing with the lock, red with the lock in the guns' arc) are drawn at infinity on her nose's line, clipped to the glass;
the beat strip goes on the projector's face. The ring is at infinity, so its middle moves on the glass by the head's lean
(up to 0.2 across, 0.08 down): the glass is 0.58 wide, and `test:views` checks the ring's middle stays on it in a hard
turn either way.

## Light

- Each face: a fill (0.44, more under a sun high over her deck), a step up as soon as the sun reaches it and more full on,
  a little sky on faces turned up; banded to twelfths; shaded with `warmShade` (written by the local model,
  qwen3-coder-next, to a spec): under 1 toward umber, red kept longest and blue lost first; over 1 toward warm white.
  The world's `shade` darkens toward night blue and turned the tan grey and the gold olive.
- The screens and the lamps glow on the faces near them (worked out once per still face).
- **The shield's flash** from its side: a face's share is how far it stands on the hit's side (the far side none, the
  middle a little) times how much it faces the hit; it goes to a saturated cyan (#46d2ff) a couple of levels up, mixed
  up to nine tenths. Under a strong flash, `rim()` lays a white-cyan rim two pixels wide on the edges of the cabin that
  face the hit, on its side of the screen. In the gallery's hit the right third is 24 levels brighter and 55 bluer, the
  left third unchanged.
- Blasts light the faces turned to them with fire.
- Shadows: none. With the gallery's suns the canopy ribs' shadows fall forward of the dash or behind the seat, never
  across it; a shadow pass would have cost time for nothing seen.

## Her bow

`cockpitBow.ts`: her hull's nose (two coarse texels of gold) is left out of her hull from the seat (`SeatView.drawOwn`'s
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

`test:views` adds: the pictures land pixel for pixel at rest (0 pixels differ); the ring is on the combiner at rest and
its middle stays on it in a hard turn either way; her fine bow shows gold over the dash; no hand pixel in a picture
(27 poses: head at rest and leaned either way, stick over either way and firing, throttle back, cruising, boosting); the
stick follows the steer; a shield hit from the right brightens and blues the right third and leaves the left; a low sun
changes the cabin; and, as before, near clipping, depth, glass, perspective-correct sampling, the Helios-only selection
and every other seat to the pixel.

Frame time, 480 x 270, the gallery's scene, best of five 60-frame runs, painted and polygon alternating; "turning": her
hull swings every frame. This machine is noisy (the same build moves 0.5 ms between runs), so B's first pass
(d31d86c, built from git into a scratch folder with the same timing code) was timed in the same sessions:

| ms over the painted cockpit | held still | turning |
| --- | ---: | ---: |
| pass 4, last session (rest, bank-lock; 2 runs) | +1.09 to +1.34 | +1.14 to +1.37 |
| pass 1, same session, alternating | +0.74 to +1.19 | +0.95 to +1.14 |
| pass 4, every run today (6 runs) | +1.07 to +2.00 | +1.14 to +2.16 |

In the last session the painted cockpit took 2.79 to 3.27 ms a frame and pass 4 3.94 to 4.50.
Within the 2 ms budget in every run but one (turning, +2.16, on a busy machine); about 0.2 to 0.6 ms more than pass 1. Where it goes (`STATS=1`, ms a frame): cabin faces
0.44, canopy glass and sight 0.41, hands and controls 0.20, screens' pictures 0.09, bow 0.08, displays 0.05.

## Judged

Gemini (`node tools/judge.mjs --dir gallery/cockpit3d --gemini --report judge-run<n>`), three runs, the 3x pictures, the
neutral manifest. B's first pass (its stills, `cp-b-v1-stills`) was judged three times with the same manifest. Overall,
mean of the three runs:

| pose | pass 4 | pass 1 |
| --- | ---: | ---: |
| rest | 8.00 | 7.33 |
| bank-lock | 7.33 | 6.00 |
| shield-hit | 7.33 | 6.33 |
| sun-low | 8.00 | 7.67 |
| lean | 7.33 | 6.00 |
| comm | 8.00 | 7.67 |
| mean | 7.67 | 6.83 |

The painted references: 5.94 (pass 4's runs), 6.17 (pass 1's). Pass 1's first complaint in every still was the bow ("flat,
blocky, untextured"); no pass 4 still is faulted for it. What Gemini still asks of pass 4: the shield hit "reads mostly as
ambient cyan light" (an impact flash at the glass, not only the light on the cabin), the world outside (the station's
noisy pixels, the enemy's silhouette), and a typed-out comm line cut mid-word (the COM page types its line out).

## Next

- The hands are small and low: the screens' pictures come down to row 235 and the hands may not cover them in any lean,
  so a hand is some 30 pixels of the bottom rows. Smaller pictures, or housings a little higher, would buy them room.
- A shadow pass for a sun from the side front (bands across the dash) if a pose ever has one.
- The canopy panes' tint costs 0.3 ms for a faint tint; a cheaper glass (or none on the small panes) would pay for more.
- To model the others: a race is a palette and shade, a window outline, housing shapes and bezel motif, hand and glove
  colours; a hull is a layout (screen places, stick or yoke), a combiner sized to its seat's lean, and a fine bow in its
  livery (its own `BOW_CUT`).

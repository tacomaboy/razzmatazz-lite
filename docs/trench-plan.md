# The Seam: a trench run before the Ashgrave

The request: a trench-run attack as part of the story. Built as our own set piece: a run down a long cut in
a huge pre-collapse hull to put one shot through one weak point, timed to the music. This is the design as
built (23 November), on `cx-trench`.

## Names
- **THE SPINDLE**: a pre-collapse hull lying in GRAXIS's ring (ORIGIN REACH), "longer than the ring is
  wide". Corwin's cache is inside it; Halvarn docks the Ashgrave there and its ward comes up round him.
- **THE SEAM**: the long straight cut down the Spindle's back, the only way in under the ward.
- **THE BELLOWS**: the vent the ward breathes through, a column in a round well at the Seam's north end.
  Its shutter opens on the first beat (the downbeat) of every bar for a short window.

## Story (src/game/story.ts)
- New beat `trench_run` (chapter 5, stage 10, `sector: 0`, contact Locke, trigger `'trench'`, target THE
  SPINDLE, `failOnDeath`, failText THE CACHE WOKE). Every road that went to `ashgrave` now goes to it:
  `mara_run` (next and fail), `shard_taken`, `last_call`. It goes on to `ashgrave` when the Bellows is hit,
  and to `end_escape` on failure. The boss fight and the five endings are unchanged.
- Locke's lines: the cache is a door in something far older; the Spindle; who holds the shard (`hunted:fail`
  or `sold_out`: Halvarn has it; else he is cutting in without it); the Bellows opens once a bar; then the
  echoes: `redeemed` ("Don't make a liar of me"), `hive:proof` (Corwin's recorder kept every turn of the
  Seam), `mara_run:fail` (Mara watching from a borrowed pod). Replies: HOW WIDE IS THE SEAM? / AND IF I MISS?
  / ON MY WAY.
- `Story.onEvent('vent')` resolves it; `onEvent('woke')` fails it and sets `trench:woke`; being shot down
  fails it through `failOnDeath`. Journal: "PUT A SHOT THROUGH THE BELLOWS. THE SPINDLE'S WARD FELL." /
  "HALVARN OPENED THE CACHE BEHIND THE SPINDLE'S WARD."
- `end_escape` now opens on Locke watching the ward flare (`trench:woke`) or finding Razz's beacon (shot
  down), and says Halvarn opened the cache inside the Spindle (`trench_run:fail`) instead of "jumped out with
  the shard". `ashgrave` gains Halvarn's line after the ward falls ("The Ashgrave was never built to hide").
- The waypoint: the Spindle's middle in GRAXIS's ring (THE SPINDLE (GRAXIS RING)), from elsewhere the gate home; in the Seam, THE
  BELLOWS. The objective text and journal work off the beat as before.

## Getting there
- `world/surface.ts`: the Spindle is the last `SURFACES` entry (`trench: true`, planet THE SPINDLE, hung on
  GRAXIS so the climb comes out over its ring, no air, `TRENCH_SURFACE`, `isTrench`). Its `Surface` bakes
  nothing (the hull is drawn analytically). Its pseudo-sector is named THE SEAM.
- Over the Spindle's hull in GRAXIS's ring (`overSpindle`: inside its outline seen from straight above, plus
  `SPINDLE_MARGIN` = 220; slow) while the Seam is wanted (the story's beat,
  or always in a world without a story, i.e. a session's sandbox) the prompt is ENTER - DESCEND TO THE
  SPINDLE: the planets' descent, the whole party together. No climbing out mid-run; no warp ("NO ROOM TO
  WARP IN THE SEAM"); no traffic; the Ashgrave's spawn waits until the party is out.
- Afterwards the Spindle throws the party clear (the climb sequence) back over GRAXIS: after the ward has
  fallen (5.5 s), the cache woke (3.5 s), or Razz was shot down on the story's run.

## The run (src/game/trench.ts)
Geometry (the trench surface's own space, ships on z = 0):
- The Seam: axis x = 5120, half-width 230 (460 wide), from its closed south end at y = 600 for 7600 to the
  well. The hull's top is z = +90 (the walls rise past the ships), the floor z = -520.
- The well: radius 900, the Bellows' column (radius 70) in its middle; its open face looks south down the
  Seam (a shot must arrive within 60 degrees of it).
- Walls hold every ship in: her hull is a chain of three circles (middle and toward each end), pushed back
  inside, a hard contact scraping her (1.2 to 12% of hull and shields, shields first) and a long hull is
  turned back along the Seam rather than left wedged.

Hazards (laid out from the run's number, the difficulty and the gap, the same on every machine):
- Barriers every 470 to 700 from 1300 in to 650 short of the well: plates from the floor up through the
  flight plane leaving a gap that slaloms side to side. The gap is the tune's, or the party's widest beam
  + 50, whichever is wider (a dreadnought, beam 403, gets 453 of the Seam's 460: brutal but possible).
- Girders (1 to 3 by difficulty): two beams across the whole width above and below the plane; a ship in a
  barrel roll slips through the slot, anything else is stopped, and pilots can shoot one apart (260 hp:
  warships cannot roll). The Combine's fighters know the Seam: they ease toward each barrier's gap and pass
  girders.
- Rim guns (10 to 22): along both rims and round the far side of the well, each firing on its beats (every
  4th or 2nd) at the nearest pilot within 1300, shots coming down from the rim to the plane, leading by the
  tune. Pilots can shoot them out (150 hp) at the wall where they stand.
- Combine interceptors drop in behind the party: as the run starts, past halfway, and in the well (the
  tune's number plus one for each extra pilot).

The Bellows and the clock:
- Open from each bar's downbeat for the tune's window (beats). A pilot's shot or missile that reaches the face
  while it is open hits it (any pilot, guests included: the host decides). A shot on the shut shutter or the
  armoured flank sparks off ("THE BELLOWS IS SHUT - WAIT FOR THE DOWNBEAT").
- The HUD counts the beats to the next opening, 3, 2, 1, NOW (big, under THE CACHE WAKES IN N BARS), with a
  countdown tick and a lock tone on NOW for pilots within reach of the well, and a pad rumble on each.
- Bars: the tune's, or what the slowest hull needs (its run at 80% of top speed, x1.35, +10), in fours.
  Warned every 8 bars and each of the last 4.
- Overshoot and come round in the well (radius 900) for another pass while the guns and fighters fight on.

| | EASY | NORMAL | HARD | ACE |
| --- | --- | --- | --- | --- |
| rim guns / every n beats / damage | 10 / 4 / 9 | 14 / 4 / 13 | 18 / 2 / 14 | 22 / 2 / 17 |
| lead / scatter | 0.2 / 0.12 | 0.55 / 0.07 | 0.8 / 0.05 | 1 / 0.035 |
| interceptors a wave | 1 | 2 | 3 | 4 |
| narrowest gap | 210 | 160 | 130 | 110 |
| Bellows open (beats) | 1.5 | 1 | 0.75 | 0.5 |
| bars | 64 | 52 | 46 | 42 |
| girders | 1 | 2 | 3 | 3 |

At 116 BPM a bar is 2.07 s: NORMAL's 52 bars are 108 s for a 7600 run a fighter (top speed 135) flies in
about a minute.

## Drawing it (src/render/trench.ts)
`TrenchRenderer` stands in for the terrain. Each 2x2 block's middle ray is cast analytically (the top
plane, the cut's box and disc, the floor; no march) and each pixel meets that block's surface along its
own ray. A camera down in the slot (chase, cockpit) starts inside the cut and sees the walls rise past it.
Looking down (top-down, isometric) the near rim is cut away every other pixel where it hides the flight
plane, and hull in front of a ship is drawn every other pixel, so ships always show. The top is plated
(seams, grilles, hatches, glyphs, amber lamps on the beat), the rims hazard-striped, the walls ribbed and
ledged with a teal lamp strip along the flight plane (pulsing on the beat, rushing past in the chase and
cockpit views), the floor dark with an amber conduit whose pulses run toward the Bellows. Barriers,
girders and the Bellows (armour bands, a slatted shutter over a glowing core) are drawn over their own
screen patches, depth-tested. Space above (the sector's starfield), and the ward: a lattice hung at z 640,
a pixel wide, pulsing on each bar; when the Bellows is hit, a column of light blows up through it and the
lattice flares and breaks up; when the cache wakes it burns red. Rim guns are code-painted stacks.
The minimap is the Seam's outline.

Frame time (`npm run gallery:trench`, 320x180, median ms of the hull, boxes and ward vs VELLARA PRIME's
ground pass): top-down 1.3 vs 1.2, isometric 2.2 vs 1.0, chase 2.2 vs 1.3 (0.9 to 2.3 across runs), cockpit
1.1 vs 1.1. Second pass, with the Seam's framing (mid-run): top-down 1.4 vs 2.4, isometric 1.8 vs 1.8, chase 1.4
vs 2.1, cockpit 1.0 vs 2.0 (this machine is noisy: the reference pass moved from 1.0 to 2.4 between runs).

## The camera in the Seam (game/cameraRig.ts, main.ts)
- `CameraRig.followSeam(yaw | null)`, called each frame by main.ts with the Seam's axis (yaw 0: it runs north)
  while the run is on (`trench.active`, phase TR_RUN, the pilot's ship alive, not landed), else null. Going in
  switches to THIRD-PERSON unless the pilot is in FIRST-PERSON; when the run ends (the Bellows hit, shot down,
  off the surface) the view they had before comes back, the way the warp borrows the cockpit and gives it back.
- A pilot can still pick TOP-DOWN or ISOMETRIC in the Seam. There both turn to look up the trench (the run up
  the screen; Q/E and the free camera still turn it), pull back (zoom 0.34 isometric, 0.3 top-down, times the
  wheel's zoom, a little further for big hulls) and set the target a fifth of the screen ahead of the ship, so
  she rides low with the trench running on above her. Top-down leans forward to 66 degrees so its perspective
  reaches on up the cut (straight down, a landscape screen showed only a short stretch). Looking along the
  Seam the walls stand to either side and never come between the camera and the ship; hull that does (the
  closed south end, the well's rim) is cut away every other pixel by the trench renderer, as before.
- The ward's lattice hangs between the isometric camera and the whole run: drawn much fainter there. (Its
  dither never thinned it before: the Bayer test compared 0..1 thresholds with the density times 16. Fixed.)
- Stills: `seam_{mouth,mid,well}_{top_down,isometric,third_person,first_person}` in gallery/trench/.

## The Spindle in space (world/spindle.ts, render/spindle.ts)
- Where: `spindleFrame()` lays the hull along a chord of GRAXIS's (tilted) ring on its lit north-west side, its
  middle at the ring's middle radius and its ends at the outer edge: about three times as long as the ring is
  wide, its beam 0.42 of the ring's width. The well end faces north-east.
- Shape: a long flattened ellipsoid cut flat along its back, cast per pixel through the planets' background
  camera (the gas giant's parallax and depth band; depth-tested against it and the ring, so it lies in the
  ring). The deck: old plating with patina, the Seam a dark cut down it with teal lamps on its rims and hazard
  edges, the Bellows' well at the north-east end with its amber core, two rows of amber lamps (half blink on
  the beat). The flanks: banded light, ribs, a row of teal lights at the waist pulsing on the beat.
- The ward: a larger shell (1.06 x its length, 1.9 x its beam, 2.8 x its height), dithered: its rim glows and a
  coarse diamond lattice pulses on the bar. `World.spindleWardUp()` is false once the Bellows has been hit this
  session (`Trench.wardDown`, set on the host and on guests from the wire) or the story has `trench_run:ok`;
  main.ts sets `planets.spindle.ward` from it.
- Outline and depth are per pixel; colour once per 2x2 block per surface met; the ward lattice once per block.
- Like the planets it lies far below the flight plane (about 1,900), so in the isometric and chase views it
  shows where parallax puts it (isometric: ahead of where it lies). The waypoint and the ENTER prompt follow
  its outline seen from straight above, as the planets' descents do.
- Frame time (`npm run gallery:trench`, 320x180, median of 12): 0.03 to 0.4 ms in the approach stills, 1.2 to
  1.6 ms with the hull filling the screen from straight above, against GRAXIS and its ring's 0.5 to 1.8 ms in
  the same stills.
- Stills: `spindle_approach_{top_down,isometric,third_person}`, `spindle_over_{...}` (where ENTER is up; the
  gallery throws if it is not, or if it is up on the approach), `spindle_ward_down`.

## Net
The trench is a surface (a pseudo-sector), so the party goes down and comes up together (the descent's
machinery and wire). The host's run rides on the sector wire as `tr` (phase, bars left, difficulty, gap,
rim guns and girders standing as bits, who hit the Bellows, the run's number, its bars in all), four times a
second when it changes; a guest lays out the same Seam from it and works out the shutter from its own beat
(guests keep the host's bars). The walls hold a guest's own ship on the guest too (no fight with the host's
push-back). Rim guns' shots carry `TRENCH_GUN_ID`, a phantom owner both sides know. PROTOCOL 25.

## Practice
- OPTIONS > COMBAT TESTS: THE SEAM: TRENCH RUN PRACTICE (scenario `trench`, also `?scenario=trench`): a
  fighter dropped at the Seam's mouth, never saved. The balance simulator skips it.
- Console: `razz.trench()` drops the party at the mouth with the run started (`World.practiceTrench`). A
  practice run settles no story unless the story is at the Seam.

## Tests and pictures
- `npm run test:trench`: only the Seam leads to the Ashgrave and every old way in reaches it; its routes;
  end_escape's lines; the descent over GRAXIS; the walls (a fighter flat out, the closed end, the well, a
  scrape, a plate stops / its gap passes, a girder stops / a roll passes; a dreadnought fits and is held);
  the rim guns fire only on beats and can be shot out; the shutter open from each downbeat for its window;
  shut, flank and rim-gun shots do not count, an open hit does; the story goes to the Ashgrave, which waits
  until the Spindle has thrown the party clear and then comes out; shot down and the bars running out go to
  end_escape; interceptors; and a session where the guest sees the same layout, countdown and shutter, and
  the guest's shot brings the ward down.
- `npm run gallery:trench` (gallery/trench/): the Spindle in space (the approach and over it in three views,
  the ward down), the descent, the Seam in four views at its mouth, mid-run and the well, a girder, barriers
  from above and the isometric view, rim guns firing, the Bellows open and shut in three views, the ward
  falling, the chart; then the frame-time comparisons (the Seam's passes, the Spindle in space).
- tools/story/world.ts goes through the Seam on its two routes to the Ashgrave; test:pads expects 25.

## Progress
- Done (23 November): story; surface def; game/trench.ts; render/trench.ts; World and main.ts hooks (prompt,
  objective, HUD count and bars, rumble, rim-gun stacks, sky); practice scenario and console hook; PROTOCOL
  25; changelog entry; test:trench and gallery:trench. Every listed suite prints OK, test:net with
  NET_SEEDS=6 passes, tsc and the build pass.
- Second pass (23 November): the Seam's camera (the chase view on entry, the old view back after; top-down
  and isometric framed up the trench, pulled back, looking ahead); the ward's dither fixed, and faint in the
  isometric view; the Spindle drawn in space in GRAXIS's ring with its Seam, lights and ward; the ENTER prompt
  and the waypoint follow the hull. test:trench checks the camera rules, that the hull lies in the ring and is
  longer than the ring is wide, no prompt over the gas giant itself, the prompt over the hull, the ward up and
  then down.
- Could follow: the hull in space is a background body (like the planets), so from the isometric view it shows
  ahead of where its ENTER prompt fires.

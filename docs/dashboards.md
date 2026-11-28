# The live dash

The user: "The first person dashboards need to be redone. They need to feel more interactive." The references
were three 1990s space sims (a trader, a combat sim, an early combat sim). What makes those cockpits feel
alive was taken, not their art, layouts, text or ships: screens that show the fight (the target's picture, its
shields and range), lamps that react, the pilot's hand on the stick, a face on the comm, readouts that move.

Before this, every dash was mostly painted panels with a few small live readouts: HUL / SHD / BST bars, a scope,
SPD and the target's name. The lamps blinked at random. Sheets: `gallery/cockpits/before-dash/sheet_*.png`.

## Options weighed

| | feel | race / hull fit | legibility | controls | cost | play | |
|---|---|---|---|---|---|---|---|
| A Live Instruments (many pages, a live 3D target, race phosphors, a beat strip) | 5 | 5 | 3 | 3 | 3 | 4 | 23 |
| B Hands On (hands, damage, a SET / KPS copy, an EJECT plate) | 4 | 3 | 4 | 4 | 5 | 3 | 23 |
| **C Live Dash** (two big three-page screens in the pods there are, safe inputs) | 4 | 4 | 5 | 5 | 5 | 4 | **27** |

Built: C, with A's live target picture, phosphors, beat bars, sweep and sparks, and B's hands, flinch and damage.
Left out: EJECT, SET / KPS readouts, lettered bezel button rows, a brownout, relighting the room, paging with
the left button (it fires), more than three pages a screen, faces for NPC hails, nine bespoke picture converters.

## The design, as built

Fixed meanings on every race's dash: **red** danger, **amber** caution, **green** ready, **cyan** shields,
**violet** jamming, **gold** boost, **white** a one-frame event (a white flash lasts three frames at most:
`screens.ts FLASH`). Blinks are 4 Hz at most. The bezels, lamp housings, phosphor and gloves are the race's.
Nothing new stands in the glass in the middle of the view (the fighter's combiner was already there).

### Small craft (fighter, shuttle, transport, freighter)

1. **The left screen** (SHIP / DMG / WPN), in the old status slot, `max(52, 0.15W)` by `0.17H`.
   - SHIP: her own ship (her picture seen from above, a little from her side, her nose to the right:
     `cockpit/picture.ts planPicture`; a plan nose up read as a raised fist or a cross at 24 px, so it was turned)
     inside a twelve-segment shield ring lit as strong as the shield, her nose at three o'clock on it and her
     starboard at six; the segment facing each live ripple flashes white then cyan; a red tick on the ring where
     each hull hit came from; hull % in big digits (green, amber, red blinking); SHD, BST, FUEL bars, each with a
     ghost of what was just lost, falling half a bar a second (their S, B, F letters left off where the rows are
     under six pixels apart).
   - DMG: her picture big, tinted by the hull, scarred where hits came in (the newest pulsing), and the systems
     (ENG SHD WPN RCT BRG) lit red while down.
   - WPN: a row per nose gun: the beat in four sixteenths, the sixteenths the gun fires on filled (green ready,
     dim still loading, amber with the aim outside the arc), the playhead underlined, a shot flashing white,
     its note value (1/8, 1/4); the rack: dark, amber filling with the lock, red locked, QUE while a launch order
     stands, else its reload bar; the special's bar, READY on the beat. At a warship's helm: a row a battery, a
     dot a mount filling as it reloads (a friend's colour where they work it, red when weapons are down), and
     the wing (out, seconds to the next launch, READY).
   - By itself: DMG for four seconds after a hit of a tenth of the hull or a system lost.
2. **The right screen** (TGT / COM / CRG), in the old flight slot (about 87 by 37 at 480 x 270), under the speed strip.
   - TGT: her own model rendered live (`cockpit/picture.ts`) as seen from the seat (her aspect across the line
     of sight, her bank), in the race's way of showing a picture (below); what she is and her name in her role's
     colour, her class first and then the words of her name that fit whole (FIGHTER ROGUE CLUTCH, FTR ROGUE; never
     a word cut in half); her
     range in big digits, the last one rolling, a closing (amber, down) or opening arrow; her shield in four arcs
     round the picture (bow up) flashing where shots land; her hull bar and shield line; the state: LOCKING
     (blinking), LOCK, SHIELDS DOWN - BOARD, DERELICT (over the picture's foot when the column is full). Corner
     brackets step in with the lock in four steps and close solid red when it holds. A new target wipes in
     through static; her death scatters pixels under KILL. Nothing targeted: an arrow to the nearest hostile
     and its range.
   - COM: the speaker's portrait at 1:1 (the same Portrait the comm panel draws: one face, one blink), the name,
     a voice line while the words come out, the line so far. Idle: the feed's last four lines, each cut to whole
     words with a dot where it stops short.
   - CRG (shuttle, transport, freighter): HOLD n/cap, a bar a good while they fit and the rest in one row (+2 MORE
     and their units, so the rows add up to the hold), where the tracked job goes (whole words).
   - By itself: TGT on a new target or a completed lock; COM while a line comes in, unless a hostile is locked,
     and back after. A page turned by hand holds six seconds against both.
3. **The speed strip** over the right screen: the speed as a bar with quarter marks, a caret at the speed asked
   for (top speed x forward thrust x the boost's push: gold past the top), the retro zone at its left lit amber
   while she backs, the speed in digits, four boost pips refilling a pip a beat, AUTO while an
   autopilot flies her.
4. **The scope**, where it was: contacts glow as the sweep passes and fade over the bar; the sweep goes round
   once a bar; the nose guns' arc as a wedge (amber with the aim outside); missiles coming in blink red with
   trails; the rim flashes where she is hit; violet snow while jammed.
5. **NAV** during a warp: rings closing on the middle as it charges, a charge bar, MASS LOCK in red while a
   hostile holds the drive (MASS on a NAV under 40 px: never LOCK alone, the target lock's word).
6. **The annunciator**: HUL SHD FUL MSL LCK COM (four cells, HUL SHD MSL LCK, when narrow; and on a
   Vex dash, two by two on its small claw under the map; on an Ixara one, a column left of its nav), each lit whole in its signal's colour
   with its label dark on it. The **master caution**, a 4 x 4 lamp in the race's shape on the left screen's
   corner: red with a missile in or the hull under 30%, amber with the shields down; any page press
   acknowledges it until something new or worse is wrong.
7. **The fighter's sight**: the pipper on the combiner closes as the lock builds and burns red with the lock held
   in the guns' arc; on the projector's face the beat in four sixteenths and the missile lamp. The **ARM / SPC
   plate** (it stands in for the special's readout that floats over the dash in the other views): its labels in
   the race's full glow on a dark face, the knees' shadow kept off it (and off the scope); ARM lit green in the
   arc, amber out of it; SPC the special's lamp, its word (RDY green on the beat, ON gold, CHG white) and its bar.
   On a Vex, Dreyne or Ixara dash it is right of the stick.
8. **Haulers**: the overhead panel's lamps read power, boost, engines, fuel, comms and lock, labelled
   so on every race's panel (PWR BST ENG FUL COM LCK; only a transport's
   roof is tall enough for the panel); a shuttle's ROUTE screen the tracked job and the fuel; a transport's HOLD
   board its bays lit as the hold fills (contraband amber), its load and trim gauges, and the hold camera's
   crates a stack a good; a freighter's co-pilot screens the engines (with the thrust, gold while boosting) and
   the systems (red while down), and its quadrant's levers the throttle and the boost.

### Lamps and signals (`cockpit/sig.ts`)

Each frame main.ts (`cockpit/feed.ts`) sets one byte per signal, a mode (off, lit, beat pulse, 4 Hz blink,
one frame) and a colour. A lamp painted on a dash names the signal it shows (`Lamp.sig`, `Ctx.slamp`).

| Signal | Lit when |
|---|---|
| LOCK | amber pulsing while a lock builds, red when it holds |
| MSL | red, blinking, while a missile is coming for her (and `missileWarn` sounds as the first comes in) |
| SHD | cyan while up, pulsing under 30%, amber blinking when down |
| HUL | amber under 60%, red blinking under 30% |
| ARC | green with the aim inside the nose guns' arc, amber outside |
| BST | gold while burning, pulsing gold while refilling, amber blinking when spent |
| JAM | violet blinking while jammed |
| FUEL | amber under 3 warp fuel, blinking at 1 |
| WRP | amber pulsing while the drive charges, red blinking when mass-locked, green in warp |
| PROMPT | green pulsing while ENTER would do something |
| SPC | green on the beat when the special is ready, gold while in use, white blinking while charging |
| WNG | cyan with the wing out, green on the beat when it can launch, red when the bay is down |
| COM | green pulsing while a voice is on the comm |
| AUTO | green while an autopilot flies her |
| PWR, ENG | power (red if the reactor is down); engines green under thrust, gold boosting |

WORLD PULSE off stops only the beat's ticking (a beat lamp is simply lit). The rest of the lamps are texture:
one pixel, dim, never red, ticking on eighth notes. Race props read the ship too: a Vex dash's sacs swell with
the lock and burn red when it holds; a Kaelos dash's facets are lit as strong as the shields and flare with a
hit; an Ixara dash's cells wake while the swarm is out; an Ossar compass reads her heading; a Dreyne dash has
a mission clock (`CockpitView.mission`: the time since she last left port, or came back from a loss) on its right
tower.

### Hands

One hand to a control (the old stick had both gloves on it and a third on the throttle). Each is a gloved fist
about 13 px across at 270 high, outlined in ink, its knuckles lit along the top and its fingers in two tones round
the grip, on a sleeved forearm that comes in from the frame's foot, the race's cuff at the wrist. The **stick** stands
right of the scope, its grip about 8 x 14: it leans with the steer and goes forward with thrust; the right hand
closes on it, the index finger squeezes while the guns fire, the thumb goes to the hat while a lock builds, a
target changes or a launch order stands; under an autopilot the hand rests on the knee. The **left hand** holds
the throttle beside the left knee at the speed asked for, in the retro gate while backing, the boost gate while
boosting. On a **yoke** (transport, freighter) both hands hold the horns; when the speed asked for changes the
left goes to the throttle (a freighter's quadrant) and comes back. Gloves are the race's. A co-pilot's control
follows the pilot's, and the co-pilot turns to the pilot while a call comes in.

### Damage (`cockpit/fx.ts`, `game/seat.ts`)

The head is thrown away from the side a hull hit came from (`SeatView.update`); the console on that side throws
sparks (two pixels, a white-hot head and a trail; eight of a pool of twelve to a hit) and its screen tears for two
frames; under 30% a hit may drop a screen into snow for 0.8 s, at most one every 4.5 s and never the one showing
the target or the damage page (the hull is read through the snow, and the master caution stays lit); a Morvak
pilot's fist (a light glove outlined dark, its sleeve down from above) thumps it back sooner and bounces back up
off it; under half the glass cracks, up to three cracks as the hull goes, mended at 90%.

Only what happens while the cockpit is looked at is news: after frames it was not drawn (another view, a menu),
or aboard another ship, the first frame learns where things stand, and a hull hit more than half a second old is
learned, not replayed (no stale sparks, tears, DMG page or KILL). The seat's flinch reads the hit's age the same way
(`SeatView.update(..., now)`), and the TGT page's closing speed starts again (`CockpitFeed`).

**The screens stay in the frame.** A lean of the head (a hard turn, a hit's flinch) carries the consoles, and the
screens on them, a long way sideways in the seat's real 3D. Each screen, and the annunciator, slides back in to stay
4 px inside the frame (the speed strip goes with the right screen), in a frame of its own while it is off its
painted bezel (`live.ts SLIDE`). The screens were also moved in from the edges where they stood closest (Helios,
Vex, Ossar, Kaelos, Morvak, Ixara; a bridge's side screens from 0.035 to 0.06 of the width).

### Comm

`contactPortrait` lives in `ui/portraits.ts` (CONTACT_LOOKS was there already; CONTACTS stays in `game/story.ts`,
which the game's side needs). The comm panel and the COM screen draw the same Portrait: drawn twice in a frame,
the second draw passes no time (`Portrait.draw`). The sources: the story's contact speaking; a teammate's chat
line (their Razz face, their colour); a hostile's hail (`world.tell(pilot, text, color, from)`, a name and a
voice, no face). In first person the comm panel is the words alone, in the gap between the dash's screens
(`commsRect` reads where they were drawn); where that gap is under 140 px it keeps its width and stands above the
screens' tops instead. Its reply choices are cut to whole words, and the reply hint shortens, or goes, where there is
no room. A hostile's hail has its name on the host only: a guest's feed line comes without `from` (protocol.ts is
unchanged), so a guest's COM page shows no hail. A guest's hull-hit ring takes laser-turret beams too (the mirror's
beam branch calls `hullHit`), so a guest flinches and scars from them as the host does.

### Bridges (frigate to dreadnought)

The side consoles carry the paged screens, 0.2 of the width by 0.19 of the height: TAC (the scope), DMG (the plan,
the systems) and WPN (the batteries' dots) on the scope's side; NAV, TGT and COM on the other. A Vex or Morvak
bridge has its scope on the right: the two consoles' pages swap sides with it, and Q still turns the left one.
Each station has a role (helm, gunnery, shields, engines, sensors, comm) and its main screen shows that one thing
(a speed tape, a reload ring, a shield bar, engine bars, a lock ring, a voice line), no words. ATTACK and FIRE CTL
show the target's picture on their scopes; FIRE CTL has a lamp a mount. A carrier's LAUNCH and RECOVER boards read
her wing. The dreadnought's plot table holds the target's picture as a hologram standing on its middle, scan lines
rolling through it. TAC's scope is as big as its glass allows, in the phosphor's full colour. The captain's armrests: the left
the master caution and the speed, the right a beat strip a battery. The crew answer: gunnery leans in on a salvo,
sensors turn to the lock, everyone lurches from a hit.

### Races

| Race | Bezel | Phosphor | Master caution | Picture |
|---|---|---|---|---|
| Helios | gilt, a lancet arch over the glass, a sun boss | amber | round | engraved hatching |
| Nadir | a bolted plate; the glass frosted at its corners | blue-white | a bolt-ringed square | lines |
| Vex | a ridged chitin rim with two hooks; both screens on the claw | amber-red | a sac | thermal |
| Ossar | an armoured visor, its brow striped and riveted | cyan, scanlines | square | raster |
| Thyren | a grown lens, a vein glowing round it | green | round | a breathing glow |
| Kaelos | a crystal octagon, its corner facets lit | pale cyan | round | lines (wireframe) |
| Morvak | a junked television (orange) and a mono monitor (green) | orange / green | square | CRT snow |
| Dreyne | a stepped gilt cameo, piano keys under it | cream on plum | a jewel | a sepia oval |
| Ixara | a hexagon in white enamel | teal | round | mosaic |

Each race's picture is one converter with the race's ramp and touch, not nine bespoke ones.

### Hulls

Fighter: everything above. Shuttle: both screens in the pilot's 85% of the panel (61 px), ROUTE, the co-pilot.
Transport: the HOLD board, the hold camera, the overhead panel, a yoke. Freighter: the co-pilot's ENG and SYS
screens, the quadrant, a yoke. Narrow (under 340 wide): one 52 px screen a pod; the right screen has TGT alone
and a call shows on it unless a hostile is locked.

### Data

`CockpitView` (src/ui/cockpit.ts) gained, all optional (a view without them draws quiet screens): dt, beat, pulse,
line, heading, set, steer, firing, inArc, arc, guns (weapon, pace, next), rack, lock, incoming, shieldHits,
hullHits, down, model, nearest, mounts, wing, comm, feed, cargo, fuel, warp, special, auto, mission, sig; the target
gained ref, cls, model, aspect, roll, closing, colour, state, ripples. `cockpit/feed.ts` fills one kept view from the world
(its arrays reused). The pages and where the screens were drawn are `cockpit/pages.ts dash` (rects for the mouse
and the touch layer). The world: `Ship.hullHits` / `hullHitN`, a ring of the last four hull hits (bearing,
time), set in `World.damage` on the host and the mirror; `fixedPace`, `rackBeats` and `BEAT_HZ` exported;
`world.tell(..., from)`; `Message.from`. protocol.ts is unchanged.

Files: `cockpit/sig.ts` (signals), `cockpit/pages.ts` (pages, presses, rects), `cockpit/screens.ts` (the pages,
the strip, the annunciator, the caution, the scope), `cockpit/picture.ts` (64 x 48 orthographic StackRenderer
pictures, the last 48 kept and looked up by number, one worked on a frame, a big model's drawn over several frames
in slices of at most 5000 texels (`StackRenderer.slices`), the nearest kept view of her, else her footprint, until
then; the own ship's picture from above, nose right), `cockpit/outline.ts` (footprints),
`cockpit/fx.ts` (what changed and what it sets off), `cockpit/feed.ts` (the view from the world); changed:
`cockpit.ts`, `cockpit/live.ts` (lamps, glows, hands, hauler and bridge widgets), `cockpit/kit.ts` (the race
bezels, signal lamps, the annunciator), `cockpit/design.ts` (the screens' places), `cockpit/dash.ts`,
`cockpit/hull.ts`, `cockpit/deck.ts`, `cockpit/races.ts`, `game/seat.ts`, `game/world.ts`, `ui/portraits.ts`,
`ui/menus.ts`, `ui/hud.ts`, `ui/gameMenu.ts`, `core/touch.ts`, `core/gamepad.ts`, `core/controls.ts`,
`audio/sound.ts`, `main.ts`.

## Controls

| | Turn a page on | Back | Notes |
|---|---|---|---|
| Keyboard | Q left screen, E right (a Vex dash: upper, lower) | `,` left, `.` right | In first person at a helm Q and E no longer turn the (hidden) camera |
| Mouse | right click on a screen | | tested before the ship pick; the left button never turns a page (it fires); the screens are not click regions |
| Pad | LB left, RB right (they arrive as Q / E) | BACK held + d-pad left / right | a gunner's LB / RB turn the camera as before |
| Touch | a quick tap on a screen | | it turns the page once a second tap could no longer come (DOUBLE_GAP): two quick taps on the stick's side are still the jink |
| Option | OPTIONS > DISPLAY > COCKPIT SCREENS: AUTO (they turn by themselves too) / MANUAL | | |

A page turned by hand holds six seconds against the automatic choice, and acknowledges the master caution.

## Frame time

The gallery's seat scenes (`npm run gallery:cockpits`, tools/gallery/seats.ts: four ships, a station, sky, sun,
the interior), best of five 60-frame runs, ms a frame. HEAD was run before and after this tree (two columns), this
tree with the old fixed readings (plain) and with the dash posed in a fight (`TIME_POSE=fight`: a target with
her live picture, a lock, guns firing, a hit, a missile coming in, every lamp lit).

| ms / frame | HEAD | HEAD again | plain | fight |
|---|---|---|---|---|
| 480 x 270 cockpit 3D | 2.67 | 2.73 | 2.76 | 2.79 |
| 480 x 270 bridge 3D | 3.25 | 3.27 | 3.24 | 3.32 |
| 480 x 270 bridge, dreadnought | 3.54 | 3.59 | 3.52 | 3.61 |
| 480 x 270 cockpit, banked | 2.37 | 2.38 | 2.42 | 2.48 |
| 507 x 234 cockpit 3D | 2.52 | 2.60 | 2.55 | 2.62 |
| 507 x 234 bridge 3D | 2.99 | 3.06 | 3.06 | 3.05 |
| 507 x 234 bridge, dreadnought | 3.28 | 3.36 | 3.34 | 3.41 |
| 507 x 234 cockpit, banked | 2.20 | 2.25 | 2.26 | 2.27 |

Against the two HEAD runs' mean, a fight costs 0.03 to 0.11 ms a frame (under the 0.15 budget); the turrets (no
dash) are unchanged. A target seen from a new angle costs one 64 x 48 render, at most one a frame; a capital's is
drawn a slice a frame (a dreadnought turning through every view: about 0.07 ms a frame, 0.10 at the 95th
percentile, where one whole render was 0.3 to 0.5 ms).

After the review's fixes (the own ship's picture, the hands, the screens held in the frame, the sliced pictures),
`TIME_POSE=fight` again, one run: 480 x 270 cockpit 3D 2.83, bridge 3D 3.35, dreadnought 3.62, banked 2.47; 507 x 234
2.62, 3.05, 3.37, 2.28. Against the HEAD runs' mean that is +0.13 ms at most (the 480 x 270 cockpit, within a run's
noise of the fight column above).

## Checks

- `tools/dash/test.ts` (`npx rolldown tools/dash/test.ts --file .gallery/dash.mjs --platform node && node .gallery/dash.mjs`; not yet a
  `test:dash` script, package.json being left alone in this pass):
  every race's every hull at 480 x 270, 507 x 234 and 320 x 180 draws both screens inside the frame, apart, riding
  the race's pods wherever they stand over the glass, none in the middle fifth over the lip, a narrow dash's about
  52 px; a bridge's side screens on its consoles, TAC on the scope's side; the pages by hand and back, the screens
  found under a point, the hulls' page lists; DMG on a heavy hit and back after four seconds, TGT on a new target,
  COM for a call and back, not while locked, a hand-turned page holding, MANUAL; the lamps and annunciator
  answering signals; a still drawing the same picture twice; the comm panel in a cockpit never over a
  screen nor out of the frame (every race and hull at the three sizes, short, long and choosing calls); a port hit tearing the left screen two frames and
  throwing sparks from the left; dropouts under 30% (a Morvak's thumped back sooner, the rest 0.8 s); cracks under half, mended at
  90%; one picture rendered a frame (the nearest kept view standing in), at most 48 kept; the world's hit ring and a hail's name; the seat's flinch;
  touch taps paging after DOUBLE_GAP and still jinking; frames of a fight leaving the heap where it was.
- `test:views`: the fighter's speed probe moved to the strip; the screens' places ride their consoles as the head moves.
- `test:pads`: BACK + d-pad left / right tap `,` and `.`. `test:touch`: a tap on a screen pages after DOUBLE_GAP; two are a jink.
- Stills (`DASH=1 npm run gallery:cockpits`, or the full gallery): `gallery/cockpits/dash_*.png`; sheets posed in a
  fight (`SHEET=... SHEETS_ONLY=1 SHEET_POSE=fight|calm|hurt|warp`): `gallery/cockpits/sheet_*.png`. `DASH=<regexp>`:
  only the stills it matches. `gallery/cockpits/dash_plans.png`: every race's fighter, shuttle, transport and
  freighter on SHIP and DMG, the own-ship pictures checked together.

## Progress

- [x] Lamps: `cockpit/sig.ts`, signal lamps (`Lamp.sig`, `Ctx.slamp`), texture lamps one pixel, dim, never red,
      on eighths; the annunciator lit whole; the master caution; the overhead panel, the arm plate, the board lamps;
      race props reading the ship; `missileWarn`.
- [x] Screens and inputs: `cockpit/pages.ts`, `cockpit/screens.ts`, the race bezels (`Ctx.dashScreen`), the layout in
      `cockpit/design.ts` (every race; Nadir's nav beside its screen, Thyren's right screen out on its lobe, the arm
      plate clear of each race's screens); Q / E, `,` / `.`, right click, LB / RB, BACK + d-pad, touch taps,
      OPTIONS > DISPLAY > COCKPIT SCREENS; the help's VIEW page and docs/controllers.md.
- [x] `cockpit/picture.ts`, `cockpit/outline.ts`; the TGT page; the plot table, ATTACK and FIRE CTL.
- [x] Hands (one to a control; the left reaching from a yoke), damage (flinch, sparks, tears, dropouts, the thump,
      cracks), the comm (one shared portrait, three sources, the panel words-only in first person).
- [x] Haulers: ROUTE, HOLD, the hold camera, the overhead lamps, the co-pilot screens, the quadrant.
- [x] Bridges: side screens (mirrored with the scope), station roles, armrests, FIRE CTL lamps, carrier boards,
      crew reactions.
- [x] `cockpit/feed.ts` (main.ts's view, kept and filled), `Ship.hullHits`, `world.tell(..., from)`.
- [x] Checks: `tools/dash/test.ts` (1781 checks), `test:views`, `test:pads`, `test:touch` additions; sheets
      before (`gallery/cockpits/before-dash/`) and after (`gallery/cockpits/sheet_*.png`, posed in a fight; the fighter
      also calm, hurt and warp); stills `gallery/cockpits/dash_*.png`; frame time above; the whole test list, `test:net`
      (and six seeds) and `build`.
- Left for later:
  - Not flown by hand (no dev server in this job): the reach of the left hand, the hold times, the page wipes and
    how often the screens turn by themselves are tuned from stills and numbers (`cockpit/pages.ts`, `cockpit/fx.ts`).
  - The brackets step with the lock's build in four steps, not on the lockTick sounds themselves; the thumb goes to
    the hat for a target that changed in the last 0.4 s; KILL scatters a burst, not her picture's own pixels.
  - Only a transport's roof takes the overhead panel; the races' lamp shapes show in the master caution, the rest of
    the signal lamps keep their painted housings.
  - The bezels' motifs (chitin hooks, facets, the visor's brow) are 1 to 3 px and the layout inside the glass is the
    same in every race: the races' screens differ by colour, glass shape and picture mode (pushed harder: thick
    engraved hatching, raster, CRT snow with a rolling bar, a sepia cameo with its oval, 3 x 3 mosaic tiles). Bigger
    bezel tops and a tab style a race are left for a pass of their own.
  - A guest's COM page shows no hostile hails (`Message.from` is the host's; protocol.ts unchanged).
  - Two lines name a hostile hailer today (RETURNS FIRE, WATCH YOUR FIRE); more of the world's lines could pass `from`.
  - No changelog entry (other work is landing alongside).

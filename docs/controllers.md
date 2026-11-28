# Game controllers

Razzmatazz plays start to finish on a pad (the browser's Gamepad API), with keyboard, mouse and touch
exactly as they were. The pad reaches the game the way it always has: as pretend keys for the menus
(`Input.tapKey` / `holdKey`) and as device frames for flight and on foot (`PadFrame`, `deckPad`), now with
a pointer, an on-screen keyboard, prompts in the pad's own buttons, rumble and a CONTROLLER options page.

Files: `src/core/gamepad.ts` (the reader), `src/core/rumble.ts`, `src/core/controls.ts` (classic stick,
aim-assist cone, saved settings), `src/ui/glyphs.ts` (button pictures in the font), `src/ui/prompts.ts`
(hints by device), `src/ui/osk.ts` (on-screen keyboard), `src/ui/padPointer.ts`, `src/ui/padLayer.ts`
(toasts, keyboard and pointer over every screen), `src/ui/padPicture.ts` (the options page's pad),
`src/ui/feedback.ts` (the form by pad), `src/main.ts` (wiring), `tools/pads/test.ts`, `tools/gallery/pads.ts`.

## The map (default buttons; Xbox names, the same places on any pad)

**Flight** (in a ship, at the helm or a gunner's turret)

| Control | Does |
|---|---|
| Left stick | fly: **point to fly** in TOP and ISO, **classic** in THIRD and first person (OPTIONS > CONTROLS > CONTROLLER > FLIGHT STICK: AUTO / POINT TO FLY / CLASSIC) |
| Left stick flick sideways / back | jink left / right (flares) / fast 180 |
| Right stick | aim out from the ship; a hostile within about 11 degrees of it takes the aim (assist). From the seat (first person, the turret) it pans a sight that stays where it is left; near the edge the seat turns after it; assist pulls it onto a hostile near it |
| RT / LT | fire / boost |
| A | the prompt (dock, land, jump, board, take command, descend, climb) |
| B / X | missile / special (held) |
| Y | next view (tap); held: a carrier or dreadnought launches the wing |
| LB / RB | turn the camera left / right (Q / E); a gunner too. In a cockpit or on a bridge: the left / right screen's page (docs/dashboards.md) |
| D-pad up | fast 180 |
| D-pad left / right | barrel roll left / right |
| D-pad down | reverse kick |
| L3 / R3 | journal / next target |
| BACK tapped | the map (tapped again, or B, closes it) |
| BACK held | the help (in a session: chat); B, START or BACK close it, LB / RB or the d-pad turn its pages |
| BACK held + d-pad up / down | zoom in / out |
| BACK held + d-pad left / right | in a cockpit: the left / right screen back a page (, / .) |
| START | pause menu |

The d-pad's maneuvers are the helm's: a gunner's d-pad does nothing. By touch a flick sideways rolls and a
double tap jinks, as before; in a cockpit a single quick tap on one of the dash's screens turns its page, once
the moment for a second tap has passed (DOUBLE_GAP), so two quick taps there are still a jink.

**On foot** (boarding, the hive): left stick walks (pushed all the way, or clicked in, runs); right stick
aims; RT or A fires (no aim: at the nearest crewman in sight); X uses; the d-pad works the hacking panel; B
backs out of a panel; Y the deck's view; START the pause menu; BACK chat.

**Menus and port**: d-pad or left stick move (repeating while held), A chooses, B goes back, LB / RB change a
setting (at a port counter: the tabs), X the screen's second action (F: refuel, recharge), Y the next page
(Tab), a trigger held is SHIFT (ten at a time at the market). START in port opens the pause menu (save,
load, options); BACK in port opens the journal. A screen's own keys get buttons where it has them: OUTFIT
X upgrade, Y to the armory, RT buy a spare, LT strip and sell; the journal X give up, Y track, BACK close;
the map Y its legend and BACK closes it. A **pointer** for what only a click reaches comes up only on the
screens that have such targets (main.ts `ptrOk`: the sector map's chart, the shipyard's paint and maker
arrows, OUTFIT's counter; never the pause or title menus, options, opening, changelog, confirms or any list
the d-pad walks), and only for a deliberate push of the right stick (past 0.6 for 0.2 s: a nudge or a
drifting stick never). A clicks where it is; any d-pad or left-stick step puts it away and moves the
menu's own highlight (A is the highlight's again); eight idle seconds put it away too. B and START always
back out (on the pause menu, either resumes).

**Typing** (pilot name, session code, chat, the feedback form): the **on-screen keyboard** comes up while
the pad is the device. D-pad / left stick move, A types, X rubs out, Y space, START (or DONE) is Enter,
B is Esc, LB / RB the arrows. A real keyboard still types, and using it puts the pad's keyboard away.

**The feedback form** (a page over the game): the d-pad moves between its parts, A presses a button, ticks the
box or starts typing into a field (the on-screen keyboard), B leaves the field or cancels the form. The
game underneath hears nothing from the pad while it is up.

## Audit

| Screen | What was missing | What it does now |
|---|---|---|
| Title "press any key" | a pad press did not count | any pad button starts it (browsers may still hold the sound until a real key or click) |
| Title and pause menus | hints in keys; mouse hover fought the d-pad | hints with button pictures; a resting mouse is ignored while the pad is in hand; system cursor hidden |
| Options | no controller settings | CONTROLLER (under CONTROLS) and BUTTONS pages (below) |
| Opening (race, hull, difficulty, dossier) | B (Esc) skipped the whole opening from the look and story scenes | B steps back where there is a step back, never skips; START skips; hints in buttons |
| Arcade intro | B skipped it all | START skips, B does not |
| Walk scenes, tutorial end card | key words | A |
| Tutorial prompts | pad words fixed to the default map | pictures that follow swapped buttons |
| Flight HUD prompts | "ENTER - ..." by pad | the prompt's button, as swapped |
| Flight on sticks | point to fly fought the turning screen in THIRD and first person; no aim assist; no zoom; no help | classic stick there (AUTO), point to fly over TOP / ISO; aim-assist cone; BACK+d-pad zoom; BACK help; pad help pages |
| First-person helm and turret seat | the right stick only aimed while held, from the centre | a persistent sight panned by the right stick (invert option), RT fires, the seat turns after it |
| Docking, port | START (Esc) launched the ship; no journal; OUTFIT's U / R / G / X, refuel F, x10 SHIFT, paint finishes unreachable | START pauses, BACK journal, screen buttons above, the pointer for paint |
| Bar talk, story replies, endings | digits and clicks named | d-pad + A |
| Journal | X give up, T track unreachable | X, Y; BACK or B close |
| Map, warp | K legend, chart clicks unreachable | Y legend; pointer on the chart |
| Jump routes, take-over confirm, boarding, hacking keypad, hive | (worked) | prompts in buttons |
| Pilot name, session code, chat | no typing by pad | the on-screen keyboard |
| Feedback form (DOM) | unreachable by pad; the menu underneath moved | the form by pad (above) |
| Changelog | wheel / drag only for some scrolling | d-pad scroll, LB/RB build by build, hints in buttons |
| Death, respawn | (automatic) | rumble |
| Several pads, hot-plug | first pad only; pads with fewer than 16 buttons ignored | the one last pressed; toasts on connect / disconnect; a pad lost in flight or on foot pauses |
| Worn sticks | a resting stick's drift could move menus and steal the device from the mouse | rest offsets learned, dead zone option, activity needs a real push |

## Prompts and glyphs

`keys(text, ctx)` rewrites a hint's key names into button tokens only while the last input was the pad
(`setPromptDevice`, set each frame from `Input.source`, which a key press or a real mouse move takes back at
once). The tokens are private-use characters followed by fillers, so every `textWidth`, centring and wrap
in the game measures them unchanged; the 3x5 font draws them as 7-pixel icons with a dark rim
(`drawGlyph`). The title and pause menus (canvas text) draw them through `fillGlyphText`. Pad kind by
`Gamepad.id`: `054c`, DualShock, DualSense, PlayStation give the shapes (cross, circle, square, triangle);
`057e`, Nintendo, Switch, Joy-Con, Pro Controller give Nintendo letters (B A Y X by position, L R ZL ZR,
minus, plus); anything else is Xbox (A green, B red, X blue, Y yellow, LB RB LT RT, view, menu).

## Rumble

`dual-rumble` on the pad in hand's `vibrationActuator`, silent where the browser has none. A weaker kick never
cuts a stronger one short. Own shots (light, a touch more on the beat), missiles, boost, hits taken by their
weight, the shield going down, explosions by how near, the warp's and a gate jump's pulses on every beat,
docking clamps and landing, the ship lost, being hurt on foot. OPTIONS > CONTROLLER > RUMBLE 0-100%.

## Options (OPTIONS > CONTROLS > CONTROLLER, saved with the other preferences)

FLIGHT STICK (AUTO / POINT TO FLY / CLASSIC), STICK RESPONSE (0.5-2, a curve), DEAD ZONE (10-40%), INVERT
SIGHT, RUMBLE, and BUTTONS: the pad drawn with its buttons for the pad in hand and what each does, and the
eight swappable actions (fire, boost, missile, special, use / prompt, view / wing, camera left, camera
right); stepping one onto a button swaps it with that button's owner, so every action always has a button.
RESET TO DEFAULTS. Backing out goes BUTTONS > CONTROLLER > CONTROLS > OPTIONS, from the title or the pause
menu. A map saved before the camera took LB / RB (it names jink left / right) loads as the defaults.

## Multiplayer

Nothing pad-only touches the protocol (still 24): a pad's frames become the same `Controls` keys and mouse
make. A guest or host on a pad plays the same; BACK held opens chat in a session.

## Checks

`npm run test:pads` (fake `PadLike` pads): glyph choice by id, prompts switching with the device, swapped
buttons in prompts and in flight, rumble calls on a fake motor, hot-plug and the last-pressed pad, drift and
the dead zone, non-standard pads, the flight map (BACK tap / hold / zoom, LB / RB camera, d-pad maneuvers, L3,
flicks, old saved maps, presses held across a mode change), the help closed by B / START / BACK with nothing
under it hearing the press, classic stick and the assist cone, the on-screen keyboard, the pointer (push and
hold, steps put it away, never where not allowed), the pause menu with a drifting and a nudged right stick,
and the title's OPTIONS > CONTROLS > CONTROLLER > BUTTONS and JOIN's code field driven by pad alone.
`npm run gallery:pads` renders stills to `gallery/pads/` at 480 x 270 (saved 3x).

Only a real pad can check: rumble strength and feel; whether a browser counts a pad press as the gesture that
unlocks sound (Chrome does not: the title may stay silent until a key or click); the feel of the classic and
point mappings and of the assist; non-standard pads' axis layouts; IMPORT SAVES and SHARE INVITE (the
browser wants a real click for a file picker and the clipboard).

Fixed after: the gunner's battery choice (A / D / S, or the left stick) never reached the world while crewing,
even by keyboard (`flying` is false while crewing in main.ts); the flight keys and the stick now pick the battery.

Changed after the first play with a real Xbox pad (2026-11-23):
- **Stuck in the menus.** BACK opened the help; there B's Esc fell through and opened the pause menu, RESUME
  left the help up, and B opened the pause menu again, round and round (only BACK closed it). Now B, START and
  BACK close the help (`helpCloses` in ui/hud.ts) and the Esc is taken, so nothing under it pauses or backs
  out. Overlays checked for the same leak: the journal, map, jump and warp menus, chat, confirms, the
  on-screen keyboard and the feedback form each close on a press nothing else in the frame reads (the game's
  input chain is one if/else). And a button held when the pad changes mode (a menu closing onto flight) is
  unheard until let go (`PadReader` `stale`), so the B that closed a menu does not fire a missile, nor the
  BACK that closed one open the map.
- **"Another menu" on A.** Any right-stick touch brought up the pointer, then A clicked whatever it was over
  and the d-pad hopped it. Now the pointer exists only where main.ts allows it and only for a deliberate push;
  steps put it away (above).
- **The flight map** (above): LB / RB the camera, the left stick's sideways flick a jink, the d-pad the 180,
  rolls and the kick, BACK tap / hold the map / help, L3 the journal. BUTTONS: CAMERA LEFT / RIGHT replace
  JINK LEFT / RIGHT. CONTROLLER moved under CONTROLS.

## Progress
- [x] core: pad reader v2 (pad choice, non-standard pads, drift, dead zone, sensitivity, bindings, hot-plug events)
- [x] glyphs in the font, prompts by device, the help by pad
- [x] pad pointer, on-screen keyboard, feedback form by pad, docked START = pause, opening B never skips
- [x] flight: classic/point/auto, aim assist cone, first-person sight, BACK+d-pad zoom, BACK help/chat
- [x] rumble and its hooks
- [x] options: CONTROLLER and BUTTONS pages
- [x] screen audit and fixes, hint strings through `keys()`
- [x] `npm run test:pads`, stills (`npm run gallery:pads`), this doc
- [x] final full test run and build: every suite OK, NET_SEEDS=6 6/6, build OK
- [x] real-pad fixes: help closes on B / START / BACK (no leak), pointer only where allowed and deliberate,
  stale presses across mode changes, new flight map, CONTROLLER under CONTROLS, help / prompts / picture /
  tutorial / header text, test:pads cases
- [x] full run of every suite and the build after the real-pad fixes (all OK, NET_SEEDS=6 6/6); stills
  re-rendered and looked at (help pages, the pad picture; the canvas menu pages are not in the stills tool)

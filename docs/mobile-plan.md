# Mobile web: plan

Status (2026-11-21): phases 0, 1 and 2 built (see "As built" at the end); phases 3-6 to come.
As first written: The game already loads and runs in a phone browser and
its menus mostly work, because a tap arrives as an emulated mouse click. What is missing: any way to
fly (everything in flight is keyboard plus mouse), a keyboard for typing names, session codes and
chat, and the phone-specific chores (gestures the browser would otherwise take, sound unlocking,
screen size, speed).

## Where the game stands (what this builds on)

- `src/core/input.ts` listens to keyboard and mouse events only. No touch or pointer events, and the
  page does not stop the browser's own gestures (pinch zoom, pull to refresh, long-press menus).
- Flight controls are assembled in `src/main.ts` into a `Controls` value (steer, thrust, boost, fire,
  missile, aim point) that the world consumes; the host gets a guest's the same way. Touch can produce
  that same value: nothing in the simulation or the network has to change.
- Maneuvers come from key rhythms (`src/game/maneuvers.ts`, `ComboReader`); the camera from Q/E,
  the mouse wheel and keys 1-4; actions from single keys (Enter, F, Z, M, J, T, H, Esc...).
- Menus, port scenes, the jump and warp menus, the journal and the boarding keypad already have click
  regions (they work by tap). The title and pause menus are drawn on the sharp-text overlay; the
  framebuffer is a low-resolution software render scaled up.
- On foot (boarding) the controls are WASD to walk, the mouse to aim, a button or Space to fire,
  and E to use things.

## Decisions (made 2026-11-21)

The user's answers to the questions below:

- **Flight controls: point to fly**, as recommended (floating left stick: direction = heading on
  screen, push = throttle, pull back = brake; right side holds to aim and fire; BOOST, MISSILE,
  SPECIAL; a context button for the current prompt; maneuver gestures; pinch zoom, twist to rotate,
  VIEW; MAP, JOURNAL, CHAT (sessions) and PAUSE buttons).
- **Aim assist on touch: yes. Game controllers: yes, in the same pass.**
- **Orientation: landscape, and foldables must work.** The user plays on a Samsung Galaxy Z Fold 7:
  a tall narrow cover screen (about 21:9 or wider held sideways) and a near-square inner screen
  (about 2184 x 1968). So the game asks to be turned only when the screen is clearly portrait
  (height > 1.15 x width); a near-square screen plays either way up; folding or unfolding mid-game
  re-lays everything out at once with nothing lost; the HUD and touch controls hold from 21:9 to 1:1.
- **Relay server (TURN): not in this pass** (phase 6, only if needed).

## The questions (recommendations in bold)

1. **Flight control scheme. Recommended: "point to fly".** The left thumb drags a floating virtual
   stick: its direction is where the ship should head (on screen, so it works in every camera view),
   how far it is pushed is the throttle, and pulling it back past the centre brakes. The right thumb
   aims and fires: touch and hold anywhere on the right half to aim there and fire while held. Big
   buttons by the right thumb: BOOST, MISSILE, SPECIAL. The alternative, "classic", puts the keys
   on screen (rotate left/right, thrust, brake): it is closer to the keyboard game but awkward under
   thumbs.
2. **Orientation. Recommended: landscape only**, with a "turn your phone" screen in portrait. The game
   is drawn wide; portrait would need its own HUD layout.
3. **Aim assist. Recommended: yes, on touch only.** A soft pull toward the nearest hostile inside a
   cone around the aim point, so fingers do not have to be precise.
4. **Game controllers. Recommended: yes, in the same pass.** The browser's Gamepad API works on
   phones with Bluetooth controllers, and on desktop too; it feeds the same `Controls`.
5. **Relay server for mobile data (TURN). Recommended: plan for it.** Phones on mobile networks often
   sit behind carrier NAT, where direct WebRTC connections fail more often than on home Wi-Fi.
   A TURN relay (Cloudflare offers one, billed by traffic) fixes that. The cross-network join test
   still pending from the hosting setup will show how much it matters.

## Phases

Each phase ends playable on a phone, with desktop unchanged.

### 0. Groundwork

- **Input sources.** Split input into sources that each produce the frame's `Controls` and actions:
  keyboard and mouse (today's code, moved), touch, gamepad. `main.ts` asks for the merged result
  instead of reading keys. Maneuvers become actions a source can emit directly (touch: gestures),
  with the key-rhythm reader as the keyboard source's way of producing them.
- **Touch mode.** On when the device's main pointer is coarse (`matchMedia('(pointer: coarse)')`) or
  the first touch arrives; switchable in OPTIONS (CONTROLS: TOUCH / KEYBOARD / AUTO).
- **The page stops fighting the game.** `touch-action: none` and `overscroll-behavior: none` on the
  game, `user-scalable=no` in the viewport meta, no text selection or long-press menus, and the
  context menu suppressed on long press.
- **Screen.** Fullscreen on the first tap where the browser allows it (Android); an "add to home
  screen" web app manifest so iPhones get full screen too (iOS Safari will not fullscreen a page);
  landscape lock where supported; the HUD kept inside the safe area (notches, rounded corners,
  home bar) with `env(safe-area-inset-*)`.
- **Sound.** The first tap unlocks Web Audio (browsers require a gesture).
- **UI scale.** HUD and menu text sized from physical screen size, not just pixels, so it stays
  readable on a 6-inch screen.

### 1. Menus and typing

- Taps on every menu, as now, with bigger hit areas in touch mode.
- **A real keyboard for text.** Focusing a name, code or chat field focuses a hidden `<input>` so the
  phone's keyboard appears; what is typed flows into the game's field. Paste works for codes.
- **Invite links.** HOST GAME offers SHARE INVITE (the Web Share API: messages, WhatsApp and so on)
  with a link like `razzmatazzgame.com/?join=CODE` that opens straight into JOIN GAME with the code
  filled in. Useful on desktop too.

### 2. Flying

- The control scheme chosen above: floating left stick (appears where the thumb lands), right-side
  aim and fire, BOOST / MISSILE / SPECIAL buttons, and a context button that shows the current prompt
  (DOCK, LAND, BOARD, JUMP, TAKE COMMAND, JOIN CREW) and does it, replacing Enter.
- Maneuvers by gesture: a quick flick of the left stick sideways rolls that way, a flick back flips
  180, a double tap on the stick jinks and drops flares. They still cost boost and keep their limits.
- Camera: pinch to zoom, two-finger twist to rotate, a VIEW button to cycle views.
- Corner buttons for MAP, JOURNAL, CHAT (in sessions) and PAUSE (replacing Esc).
- Controls drawn translucent, in pixel style on the framebuffer layer, out of the HUD's way, and
  fading out when not touched for a while. A left-handed option mirrors them.

### 3. Ports, map, journal and chat

- Lists scroll by dragging (market, shipyard, armory, journal, contracts); buttons sized for thumbs.
- The map pans by dragging and zooms by pinching; tap a place to set a waypoint or warp target.
- Chat: the phone keyboard (phase 1), plus quick phrases (GOT YOUR BACK, NEED HELP, ON MY WAY,
  REGROUP AT THE GATE) one tap away.

### 4. Boarding on foot

- Left stick walks, right side aims and fires (as in flight), a USE button where E was, and the
  hacking keypad by tap (it already has click regions).

### 5. Speed and polish

- **Measure first** on a mid-range phone; the renderer is software and phones are slower than desktop.
  Then adaptive resolution (shrink the framebuffer when frames run long, grow it back when there is
  headroom), lighter particles and nebula on slow devices, and a steady 30 or 60 fps rather than an
  uneven rate.
- Battery: drop the frame rate when the game is paused or in a menu.
- Haptics: short vibrations on hits, boost and maneuvers where the device supports them (Android).
- Offline start: a service worker caches the game's files so it starts instantly and works for single
  player without a connection.

### 6. Mobile networks

- If the cross-network test shows failures: set up a TURN relay and hand its credentials out through
  the signaling service, so only players who need it use it (and the cost stays small).

## Testing

- Headless: touch gestures synthesized as pointer events, checked against the `Controls` and actions
  they should produce, in the style of the existing `npm run test:*` suites.
- Browser: device emulation (touch, phone sizes) in Chrome and in the in-app browser.
- Real devices: an Android phone in Chrome and an iPhone in Safari, both as a page and installed to
  the home screen, on Wi-Fi and on mobile data; a session between a phone and a desktop.

## Order and size

Phase 0 is the foundation and the largest single change (input split, touch mode, page settings).
Phases 1 and 2 make the game playable on a phone; 3 and 4 complete it; 5 makes it feel good; 6 is
needed only if mobile data joins fail. Recommended builders (see the tiering in CLAUDE.md): phases 0
and 2 by Opus from this plan, phases 1, 3 and 4 by Sonnet, chores (manifest, icons, CSS) by the
local model, with every phase checked on a real phone before the next starts.

## As built

### Phase 0: groundwork (done)

- **Input sources.** `src/core/input.ts` is still the keyboard+mouse source, and the hub the others
  feed. A finger the touch controls do not take works as the left mouse button, so every click
  region works by tap as before. Touch and pad buttons arrive as *pretend keys* (`tapKey`,
  `holdKey`: MAP is M, PAUSE is Esc, BOOST holds Shift...), so menus, map, journal and ports needed
  no changes. The analog parts (stick, aim, fire, pad triggers) are merged into the frame's
  `Controls` in `src/main.ts` (the "Point to fly" block). Maneuvers: touch and pad emit them
  directly (flicks, double tap, pad buttons); the keyboard keeps `ComboReader`. `Input.source`
  records the last input (keys / mouse / touch / pad).
- **Touch mode.** OPTIONS > CONTROLS: AUTO / TOUCH / KEYBOARD, and TOUCH STICK: LEFT HAND / RIGHT
  HAND (`loadPrefs` in `src/core/controls.ts`, localStorage `razz.controls`). AUTO starts in touch
  mode on a coarse pointer and follows the last input (a touch shows the controls; a real key, a
  moving mouse or a pad hides them).
- **Page.** `index.html`: viewport `user-scalable=no, viewport-fit=cover`; `touch-action: none`,
  `overscroll-behavior: none`, no selection or callout. Touch pointers are handled in `Input`
  (`pointerdown` is preventDefaulted, so no emulated mouse events follow); mice and pens keep the
  mouse events exactly as before.
- **Screen.** `src/core/screen.ts`: fullscreen on the first tap (asked inside the finger's lift,
  as Android Chrome and Samsung Internet require); a landscape lock after entering fullscreen, only
  on an elongated screen (> 1.3:1), released again on a near-square one; safe-area insets read from
  `env(safe-area-inset-*)` and the canvas placed inside them (touch mode only).
  `public/manifest.webmanifest` (fullscreen, landscape) with icons in `public/icons/`, drawn by
  `node tools/icons.mjs` (pngjs; a pixel R in a jump-gate ring); `apple-touch-icon` and web-app
  metas in `index.html`. `public/_headers` needed no change (everything is same-origin).
- **Orientation and foldables.** `askToTurn(w, h)`: portrait only when h > 1.15 w. `main.ts` draws
  TURN YOUR PHONE SIDEWAYS over everything (title, opening, flight) and treats it as an overlay
  (single player holds still, sessions run on; taps under it are ignored). `resize()` runs every
  frame (and on `resize`, `visualViewport` resize, orientation change and fullscreen change),
  keyed on window size, DPR and touch mode: a fold or unfold changes the framebuffer, the touch
  layout (`TouchPad.layout` rescales fingers already down), the safe area and the lock at once;
  nothing else is rebuilt.
- **Sound.** The finger's lift calls `sound.unlock()` and counts as the title's first key.
- **UI scale.** `fitScale` (controls.ts): with a mouse, ~270 rows as before; by touch the rows
  follow the CSS height (CSS pixels track physical size on phones): 216 rows on a phone held
  sideways, 270 on a tablet or the Fold's inner screen, never under 280 columns.

### Phase 1: menus and typing (done)

- Title and pause menus (`src/ui/gameMenu.ts`): in touch mode each row's hit area is the whole row
  (60% of the width, the full step tall) and the hints speak of tapping. The pixel menus (ports,
  map, journal, jump routes) accept a fingertip up to 4 game pixels off a button (`setHitSlop` in
  `src/ui/menus.ts`). Thumb-sized, draggable port lists are phase 3.
- **Phone keyboard.** `Input.softKeyboard(on)` focuses a hidden `<input>`; its `input` events are
  diffed into `typed` and Backspace presses (it holds two spaces so Backspace always fires); its
  Enter is Enter; paste works. `main.ts` turns it on in touch mode for the chat line and the CODE /
  PILOT fields (`GameMenu.typingField()`), and it is focused again inside each finger's lift,
  since phones raise the keyboard only from a gesture. In flight chat a tap on the game puts the
  line away (the phone keyboard has no Esc).
- **Invites.** `?join=CODE` opens JOIN GAME with the code filled in (`GameMenu.openJoin`). The host's
  lobby has SHARE INVITE: the Web Share API, else the link copied, else the link shown under it.
  (`?net=local` is carried along for local testing.)
- `npm run dev:lan`: the dev server on the home network (`vite --host`), for trying it on a phone.

### Phase 2: flying (done)

- `src/core/touch.ts` (`TouchPad`, no DOM): the floating stick on the left 42% (direction on screen
  = heading; push = throttle, 15% dead zone; pulled back more than ~137 degrees from the nose =
  brake without turning; the base trails a thumb that runs past the rim). The right side aims and
  fires while held (a drag moves the aim 2.5x, so the whole screen is in reach; a quick tap picks
  the ship there as the target). Buttons: BOOST and SPEC (held) and MSL around the minimap's
  corner; VIEW, MAP, JOURNAL (LOG when narrow), CHAT (sessions) and PAUSE along the top between the
  view tabs and the stats; the context button (DOCK, LAND, BOARD, JUMP, JUMP ROUTES, TAKE COMMAND,
  JOIN CREW, LAUNCH, NEXT) under the prompt line, moved up when thumb buttons are under it; the
  prompt line drops "ENTER - ". Left-handed mirrors the stick and the thumb buttons (beside the
  ship panel).
- Gestures: a quick flick sideways rolls that way, back flips 180 (`flickManeuver`, judged against
  the nose on screen); a double tap on the stick jinks (alternating sides). Two fingers landing
  together on one side: pinch zooms (`rig.zoomBy`), twist turns the camera a step per 0.5 rad.
- Steering (`noseError`, `pointToFly` in controls.ts): the ship's nose is projected to the screen
  each frame, with the screen's handedness, so it works in every camera view; from the cockpit up
  is ahead.
- Aim assist (touch only): the aim pulls 85% onto the nearest hostile within 8% of the screen
  height of it (`assistAim`).
- Drawn by `src/ui/touchHud.ts` on the framebuffer: dithered translucent rings and tabs in the HUD's
  colours, SPEC lit when the special is ready, MSL when a lock holds; all fade to 40% after 3 s
  untouched. The controls are live only in flight with nothing open over it (not docked, aboard,
  paused, in the map, journal, chat, a jump or reply menu); elsewhere a finger is a tap.
- **Gamepad** (`src/core/gamepad.ts`, `PadReader`, standard mapping). Flight: left stick point to fly
  (flicks too), right stick aims out from the ship, RT fire, LT boost, A the prompt, B missile, X
  special, Y view, LB / RB jink, L3 reverse kick, d-pad up map / down journal / left-right camera,
  START pause, BACK chat. Menus: d-pad or left stick (repeating) are the arrows, A Enter, B / START
  Esc, LB / RB left / right.
- Test: `npm run test:touch` (`tools/mp/touch.ts`): real pointer events through `Input` into
  `TouchPad`; the keys and Controls they give; gestures; the phone keyboard; the pad mapping; the
  orientation rule; the scale on a phone and on the Fold's two screens; every layout from 21:9 to
  1:1 in both hands (on screen, no overlaps, clear of the minimap, ship panel, tabs and stats); an
  unfold and a fold with fingers down.

### Left, risky, or for a real device

- Not yet judged on a phone: the stick's feel (gain, dead zone, brake angle), the twist's
  direction, the flick thresholds, the fade, the 216-row scale and the HUD text's size there.
- On foot (phase 4) still works by taps as the mouse (no stick yet); port lists do not scroll by
  dragging yet (phase 3).
- The phone keyboard covers the lower screen: the chat line (bottom left) can sit under it. iOS
  Safari may refuse to raise it outside a gesture; it is retried on each tap.
- iPhones get fullscreen only from the home screen; the orientation lock works only in fullscreen
  on Android.
- SHARE INVITE relies on the tap's user activation still being fresh when the next frame acts on it
  (it is in Chrome; Safari is stricter and may fall back to copying).

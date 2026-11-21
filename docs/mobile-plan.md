# Mobile web: plan

Status: plan only, nothing built (2026-11-21). The game already loads and runs in a phone browser and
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

## Decisions to make first (recommendations in bold)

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

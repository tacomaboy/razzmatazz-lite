# Review: screen area

Area: src/render/*, src/ui/* (minus foot-area files), src/ui/cockpit/*, src/core/*, src/game/{seat,seatTurret,cameraRig,models,shipModels,stationParts,cityModels}.ts.
Checks: tools/review/screen.ts (each failed before its fix, passes after, unless noted).

## Fixed
- MEDIUM ui/gameMenu.ts: hosting, while the session opens LAUNCH and SHARE are held, so the lobby's auto-selection sat on CLOSE SESSION: Enter closed the session just opened. It now waits on LAUNCH. Check.
- MEDIUM ui/feedback.ts: a sent note's close timer, firing after that form was closed by hand and a new one opened, closed the new one's state (openNow, pad) but left its veil up: the form stuck, game keys behind it. Each form now has its own closed flag. (DOM only: no headless check.)
- MEDIUM ui/cockpit.ts: painted interiors cached by race, hull and W x H, never dropped; a window drag kept one (MBs) per size. Last 6 kept. Check.
- LOW core/touch.ts: pinch start angle from older to newer finger, move() from lower to higher pointer id: ids in falling order turned the camera 6 steps. Check.
- LOW core/gamepad.ts: stick rest re-learned after 90 frames still (0.6 s at 144 Hz). Now 1.5 s by time. Check.
- LOW core/gamepad.ts: view-button hold timer outlived flight: held through a menu and back, it launched the wing. Check.
- LOW render/particles.ts: a thick beam's halo wrote no depth, so the sky (painted later where depth is empty) covered it over open space. Halo now takes a far finite depth. Check.
- LOW render/sun.ts: the black hole's lens read sky up to (E^2-1) Rh out but copied only lens*Rh: stale sky smeared round the photon ring. Copy box widened. (Arithmetic only: no headless check.)

## Cleanups
Removed unused: drawNavMenu (menus, superseded by the map), smootherstep, hash2i, hasVoxelModel, partsFile, GLYPH_W/H, glyphKind, promptDevice, byDevice, red/green/blue, Camera.eyeDistance, FrameBuffer.shadow (filled every frame, never read), pilotActivity export, intro's unused band. Hoisted the pad pointer's art out of draw(). Fixed stale comments (menus header, noise hash3i, backdrop, gameMenu SETTING_PAGES).

## Progress
- all files read (render/* and the big menus via read-only opus reviews, verified here)
- final test sweep: see report

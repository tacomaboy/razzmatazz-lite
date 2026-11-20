# Razzmatazz Lite

A browser-based 2.5D pixel-art space game set in the Brightline sector of the Razzmatazz universe. Fly a Helios Lancer frigate, battle Sunbreaker Corsair pirates (and Marauder gunships from wave 3), mine asteroids for ore, and dock at Brightline Station to repair. Nebulae jam missile locks.

TypeScript and HTML Canvas only: no 3D engine and no WebGL.

## Run it

Install dependencies and start the development server (http://localhost:5181):

```bash
npm install
npm run dev
```

Build for production:

```bash
npm run build
```

Type-check only:

```bash
npm run typecheck
```

## Controls

| Action             | Key(s)                          |
|--------------------|---------------------------------|
| Thrust / reverse   | W / S                           |
| Turn               | A / D                           |
| Boost              | Shift                           |
| Aim                | Mouse                           |
| Fire Lasers        | Left mouse / Space              |
| Fire Homing Missile| Right mouse / F                 |
| View: Top-down     | 1                               |
| View: Isometric    | 2                               |
| View: Third-person | 3                               |
| Cycle Views        | C                               |
| Rotate View        | Q / E                           |
| Zoom               | Mouse wheel                     |
| Help               | H                               |
| Toggle Outlines    | O                               |
| Debug Stats        | F3                              |
| Pause              | P or Esc                        |

## How it works

### Software renderer

Everything is drawn by custom code into a low-resolution framebuffer (Uint32 color, Float32 depth, object ids), shown with `putImageData` and an integer nearest-neighbour upscale (about 270 rows of game pixels), so pixels stay crisp.

Frame pipeline order:

1. Sprite stacks
2. Planets
3. Nebula gas
4. Space dust
5. Ink outlines
6. Particles and laser beams
7. Skybox and stars (fill whatever pixels are still empty)
8. HUD

### Sprite stacking

Ships, starbases, asteroids, ore and crates are stacks of 2D pixel layers painted in code (`src/game/models.ts`). Each texel of each layer is projected through the camera and splatted with a depth test and per-texel lighting, so the stacks hold up in every camera view and can bank, pitch and tumble.

### Camera

Uses a single projection blending orthographic and perspective via a depth-dependent factor. Three live presets (top-down, isometric, third-person) blend smoothly using critically damped springs.

### Space

Everything is procedural: noise-deformed, cratered asteroids (rock, iron, ice and glowing crystal), a cube-mapped nebula skybox with a galactic band, 9000 stars on the celestial sphere, in-plane nebula gas sliced into dithered layers, and five ray-traced pixel-art planets (ringed gas giant, ocean world with night-side city lights, its moon, a lava world, an ice world).

## Source map

- `src/main.ts`: boot, input, fixed-step loop, frame pipeline
- `src/render/camera.ts`: blended orthographic/perspective camera
- `src/render/stack.ts`: sprite-stack models and splat renderer
- `src/render/planets.ts`: ray-traced planets and rings
- `src/render/backdrop.ts`: skybox, starfield, sun, space dust
- `src/render/nebula.ts`: stacked nebula gas
- `src/render/particles.ts`: particles and laser beams
- `src/render/post.ts`: ink outline pass
- `src/render/cubemap.ts`, `framebuffer.ts`, `color.ts`: cube maps, framebuffer, palette helpers
- `src/world/sector.ts`: sector layout, planets, nebula field, asteroid placement
- `src/game/world.ts`: simulation, AI, weapons, mining, docking
- `src/game/cameraRig.ts`: view presets and spring blending
- `src/game/models.ts`: sprite-stack art
- `src/ui/hud.ts`, `src/ui/font.ts`: HUD and 3x5 pixel font
- `src/core/`: math, noise, input

## Debug hooks

In the browser console:

- `razz`: game objects (world, camera rig, camera, sector, framebuffer, planets)
- `razzFreeze(true | false)`: freeze or resume the live loop
- `razzStep(n, dtMs)`: advance n frames synchronously (works while the tab is throttled)

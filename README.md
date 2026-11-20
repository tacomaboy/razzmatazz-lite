# Razzmatazz Lite

A browser-based 2.5D pixel-art space game set in the Brightline sector of the Razzmatazz universe. You inherit a courier ship from your uncle, Corwin Vann, and follow his trail through a five-chapter story ("The Inheritance"), trading between race-owned stations, taking contracts, mining asteroids and upgrading to bigger hulls. Nebulae jam missile locks.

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

| Action                          | Key(s)                             |
|---------------------------------|------------------------------------|
| Thrust / reverse                | W / S                              |
| Turn                            | A / D                              |
| Boost                           | Shift                              |
| Aim                             | Mouse                              |
| Fire lasers                     | Left mouse / Space                 |
| Fire homing missile             | Right mouse / F                    |
| Talk (story comms) / dock       | Enter (slow down near a station)   |
| Docked: switch tabs             | Q / E (or 1-4)                     |
| Docked: select / buy / sell     | W S / D / A (Shift = x10)          |
| Docked: undock                  | Esc                                |
| View: top-down / iso / 3rd      | 1 / 2 / 3                          |
| Cycle views                     | C                                  |
| Rotate view                     | Q / E                              |
| Zoom                            | Mouse wheel                        |
| Help                            | H                                  |
| Toggle outlines                 | O                                  |
| Debug stats                     | F3                                 |
| Pause                           | P (or Esc in flight)               |

## Game systems

### Races and ships

All nine races of the original game (Helios, Nadir, Vex, Ossar, Thyren, Kaelos, Morvak, Dreyne, Ixara), each with its five factions, and the ten hull classes from fighter to dreadnought, each with its own handling, hull, shields, guns, missiles and cargo. Ships of every race fly the sector as merchants hauling between stations, patrols guarding them, and pirates preying on both.

### Merchants and contracts

Nine stations: trading posts, a military outpost, a research station, a shipyard, a mining platform, a refinery, a sensor array and a pirate den. Dock to trade six commodities (fuel, minerals, weapons, medicine, contraband, tech parts) at prices from the original game's tables, buy hulls at stations with shipyards (your current hull trades in at 60%), and take delivery, bounty and escort contracts (three at a time). Selling contraband at a military outpost costs standing. Asteroid ore sells as minerals.

### Standing

Standing with each race runs from -100 to +100. It moves prices by up to 20%, drops when you shoot or kill that race's ships, and rises when you complete their contracts or clear pirates near their stations. At -50 that race's patrols attack you on sight and its stations refuse docking.

### The Inheritance

The original game's twelve-beat campaign over five chapters, with contacts Mara Vann, Deacon, Commander Reyes, Dr. Sena Locke and Halvarn, ending with Halvarn's flagship, the Ashgrave. The original generated the contacts' dialogue with a local LLM; here the lines are scripted. The HUD shows the current objective with a waypoint (or an edge arrow when it is off screen).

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
8. HUD, story comms and dock menu

### Sprite stacking

Ships, starbases, asteroids, ore and crates are stacks of 2D pixel layers. Each texel of each layer is projected through the camera and splatted with a depth test and per-texel lighting, so the stacks hold up in every camera view and can bank, pitch and tumble.

### Camera

Uses a single projection blending orthographic and perspective via a depth-dependent factor. Three live presets (top-down, isometric, third-person) blend smoothly using critically damped springs, and the framing scales with the length of the hull you fly.

### Space

Everything else is procedural: noise-deformed, cratered asteroids (rock, iron, ice and glowing crystal), a cube-mapped nebula skybox with a galactic band, 9000 stars on the celestial sphere, in-plane nebula gas sliced into dithered layers, and five ray-traced pixel-art planets (the ringed gas giant Graxis, an ocean world with night-side city lights, its moon, a lava world, an ice world).

## Ship models from the original game

The 90 ships (9 races x 10 classes) and 15 stations are the original Razzmatazz 3D models (GLB), converted into sprite stacks by `tools/voxelize.mjs`. It parses each GLB, applies the node hierarchy, scales the hull to a class length (fighter 20 texels up to dreadnought 152), surface-samples every triangle with its real texture or material color (sRGB-correct), fills the enclosed interior, quantizes to a small palette, detects engine glow, and writes run-length-encoded models to `public/models/`.

Re-run it with:

```bash
node tools/voxelize.mjs --assets "<path to Razzmatazz/Assets>"
```

`--assets` defaults to a sibling `Razzmatazz` checkout; `--only <text>` filters models by id and `--preview <dir>` writes top/side view sheets for checking.

## Source map

- `src/main.ts`: boot, model loading, input, fixed-step loop, frame pipeline
- `src/render/camera.ts`: blended orthographic/perspective camera
- `src/render/stack.ts`: sprite-stack models and splat renderer
- `src/render/planets.ts`: ray-traced planets and rings
- `src/render/backdrop.ts`: skybox, starfield, sun, space dust
- `src/render/nebula.ts`: stacked nebula gas
- `src/render/particles.ts`: particles and laser beams
- `src/render/post.ts`: ink outline pass
- `src/render/cubemap.ts`, `framebuffer.ts`, `color.ts`: cube maps, framebuffer, palette helpers
- `src/world/sector.ts`: sector layout, stations, planets, nebula field, asteroid placement
- `src/game/world.ts`: simulation, AI roles, combat, standing, trading, docking, contracts
- `src/game/races.ts`: races, factions, hull classes
- `src/game/shipModels.ts`: loads the voxelized models
- `src/game/economy.ts`: markets and contracts
- `src/game/story.ts`: The Inheritance
- `src/game/cameraRig.ts`: view presets and spring blending
- `src/game/models.ts`: hand-painted sprite stacks (asteroids, ore, crates, missiles, pirate den, fallbacks)
- `src/ui/hud.ts`, `src/ui/font.ts`: HUD and 3x5 pixel font
- `src/ui/menus.ts`: dock menu, story comms, objective waypoint
- `src/core/`: math, noise, input
- `tools/voxelize.mjs`: GLB to sprite-stack converter

## Debug hooks

In the browser console:

- `razz`: game objects (world, camera rig, camera, sector, framebuffer, planets, dock menu)
- `razzFreeze(true | false)`: freeze or resume the live loop
- `razzStep(n, dtMs)`: advance n frames synchronously (works while the tab is throttled)

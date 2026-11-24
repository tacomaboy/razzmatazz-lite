# Fleet renderer performance

Run `npm run bench` from the worktree root. It runs the original 90-ship hull benchmark at three zoom settings, followed by a seeded zoomed-out fight with a military station and moving parts, 18 ships assigned jinks, particles, hit flashes, beat lighting, outlines, and a forced depth-of-field pass. The busy scene warms up for 40 frames and reports means over the next 120. Set `BENCH_NO_DOF=1` to match the wide game's inactive depth of field, `BENCH_NO_BEAT=1` to disable beat lighting, or `BENCH_PNG=after` to save comparison pictures under `gallery/performance/`. Each run prints hashes of color, depth and object IDs at frames 40, 120 and 159.

Timings are milliseconds per frame on a Ryzen 9 9950X3D running Node 24.16. The phone size represents a 2532×1170 landscape device at a 5× game-pixel upscale. Both sizes ran on the desktop CPU. The benchmark measures software rendering without the world simulation, browser presentation, HUD, or touch input.

| Workload | Framebuffer | Before | After |
| --- | --- | ---: | ---: |
| 90 hulls, zoom 1 | 480×270 | 10.40 | 7.34 |
| 90 hulls, zoom 0.5 | 480×270 | 12.50 | 9.43 |
| 90 hulls, zoom 0.3 | 480×270 | 16.26 | 12.07 |
| Crowded fight with forced blur | 480×270 | 27.98 | 21.53 |
| Crowded fight with forced blur | 507×234 | 26.46 | 20.22 |

The fleet has 830,045 surface texels across roughly 724 slices. At the desktop size the baseline fleet pass cost 17.75 ms, including 6.47 ms for four dreadnoughts (271,187 texels) and 0.12 ms for 36 fighters (10,036 texels). The first sampled desktop frame submitted 319,328 on-screen fleet splats for 77,455 pixels with surviving ship IDs. That ratio indicates substantial overlap. The main stack pass already uses visibility checks and the depth buffer without sorting. The station took 2.47 ms, echoes and glow 4.53 ms, particles 0.27 ms, and outlines plus forced blur 2.88 ms. Sampling the beat clock took 0.02 ms, with emissive tint work included in the stack passes.

Large stacks now carry bounds for consecutive texel runs. Orthographic draws skip runs outside the framebuffer while preserving the existing stride and order. Splats test depth before computing lighting. Echoes skip hull shading and wide orthographic views skip the outline traversal when its scale threshold would reject every outline.

All six before/after hashes and PNG pairs match. Desktop and phone captures were inspected, and `test:views` now checks a clipped stack against an uncut render with overlapping ghost and echo draws. The hull-only wide shot still exceeds the roughly 8 ms target. With forced blur disabled, the optimized crowded fight took 19.35 ms on desktop and 18.22 ms at phone size, still above 16.7 ms. Real handset and browser timing remain unmeasured.

## Shield hits

A shielded hit draws a ray-cast shell (`src/render/shieldFx.ts`): per pixel of the shell's screen box, one ray-ellipsoid test, then front and back surfaces each depth tested before they are shaded. A frame's shells share a budget of 20,000 samples (14,000 for one shell); over it, every shell is sampled one pixel in each 2x2 or 3x3 block instead of the last ones being dropped. Ripples are capped at four a ship and live shells at 32. The hex weave uses a cosine table and a cheap exponential.

`tools/gallery/shield.ts` times it. Its busy fight puts forty hulls on screen and hits every one four times each frame, so 32 shells are always full of fresh ripples, which is far more than a real fight. Measured over 120 frames after 40 frames of warm-up, the frame went from 2.29 ms without shells to 3.19 ms with them (about 5,300 samples a frame at 2x2). Before the budget, the cosine table and the depth pre-test, the same scene cost 16.7 ms with shells. A single shell in the ISO, TOP and THIRD stills averages 0.19 ms. In first person, your own shell covers the whole screen and is sampled at 2x2.

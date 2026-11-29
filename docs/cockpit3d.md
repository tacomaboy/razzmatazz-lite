# Helios fighter polygon cockpit

The Helios fighter helm uses polygon geometry. The mesh draws after the scenery, own hull and shield ripple and before the HUD. The pilot can see the ship's real foredeck through the canopy. The existing painter still supplies the reference renders and every other helm.

## Geometry and rendering

`src/game/cockpitMesh.ts` builds the cabin from beveled console rings, extruded canopy ribs, shaped panes, and solid controls and gloves. The coordinates are in the rest eye's right, up and forward axes. The furniture is set closer to the eye than the canopy and the exterior hull splats. The screen faces sit behind the bezel rims, and the radar face sits inside a faceted ring. The left glove follows the throttle lever, and the right glove follows the stick. Both assemblies pivot relative to fixed bases.

`src/game/cockpit3d.ts` reconstructs the cabin origin from `SeatView.eye`, its basis, and the head offset. It transforms the cabin into the current camera, including roll and the camera's first-person transition. `src/render/mesh.ts` clips the triangles at 0.08 world units from the eye, then fills pixel-center spans. It interpolates reciprocal perspective for depth and UVs so solid cabin faces and voxel splats share one depth buffer. Canopy glazing and the sight combiner tint visible surfaces after the solids and preserve their depth.

## Lighting and instruments

Each opaque face uses banded Lambert lighting from the world sun plus ambient light. The latest strong shield ripple supplies a short blue directional flash from its impact bearing. Nearby explosion events supply a warm flash at their world position. Screen and lamp spill is evaluated on nearby faces. The lenses, display pixels and sight markings are emissive.

The two 90 × 49 displays and the radar are redrawn from the existing cockpit feed into reusable buffers. Nearest-neighbor perspective sampling preserves hard pixel edges. The existing automatic pages, page holds and damage effects continue to drive the textures. The two projected display rectangles feed mouse and touch paging. The fighter's special status uses the HUD slot since this cockpit has its own instruments.

## Gallery and timing

Run from the worktree root.

```sh
npx rolldown tools/gallery/cockpit3d.ts --file .gallery/cockpit3d.mjs --platform node && node .gallery/cockpit3d.mjs
```

`gallery/cockpit3d/manifest.json` lists six poses with matching `before-` references. Each has a 480 × 270 PNG and a nearest-neighbor `@3x` PNG. The painted and polygon passes use the same camera, exterior, lighting directions and scripted dash feed.

The script measures the best of five 60-frame runs per renderer after warm-up, alternating the order. Timings include the exterior and near hull and exclude simulation, HUD, browser presentation and PNG encoding. This desktop ran Node 24.16.

| 480 × 270 | Painted | Polygon | Difference |
| --- | ---: | ---: | ---: |
| Rest | 2.88 ms | 4.74 ms | +1.86 ms |
| Bank and lock | 3.26 ms | 4.27 ms | +1.01 ms |

The gallery checks display size, automatic page choice, head motion, and whether the sun and shield flash change cabin pixels. `test:views` checks near-plane clipping, occlusion against prewritten world depth, glass depth behavior, perspective-correct sampling, and the Helios-only selection.

## Next pass

Fly the production build with mouse, pad and touch to check screen targets, very wide and small displays, rapid view changes and the control poses during sustained turns. A later art pass could add canopy shadows and tune the bow opening with the fighter's voxel model in view.


# Refresh recovery and space views

A single-player campaign writes a recovery snapshot every ten seconds and when the page is hidden or left. The snapshot lives in this browser's `razz.resume` storage entry. When it is newer than every single-player save slot, the game opens directly into play with a brief **RESUMED** line. The normal title menu is available through **QUIT TO TITLE**, which clears recovery. Starting or loading another game clears it too.

Recovery uses the ordinary save format plus ship motion. It returns Razz to the same sector, planet surface, or port. A reload during boarding returns Razz to their own ship. Travel and docking animations end at a safe position in the loaded sector. Traffic and temporary encounters are rebuilt as on a regular load. The opening, flight simulator and combat tests are temporary scenes. Co-op guests return to the title and hosts keep their existing session autosave.

The space camera defaults to third-person on desktop and isometric on touch-primary devices or with touch controls selected. The camera mode chosen with the view controls or by zooming into or out of the cockpit is saved in `razz.spaceView` and used when returning to space. Automatic changes for drives and the Seam leave the saved choice alone.

Run the headless check from the project root.

```sh
npx rolldown tools/resume/test.ts --file .gallery/resume.mjs --platform node && node .gallery/resume.mjs
```

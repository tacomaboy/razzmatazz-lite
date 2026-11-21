#!/bin/sh
# From the project root: sh tools/models/stations/run.sh [type ...]
# Build the stations in Blender, voxelize them into a staging folder (tools/models/out/stations/vox),
# audit them, and render the gallery from the staging folder. Nothing touches public/models: copy
# the staged JSON there (sh tools/models/stations/run.sh --publish) once a round passes.
set -e
B="${BLENDER:-/c/Program Files/Blender Foundation/Blender 5.2/blender.exe}"
VOX=tools/models/out/stations/vox
if [ "$1" = "--publish" ]; then
  node tools/models/stations/check.mjs --models $VOX
  # Parts and sidecars no longer built (a renamed part) go from public/models too.
  for f in public/models/station_*_*.json public/models/station_*.parts.json; do [ -e "$VOX/$(basename "$f")" ] || rm -f "$f"; done
  for f in $VOX/station_*.json; do cp "$f" public/models/; done
  echo "published $(ls $VOX/station_*.json | wc -l) stations"
  exit 0
fi
"$B" --background --factory-startup --python-exit-code 1 --python tools/models/stations/build.py -- "$@" 2>&1 | grep -E "EXPORTED|Error|line [0-9]" || true
node tools/voxelize.mjs --only station_ --out $VOX | grep -v "^jump" || true
node tools/models/stations/check.mjs --models $VOX || true
npx rolldown tools/gallery/stations.ts --file .gallery/stations.mjs --platform node > /dev/null
STATIONS_DIR=$VOX node .gallery/stations.mjs

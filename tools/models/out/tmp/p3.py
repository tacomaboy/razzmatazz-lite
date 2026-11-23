p = 'tools/models/ships/check.mjs'
s = open(p, encoding='utf8').read()
a = s.index('function decode(model) {')
b = s.index('function checkMounts')
s = s[:a] + s[b:]
a = s.index('// From the project root')
b = s.index("import assert from 'node:assert/strict';")
s = s[:a] + '''// From the project root:
//   node tools/models/ships/check.mjs [--models <dir>] [--glbs <dir>] [--redesign] [--classes a,b] [race ...]
// Audits every ship: GLB, voxel file, palette, exhausts, turret mounts, connectivity, and its shape.
// Shape is judged one of two ways while the fleet is being redesigned (REDESIGN.md):
//   - a redesigned ship by its RACE's rules (RULES below): the budgets the game imposes, plus the
//     race's signature measured on the voxels, so a later edit cannot drift back to a dart;
//   - any other ship by the SLEEK envelope every race shared before (BRIEF.md), until phase 3
//     retires it.
// A ship counts as redesigned if its race is in redesign.json's "published" list, or, with
// --redesign (work in progress, wip.mjs), if redesign.json lists its class under its race.
''' + s[b:]
s = s.replace("import { readFileSync } from 'node:fs';\n", "import { readFileSync } from 'node:fs';\nimport { decode, measure } from './shape.mjs';\n", 1)
a = s.index('const argv = process.argv.slice(2);')
s = s[:a] + open('tools/models/out/tmp/rules.mjs.txt', encoding='utf8').read()
s = s.replace('// Widest beam (wings included) over length:', '// The SLEEK envelope (ships not yet redesigned). Widest beam (wings included) over length:')
open(p, 'w', encoding='utf8', newline='\n').write(s)

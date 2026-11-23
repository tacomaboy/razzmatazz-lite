// From the project root: node tools/models/ships/overlap.mjs [--models <dir>] [--out <file.md>] [class ...]
// The lineup measure (REDESIGN.md): per class, each race's size and voxel counts, and how much
// every two races' silhouettes overlap (intersection over union, hulls normalised to length), in
// plan and from the side. Two races above about .70 in plan are the same ship in different paint.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { decode, measure, silhouette, iou } from './shape.mjs';

const RACES = ['helios', 'nadir', 'vex', 'ossar', 'thyren', 'kaelos', 'morvak', 'dreyne', 'ixara'];
const argv = process.argv.slice(2);
const take = (flag, def) => { const i = argv.indexOf(flag); return i >= 0 ? argv.splice(i, 2)[1] : def; };
const MODELS = take('--models', 'public/models'), OUT = take('--out', '');
const classes = argv.length ? argv : ['fighter', 'frigate', 'cruiser'];
const lines = [`# Lineup measure: ${MODELS}`, ''];
for (const cls of classes) {
  const ships = RACES.filter(r => existsSync(`${MODELS}/${r}_${cls}.json`)).map(race => {
    const model = JSON.parse(readFileSync(`${MODELS}/${race}_${cls}.json`, 'utf8'));
    const m = measure(model, decode(model));
    return { race, m, plan: silhouette(m, 'plan'), side: silhouette(m, 'side') };
  });
  const mean = k => ships.reduce((n, s) => n + s.m[k], 0) / ships.length;
  lines.push(`## ${cls}`, '', '| race | beam/length | height/length | height (voxels) | solid voxels | surface voxels |', '|---|---|---|---|---|---|');
  for (const { race, m } of ships)
    lines.push(`| ${race} | ${(m.beam/m.length).toFixed(2)} | ${(m.height/m.length).toFixed(2)} | ${m.height} | ${m.solid} | ${m.surface} |`);
  lines.push(`| **mean** | ${(mean('beam')/mean('length')).toFixed(2)} | ${(mean('height')/mean('length')).toFixed(2)} | ${mean('height').toFixed(1)} | ${Math.round(mean('solid'))} | ${Math.round(mean('surface'))} |`, '');
  for (const view of ['plan', 'side']) {
    let sum = 0, n = 0, worst = [0, ''];
    lines.push(`${view} overlap`, '', `| | ${ships.map(s => s.race.slice(0, 3)).join(' | ')} |`, `|---|${ships.map(() => '---').join('|')}|`);
    for (const a of ships) {
      lines.push(`| ${a.race} | ${ships.map(b => {
        if (a === b) return '';
        const v = iou(a[view], b[view]);
        if (a.race < b.race) { sum += v; n++; if (v > worst[0]) worst = [v, `${a.race}/${b.race}`]; }
        return v.toFixed(2);
      }).join(' | ')} |`);
    }
    lines.push('', `${view}: mean ${(sum/n).toFixed(2)}, highest ${worst[0].toFixed(2)} (${worst[1]})`, '');
  }
}
if (OUT) writeFileSync(OUT, lines.join('\n') + '\n');
console.log(lines.filter(l => /^## |: mean|\*\*mean/.test(l)).join('\n'));

// Iteration loop, run from the project root:
//   node tools/models/ships/wip.mjs <race> [class,..] Blender build -> voxels in tools/models/out/ships/vox
//                                                    -> sheets in gallery/ships/wip -> audit (check.mjs)
//   node tools/models/ships/wip.mjs lineup [classes] the same for all nine races in the classes given
//                                                    (comma list; default: the classes redesign.json
//                                                    lists), then the lineup sheets and judge pictures
//                                                    (gallery/ships) and the overlap matrix
//   node tools/models/ships/wip.mjs <race> --publish Blender build into tools/models/out/ships, voxelize
//                                                    for real (public/models, gallery/ships), render the
//                                                    quarter sheet and audit
// The work-in-progress route never writes public/models, which the running game may reload, nor
// tools/models/out/ships, whose GLBs are the sources of the published models: its GLBs go to
// tools/models/out/ships/wip. Ships listed in redesign.json are built from the new generators
// (v2/, REDESIGN.md) and held to their race's rules; the rest are today's sleek designs.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const BLENDER = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
const [race, cls] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const publish = process.argv.includes('--publish');
if (!race) throw new Error('usage: wip.mjs <race>|lineup [class[,class]] [--publish]');
const lineup = race === 'lineup';
const redesign = JSON.parse(readFileSync('tools/models/ships/redesign.json', 'utf8'));
const out = 'tools/models/out/ships', glbs = `${out}/wip`, vox = `${out}/vox`, tmp = resolve('tools/models/out/tmp');
mkdirSync(vox, { recursive: true });
mkdirSync(tmp, { recursive: true });
const run = (cmd, args, env) => {
  // (Blender writes scratch files: keep them inside the project, where a sandbox allows it.)
  const r = spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, TEMP: tmp, TMP: tmp, ...env }, shell: false, maxBuffer: 1 << 28 });
  const text = (r.stdout ?? '') + (r.stderr ?? '');
  if (r.status !== 0) { console.log(text.split('\n').slice(-30).join('\n')); throw new Error(`${cmd} exited ${r.status}`); }
  return text;
};
const blender = (...args) => {
  const log = run(BLENDER, ['--background', '--factory-startup', '--python-exit-code', '1', '--python',
    'tools/models/ships/build.py', '--', ...args, '--redesign']);
  console.log(log.split('\n').filter(l => l.startsWith('EXPORTED')).length, 'GLBs exported');
};
const bundle = (name) => {
  const file = `${out}/_${name}.mjs`, src = `tools/models/ships/${name}.ts`;
  if (!existsSync(file) || statSync(file).mtimeMs < statSync(src).mtimeMs)
    run('node', ['node_modules/rolldown/bin/cli.mjs', src, '--file', file, '--platform', 'node'], {});
  return file;
};
const audit = (...args) => {
  const c = spawnSync('node', ['tools/models/ships/check.mjs', ...args], { encoding: 'utf8' });
  console.log((c.stdout + c.stderr).trim());
};

if (publish) {
  blender(race);
  console.log(run('node', ['tools/voxelize.mjs', '--only', `${race}_`, '--preview', 'gallery/ships']).trim());
  run('node', [bundle('views'), race], {});
  audit(race);
} else {
  const classes = cls ? cls.split(',') : lineup ? [...new Set(Object.entries(redesign).filter(([k]) => k !== 'published').flatMap(([, v]) => v))] : [];
  blender(lineup ? 'all' : race, ...(classes.length ? [classes.join(',')] : []), '--out', glbs);
  // A copy of the voxelizer that reads the work-in-progress GLBs and writes to the work-in-progress folder.
  const src = readFileSync('tools/voxelize.mjs', 'utf8')
    .replace('const here = dirname(fileURLToPath(import.meta.url));', `const here = ${JSON.stringify(resolve('tools'))};`)
    .replace("join(here, 'models/out/ships', id + '.glb')", `join(${JSON.stringify(resolve(glbs))}, id + '.glb')`)
    .replace("const OUT = resolve(arg('--out', join(here, '../public/models')));", `const OUT = ${JSON.stringify(resolve(vox))};`);
  if (!src.includes(JSON.stringify(resolve(glbs))) || !src.includes(`const OUT = ${JSON.stringify(resolve(vox))}`))
    throw new Error('voxelize.mjs changed: the work-in-progress copy would write to public/models');
  writeFileSync(`${out}/_voxwip.mjs`, src);
  // (--only takes one substring: '_cruiser' keeps the battlecruiser out.)
  for (const only of lineup ? classes.map(c => `_${c}`) : classes.length ? classes.map(c => `${race}_${c}`) : [`${race}_`]) {
    const v = run('node', [`${out}/_voxwip.mjs`, '--only', only, '--preview', 'gallery/ships/wip']);
    for (const line of v.split('\n')) if (/FAILED|skipped/.test(line)) console.log(line);
  }
  if (lineup) {
    run('node', [bundle('lineup'), ...classes], { SHIP_MODELS: vox, SHIP_SHEETS: 'ships' });
    console.log(run('node', ['tools/models/ships/overlap.mjs', '--models', vox, '--out', 'gallery/ships/overlap.md', ...classes]).trim());
    audit('--models', vox, '--glbs', glbs, '--redesign', '--classes', classes.join(','));
  } else {
    if (!cls) run('node', [bundle('views'), race], { SHIP_MODELS: vox, SHIP_SHEETS: 'ships/wip' });
    // A close look at the race: gallery/ships/wip/race-<race>.png, a column per class.
    run('node', [bundle('lineup'), ...(classes.length ? classes : redesign[race] ?? [])], { SHIP_MODELS: vox, SHIP_SHEETS: 'ships/wip', SHIP_RACE: race });
    audit('--models', vox, '--glbs', glbs, '--redesign', ...(cls ? ['--classes', cls] : []), race);
  }
}

// Iteration loop for one race, run from the project root:
//   node tools/models/ships/wip.mjs <race> [class]   Blender build -> voxels in tools/models/out/ships/vox
//                                                    -> sheets in gallery/ships/wip -> audit (check.mjs)
//   node tools/models/ships/wip.mjs <race> --publish voxelize for real (public/models, gallery/ships),
//                                                    render the quarter sheet and audit
// The work-in-progress route never writes public/models, which the running game may reload.
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, existsSync, statSync } from 'node:fs';
import { resolve } from 'node:path';

const BLENDER = 'C:/Program Files/Blender Foundation/Blender 5.2/blender.exe';
const [race, cls] = process.argv.slice(2).filter(a => !a.startsWith('--'));
const publish = process.argv.includes('--publish');
if (!race) throw new Error('usage: wip.mjs <race> [class] [--publish]');
const run = (cmd, args, env) => {
  const r = spawnSync(cmd, args, { encoding: 'utf8', env: { ...process.env, ...env }, shell: false });
  const out = (r.stdout ?? '') + (r.stderr ?? '');
  if (r.status !== 0) { console.log(out); throw new Error(`${cmd} exited ${r.status}`); }
  return out;
};
const out = 'tools/models/out/ships', vox = `${out}/vox`;
mkdirSync(vox, { recursive: true });

let only = `${race}_${cls ?? ''}`;
if (!publish) {
  const log = run(BLENDER, ['--background', '--factory-startup', '--python-exit-code', '1', '--python',
    'tools/models/ships/build.py', '--', race, ...(cls ? [cls] : [])]);
  console.log(log.split('\n').filter(l => l.startsWith('EXPORTED')).length, 'GLBs exported');
  // A copy of the voxelizer that writes to the work-in-progress folder.
  const src = readFileSync('tools/voxelize.mjs', 'utf8')
    .replace('const here = dirname(fileURLToPath(import.meta.url));', `const here = ${JSON.stringify(resolve('tools'))};`)
    .replace("const OUT = join(here, '../public/models');", `const OUT = ${JSON.stringify(resolve(vox))};`);
  writeFileSync(`${out}/_voxwip.mjs`, src);
  const v = run('node', [`${out}/_voxwip.mjs`, '--only', only, '--preview', 'gallery/ships/wip']);
  for (const line of v.split('\n')) if (/FAILED|skipped/.test(line)) console.log(line);
} else {
  const v = run('node', ['tools/voxelize.mjs', '--only', `${race}_`, '--preview', 'gallery/ships']);
  console.log(v.trim());
}
const bundle = `${out}/_views.mjs`;
if (!existsSync(bundle) || statSync(bundle).mtimeMs < statSync('tools/models/ships/views.ts').mtimeMs)
  run('node', ['node_modules/rolldown/bin/cli.mjs', 'tools/models/ships/views.ts', '--file', bundle,
    '--platform', 'node'], {});
run('node', [bundle, race], publish ? {} : { SHIP_MODELS: vox, SHIP_SHEETS: 'ships/wip' });
const c = spawnSync('node', ['tools/models/ships/check.mjs', ...(publish ? [] : ['--models', vox]), race], { encoding: 'utf8' });
console.log((c.stdout + c.stderr).trim());

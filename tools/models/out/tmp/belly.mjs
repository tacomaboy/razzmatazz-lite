import { readFileSync, readdirSync } from 'node:fs';
import { decode } from '../../ships/shape.mjs';
for (const dir of ['public/models', 'tools/models/out/ships/vox']) {
  let all = 0, belly = 0;
  for (const f of readdirSync(dir)) {
    if (!/^(helios|nadir|vex|ossar|thyren|kaelos|morvak|dreyne|ixara)_[a-z]+\.json$/.test(f)) continue;
    const m = JSON.parse(readFileSync(`${dir}/${f}`, 'utf8')), g = decode(m), { sx, sy, sz } = m;
    const o = (x, y, z) => x >= 0 && y >= 0 && z >= 0 && x < sx && y < sy && z < sz && g[(z*sy+y)*sx+x];
    for (let z = 0; z < sz; z++) for (let y = 0; y < sy; y++) for (let x = 0; x < sx; x++) {
      if (!o(x, y, z)) continue;
      const side = !o(x+1,y,z) || !o(x-1,y,z) || !o(x,y+1,z) || !o(x,y-1,z) || !o(x,y,z+1), down = !o(x,y,z-1);
      if (side || down) all++;
      if (!side && down) belly++;
    }
  }
  console.log(dir, 'surface', all, 'belly-only', belly, (100*belly/all).toFixed(0) + '%');
}

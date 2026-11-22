import { readFileSync } from 'node:fs';
import { decode } from '../../ships/shape.mjs';
const m = JSON.parse(readFileSync(`tools/models/out/ships/vox/${process.argv[2]}.json`, 'utf8'));
const g = decode(m), { sx, sy, sz } = m;
console.log(JSON.stringify(m.engines), 'emissive', m.emissive);
for (const [ex, ey, ez] of m.engines) {
  let out = '';
  for (let z = sz-1; z >= 0; z--) { if (Math.abs(z+.5-sz/2-ez) > 2.5) continue;
    for (let x = 0; x < sx; x++) { if (Math.abs(x+.5-sx/2-ex) > 3.5) continue;
      let c = ' .';
      for (let y = 0; y < sy; y++) { const v = g[(z*sy+y)*sx+x]; if (v) { c = (m.emissive.includes(v-1) ? '*' : '#') + (y+.5-sy/2-ey).toFixed(0).slice(-1); break; } }
      out += c + ' ';
    } out += '\n'; }
  console.log(ex, ey, ez, '\n' + out);
}

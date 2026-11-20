import '../gallery/common';
import { PlanetRenderer } from '../../src/render/planets';
import { SECTORS } from '../../src/world/sector';
for (const s of SECTORS) {
  const t0 = performance.now();
  new PlanetRenderer(s.planets, s.sun.travel);
  console.log(s.name, s.planets.length, 'planets', (performance.now() - t0).toFixed(0), 'ms');
}

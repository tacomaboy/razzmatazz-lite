import '../gallery/common';
import { SECTORS } from '../../src/world/sector';
for (const s of SECTORS) {
  console.log(s.name);
  const b = s.planets;
  for (const p of b) console.log('  ', p.name.padEnd(16), p.x, p.y, 'r', p.r, p.port ? 'PORT' : '');
  for (let i = 0; i < b.length; i++) for (let j = i + 1; j < b.length; j++) console.log('     gap', b[i].name, '-', b[j].name, Math.round(Math.hypot(b[i].x - b[j].x, b[i].y - b[j].y) - b[i].r - b[j].r));
  for (const st of s.stations) for (const p of b) { const d = Math.hypot(st.x - p.x, st.y - p.y); if (d < p.r + 900) console.log('     station', st.name, 'at', Math.round(d), 'of', p.name); }
  for (const p of b) { const d = Math.hypot(s.gate.x - p.x, s.gate.y - p.y); if (d < p.r + 1500) console.log('     GATE near', p.name, Math.round(d)); }
}

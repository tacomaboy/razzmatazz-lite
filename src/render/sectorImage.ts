/**
 * A chart of a sector as a square image: the nebula clouds as they lie in the flight
 * plane, and the planets as discs. The HUD minimap uses a small one and the sector map
 * a large one; everything that moves (ships, the pilot) is drawn over it by the caller.
 */
import { NEBULA_PALETTES, NEB_W, SECTOR, type PlanetKind, type Sector } from '../world/sector';
import { hex, mix } from './color';

/** Each kind of planet's colour on the charts (the sector map draws them flat from these). */
export const PLANET_MAP_COLOR: Record<PlanetKind, number> = {
  gas: 0xc8925a, ocean: 0x3a8cc0, lava: 0xb03a24, ice: 0xd8eef6, rock: 0x8e877e,
  desert: 0xd8a860, toxic: 0x9ad040, crystal: 0xb0a0ff, industrial: 0x8a8a96, inhabited: 0x4aa070, blackhole: 0xff9a40,
};

export function buildSectorImage(sector: Sector, size: number): Uint32Array {
  const img = new Uint32Array(size * size);
  const voidC = hex(0x070914);
  const pal = NEBULA_PALETTES.map((p) => hex(p[2]));
  const step = NEB_W / size;
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const u = Math.floor((px + 0.5) * step), v = Math.floor((size - 1 - py + 0.5) * step);
      const d = sector.nebDensity[v * NEB_W + u];
      img[py * size + px] = d > 20 ? mix(voidC, pal[sector.nebPal[v * NEB_W + u]], Math.min(1, d / 200)) : voidC;
    }
  const mm = size / SECTOR;
  for (const p of sector.planets) {
    const cx = p.x * mm, cy = size - p.y * mm, r = Math.max(1.5, p.r * mm);
    const c = hex(PLANET_MAP_COLOR[p.kind]);
    // A black hole is a dark disc inside its accretion glow; planets are dithered discs.
    const dark = p.kind === 'blackhole' ? hex(0x000000) : mix(c, voidC, 0.55);
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r) img[y * size + x] = d > r - 1 || (p.kind !== 'blackhole' && (x + y) % 2) ? c : dark;
      }
  }
  return img;
}

/**
 * Gallery: first-person interiors. Every race's fighter cockpit, freighter flight deck,
 * cruiser bridge and dreadnought bridge, over a stand-in view of space, with plausible
 * instrument readings.
 */
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { drawCockpit, type CockpitView } from '../../src/ui/cockpit';
import { hex } from '../../src/render/color';
import { RACES, CLASSES } from '../../src/game/races';
import { mulberry32 } from '../../src/core/noise';
import { seatShots } from './seats';
import { dashShots } from './dash';

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const shots: Shot[] = [];

const STYLE = [
  'solar empire: ivory and gold, sunbursts', 'void pragmatists: bare dark metal, pale edge lights', 'insectile: red chitin ribs, amber',
  'heavy engineers: riveted stone and brass, hazard stripes', 'biomechanical: grown violet structure, glowing vines', 'crystalline archivists: faceted blue crystal, cyan light',
  'scavengers: patched scrap plates, cables', 'aristocrat bankers: plum velvet and gilt, art deco', 'hive mind: white honeycomb, teal cells',
];

/** A stand-in for the view outside: dark space, stars, a planet's limb, a distant ship. */
function space(): void {
  const rnd = mulberry32(99);
  fb.color.fill(hex(0x070914));
  for (let i = 0; i < 260; i++) fb.color[Math.floor(rnd() * H) * W + Math.floor(rnd() * W)] = hex(rnd() < 0.2 ? 0xffffff : 0x8a93b8);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - W * 0.72, y - H * 1.25);
      if (d < H * 0.75) fb.color[y * W + x] = d > H * 0.73 ? hex(0x8fd0ff) : (x + y) % 2 ? hex(0x2a6a9a) : hex(0x245c88);
    }
  for (let x = 0; x < 26; x++) for (let y = 0; y < 5; y++) fb.color[(Math.floor(H * 0.36) + y) * W + Math.floor(W * 0.3) + x] = hex(y === 0 ? 0xc8ccd8 : 0x6a7088);
}

const map = { img: new Uint32Array(72 * 72).fill(hex(0x0b1020)), size: 72, px: 30, py: 40, blips: [{ x: 20, y: 22, color: hex(0xf2c14e) }, { x: 50, y: 48, color: hex(0xff4a4a) }, { x: 44, y: 18, color: hex(0x8ab4ff) }] };

// (SEATS=<regexp>: only the seat pictures whose names match, nothing else, and the manifest left as it is. DASH=1: only
// the live dash's stills, tools/gallery/dash.ts.)
for (let race = 0; race < (process.env.SHEETS_ONLY || process.env.SEATS || process.env.DASH ? 0 : RACES.length); race++) {
  for (const cls of [0, 3, 6, 9]) {
    const c = CLASSES[cls];
    const view: CockpitView = {
      race, cls, speed: 60, top: 100, hull: c.hull * 0.82, hullMax: c.hull, shield: c.shield * 0.6, shieldMax: c.shield, boost: 0.7, time: 12.3,
      target: { label: 'ROGUE CLUTCH FRIGATE', dist: 840, hull: 0.6, shield: 0.3 },
      blips: [{ r: 300, f: 700, c: hex(0xff4a4a) }, { r: -500, f: 200, c: hex(0xc8ccd8) }, { r: 150, f: -400, c: hex(0x5aa0ff) }],
      range: cls >= 5 ? 6000 : 3000, map,
    };
    space();
    drawCockpit(fb, view, 1);
    const name = `${RACES[race].key}_${c.key}`;
    savePng('cockpits', name, fb.color, W, H);
    shots.push({
      name,
      what: `First-person view from inside a ${RACES[race].name} (${STYLE[race]}) ${c.name.toLowerCase()}: ${cls >= 5 ? 'the bridge, with crew stations, looking out through its window' : 'the cockpit, looking out through its canopy'}. Space outside (stars, a planet, a ship) is only a stand-in backdrop: judge the interior. The window must stay large and clear because the player flies and aims through it.`,
      tags: { race: RACES[race].name, cls: c.name },
    });
  }
}
if (!process.env.DASH) seatShots(shots);
if (!process.env.SHEETS_ONLY && !process.env.SEATS) dashShots(shots);
if (!process.env.SEATS && !process.env.DASH) saveManifest('cockpits', shots);
console.log(`${shots.length} pictures in gallery/cockpits`);

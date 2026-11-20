/** Gallery: the room-scale figures on plain sheets (every species by job, view and pose), for looking at. */
import { savePng } from './common';
import { hex } from '../../src/render/color';
import { drawFigure, type Figure, type Pose, type Role } from '../../src/ui/scenes/figures';

const W = 480, H = 270;
const surf = { width: W, height: H, color: new Uint32Array(W * H) };
function sheet(name: string, bg: number, cell: (race: number, col: number) => Figure | null, cols: number, hgt: number, t: number): void {
  surf.color.fill(hex(bg));
  for (let race = 0; race < 9; race++)
    for (let col = 0; col < cols; col++) {
      const f = cell(race, col);
      if (!f) continue;
      const rows = hgt > 45 ? 3 : 4, perRow = Math.ceil((9 * cols) / rows);
      const i = race * cols + col, x = 22 + (i % perRow) * ((W - 30) / perRow), y = 78 + Math.floor(i / perRow) * ((H - 20) / rows) + (f.sit && f.view === 'back' ? -20 : 0);
      drawFigure(surf, x, y, { ...f, h: hgt, t });
    }
  savePng('figures', name, surf.color, W, H, 3);
}
const KEEP: [Role, Pose][] = [['barkeep', 'polish'], ['trader', 'tap'], ['mechanic', 'wrench']];
const KEEP2: [Role, Pose][] = [['agent', 'tap'], ['yardmaster', 'point'], ['merc', 'arms']];
sheet('keepers_a', 0x5a5248, (race, c) => ({ race, role: KEEP[c][0], pose: KEEP[c][1], view: 'front', dir: c & 1 ? -1 : 1, h: 52 }), 3, 52, 1.2);
sheet('keepers_a2', 0x5a5248, (race, c) => ({ race, role: KEEP[c][0], pose: KEEP[c][1], view: 'front', dir: c & 1 ? -1 : 1, h: 52 }), 3, 52, 4.9);
sheet('keepers_b', 0x30343e, (race, c) => ({ race, role: KEEP2[c][0], pose: KEEP2[c][1], view: 'front', dir: 1, h: 52 }), 3, 52, 2.0);
sheet('people_front', 0x8a8474, (race, c) => ({ race, role: c === 2 ? 'spacer' : c === 1 ? 'officer' : 'civilian', pose: c === 1 ? 'read' : 'idle', view: 'front', dir: 1, tone: race + c, h: 52 }), 3, 52, 0.4);
sheet('people_back', 0x5a5248, (race, c) => ({ race, role: c === 2 ? 'merc' : c === 1 ? 'spacer' : 'civilian', view: 'back', dir: 1, tone: race + c, sit: c === 0, h: 52 }), 3, 52, 0.4);
sheet('people_side', 0x30343e, (race, c) => ({ race, role: c === 2 ? 'civilian' : c === 1 ? 'trader' : 'spacer', pose: c === 2 ? 'idle' : 'walk', view: 'side', dir: c === 1 ? -1 : 1, tone: race, sit: c === 2, h: 52 }), 3, 52, 0.55);
sheet('small', 0x5a5248, (race, c) => ({ race, role: ([['barkeep', 'trader', 'mechanic', 'civilian'] as Role[]][0])[c], pose: (['polish', 'tap', 'wrench', 'walk'] as Pose[])[c], view: c === 3 ? 'side' : 'front', dir: 1, tone: race, h: 39 }), 4, 39, 1.2);
console.log('figure sheets in gallery/figures');

import { BPM } from '../audio/music';
import { hex, mix } from '../render/color';
import type { FrameBuffer } from '../render/framebuffer';
import type { CockpitView } from '../ui/cockpit';
import type { Style } from '../ui/cockpit/kit';
import { drawWidgetAt } from '../ui/cockpit/live';
import { LAMP_COL } from '../ui/cockpit/screens';
import { S_ARC, S_SPC, sigCol, sigLevel } from '../ui/cockpit/sig';
import { drawText } from '../ui/font';

const LAMPS = [S_ARC, S_SPC], LAMP_Y = [2, 8];

/**
 * The ARM / SPC plate's picture (the painted dash's, cockpit/hull.ts armPanel, on a 3D cockpit's small instrument): ARM
 * and SPC in the race's glow, their lamps (the guns' arc, the special), the special's live bar with RDY / ON / CHG.
 * (Written by the local coding model, qwen3-coder-next, to a spec.)
 */
export function armFace(tex: FrameBuffer, v: CockpitView, style: Style, dark: number): void {
  const glow = hex(style.glow);
  tex.color.fill(dark);
  drawText(tex, 'ARM', 1, 1, glow);
  drawText(tex, 'SPC', 1, 7, glow);
  const beat = v.beat ?? v.time * (BPM / 60), x = tex.width - 5;
  for (let l = 0; l < LAMPS.length; l++) {
    const sv = v.sig ? v.sig[LAMPS[l]] : 0;
    const lv = sigLevel(sv, v.time, beat, v.pulse !== false);
    const c = LAMP_COL[sigCol(sv)] || glow;
    const col = lv > 0 ? mix(mix(dark, c, 0.2), c, lv) : mix(dark, c, 0.2);
    for (let dy = 0; dy < 3; dy++) for (let dx = 0; dx < 3; dx++) {
      const px = x + dx, py = LAMP_Y[l] + dy;
      if (px >= 0 && px < tex.width && py >= 0 && py < tex.height) tex.color[py * tex.width + px] = col;
    }
  }
  // (The bar under both rows; its word, RDY / ON / CHG, beside SPC.)
  drawWidgetAt(tex, v, { layer: 1, kind: 'arm', x: 4, y: tex.height - 3, w: tex.width - 6, h: 2, a: -5, b: 0 }, style);
}

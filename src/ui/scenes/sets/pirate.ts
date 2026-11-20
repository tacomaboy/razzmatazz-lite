/**
 * PIRATE DEN (never docked at, but kept): the mining cave turned smugglers'
 * hideout, with red ambience, grime, graffiti and a skull over the tunnel.
 */
import { hex, mix, shade } from '../../../render/color';
import { INK, hash2, line, rect, txt } from '../kit';
import type { Stage } from '../stage';
import { buildMining } from './mining';

export function buildPirate(st: Stage): void {
  buildMining(st);
  const s = st.bg, W = st.W, H = st.H;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = s.color[i];
    s.color[i] = hash2(x >> 1, y >> 1, st.ctx.seed) < 0.14 ? shade(c, 0.7) : mix(c, hex(0x501010), 0.18);
  }
  const cx = Math.round(W * 0.5), cy = st.top + Math.round((st.bot - st.top) * 0.12), sk = hex(0xe8e0d0);
  rect(s, cx - 4, cy, 9, 7, sk); rect(s, cx - 3, cy + 7, 7, 3, sk);
  rect(s, cx - 2, cy + 2, 2, 2, INK); rect(s, cx + 1, cy + 2, 2, 2, INK);
  line(s, cx - 9, cy + 11, cx + 9, cy + 16, hex(0xd03030)); line(s, cx + 9, cy + 11, cx - 9, cy + 16, hex(0xd03030));
  txt(s, 'NO LAW', 8, st.top + 30, hex(0xd03030));
  st.blink(cx - 1, cy - 5, hex(0xff3030), 0.9, 0, 0.5, 3, 3);
}

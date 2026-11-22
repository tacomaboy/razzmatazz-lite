/**
 * PIRATE DEN: the mining cave turned smugglers' hideout, with red ambience,
 * grime, graffiti and a skull over the tunnel. The gun runner works out of a
 * scrap shack perched on the end of the timber crossbeam, up a ladder: the
 * cave face below has no room left for another door.
 */
import { hex, mix, shade } from '../../../render/color';
import { INK, glow, hash2, line, put, rect, textWidth, txt } from '../kit';
import { Garb } from '../actors';
import { figure } from '../props';
import { SIGN_C, type Stage } from '../stage';
import { buildMining } from './mining';

/** The beam's lit top edge, as the mining set paints it. */
const BEAM_TOP = hex(0xa87a44);

export function buildPirate(st: Stage): void {
  buildMining(st);
  const s = st.bg, W = st.W, H = st.H;
  const T = st.top, U = st.bot - T, fy = Math.round(T + U * 0.55);
  // Find the crossbeam before the den's grime goes over it (its height follows the cave roof).
  const bx = Math.round(W * 0.12) - 5;
  let tb = Math.round(T + U * 0.3);
  for (let y = T; y < fy; y++) if (s.color[y * W + bx] === BEAM_TOP) { tb = y; break; }
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x, c = s.color[i];
    s.color[i] = hash2(x >> 1, y >> 1, st.ctx.seed) < 0.14 ? shade(c, 0.7) : mix(c, hex(0x501010), 0.18);
  }
  const cx = Math.round(W * 0.5), cy = st.top + Math.round((st.bot - st.top) * 0.12), sk = hex(0xe8e0d0);
  rect(s, cx - 4, cy, 9, 7, sk); rect(s, cx - 3, cy + 7, 7, 3, sk);
  rect(s, cx - 2, cy + 2, 2, 2, INK); rect(s, cx + 1, cy + 2, 2, 2, INK);
  line(s, cx - 9, cy + 11, cx + 9, cy + 16, hex(0xd03030)); line(s, cx + 9, cy + 11, cx - 9, cy + 16, hex(0xd03030));
  // The graffiti goes on the wall away from the gun shack.
  txt(s, 'NO LAW', st.mirror ? W - 8 - textWidth('NO LAW') : 8, st.top + 30, hex(0xd03030));
  st.blink(cx - 1, cy - 5, hex(0xff3030), 0.9, 0, 0.5, 3, 3);
  if (st.has.has('armory')) gunShack(st, tb, fy);
}

/**
 * The gun runner's shack on the beam's far end over the roof prop: patched scrap plates under a
 * tin lid, a hatch lit red with guns hung inside and the runner at the sill, a ladder down the prop.
 */
function gunShack(st: Stage, tb: number, fy: number): void {
  const { W, kit: k, p } = st, s = st.bg, U = st.bot - st.top;
  const sw = Math.max(32, Math.round(W * 0.085)), sh = Math.max(22, Math.round(U * 0.11));
  const x0 = st.mx(Math.round(W * 0.88 - sw / 2), sw), y0 = tb - 1 - sh, red = hex(0xff6a4a);
  const PLATES = [hex(0x7a3a24), hex(0x5a5a60), hex(0x8a6a3a), hex(0x4a4a3a)];
  // The ladder down the prop to the cave floor, then brackets under the overhang.
  const lx = Math.round(W * 0.88) - 3 + (st.mirror ? 8 : -6);
  for (const rx of [lx, lx + 5]) { rect(s, rx - 1, tb + 5, 3, fy - tb - 5, INK); rect(s, rx, tb + 5, 1, fy - tb - 5, hex(0x8a5a2c)); }
  for (let y = tb + 8; y < fy; y += 4) rect(s, lx, y, 5, 1, hex(0x7a4e26));
  for (const ex of [x0 + 1, x0 + sw - 2]) line(s, ex, tb + 4, Math.round(W * 0.88), tb + 12, INK);
  // Body: plates of whatever was to hand, seams and rivets.
  rect(s, x0 - 1, y0 - 1, sw + 2, sh + 2, INK);
  for (let y = y0; y < y0 + sh; y++)
    for (let x = x0; x < x0 + sw; x++) {
      const pi = (((x - x0) / 9) | 0) + (y - y0 < sh / 2 ? 0 : 2), c = PLATES[(pi + ((hash2(pi, 1, st.ctx.seed) * 4) | 0)) % 4];
      put(s, x, y, (x - x0) % 9 === 0 || y === y0 + (sh >> 1) ? INK : shade(c, 0.8 + 0.25 * hash2(x >> 2, y >> 2, 7)));
    }
  for (let x = x0 + 3; x < x0 + sw; x += 9) { put(s, x, y0 + 2, shade(p.metal, 1.4)); put(s, x, y0 + sh - 3, shade(p.metal, 1.4)); }
  // A tin lid, overhanging and tipped.
  line(s, x0 - 4, y0 - 2, x0 + sw + 3, y0 - 4, INK);
  rect(s, x0 - 3, y0 - 3, sw + 6, 2, shade(p.metal, 0.9)); rect(s, x0 - 3, y0 - 4, sw + 6, 1, shade(p.metal, 1.3));
  // The hatch: red light, rifles and pistols hung on the back, the runner leaning on the sill.
  const hx = x0 + 4, hy = y0 + 4, hw = sw - 8, hh = sh - 7;
  rect(s, hx - 1, hy - 1, hw + 2, hh + 2, INK); rect(s, hx, hy, hw, hh, hex(0x1e0a08));
  glow(s, hx + hw / 2, hy + hh * 0.4, hw * 0.6, hh * 0.6, red, 0.45);
  for (let i = 0; i < 2; i++) { const gy = hy + 2 + i * 3; rect(s, hx + 2, gy, hw - 6, 1, shade(p.metal, 0.6)); rect(s, hx + hw - 5, gy, 2, 2, hex(0x5a3a24)); }
  for (let gx = hx + 2; gx < hx + hw - 3; gx += 5) { rect(s, gx, hy + 8, 3, 1, shade(p.metal, 0.7)); put(s, gx, hy + 9, shade(p.metal, 0.7)); }
  figure(s, hx + (hw >> 1), hy + hh - 1, st.race, 4, Garb.Hood);
  rect(s, hx - 2, hy + hh - 2, hw + 4, 3, INK); rect(s, hx - 1, hy + hh - 2, hw + 2, 1, hex(0x8a5a2c));
  const sg = k.sign(s, x0 + sw / 2, Math.max(st.top + 3, y0 - 15), 'GUNS', SIGN_C.armory, 'armory');
  st.blink(st.mirror ? x0 + sw - 3 : x0 + 1, y0 + 1, red, 0.7, 0.3, 0.6, 2, 2);
  const top = Math.min(sg.y, y0 - 4);
  st.spot('armory', Math.min(x0 - 4, sg.x - 2), top - 1, Math.max(sw + 8, sg.w + 4), tb + 6 - top);
}

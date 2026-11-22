/**
 * Room-scale people: figures drawn at their own size (about fifty pixels tall), not
 * street walkers blown up. Each of the nine species has its own head and build (Vex
 * antennae and a second pair of arms, Kaelos crystal, Morvak hood and goggles...),
 * each job its own clothes, and the keepers work with their hands, look about and blink.
 *
 * A figure is painted into a small scratch surface with the scene kit's primitives and
 * then copied out with a one-pixel ink outline round its silhouette, mirrored for
 * figures that face left.
 */
import { hex, mix, shade } from '../../render/color';
import { INK, RC, SKIN, skinOf, disc, ell, line, poly, put, rect, type Surf } from './kit';

export type Role = 'civilian' | 'spacer' | 'barkeep' | 'trader' | 'agent' | 'officer' | 'mechanic' | 'yardmaster' | 'merc';
export type Pose = 'idle' | 'polish' | 'tap' | 'wrench' | 'point' | 'walk' | 'arms' | 'read';

export interface Figure {
  race: number;
  role: Role;
  /** Feet to crown, in pixels (crests, antennae and hats rise above it). */
  h: number;
  /** Seen from the front, from behind, or in profile. */
  view: 'front' | 'back' | 'side';
  /** +1 faces (or works toward) the right, -1 the left. */
  dir: number;
  /** Varies the clothes of ordinary people. */
  tone?: number;
  pose?: Pose;
  /** Sitting: on a stool seen from behind (the anchor is the seat), or in profile on a bench (the anchor is the floor). */
  sit?: boolean;
  /** Seconds, for the small movements. */
  t?: number;
}

const CW = 112, CH = 144, OX = 56, OY = 112;
/** The row the figure's anchor is painted on: moved down while a seated figure's upper body is drawn. */
let OYv = OY;
const C: Surf = { width: CW, height: CH, color: new Uint32Array(CW * CH) };

// ---- drawing into the scratch surface, in figure coordinates (feet at 0,0; up is negative y) ----
const R = (x: number, y: number, w: number, h: number, c: number): void => rect(C, OX + x, OYv + y, w, h, c);
const P = (x: number, y: number, c: number): void => put(C, OX + x, OYv + y, c);
const E = (cx: number, cy: number, rx: number, ry: number, c: number): void => ell(C, OX + cx, OYv + cy, rx, ry, c);
const D = (cx: number, cy: number, r: number, c: number): void => disc(C, OX + cx, OYv + cy, r, c);
const L = (x0: number, y0: number, x1: number, y1: number, c: number): void => line(C, OX + x0, OYv + y0, OX + x1, OYv + y1, c);
const G = (pts: number[], c: number): void => {
  const q = pts.slice();
  for (let i = 0; i < q.length; i += 2) { q[i] += OX; q[i + 1] += OYv; }
  poly(C, q, c);
};
/** A limb: a thick stroke from joint to joint, darker down its shadow side. */
function limb(x0: number, y0: number, x1: number, y1: number, w: number, c: number, sh: number): void {
  const n = Math.max(1, Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)));
  const a = -(w >> 1);
  for (let i = 0; i <= n; i++) {
    const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
    R(x + a, y + a, w, w, c);
    R(x + a + w - 1, y + a, 1, w, sh);
  }
}

const H = (n: number): number => hex(n);
const DARK = H(0x15161e), BOOT = H(0x24242c), GLASS = H(0xc8f0ff), STEEL = H(0x9098a8), CYAN = H(0x6ff3ff), GOLDC = H(0xf2d36b);

interface Clothes { top: number; legs: number; boots: number; trim: number; sleeves: number; glove: number }

function clothes(f: Figure): Clothes {
  const rc = RC[f.race], tone = f.tone ?? 0, sk = skinOf(f.race, f.tone ?? 0);
  const c: Clothes = { top: rc, legs: shade(rc, 0.45), boots: BOOT, trim: GOLDC, sleeves: rc, glove: sk };
  switch (f.role) {
    case 'barkeep': c.top = H(0x2e2a34); c.sleeves = H(0xddd8cc); c.legs = H(0x2a2a32); c.trim = rc; break;
    case 'trader': c.top = mix(rc, H(0x7a5230), 0.55); c.sleeves = c.top; c.legs = H(0x3a3028); c.trim = GOLDC; break;
    case 'agent': c.top = H(0x2c3852); c.sleeves = c.top; c.legs = H(0x1e2536); c.trim = rc; break;
    case 'officer': c.top = H(0x4a5a3a); c.sleeves = c.top; c.legs = H(0x333c2a); c.trim = rc; break;
    case 'mechanic': c.top = tone & 1 ? H(0x3a6aa0) : H(0xd07a2a); c.sleeves = H(0x6a6e78); c.legs = c.top; c.glove = H(0x3a3a40); c.trim = H(0xf0c020); break;
    case 'yardmaster': c.top = H(0xe8c020); c.sleeves = mix(rc, H(0x8a8a90), 0.5); c.legs = H(0x34384a); c.trim = H(0xf4f4f0); break;
    case 'merc': c.top = H(0x3c4250); c.sleeves = H(0x2a2e38); c.legs = H(0x2c3038); c.trim = rc; c.glove = H(0x24262c); break;
    case 'spacer': c.top = [H(0x8a4a2a), H(0x4a6a8a), H(0x5a7a5a), H(0x7a6a9a)][tone & 3]; c.sleeves = c.top; c.legs = shade(c.top, 0.6); c.trim = H(0xd8d8e0); break;
    default: {
      const tops = [rc, shade(rc, 0.72), mix(rc, H(0xd8d8d8), 0.45), H(0x4a6a8a), H(0x8a5a3a), H(0x5a7a5a), mix(rc, H(0x3a2a4a), 0.5)];
      c.top = tops[tone % tops.length]; c.sleeves = c.top;
      c.legs = [H(0x2e3038), H(0x4a3a2c), shade(c.top, 0.5)][tone % 3];
    }
  }
  // Skin that would vanish against the clothes or the walls gets gloves.
  if (f.race === 5) c.glove = H(0x7fd8f8);
  return c;
}

/** Everything about a figure's size, worked out once from its height. */
interface Build { u: number; legH: number; hip: number; sho: number; neckTop: number; hw: number; hh: number; sw: number; ww: number; legW: number; armW: number; headCy: number; crown: number }

function build(f: Figure): Build {
  const u = f.h / 52, r = (v: number) => Math.round(v * u);
  const stocky = f.race === 3, slim = f.race === 2 || f.race === 8 || f.race === 4;
  const legH = r(stocky ? 19 : 22), torso = r(stocky ? 19 : 16), neck = Math.max(1, r(stocky ? 1 : 2));
  const hh = r(f.race === 1 ? 13 : 12), hw = Math.max(3, r(stocky ? 7 : 6));
  const hip = -legH, sho = hip - torso, neckTop = sho - neck;
  return {
    u, legH, hip, sho, neckTop, hw, hh,
    sw: Math.max(4, r(stocky ? 10 : slim ? 7 : 8)), ww: Math.max(3, r(stocky ? 8 : slim ? 5 : 6)),
    legW: Math.max(3, r(stocky ? 6 : 5)), armW: Math.max(3, r(stocky ? 5 : 4)),
    headCy: neckTop - (hh >> 1), crown: neckTop - hh,
  };
}

// ---- heads ----------------------------------------------------------------------------------

/**
 * A head centred on x = cx with its chin on row `chin`. `face`: 0 from behind, 1 from the
 * front, 2 in profile (looking toward +x). `look` slides the features a pixel or two.
 */
function head(f: Figure, b: Build, cx: number, chin: number, face: number, look: number, blink: boolean, t: number): void {
  const { hw, hh } = b, u = b.u;
  const r = (v: number) => Math.round(v * u);
  const top = chin - hh, cy = chin - (hh >> 1);
  const sk = skinOf(f.race, f.tone ?? 0), sh = shade(sk, 0.72);
  const eyeY = cy - Math.max(1, r(1)), ex = Math.max(2, r(2.6)), es = u > 0.85 ? 2 : 1;
  const lk = face === 2 ? Math.max(1, r(2)) : look;
  const skull = (c: number, s: number, rx = hw, ry = hh >> 1): void => { E(cx, cy, rx, ry, s); E(cx - 1, cy, rx - 1, ry, c); };
  /** Two eyes from the front, one in profile, none from behind. */
  const eyes = (c: number, glint = 0): void => {
    if (!face) return;
    for (const s of face === 2 ? [1] : [-1, 1]) {
      const x = cx + s * ex + lk - (s > 0 ? es - 1 : 0) + (face === 2 ? 0 : 0);
      if (blink) R(x, eyeY + es - 1, es, 1, sh);
      else { R(x, eyeY, es, es, c); if (glint && es > 1) P(x, eyeY, glint); }
    }
  };
  const mouth = (c: number): void => { if (face) R(cx - 1 + lk, chin - Math.max(2, r(3)), face === 2 ? 2 : 3, 1, c); };
  const nose = (): void => { if (face === 2) { P(cx + hw + 1, cy, sk); P(cx + hw + 1, cy + 1, sh); } else if (face === 1 && u > 0.85) P(cx + lk, cy + 1, sh); };

  switch (f.race) {
    case 0: { // Helios: human, sun-bleached hair, a gold circlet with a sun stone
      const hair = H(0xb07a2a);
      skull(sk, sh);
      if (!face) { E(cx, cy - 1, hw, (hh >> 1) - 1, shade(hair, 0.8)); E(cx - 1, cy - 1, hw - 1, (hh >> 1) - 1, hair); }
      else {
        R(cx - hw + 1, top, hw * 2 - 1, r(3), hair); R(cx - hw, top + 1, 1, r(5), hair); R(cx + hw, top + 1, 1, r(4), shade(hair, 0.8));
        if (face === 2) R(cx - hw, top + 1, r(3), r(7), hair);
      }
      R(cx - hw + 1, top + r(3), hw * 2 - 1, 1, GOLDC);
      if (face === 1) P(cx + lk, top + r(3), H(0xfff6c0));
      eyes(H(0x2a2018), H(0xffffff)); nose(); mouth(shade(sk, 0.55));
      break;
    }
    case 1: { // Nadir: pale, hairless, a dark visor and a rebreather collar
      skull(sk, sh);
      if (face) {
        const vy = eyeY - 1, vh = Math.max(2, r(3));
        R(face === 2 ? cx - 1 : cx - hw + 1, vy, face === 2 ? hw + 1 : hw * 2 - 1, vh, H(0x141a26));
        R(cx + lk + (face === 2 ? 1 : -1), vy + 1, Math.max(2, r(3)), 1, blink ? H(0x2a4a5a) : CYAN);
        R(face === 2 ? cx : cx - r(3), chin - r(4), face === 2 ? hw : r(6) + 1, r(4), H(0x3a4050));
        for (let i = 0; i < 3; i++) P(cx - 2 + i * 2 + (face === 2 ? 2 : 0), chin - r(2), H(0x12151c));
      } else { R(cx - hw + 1, chin - r(3), hw * 2 - 1, r(3), H(0x3a4050)); L(cx, top + 2, cx, chin - r(4), sh); }
      break;
    }
    case 2: { // Vex: a wedge of red chitin, great dark eyes, mandibles, two long antennae
      const ch = sk, dk = shade(ch, 0.62), amber = H(0xff9a2a);
      G([cx - hw, top + 1, cx + hw + 1, top + 1, cx + hw + 1, cy, cx + 2, chin + 1, cx - 1, chin + 1, cx - hw, cy], dk);
      G([cx - hw, top + 1, cx + hw, top + 1, cx + hw, cy, cx + 1, chin, cx - 1, chin, cx - hw, cy], ch);
      E(cx, top + 1, hw, Math.max(1, r(2)), ch);
      L(cx, top, cx, cy + (face ? 0 : r(3)), dk);
      if (!face) { L(cx - r(3), top + 2, cx - r(2), chin - 2, dk); L(cx + r(3), top + 2, cx + r(2), chin - 2, dk); }
      for (const s of [-1, 1]) {
        const ax = cx + s * r(2), tipx = cx + s * r(8), tipy = top - r(6) + Math.round(Math.sin(t * 1.3 + s) * 1);
        L(ax, top, cx + s * r(5), top - r(5), dk); L(cx + s * r(5), top - r(5), tipx, tipy, dk); P(tipx, tipy, amber);
      }
      if (face) {
        for (const s of face === 2 ? [1] : [-1, 1]) {
          const x = cx + s * ex + lk;
          E(x, eyeY, Math.max(1, r(1.6)), Math.max(1, r(2)), blink ? dk : H(0x100808));
          if (!blink) P(x - (s < 0 ? 0 : 1), eyeY - 1, amber);
        }
        P(cx - 1 + lk, chin, H(0x100808)); P(cx + 1 + lk, chin, H(0x100808)); P(cx - 2 + lk, chin - 1, dk); P(cx + 2 + lk, chin - 1, dk);
      }
      break;
    }
    case 3: { // Ossar: a block of grey stone, a heavy brow, small bright eyes, a braided beard ringed in brass
      const st = sk, dk = shade(st, 0.62), brass = H(0xc89a3a);
      R(cx - hw, top, hw * 2 + 1, hh, dk); R(cx - hw, top, hw * 2, hh, st);
      P(cx - hw, top, 0); P(cx + hw, top, 0); P(cx - hw, top + 1, st);
      P(cx - r(3), top + 1, dk); P(cx + r(2), top + 2, dk);
      if (face) {
        R(face === 2 ? cx - 1 : cx - hw, eyeY - 2, face === 2 ? hw + 2 : hw * 2 + 1, 2, dk);
        for (const s of face === 2 ? [1] : [-1, 1]) R(cx + s * ex + lk - (s > 0 ? 1 : 0), eyeY, es, 1, blink ? dk : H(0x7ff4f8));
        const by = chin - r(4), bw = face === 2 ? hw : hw * 2 - 1, bx = face === 2 ? cx + 1 : cx - hw + 1;
        R(bx, by, bw, r(4) + r(4), H(0x4e4a44)); R(bx + 1, by + r(8) - 1, bw - 2, r(2), H(0x4e4a44));
        for (let x = bx + 1; x < bx + bw - 1; x += 2) L(x, by + 1, x, by + r(8), H(0x3a3632));
        R(bx + 1, by + r(5), bw - 2, 1, brass);
        R(cx - 1 + lk, by, 3, 1, H(0x2a2622));
      } else { R(cx - hw + 1, top + r(3), hw * 2 - 2, 1, dk); R(cx - 1, chin - 1, 3, r(5), H(0x4e4a44)); P(cx, chin + r(2), brass); }
      break;
    }
    case 4: { // Thyren: a long violet head, glowing eyes and markings, tendrils that sway
      const vi = sk, dk = shade(vi, 0.65), gl = H(0x7dff8a);
      for (const s of face === 2 ? [-1] : [-1, 1])
        for (let k = 0; k < 2; k++) {
          const sway = Math.round(Math.sin(t * 1.1 + k * 1.7 + s) * 1.2);
          const x0 = cx + s * (hw - k * 2), x1 = cx + s * (hw + 2 - k) + sway, y1 = chin + r(5) + k * r(4);
          L(x0, cy - 1, x1, y1, dk); L(x0 + s, cy - 1, x1 + s, y1, shade(vi, 0.85)); P(x1 + s, y1 + 1, gl);
        }
      E(cx, cy - 1, hw, (hh >> 1) + 1, dk); E(cx - 1, cy - 1, hw - 1, (hh >> 1) + 1, vi);
      if (!face) { L(cx, top, cx + Math.round(Math.sin(t) * 1), chin + r(8), dk); P(cx + Math.round(Math.sin(t) * 1), chin + r(8) + 1, gl); P(cx - r(2), cy - 2, gl); P(cx + r(2), cy, gl); }
      else {
        for (const s of face === 2 ? [1] : [-1, 1]) {
          const x = cx + s * ex + lk - (s > 0 ? es - 1 : 0);
          if (blink) R(x, eyeY + 1, es, 1, dk); else { R(x, eyeY, es, es, gl); P(x + (s > 0 ? es - 1 : 0), eyeY - 1, gl); }
        }
        P(cx + lk, top + r(2), gl); P(cx + lk, top + r(4), gl);
        R(cx - 1 + lk, chin - r(2), face === 2 ? 2 : 2, 1, dk);
      }
      break;
    }
    case 5: { // Kaelos: a cut crystal lit from inside, two white facets for eyes
      const mid = H(0x6fc8f0), lite = H(0xd0f8ff), dk = H(0x3a78b8), pulse = Math.sin(t * 2.2) > 0.2;
      const pts = [cx, top - r(3), cx + hw, top + r(3), cx + hw - 1, chin - r(3), cx, chin + 1, cx - hw + 1, chin - r(3), cx - hw, top + r(3)];
      G(pts, mid);
      G([cx, top - r(3), cx + hw, top + r(3), cx + hw - 1, chin - r(3), cx, chin + 1, cx + 1, cy], dk);
      G([cx, top - r(3), cx - hw, top + r(3), cx - hw + 1, chin - r(3), cx - r(2), cy], face ? lite : mid);
      L(cx, top - r(3), cx, chin, shade(mid, 0.8));
      P(cx - 1, cy, pulse ? H(0xffffff) : lite);
      if (face) for (const s of face === 2 ? [1] : [-1, 1]) R(cx + s * ex + lk - (s > 0 ? 1 : 0), eyeY, 2, 1, blink ? mid : H(0xffffff));
      else L(cx - r(3), top + r(3), cx - r(2), chin - r(3), dk);
      break;
    }
    case 6: { // Morvak: a ragged hood, two lit goggle lenses in the dark of it, a filter mask
      const cl = H(0x7a6448), dk = shade(cl, 0.6), lens = H(0xff8a30);
      E(cx, cy - 1, hw + 2, (hh >> 1) + 2, dk); E(cx - 1, cy - 1, hw + 1, (hh >> 1) + 2, cl);
      G([cx - hw - 2, cy, cx + hw + 2, cy, cx + hw + 1, chin + r(3), cx - hw - 1, chin + r(3)], cl);
      R(cx + hw, cy, 2, chin + r(3) - cy, dk);
      P(cx - hw - 1, chin + r(3), cl); P(cx + r(2), chin + r(3), cl); P(cx - r(2), chin + r(3) + 1, cl);
      if (face) {
        const fx = face === 2 ? cx + 1 : cx - hw + 1, fw = face === 2 ? hw + 1 : hw * 2 - 1;
        E(fx + (fw >> 1), cy, fw >> 1, (hh >> 1) - 1, H(0x15110e));
        for (const s of face === 2 ? [1] : [-1, 1]) {
          const x = cx + s * ex + lk;
          D(x, eyeY, u > 0.85 ? 2 : 1, blink ? H(0x7a4a20) : lens);
          if (!blink) P(x, eyeY, H(0xffe0a0));
        }
        if (face === 1) L(cx - ex + lk + 2, eyeY, cx + ex + lk - 2, eyeY, H(0x3a3028));
        R(cx - 2 + lk, chin - r(3), face === 2 ? 4 : 5, r(3), H(0x4c4842)); P(cx - 1 + lk, chin - r(2), H(0x1a1816)); P(cx + 1 + lk, chin - r(2), H(0x1a1816));
      } else { L(cx, top - 1, cx, chin + r(2), dk); L(cx - r(3), cy, cx - r(4), chin + r(2), dk); }
      break;
    }
    case 7: { // Dreyne: high dressed hair bound in gold, a monocle, a pointed beard
      const hair = H(0x2a1430), hl = H(0x4a2a52);
      const th = r(7);
      E(cx, top - (th >> 1) + 1, hw - 1, (th >> 1) + 1, hair); R(cx - hw + 1, top - 1, hw * 2 - 1, r(3), hair);
      L(cx - r(2), top - th + 2, cx - r(2), top, hl);
      skull(sk, sh);
      R(cx - hw + 1, top, hw * 2 - 1, r(2), hair); R(cx - hw + 1, top - 1, hw * 2 - 1, 1, GOLDC);
      if (!face) { E(cx, cy, hw, (hh >> 1), hair); E(cx - 1, cy, hw - 1, (hh >> 1) - 1, hl); E(cx - 1, cy + 1, hw - 2, (hh >> 1) - 2, hair); R(cx - hw + 1, top - 1, hw * 2 - 1, 1, GOLDC); }
      else {
        eyes(H(0x1a1018), H(0xffffff)); nose();
        const mx = cx + ex + lk - 1;
        if (u > 0.85) { P(mx - 1, eyeY - 1, GOLDC); P(mx + 2, eyeY - 1, GOLDC); P(mx - 1, eyeY + 2, GOLDC); P(mx + 2, eyeY + 2, GOLDC); L(mx + 2, eyeY + 2, mx + 3, chin, GOLDC); }
        else P(mx + 1, eyeY + 1, GOLDC);
        R(cx - 1 + lk, chin - r(3), face === 2 ? 2 : 3, 1, hair); P(cx + lk + (face === 2 ? 1 : 0), chin, hair); P(cx + lk + (face === 2 ? 1 : 0), chin - 1, hair);
      }
      break;
    }
    default: { // Ixara: a smooth white dome with a band of teal light across it
      const wh = sk, dk = H(0xc4d4d6), teal = H(0x30d8c0), hot = H(0xb0fff4);
      E(cx, cy - 1, hw + 1, (hh >> 1) + 1, dk); E(cx - 1, cy - 1, hw, (hh >> 1) + 1, wh);
      P(cx - r(2), top + 1, H(0xffffff)); P(cx - r(3), top + 2, H(0xffffff));
      R(cx, top - r(2), 1, r(2), dk); P(cx, top - r(2) - 1, teal);
      if (face) {
        const vx = face === 2 ? cx - 1 : cx - hw + 1, vw = face === 2 ? hw + 2 : hw * 2 - 1, vh = Math.max(2, r(3));
        R(vx, eyeY - 1, vw, vh, blink ? H(0x1a8a7a) : teal);
        const scan = vx + 1 + (Math.floor(t * 5) % Math.max(1, vw - 2));
        if (!blink) { R(scan, eyeY - 1, 1, vh, hot); P(cx + lk * 2 + (face === 2 ? 2 : 0), eyeY, hot); }
      } else { R(cx - 1, cy, 3, 1, teal); L(cx - hw + 1, chin - r(2), cx + hw - 1, chin - r(2), dk); }
    }
  }
}

/** A hard hat or a cap over whatever head is under it. */
function hat(f: Figure, b: Build, cx: number, face: number): void {
  const top = b.crown, hw = b.hw, r = (v: number) => Math.round(v * b.u);
  // Antennae, tendrils, crystal, a hood or a dome: no hat goes over those.
  if (f.race !== 0 && f.race !== 1 && f.race !== 3 && f.race !== 7) return;
  if (f.role === 'mechanic' || f.role === 'yardmaster') {
    const c = f.role === 'mechanic' ? H(0xf0c020) : H(0xf4f4f0), d = shade(c, 0.75);
    E(cx, top + r(1), hw + 1, r(3), d); E(cx - 1, top + r(1), hw, r(3), c);
    R(cx - hw - 1, top + r(2), hw * 2 + 3, r(2), c); R(cx + hw, top + r(2), 2, r(2), d);
    if (face === 2) R(cx + hw + 1, top + r(3), r(3), 1, c);
    R(cx - 1, top - r(2), 2, r(2), d);
  } else if (f.role === 'officer') {
    const c = H(0x3a4a2e);
    E(cx - 1, top + r(1), hw + 1, r(3), c); R(cx - hw, top + r(2), hw * 2 + 1, 1, shade(c, 0.7)); P(cx, top + r(1), GOLDC);
  }
}

// ---- bodies ---------------------------------------------------------------------------------

/** What is worn over the torso, between shoulders (y = sho) and hips (y = hip), seen from the front or behind. */
function dress(f: Figure, b: Build, c: Clothes, front: boolean): void {
  const { sho, hip, sw, ww } = b, r = (v: number) => Math.round(v * b.u);
  const dk = shade(c.top, 0.68), th = hip - sho;
  const torso = (col: number, shd: number): void => {
    G([-sw, sho, sw + 1, sho, ww + 1, hip, -ww, hip], shd);
    G([-sw, sho, sw - 1, sho, ww - 1, hip, -ww, hip], col);
    R(-sw + 1, sho - 1, sw * 2 - 1, 1, col);
  };
  torso(c.top, dk);
  switch (f.role) {
    case 'barkeep': {
      // Waistcoat over a shirt, a bow tie, and the apron tied at the waist.
      if (front) { G([-r(2), sho, r(2) + 1, sho, 1, sho + r(8), 0, sho + r(8)], c.sleeves); R(-r(2), sho + 1, r(4) + 1, 2, c.trim); P(0, sho + 1, shade(c.trim, 0.6)); for (let y = sho + r(9); y < hip - 1; y += 3) P(0, y, GOLDC); }
      else L(0, sho + 1, 0, hip - 1, dk);
      R(-ww - 1, hip - r(2), ww * 2 + 3, r(2), H(0xe8e4d8));
      if (front) G([-ww - 1, hip, ww + 2, hip, ww + 2, hip + r(11), -ww - 1, hip + r(11)], H(0xe8e4d8)); else { P(-1, hip - 1, H(0xe8e4d8)); P(1, hip, H(0xe8e4d8)); P(-2, hip + 1, H(0xe8e4d8)); P(2, hip + 2, H(0xe8e4d8)); }
      break;
    }
    case 'trader': {
      // A long coat with a sash and a purse.
      G([-ww - 1, hip - 1, ww + 2, hip - 1, ww + 3, hip + r(12), -ww - 2, hip + r(12)], c.top);
      R(ww + 1, hip, 2, r(12), dk);
      if (front) { L(0, sho + 1, 0, hip + r(11), dk); R(-r(1), sho, r(2) + 1, r(3), skinOf(f.race, f.tone ?? 0)); }
      G([-sw + 1, sho + r(3), -sw + r(4), sho + r(3), ww, hip - r(2), ww - r(3), hip - r(2)], c.trim);
      R(-ww, hip - r(3), ww * 2 + 1, r(2), shade(c.trim, 0.75));
      if (front) { R(ww - r(3), hip - 1, r(4), r(4), H(0x6a4a2a)); P(ww - r(2), hip, GOLDC); }
      break;
    }
    case 'agent': case 'officer': {
      // A buttoned uniform: collar, epaulettes in the owners' colour, a badge, a belt.
      R(-sw, sho - 1, r(4), 2, c.trim); R(sw - r(4) + 1, sho - 1, r(4), 2, c.trim);
      if (front) { L(0, sho, 0, hip - r(3), dk); for (let y = sho + r(3); y < hip - r(3); y += r(4)) P(1, y, GOLDC); R(-sw + r(3), sho + r(4), r(3), r(3), GOLDC); P(-sw + r(4), sho + r(5), shade(GOLDC, 0.6)); R(-r(2), sho - 1, r(4) + 1, 2, shade(c.top, 1.3)); }
      else L(0, sho + 2, 0, hip - r(3), dk);
      R(-ww, hip - r(3), ww * 2 + 1, r(2), DARK); if (front) R(-1, hip - r(3), 3, r(2), GOLDC);
      break;
    }
    case 'mechanic': {
      // Overalls: a bib and straps over a work shirt, a tool belt.
      G([-sw, sho, sw + 1, sho, sw, sho + r(7), -sw + 1, sho + r(7)], c.sleeves);
      R(-sw + 1, sho - 1, sw * 2 - 1, 1, c.sleeves);
      for (const s of [-1, 1]) L(s * r(4), sho - 1, s * r(3), sho + r(7), c.top);
      if (front) { R(-r(3), sho + r(8), r(6) + 1, r(4), dk); P(0, sho + r(9), c.trim); }
      else { L(-r(4), sho, r(3), sho + r(7), c.top); L(r(4), sho, -r(3), sho + r(7), c.top); }
      R(-ww - 1, hip - r(3), ww * 2 + 3, r(2), H(0x5a3e24)); R(ww - 1, hip - r(2), r(3), r(5), H(0x7a5a34)); R(-ww - 1, hip - r(2), r(2), r(6), STEEL);
      R(-ww, hip - r(8), 2, 2, H(0x2a2a30)); P(ww - 2, sho + r(10), H(0x2a2a30));
      break;
    }
    case 'yardmaster': {
      // A high-visibility vest with reflective bands over a shirt.
      G([-r(3), sho, r(3) + 1, sho, 1, sho + r(9), 0, sho + r(9)], front ? c.sleeves : c.top);
      for (const y of [sho + r(6), hip - r(5)]) R(-sw + 1, y, sw * 2 - 1, r(2), c.trim);
      if (front) L(0, sho + r(9), 0, hip, dk);
      R(-ww, hip - r(2), ww * 2 + 1, r(2), DARK);
      break;
    }
    case 'merc': {
      // Body armour: a chest plate, shoulder pads, webbing, a holster.
      R(-sw - 1, sho - 2, r(5), r(4), c.trim); R(sw - r(4) + 1, sho - 2, r(5), r(4), shade(c.trim, 0.75));
      G([-sw + r(2), sho + r(2), sw - r(2) + 1, sho + r(2), ww, hip - r(5), -ww + 1, hip - r(5)], H(0x525a6a));
      R(-sw + r(3), sho + r(4), sw * 2 - r(6), 1, H(0x2a2e38));
      if (front) { P(-r(2), sho + r(7), CYAN); L(-sw + 1, sho + 1, ww - 1, hip - r(3), H(0x2a2420)); }
      else R(-r(2), sho + r(1), r(4), th - r(6), H(0x2a2e38));
      R(-ww, hip - r(3), ww * 2 + 1, r(2), H(0x2a2420)); R(ww - 1, hip - r(1), r(3), r(6), H(0x1c1c22));
      break;
    }
    case 'spacer': {
      // A flight suit: a neck ring, a chest pack, a zip.
      R(-r(3), sho - 1, r(6) + 1, 2, c.trim);
      if (front) { L(0, sho + 1, 0, hip - 1, dk); R(-sw + r(3), sho + r(4), r(4), r(3), shade(c.top, 1.3)); P(-sw + r(4), sho + r(5), H(0xff5a4a)); }
      else R(-r(3), sho + r(2), r(6) + 1, r(8), shade(c.top, 0.8));
      R(-ww, hip - r(2), ww * 2 + 1, r(2), H(0x2a2a30));
      break;
    }
    default: {
      // Ordinary clothes: a jacket open over a shirt, or a tunic with a belt.
      const tone = f.tone ?? 0;
      if (tone & 1) { if (front) { G([-r(3), sho, r(3) + 1, sho, r(2), hip, -r(1), hip], mix(c.top, H(0xf0ece0), 0.75)); L(-r(3), sho, -r(1), hip, dk); } else L(0, sho + 1, 0, hip - 1, dk); }
      else { R(-ww, hip - r(3), ww * 2 + 1, r(2), shade(c.top, 0.5)); if (front) { P(0, hip - r(3), GOLDC); L(-r(2), sho, 0, sho + r(4), dk); L(r(2), sho, 0, sho + r(4), dk); } }
      if (tone % 3 === 2) L(-sw + 1, sho, ww - 1, hip - r(1), shade(c.top, 0.55));
    }
  }
  // Species build: Vex keep a second, smaller pair of arms folded at the waist; Kaelos carry shards on their shoulders.
  if (f.race === 2) for (const s of [-1, 1]) { L(s * (ww + 1), hip - r(9), s * (ww + r(3)), hip - r(6), shade(SKIN[2], 0.7)); L(s * (ww + r(3)), hip - r(6), s * r(2), hip - r(4), SKIN[2]); }
  if (f.race === 5) for (const s of [-1, 1]) { G([s * (sw - 1), sho, s * (sw + r(3)), sho - r(5), s * (sw - r(3)), sho - 1], H(0x9fe4ff)); P(s * (sw + r(2)), sho - r(4), H(0xffffff)); }
  if (f.race === 6) { G([-sw - 1, sho - 1, sw + 2, sho - 1, sw + 1, sho + r(5), r(2), sho + r(7), -r(3), sho + r(6), -sw, sho + r(8)], H(0x6a5640)); P(-r(4), sho + r(8), H(0x6a5640)); }
  if (f.race === 7 && front && f.role !== 'merc') { R(-r(2), sho - 2, r(4) + 1, 2, GOLDC); }
}

function legs(f: Figure, b: Build, c: Clothes): void {
  const { hip, legW } = b, r = (v: number) => Math.round(v * b.u);
  const gap = Math.max(1, r(1)), dk = shade(c.legs, 0.7), bh = Math.max(2, r(3));
  for (const s of [-1, 1]) {
    const x = s < 0 ? -gap - legW : gap;
    R(x, hip, legW, -hip - bh, c.legs); R(x + legW - 1, hip, 1, -hip - bh, dk);
    R(x - (s < 0 ? 1 : 0), -bh, legW + 1, bh, c.boots);
    if (f.role === 'mechanic') R(x, hip + r(11), legW, 1, dk);
  }
  R(-gap, hip, gap * 2, r(3), c.legs);
}

/** The two arms of a figure seen from the front, by pose; `k` is the working side. */
function arms(f: Figure, b: Build, c: Clothes, t: number): void {
  const { sho, hip, sw, armW } = b, r = (v: number) => Math.round(v * b.u);
  const sl = c.sleeves, slD = shade(sl, 0.68), hand = c.glove, k = f.dir >= 0 ? 1 : -1;
  const bare = f.role === 'barkeep' ? skinOf(f.race, f.tone ?? 0) : sl, bareD = shade(bare, 0.72);
  const sx = sw + (armW >> 1) - 1, sy = sho + (armW >> 1);
  const up = Math.floor(t * 2.6) & 1, slow = Math.sin(t * 0.9);
  const fist = (x: number, y: number): void => { R(x - 1, y - 1, Math.max(2, r(3)), Math.max(2, r(3)), hand); };
  const arm = (s: number, ex: number, ey: number, hx: number, hy: number, fore = sl, foreD = slD): void => {
    limb(s * sx, sy, ex, ey, armW, sl, slD); limb(ex, ey, hx, hy, Math.max(2, armW - 1), fore, foreD); fist(hx, hy);
  };
  const rest = (s: number): void => arm(s, s * (sx + 1), sy + r(9), s * sx, hip + r(1));
  switch (f.pose ?? 'idle') {
    case 'polish': {
      // A glass held up in one hand, a cloth working round it in the other.
      const gx = -k * r(3), gy = sho + r(9);
      arm(-k, -k * (sx + 1), sy + r(8), gx - k, gy + r(2), bare, bareD);
      R(gx - 1, gy - r(4), r(3) + 1, r(6), GLASS); R(gx - 1, gy - r(4), 1, r(6), H(0xffffff)); R(gx - 1, gy + r(2), r(3) + 1, 1, H(0x8ab8c8));
      const cx = k * r(1) + (up ? 1 : -1), cyy = gy - r(1) + (up ? 0 : 2);
      arm(k, k * (sx + 1), sy + r(8), cx + k * r(2), cyy, bare, bareD);
      R(cx - 1, cyy - 1, r(4), r(3), H(0xf0ece0)); P(cx + r(2), cyy + r(2), H(0xc8c4b8));
      break;
    }
    case 'tap': {
      // A slate held at the chest, a finger tapping down its list.
      const px = -k * r(2), py = sho + r(8);
      arm(-k, -k * (sx + 1), sy + r(8), px - k * r(4), py + r(4));
      R(px - r(4), py, r(8) + 1, r(6), H(0x20242e)); R(px - r(3), py + 1, r(6) + 1, r(4), H(0x123a44));
      for (let i = 0; i < 3; i++) R(px - r(2), py + 1 + i * 2, r(3) + ((i + Math.floor(t)) % 3), 1, i === Math.floor(t * 1.3) % 3 ? CYAN : H(0x2a8a98));
      arm(k, k * (sx + 1), sy + r(8), px + k * r(4), py + r(2) + up);
      break;
    }
    case 'wrench': {
      // The working arm out to the side, turning a spanner; the other steadies.
      const a = slow * 0.6 - 1.0, hx = k * (sx + r(6)), hy = sy + r(1);
      arm(k, k * (sx + r(4)), sy + r(7), hx, hy);
      L(hx, hy, hx + Math.round(Math.cos(a) * r(8)) * k, hy + Math.round(Math.sin(a) * r(8)), STEEL);
      L(hx, hy + 1, hx + Math.round(Math.cos(a) * r(8)) * k, hy + 1 + Math.round(Math.sin(a) * r(8)), shade(STEEL, 0.7));
      D(hx + Math.round(Math.cos(a) * r(8)) * k, hy + Math.round(Math.sin(a) * r(8)), 1, STEEL);
      arm(-k, -k * (sx + 1), sy + r(8), -k * (sx - r(3)), hip - r(3));
      break;
    }
    case 'point': {
      // One arm out, pointing something out; now and then it drops to the hip.
      const out = (t * 0.35) % 1 < 0.7;
      if (out) { const hx = k * (sx + r(11)), hy = sy - r(2) + up; arm(k, k * (sx + r(5)), sy + r(2), hx, hy); R(hx + k, hy - 1, 2, 1, hand); }
      else arm(k, k * (sx + r(4)), sy + r(7), k * (sx - r(1)), hip - r(2));
      arm(-k, -k * (sx + r(3)), sy + r(8), -k * (sx - r(2)), hip - r(2));
      break;
    }
    case 'arms': {
      // Arms folded.
      const y = sho + r(8);
      limb(-sx, sy, -sx - 1, y, armW, sl, slD); limb(sx, sy, sx + 1, y, armW, sl, slD);
      limb(-sx, y + 1, r(3), y - 1, Math.max(2, armW - 1), sl, slD); limb(sx, y + 2, -r(3), y + 1, Math.max(2, armW - 1), sl, slD);
      fist(r(4), y - 1); fist(-r(5), y + 1);
      break;
    }
    case 'read': {
      // A paper held up in both hands.
      const py = sho + r(6);
      arm(-1, -(sx + 1), sy + r(8), -r(4), py + r(5)); arm(1, sx + 1, sy + r(8), r(4), py + r(5));
      R(-r(4), py, r(8) + 1, r(7), H(0xe8e2d0)); for (let i = 0; i < 3; i++) R(-r(3), py + 1 + i * 2, r(5), 1, H(0x8a8478));
      break;
    }
    default: rest(-1); rest(1);
  }
}

function front(f: Figure, b: Build, c: Clothes, t: number, back: boolean): void {
  const r = (v: number) => Math.round(v * b.u);
  const cycle = (t * 0.23 + f.race * 0.37 + (f.tone ?? 0) * 0.11) % 1;
  const look = back ? 0 : cycle > 0.82 ? -f.dir : cycle > 0.5 ? f.dir : 0;
  const blink = (t * 0.31 + f.race * 0.17) % 1 > 0.96;
  const bob = Math.sin(t * 1.3 + f.race) > 0.6 ? 1 : 0;
  if (f.sit) {
    // On a bar stool, from behind: the seat is the anchor, the shins hang to the foot rail.
    const drop = r(15), s = b.legH;
    for (const q of [-1, 1]) { const x = q < 0 ? -b.legW - 1 : 1; R(x, 1, b.legW, drop, c.legs); R(x + b.legW - 1, 1, 1, drop, shade(c.legs, 0.7)); R(x - (q < 0 ? 1 : 0), drop - 1, b.legW + 1, Math.max(2, r(3)), c.boots); }
    R(-b.ww - 1, -r(1), b.ww * 2 + 3, r(4), c.legs);
    // The upper body sits with its hips on the seat.
    OYv = OY + s;
  } else legs(f, b, c);
  {
    dress(f, b, c, !back);
    if (back) {
      const sl = c.sleeves, slD = shade(sl, 0.68), sx = b.sw + (b.armW >> 1) - 1, sy = b.sho + (b.armW >> 1);
      for (const q of [-1, 1]) {
        if (f.sit) { limb(q * sx, sy, q * (sx + 1), sy + r(7), b.armW, sl, slD); limb(q * (sx + 1), sy + r(7), q * (sx - r(2)), sy + r(3), Math.max(2, b.armW - 1), sl, slD); }
        else { limb(q * sx, sy, q * (sx + 1), sy + r(9), b.armW, sl, slD); limb(q * (sx + 1), sy + r(9), q * sx, b.hip + r(1), Math.max(2, b.armW - 1), sl, slD); R(q * sx - 1, b.hip + r(1) - 1, Math.max(2, r(3)), Math.max(2, r(3)), c.glove); }
      }
      if (f.role === 'merc') { L(-b.sw + 1, b.sho - r(4), b.ww + r(2), b.hip + r(2), H(0x1c1c22)); L(-b.sw + 2, b.sho - r(4), b.ww + r(2) + 1, b.hip + r(2), H(0x3a3e48)); }
    } else arms(f, b, c, t);
    const nk = skinOf(f.race, f.tone ?? 0);
    R(-Math.max(1, r(2)), b.neckTop - bob, Math.max(3, r(4)), b.sho - b.neckTop + bob, shade(nk, 0.7));
    head(f, b, 0, b.neckTop - bob, back ? 0 : 1, look, blink, t);
    hat(f, b, 0, back ? 0 : 1);
  }
  OYv = OY;
}

function side(f: Figure, b: Build, c: Clothes, t: number): void {
  const r = (v: number) => Math.round(v * b.u);
  const walking = f.pose === 'walk';
  const ph = t * 5.2, sw = walking ? Math.sin(ph) : 0;
  const tw = Math.max(3, r(5)), dk = shade(c.top, 0.68), bh = Math.max(2, r(3));
  const sl = c.sleeves, slD = shade(sl, 0.68);
  const bob = walking ? (Math.abs(Math.cos(ph)) > 0.7 ? 1 : 0) : Math.sin(t * 1.3 + f.race) > 0.6 ? 1 : 0;
  if (f.sit) {
    // In profile on a bench: thigh forward, shin down, the back straight.
    const seat = -r(12), th = r(10);
    limb(th, seat, th, -bh, b.legW, c.legs, shade(c.legs, 0.7)); R(th - (b.legW >> 1), -bh, b.legW + 2, bh, c.boots);
    limb(0, seat, th, seat, b.legW, c.legs, shade(c.legs, 0.7));
    OYv = OY + b.legH + seat;
    G([-tw, b.sho, tw, b.sho, tw - 1, b.hip + 1, -tw + 1, b.hip + 1], c.top); R(tw - 1, b.sho + 1, 1, b.hip - b.sho, dk);
    limb(1, b.sho + 2, r(2), b.sho + r(9), b.armW, sl, slD); limb(r(2), b.sho + r(9), r(8), b.sho + r(11), Math.max(2, b.armW - 1), sl, slD);
    R(r(8), b.sho + r(10), Math.max(2, r(3)), Math.max(2, r(3)), c.glove);
    R(-1, b.neckTop, Math.max(3, r(4)), b.sho - b.neckTop, shade(skinOf(f.race, f.tone ?? 0), 0.7));
    head(f, b, 0, b.neckTop, 2, 0, (t * 0.31 + f.race * 0.17) % 1 > 0.96, t);
    hat(f, b, 0, 2);
    OYv = OY;
    return;
  }
  // The far arm and far leg first, darker.
  const stride = r(7) * sw, lift = (s: number) => (walking && s * Math.cos(ph) > 0.2 ? r(2) : 0);
  const leg = (s: number, col: number, shd: number): void => {
    const fx = Math.round(s * stride), fy = -bh - lift(s), kx = Math.round(fx * 0.45) + (walking ? r(1) : 0);
    limb(0, b.hip + 1, kx, Math.round((b.hip + fy) / 2), b.legW, col, shd); limb(kx, Math.round((b.hip + fy) / 2), fx, fy, b.legW, col, shd);
    R(fx - (b.legW >> 1), fy, b.legW + 2, bh, c.boots);
  };
  leg(-1, shade(c.legs, 0.75), shade(c.legs, 0.55));
  const armSw = Math.round(-sw * r(5));
  limb(0, b.sho + 2, -armSw >> 1, b.sho + r(9), b.armW, slD, shade(slD, 0.8)); limb(-armSw >> 1, b.sho + r(9), -armSw, b.hip, Math.max(2, b.armW - 1), slD, shade(slD, 0.8));
  leg(1, c.legs, shade(c.legs, 0.7));
  // Torso in profile, with whatever marks the job.
  G([-tw, b.sho, tw, b.sho, tw - 1, b.hip + 1, -tw + 1, b.hip + 1], c.top);
  R(-tw, b.sho + 1, 1, b.hip - b.sho - 1, dk); R(-tw + 1, b.sho - 1, tw * 2 - 1, 1, c.top);
  if (f.role === 'barkeep') G([tw - 1, b.hip - r(2), tw + 1, b.hip - r(2), tw + 1, b.hip + r(10), tw - 2, b.hip + r(10)], H(0xe8e4d8));
  if (f.role === 'trader') { G([-tw, b.hip, tw, b.hip, tw + 1, b.hip + r(11), -tw - 1, b.hip + r(11)], c.top); R(-tw, b.hip - r(3), tw * 2, r(2), c.trim); }
  if (f.role === 'mechanic') { R(-tw + 1, b.sho, tw * 2 - 2, r(6), c.sleeves); L(0, b.sho, 1, b.sho + r(7), c.top); R(-tw, b.hip - r(3), tw * 2 + 1, r(2), H(0x5a3e24)); R(-tw - 1, b.hip - r(2), r(3), r(5), H(0x7a5a34)); }
  if (f.role === 'yardmaster') for (const y of [b.sho + r(6), b.hip - r(5)]) R(-tw + 1, y, tw * 2 - 2, r(2), c.trim);
  if (f.role === 'merc') { R(-tw + 1, b.sho + r(2), tw * 2 - 1, r(8), H(0x525a6a)); R(-r(3), b.sho - 2, r(6), r(3), c.trim); L(-tw - 1, b.sho - r(3), -tw + 1, b.hip + r(3), H(0x1c1c22)); R(-tw, b.hip - r(3), tw * 2, r(2), H(0x2a2420)); }
  if (f.role === 'agent' || f.role === 'officer') { R(-r(3), b.sho - 1, r(6), 2, c.trim); R(-tw, b.hip - r(3), tw * 2, r(2), DARK); P(tw - 1, b.sho + r(5), GOLDC); }
  if (f.role === 'spacer') { R(-r(3), b.sho - 1, r(6), 2, c.trim); R(-tw - 2, b.sho + r(2), 2, r(8), shade(c.top, 0.8)); R(-tw, b.hip - r(2), tw * 2, r(2), H(0x2a2a30)); }
  if (f.role === 'civilian') R(-tw, b.hip - r(3), tw * 2, r(2), shade(c.top, 0.5));
  if (f.race === 2) { L(tw - 1, b.hip - r(9), tw + r(3), b.hip - r(6), shade(SKIN[2], 0.7)); L(tw + r(3), b.hip - r(6), tw, b.hip - r(4), SKIN[2]); }
  if (f.race === 5) G([-1, b.sho, r(3), b.sho - r(5), -r(4), b.sho - 1], H(0x9fe4ff));
  if (f.race === 6) G([-tw - 1, b.sho - 1, tw + 1, b.sho - 1, tw, b.sho + r(6), -tw - 2, b.sho + r(8)], H(0x6a5640));
  // The near arm.
  limb(0, b.sho + 2, armSw >> 1, b.sho + r(9), b.armW, sl, slD); limb(armSw >> 1, b.sho + r(9), armSw + (walking ? r(1) : 0), b.hip, Math.max(2, b.armW - 1), sl, slD);
  R(armSw + (walking ? r(1) : 0) - 1, b.hip, Math.max(2, r(3)), Math.max(2, r(3)), c.glove);
  R(-1, b.neckTop + bob, Math.max(3, r(4)), b.sho - b.neckTop, shade(skinOf(f.race, f.tone ?? 0), 0.7));
  head(f, b, 1, b.neckTop + bob, 2, 0, (t * 0.31 + f.race * 0.17) % 1 > 0.96, t);
  hat(f, b, 1, 2);
}

/**
 * Draw a figure with its feet (or, seated on a stool, its seat) at (x, by). Returns the box
 * it covers, for hotspots.
 */
export function drawFigure(s: Surf, x: number, by: number, f: Figure): void {
  C.color.fill(0);
  OYv = OY;
  const b = build(f), c = clothes(f), t = f.t ?? 0;
  if (f.view === 'side') side(f, b, c, t);
  else front(f, b, c, t, f.view === 'back');
  // Copy out: ink wherever an empty pixel touches the figure, then the figure itself.
  const W = s.width, Hh = s.height, out = s.color, src = C.color;
  const flip = f.dir < 0 && f.view === 'side';
  x = Math.round(x); by = Math.round(by);
  for (let pass = 0; pass < 2; pass++)
    for (let cy = 1; cy < CH - 1; cy++) {
      const dy = by + cy - OY;
      if (dy < 0 || dy >= Hh) continue;
      for (let cx = 1; cx < CW - 1; cx++) {
        const i = cy * CW + cx, v = src[i];
        const dx = flip ? x - (cx - OX) : x + cx - OX;
        if (dx < 0 || dx >= W) continue;
        if (pass === 0) { if (!v && (src[i - 1] || src[i + 1] || src[i - CW] || src[i + CW])) out[dy * W + dx] = INK; }
        else if (v) out[dy * W + dx] = v;
      }
    }
}

/** How tall a figure of height h stands with its headgear, and how wide, for click boxes. */
export function figureBox(x: number, by: number, h: number): { x: number; y: number; w: number; h: number } {
  const w = Math.round(h * 0.62);
  return { x: Math.round(x - w / 2), y: Math.round(by - h * 1.12), w, h: Math.round(h * 1.12) };
}

/**
 * Actor sprites for the port scenes: the per-race pedestrians (with work
 * clothes per set), loaders, drones, craft, and the planet wildlife. Each
 * builder fills an Sp pixel list around the feet; the caller flushes it.
 */
import { hex, mix, shade } from '../../render/color';
import { PALS, RC, skinOf, Sp, WHITE, type Pal } from './kit';

/** Work clothes laid over the race silhouette. */
export const Garb = { Plain: 0, HardHat: 1, Miner: 2, Coat: 3, Soldier: 4, Hood: 5, Apron: 6 } as const;

/**
 * A walking person of `race`: `fr` the stride frame, `t` 0 small (far lane) or
 * 1 tall (near lane), `skin` varies the clothing tone, `garb` the work clothes.
 */
export function walkerSprite(sp: Sp, race: number, fr: number, t: number, skin: number, garb: number = Garb.Plain): void {
  const rc = RC[race], sk = skinOf(race, skin);
  const lh = 2 + t, th = 3, hh = 2 + t;
  const alt = skin % 3;
  let cloth = alt === 0 ? rc : alt === 1 ? shade(rc, 0.7) : mix(rc, hex(0xdddddd), 0.4);
  if (garb === Garb.Coat) cloth = hex(0xdde4ea);
  else if (garb === Garb.Soldier) cloth = mix(hex(0x4a5a3a), rc, 0.25);
  else if (garb === Garb.Hood) cloth = hex(0x6a5a48);
  else if (garb === Garb.Miner) cloth = alt ? hex(0x3a5a8a) : hex(0x8a6a3a);
  else if (garb === Garb.HardHat) cloth = alt ? hex(0xd07a2a) : hex(0x3a6aa0);
  const legC = garb === Garb.Coat ? hex(0x3a3e4a) : shade(cloth, 0.55);
  const wide = race === 3 ? 2 : 1;
  const l0 = fr ? 1 : 0, r0 = fr ? 0 : 1;
  for (let i = 0; i < lh - 1 + (fr ? 0 : 1); i++) sp.add(-1, -(i + l0), legC);
  for (let i = 0; i < lh - 1 + (fr ? 1 : 0); i++) sp.add(1, -(i + r0), legC);
  for (let j = 0; j < th; j++) for (let x = -wide; x <= wide; x++) sp.add(x, -(lh + j), j === th - 1 ? shade(cloth, 1.2) : cloth);
  if (garb === Garb.Apron) for (let j = 0; j < th; j++) sp.add(1, -(lh + j), WHITE);
  const hy = -(lh + th), hyT = hy - hh + 1;
  const pal = PALS[race];
  const headC = race === 6 ? shade(cloth, 0.6) : sk;
  if (race !== 5) for (let j = 0; j < hh; j++) for (let x = -1; x <= 1; x++) sp.add(x, hy - j, headC);
  if (garb === Garb.HardHat || garb === Garb.Miner || garb === Garb.Soldier) {
    const hc = garb === Garb.HardHat ? hex(0xf0c020) : garb === Garb.Miner ? hex(0xd8c040) : hex(0x5a6a4a);
    sp.r(-1, hyT - 1, 3, 1, hc); sp.add(-2, hyT, hc); sp.add(2, hyT, hc);
    if (garb === Garb.Miner) sp.add(1, hyT - 1, hex(0xfffff0));
    if (garb === Garb.Soldier) sp.r(2, -(lh + th) + 1, 1, th + 1, hex(0x30343a));
    return;
  }
  if (garb === Garb.Hood) { sp.r(-1, hyT - 1, 3, 1, cloth); sp.add(-2, hyT, cloth); sp.add(-2, hy, cloth); sp.add(1, hyT + 1, hex(0x9ad8f0)); return; }
  if (garb === Garb.Coat) sp.add(2, -(lh + 1), hex(0x6ff3ff));
  switch (race) {
    case 0: sp.add(0, hyT - 1, hex(0xf2d36b)); sp.add(-1, -lh, hex(0xf2d36b)); sp.add(1, -lh, hex(0xf2d36b)); break;
    case 1: sp.add(0, hyT - 1, headC); sp.add(1, hyT + 1, hex(0x6ff3ff)); break;
    case 2: sp.add(-1, hyT - 1, pal.accent); sp.add(1, hyT - 1, pal.accent); if (t) { sp.add(-1, hyT - 2, pal.accent); sp.add(1, hyT - 2, pal.accent); } break;
    case 3: sp.add(-2, -lh - 1, pal.trim); sp.add(2, -lh - 1, pal.trim); sp.add(0, -lh - 1, pal.trim); break;
    case 4: sp.add(-2, hyT, pal.accent); sp.add(-2, hyT + 1, pal.accent); sp.add(0, hy, hex(0xc0ffc0)); break;
    case 5:
      for (let j = 0; j < hh; j++) for (let x = (j === 0 ? 0 : -1); x <= (j === 0 ? 0 : 1); x++) sp.add(x, hy - j, hex(j & 1 ? 0xb0f4ff : 0x7fe0ff));
      sp.add(0, hyT - 1, hex(0xe8ffff));
      break;
    case 6: sp.add(0, hyT - 1, headC); sp.add(1, hy, hex(0xff8a30)); sp.add(-2, -lh, headC); break;
    case 7: sp.r(-1, hyT - 2, 3, 2, hex(0x2a1228)); sp.add(-2, hyT, hex(0x2a1228)); sp.add(2, hyT, hex(0x2a1228)); sp.add(-1, hyT - 1, hex(0xf2d36b)); sp.add(0, -lh - 1, hex(0xf2d36b)); break;
    default: sp.add(0, hyT - 1, WHITE); sp.add(0, -lh - 1, pal.accent); break;
  }
}

/** A seated figure (feet at the origin, facing +x): bent legs, torso, head. */
export function seatedSprite(sp: Sp, race: number, skin: number, lean: number): void {
  const rc = RC[race], cloth = skin % 2 ? rc : shade(rc, 0.7);
  sp.add(0, 0, shade(cloth, 0.5)); sp.add(0, -1, shade(cloth, 0.5)); sp.r(-1, -2, 3, 1, shade(cloth, 0.55));
  sp.r(-2, -5, 3, 3, cloth);
  const hx = -1 + lean;
  if (race !== 5) sp.r(hx, -7, 2, 2, race === 6 ? shade(cloth, 0.6) : skinOf(race, skin));
  else { sp.add(hx, -7, hex(0x7fe0ff)); sp.add(hx + 1, -8, hex(0xb0f4ff)); }
}

export function loaderSprite(sp: Sp, p: Pal, carry: number, crate: number, beacon: boolean): void {
  const body = p.accent, lo = shade(body, 0.65);
  sp.r(-7, -1, 13, 1, hex(0x2a2a34));
  sp.r(-7, -4, 9, 3, body);
  sp.r(-7, -4, 9, 1, shade(body, 1.25));
  sp.r(-7, -2, 9, 1, lo);
  sp.r(-7, -8, 4, 4, shade(body, 0.8));
  sp.r(-6, -7, 2, 2, hex(0x9ad8f0));
  sp.r(3, -9, 1, 9, hex(0x60646e));
  sp.r(4, -2, 4, 1, hex(0x8a8e98));
  for (let i = 0; i < carry; i++) {
    sp.r(4, -6 - i * 4, 5, 4, crate);
    sp.r(4, -6 - i * 4, 5, 1, shade(crate, 1.3));
    sp.r(4, -4 - i * 4, 5, 1, shade(crate, 0.7));
  }
  if (beacon) sp.add(-6, -9, hex(0xffb030));
  sp.add(-4, 0, hex(0x5a8ad8)); sp.add(0, 0, hex(0x5a8ad8));
}

/** A low tug towing a missile on a cart (military deck). */
export function tugSprite(sp: Sp, fr: number, beacon: boolean): void {
  const y = hex(0xd8b030);
  sp.r(-6, -4, 7, 3, y); sp.r(-6, -4, 7, 1, shade(y, 1.25)); sp.r(-5, -6, 3, 2, hex(0x9ad8f0));
  sp.add(-5, 0, hex(0x202020)); sp.add(-1, 0, hex(0x202020));
  sp.r(1, -2, 3, 1, hex(0x60646e));
  sp.r(4, -2, 16, 1, hex(0x50555e));
  sp.add(6, 0, hex(0x202020)); sp.add(17, 0, hex(0x202020));
  const m = hex(0xc8ccd4);
  sp.r(5, -5, 13, 3, m); sp.r(5, -5, 13, 1, shade(m, 1.2)); sp.r(18, -4, 2, 1, hex(0xd04a3a)); sp.add(4, -4, hex(0x8a8e98));
  sp.add(5, -6, hex(0x8a8e98)); sp.add(5, -2, hex(0x8a8e98));
  if (beacon) sp.add(-4, -7, hex(0xffb030));
  if (fr) sp.add(-7, -2, hex(0x5a5a62));
}

export function droneSprite(sp: Sp, fr: number, eyeOn: boolean, p: Pal): void {
  const body = hex(0x9aa2ae);
  sp.r(-3, -3, 7, 1, shade(body, 1.2));
  sp.r(-3, -2, 7, 2, body);
  sp.r(-2, 0, 5, 1, shade(body, 0.6));
  sp.add(1, -1, eyeOn ? hex(0xff4a3a) : hex(0x601818));
  sp.add(0, -4, hex(0x60646e)); sp.add(0, -5, p.accent);
  sp.add(-4, -1, shade(body, 0.7)); sp.add(4, -1, shade(body, 0.7)); sp.add(4, 0, shade(body, 0.7));
  sp.add(fr ? -1 : 0, 1, hex(0x6ac8ff)); sp.add(fr ? 0 : 1, 2, hex(0x3a78c8));
}

export function critterSprite(sp: Sp, kind: number, col: number, fr: number): void {
  const lo = shade(col, 0.65), hi = shade(col, 1.25);
  if (kind === 0) {
    sp.r(-3, -4, 6, 2, col); sp.r(-3, -4, 6, 1, hi);
    for (const lx of [-3, -2, 1, 2]) { const up = (fr ? lx === -3 || lx === 1 : lx === -2 || lx === 2) ? 1 : 0; for (let i = 0; i < 3 - up; i++) sp.add(lx, -i - up, lo); }
    sp.add(3, -4, col); sp.add(3, -5, col); sp.add(3, -6, col); sp.add(4, -6, col); sp.add(4, -7, hi); sp.add(-4, -4, lo);
  } else if (kind === 1) {
    sp.r(-3, -2, 6, 2, col); sp.r(-3, -2, 6, 1, hi); sp.add(-4, -1, lo);
    sp.add(2, -3, lo); sp.add(2, -4, hex(0xfff0a0)); sp.add(fr ? 3 : 1, -3, lo); sp.add(fr ? 3 : 1, -4, hex(0xfff0a0));
  } else {
    sp.r(-3, -2, 6, 1, col); sp.r(-3, -3, 5, 1, hi); sp.add(3, -2, col); sp.add(4, -2, hi); sp.add(4, -3, hex(0xffe090));
    for (let i = 0; i < 3; i++) sp.add(-4 - i, -1 - (i >> 1), lo);
    sp.add(fr ? -2 : -1, -1, lo); sp.add(fr ? 1 : 2, -1, lo); sp.add(fr ? -2 : -1, 0, lo); sp.add(fr ? 1 : 2, 0, lo);
  }
}

export function birdSprite(sp: Sp, fr: number, col: number): void {
  const w = fr ? 1 : -1;
  sp.add(-2, w, col); sp.add(-1, 0, col); sp.add(0, 0, col); sp.add(1, 0, col); sp.add(2, w, col);
  if (fr) { sp.add(-3, 2, col); sp.add(3, 2, col); }
}

export function jellySprite(sp: Sp, fr: number, col: number): void {
  const lo = shade(col, 0.7);
  sp.r(-1, -2, 3, 1, col); sp.r(-2, -1, 5, 1, col); sp.add(0, -2, shade(col, 1.4));
  sp.add(-1, 0, lo); sp.add(1, 0, lo); sp.add(fr ? 0 : -1, 1, lo); sp.add(fr ? 1 : 0, 2, lo);
}

export interface Craft { kind: number; len: number; dir: number; speed: number; ph: number; y: number; hull: number; lo: number; glow: number }

export function craftSprite(sp: Sp, c: Craft, fr: number, blink: boolean): void {
  const L = c.len, ht = Math.max(2, (L / 4) | 0) + (c.kind === 0 ? 1 : 0), h0 = -(ht >> 1);
  const hi = shade(c.hull, 1.25), x0 = -(L >> 1);
  for (let j = 0; j < ht; j++) for (let i = 0; i < L; i++) {
    if (i === L - 1 && (j === 0 || j === ht - 1)) continue;
    sp.add(x0 + i, h0 + j, j === 0 ? hi : j === ht - 1 ? c.lo : c.hull);
  }
  if (c.kind === 0) for (let i = 1; i < L - 3; i += 3) sp.r(x0 + i, h0 - 1, 2, 1, i % 2 ? hex(0xc07a3a) : hex(0x4a7ac0));
  if (c.kind === 1) sp.r(x0, h0 - 2, 2, 2, c.lo);
  if (c.kind === 2) { for (let i = 3; i < L - 3; i += 4) sp.add(x0 + i, h0 + 1, hex(0xffe9a0)); sp.r(x0 + 2, h0 - 1, 4, 1, c.hull); sp.add(x0 + 3, h0 - 2, c.hull); }
  sp.add(x0 - 1, h0 + (ht >> 1), c.glow);
  if (fr) sp.add(x0 - 2, h0 + (ht >> 1), c.glow);
  if (blink) sp.add(x0 + (L >> 1), h0 - 1, hex(0xff4a3a));
}

/** A craft for a window or sky, deterministic from the random source. */
export function makeCraft(ar: () => number, race: number, y: number, span: number): Craft {
  const kind = Math.floor(ar() * 4);
  const len = kind === 2 ? 16 + Math.floor(ar() * 8) : kind === 0 ? 12 + Math.floor(ar() * 8) : kind === 1 ? 7 + Math.floor(ar() * 4) : 5 + Math.floor(ar() * 3);
  const rc = RC[ar() < 0.5 ? race : Math.floor(ar() * 9)];
  const hull = mix(rc, hex(0x9098a8), 0.55);
  return { kind, len, dir: ar() < 0.5 ? -1 : 1, speed: kind === 2 ? 4 + ar() * 4 : 8 + ar() * 14, ph: ar() * (span + 60), y, hull, lo: shade(hull, 0.65), glow: ar() < 0.5 ? hex(0xffa040) : hex(0x6ac8ff) };
}

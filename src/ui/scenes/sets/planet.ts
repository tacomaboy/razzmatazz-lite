/**
 * PLANET PORTS: you stand outdoors on the world (planetLand.ts paints its sky,
 * terrain, weather and life), and the port is a handful of places set into
 * that landscape. The landing pad with the pilot's ship is LAUNCH; beside it a
 * workshop with a crane (REPAIR); out in the middle distance a market of
 * stalls before a compound wall, a tavern with a glowing doorway and people
 * outside, a signal tower with a noticeboard (CONTRACTS) and, where there is
 * one, a slip with a hull on it (SHIPYARD). How they meet the ground follows
 * the world (adobe sunk in sand, half-buried in snow, on stilts over water,
 * on pylons above toxic ground, floating platforms, bunkers, pressure domes);
 * the race kit dresses them, and the port type adds its landmark (statue and
 * bunting, fort wall with watchtowers, a great dish, tanks and a flare, a
 * headframe and spoil heaps).
 */
import { hex, mix, shade } from '../../../render/color';
import { HAZ, INK, Sp, WHITE, bayer, box3, dgrad, disc, dome, ell, emblem, glow, line, put, rect, spike, type Rect, type Surf } from '../kit';
import { Garb, walkerSprite } from '../actors';
import { counter, crates, pipeH, sparks, steam, tankV } from '../props';
import { SIGN_C, type ServiceId, type Stage } from '../stage';
import { awning } from './trading';
import { paintLand, type Land } from './planetLand';

const sp = new Sp();

const WORDS: Record<number, [string, string, string]> = {
  0: ['MARKET', 'CANTINA', 'JOBS'], 1: ['SUPPLY', 'MESS', 'BRIEFING'], 2: ['STORES', 'CAFE', 'CONTRACTS'],
  4: ['EXCHANGE', 'BAR', 'JOBS'], 6: ['STORE', 'CANTEEN', 'SHIFTS'],
};

/** The race's roof on a building of width w whose wall top is row y. */
function roof(st: Stage, s: Surf, x: number, y: number, w: number, rh: number): void {
  const p = st.p, cx = x + (w >> 1), r = st.rnd;
  switch (st.race) {
    case 0: dome(s, cx, y, (w >> 1) + 1, rh + 1, INK); dome(s, cx, y, w >> 1, rh, p.trim); dome(s, cx - 2, y, (w >> 1) - 3, rh - 2, p.hi); rect(s, cx, y - rh - 4, 1, 4, p.accent); break;
    case 1: rect(s, x - 1, y - 4, w + 2, 5, INK); rect(s, x, y - 3, w, 3, p.trim); rect(s, x + 3, y - rh - 1, 1, rh - 2, INK); st.blink(x + 3, y - rh - 2, p.accent, 0.8, r(), 0.4); break;
    case 2: for (let xx = x + 3; xx < x + w - 2; xx += 6) { const hh = rh + ((r() * 4) | 0); spike(s, xx, y, 4, hh + 1, INK); spike(s, xx, y, 3, hh, p.trim); put(s, xx, y - hh, p.accent); } break;
    case 3: rect(s, x - 1, y - 5, w + 2, 6, INK); rect(s, x, y - 4, w, 4, p.wall); rect(s, x, y - 4, w, 1, p.hi); rect(s, x + w - 9, y - rh - 3, 4, rh, p.trim); break;
    case 4: dome(s, cx, y, (w >> 1) + 1, rh + 1, INK); dome(s, cx, y, w >> 1, rh, p.trim); for (let xx = x + 2; xx < x + w - 1; xx += 4) rect(s, xx, y - 2, 1, 2 + ((r() * 5) | 0), p.accent); break;
    case 5: for (let k = 0; k < 3; k++) { const sx = x + 4 + k * ((w - 8) >> 1), hh = rh + (k === 1 ? 5 : 0); spike(s, sx, y, 4, hh + 1, INK); spike(s, sx, y, 3, hh, p.trim); rect(s, sx, y - hh + 2, 1, hh - 2, p.accent); } break;
    case 6: for (let xx = 0; xx < w; xx++) { const hh = 2 + Math.round((xx / w) * (rh - 1)); rect(s, x + xx, y - hh - 1, 1, hh + 1, INK); rect(s, x + xx, y - hh, 1, hh, xx % 7 < 3 ? p.trim : p.lo); } rect(s, x + 3, y - rh - 4, 3, 5, INK); break;
    case 7: for (let k = 0; k < 3; k++) { const ww = w - 4 - k * 6; if (ww < 3) break; rect(s, x + ((w - ww) >> 1) - 1, y - (k + 1) * 3 - 1, ww + 2, 4, INK); rect(s, x + ((w - ww) >> 1), y - (k + 1) * 3, ww, 3, k & 1 ? p.wall : p.lo); rect(s, x + ((w - ww) >> 1), y - (k + 1) * 3, ww, 1, p.trim); } rect(s, cx, y - 14, 1, 5, p.accent); break;
    default: dome(s, cx, y, (w >> 1) + 1, rh + 1, INK); dome(s, cx, y, w >> 1, rh, p.wall); for (let yy = 1; yy < rh; yy += 3) for (let xx = x + 3 + ((yy / 3) & 1) * 3; xx < x + w - 3; xx += 6) put(s, xx, y - yy - 1, p.accent); break;
  }
}

/**
 * A building of the port: walls from the race kit blended toward the local
 * material, its foundation set the way this world needs. Returns the wall
 * rect actually used (it may be raised on stilts, pylons or a platform).
 */
function house(st: Stage, land: Land, x: number, base: number, w: number, h: number, lit = true): Rect {
  const s = st.bg, k = st.kit, p = st.p;
  let foot = land.foot;
  if (foot === 'stilts' && !land.water(x + w / 2, base)) foot = 'ground';
  const lift = foot === 'stilts' ? 9 : foot === 'pylons' ? 11 : foot === 'float' ? 7 : 0;
  const y = base - lift - h, b = base - lift;
  if (foot === 'stilts' || foot === 'pylons') {
    for (const lx of [x + 2, x + w - 4, x + (w >> 1) - 1]) { rect(s, lx - 1, b, 4, lift + 1, INK); rect(s, lx, b, 2, lift, shade(p.metal, 0.7)); }
    if (foot === 'pylons') line(s, x + 3, b + 1, x + w - 3, base - 1, shade(p.metal, 0.5));
    if (foot === 'stilts') for (let yy = 0; yy < 7; yy++) for (let xx = x; xx < x + w; xx++) if (bayer(xx, base + yy) < 0.35 - yy * 0.04) put(s, xx, base + 1 + yy, mix(s.color[Math.max(0, b - 1 - yy * 2) * s.width + xx], hex(0x1c5a9a), 0.5));
  }
  if (foot === 'float') {
    ell(s, x + (w >> 1), b + 3, (w >> 1) + 7, 5, INK); ell(s, x + (w >> 1), b + 3, (w >> 1) + 6, 4, shade(p.metal, 0.7)); ell(s, x + (w >> 1), b + 1, (w >> 1) + 5, 2, shade(p.metal, 1.1));
    for (const tx of [x + 4, x + w - 5]) { put(s, tx, b + 8, hex(0x6ac8ff)); st.blink(tx, b + 8, hex(0xc0f0ff), 3, tx * 0.1, 0.5); }
  }
  if (foot === 'dome') {
    const r = w >> 1, cx = x + r;
    dome(s, cx, b + 1, r + 1, h + 1, INK);
    for (let yy = 0; yy < h; yy++) { const hw = Math.round(r * Math.sqrt(1 - (yy / h) ** 2)); for (let xx = -hw; xx <= hw; xx++) put(s, cx + xx, b - yy, bayer(cx + xx, b - yy) < 0.5 ? mix(hex(0x2a4a5a), p.light, 0.25 + yy / h * 0.2) : hex(0x203440)); }
    for (let i = -2; i <= 2; i++) for (let yy = 0; yy < h; yy++) { const hw = r * Math.sqrt(1 - (yy / h) ** 2); put(s, Math.round(cx + (i / 3) * hw), b - yy, p.trim); }
    for (const fr of [0.35, 0.7]) { const yy = Math.round(h * fr), hw = Math.round(r * Math.sqrt(1 - fr * fr)); rect(s, cx - hw, b - yy, 2 * hw + 1, 1, p.trim); }
    glow(s, cx, b - (h >> 2), r, h * 0.5, p.light, 0.3);
    rect(s, x - 2, b, w + 4, 2, shade(p.metal, 0.6));
    return { x, y, w, h: h + lift };
  }
  rect(s, x - 1, y - 1, w + 2, h + 1, INK);
  k.wall(s, x, y, w, h, 0.3, 0.95);
  const blend = foot === 'sand' ? 0.6 : foot === 'bunker' ? 0.55 : 0.3;
  for (let yy = y; yy < b; yy++) for (let xx = x; xx < x + w; xx++) s.color[yy * s.width + xx] = mix(s.color[yy * s.width + xx], land.material, bayer(xx, yy) < 0.5 ? blend : blend * 0.7);
  rect(s, x, y, w, 1, shade(land.material, 1.25));
  if (foot === 'sand') { // rounded adobe corners, a wind-catcher, a sand drift against the wall
    put(s, x, y, INK); put(s, x + w - 1, y, INK);
    const tw = Math.max(5, w >> 3), tx = x + w - tw - 3;
    rect(s, tx - 1, y - 11, tw + 2, 12, INK); rect(s, tx, y - 10, tw, 10, shade(land.material, 1.05));
    for (let yy = y - 8; yy < y - 2; yy += 3) rect(s, tx + 1, yy, tw - 2, 1, INK);
    for (let xx = x - 4; xx < x + w + 4; xx++) { const d = Math.round(4 * Math.sin(((xx - x + 4) / (w + 8)) * Math.PI) * (0.6 + 0.4 * Math.sin(xx * 0.7))); rect(s, xx, b - d, 1, d + 1, land.near); }
  } else if (foot === 'bunker') { // sloped berms and slit windows
    for (let i = 0; i < Math.round(h * 0.7); i++) { rect(s, x - Math.round(h * 0.7) + i, b - i, Math.round(h * 0.7) - i, 1, shade(land.near, 1.2)); rect(s, x + w, b - i, Math.round(h * 0.7) - i, 1, shade(land.near, 1.1)); }
    for (let xx = x + 3; xx < x + w - 6; xx += 9) { rect(s, xx, y + 4, 5, 1, hex(0xff9a40)); }
  } else {
    roof(st, s, x, y, w, 4 + ((st.rnd() * 5) | 0));
    if (lit && h > 26) for (const wx of [x + 4, x + w - 9]) { rect(s, wx - 1, y + 6, 7, 6, INK); dgrad(s, wx, y + 7, 5, 4, shade(p.light, 0.7), p.light, 2); }
  }
  if (foot === 'snow') {
    for (let xx = x - 2; xx < x + w + 2; xx++) { rect(s, xx, y - 3, 1, 2, WHITE); if (((xx * 7) % 5) === 0) rect(s, xx, y - 1, 1, 2, hex(0xd8e8f8)); }
    for (let xx = x - 6; xx < x + w + 6; xx++) { const d = Math.round(h * 0.35 * Math.sin(((xx - x + 6) / (w + 12)) * Math.PI) * (0.7 + 0.3 * Math.sin(xx * 0.3))); for (let yy = b - d; yy <= b; yy++) put(s, xx, yy, yy === b - d ? WHITE : hex(0xe0ecf8)); }
  }
  return { x, y, w, h: h + lift };
}

/** A sign that is part of the place, centred over x..x+w with its foot at row y. */
function signOver(st: Stage, s: Surf, cx: number, y: number, word: string, id: ServiceId, room: number): Rect {
  const iconFits = word.length * 4 + 15 <= room + 10;
  return st.kit.sign(s, cx, y - 10, word, SIGN_C[id], iconFits ? id : undefined);
}

export function buildPlanet(st: Stage): void {
  const { W, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore;
  const T = st.top, B = st.bot, U = B - T;
  const land = paintLand(st);
  const hor = land.hor;
  const type = [0, 1, 2, 4, 6].includes(st.ctx.type) ? st.ctx.type : 0;
  const words = WORDS[type];
  const gyF = (g: number): number => Math.round(hor + g * (B - hor));
  const L = (x: number, w: number): number => st.mx(Math.round(x), Math.round(w));

  // Middle distance: the services as places.
  const midIds: ServiceId[] = ['market', 'bar', 'contracts'];
  if (st.has.has('shipyard')) midIds.push('shipyard');
  const perm = [0, 1, 2, 3].slice(0, midIds.length);
  for (let i = perm.length - 1; i > 0; i--) { const j = (st.ctx.seed + type * 7 + i * 3) % (i + 1); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  const n = midIds.length, slotW = (W - 8) / n;
  const depths = [0.15, 0.27, 0.19, 0.31];
  const lmx = st.mx(Math.round(4 + Math.ceil(n / 2) * slotW), 0);
  // A trodden path from the pad into the settlement.
  if (land.foot !== 'float' && st.ctx.planetKind !== 'ocean') {
    const sx0 = st.mx(Math.round(W * 0.6), 0), y0 = B - 6, y1 = gyF(0.3), x1 = W / 2;
    for (let y = y1; y < y0; y++) {
      const t = (y - y1) / (y0 - y1), cx = x1 + (sx0 - x1) * t, hw = 3 + t * W * 0.06;
      for (let x = Math.round(cx - hw); x <= cx + hw; x++) if (bayer(x, y) < 0.55 && x >= 0 && x < W) s.color[y * W + x] = mix(s.color[y * W + x], mix(land.near, WHITE, 0.2), 0.5);
    }
  }

  // The port type's landmark, behind everything else.
  if (type === 1) { // fort wall with watchtowers and a flag
    const wy = gyF(0.08), wh = Math.round(U * 0.07);
    k.wall(s, 0, wy - wh, W, wh, 0.2, 0.75);
    for (let yy = wy - wh; yy < wy; yy++) for (let xx = 0; xx < W; xx++) s.color[yy * W + xx] = mix(s.color[yy * W + xx], land.material, 0.35);
    for (let x = 0; x < W; x += 8) rect(s, x, wy - wh - 3, 5, 3, mix(p.wall, land.material, 0.35));
    rect(s, 0, wy, W, 1, INK);
    for (const tx of [Math.round(W * 0.06), Math.round(W * 0.9)]) {
      const tw = Math.max(12, Math.round(W * 0.04)), th = Math.round(U * 0.2);
      rect(s, tx - 1, wy - th - 1, tw + 2, th + 1, INK); k.wall(s, tx, wy - th, tw, th, 0.3, 0.9);
      roof(st, s, tx - 2, wy - th, tw + 4, 6); rect(s, tx + 2, wy - th + 4, tw - 4, 3, hex(0x1a1a20));
      const lx = tx + (tw >> 1), ly = wy - th + 5;
      st.anim(0, (o, t) => { const a = Math.sin(t * 0.4 + tx) * 0.7 + Math.PI / 2; for (let i = 4; i < 70; i += 2) if (bayer(i, (t * 4) | 0) < 0.4) put(o, Math.round(lx + Math.cos(a) * i), Math.round(ly + Math.sin(a) * i * 0.35), mix(p.light, WHITE, 0.5)); });
    }
    const fx = Math.round(W * 0.5), fy0 = wy - wh - 26;
    rect(s, fx, fy0, 1, wy - fy0, INK);
    st.anim(0, (o, t) => { for (let i = 0; i < 12; i++) for (let j = 0; j < 7; j++) put(o, fx + 1 + i, fy0 + 1 + j + Math.round(Math.sin(t * 3 + i * 0.5) * (i / 12) * 1.5), j < 2 || j > 4 ? p.accent : hex(0xd8d8d0)); });
  } else if (type === 2) { // the great dish
    const dx = lmx, dy = gyF(0.06), R = Math.round(Math.min(W * 0.1, U * 0.13));
    rect(s, dx - 2, dy - R, 5, R, INK); rect(s, dx - 1, dy - R, 3, R, shade(p.metal, 0.8));
    for (const o2 of [-1, 1]) line(s, dx, dy - R + 4, dx + o2 * R * 0.6, dy, INK);
    ell(s, dx, dy - R - 6, R + 1, Math.round(R * 0.6) + 1, INK); ell(s, dx, dy - R - 6, R, Math.round(R * 0.6), hex(0xd8dce0)); ell(s, dx + 2, dy - R - 4, R - 4, Math.round(R * 0.42), hex(0xa8b0b8));
    line(s, dx, dy - R - 6, dx - 4, dy - 2 * R - 4, INK); disc(s, dx - 4, dy - 2 * R - 4, 2, p.accent);
    st.blink(dx - 4, dy - 2 * R - 7, hex(0xff4a3a), 0.7, 0.3, 0.4, 1, 1);
  } else if (type === 4) { // tanks, pipes and a flare stack
    const x0 = L(W * 0.36, W * 0.3);
    for (let i = 0; i < 4; i++) { const tw = Math.max(10, Math.round(W * 0.04)), th = Math.round(U * (0.1 + (i & 1) * 0.06)); tankV(s, x0 + i * Math.round(W * 0.07), gyF(0.07) - th, tw, th, mix(p.metal, hex(0xb0b0b8), 0.5)); }
    pipeH(s, x0 - 10, x0 + Math.round(W * 0.32), gyF(0.07) - 6, 3, hex(0xd08030), 18);
    const fx = lmx, top = hor - Math.round(U * 0.16);
    rect(s, fx - 2, top, 5, gyF(0.06) - top, INK); rect(s, fx - 1, top, 3, gyF(0.06) - top, hex(0xd8d8d8));
    for (let y = top; y < top + 12; y += 4) rect(s, fx - 1, y, 3, 2, hex(0xc03a30));
    st.anim(0, (o, t) => { const fr = (t * 12) | 0; for (let i = 0; i < 5; i++) { const hh = 3 + (((fr * 7 + i * 13) % 9)); for (let y = top - hh; y < top; y++) put(o, fx - 2 + i, y, y < top - hh + 2 ? hex(0xffe070) : hex(0xff8a20)); } });
  } else if (type === 6) { // headframe and spoil heaps
    const hx = lmx, base = gyF(0.07), top = base - Math.round(U * 0.22), bw = Math.round(W * 0.07);
    for (let i = 0; i < 2; i++) { const sx = L(W * (0.25 + i * 0.5), 0), r = Math.round(U * (0.06 + i * 0.02)), c = shade(land.near, 0.75 + i * 0.1); spike(s, sx, base + 2, r * 2, r, c); for (let j = 1; j < r; j += 3) rect(s, sx - Math.round(r * 2 * (1 - j / r)) + 1, base + 1 - j, Math.max(1, Math.round(r * 2 * (1 - j / r))), 1, shade(c, 1.15)); }
    for (const sgn of [-1, 1]) { line(s, hx + sgn * bw, base, hx + sgn * 2, top, INK); line(s, hx + sgn * (bw - 1), base, hx + sgn, top, hex(0x8a5a2c)); }
    for (let y = top + 8; y < base; y += 8) { const half = Math.round(2 + ((y - top) / (base - top)) * (bw - 2)); rect(s, hx - half, y, 2 * half, 1, hex(0x6a4420)); }
    const wr = Math.max(4, Math.round(bw * 0.5));
    st.anim(0, (o, t) => { ell(o, hx, top, wr, wr, INK); ell(o, hx, top, wr - 1, wr - 1, shade(p.metal, 0.8)); for (let i = 0; i < 3; i++) { const aa = t * 1.5 + i * 2.094; line(o, hx, top, hx + Math.round(Math.cos(aa) * (wr - 1)), top + Math.round(Math.sin(aa) * (wr - 1)), INK); } });
    line(s, hx + wr, top, hx + bw + 14, base - 3, INK);
  } else { // trading: a statue on the square and bunting
    const cx = lmx, base = gyF(0.1);
    rect(s, cx - 7, base - 7, 15, 7, INK); rect(s, cx - 6, base - 6, 13, 6, mix(p.trim, land.material, 0.3));
    k.column(s, cx - 2, base - 30, base - 6, 5);
    emblem(s, cx, base - 36, st.race, p.accent);
  }

  nearProps(st, land);

  // The pad and the pilot's ship (LAUNCH), in the open.
  const sw = Math.max(100, Math.min(165, Math.round(W * 0.36))), shh = Math.round(sw / 2), keel = B - 12;
  const ship: Rect = { x: st.mx(W - sw - 10, sw), y: keel - Math.round(shh * 0.6), w: sw, h: shh };
  st.ship = ship;
  const pcx = ship.x + (sw >> 1), rx = Math.round(sw * 0.56), ry = Math.max(8, Math.round(shh * 0.26)), pcy = keel + 1;
  {
    if (land.foot === 'float') {
      ell(s, pcx, pcy + 4, rx + 3, ry + 6, INK); ell(s, pcx, pcy + 4, rx + 2, ry + 5, shade(p.metal, 0.5));
      for (const tx of [pcx - rx + 8, pcx, pcx + rx - 8]) { rect(s, tx - 2, pcy + ry + 4, 5, 3, INK); st.blink(tx - 1, pcy + ry + 6, hex(0x9ad8ff), 4, tx * 0.1, 0.6, 3, 2); }
    } else {
      glow(s, pcx, pcy + 2, rx + 16, ry + 8, INK, 0.35);
    }
    ell(s, pcx, pcy + 1, rx + 2, ry + 2, INK);
    ell(s, pcx, pcy, rx, ry, mix(hex(0x6a6a72), land.near, 0.3));
    for (let y = -ry; y <= ry; y++) for (let x = -rx; x <= rx; x++) {
      const d = (x * x) / (rx * rx) + (y * y) / (ry * ry);
      if (d > 1) continue;
      if (d > 0.78 && d < 0.9) put(s, pcx + x, pcy + y, ((x >> 2) & 1) ? HAZ : INK);
      else if (d < 0.5 && ((x + y * 3) & 15) === 0) put(s, pcx + x, pcy + y, shade(hex(0x6a6a72), 0.7));
    }
    if (land.foot === 'sand') for (let i = 0; i < 6; i++) { const a = rnd() * Math.PI * 2; ell(s, Math.round(pcx + Math.cos(a) * rx * 0.9), Math.round(pcy + Math.sin(a) * ry * 0.9), 6, 2, land.near); }
    if (land.foot === 'snow') for (let x = -rx - 4; x <= rx + 4; x += 2) { const y = Math.round(pcy - Math.sqrt(Math.max(0, 1 - (x / (rx + 3)) ** 2)) * (ry + 2)); put(s, pcx + x, y - 1, WHITE); put(s, pcx + x, y - 2, hex(0xe0ecf8)); }
    glow(s, pcx, pcy - 1, sw * 0.42, 4, INK, 0.7);
    glow(s, pcx, pcy - shh * 0.4, sw * 0.7, shh * 0.6, p.light, 0.12);
    for (let kk = 0; kk < 12; kk++) { const a2 = (kk / 12) * Math.PI * 2; st.blink(Math.round(pcx + Math.cos(a2) * (rx - 1)), Math.round(pcy + Math.sin(a2) * (ry - 1)), hex(0xffd060), 1.4, kk / 12, 0.3); }
    const mast = st.mirror ? ship.x + 4 : ship.x + sw - 8, lsy = Math.max(gyF(0.34) + 3, ship.y - Math.round(shh * 0.35) - 8);
    rect(s, mast, lsy + 9, 2, keel - lsy - 9, INK); st.blink(mast - 1, lsy + 9, hex(0xff4a3a), 1, 0, 0.5, 4, 2);
    const ls = k.sign(s, Math.max(22, Math.min(W - 22, mast + 1)), lsy, 'LAUNCH', SIGN_C.launch, 'launch');
    const y0 = Math.max(gyF(0.34) + 2, Math.min(ls.y, ship.y - Math.round(shh * 0.3)) - 1);
    st.spot('launch', Math.min(pcx - rx, ls.x), y0, Math.max(pcx + rx, ls.x + ls.w) - Math.min(pcx - rx, ls.x), pcy + ry - y0 + 1);
  }

  const midMaxY = gyF(0.34);
  for (let si = 0; si < n; si++) {
    const id = midIds[perm[si]], g = depths[(si + st.variant) % 4], base = gyF(g);
    const sc = 0.75 + g * 1.1;
    const bw = Math.max(34, Math.min(Math.round(slotW - 10), Math.round(W * 0.2 * sc)));
    const x = Math.round(4 + si * slotW + (slotW - bw) / 2);
    let top = base, x0 = x, x1 = x + bw;
    const grow = (r: Rect): void => { top = Math.min(top, r.y); x0 = Math.min(x0, r.x); x1 = Math.max(x1, r.x + r.w); };
    if (id === 'market') { // compound wall with stalls before it
      const wh = Math.round(16 * sc), wr = house(st, land, x, base - 3, bw, wh, false);
      const gw = Math.min(12, bw >> 2), gx = x + (bw >> 1) - (gw >> 1);
      k.opening(s, { x: gx, y: wr.y + 2, w: gw, h: wr.h - 2 }, (o, r) => dgrad(o, r.x, r.y, r.w, r.h, hex(0x2a1a10), shade(p.light, 0.6), 2), 2, true, false);
      const ns = bw > 50 ? 3 : 2, stw = Math.floor((bw - 4) / ns);
      for (let i = 0; i < ns; i++) {
        const sx = x + 2 + i * stw, sy = base - Math.round(13 * sc) + (i & 1) * 2;
        rect(s, sx, sy + 3, 1, base - sy - 3, INK); rect(s, sx + stw - 3, sy + 3, 1, base - sy - 3, INK);
        counter(s, sx, base - 5, stw - 2, 5, hex(0x9a6a3a), hex(0x5a3a20));
        for (let xx = sx + 1; xx < sx + stw - 4; xx += 3) put(s, xx, base - 6, [hex(0xd04a3a), hex(0x4aa84a), hex(0xe0c040), hex(0x4a7ad0)][(xx + i) & 3]);
        awning(s, sx, sy, stw - 2, 3, [p.accent, hex(0xd04a3a), hex(0x4a7ad0)][(i + st.variant) % 3], WHITE);
      }
      grow(wr);
      st.lane(base + 1, x - 4, x + bw + 4, 0, 3, 0, 0.6, 0.5);
    } else if (id === 'bar') { // tavern: glowing doorway, smoke, people outside
      const hh = Math.round(30 * sc), r = house(st, land, x, base, bw, hh);
      const dw = Math.max(8, Math.round(bw * 0.24)), dh = Math.min(Math.round(r.h * 0.55), 16), dyb = r.y + r.h - (land.foot === 'stilts' && land.water(x + bw / 2, base) ? 9 : land.foot === 'pylons' ? 11 : land.foot === 'float' ? 7 : 0);
      const dr: Rect = { x: x + (bw >> 1) - (dw >> 1), y: dyb - dh, w: dw, h: dh };
      if (land.foot !== 'dome') k.opening(s, dr, (o, q) => { dgrad(o, q.x, q.y, q.w, q.h, hex(0xffd080), hex(0xff8a30), 2); }, 2, true, false);
      glow(s, dr.x + dw / 2, dyb + 2, dw * 1.6, 5, hex(0xffb060), 0.6);
      glow(s, dr.x + dw / 2, dyb - dh / 2, dw * 1.4, dh, hex(0xffb060), 0.25);
      steam(st, x + 5, r.y - 5, 16, hex(0xb8b8c0), 0.6, 0);
      grow(r);
      st.lane(dyb + 2, x - 6, x + bw + 6, 0, 3, 0, 1, 0.4);
    } else if (id === 'contracts') { // signal tower and noticeboard
      const th = Math.round(44 * sc), tw = Math.max(5, Math.round(6 * sc)), tx = x + Math.round(bw * 0.2);
      k.column(s, tx, base - th, base, tw);
      rect(s, tx - 3, base - th - 5, tw + 6, 5, INK); rect(s, tx - 2, base - th - 4, tw + 4, 3, p.trim);
      glow(s, tx + tw / 2, base - th - 3, 10, 8, hex(0xb8ff9a), 0.5);
      st.blink(tx - 1, base - th - 4, hex(0xd8ffb0), 0.6, rnd(), 0.5, tw + 2, 2);
      const hw = bw - Math.round(bw * 0.2) - tw - 4, hr = house(st, land, tx + tw + 3, base, Math.max(18, hw), Math.round(20 * sc), true);
      const nb: Rect = { x: x, y: base - Math.round(16 * sc), w: Math.max(10, Math.round(bw * 0.2) - 2), h: Math.round(10 * sc) };
      rect(s, nb.x + 2, nb.y + nb.h, 1, base - nb.y - nb.h, INK); rect(s, nb.x + nb.w - 3, nb.y + nb.h, 1, base - nb.y - nb.h, INK);
      rect(s, nb.x - 1, nb.y - 1, nb.w + 2, nb.h + 2, INK); rect(s, nb.x, nb.y, nb.w, nb.h, hex(0x6a4a2a));
      for (let i = 0; i < 4; i++) rect(s, nb.x + 1 + ((i * 5) % Math.max(1, nb.w - 3)), nb.y + 1 + ((i * 3) % Math.max(1, nb.h - 3)), 2, 2, i & 1 ? WHITE : hex(0xe8d890));
      top = base - th - 6; grow(hr);
      st.lane(base + 1, x - 4, x + 14, 0, 2, 0, 1, 0.5);
    } else { // shipyard: a hull on a slip under a gantry
      const gh = Math.round(30 * sc);
      const fl = land.foot === 'float' ? 7 : 0;
      if (fl) { ell(s, x + (bw >> 1), base - 3, (bw >> 1) + 6, 5, INK); ell(s, x + (bw >> 1), base - 3, (bw >> 1) + 5, 4, shade(p.metal, 0.7)); }
      for (const gx of [x + 1, x + bw - 4]) { rect(s, gx - 1, base - fl - gh, 5, gh, INK); rect(s, gx, base - fl - gh, 3, gh, HAZ); }
      rect(s, x - 1, base - fl - gh - 1, bw + 2, 4, INK); rect(s, x, base - fl - gh, bw, 2, shade(p.metal, 0.9));
      const hl = bw - 12, hcy = base - fl - Math.round(gh * 0.35), hh2 = Math.max(4, Math.round(gh * 0.22));
      for (let i = 0; i < hl; i++) {
        const t = i / hl, half = Math.round(hh2 * (t > 0.7 ? 1 - (t - 0.7) / 0.3 * 0.8 : 1));
        const plated = t < 0.55;
        for (let j = -half; j <= half; j++) put(s, x + 6 + i, hcy + j, plated ? (j < 0 ? shade(p.metal, 1.15) : shade(p.metal, 0.7)) : (i % 4 < 1 ? shade(p.metal, 0.9) : hex(0x1a1a22)));
        put(s, x + 6 + i, hcy - half - 1, INK); put(s, x + 6 + i, hcy + half + 1, INK);
      }
      line(s, x + 2, base - fl - 1, x + bw - 2, hcy + hh2 + 2, shade(p.metal, 0.6));
      sparks(st, x + 6 + Math.round(hl * 0.6), hcy, 12, hex(0xffd070), 2);
      top = base - fl - gh - 1;
    }
    const word = id === 'market' ? words[0] : id === 'bar' ? words[1] : id === 'contracts' ? words[2] : 'SHIPYARD';
    const sg = signOver(st, s, x + bw / 2, top - 2, word, id, bw);
    const y0 = Math.max(T + 1, sg.y - 1), y1 = Math.min(base + 2, midMaxY);
    st.spot(id, Math.min(x0, sg.x), y0, Math.max(x1, sg.x + sg.w) - Math.min(x0, sg.x), y1 - y0);
  }

  // The workshop beside the pad (REPAIR): open shed, crane jib to the pad, tools on the apron.
  {
    const ww = Math.max(52, Math.round(W * 0.17)), wh = 30;
    const wx = st.mirror ? Math.min(W - ww - 4, ship.x + sw + 10) : Math.max(4, ship.x - ww - 10);
    const base = keel - 6;
    const r = house(st, land, wx, base, ww, wh, false);
    const by = r.y + r.h - (land.foot === 'pylons' ? 11 : land.foot === 'float' ? 7 : 0);
    if (land.foot !== 'dome') {
      const op: Rect = { x: wx + 4, y: r.y + 8, w: ww - 8, h: by - r.y - 8 };
      rect(s, op.x, op.y, op.w, op.h, hex(0x1a1a20));
      glow(s, op.x + op.w / 2, op.y + op.h * 0.6, op.w * 0.5, op.h * 0.5, hex(0xffc070), 0.4);
      for (let xx = op.x + 3; xx < op.x + op.w - 3; xx += 4) { rect(s, xx, op.y + 3, 1, 5, hex(0x8a8a98)); put(s, xx, op.y + 2, hex(0xb0b0b8)); }
      counter(s, op.x + 2, by - 6, op.w - 4, 6, shade(p.metal, 1), shade(p.metal, 0.6));
      sparks(st, op.x + (op.w >> 1), by - 8, 6, hex(0x9ad8ff), 2);
    }
    const jx = st.mirror ? wx + 2 : wx + ww - 4, jy = r.y - 2, ex = st.mirror ? Math.max(ship.x + sw - 20, jx - 50) : Math.min(ship.x + 20, jx + 50);
    rect(s, jx - 1, jy, 4, by - jy, INK); rect(s, jx, jy, 2, by - jy, HAZ);
    line(s, jx, jy, ex, jy - 6, INK); line(s, jx, jy + 1, ex, jy - 5, HAZ);
    st.anim(1, (o, t) => { const d = 8 + Math.round(Math.sin(t * 0.5) * 4); rect(o, ex, jy - 5, 1, d, INK); rect(o, ex - 2, jy - 5 + d, 5, 2, shade(p.metal, 1.2)); }, keel);
    crates(s, st.mirror ? wx + ww - 14 : wx + 2, by + 4, 2, hex(0x8a6a3a), rnd);
    for (let i = 0; i < 5; i++) rect(s, wx + 4 + i * 9, by + 2 + (i & 1), 3, 1, [hex(0xb0b0b8), hex(0xd04a3a), HAZ][i % 3]);
    const sg = k.sign(s, wx + ww / 2, r.y - 12, 'REPAIR', SIGN_C.repair, 'repair');
    const y0 = Math.max(midMaxY + 2, sg.y - 1);
    st.spot('repair', wx, y0, ww, by + 6 - y0);
  }

  // People and vehicles on the paths.
  st.lane(land.midY + 3, 6, W - 6, 0, 4, type === 1 ? Garb.Soldier : type === 6 ? Garb.Miner : type === 2 ? Garb.Coat : Garb.Plain, 0.15, 0.6);
  const fl = st.mirror ? ship.x + sw + 70 : 8, fr = st.mirror ? W - 8 : ship.x - 70;
  if (fr - fl > 20) st.lane(Math.round(B - 16), fl, fr, 1, 2, 0, 0.2, 0.6);
  if (type === 1) {
    const y = gyF(0.42);
    st.anim(1, (o, t) => {
      const span = Math.round(W * 0.4), x0 = Math.round(W * 0.1), q = (t * 7) % (2 * span), dir = q < span ? 1 : -1, x = q < span ? x0 + q : x0 + span - (q - span);
      for (let i = 0; i < 5; i++) { sp.clear(); walkerSprite(sp, st.race, ((t * 2.4) | 0) & 1, 0, 7, Garb.Soldier); sp.flush(o, x - dir * i * 6, y, dir, true); }
    }, y);
  }
  if (land.foot === 'dome' || land.foot === 'bunker' || land.foot === 'snow' || st.ctx.planetKind === 'industrial') { // a crawler on the track
    const y = gyF(0.4), ph = rnd() * 300;
    st.anim(1, (o, t) => {
      const x = Math.round(((ph + t * 5) % (W + 60)) - 30);
      rect(o, x - 9, y - 9, 19, 7, INK); rect(o, x - 8, y - 8, 17, 5, HAZ); rect(o, x + 3, y - 12, 6, 4, INK); rect(o, x + 4, y - 11, 4, 2, hex(0x9ad8f0));
      rect(o, x - 9, y - 3, 19, 3, INK); for (let i = 0; i < 6; i++) put(o, x - 8 + i * 3 + (((t * 6) | 0) % 3), y - 2, hex(0x6a6a72));
    }, y);
  }
  void box3; void f; void fl; void fr;
}

/** Foreground detail on the open side of the frame, in front of the walkers: the world close up. */
function nearProps(st: Stage, land: Land): void {
  const f = st.bg, rail = st.fore, W = st.W, H = st.H, B = st.bot, rnd = st.rnd, kind = st.ctx.planetKind ?? 'rock';
  const side = st.mirror ? 1 : -1, ex = st.mirror ? W : 0;
  const at = (d: number): number => Math.round(ex - side * d);
  const near = land.near;
  if (land.foot === 'float') { // we stand on a platform: its rail across the bottom
    rect(rail, 0, B - 10, W, 2, INK); rect(rail, 0, B - 9, W, 1, st.p.trim);
    for (let x = 4; x < W; x += 16) { rect(rail, x, B - 10, 2, H - B + 10, INK); rect(rail, x, B - 9, 1, H - B + 9, st.p.trim); }
    return;
  }
  // a mound of the local ground rising in the near corner
  const mw = Math.round(W * 0.42), mh = Math.round((B - land.hor) * 0.3);
  const topAt = (i: number): number => H - 4 - Math.round(mh * Math.max(0, 1 - (i / mw) ** 2) * (0.9 + 0.1 * Math.sin(i * 0.2)));
  for (let i = 0; i < mw; i++) {
    const x = at(i), top = topAt(i);
    for (let y = top; y < H; y++) put(f, x, y, y === top ? INK : y < top + 2 ? shade(near, 1.3) : ((y - top) % 7 === 3 && bayer(x, y) < 0.5) ? shade(near, 0.8) : bayer(x, y) < 0.15 ? shade(near, 1.15) : shade(near, 1.02));
  }
  const prop = (d: number): number => at(Math.round(W * d));
  const by = topAt(Math.round(W * 0.14)) + 2;
  switch (kind) {
    case 'desert':
      for (let i = 0; i < 5; i++) { const x = prop(0.03 + i * 0.05); for (let k = -3; k <= 3; k++) line(f, x, by + 2, x + k * 2, by - 3 - (k & 1) * 3, hex(0x8a7a3a)); }
      rect(f, prop(0.16) - 6, by - 3, 12, 3, hex(0xe8e0c8)); rect(f, prop(0.16) - 4, by - 6, 3, 3, hex(0xe8e0c8)); put(f, prop(0.16) - 3, by - 5, INK);
      box3(f, prop(0.22), by - 10, 12, 9, hex(0x8a6a3a)); rect(f, prop(0.22) - 1, by - 12, 14, 3, hex(0xb05030));
      break;
    case 'ocean':
      for (let i = 0; i < 3; i++) { const x = prop(0.05 + i * 0.07); rect(f, x - 3, by - 8, 7, 9, INK); rect(f, x - 2, by - 7, 5, 7, hex(0x3a3a40)); rect(f, x - 2, by - 7, 5, 1, hex(0x6a6a70)); }
      for (let k = 0; k < 3; k++) ell(f, prop(0.25), by - 2 - k * 2, 6 - k, 2, k & 1 ? hex(0xc8a868) : hex(0xa88848));
      break;
    case 'inhabited':
      for (let x = 0; x < Math.round(W * 0.28); x += 8) { const xx = at(x); rect(f, xx, by - 9, 2, 10, hex(0x6a4a2a)); }
      rect(f, Math.min(at(0), at(Math.round(W * 0.28))), by - 7, Math.round(W * 0.28), 1, hex(0x8a6a3a)); rect(f, Math.min(at(0), at(Math.round(W * 0.28))), by - 3, Math.round(W * 0.28), 1, hex(0x8a6a3a));
      for (let i = 0; i < 30; i++) { const x = at((rnd() * W * 0.3) | 0), y = H - ((rnd() * mh) | 0) - 2; line(f, x, y, x + ((rnd() * 3) | 0) - 1, y - 4, rnd() < 0.15 ? hex(0xf0d040) : hex(0x3a7a2a)); }
      break;
    case 'industrial': case 'toxic':
      for (let i = 0; i < 3; i++) { const x = prop(0.04 + i * 0.06); rect(f, x - 1, by - 9, 7, 10, INK); rect(f, x, by - 8, 5, 8, kind === 'toxic' ? hex(0x6a8a2a) : hex(0x8a4a2a)); rect(f, x, by - 5, 5, 1, INK); }
      if (kind === 'toxic') { const x = prop(0.24); rect(f, x, by - 22, 2, 23, INK); rect(f, x - 6, by - 24, 14, 10, INK); rect(f, x - 5, by - 23, 12, 8, HAZ); rect(f, x - 1, by - 21, 3, 3, INK); }
      else for (let i = 0; i < 6; i++) box3(f, prop(0.2 + i * 0.015), by - 3 - (i & 1) * 3, 4, 3, hex(0x5a5650));
      break;
    case 'ice':
      for (let i = 0; i < 3; i++) box3(f, prop(0.06 + i * 0.06), by - 8 + (i & 1) * 2, 10, 7, hex(0xb8d8f0));
      { const x = prop(0.24); rect(f, x, by - 24, 1, 25, INK); rect(f, x + 1, by - 24, 8, 5, st.p.accent); }
      break;
    case 'crystal':
      for (let i = 0; i < 4; i++) { const x = prop(0.05 + i * 0.05), h = 10 + ((rnd() * 16) | 0), c = [hex(0xc060e0), hex(0x60e0ff), hex(0xff90d0)][i % 3]; spike(f, x, by + 2, 4, h + 1, INK); spike(f, x, by + 2, 3, h, c); rect(f, x, by + 2 - h, 1, h - 2, shade(c, 1.3)); }
      break;
    case 'lava':
      for (let i = 0; i < 4; i++) { const x = prop(0.04 + i * 0.06), r = 4 + ((rnd() * 4) | 0); ell(f, x, by - r + 2, r + 2, r, INK); ell(f, x, by - r + 2, r + 1, r - 1, hex(0x2a2224)); line(f, x - r, by - r + 2, x + 1, by, hex(0xff6a20)); }
      break;
    default:
      for (let i = 0; i < 4; i++) { const x = prop(0.04 + i * 0.065), r = 4 + ((rnd() * 5) | 0); ell(f, x, by - r + 2, r + 2, r, INK); ell(f, x, by - r + 2, r + 1, r - 1, shade(near, 0.9)); put(f, x - 1, by - 2 * r + 3, shade(near, 1.4)); }
      break;
  }
}

/**
 * Room scenes: the inside of the bar, the market, the mission room, the repair
 * bay and the shipyard office behind a port's doors. Every room is a shell in
 * the owning race's kit (back wall, ceiling, floor, side walls, lamps), dressed
 * with the port's character (what kind of station it is, or on a planet the
 * local building material and a window onto that world's landscape and
 * weather), then furnished for its trade, with a room-scale keeper of that
 * race at the counter and customers about.
 */
import { hex, mix, shade } from '../../render/color';
import {
  GOODS, HAZ, INK, TAU, WHITE, arc, bayer, box3, dgrad, disc, ell, glow, hash2, line, put, rect, spike, textWidth, tint, txt, type Rect, type Surf,
} from './kit';
import { drawFigure, type Pose, type Role } from './figures';
import { bottles, counter, crates, pipeH, screen, spaceView, sparks, steam } from './props';
import type { Stage } from './stage';

export type RoomId = 'market' | 'shipyard' | 'contracts' | 'repair' | 'bar';
export interface RoomLayout { use: Rect; exit: Rect; useLabel: string }


/** Sign words per station type (or planet port type): market, bar, contracts. */
const WORDS: [string, string, string][] = [
  ['MARKET', 'CANTINA', 'JOBS'], ['SUPPLY', 'MESS', 'BRIEFING'], ['STORES', 'CAFE', 'CONTRACTS'], ['CHANDLER', 'CANTEEN', 'HIRING'],
  ['EXCHANGE', 'BAR', 'JOBS'], ['STORES', 'GALLEY', 'CONTRACTS'], ['STORE', 'CANTEEN', 'SHIFTS'], ['FENCE', 'DIVE', 'BOUNTIES'],
];

const MATERIAL: Record<string, number> = {
  desert: 0xc89a68, ocean: 0x8a6a48, inhabited: 0xb8a080, industrial: 0x7a7a80, ice: 0x9aa8b8,
  rock: 0x8890a0, toxic: 0x8a9a80, crystal: 0x8a80b0, lava: 0x4a4448, gas: 0xb0a8a0,
};
const STATION_LIGHT = [0xffd8a0, 0xd0e0ff, 0xe8f8ff, 0xffe0a0, 0xff9a50, 0x6aff8a, 0xffc080, 0xff6050];
const STATION_MOOD = [0.95, 0.85, 1.0, 0.85, 0.72, 0.58, 0.72, 0.68];

interface Shell { fy: number; ceilY: number; sw: number; K: number; light: number; planet: boolean; kind: string; exitSide: number }

/** What lies outside the window: space with traffic for a station, or this world's sky, land and weather for a planet. */
function outsideView(st: Stage, kind: string): (s: Surf, r: Rect) => void {
  if (st.ctx.kind !== 'planet') return spaceView(st, true, true);
  const atmo = st.ctx.atmo === undefined || st.ctx.atmo < 0 ? -1 : st.ctx.atmo;
  const seed = st.ctx.seed | 0;
  return (s: Surf, r: Rect): void => {
    const hy = r.y + Math.round(r.h * 0.58);
    const sky = atmo < 0 ? hex(0x05060f) : hex(atmo), skyH = atmo < 0 ? hex(0x14182a) : mix(hex(atmo), WHITE, 0.45);
    dgrad(s, r.x, r.y, r.w, hy - r.y, atmo < 0 ? sky : shade(sky, 0.6), skyH, 3);
    if (atmo < 0) for (let i = 0; i < r.w * r.h / 40; i++) put(s, r.x + ((hash2(i, 1, seed) * r.w) | 0), r.y + ((hash2(i, 2, seed) * (hy - r.y)) | 0), WHITE);
    const g = hex(MATERIAL[kind] ?? 0x8890a0);
    const ground = kind === 'desert' ? hex(0xd8b070) : kind === 'ocean' ? hex(0x2a6aaa) : kind === 'inhabited' ? hex(0x5a9a40) : kind === 'ice' ? hex(0xe0ecf8) : kind === 'lava' ? hex(0x2a2022) : kind === 'toxic' ? hex(0x5a6230) : kind === 'crystal' ? hex(0x4a3a6a) : kind === 'gas' ? mix(skyH, WHITE, 0.4) : shade(g, 0.8);
    for (let x = r.x; x < r.x + r.w; x++) {
      const ridge = Math.round(4 + 5 * Math.abs(Math.sin(x * 0.05 + seed)) + (kind === 'desert' ? 6 * Math.abs(Math.sin(x * 0.015)) : 0));
      for (let y = hy - ridge; y < hy; y++) put(s, x, y, mix(kind === 'ocean' ? hex(0x5a6a5a) : shade(ground, 0.85), skyH, 0.45));
    }
    dgrad(s, r.x, hy, r.w, r.y + r.h - hy, mix(ground, skyH, 0.35), ground, 3);
    for (let y = hy; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) {
      const v = Math.sin((y - hy) * 1.2 + x * 0.12 + seed);
      if (kind === 'ocean' && v > 0.85) put(s, x, y, mix(ground, WHITE, 0.4));
      else if (kind === 'desert' && v > 0.9) put(s, x, y, shade(ground, 0.85));
      else if (kind === 'lava' && Math.abs(x - (r.x + r.w * 0.6 + Math.sin(y * 0.3) * 6)) < 1 + (y - hy) * 0.2) put(s, x, y, hex(0xff8a20));
      else if (kind === 'crystal' && hash2(x, y, seed) < 0.02) put(s, x, y, hex(0x60e0ff));
      else if (kind === 'inhabited' && hash2(x >> 2, y >> 1, seed) < 0.1) put(s, x, y, hex(0x3a7a2a));
    }
    if (kind === 'crystal') for (let i = 0; i < 4; i++) { const cx = r.x + ((hash2(i, 5, seed) * r.w) | 0), h = 6 + ((hash2(i, 6, seed) * 12) | 0); spike(s, cx, hy + 2, 2, h, [hex(0xc060e0), hex(0x60e0ff), hex(0xff90d0)][i % 3]); }
    if (kind === 'industrial') for (let i = 0; i < 3; i++) { const cx = r.x + ((hash2(i, 7, seed) * r.w) | 0); rect(s, cx, hy - 16, 3, 16, hex(0x5a5a60)); }
    if (kind === 'inhabited') for (let i = 0; i < 5; i++) { const cx = r.x + ((hash2(i, 8, seed) * r.w) | 0); disc(s, cx, hy - 3, 2, hex(0x2a6a2a)); }
  };
}

/** Weather blowing past the window (sand, snow, ash, spray, cloud). */
function weather(st: Stage, r: Rect, kind: string): void {
  if (st.ctx.kind !== 'planet') return;
  const cfg: Record<string, [number, number, number, number]> = { desert: [0xe8d0a0, 50, 4, 18], ice: [0xffffff, 10, 18, 30], lava: [0x8a8480, 4, 10, 20], ocean: [0xd8e8f8, 20, 1, 6], gas: [0xffffff, 8, 0, 10], toxic: [0xc8e060, 3, -4, 8] };
  const c = cfg[kind];
  if (!c) return;
  const ph = st.rnd() * 50;
  st.anim(0, (o, t) => {
    for (let i = 0; i < c[3]; i++) {
      const x = r.x + ((((hash2(i, 1, ph | 0) * r.w + t * c[1]) % r.w) + r.w) % r.w), y = r.y + ((((hash2(i, 2, ph | 0) * r.h + t * c[2]) % r.h) + r.h) % r.h);
      put(o, Math.round(x), Math.round(y), hex(c[0]));
    }
  });
}

/** Paint the room shell: ceiling, back wall, floor, side walls, port character, lamps. */
function shell(st: Stage): Shell {
  const { W, H, kit: k, p } = st;
  const s = st.bg, T = st.top, B = st.bot, U = B - T;
  const planet = st.ctx.kind === 'planet', kind = st.ctx.planetKind ?? 'rock';
  const type = Math.max(0, Math.min(7, st.ctx.type | 0));
  const fy = Math.round(T + U * 0.64), ceilY = Math.round(T + U * 0.07), sw = Math.round(W * 0.07);
  const mood = planet ? 0.92 : STATION_MOOD[type], light = planet ? (kind === 'lava' ? hex(0xff9a50) : kind === 'ice' ? hex(0xffd890) : p.light) : hex(STATION_LIGHT[type]);
  const mat = planet ? hex(MATERIAL[kind] ?? 0x9098a0) : 0;
  k.ceiling(s, 0, W, 0, ceilY, W / 2, ceilY + U, 1.2);
  rect(s, 0, ceilY, W, 2, INK);
  k.wall(s, 0, ceilY + 2, W, fy - ceilY - 2, 0.45, mood * 0.92);
  if (planet) for (let y = ceilY + 2; y < fy; y++) for (let x = 0; x < W; x++) s.color[y * W + x] = mix(s.color[y * W + x], mat, bayer(x, y) < 0.5 ? 0.5 : 0.38);
  k.floor(s, 0, W, fy, H, W / 2, fy - Math.round((H - fy) * 1.1), 1.4, 0.25);
  if (planet) for (let y = fy; y < H; y++) for (let x = 0; x < W; x++) if (bayer(x, y) < 0.4) s.color[y * W + x] = mix(s.color[y * W + x], shade(mat, 0.8), 0.5);
  tint(s, 0, fy, W, H - fy, mood);
  rect(s, 0, fy, W, 1, INK);
  k.beam(s, 0, W, fy - 4, 4);
  for (const side of [-1, 1]) { // side walls receding to the back wall
    for (let i = 0; i < sw; i++) {
      const x = side < 0 ? i : W - 1 - i, d = sw - i;
      const y0 = Math.max(0, Math.round(ceilY - d * 0.7)), y1 = Math.round(fy + d * 1.0);
      for (let y = y0; y < y1; y++) s.color[y * W + x] = shade(k.wallPix(i * 3 + (side > 0 ? 400 : 0), y), mood * 0.6);
      put(s, x, y0, INK); put(s, x, y1, INK);
    }
  }
  glow(s, W / 2, ceilY + 6, W * 0.5, U * 0.35, light, 0.15);
  // the port's character
  if (!planet) switch (type) {
    case 1: for (let x = sw; x < W - sw; x++) for (let y = fy - 8; y < fy - 4; y++) put(s, x, y, ((x + y) >> 1) & 1 ? HAZ : INK); break;
    case 3: for (let x = 0; x < W; x += 24) { line(s, x, 0, x + 12, ceilY, shade(p.metal, 0.7)); line(s, x + 24, 0, x + 12, ceilY, shade(p.metal, 0.7)); } break;
    case 4: pipeH(s, 0, W, ceilY + 3, 5, mix(p.metal, hex(0xd08030), 0.4), 36); for (let y = ceilY; y < fy; y++) for (let x = 0; x < W; x++) if (hash2(x >> 2, y >> 2, 31) < 0.15 && bayer(x, y) < 0.5) s.color[y * W + x] = shade(s.color[y * W + x], 0.75); break;
    case 5: pipeH(s, 0, W, ceilY + 3, 4, shade(p.metal, 0.5), 30); for (let i = 0; i < 4; i++) { const xa = st.rnd() * W, xb = xa + 30 + st.rnd() * 50; for (let x = Math.round(xa); x < xb; x++) put(s, x, Math.round(ceilY + 8 + Math.sin(((x - xa) / (xb - xa)) * Math.PI) * 8), hex(0x1a1a20)); } break;
    case 6: case 7:
      for (let y = ceilY; y < fy; y++) for (let x = 0; x < W; x++) { const n = hash2(x >> 3, y >> 3, 9); if (n < 0.25) s.color[y * W + x] = shade(mix(hex(0x6a5a4a), s.color[y * W + x], 0.3), 0.7 + ((x * 7 + y * 3) % 5) * 0.06); }
      rect(s, 0, ceilY + 2, W, 5, INK); for (let x = 0; x < W; x++) rect(s, x, ceilY + 3, 1, 3, x % 9 < 2 ? hex(0x5a3a1c) : hex(0x8a5a2c));
      if (type === 7) for (let y = 0; y < fy; y++) for (let x = 0; x < W; x++) if (bayer(x, y) < 0.15) s.color[y * W + x] = mix(s.color[y * W + x], hex(0x801010), 0.5);
      break;
    case 2: for (let x = sw + 6; x < W - sw - 6; x += 40) { rect(s, x, ceilY + 2, 24, 2, mix(light, WHITE, 0.5)); } break;
    default: for (let i = 0; i < 3; i++) k.banner(s, Math.round(W * (0.2 + i * 0.3)), ceilY + 2, 8, Math.round((fy - ceilY) * 0.28), i & 1 ? p.accent : shade(p.trim, 0.9)); break;
  } else switch (kind) {
    case 'desert': { const cx = Math.round(W * 0.5); for (let y = 0; y < ceilY; y++) rect(s, cx - 6, y, 13, 1, hex(0xfff0c0)); for (let y = ceilY; y < fy + 30; y++) { const w = 6 + (y - ceilY) * 0.25; for (let x = Math.round(cx - w); x <= cx + w; x++) if (bayer(x, y) < 0.18) put(s, x, y, mix(s.color[y * W + x] ?? 0, hex(0xfff0c0), 0.5)); } break; }
    case 'ocean': for (let i = 0; i < 2; i++) { const x0 = Math.round(W * (0.15 + i * 0.55)); for (let y = ceilY + 2; y < ceilY + 30; y++) for (let x = x0; x < x0 + 40; x++) if (((x + y) % 6 === 0 || (x - y + 600) % 6 === 0) && y < ceilY + 2 + 28 * Math.sin(((x - x0) / 40) * Math.PI)) put(s, x, y, hex(0x8a7a5a)); } break;
    case 'rock': case 'gas': for (let i = 1; i < 6; i++) arc(s, W / 2, fy + Math.round(U * 0.2), Math.round(W * (0.3 + i * 0.07)), Math.round(U * (0.45 + i * 0.03)), shade(p.trim, 0.8), Math.PI, TAU); break;
    case 'ice': for (let x = 0; x < W; x += 3) rect(s, x, ceilY + 2, 1, 2 + ((x * 7) % 5), hex(0xe8f4ff)); break;
    case 'lava': for (let x = sw + 4; x < W - sw - 4; x += 22) { rect(s, x, ceilY + 10, 10, 2, hex(0xff8a30)); glow(s, x + 5, ceilY + 11, 14, 6, hex(0xff6a20), 0.4); } break;
    case 'toxic': for (let x = sw + 10; x < W - sw; x += Math.round(W * 0.3)) { disc(s, x, ceilY + 8, 3, INK); st.blink(x - 1, ceilY + 7, hex(0xb8ff40), 0.7, x * 0.01, 0.5, 3, 3); } break;
    case 'crystal': for (const cx of [sw + 2, W - sw - 3]) for (let i = 0; i < 3; i++) spike(s, cx + (i - 1) * 3, fy - 2, 2, 10 + i * 5, [hex(0xc060e0), hex(0x60e0ff), hex(0xff90d0)][i]); break;
    default: for (let x = 0; x < W; x += Math.round(W / 6)) { rect(s, x, ceilY + 2, 5, fy - ceilY - 2, hex(0x5a3a1c)); rect(s, x + 1, ceilY + 2, 1, fy - ceilY - 2, hex(0x8a5a2c)); } break;
  }
  for (const lx of [0.3, 0.7]) st.kit.lamp(s, Math.round(W * lx), ceilY + 1, st.blink, 4);
  const K = U > 200 ? 4 : 3;
  return { fy, ceilY, sw, K, light, planet, kind, exitSide: st.mirror ? 1 : -1 };
}

/** The way back out: a door in the back wall near one corner, with an EXIT sign. */
function exitDoor(st: Stage, g: Shell): Rect {
  const dw = Math.max(32, Math.round(st.W * 0.1)), dh = Math.max(38, Math.round((g.fy - g.ceilY) * 0.62));
  const x = g.exitSide < 0 ? g.sw + 6 : st.W - g.sw - 6 - dw, y = g.fy - 4 - dh;
  const r: Rect = { x, y, w: dw, h: dh };
  if (g.planet) { // ajar onto the landscape
    st.kit.opening(st.bg, r, (o, q) => { outsideView(st, g.kind)(o, q); rect(o, q.x + Math.round(q.w * 0.55), q.y, Math.round(q.w * 0.45), q.h, shade(st.p.metal, 0.6)); }, 2, true, true);
    weather(st, { x: r.x + 2, y: r.y + 2, w: Math.round(dw * 0.5), h: dh - 2 }, g.kind);
  } else st.kit.door(st.bg, r);
  const sg = st.kit.sign(st.bg, x + dw / 2, y - 11, 'EXIT', hex(0x6aff8a));
  return { x: Math.min(x, sg.x), y: sg.y - 1, w: Math.max(dw, sg.w), h: g.fy - 4 - sg.y + 1 };
}

/** A window in the back wall onto space or the planet outside. */
function windowOut(st: Stage, g: Shell, r: Rect): void {
  st.kit.window(st.bg, st.glass, r, outsideView(st, g.kind), null, 3);
  if (g.planet) weather(st, { x: r.x + 3, y: r.y + 3, w: r.w - 6, h: r.h - 6 }, g.kind);
}

/** Someone standing in the room, painted once: seen from behind unless `view` says otherwise. */
function person(s: Surf, x: number, by: number, race: number, tone: number, role: Role, k: number, dir: number, view: 'front' | 'back' | 'side' = 'back', pose: Pose = 'idle', sit = false): void {
  drawFigure(s, x, by, { race, role, h: 13 * k, view, dir, tone, pose, sit, t: tone * 1.7 });
}

/** The keeper of the room, facing the pilot and at work: drawn every frame among the actors. */
function keeper(st: Stage, x: number, by: number, role: Role, k: number, dir: number, pose: Pose): void {
  const ph = st.rnd() * 10, race = st.race;
  st.anim(1, (o, t) => drawFigure(o, x, by, { race, role, h: 13 * k, view: 'front', dir, pose, t: t + ph }), by);
}

/** Someone walking across the room near the front. */
function passerby(st: Stage, y: number, k: number): void {
  const ph = st.rnd() * 400, race = st.ar() < 0.5 ? st.race : Math.floor(st.ar() * 9), W = st.W;
  const role: Role = st.ar() < 0.5 ? 'spacer' : 'civilian', tone = Math.floor(st.ar() * 7);
  st.anim(1, (o, t) => {
    const span = W + 80, q = (ph + t * 14) % (2 * span), dir = q < span ? 1 : -1, x = (q < span ? q : 2 * span - q) - 40;
    drawFigure(o, x, y, { race, role, h: 13 * k, view: 'side', dir, pose: 'walk', tone, t });
  }, y);
}

/** A helmet's three flat tones: shadow, base, highlight. */
const HELMET: Record<'gold' | 'chrome', [number, number, number]> = {
  gold: [0x8a5e1a, 0xd9a637, 0xffe58c],
  chrome: [0x5e6474, 0xb9bfcc, 0xffffff],
};

/**
 * One robot DJ behind the decks, seen from the front: a smooth helmet (gold with a black visor, or
 * chrome with an LED visor showing a little equalizer), a black jacket, gloved hands on the gear,
 * and the head dropping on every beat. `beat` counts beats of the bar's music.
 */
export function robotDJ(o: Surf, x: number, by: number, K: number, gold: boolean, beat: number): void {
  const f = beat - Math.floor(beat);
  const nod = Math.round((f < 0.3 ? 1 - f / 0.3 : 0) * K * 0.6);
  const sway = gold ? 0 : Math.round(Math.sin(beat * Math.PI) * K * 0.45);
  const rx = Math.round(2.1 * K), ry = Math.round(2.4 * K);
  const hx = x + sway, hy = Math.round(by - 10.6 * K) + nod;
  const [sh, base, hi] = HELMET[gold ? 'gold' : 'chrome'].map(hex);
  const JK = hex(0x16161e), SHEEN = hex(0x3a3a48), GLOVE = hex(0x0b0b10);
  // Jacket from the shoulders down behind the desk, with a sheen down each side and the zip.
  const shY = hy + ry + Math.round(0.7 * K), sw = Math.round(2.7 * K);
  for (let y = shY; y < by; y++) {
    const w = y === shY ? sw - 1 : sw;
    rect(o, x - w, y, 2 * w + 1, 1, JK);
  }
  rect(o, x - sw, shY + 1, 1, by - shY - 1, SHEEN);
  rect(o, x + sw, shY + 1, 1, by - shY - 1, SHEEN);
  line(o, x, shY + 1, x, by - 1, SHEEN);
  rect(o, hx - Math.round(0.6 * K), hy + ry - 1, Math.round(1.2 * K) + 1, shY - hy - ry + 2, JK);
  // Arms down to the decks: the left hand rides a fader, the right works the platter.
  const handY = by - Math.round(4.7 * K), reach = Math.round(1.2 * K);
  const fader = Math.round(Math.sin(beat * Math.PI * 0.5) * K * 0.7);
  const lh = x - sw - reach + fader, rh = x + sw + reach - Math.round(Math.abs(Math.sin(beat * Math.PI)) * K * 0.5);
  for (const [sx, hxx] of [[x - sw, lh], [x + sw, rh]]) {
    line(o, sx, shY + 2, hxx, handY - 1, JK);
    line(o, sx + (hxx < sx ? -1 : 1), shY + 2, hxx + (hxx < sx ? -1 : 1), handY - 1, JK);
    disc(o, hxx, handY, Math.max(1, Math.round(0.45 * K)), GLOVE);
  }
  // The helmet: an outline, flat tones for shade and shine (no dithering).
  ell(o, hx, hy, rx + 1, ry + 1, INK);
  for (let yy = -ry; yy <= ry; yy++)
    for (let xx = -rx; xx <= rx; xx++) {
      const nx = xx / rx, ny = yy / ry;
      if (nx * nx + ny * ny > 1) continue;
      let c = base;
      if (nx * 0.55 + ny * 0.75 > 0.52) c = sh;
      else if ((nx + 0.42) * (nx + 0.42) + (ny + 0.5) * (ny + 0.5) < 0.06) c = hi;
      put(o, hx + xx, hy + yy, c);
    }
  // Small dark panels at the sides of the head.
  rect(o, hx - rx - 1, hy - Math.round(0.4 * K), 2, Math.round(1.2 * K), INK);
  rect(o, hx + rx, hy - Math.round(0.4 * K), 2, Math.round(1.2 * K), INK);
  // The visor.
  const VIS = hex(0x0a0a12);
  const vTop = hy - Math.round(ry * (gold ? 0.3 : 0.2)), vBot = hy + Math.round(ry * (gold ? 0.55 : 0.45));
  for (let yy = vTop; yy <= vBot; yy++) {
    const ny = (yy - hy) / ry, half = Math.floor(rx * Math.sqrt(Math.max(0, 1 - ny * ny)) * (gold ? 0.92 : 0.8));
    rect(o, hx - half, yy, 2 * half + 1, 1, VIS);
  }
  if (gold) {
    // A long glint across the black glass.
    line(o, hx - Math.round(rx * 0.6), vTop + 1, hx - Math.round(rx * 0.1), vTop + 1, hex(0x5a6a9a));
    put(o, hx + Math.round(rx * 0.45), vBot - 1, hex(0x3a4a6a));
  } else {
    // An equalizer running across the LED visor, red at the foot to yellow at the top.
    const mid = Math.round((vTop + vBot) / 2) + 1, step = Math.floor(beat * 4);
    for (let cx = hx - Math.round(rx * 0.6); cx <= hx + Math.round(rx * 0.6); cx += 2) {
      const h = 1 + Math.floor(hash2(cx - hx, step, 31) * Math.max(2, Math.round(0.9 * K)));
      for (let k = 0; k < h; k++) put(o, cx, mid - k, hex(k === 0 ? 0xff3a2a : k === 1 ? 0xff8a2a : 0xffe04a));
    }
  }
}

/**
 * An easter egg: a duo of helmeted robot musicians playing a set behind their decks, one gold, one
 * chrome, nodding on every beat; the lights on the booth's front chase in time and change colour every
 * bar. They never say a word.
 */
function robotDuo(st: Stage, cx: number, by: number, K: number): void {
  const ph = (st.ctx.seed % 97) / 97;
  const dw = Math.round(7.4 * K), dTop = by - Math.round(4.4 * K), dH = by - dTop;
  const LIGHTS = [0xff3a6a, 0x3ad0ff, 0xffd23a, 0x9a6aff].map(hex), OFF = hex(0x24242e);
  st.anim(1, (o, t) => {
    // The bar plays on the game's one tempo (116 beats a minute).
    const beat = t * (116 / 60) + ph;
    robotDJ(o, cx - Math.round(3.5 * K), by - 1, K, true, beat);
    robotDJ(o, cx + Math.round(3.5 * K), by - 1, K, false, beat);
    // The booth: a dark desk, two platters and a mixer on top, a grid of lights on the front.
    rect(o, cx - dw - 1, dTop - 1, 2 * dw + 3, dH + 1, INK);
    rect(o, cx - dw, dTop, 2 * dw + 1, dH, hex(0x15151d));
    rect(o, cx - dw, dTop, 2 * dw + 1, 2, hex(0x30303c));
    for (const side of [-1, 1]) {
      const px = cx + side * Math.round(dw * 0.58), a = beat * Math.PI * 0.6 * side;
      ell(o, px, dTop, Math.round(1.7 * K), Math.max(1, Math.round(0.45 * K)), hex(0x2a2a34));
      put(o, px + Math.round(Math.cos(a) * 1.3 * K), dTop + Math.round(Math.sin(a) * 0.35 * K), hex(0xe8e8f0));
    }
    rect(o, cx - Math.round(1.2 * K), dTop - 1, Math.round(2.4 * K) + 1, 2, hex(0x3a3a48));
    for (let i = 0; i < 4; i++) put(o, cx - Math.round(0.9 * K) + i * Math.round(0.6 * K), dTop - 1, LIGHTS[(i + Math.floor(beat)) % 4]);
    const col = LIGHTS[Math.floor(beat / 4) % 4], col2 = LIGHTS[(Math.floor(beat / 4) + 2) % 4];
    const cols = Math.floor((2 * dw - 4) / 4), rows = Math.max(1, Math.floor((dH - 5) / 4)), b2 = Math.floor(beat * 2);
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const on = (c + r + b2) % 4 === 0 || hash2(c * 7 + r, Math.floor(beat), 9) < 0.12;
        rect(o, cx - dw + 3 + c * 4, dTop + 4 + r * 4, 2, 2, on ? ((c + r) & 1 ? col : col2) : OFF);
      }
  }, by);
}

/** Clamp a hotspot into the playable band and to at least 30 x 24. */
function band(st: Stage, r: Rect): Rect {
  let { x, y, w, h } = r;
  w = Math.max(30, Math.round(w)); h = Math.max(24, Math.round(h));
  x = Math.max(0, Math.min(st.W - w, Math.round(x)));
  if (y < st.top + 1) { h -= st.top + 1 - y; y = st.top + 1; }
  if (y + h > st.bot - 1) h = st.bot - 1 - y;
  h = Math.max(24, h);
  y = Math.max(st.top + 1, Math.min(st.bot - 1 - h, Math.round(y)));
  return { x, y, w, h };
}

export function buildRoom(st: Stage, room: RoomId): RoomLayout {
  const g = shell(st);
  const { W, H, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore, T = st.top, B = st.bot, U = B - T, K = g.K;
  const type = st.ctx.kind === 'planet' ? ([0, 1, 2, 4, 6].includes(st.ctx.type) ? st.ctx.type : 0) : Math.max(0, Math.min(7, st.ctx.type | 0));
  const words = WORDS[type];
  const exit = exitDoor(st, g);
  const far = g.exitSide < 0 ? exit.x + exit.w + 8 : g.sw + 6; // free back wall starts here
  const farEnd = g.exitSide < 0 ? W - g.sw - 6 : exit.x - 8;
  const X = (fr: number): number => Math.round(far + (farEnd - far) * fr);
  let use: Rect, useLabel: string;
  // A rug in the race's floor pattern breaks the open floor (not in the bay or the bar).
  if (room === 'market' || room === 'contracts' || room === 'shipyard') {
    const rx0 = Math.round(W * 0.22), rx1 = Math.round(W * 0.78), ry0 = Math.round(g.fy + (B - g.fy) * 0.35), ry1 = B + 6;
    for (let y = ry0; y < ry1; y++) { const t = (y - ry0) / (ry1 - ry0), a = rx0 - t * W * 0.08, b = rx1 + t * W * 0.08; for (let x = Math.round(a); x < b; x++) put(s, x, y, x < a + 2 || x > b - 3 || y < ry0 + 2 ? shade(p.trim, 0.8) : mix(k.floorPix(Math.round((x - W / 2) * 3), y * 6), shade(p.accent, 0.5), 0.35)); }
  }

  switch (room) {
    case 'bar': {
      const winW = Math.max(36, Math.round(W * 0.15));
      const win: Rect = { x: g.exitSide < 0 ? far : farEnd - winW, y: g.ceilY + 10, w: winW, h: Math.round((g.fy - g.ceilY) * 0.5) };
      windowOut(st, g, win);
      const b0 = g.exitSide < 0 ? win.x + winW + 8 : far, b1 = g.exitSide < 0 ? farEnd : win.x - 8;
      // back bar: mirror strip, shelves of glowing bottles, the bar's name in neon
      const sy0 = g.ceilY + 18;
      rect(s, b0 - 1, sy0 - 3, b1 - b0 + 2, g.fy - sy0 - 2, INK);
      dgrad(s, b0, sy0 - 2, b1 - b0, g.fy - sy0 - 4, mix(INK, g.light, 0.18), mix(INK, g.light, 0.32), 3);
      for (let y = sy0 + 2; y < g.fy - 8; y += 4) for (let x = b0; x < b1; x++) if (((x + y) & 7) === 0) put(s, x, y, mix(g.light, WHITE, 0.5));
      for (let i = 0; i < 3; i++) bottles(s, b0 + 2, sy0 + 10 + i * Math.round((g.fy - sy0 - 14) / 3.2), b1 - b0 - 4, rnd, shade(p.trim, 0.7));
      glow(s, (b0 + b1) / 2, sy0 + 16, (b1 - b0) * 0.5, 18, g.light, 0.35);
      const word = words[1], bs = k.sign(s, (b0 + b1) / 2, g.ceilY + 5, word, hex(0xff6ad0), 'bar');
      st.blink(bs.x, bs.y, hex(0xff6ad0), 1.7, 0.2, 0.9, bs.w, 1);
      // the bar counter at mid height, the barkeep behind it
      const cy = Math.round(T + (H - T) * 0.5);
      const kx = Math.round((b0 + b1) / 2 + (st.variant - 1) * (b1 - b0) * 0.15);
      keeper(st, kx, cy + 4, 'barkeep', K, g.exitSide, 'polish');
      counter(f, Math.min(b0, far) - 4, cy, Math.max(b1, farEnd) - Math.min(b0, far) + 8, 14, hex(0x9a6a3a), hex(0x4a2a18));
      for (let x = Math.min(b0, far); x < Math.max(b1, farEnd); x += 30) { rect(f, x, cy - 3, 2, 3, hex(0xc8f0ff)); put(f, x, cy - 4, hex(0xffd060)); }
      // An easter egg in about one bar in three: a robot duo playing a set on the side away from the door
      // (the stool in front of their booth is left empty).
      const duo = hash2(st.ctx.seed, 41, 7) < 0.34, duoX = g.exitSide < 0 ? Math.round(W * 0.8) : Math.round(W * 0.2);
      // patrons on stools, backs to us; a table to one side
      for (let i = 0; i < 3; i++) {
        const px = Math.round(b0 + (b1 - b0) * (0.15 + i * 0.35));
        if (Math.abs(px - kx) < 10 || (duo && Math.abs(px - duoX) < 10 * K)) continue;
        rect(f, px - 1, cy + 28, 3, 14, INK); rect(f, px - 4, cy + 26, 9, 3, hex(0xc08040));
        person(f, px, cy + 26, (st.race + i * 3 + 1) % 9, i + 2, i === 1 ? 'spacer' : i ? 'merc' : 'civilian', K, 1, 'back', 'idle', true);
      }
      const tx = g.exitSide < 0 ? Math.round(W * 0.2) : Math.round(W * 0.8), ty = Math.round(g.fy + (B - g.fy) * 0.75);
      ell(f, tx, ty - 6, 16, 4, INK); ell(f, tx, ty - 6, 15, 3, hex(0x7a4a2a)); rect(f, tx - 1, ty - 3, 3, 10, INK);
      { const sx = tx - 26, sy = ty + 6; rect(f, sx - K - 2, sy - 3 * K + 2, 2 * K + 4, 3, INK); rect(f, sx - K - 1, sy - 3 * K + 3, 2 * K + 2, 1, hex(0xc08040)); rect(f, sx - 1, sy - 3 * K + 5, 3, 3 * K - 5, INK); person(f, tx - 26, ty + 6, (st.race + 5) % 9, 4, 'civilian', K, 1, 'side', 'idle', true); }
      steam(st, tx + 4, ty - 10, 10, hex(0xc8c8d0), 0.5, 2);
      for (const fx2 of [0.45, 0.72]) { const x = Math.round(W * fx2), y = B - 4; ell(f, x, y, 22, 5, INK); ell(f, x, y, 21, 4, hex(0x6a3a20)); rect(f, x - 1, y - 7, 3, 4, hex(0xffd080)); glow(f, x, y - 5, 12, 6, hex(0xffb060), 0.6); }
      if (duo) robotDuo(st, duoX, Math.round(g.fy + (B - g.fy) * 0.64), K);
      // a slow ceiling fan
      const fx = Math.round(W / 2), fyy = g.ceilY + 4;
      st.anim(2, (o, t) => { const a = t * 1.3; for (let i = 0; i < 2; i++) { const c = Math.cos(a + i * Math.PI / 2) * 14; line(o, fx - c, fyy, fx + c, fyy, hex(0x3a2a20)); } disc(o, fx, fyy, 1, INK); });
      passerby(st, B - 2, K);
      use = { x: kx - 6 * K, y: cy + 4 - 13 * K, w: 12 * K, h: 13 * K };
      useLabel = 'BARKEEP';
      break;
    }
    case 'market': {
      // price board across the top
      const bx0 = X(0.05), bx1 = X(0.95), by0 = g.ceilY + 5, bh = Math.max(26, Math.round(U * 0.15));
      rect(s, bx0 - 2, by0 - 2, bx1 - bx0 + 4, bh + 4, INK); rect(s, bx0 - 1, by0 - 1, bx1 - bx0 + 2, bh + 2, p.trim);
      rect(s, bx0, by0, bx1 - bx0, bh, hex(0x0a0c08));
      const names = ['ORE', 'FOOD', 'FUEL', 'TECH', 'MEDS', 'ARMS'];
      const rows = Math.max(2, Math.floor((bh - 2) / 7)), cols = (bx1 - bx0) > 150 ? 2 : 1, cw = Math.floor((bx1 - bx0) / cols);
      for (let i = 0; i < rows * cols; i++) txt(s, names[i % 6], bx0 + 3 + Math.floor(i / rows) * cw, by0 + 2 + (i % rows) * 7, hex(0xf2d36b));
      const ph = rnd() * 50;
      st.anim(0, (o, t) => {
        const tick = Math.floor(t * 0.8 + ph);
        for (let i = 0; i < rows * cols; i++) {
          const v = 20 + ((hash2(i, tick, 3) * 980) | 0), up = hash2(i, tick, 4) < 0.5, x = bx0 + Math.floor(i / rows) * cw + cw - 26, y = by0 + 2 + (i % rows) * 7;
          rect(o, x, y, 24, 5, hex(0x0a0c08));
          txt(o, String(v), x, y, up ? hex(0x6aff8a) : hex(0xff6a4a));
          put(o, x + 20, y + (up ? 1 : 3), up ? hex(0x6aff8a) : hex(0xff6a4a)); put(o, x + 21, y + 2, up ? hex(0x6aff8a) : hex(0xff6a4a));
        }
      });
      // racks of goods down both sides, sacks and crates on the floor
      for (const side of [0, 1]) {
        const rx = side ? X(0.72) : X(0.02), rw = Math.round((farEnd - far) * 0.26), ry0 = by0 + bh + 8;
        rect(s, rx - 1, ry0 - 1, rw + 2, g.fy - 4 - ry0 + 2, INK); rect(s, rx, ry0, rw, g.fy - 4 - ry0, shade(p.metal, 0.4));
        for (let y = ry0 + 10; y < g.fy - 4; y += 11) { rect(s, rx, y, rw, 2, shade(p.trim, 0.8)); for (let x = rx + 1; x < rx + rw - 7; x += 8) box3(s, x, y - 7, 6, 6, GOODS[(hash2(x, y, 2) * 6) | 0]); }
      }
      crates(f, X(0.08), B - 2, 4, hex(0x9a6a3a), rnd);
      for (let i = 0; i < 3; i++) { const sx = X(0.85) + i * 9; ell(f, sx, B - 8, 5, 6, INK); ell(f, sx, B - 8, 4, 5, hex(0xc8a868)); put(f, sx, B - 14, hex(0x8a6a3a)); }
      // the trader at the counter, with scales and a terminal
      const cy = g.fy + 6, cx = X(0.5), cw2 = Math.max(70, Math.round((farEnd - far) * 0.4));
      keeper(st, cx, cy + 2, 'trader', K, g.exitSide, 'tap');
      counter(f, cx - (cw2 >> 1), cy, cw2, 16, hex(0x9a6a3a), hex(0x5a3a20));
      const scx = cx - (cw2 >> 1) + 12;
      rect(f, scx, cy - 12, 1, 12, INK);
      st.anim(2, (o, t) => { const tl = Math.round(Math.sin(t * 1.2) * 2); line(o, scx - 7, cy - 11 + tl, scx + 7, cy - 11 - tl, INK); rect(o, scx - 9, cy - 9 + tl, 5, 1, HAZ); rect(o, scx + 5, cy - 9 - tl, 5, 1, HAZ); });
      screen(st, { x: cx + (cw2 >> 1) - 18, y: cy - 12, w: 14, h: 9 }, 'bars', hex(0xf2d36b));
      rect(s, cx + (cw2 >> 1) - 12, cy - 3, 2, 3, INK);
      person(f, X(0.3), B - 4, (st.race + 2) % 9, 5, 'spacer', K, 1);
      { const cx2 = X(0.62), cyy = B - 6; rect(f, cx2 - 16, cyy - 10, 32, 8, INK); rect(f, cx2 - 15, cyy - 9, 30, 6, hex(0x8a6a40)); for (let i = 0; i < 5; i++) box3(f, cx2 - 13 + i * 6, cyy - 15, 4, 4, GOODS[i]); disc(f, cx2 - 10, cyy, 3, INK); disc(f, cx2 + 10, cyy, 3, INK); }
      person(s, X(0.78), g.fy + 10, (st.race + 6) % 9, 8, 'civilian', K - 1 || 1, -1);
      k.sign(s, cx, g.fy - 16, words[0], hex(0xf2d36b), 'market');
      use = { x: cx - (cw2 >> 1), y: cy + 2 - 13 * K, w: cw2, h: 13 * K + 14 };
      useLabel = 'TRADER';
      break;
    }
    case 'contracts': {
      // the mission board: notices, wanted posters, string
      const bx = X(0.02), bw = Math.round((farEnd - far) * 0.56), by = g.ceilY + 8, bh = g.fy - 12 - by;
      k.opening(s, { x: bx, y: by, w: bw, h: bh }, (o, r) => {
        dgrad(o, r.x, r.y, r.w, r.h, hex(0x6a4a2a), hex(0x5a3a20), 2);
        const pins: [number, number][] = [];
        for (let i = 0; i < Math.round(r.w * r.h / 160); i++) {
          const nx = r.x + 4 + ((hash2(i, 1, 7) * (r.w - 16)) | 0), ny = r.y + 6 + ((hash2(i, 2, 7) * (r.h - 18)) | 0), wanted = i % 5 === 0;
          const nw = wanted ? 11 : 8, nh = wanted ? 13 : 9;
          rect(o, nx - 1, ny - 1, nw + 2, nh + 2, INK); rect(o, nx, ny, nw, nh, wanted ? hex(0xe8d8a8) : i & 1 ? WHITE : hex(0xe8e0c0));
          if (wanted) { rect(o, nx + 3, ny + 2, 5, 3, INK); rect(o, nx + 2, ny + 5, 7, 4, INK); rect(o, nx + 1, ny + 10, 9, 1, hex(0xd04a3a)); }
          else for (let l = ny + 2; l < ny + nh - 1; l += 2) rect(o, nx + 1, l, nw - 2 - ((l * 3) % 3), 1, hex(0x5a5a5a));
          put(o, nx + (nw >> 1), ny, hex(0xd04a3a)); pins.push([nx + (nw >> 1), ny]);
        }
        for (let i = 0; i + 1 < pins.length; i += 3) line(o, pins[i][0], pins[i][1], pins[i + 1][0], pins[i + 1][1], hex(0xc03030));
      }, 3, false, true);
      k.sign(s, bx + bw / 2, by - 10 < g.ceilY + 2 ? by + 2 : by - 10, words[2], hex(0xb8ff9a), 'contracts');
      // two mercenaries reading it
      person(s, bx + Math.round(bw * 0.3), g.fy + 14, (st.race + 4) % 9, 3, 'merc', K, 1);
      person(s, bx + Math.round(bw * 0.62), g.fy + 18, (st.race + 7) % 9, 6, 'spacer', K, -1);
      // the agent at a desk with a terminal (or a holo-table)
      const ax = X(0.82), dy = g.fy + 10;
      keeper(st, ax, dy, type === 1 ? 'officer' : 'agent', K, -g.exitSide, st.variant === 2 ? 'point' : 'tap');
      counter(f, ax - 22, dy, 44, 14, shade(p.metal, 1.0), shade(p.metal, 0.55));
      screen(st, { x: ax - 18, y: dy - 13, w: 16, h: 11 }, st.variant === 1 ? 'map' : 'text', hex(0xb8ff9a));
      rect(s, ax - 11, dy - 2, 2, 2, INK);
      if (st.variant !== 0) {
        const hx = X(0.55), hy = Math.round(g.fy + (B - g.fy) * 0.55);
        ell(f, hx, hy, 18, 4, INK); ell(f, hx, hy, 17, 3, p.trim); rect(f, hx - 3, hy + 3, 7, 10, INK);
        st.anim(2, (o, t) => { for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU + t; put(o, Math.round(hx + Math.cos(a) * 9), Math.round(hy - 10 + Math.sin(a * 2) * 3 + Math.sin(a) * 5), hex(0xb8ff9a)); } });
      }
      { const bx2 = X(0.12), by2 = B - 4, sh = Math.round(K * 2.4); rect(f, bx2, by2 - sh - 3, 44, 4, INK); rect(f, bx2 + 1, by2 - sh - 2, 42, 2, hex(0x7a5a3a)); rect(f, bx2 + 3, by2 - sh + 1, 2, sh, INK); rect(f, bx2 + 39, by2 - sh + 1, 2, sh, INK); person(f, bx2 + 14, by2 + 1, (st.race + 5) % 9, 1, 'merc', K, 1, 'side', 'idle', true); }
      passerby(st, B - 2, K);
      use = { x: ax - 24, y: dy - 13 * K, w: 48, h: 13 * K + 14 };
      useLabel = 'AGENT';
      break;
    }
    case 'repair': {
      // the ship up on a lift, filling the bay
      const sw = Math.max(110, Math.round(Math.min(W * 0.6, U * 1.05))), shh = Math.round(sw / 2);
      const keel = Math.round(g.fy + (B - g.fy) * 0.45);
      const ship: Rect = { x: Math.round((W - sw) / 2 + g.exitSide * -W * 0.06), y: keel - Math.round(shh * 0.6), w: sw, h: shh };
      ship.x = Math.max(4, Math.min(W - sw - 4, ship.x));
      st.ship = ship;
      const lx0 = ship.x + Math.round(sw * 0.28), lx1 = ship.x + Math.round(sw * 0.72);
      rect(s, lx0 - 1, keel - 1, lx1 - lx0 + 2, 7, INK); rect(s, lx0, keel, lx1 - lx0, 5, shade(p.metal, 0.9)); for (let x = lx0; x < lx1; x++) if (((x >> 2) & 1)) put(s, x, keel + 4, HAZ);
      for (const sx of [lx0 + 10, lx1 - 30]) { line(s, sx, keel + 6, sx + 20, B, INK); line(s, sx + 20, keel + 6, sx, B, INK); line(s, sx + 1, keel + 6, sx + 21, B, shade(p.metal, 0.8)); }
      glow(s, ship.x + sw / 2, keel + 3, sw * 0.5, 6, INK, 0.6);
      k.beam(s, 0, W, g.ceilY + 8, 4);
      st.anim(1, (o, t) => { const x = Math.round(ship.x + sw * (0.3 + 0.4 * (Math.sin(t * 0.2) + 1) / 2)); rect(o, x - 4, g.ceilY + 12, 9, 4, INK); rect(o, x - 3, g.ceilY + 12, 7, 3, HAZ); rect(o, x, g.ceilY + 16, 1, 10, INK); rect(o, x - 2, g.ceilY + 26, 5, 2, shade(p.metal, 1.2)); }, g.ceilY);
      sparks(st, ship.x + Math.round(sw * 0.3), keel - 6, 12, hex(0xffd070), 2);
      sparks(st, ship.x + Math.round(sw * 0.75), keel - 10, 16, hex(0x9ad8ff), 2);
      const pb0 = X(0.02), pb1 = X(0.98), py0 = g.ceilY + 20, py1 = Math.min(g.fy - 36, py0 + Math.round((g.fy - g.ceilY) * 0.3));
      rect(s, pb0 - 1, py0 - 1, pb1 - pb0 + 2, py1 - py0 + 2, INK); rect(s, pb0, py0, pb1 - pb0, py1 - py0, hex(0x5a6a5a));
      for (let y = py0 + 2; y < py1; y += 3) for (let x = pb0 + 2; x < pb1; x += 3) put(s, x, y, hex(0x3a4a3a));
      for (let x = pb0 + 4; x < pb1 - 8; x += 9) { const kind = (x >> 3) % 3, ty = py0 + 3; if (kind === 0) { rect(s, x + 2, ty, 2, py1 - py0 - 8, hex(0xb0b8c0)); rect(s, x, ty, 6, 3, hex(0xb0b8c0)); } else if (kind === 1) { rect(s, x + 2, ty + 3, 2, py1 - py0 - 10, hex(0xd04a3a)); rect(s, x, ty, 6, 4, hex(0x9098a8)); } else { line(s, x, ty, x + 5, py1 - 4, hex(0x9098a8)); put(s, x, ty, hex(0x9098a8)); } }
      for (let i = 0; i < 4; i++) { const ox = Math.round(W * (0.15 + i * 0.22)), oy = Math.round(g.fy + (B - g.fy) * (0.5 + (i & 1) * 0.3)); ell(s, ox, oy, 8 + i * 2, 2, mix(s.color[oy * W + ox], INK, 0.6)); }
      for (let q = 0; q <= 1; q += 0.01) put(f, Math.round(W * 0.1 + q * W * 0.3), Math.round(B - 6 - Math.sin(q * 9) * 3), hex(0x1a1a22));
      // tool chests on the far wall, an engine on a stand
      for (let i = 0; i < 3; i++) { const tx = X(0.05) + i * 20; if (tx + 16 > farEnd) break; box3(s, tx, g.fy - 30, 16, 26, hex(0xc03a30)); for (let y = g.fy - 26; y < g.fy - 6; y += 5) rect(s, tx + 2, y, 12, 1, shade(hex(0xc03a30), 0.6)); }
      const ex = g.exitSide < 0 ? W - g.sw - 30 : g.sw + 30, ey = g.fy + 20;
      rect(s, ex - 1, ey, 3, 14, INK); rect(s, ex - 10, ey + 13, 21, 2, INK);
      ell(s, ex, ey - 6, 11, 7, INK); ell(s, ex, ey - 6, 10, 6, shade(p.metal, 0.8)); for (let i = -8; i <= 8; i += 3) rect(s, ex + i, ey - 11, 1, 10, shade(p.metal, 0.55)); ell(s, ex + 10, ey - 6, 3, 5, hex(0x3a3a48));
      // the mechanic at the diagnostic rig
      const mx = g.exitSide < 0 ? Math.min(W - g.sw - 20, ship.x + sw + 18) : Math.max(g.sw + 20, ship.x - 18), my = Math.round(g.fy + (B - g.fy) * 0.6);
      const rigx = mx + (g.exitSide < 0 ? -2 : -14);
      box3(s, rigx, my - 22, 16, 20, shade(p.metal, 0.7)); screen(st, { x: rigx + 2, y: my - 20, w: 12, h: 8 }, 'trace', hex(0x6aff8a));
      for (let c = 0; c < 2; c++) for (let q = 0; q <= 1; q += 0.03) put(s, Math.round(rigx + 8 + (ship.x + sw / 2 - rigx - 8) * q), Math.round(my - 10 + (keel - my + 10) * q + Math.sin(q * Math.PI) * (8 + c * 4)), c ? hex(0xd08030) : hex(0x1a1a22));
      keeper(st, mx + (g.exitSide < 0 ? 10 : -10), my, 'mechanic', K, -g.exitSide, 'wrench');
      k.sign(s, X(0.5), g.ceilY + 14, 'REPAIR BAY', hex(0xffa040), 'repair');
      use = { x: Math.min(rigx, mx - 16) - 2, y: my - 13 * K, w: 34, h: 13 * K + 2 };
      useLabel = 'MECHANIC';
      break;
    }
    default: { // shipyard sales office over the slips
      const ww = Math.round((farEnd - far) * 0.7), wx = X(0.15), wy = g.ceilY + 8, wh = g.fy - 14 - wy;
      const hullC = mix(st.p.metal, hex(0x8a92a0), 0.5);
      k.window(s, st.glass, { x: wx, y: wy, w: ww, h: wh }, (o, r) => {
        dgrad(o, r.x, r.y, r.w, r.h, hex(0x07080e), hex(0x1a2030), 3);
        for (let y = r.y + 4; y < r.y + r.h; y += 9) for (let x = r.x; x < r.x + r.w; x += 7) put(o, x + ((y >> 2) & 3), y, shade(p.light, 0.4));
        const cy = r.y + Math.round(r.h * 0.62), L = Math.round(r.w * 0.8), x0 = r.x + Math.round(r.w * 0.1);
        for (let i = 0; i < L; i++) { const t = i / L, hh = Math.round(r.h * 0.18 * (t > 0.75 ? 1 - (t - 0.75) * 3 : 1)), plated = t < 0.5; for (let j = -hh; j <= hh; j++) put(o, x0 + i, cy + j, plated ? (j < 0 ? shade(hullC, 1.2) : shade(hullC, 0.7)) : (i % 6 < 2 ? hullC : hex(0x101018))); put(o, x0 + i, cy - hh - 1, INK); }
        for (let x = x0; x < x0 + L; x += 20) rect(o, x, r.y, 1, cy - r.y - Math.round(r.h * 0.2), shade(p.metal, 0.5));
        rect(o, r.x, r.y + 3, r.w, 2, HAZ);
      }, null, 3);
      sparks(st, wx + Math.round(ww * 0.65), wy + Math.round(wh * 0.55), 14, hex(0xffd070), 0);
      sparks(st, wx + Math.round(ww * 0.4), wy + Math.round(wh * 0.45), 10, hex(0xffd070), 0);
      st.anim(0, (o, t) => { const x = Math.round(wx + 10 + ((t * 5) % (ww - 20))); rect(o, x - 4, wy + 6, 9, 3, HAZ); rect(o, x, wy + 9, 1, 12, INK); rect(o, x - 6, wy + 21, 13, 3, shade(hullC, 0.9)); });
      k.sign(s, wx + ww / 2, wy - 11 < g.ceilY + 2 ? wy + 4 : wy - 11, 'SHIPYARD', hex(0x6ff3ff), 'shipyard');
      // hull models on pedestals, one a flickering hologram
      for (const [i, mx] of [[0, X(0.08)], [1, X(0.92)]] as [number, number][]) {
        const my = Math.round(g.fy + (B - g.fy) * 0.5);
        rect(f, mx - 7, my, 15, B - my, INK); rect(f, mx - 6, my, 13, B - my, shade(p.trim, 0.8)); rect(f, mx - 6, my, 13, 1, shade(p.trim, 1.3));
        if (i === 0) { for (let j = 0; j < 22; j++) { const hh = Math.round(4 * (j > 16 ? 1 - (j - 16) / 6 : 1)); rect(f, mx - 11 + j, my - 8 - hh, 1, hh * 2, j < 2 ? hex(0x5a8ad8) : shade(hullC, 1 + (j % 4 === 0 ? 0.2 : 0))); } }
        else st.anim(2, (o, t) => { if (((t * 7) | 0) % 9 === 0) return; const hl = hex(0x6ff3ff), yy = my - 12; line(o, mx - 12, yy, mx + 8, yy - 4, hl); line(o, mx - 12, yy, mx + 8, yy + 4, hl); line(o, mx + 8, yy - 4, mx + 12, yy, hl); line(o, mx + 8, yy + 4, mx + 12, yy, hl); for (let k2 = 0; k2 < 4; k2++) put(o, mx - 3 + k2 * 3, my - 2, mix(hl, WHITE, 0.5)); });
      }
      // the yard master's desk
      const dx = X(0.55), dy = Math.round(g.fy + (B - g.fy) * 0.4);
      keeper(st, dx, dy, 'yardmaster', K, g.exitSide, 'point');
      counter(f, dx - 30, dy, 60, 14, hex(0x6a4a30), hex(0x3a2418));
      rect(f, dx - 24, dy - 3, 16, 3, hex(0x2a5a9a)); rect(f, dx - 23, dy - 3, 14, 1, hex(0x8fe8ff));
      person(f, X(0.3), B - 3, (st.race + 3) % 9, 2, 'civilian', K, 1);
      use = { x: dx - 31, y: dy - 13 * K, w: 62, h: 13 * K + 14 };
      useLabel = 'YARD MASTER';
      break;
    }
  }
  return { use: band(st, use), exit: band(st, exit), useLabel };
}

export { textWidth };

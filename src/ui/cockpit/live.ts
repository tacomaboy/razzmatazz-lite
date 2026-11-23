/**
 * Per-frame drawing of everything that moves in the interiors: blinking lamps, travelling
 * glows, the live screens (radar, status, speed, target, nav map, schematic, waveforms,
 * wireframe, engine bars, shield ring, hull silhouette) and animated props (stick and
 * hands, throttle, fans, hanging charms, crew heads and arms, a crewman walking by, the
 * holographic table). Nothing here allocates: palettes are cached per race.
 */
import type { FrameBuffer } from '../../render/framebuffer';
import { hex, mix, shade } from '../../render/color';
import { drawText, textWidth } from '../font';
import type { CockpitView } from '../cockpit';
import { BAYER4 } from '../../core/math';
import { RAZZ } from '../scenes/razz';
import { MARGIN, h32, type Built, type Style, type Widget } from './kit';

interface Pal {
  glow: number;
  dim: number;
  trim: number;
  /** Lamp colours on / off for glow, green, red, amber, cyan, white. */
  lampOn: number[];
  lampOff: number[];
  /** Eight-step glow ramps: race glow, trim, and the alarm red. */
  ramp0: number[];
  ramp1: number[];
  rampA: number[];
  glove: number;
  glove2: number;
  body: number;
  skin: number;
  uni: number;
  rim: number;
  dark: number;
  mid: number;
  light: number;
  screen: number;
}

const ALERT = hex(0xff4a3a), CYAN = hex(0x6ff3ff), GREEN = hex(0x58f070), AMBER = hex(0xffb030), WHITE = hex(0xf0f0e0);
const GLOVES: [number, number][] = [
  [0xe8e2d0, 0xf2c14e], [0x2a2a34, 0x8a8aa6], [0xd8cfae, 0x701c26], [0x6a4a2a, 0xc89a4a], [0x3a7a4a, 0x58e8b0],
  [0x9ab8e8, 0xd8ecff], [0x5a4a30, 0xe0743a], [0x30182a, 0xf0d080], [0xe0ecea, 0x5af0d0],
];
const SKIN = [0xe8c8a0, 0xb8c0d0, 0xa8442c, 0xa49a88, 0x5ea878, 0x8ab4f4, 0xa88050, 0xe0b8a0, 0xd0e8e0];
const pals = new Map<number, Pal>();

/** Cached palette for a race. */
function palFor(race: number, st: Style): Pal {
  let p = pals.get(race);
  if (p) return p;
  const glow = hex(st.glow), trim = hex(st.trim), dark = hex(st.ramp[0]);
  const ramp = (c: number) => Array.from({ length: 8 }, (_, i) => mix(mix(dark, c, 0.22), c, i / 7));
  const g = GLOVES[race] ?? GLOVES[0];
  p = {
    glow, dim: shade(glow, 0.45), trim,
    lampOn: [glow, GREEN, ALERT, AMBER, CYAN, WHITE],
    lampOff: [glow, GREEN, ALERT, AMBER, CYAN, WHITE].map((c) => mix(dark, c, 0.2)),
    ramp0: ramp(glow), ramp1: ramp(trim), rampA: ramp(ALERT),
    glove: hex(g[0]), glove2: hex(g[1]), body: mix(hex(st.ramp[0]), 0xff101826, 0.5), skin: hex(SKIN[race] ?? SKIN[0]), uni: mix(hex(st.ramp[1]), hex(0x10141c), 0.4), rim: mix(glow, hex(st.ramp[3]), 0.3),
    dark, mid: hex(st.ramp[1]), light: hex(st.ramp[3]), screen: hex(st.screen),
  };
  pals.set(race, p);
  return p;
}

let OUT = new Uint32Array(0), OW = 0, OH = 0;
/** Draw offset of the layer being drawn (parallax). */
let OX = 0, OY = 0;
/** The near layer, used to hide middle-layer figures that stand behind it (crew behind the side consoles). */
let CLIP: Uint32Array | null = null, CLIPW = 0, CLIPOX = 0, CLIPOY = 0;
const blocked = (x: number, y: number): boolean => CLIP !== null && CLIP[(y - CLIPOY + MARGIN) * CLIPW + (x - CLIPOX + MARGIN)] !== 0;
let FB: FrameBuffer;
let T = 0;
let P: Pal;
let ALARM = false;

const put = (x: number, y: number, c: number): void => {
  x = (x | 0) + OX; y = (y | 0) + OY;
  if (x >= 0 && y >= 0 && x < OW && y < OH && !(CLIP && blocked(x, y))) OUT[y * OW + x] = c;
};
const rect = (x: number, y: number, w: number, h: number, c: number): void => {
  const x1 = Math.min(OW, ((x + w) | 0) + OX), y1 = Math.min(OH, ((y + h) | 0) + OY), x0 = Math.max(0, (x | 0) + OX);
  for (let yy = Math.max(0, (y | 0) + OY); yy < y1; yy++) for (let xx = x0; xx < x1; xx++) if (!(CLIP && blocked(xx, yy))) OUT[yy * OW + xx] = c;
};
/** Small text at the current layer offset. */
const txt = (s: string, x: number, y: number, c: number): void => drawText(FB, s, x + OX, y + OY, c);
const segBar = (x: number, y: number, w: number, f: number, onC: number, offC: number): void => {
  const segs = Math.max(1, Math.floor(w / 3));
  const fill = Math.round(segs * Math.max(0, Math.min(1, f)));
  for (let i = 0; i < segs; i++) rect(x + i * 3, y, 2, 3, i < fill ? onC : offC);
};
/** Integer line. */
const ln = (x0: number, y0: number, x1: number, y1: number, c: number): void => {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let n = 0; n < 400; n++) {
    put(x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
};
/** Thick line made of a few offset lines (good enough for arms and shafts). */
const thick = (x0: number, y0: number, x1: number, y1: number, w: number, c: number): void => {
  for (let k = 0; k < w; k++) ln(x0 + k - (w >> 1), y0, x1 + k - (w >> 1), y1, c);
};
const disc = (cx: number, cy: number, r: number, c: number): void => {
  for (let y = Math.floor(cy - r); y <= Math.ceil(cy + r); y++)
    for (let x = Math.floor(cx - r); x <= Math.ceil(cx + r); x++) if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) put(x, y, c);
};
/** Blend one pixel toward a colour (t in 0..1). */
const tintPx = (x: number, y: number, c: number, t: number): void => {
  x = (x | 0) + OX; y = (y | 0) + OY;
  if (x >= 0 && y >= 0 && x < OW && y < OH) OUT[y * OW + x] = mix(OUT[y * OW + x], c, t);
};

/** Draws all live parts of the frame. */
export function drawLive(fb: FrameBuffer, v: CockpitView, b: Built, st: Style, offX: ArrayLike<number>, offY: ArrayLike<number>): void {
  OUT = fb.color; OW = fb.width; OH = fb.height; FB = fb; T = v.time; OX = 0; OY = 0;
  P = palFor(v.race, st);
  // The pilot in a Helios cockpit is Razz, in the skin tone picked for them.
  if (v.race === 0) P.skin = RAZZ.skin;
  ALARM = v.hull < v.hullMax * 0.3;
  const flash = Math.floor(T * 4) % 2 === 1;
  // Glass tints first (they blend with the view behind), then lamps and glows over the frame.
  const tn = b.tints;
  for (let k = 0; k < tn.length; k++) {
    const t = tn[k], tx = t.x + offX[0], ty = t.y + offY[0], a = t.a, ia = 16 - a;
    if (tx < 0 || ty < 0 || tx >= OW || ty >= OH) continue;
    const ti = ty * OW + tx, c = OUT[ti];
    OUT[ti] = 0xff000000 | ((((c >> 16) & 255) * ia + ((t.c >> 16) & 255) * a) >> 4) << 16 | ((((c >> 8) & 255) * ia + ((t.c >> 8) & 255) * a) >> 4) << 8 | (((c & 255) * ia + (t.c & 255) * a) >> 4);
  }
  const gl = b.glows;
  for (let k = 0; k < gl.length; k++) {
    const g = gl[k];
    const lv = Math.min(7, Math.max(0, Math.floor((0.5 + 0.5 * Math.sin(T * g.sp - g.ph)) ** 1.5 * 7.99)));
    const gx = g.x + offX[g.layer], gy = g.y + offY[g.layer];
    if (gx < 0 || gy < 0 || gx >= OW || gy >= OH) continue;
    OUT[gy * OW + gx] = (g.grp === 1 ? P.ramp1 : g.grp === 2 && ALARM ? P.rampA : P.ramp0)[ALARM && g.grp === 2 && !flash ? Math.max(0, lv - 3) : lv];
  }
  const lm = b.lamps;
  for (let k = 0; k < lm.length; k++) {
    const l = lm[k];
    OX = offX[l.layer]; OY = offY[l.layer];
    let on: boolean, col = l.col;
    if (l.flags & 16) { put(l.x, l.y, 0xff000000); continue; }
    if (l.flags & 8) { on = ALARM && ((T * 2.2 + l.ph) % 1) < 0.5; col = 2; }
    else if (ALARM && (l.flags & 1)) { on = ((T * 2.5 + l.ph) % 1) < 0.55; col = 2; }
    else if (l.flags & 2) on = true;
    else if (l.flags & 4) on = Math.sin(T * 6.283 / l.per + l.ph * 6) > -0.2;
    else on = ((T / l.per + l.ph) % 1) < l.duty;
    const c = on ? P.lampOn[col] : P.lampOff[col];
    if (l.w === 1) put(l.x, l.y, c); else rect(l.x, l.y, l.w, l.w, c);
  }
  for (let k = 0; k < b.widgets.length; k++) {
    const w = b.widgets[k];
    OX = offX[w.layer]; OY = offY[w.layer];
    if (w.kind === 'crew' || w.kind === 'walker' || w.kind === 'table') { CLIP = b.layers[2].px; CLIPW = OW + MARGIN * 2; CLIPOX = offX[2]; CLIPOY = offY[2]; }
    widget(w, v);
    CLIP = null;
  }
  OX = 0; OY = 0;
}

/** Dispatch one widget. */
function widget(s: Widget, v: CockpitView): void {
  switch (s.kind) {
    case 'radar': return radar(s, v);
    case 'status': return status(s, v);
    case 'speed': return speed(s, v);
    case 'target': return target(s, v);
    case 'nav': return nav(s, v);
    case 'data': return data(s);
    case 'hex': return hexScroll(s);
    case 'wave': return wave(s, false);
    case 'comms': return wave(s, true);
    case 'wire': return wire(s, v);
    case 'schem': return schem(s, v);
    case 'engine': return engine(s, v);
    case 'shield': return shieldRing(s, v);
    case 'hull': return hullSil(s, v);
    case 'compass': return compass(s);
    case 'gauge': return gauge(s, v);
    case 'bars': return eqBars(s, v);
    case 'stick': return stick(s, v);
    case 'yoke': return yoke(s, v);
    case 'throttle': return throttle(s, v);
    case 'fan': return fan(s);
    case 'charm': return charm(s, v);
    case 'crew': return crew(s);
    case 'walker': return walker(s);
    case 'table': return table(s, v);
    case 'steam': return steam(s);
    default: return;
  }
}

/** Round radar: ring, range ticks, fading sweep, contacts. */
function radar(s: Widget, v: CockpitView): void {
  const r = Math.min(s.w, s.h) / 2, cx = s.x + s.w / 2, cy = s.y + s.h / 2, dim = ALARM ? mix(P.dim, ALERT, 0.4) : P.dim, glow = P.glow;
  for (let a = 0; a < 32; a++) put(cx + Math.cos((a / 32) * 6.283) * (r - 1), cy + Math.sin((a / 32) * 6.283) * (r - 1), dim);
  for (let t = -r + 2; t < r - 2; t += 2) { put(cx + t, cy, dim); put(cx, cy + t, dim); }
  const sw = T * 2.5;
  for (let k = 3; k >= 0; k--) {
    const ang = sw - k * 0.15, c = k === 0 ? mix(glow, dim, 0.35) : mix(dim, P.dark, k * 0.22);
    for (let t = 0; t < r - 1; t++) put(cx + Math.cos(ang) * t, cy + Math.sin(ang) * t, c);
  }
  for (let i = 0; i < v.blips.length; i++) {
    const bl = v.blips[i];
    const bx = cx + (bl.r / v.range) * (r - 2), by = cy - (bl.f / v.range) * (r - 2);
    if ((bx - cx) ** 2 + (by - cy) ** 2 > (r - 2) ** 2) continue;
    rect(bx - 1, by - 1, 3, 3, bl.c);
    put(bx, by, WHITE);
  }
  put(cx, cy, WHITE);
}

/** Hull / shield / boost bars. */
function status(s: Widget, v: CockpitView): void {
  const w = s.w - 8, lowHull = v.hull < v.hullMax * 0.3;
  const blink = lowHull && Math.floor(T * 4) % 2 === 0;
  const hc = blink ? ALERT : lowHull ? P.dim : P.glow;
  txt('HUL', s.x + 2, s.y + 2, hc);
  segBar(s.x + 16, s.y + 2, w - 14, v.hull / v.hullMax, hc, P.dim);
  if (s.h >= 15) {
    txt('SHD', s.x + 2, s.y + 9, CYAN);
    segBar(s.x + 16, s.y + 9, w - 14, v.shieldMax > 0 ? v.shield / v.shieldMax : 0, CYAN, mix(CYAN, P.dark, 0.6));
  }
  if (s.h >= 22) {
    txt('BST', s.x + 2, s.y + 16, P.glow);
    segBar(s.x + 16, s.y + 16, w - 14, v.boost, P.glow, P.dim);
  }
}

/** Speed read-out and bar. */
function speed(s: Widget, v: CockpitView): void {
  const t = `${Math.round(v.speed)}`;
  txt('SPD', s.x + 2, s.y + 2, P.dim);
  txt(t, s.x + s.w - 2 - textWidth(t), s.y + 2, P.glow);
  if (s.h > 9) {
    const f = v.speed / Math.max(1, v.top);
    const y = s.y + s.h - 3, w = s.w - 4;
    rect(s.x + 2, y + 1, w, 1, P.dim);
    for (let i = 0; i <= 4; i++) put(s.x + 2 + Math.round((w - 1) * i / 4), y + 1, P.dim);
    const nx = s.x + 2 + Math.round((w - 2) * Math.max(0, Math.min(1, f)));
    rect(nx, y, 2, 3, P.glow);
  }
}

/** Target label, distance and hull. */
function target(s: Widget, v: CockpitView): void {
  if (!v.target) {
    if (Math.floor(T * 1.5) % 2) txt('NO LOCK', s.x + 2, s.y + 1, P.dim);
    return;
  }
  const maxChars = Math.max(3, Math.floor((s.w - 4) / 4));
  const lab = v.target.label.length > maxChars ? v.target.label.slice(0, maxChars) : v.target.label;
  txt(lab, s.x + 2, s.y + 1, ALERT);
  if (s.h > 9) {
    const d = `${(v.target.dist / 1000).toFixed(1)}K`;
    txt(d, s.x + s.w - 2 - textWidth(d), s.y + s.h - 6, P.glow);
    segBar(s.x + 2, s.y + s.h - 3, Math.max(4, s.w - 6 - textWidth(d)), v.target.hull, ALERT, mix(ALERT, P.dark, 0.6));
  }
}

/** The sector map image with blips and a blinking pilot mark. */
function nav(s: Widget, v: CockpitView): void {
  if (!v.map) { navFrame(s); return; }
  const m = v.map, k = m.size / s.w;
  for (let yy = 0; yy < s.h; yy++)
    for (let xx = 0; xx < s.w; xx++) {
      const c = m.img[Math.min(m.size - 1, Math.floor(yy * k)) * m.size + Math.min(m.size - 1, Math.floor(xx * k))];
      put(s.x + xx, s.y + yy, mix(c, P.glow, 0.12));
    }
  for (const b2 of m.blips) put(s.x + b2.x / k, s.y + b2.y / k, b2.color);
  navFrame(s);
  const px = s.x + m.px / k, py = s.y + m.py / k;
  if (Math.floor(T * 3) % 2) { put(px, py, P.glow); put(px - 1, py, P.glow); put(px + 1, py, P.glow); put(px, py - 1, P.glow); put(px, py + 1, P.glow); }
}

/** Grid lines, corner brackets and a label over the sector map, so it reads as an instrument. */
function navFrame(s: Widget): void {
  for (let i = 8; i < s.w; i += 8) for (let j = 0; j < s.h; j++) tintPx(s.x + i, s.y + j, P.glow, 0.16);
  for (let j = 8; j < s.h; j += 8) for (let i = 0; i < s.w; i++) tintPx(s.x + i, s.y + j, P.glow, 0.16);
  for (let t = 0; t < 4; t++) {
    for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [s.w - 1, 0, -1, 1], [0, s.h - 1, 1, -1], [s.w - 1, s.h - 1, -1, -1]]) {
      put(s.x + cx + dx * t, s.y + cy, P.glow);
      put(s.x + cx, s.y + cy + dy * t, P.glow);
    }
  }
  if (s.w >= 20) { rect(s.x + 5, s.y + 2, 12, 7, P.screen); txt('NAV', s.x + 6, s.y + 3, P.glow); }
  if (s.w >= 30) txt('SEC', s.x + s.w - 14, s.y + s.h - 7, P.dim);
}

/** Station screens: scrolling telemetry lines. */
function data(s: Widget): void {
  for (let r = 0; r < Math.floor(s.h / 3); r++) {
    const len = Math.floor((Math.sin(r * 1.7 + Math.floor(T * 3 + s.x)) * 0.5 + 0.5) * (s.w - 4));
    rect(s.x + 2, s.y + 1 + r * 3, len, 1, r % 3 === 0 ? P.glow : P.dim);
  }
}

/** Scrolling hex dump drawn as tiny glyph blocks. */
function hexScroll(s: Widget): void {
  const rows = Math.floor((s.h - 1) / 4), cols = Math.floor((s.w - 1) / 6), off = Math.floor(T * 3.5);
  for (let r = 0; r < rows; r++)
    for (let c = 0; c < cols; c++) {
      const n = h32(c + s.x, r + off), m = h32(c + 99 + s.x, r + off), x = s.x + 1 + c * 6, y = s.y + 1 + r * 4 + (r & 1 ? 0 : 0);
      const col = n > 0.9 ? P.glow : P.dim;
      for (let k = 0; k < 2; k++) {
        const bits = Math.floor((k ? m : n) * 4096);
        for (let p = 0; p < 6; p++) if ((bits >> p) & 1) put(x + k * 3 + (p & 1), y + (p >> 1), col);
      }
    }
}

/** Oscilloscope trace; the comms variant is a bursty voice envelope. */
function wave(s: Widget, voice: boolean): void {
  const mid = s.y + (s.h >> 1), amp = (s.h >> 1) - 1;
  for (let x = 0; x < s.w; x += 4) put(s.x + x, mid, P.dim);
  let prev = mid;
  for (let x = 0; x < s.w; x++) {
    const ph = x * 0.45 - T * 5;
    let y: number;
    if (voice) {
      const env = Math.max(0, Math.sin(x * 0.12 - T * 2.2) * 0.8 + Math.sin(x * 0.31 + T * 1.3) * 0.4);
      y = mid + Math.sin(ph * 2.1) * amp * env * (0.6 + 0.4 * Math.sin(x * 1.7 + T * 9));
    } else y = mid + Math.sin(ph) * amp * (0.55 + 0.45 * Math.sin(x * 0.13 + T * 0.9)) + Math.sin(ph * 2.7) * amp * 0.25;
    const yi = Math.round(y);
    ln(s.x + x - 1, prev, s.x + x, yi, P.glow);
    prev = yi;
  }
}

const WV = [0, 0, 1, -0.6, 0, -0.7, 0.6, 0, -0.7, 0, 0.25, -0.5, 0, -0.15, -0.5];
const WE = [0, 1, 0, 2, 0, 3, 0, 4, 1, 2, 1, 3, 2, 3, 1, 4, 2, 4];

/** A small ship wireframe turning slowly. */
function wire(s: Widget, v: CockpitView): void {
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2, sc = Math.min(s.w, s.h) * 0.42, yaw = T * 0.9 + v.speed * 0.002, cs = Math.cos(yaw), sn = Math.sin(yaw);
  const tilt = 0.5;
  const sx: number[] = WSX, sy: number[] = WSY;
  for (let i = 0; i < 5; i++) {
    const x = WV[i * 3], y = WV[i * 3 + 1], z = WV[i * 3 + 2];
    const rx = x * cs + z * sn, rz = -x * sn + z * cs;
    sx[i] = cx + rx * sc;
    sy[i] = cy + (rz * Math.sin(tilt) - y * Math.cos(tilt)) * sc * 0.8;
  }
  for (let e = 0; e < WE.length; e += 2) ln(sx[WE[e]], sy[WE[e]], sx[WE[e + 1]], sy[WE[e + 1]], e < 8 ? P.glow : P.dim);
}
const WSX = [0, 0, 0, 0, 0], WSY = [0, 0, 0, 0, 0];

/** A system schematic: a trunk with branches, signal pulses running along it, a node that reddens with damage. */
function schem(s: Widget, v: CockpitView): void {
  const my = s.y + (s.h >> 1), x1 = s.x + s.w - 2, hullF = v.hull / Math.max(1, v.hullMax);
  ln(s.x + 3, my, x1, my, P.dim);
  const n = 3;
  for (let i = 0; i < n; i++) {
    const bx = s.x + 6 + Math.round(((s.w - 14) * i) / (n - 1)), up = i % 2 === 0, ty = up ? s.y + 2 : s.y + s.h - 3;
    ln(bx, my, bx, ty, P.dim);
    const bad = hullF < 0.3 + i * 0.22 && hullF < 0.85;
    rect(bx - 1, ty - 1, 3, 3, bad ? (Math.floor(T * 3 + i) % 2 ? ALERT : mix(ALERT, P.dark, 0.6)) : P.glow);
  }
  rect(s.x + 1, my - 2, 3, 5, P.glow);
  const pos = (T * 9) % (s.w - 4);
  put(s.x + 3 + pos, my, WHITE);
  put(s.x + 2 + pos, my, P.glow);
}

/** Engine bars follow speed / top. */
function engine(s: Widget, v: CockpitView): void {
  const n = Math.max(3, Math.floor(s.w / 3)), f = Math.max(0, Math.min(1, v.speed / Math.max(1, v.top)));
  for (let i = 0; i < n; i++) {
    const jit = 0.08 * Math.sin(T * (7 + i) + i * 2), hh = Math.max(1, Math.round((s.h - 1) * Math.min(1, Math.max(0.05, f * (0.6 + 0.4 * (i / (n - 1))) + jit))));
    const x = s.x + 1 + i * 3;
    rect(x, s.y + s.h - 1 - (s.h - 1), 2, s.h - 1, P.dark);
    for (let y = 0; y < hh; y++) put(x, s.y + s.h - 1 - y, y > s.h * 0.7 ? AMBER : P.glow), put(x + 1, s.y + s.h - 1 - y, y > s.h * 0.7 ? AMBER : P.glow);
  }
}

/** A shield ring: segments light up with shield / shieldMax. */
function shieldRing(s: Widget, v: CockpitView): void {
  const r = Math.min(s.w, s.h) / 2 - 1, cx = s.x + s.w / 2, cy = s.y + s.h / 2, f = v.shieldMax > 0 ? v.shield / v.shieldMax : 0;
  const n = 20, lit = Math.round(f * n);
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * 6.283, c = i < lit ? CYAN : P.dim;
    put(cx + Math.cos(a) * r, cy + Math.sin(a) * r, c);
    if (r > 5) put(cx + Math.cos(a) * (r - 1), cy + Math.sin(a) * (r - 1), c);
  }
  rect(cx - 1, cy - 2, 2, 4, P.glow);
  put(cx - 2, cy + 1, P.glow); put(cx + 1, cy + 1, P.glow);
}

/** Hull damage silhouette: green to amber to red, with dead patches as it falls. */
function hullSil(s: Widget, v: CockpitView): void {
  const f = Math.max(0, Math.min(1, v.hull / Math.max(1, v.hullMax)));
  const col = f > 0.6 ? GREEN : f > 0.3 ? AMBER : ALERT;
  const cx = s.x + s.w / 2, cy = s.y + s.h / 2;
  for (let y = 0; y < s.h; y++)
    for (let x = 0; x < s.w; x++) {
      const nx = (x + 0.5 - s.w / 2) / (s.w / 2), ny = (y + 0.5 - s.h / 2) / (s.h / 2);
      const body = Math.abs(nx) < 0.24 * (1 - Math.abs(ny) * 0.3) && ny > -0.95 && ny < 0.9;
      const wing = ny > -0.1 && ny < 0.75 && Math.abs(nx) < 0.95 * (ny + 0.15) && Math.abs(nx) > 0.1;
      if (!body && !wing) continue;
      const dead = h32(x + s.x, y + s.y) < (1 - f) * 0.55 && (f < 0.9);
      put(s.x + x, s.y + y, dead ? (f < 0.3 && Math.floor(T * 5 + x) % 3 === 0 ? ALERT : P.dark) : col);
    }
  put(cx, cy - s.h / 2 + 1, WHITE);
}

/** A compass strip with ticks sliding past and the cardinal letters. */
function compass(s: Widget): void {
  const hdg = (T * 4) % 360, ppd = 1.3;
  rect(s.x, s.y + s.h - 2, s.w, 1, P.dim);
  for (let x = 0; x < s.w; x++) {
    const deg = hdg + (x - s.w / 2) / ppd, d = Math.round(deg);
    if (Math.abs(deg - d) * ppd > 0.5) continue;
    const m = ((d % 360) + 360) % 360;
    if (m % 10 === 0) { rect(s.x + x, s.y + s.h - (m % 30 === 0 ? 5 : 3), 1, m % 30 === 0 ? 3 : 1, m % 30 === 0 ? P.glow : P.dim); }
    if (m % 90 === 0 && s.h >= 8) txt('NESW'[m / 90 % 4], s.x + x - 1, s.y, P.glow);
  }
  put(s.x + s.w / 2, s.y + s.h - 1, ALERT);
}

/** A dial needle: a = value source (0 hull, 1 shield, 2 speed, 3 boost, else jitter). */
function gauge(s: Widget, v: CockpitView): void {
  const r = s.w / 2, cx = s.x + r, cy = s.y + s.h / 2;
  let f: number;
  switch (s.a) {
    case 0: f = v.hull / Math.max(1, v.hullMax); break;
    case 1: f = v.shieldMax > 0 ? v.shield / v.shieldMax : 0; break;
    case 2: f = v.speed / Math.max(1, v.top); break;
    case 3: f = v.boost; break;
    default: f = 0.55 + 0.12 * Math.sin(T * 0.7 + s.x) + 0.04 * Math.sin(T * 5.1 + s.y);
  }
  f = Math.max(0, Math.min(1, f));
  const ang = Math.PI * 0.8 + f * Math.PI * 1.4;
  ln(cx, cy, cx + Math.cos(ang) * (r - 0.5), cy + Math.sin(ang) * (r - 0.5), s.b ? hex(0x1a0c10) : ALARM && s.a === 0 ? ALERT : P.glow);
  put(cx, cy, s.b ? hex(0x1a0c10) : WHITE);
}

/** Equaliser-style activity bars. */
function eqBars(s: Widget, v: CockpitView): void {
  const n = Math.floor(s.w / 2);
  for (let i = 0; i < n; i++) {
    const hh = Math.round((0.15 + 0.85 * (0.5 + 0.5 * Math.sin(T * (2 + (i % 5)) + i * 1.9))) * (0.5 + 0.5 * Math.min(1, v.speed / Math.max(1, v.top) + 0.3)) * (s.h - 1));
    for (let y = 0; y < hh; y++) put(s.x + i * 2, s.y + s.h - 1 - y, y > s.h * 0.75 ? AMBER : P.glow);
  }
}

/** Control stick (a = race for glove colours): follows the turn, sways, leans with speed; gloved hands wrapped on it. */
function stick(s: Widget, v: CockpitView): void {
  const g = GLOVES[s.a] ?? GLOVES[0], glove = hex(g[0]), cuff = hex(g[1]);
  const f = Math.min(1, v.speed / Math.max(1, v.top)), turn = v.turn ?? 0;
  const sway = Math.sin(T * 0.9) * 1.2 + Math.sin(T * 2.3 + 1) * 0.5 + turn * 5, lean = f * 2.5;
  const gx = s.x + sway, gy = s.y - lean, bx = s.x, by = s.y + s.h;
  const sleeve = mix(P.dark, P.mid, 0.2);
  thick(bx, by, gx, gy + 5, 3, P.dark);
  ln(bx - 1, by, gx - 1, gy + 5, P.mid);
  // Grip: rounded dark body with ridges, a hat switch and a red trigger button.
  rect(gx - 3, gy, 7, 9, hex(0x15151c));
  rect(gx - 2, gy - 1, 5, 1, hex(0x15151c));
  rect(gx - 3, gy, 1, 9, hex(0x2c2c38));
  for (let y = 3; y < 9; y += 2) rect(gx - 2, gy + y, 5, 1, hex(0x23232e));
  put(gx, gy, hex(0xff4a3a)); put(gx + 1, gy + 1, P.glow); put(gx - 1, gy + 1, P.glow);
  // Forearms come in from the lower corners (well away from the centre, which stays calm) to hands closed around the grip.
  for (const d of [-1, 1]) {
    const hx = gx + d * 5, hy = gy + 6;
    thick(hx + d * 34, by + 6, hx + d * 2, hy + 2, 5, sleeve);
    ln(hx + d * 34, by + 4, hx + d * 2, hy, mix(sleeve, P.rim, 0.35));
    rect(hx + d * 3 - (d > 0 ? 0 : 2), hy + 3, 3, 2, cuff);
    disc(hx, hy, 3.4, glove);
    for (let k = 0; k < 3; k++) put(hx - d * 2, hy - 1 + k * 2, mix(glove, hex(0x000000), 0.35));
    put(hx - d, hy - 2, mix(glove, WHITE, 0.4));
  }
}

/** Yoke: a crossbar on a column; it banks with the turn and the sway; hands on both horns. */
function yoke(s: Widget, v: CockpitView): void {
  const g = GLOVES[s.a] ?? GLOVES[0], glove = hex(g[0]), cuff = hex(g[1]);
  const f = Math.min(1, v.speed / Math.max(1, v.top)), turn = v.turn ?? 0;
  const tilt = Math.sin(T * 0.8) * 1.2 + Math.sin(T * 2.1) * 0.4 + turn * 5, cy = s.y - f * 2;
  const half = s.w / 2, cx = s.x + turn * 2, sleeve = mix(P.dark, P.mid, 0.2);
  thick(s.x, s.y + s.h, cx, cy + 3, 4, P.dark);
  rect(cx - 1, cy + 2, 1, s.h, P.mid);
  ln(cx - half, cy + tilt, cx - half * 0.3, cy + 2, P.dark);
  ln(cx + half, cy - tilt, cx + half * 0.3, cy + 2, P.dark);
  thick(cx - half * 0.3, cy + 2, cx + half * 0.3, cy + 2, 2, P.dark);
  rect(cx - 3, cy + 1, 6, 4, hex(0x15151c));
  put(cx, cy + 1, ALERT);
  for (const d of [-1, 1]) {
    const hx = cx + d * half, hy = cy + d * -tilt;
    rect(hx - 3, hy - 4, 6, 8, hex(0x15151c));
    rect(hx - 3, hy - 4, 1, 8, hex(0x2c2c38));
    disc(hx, hy, 3.6, glove);
    thick(hx + d * 14, hy + 14, hx + d * 2, hy + 3, 5, sleeve);
    rect(hx + d * 3 - (d > 0 ? 0 : 2), hy + 4, 3, 2, cuff);
    put(hx - d, hy - 2, mix(glove, WHITE, 0.4));
  }
}

/** Throttle lever sliding along its receding slot (from the near end (x,y) by (w,h)), with a gloved hand on the knob. */
function throttle(s: Widget, v: CockpitView): void {
  const f = Math.max(0, Math.min(1, v.speed / Math.max(1, v.top) + (v.thrust ?? 0) * 0.12)), g = GLOVES[s.a] ?? GLOVES[0];
  const kx = s.x + s.w * f, ky = s.y + s.h * f, sc = 1 - f * 0.3;
  for (let k = 0; k <= 6; k++) put(s.x + (s.w * k) / 6 - 4, s.y + (s.h * k) / 6, f * 6 >= k ? P.glow : P.dim);
  const kh = Math.round(8 * sc);
  rect(kx - 1, ky - kh, 2, kh, P.dark);
  const kw = Math.max(5, Math.round(7 * sc));
  rect(kx - kw / 2, ky - kh - 3, kw, 4, mix(P.dark, ALERT, 0.55));
  rect(kx - kw / 2, ky - kh - 3, kw, 1, mix(ALERT, WHITE, 0.4));
  disc(kx - 1, ky - kh - 1, 3.4 * sc + 0.6, hex(g[0]));
  rect(kx - 5, ky - kh + 1, 7, 2, hex(g[1]));
  thick(kx - 24, ky + 14, kx - 3, ky - kh + 3, 5, mix(P.dark, P.mid, 0.2));
  put(kx - 2, ky - kh - 3, mix(hex(g[0]), WHITE, 0.45));
}

/** Spinning fan with four blades. */
function fan(s: Widget): void {
  const r = s.w / 2 - 0.5, cx = s.x + s.w / 2, cy = s.y + s.h / 2;
  const a0 = T * (s.a ? 7 : 11);
  for (let k = 0; k < 4; k++) {
    const a = a0 + (k * Math.PI) / 2;
    ln(cx, cy, cx + Math.cos(a) * r, cy + Math.sin(a) * r, s.a ? P.trim : P.light);
    ln(cx, cy, cx + Math.cos(a + 0.5) * r * 0.7, cy + Math.sin(a + 0.5) * r * 0.7, s.a ? mix(P.trim, P.dark, 0.4) : P.mid);
  }
  put(cx, cy, P.dark);
}

/** Hanging charms: a = kind. Swing with time and a little with speed. */
function charm(s: Widget, v: CockpitView): void {
  const f = Math.min(1, v.speed / Math.max(1, v.top));
  const sw = Math.sin(T * 1.4 + s.x * 0.3) * (1.2 + f * 1.2), len = s.h;
  const ex = s.x + sw, ey = s.y + len;
  ln(s.x, s.y, ex, ey, mix(P.dark, P.light, 0.3));
  switch (s.a) {
    case 0: // sun medallion
      disc(ex, ey + 2, 2.6, P.trim); put(ex - 1, ey + 1, WHITE);
      for (let k = 0; k < 8; k++) put(ex + Math.cos(k * 0.785) * 3.8, ey + 2 + Math.sin(k * 0.785) * 3.8, P.trim);
      break;
    case 1: // taped note
      rect(ex - 3, ey, 7, 8, hex(0xe8e4d0)); rect(ex - 1, ey - 1, 3, 2, hex(0xc8b890));
      for (let k = 0; k < 3; k++) rect(ex - 2, ey + 2 + k * 2, 3 + (k & 1), 1, hex(0x6a6a7a));
      break;
    case 2: { // brood token: amber sac, pulsing
      const p = 0.5 + 0.5 * Math.sin(T * 2.2);
      disc(ex, ey + 2, 2 + p * 0.8, mix(hex(0x8a4a10), AMBER, p)); put(ex - 1, ey + 1, hex(0xfff0b0));
      break;
    }
    case 3: // seed pod
      disc(ex, ey + 2, 2.4, hex(0x3a8a58)); put(ex, ey + 1, hex(0x58e8b0)); put(ex + 1, ey + 3, hex(0x1e5a3a));
      break;
    case 4: // crystal shard with a travelling glint
      for (let k = 0; k < 5; k++) rect(ex - (2 - Math.abs(k - 2)), ey + k, 1 + (2 - Math.abs(k - 2)) * 2, 1, k === 2 ? hex(0xd8ecff) : hex(0x6ba0f0));
      if (Math.floor(T * 3) % 4 === 0) put(ex, ey + 1, WHITE);
      break;
    case 5: { // work lamp: bulb, shade, warm halo on whatever is near
      rect(ex - 3, ey - 1, 7, 2, hex(0x2a2a2a));
      const fl = 0.85 + 0.15 * Math.sin(T * 17) * Math.sin(T * 3.3);
      disc(ex, ey + 2, 2, mix(hex(0xffe090), WHITE, 0.3 * fl));
      for (let y = -6; y <= 8; y++) for (let x = -8; x <= 8; x++) {
        const d = Math.hypot(x, y - 2);
        if (d > 3 && d < 8 && BAYER4[(((ey + y) & 3) << 2) | ((ex + x) & 3)] < (1 - d / 8) * 0.4) tintPx(ex + x, ey + y, hex(0xffc060), 0.18 * fl);
      }
      break;
    }
    case 6: // prayer strip: a long red-marked slip
      rect(ex - 1, ey, 3, 9, hex(0xe0d8b8));
      for (let k = 0; k < 3; k++) put(ex, ey + 1 + k * 3, hex(0xb02020));
      break;
    default: disc(ex, ey + 2, 2, P.trim);
  }
}

/** Crew member: arms on the console, torso in uniform with a trim stripe, a head by species with rim light from behind and screen glow ahead. a = index, b = head, w = radius, h = reach. */
function crew(s: Widget): void {
  const idx = s.a, r = s.w, period = 7 + h32(idx, 17) * 5, u = (T + idx * 2.3 + h32(idx, 3) * 9) % period;
  const turn = u < 1.1 ? -1 : u > 3.2 && u < 4.3 ? 1 : 0;
  const x = s.x + turn * (r > 5 ? 2 : 1), y = s.y;
  const uni = mix(P.uni, P.rim, 0.18), hair = mix(P.skin, P.dark, 0.45), torsoY = y + r * 1.4;
  const reachSide = ((T * 0.31 + idx * 0.37) % 1) < 0.3 ? (idx % 2 ? 1 : -1) : 0;
  // Both arms go forward to the console; one lifts to a control now and then.
  for (const d of [-1, 1]) {
    const up = reachSide === d, hy = s.h + (up ? -1 : 3), hx = s.x + d * r * (up ? 0.9 : 1.5);
    thick(s.x + d * r * 1.45, torsoY - r * 0.3, hx, hy + 2, 2, uni);
    ln(s.x + d * r * 1.45, torsoY - r * 0.6, hx, hy + 1, mix(uni, P.rim, 0.5));
    put(hx, hy, P.skin); put(hx + d, hy, mix(P.skin, P.glow, 0.3));
  }
  rect(s.x - r * 1.3, torsoY, r * 2.6, r * 1.9, uni);
  disc(s.x, torsoY, r * 1.6, uni);
  rect(s.x - r * 1.5, torsoY - r * 0.9, r * 0.5, 1, P.trim);
  rect(s.x + r * 1.0, torsoY - r * 0.9, r * 0.5, 1, P.trim);
  const lit = mix(P.rim, uni, 0.3);
  const hy = y - r * 0.2;
  rect(s.x - r * 0.4, torsoY - r * 1.1, r * 0.8, r * 0.8, mix(P.skin, P.dark, 0.3));
  switch (s.b) {
    case 0: disc(x, hy, r, hair); break;
    case 1: disc(x, hy, r, hair); ln(x - r * 0.5, hy - r, x - r * 1.4, hy - r * 2.4, hair); ln(x + r * 0.5, hy - r, x + r * 1.4, hy - r * 2.4, hair); put(x - r * 1.4, hy - r * 2.4, P.rim); put(x + r * 1.4, hy - r * 2.4, P.rim); break;
    case 2: rect(x - r * 1.1, hy - r, r * 2.2, r * 2, hair); break;
    case 3: disc(x, hy, r, hair); for (const t of [-1, 0, 1]) ln(x + t * r * 0.6, hy - r * 0.8, x + t * r * 1.3 + Math.sin(T * 2 + t), hy - r * 2.2, hair); break;
    case 4:
      for (let d = 0; d <= r * 1.3; d++) { rect(x - (r * 1.3 - d), hy - d, (r * 1.3 - d) * 2 + 1, 1, hair); rect(x - (r * 1.3 - d), hy + d * 0.6, (r * 1.3 - d) * 2 + 1, 1, hair); }
      break;
    case 5: disc(x, hy, r, hair); ln(x, hy - r * 1.9, x - r, hy, hair); ln(x, hy - r * 1.9, x + r, hy, hair); break;
    default: disc(x, hy, r * 1.1, hair); rect(x - r * 1.1, hy, r * 2.2, r * 0.8, hair);
  }
  // Rim light from behind along the head and shoulders; a hint of face on the turned side.
  for (let k = 0; k < 9; k++) {
    const a = Math.PI * (1.15 + k * 0.088);
    put(x + Math.cos(a) * (r + 0.5), hy + Math.sin(a) * (r + 0.5), k > 1 && k < 7 ? P.rim : lit);
    put(s.x + Math.cos(a) * r * 1.65, torsoY + Math.sin(a) * r * 1.65, lit);
  }
  if (turn) { put(x + turn * Math.round(r * 0.9), hy, P.skin); put(x + turn * Math.round(r * 0.9), hy + 1, mix(P.skin, P.glow, 0.4)); }
}

/** A crewman crossing behind the console row now and then. */
function walker(s: Widget): void {
  const cyc = 26, u = (T + s.a * 7) % cyc, dur = 9;
  if (u > dur) return;
  const dir = Math.floor((T + s.a * 7) / cyc) % 2 ? -1 : 1, p = u / dur;
  const x = dir > 0 ? s.x + p * s.w : s.x + s.w - p * s.w, y = s.y, h = s.h, bob = Math.abs(Math.sin(u * 5.5)) > 0.7 ? 1 : 0;
  const body = mix(P.body, P.mid, 0.2);
  rect(x - 3, y + 4 + bob, 7, h * 0.5, body);
  disc(x, y + 2 + bob, 2.6, body);
  const ph = Math.sin(u * 5.5);
  rect(x - 3 + (ph > 0 ? 0 : 3), y + 4 + h * 0.5 + bob, 2, h * 0.5 - 4, body);
  rect(x + 1 - (ph > 0 ? 0 : 3), y + 4 + h * 0.5 + bob, 2, h * 0.5 - 4, mix(body, P.dark, 0.4));
  put(x, y + 1 + bob, P.rim);
}

/** Holographic tactical table: grid ellipse, radar contacts and target marker, a turning ship above. */
function table(s: Widget, v: CockpitView): void {
  const cx = s.x + s.w / 2, cy = s.y + s.h - 4, rx = s.w / 2 - 2, ry = Math.max(3, s.h * 0.22);
  const dim = ALARM ? mix(P.dim, ALERT, 0.5) : P.dim;
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++)
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++)
      if (((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1 && !(y >= s.b && Math.abs(x - cx) < s.a)) put(x, y, (x + y) & 1 ? P.dark : mix(P.dark, P.mid, 0.4));
  for (let a = 0; a < 60; a++) { const t = (a / 60) * 6.283; put(cx + Math.cos(t) * rx, cy + Math.sin(t) * ry, a % 2 ? dim : P.glow); }
  for (let a = 0; a < 30; a++) { const t = (a / 30) * 6.283; put(cx + Math.cos(t) * rx * 0.5, cy + Math.sin(t) * ry * 0.5, dim); }
  ln(cx - rx, cy, cx + rx, cy, dim);
  ln(cx, cy - ry, cx, cy + ry, dim);
  // Projection cone: sparse dithered rays from the table up to the hologram.
  const top = s.y + 1;
  for (let k = -3; k <= 3; k += 2) {
    for (let y = top; y < cy; y += 2) {
      const t = (y - top) / Math.max(1, cy - top);
      if (BAYER4[((y & 3) << 2) | ((k + 8) & 3)] < 0.7) tintPx(cx + k * (0.5 + t * 2.4), y, P.glow, 0.28);
    }
  }
  for (let i = 0; i < v.blips.length; i++) {
    const bl = v.blips[i], bx = cx + (bl.r / v.range) * rx, by = cy - (bl.f / v.range) * ry;
    if ((bx - cx) ** 2 / (rx * rx) + (by - cy) ** 2 / (ry * ry) > 1) continue;
    put(bx, by, bl.c); put(bx, by - 1, bl.c);
  }
  if (v.target) {
    const tx = cx + Math.sin(T * 0.4) * rx * 0.4, ty = cy - Math.abs(Math.cos(T * 0.4)) * ry * 0.5;
    rect(tx - 2, ty - 3, 5, 1, ALERT); rect(tx - 2, ty + 2, 5, 1, ALERT); put(tx, ty, ALERT); put(tx, ty - 1, ALERT);
    if (s.w > 70 && v.target.label.length < 11) txt(v.target.label.slice(0, 9), tx + 4, ty - 5, ALERT);
  }
  const wx = s.x + s.w / 2 - 8, wy = s.y + 2;
  const sub: Widget = { layer: s.layer, kind: 'wire', x: wx, y: wy, w: 16, h: Math.max(8, cy - top - 6), a: 0, b: 0 };
  wire(sub, v);
}

/** A wisp of steam rising from a mug or vent. */
function steam(s: Widget): void {
  for (let k = 0; k < 3; k++) {
    const ph = (T * 0.8 + k * 0.33) % 1, y = s.y - ph * s.h, x = s.x + Math.sin(T * 2 + k * 2) * 1.2 + k - 1;
    tintPx(x, y, WHITE, 0.45 * (1 - ph));
  }
}

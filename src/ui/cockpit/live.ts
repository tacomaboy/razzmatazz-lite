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
import { BPM } from '../../audio/music';
import { RAZZ } from '../scenes/razz';
import { MARGIN, h32, type Built, type Style, type Widget } from './kit';
import { FLASH, drawAnn, drawRadar, drawScreen, drawStrip, fitWords, warpRings, LAMP_COL } from './screens';
import { M_OFF, S_BST, S_LOCK, S_MSL, sigCol, sigLevel, sigMode } from './sig';
import { fx, since } from './fx';
import { picture, PIC_H, PIC_W } from './picture';
import { throttleSlot } from './dash';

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

const ALERT = hex(0xff4a3a), CYAN = hex(0x6ff3ff), GREEN = hex(0x58f070), AMBER = hex(0xffb030), WHITE = hex(0xf0f0e0), GOLD = hex(0xf2d36b);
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
    lampOn: [glow, ...LAMP_COL.slice(1)],
    lampOff: [glow, ...LAMP_COL.slice(1)].map((c) => mix(dark, c, 0.2)),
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
/** The beat, WORLD PULSE, this frame's dt, whether this is a bridge, and the style (for the screens). */
let BEAT = 0, PULSE = true, DT = 0, BRIDGE = false, ST: Style;
/** The pilot's left hand: on the throttle (0), on the yoke (1: a hauler's helm), reaching for the throttle and back (its time, s). */
let reachT = -1, lastSet = NaN;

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
  ST = st;
  BEAT = v.beat ?? v.time * (BPM / 60);
  PULSE = v.pulse !== false;
  DT = v.dt ?? 0;
  BRIDGE = v.cls >= 4;
  // The pilot in a Helios cockpit is Razz, in the skin tone picked for them.
  if (v.race === 0) P.skin = RAZZ.skin;
  ALARM = v.hull < v.hullMax * 0.3;
  const flash = Math.floor(T * 4) % 2 === 1;
  // A hauler's helm flies with both hands on the yoke; when the speed asked for changes, the left goes to the throttle a moment.
  const set = v.set ?? NaN;
  if (DT > 0 && v.cls >= 2 && Number.isFinite(set) && Number.isFinite(lastSet) && Math.abs(set - lastSet) > v.top * 0.004) reachT = Math.max(0, Math.min(reachT, 0.2));
  if (reachT >= 0) { reachT += DT; if (reachT > 1.1) reachT = -1; }
  if (DT > 0) lastSet = set;
  // Glass tints first (they blend with the view behind), then lamps and glows over the frame.
  const tn = b.tints;
  for (let k = 0; k < tn.length; k++) {
    const t = tn[k], tx = t.x + offX[0], ty = t.y + offY[0], a = t.a, ia = 16 - a;
    if (tx < 0 || ty < 0 || tx >= OW || ty >= OH) continue;
    const ti = ty * OW + tx, c = OUT[ti];
    OUT[ti] = 0xff000000 | ((((c >> 16) & 255) * ia + ((t.c >> 16) & 255) * a) >> 4) << 16 | ((((c >> 8) & 255) * ia + ((t.c >> 8) & 255) * a) >> 4) << 8 | (((c & 255) * ia + (t.c & 255) * a) >> 4);
  }
  // Glows: most travel or pulse by themselves; some read the ship (Vex sacs the lock, Kaelos facets the
  // shields, Ixara cells the drones).
  const gl = b.glows;
  const lk = v.lock, sf = v.shieldMax > 0 ? Math.max(0, Math.min(1, v.shield / v.shieldMax)) : 0;
  const shHit = !!v.shieldHits && v.shieldHits.n > 0 && v.shieldHits.at[1] < 0.15;
  const swarm = v.special?.state === 'active' ? 2 : v.special?.state === 'ready' ? 1 : 0;
  for (let k = 0; k < gl.length; k++) {
    const g = gl[k];
    let lv = Math.min(7, Math.max(0, Math.floor((0.5 + 0.5 * Math.sin(T * g.sp - g.ph)) ** 1.5 * 7.99)));
    let ramp = g.grp === 1 ? P.ramp1 : g.grp === 2 && ALARM ? P.rampA : P.ramp0;
    if (g.grp === 2 && ALARM && !flash) lv = Math.max(0, lv - 3);
    else if (g.grp === 3) {
      if (lk?.done) { ramp = P.rampA; lv = Math.floor(T * 4) % 2 ? 7 : 5; }
      else lv = lk?.on ? 1 + Math.round(lk.t * 6) : 1;
    } else if (g.grp === 4) lv = shHit ? 7 : (g.ph % 1) < sf ? 4 + (lv >> 2) : 1;
    else if (g.grp === 5) lv = swarm === 2 ? 4 + (lv >> 1) : swarm === 1 ? 3 + (Math.floor(BEAT) % 2) : 1;
    const gx = g.x + offX[g.layer], gy = g.y + offY[g.layer];
    if (gx < 0 || gy < 0 || gx >= OW || gy >= OH) continue;
    OUT[gy * OW + gx] = ramp[Math.min(7, Math.max(0, lv))];
  }
  const lm = b.lamps, sig = v.sig, eighth = PULSE ? Math.floor(BEAT * 2) : 0;
  for (let k = 0; k < lm.length; k++) {
    const l = lm[k];
    OX = offX[l.layer]; OY = offY[l.layer];
    if (l.flags & 16) { put(l.x, l.y, 0xff000000); continue; }
    // A lamp that shows a signal: its colour and rhythm are the signal's (cockpit/sig.ts).
    if (l.sig >= 0 || (l.flags & 9)) {
      const sv = sig ? sig[l.sig >= 0 ? l.sig : 3] : 0;
      const lvl = sigLevel(sv, T, BEAT, PULSE), col = sigCol(sv);
      const c = lvl > 0 ? mix(P.lampOff[col] ?? P.lampOff[0], P.lampOn[col] ?? P.lampOn[0], lvl) : P.lampOff[col] ?? P.lampOff[0];
      if (l.w === 1) put(l.x, l.y, c); else rect(l.x, l.y, l.w, l.w, c);
      continue;
    }
    let on: boolean;
    const col = l.col === 2 ? 3 : l.col;
    if (l.flags & 2) on = true;
    else if (l.flags & 4) on = Math.sin(T * 6.283 / l.per + l.ph * 6) > -0.2;
    else {
      // Texture: one pixel, dim, never red, blinking on eighth notes (held still with WORLD PULSE off).
      const per = Math.max(2, Math.round(l.per * 2));
      on = PULSE ? ((eighth + Math.floor(l.ph * per)) % per) < Math.max(1, Math.round(l.duty * per)) : l.duty > 0.5;
      put(l.x, l.y, on ? mix(P.lampOff[col], P.lampOn[col], 0.5) : P.lampOff[col]);
      continue;
    }
    const c = on ? P.lampOn[col] : P.lampOff[col];
    if (l.w === 1) put(l.x, l.y, c); else rect(l.x, l.y, l.w, l.w, c);
  }
  // The screens stay inside the frame however far the head leans (a hard turn, a hit's flinch): each screen, and the
  // annunciator, slides back in by what it would lose (the speed strip goes with the right screen).
  SLIDE[0] = SLIDE[1] = SLIDE[2] = 0;
  for (let k = 0; k < b.widgets.length; k++) {
    const w = b.widgets[k];
    if (w.kind !== 'left' && w.kind !== 'right' && w.kind !== 'ann') continue;
    const x = w.x + offX[w.layer], s = w.kind === 'left' ? 0 : w.kind === 'right' ? 1 : 2;
    SLIDE[s] = x < EDGE ? EDGE - x : x + w.w > OW - EDGE ? OW - EDGE - x - w.w : 0;
  }
  for (let k = 0; k < b.widgets.length; k++) {
    const w = b.widgets[k];
    OX = offX[w.layer]; OY = offY[w.layer];
    if (w.kind === 'crew' || w.kind === 'walker' || w.kind === 'table') { CLIP = b.layers[2].px; CLIPW = OW + MARGIN * 2; CLIPOX = offX[2]; CLIPOY = offY[2]; }
    widget(w, v);
    CLIP = null;
  }
  OX = 0; OY = 0;
  sparks();
}

/**
 * One widget drawn by itself into `fb` where it says (game/cockpit3d.ts: the gunsight's pipper on a cockpit built in
 * real 3D). Nothing else of the interior is drawn: no lamps, glows or sparks.
 */
export function drawWidgetAt(fb: FrameBuffer, v: CockpitView, s: Widget, st: Style): void {
  OUT = fb.color; OW = fb.width; OH = fb.height; FB = fb; T = v.time; OX = 0; OY = 0;
  P = palFor(v.race, st);
  ST = st;
  BEAT = v.beat ?? v.time * (BPM / 60);
  PULSE = v.pulse !== false;
  DT = v.dt ?? 0;
  BRIDGE = v.cls >= 4;
  ALARM = v.hull < v.hullMax * 0.3;
  SLIDE[0] = SLIDE[1] = SLIDE[2] = 0;
  CLIP = null;
  widget(s, v);
}

/** The hit side's sparks alone (cockpit/fx.ts), over a frame drawn some other way (a cockpit in real 3D). */
export function drawSparks(fb: FrameBuffer): void {
  OUT = fb.color; OW = fb.width; OH = fb.height; OX = 0; OY = 0; CLIP = null;
  sparks();
}
/** How far in from the frame's edge a screen always stays, and how far each screen (left, right) and the annunciator slid in this frame. */
const EDGE = 4, SLIDE = [0, 0, 0];

/** The hit side's sparks (cockpit/fx.ts), over everything: two pixels, a white-hot head, a short trail. */
const SPARK_HOT = hex(0xffe070);
function sparks(): void {
  const sp = fx.sparks;
  for (let i = 0; i < sp.length; i += 5) {
    const life = sp[i + 4];
    if (life <= 0) continue;
    const c = life > 0.5 ? WHITE : life > 0.25 ? SPARK_HOT : AMBER;
    const x = sp[i], y = sp[i + 1], vx = sp[i + 2] * 0.01, vy = sp[i + 3] * 0.01;
    for (let k = 3; k >= 1; k--) put(x - vx * k, y - vy * k, mix(c, 0xff000000, 0.25 + k * 0.15));
    put(x, y, c); put(x + 1, y, c); put(x, y + 1, life > 0.5 ? SPARK_HOT : c);
  }
}

/** A screen slid in off its painted bezel: a frame of its own round the glass, so it still reads as set in the console. */
function slidFrame(s: Widget, dx: number): void {
  const x = s.x + dx, y = s.y;
  rect(x - 2, y - 2, s.w + 4, 1, P.trim); rect(x - 2, y + s.h + 1, s.w + 4, 1, P.trim);
  rect(x - 2, y - 2, 1, s.h + 4, P.trim); rect(x + s.w + 1, y - 2, 1, s.h + 4, P.trim);
  rect(x - 1, y - 1, s.w + 2, 1, P.dark); rect(x - 1, y + s.h, s.w + 2, 1, P.dark);
  rect(x - 1, y - 1, 1, s.h + 2, P.dark); rect(x + s.w, y - 1, 1, s.h + 2, P.dark);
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
    case 'compass': return compass(s, v);
    case 'gauge': return gauge(s, v);
    case 'bars': return eqBars(s, v);
    case 'stick': return stick(s, v);
    case 'yoke': return yoke(s, v);
    case 'throttle': return throttle(s, v);
    case 'fan': return fan(s);
    case 'charm': return charm(s, v);
    case 'crew': return crew(s, v);
    case 'walker': return walker(s);
    case 'table': return table(s, v);
    case 'steam': return steam(s);
    case 'left': case 'right': {
      // A bridge's side consoles are mirrored where its scope is on the right: the TAC screen is then that side's.
      const side = s.kind === 'left' ? 0 : 1;
      if (SLIDE[side]) slidFrame(s, SLIDE[side]);
      return drawScreen(FB, s, v, ST, side, OX + SLIDE[side], OY, BRIDGE);
    }
    case 'strip': return drawStrip(FB, s, v, ST, OX + SLIDE[1], OY);
    case 'ann': return drawAnn(FB, s, v, ST, OX + SLIDE[2], OY);
    case 'sight': return sight(s, v);
    case 'arm': return armBar(s, v);
    case 'route': return route(s, v);
    case 'hold': return hold(s, v);
    case 'holdcam': return holdCam(s, v);
    case 'quad': return quad(s, v);
    case 'role': return role(s, v);
    case 'board': return board(s, v);
    case 'armrest': return armrest(s, v);
    case 'mounts': return mountLamps(s, v);
    default: return;
  }
}

/** Round radar: the scope (cockpit/screens.ts), red-tinged in alarm. */
function radar(s: Widget, v: CockpitView): void {
  const r = Math.min(s.w, s.h) / 2, cx = s.x + s.w / 2 + OX, cy = s.y + s.h / 2 + OY, dim = ALARM ? mix(P.dim, ALERT, 0.4) : P.dim;
  drawRadar(FB, v, cx, cy, r, dim, P.glow, P.dark);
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
  if (!v.map) { navFrame(s); if (v.warp) warpRings(FB, v, s.x + OX, s.y + OY, s.w, s.h, P.glow, P.screen); return; }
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
  // The warp drive: rings closing in as it charges, its bar, MASS LOCK while a hostile holds it.
  if (v.warp) { CLIP = null; warpRings(FB, v, s.x + OX, s.y + OY, s.w, s.h, P.glow, P.screen); }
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

/** A system schematic: a trunk with a branch to each of the engines, shields and weapons, a node red while its system is down (or, with no word on them, as the hull falls). */
const SCHEM_SYS = ['engines', 'shields', 'weapons'];
function schem(s: Widget, v: CockpitView): void {
  const my = s.y + (s.h >> 1), x1 = s.x + s.w - 2, hullF = v.hull / Math.max(1, v.hullMax);
  ln(s.x + 3, my, x1, my, P.dim);
  const n = 3;
  for (let i = 0; i < n; i++) {
    const bx = s.x + 6 + Math.round(((s.w - 14) * i) / (n - 1)), up = i % 2 === 0, ty = up ? s.y + 2 : s.y + s.h - 3;
    ln(bx, my, bx, ty, P.dim);
    const bad = v.down ? v.down.includes(SCHEM_SYS[i]) : hullF < 0.3 + i * 0.22 && hullF < 0.85;
    rect(bx - 1, ty - 1, 3, 3, bad ? (Math.floor(T * 3 + i) % 2 ? ALERT : mix(ALERT, P.dark, 0.6)) : P.glow);
  }
  rect(s.x + 1, my - 2, 3, 5, P.glow);
  const pos = (T * 9) % (s.w - 4);
  put(s.x + 3 + pos, my, WHITE);
  put(s.x + 2 + pos, my, P.glow);
}

/** Engine bars follow the thrust asked for (the speed, with no word on it), the top band gold while the boost burns. */
function engine(s: Widget, v: CockpitView): void {
  const n = Math.max(3, Math.floor(s.w / 3)), f = Math.max(0, Math.min(1, v.thrust !== undefined && v.set !== undefined ? Math.max(Math.abs(v.thrust), v.speed / Math.max(1, v.top) * 0.4) : v.speed / Math.max(1, v.top)));
  const burn = v.sig ? sigMode(v.sig[S_BST]) === 1 : false;
  for (let i = 0; i < n; i++) {
    const jit = 0.08 * Math.sin(T * (7 + i) + i * 2), hh = Math.max(1, Math.round((s.h - 1) * Math.min(1, Math.max(0.05, f * (0.6 + 0.4 * (i / (n - 1))) + jit))));
    const x = s.x + 1 + i * 3;
    rect(x, s.y + s.h - 1 - (s.h - 1), 2, s.h - 1, P.dark);
    for (let y = 0; y < hh; y++) { const c = y > s.h * 0.7 ? (burn ? GOLD : AMBER) : P.glow; put(x, s.y + s.h - 1 - y, c); put(x + 1, s.y + s.h - 1 - y, c); }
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

/** A compass strip with ticks sliding past and the cardinal letters: her heading (an Ossar dash's, read live). */
function compass(s: Widget, v: CockpitView): void {
  const hdg = v.heading !== undefined ? ((((v.heading * 180) / Math.PI) % 360) + 360) % 360 : (T * 4) % 360, ppd = 1.3;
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

/**
 * A dial needle: a = value source (0 hull, 1 shield, 2 speed, 3 boost, 5 the hold's load, 6 its trim, 9 a clock's
 * hands at the mission time, CockpitView.mission, else jitter).
 */
function gauge(s: Widget, v: CockpitView): void {
  const r = s.w / 2, cx = s.x + r, cy = s.y + s.h / 2;
  let f: number;
  if (s.a === 9) {
    // The Dreyne mission clock: minutes and seconds since she left port.
    const mt = v.mission ?? v.time, m = (mt / 60) % 60, sec = mt % 60, hand = hex(0x3a1828);
    ln(cx, cy, cx + Math.sin((m / 60) * 6.283) * (r - 1.6), cy - Math.cos((m / 60) * 6.283) * (r - 1.6), hand);
    put(cx + Math.sin((sec / 60) * 6.283) * (r - 0.8), cy - Math.cos((sec / 60) * 6.283) * (r - 0.8), ALERT);
    put(cx, cy, P.trim);
    return;
  }
  const cg = v.cargo;
  switch (s.a) {
    case 0: f = v.hull / Math.max(1, v.hullMax); break;
    case 1: f = v.shieldMax > 0 ? v.shield / v.shieldMax : 0; break;
    case 2: f = v.speed / Math.max(1, v.top); break;
    case 3: f = v.boost; break;
    case 5: { if (!cg) { f = 0; break; } let u = 0; for (const n of cg.units) u += n; f = u / Math.max(1, cg.cap); break; }
    case 6: f = 0.5 + Math.max(-0.4, Math.min(0.4, (v.turn ?? 0) * 0.3 + (v.thrust ?? 0) * 0.08)); break;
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

// ---- the pilot's hands: one to a control (docs/dashboards.md) ----------------------------------------------------

/** How far the left hand is on its way from the yoke to the throttle (0 on the yoke, 1 there): a hauler's helm only. */
function reach(): number {
  if (reachT < 0) return 0;
  return reachT < 0.2 ? reachT / 0.2 : reachT < 0.8 ? 1 : Math.max(0, 1 - (reachT - 0.8) / 0.3);
}
/** The throttle's lever setting along its slot: the retro gate at the near end while she backs, the boost gate at the far end while it burns. */
function throttleF(v: CockpitView): number {
  const top = Math.max(1, v.top);
  const back = (v.thrust ?? 0) < -0.05, boost = v.sig ? sigMode(v.sig[S_BST]) === 1 : false;
  const cmd = v.set !== undefined ? Math.max(0, Math.min(1, v.set / top)) : Math.max(0, Math.min(1, v.speed / top + (v.thrust ?? 0) * 0.12));
  return back ? 0.03 : boost ? 0.97 : 0.12 + 0.74 * cmd;
}
/** The thumb is on the hat while the lock is cycled or builds, or a launch order stands. */
const thumbOnHat = (v: CockpitView): boolean => (!!v.lock && v.lock.on && !v.lock.done) || since(fx.newT) < 0.4 || !!v.rack?.queued;

/** The ink round a hand and its sleeve, so they stand off any console. */
const HAND_INK = hex(0x07070b);
/** Half a fist's width (px): about 13 px across at 270 high. */
const handW = (): number => Math.max(4, Math.round(OH * 0.023));
/**
 * A gloved fist round a grip at (x, y), the back of the hand toward the eye: an ink outline, the knuckles lit along
 * its top, the fingers in two tones where they wrap round the front (`d`: the side they wrap to, -1 the left for a
 * right hand on a stick), the heel shaded. `index`: the index finger out along the trigger (0), curled in squeezing
 * it (1), or no trigger (-1); `thumb`: up on the hat.
 */
function hand(x: number, y: number, _r: number, glove: number, d: number, index = -1, thumb = false): void {
  x = Math.round(x); y = Math.round(y);
  const hw = handW(), hh = hw - 1;
  const shade = mix(glove, 0xff000000, 0.4), lit = mix(glove, WHITE, 0.5);
  for (let j = -hh; j <= hh; j++) for (let i = -hw; i <= hw; i++) {
    const ai = Math.abs(i), aj = Math.abs(j);
    if ((ai === hw && aj >= hh - 1) || (aj === hh && ai >= hw - 1)) continue;
    const edge = ai === hw || aj === hh || (ai === hw - 1 && aj === hh - 1);
    put(x + i, y + j, edge ? HAND_INK : j === -hh + 1 ? ((i & 1) ? lit : glove) : i * d > 0 ? ((j + hh) % 2 === 0 ? shade : glove) : j >= hh - 2 ? shade : glove);
  }
  // The index finger along the trigger at the front (curled in, it is a dark fold there), the thumb up on the hat.
  if (index === 0) for (let t = 0; t < 3; t++) { put(x + d * (hw + t), y - hh + 3, glove); put(x + d * (hw + t), y - hh + 2, HAND_INK); put(x + d * (hw + t), y - hh + 4, HAND_INK); }
  else if (index === 1) { put(x + d * (hw - 1), y - hh + 3, shade); put(x + d * (hw - 2), y - hh + 3, HAND_INK); }
  if (thumb) { rect(x - d * 2 - 1, y - hh - 3, 4, 4, HAND_INK); rect(x - d * 2, y - hh - 2, 2, 2, lit); }
}
/** A sleeved forearm from (x0, y0) (off the frame's foot) to the wrist (x1, y1): outlined in ink, lit along one edge, the race's cuff at the wrist. */
function forearm(x0: number, y0: number, x1: number, y1: number, cuff: number): void {
  const sleeve = mix(P.uni, P.light, 0.3), w = handW() + 2;
  thick(x0, y0, x1, y1, w + 2, HAND_INK);
  thick(x0, y0, x1, y1, w, sleeve);
  ln(x0 - (w >> 1) + 1, y0, x1 - (w >> 1) + 1, y1, mix(sleeve, WHITE, 0.3));
  // The cuff: the last few pixels before the wrist.
  const dx = x0 - x1, dy = y0 - y1, l = Math.hypot(dx, dy) || 1;
  thick(x1, y1, x1 + (dx / l) * 3, y1 + (dy / l) * 3, w + 2, HAND_INK);
  thick(x1, y1, x1 + (dx / l) * 2, y1 + (dy / l) * 2, w, cuff);
}

/**
 * The stick (a: the race, for its gloves; b: 1 the co-pilot's, which mirrors the pilot's): an 8 x 14 grip that leans
 * with the steer and goes forward with thrust, the right hand closed on it, the index finger squeezing the trigger
 * while the guns fire, the thumb on the hat to cycle the target and send a missile. Under an autopilot the hand
 * rests on the knee.
 */
function stick(s: Widget, v: CockpitView): void {
  const g = GLOVES[s.a] ?? GLOVES[0], glove = hex(g[0]), cuff = hex(g[1]);
  const co = s.b === 1, auto = !!v.auto;
  const steer = Math.max(-1, Math.min(1, v.steer ?? v.turn ?? 0)), thr = Math.max(-1, Math.min(1, v.thrust ?? 0));
  const lean = auto ? 0 : steer * 4 + Math.sin(T * 0.9) * 0.6, fore = auto ? 0 : thr * 2.5;
  const gx = Math.round(s.x + lean), gy = Math.round(s.y - fore), bx = s.x, by = s.y + s.h;
  // The shaft from its boot, and the grip: ridged at the back, the hat on top, the release button.
  thick(bx, by, gx, gy + 12, 3, P.dark);
  ln(bx - 1, by, gx - 1, gy + 12, P.mid);
  const body = hex(0x1c1c24);
  rect(gx - 5, gy, 10, 15, HAND_INK);
  rect(gx - 4, gy + 1, 8, 13, body);
  rect(gx - 3, gy, 6, 1, body);
  rect(gx - 4, gy + 1, 1, 13, hex(0x3a3a48));
  for (let y = 5; y < 13; y += 2) rect(gx - 3, gy + y, 6, 1, hex(0x2a2a36));
  const hat = !co && thumbOnHat(v);
  rect(gx - 1, gy - 1, 2, 2, hat ? mix(P.glow, WHITE, 0.5) : hex(0x60606c));
  put(gx + 2, gy + 1, ALERT);
  if (auto) {
    // (Hands off: the right one rests on the knee.)
    const kx = co ? s.x - 6 : Math.round(OW * 0.7), ky = OH - 7;
    forearm(kx + 26, OH + 10, kx + 4, ky + 3, cuff);
    hand(kx, ky, 0, glove, -1);
    return;
  }
  // The right hand round the grip, the forearm in from the lower right; the index finger along the trigger at the
  // front (squeezing it while the guns fire), the thumb up on the hat while a lock builds or a target changes.
  const hx = gx + 1, hy = gy + 8 + handW() - 5;
  forearm(hx + (co ? 18 : 30), by + 10, hx + 4, hy + 4, cuff);
  hand(hx, hy, 0, glove, -1, !co && !!v.firing ? 1 : 0, hat);
}

/** Yoke: a crossbar on a column; it banks with the steer and comes back with the brake; both hands on its horns (the left off to the throttle while the speed asked for changes). */
function yoke(s: Widget, v: CockpitView): void {
  const g = GLOVES[s.a] ?? GLOVES[0], glove = hex(g[0]), cuff = hex(g[1]);
  const co = s.b === 1, auto = !!v.auto;
  const steer = auto ? 0 : Math.max(-1, Math.min(1, v.steer ?? v.turn ?? 0)), thr = auto ? 0 : Math.max(-1, Math.min(1, v.thrust ?? 0));
  const tilt = Math.sin(T * 0.8) * 0.8 + steer * 5, cy = s.y - thr * 2;
  const half = s.w / 2, cx = s.x + steer * 2;
  thick(s.x, s.y + s.h, cx, cy + 3, 4, P.dark);
  rect(cx - 1, cy + 2, 1, s.h, P.mid);
  ln(cx - half, cy + tilt, cx - half * 0.3, cy + 2, P.dark);
  ln(cx + half, cy - tilt, cx + half * 0.3, cy + 2, P.dark);
  thick(cx - half * 0.3, cy + 2, cx + half * 0.3, cy + 2, 2, P.dark);
  rect(cx - 3, cy + 1, 6, 4, hex(0x15151c));
  put(cx, cy + 1, ALERT);
  const k = co ? 0 : reach();
  for (const d of SIDES) {
    const hx = cx + d * half, hy = cy + d * -tilt;
    rect(hx - 3, hy - 4, 6, 8, hex(0x15151c));
    rect(hx - 3, hy - 4, 1, 8, hex(0x2c2c38));
    if (auto) continue;
    if (d < 0 && k > 0) {
      // (The left hand on its way to the throttle, or there: the throttle draws it once it holds the lever.)
      if (k >= 1) continue;
      throttleAt(v);
      const wx = hx + (THR_AT[0] - hx) * k, wy = hy + (THR_AT[1] - hy) * k - Math.sin(k * Math.PI) * 6;
      forearm(wx - 18, OH + 10, wx - 3, wy + 4, cuff);
      hand(wx, wy, 0, glove, 1);
      continue;
    }
    forearm(hx + d * 18, OH + 10, hx + d * 3, hy + 4, cuff);
    hand(hx, hy, 0, glove, -d);
  }
  if (auto && !co) {
    // (Hands off: both rest on the knees.)
    for (const d of SIDES) { const kx = Math.round(OW * (0.5 + d * 0.2)), ky = OH - 7; forearm(kx + d * 26, OH + 10, kx + d * 4, ky + 3, cuff); hand(kx, ky, 0, glove, -d); }
  }
}

const SIDES = [-1, 1];
/** Where a hauler's throttle is for the left hand (the slot's knob; a freighter's quadrant), into THR_AT. */
const THR_AT = [0, 0];
function throttleAt(v: CockpitView): void {
  if (v.cls === 3) { THR_AT[0] = OW * 0.15 + OW * 0.04; THR_AT[1] = OH * 0.885 - 4; return; }
  const f = throttleF(v), sl = throttleSlot(OW, OH, v.cls), nx = sl[0][0], ny = sl[0][1];
  THR_AT[0] = nx + (sl[1][0] - nx) * f; THR_AT[1] = ny + (sl[1][1] - ny) * f - 9;
}

/** Throttle lever sliding along its receding slot (from the near end (x,y) by (w,h)): the retro gate at its near end, the boost gate at its far end, the left hand on the knob. */
function throttle(s: Widget, v: CockpitView): void {
  const f = throttleF(v), g = GLOVES[s.a] ?? GLOVES[0];
  const kx = s.x + s.w * f, ky = s.y + s.h * f, sc = 1 - f * 0.3;
  for (let k = 0; k <= 6; k++) put(s.x + (s.w * k) / 6 - 4, s.y + (s.h * k) / 6, f * 6 >= k ? P.glow : P.dim);
  // The gates: retro (amber) at the near end, boost (gold) at the far.
  for (let k = 0; k < 2; k++) { const gf = k ? 0.93 : 0.06, c = k ? GOLD : AMBER, gx = s.x + s.w * gf, gy = s.y + s.h * gf; put(gx - 3, gy, c); put(gx - 2, gy, c); put(gx + 2, gy, c); }
  const kh = Math.round(8 * sc);
  rect(kx - 1, ky - kh, 2, kh, P.dark);
  const kw = Math.max(5, Math.round(7 * sc));
  rect(kx - kw / 2, ky - kh - 3, kw, 4, mix(P.dark, ALERT, 0.55));
  rect(kx - kw / 2, ky - kh - 3, kw, 1, mix(ALERT, WHITE, 0.4));
  // The left hand: a light hull's pilot always has it here; a hauler's when it has come over from the yoke.
  if (v.cls >= 2 && (v.cls === 3 || reach() < 1)) return;
  if (v.auto && v.cls < 2) {
    const kx2 = Math.round(OW * 0.3), ky2 = OH - 7;
    forearm(kx2 - 26, OH + 10, kx2 - 4, ky2 + 3, hex(g[1]));
    hand(kx2, ky2, 0, hex(g[0]), 1);
    return;
  }
  // The left hand closed on the knob, the forearm in from the lower left.
  forearm(kx - 26, ky + 18, kx - 4, ky - kh + 3, hex(g[1]));
  hand(kx, ky - kh - 1, 0, hex(g[0]), 1);
}

/** A freighter's quadrant (a: the race): the two throttles at the speed asked for, the two boost levers up while it burns; the left hand on the throttles when it has come over from the yoke. */
function quad(s: Widget, v: CockpitView): void {
  const f = throttleF(v), boost = v.sig ? sigMode(v.sig[S_BST]) === 1 : false;
  const x0 = s.x, y0 = s.y, w = s.w;
  for (let i = 0; i < 4; i++) {
    const lx = x0 + 6 + i * ((w - 12) / 3), ly = y0 + 5 - (i < 2 ? 3 + Math.round(8 * f) : boost ? 11 : 4);
    ln(lx, y0 + 6, lx, ly, mix(P.dark, P.mid, 0.4));
    ln(lx + 1, y0 + 6, lx + 1, ly, mix(P.dark, P.mid, 0.4));
    rect(lx - 2, ly - 3, 5, 4, i < 2 ? mix(P.trim, P.dark, 0.2) : boost ? GOLD : mix(P.light, P.mid, 0.3));
  }
  if (reach() >= 1 && !v.auto) {
    const g = GLOVES[s.a] ?? GLOVES[0], hx = x0 + 6 + (w - 12) / 6, hy = y0 + 2 - Math.round(8 * f);
    forearm(hx - 22, OH + 10, hx - 3, hy + 4, hex(g[1]));
    hand(hx, hy, 0, hex(g[0]), 1);
  }
}

// ---- the fighter's sight, the arm plate, the hauler boards ----------------------------------------------------

/**
 * The fighter's gunsight, live (s: the pipper's centre; w: half the projector strip; h: the strip's row below the
 * pipper; a: the pipper's radius): the ring closes as the lock builds and burns red with the lock held inside the
 * guns' arc. On the projector's face, the beat in four sixteenths (the one now lit), and the missile lamp.
 */
function sight(s: Widget, v: CockpitView): void {
  const lk = v.lock, locked = !!lk?.done, inArc = v.inArc !== false, pr = s.a;
  const r = locked ? pr : lk?.on ? pr + Math.round((1 - lk.t) * 5) : pr + 1;
  const hot = locked && inArc, c = hot ? ALERT : locked ? AMBER : P.glow, a = hot ? 0.85 : 0.55;
  for (let k = 0; k < 28; k++) { const ang = (k / 28) * 6.283; tintPx(s.x + Math.cos(ang) * r, s.y + Math.sin(ang) * r, c, a); }
  for (let d = r + 2; d < r + 5; d++) { tintPx(s.x + d, s.y, c, a); tintPx(s.x - d, s.y, c, a); tintPx(s.x, s.y + d, c, a); }
  tintPx(s.x, s.y, hot ? WHITE : ALERT, 0.8);
  // The projector's face.
  const y = s.y + s.h, x0 = s.x - s.w, cw = Math.max(2, Math.floor((s.w * 2 - 8) / 4));
  const six = Math.floor(v.line ?? BEAT * 4) & 3;
  for (let i = 0; i < 4; i++) rect(x0 + 1 + i * (cw + 1), y, cw, 2, i === six && PULSE ? P.glow : i === 0 ? mix(P.dark, P.glow, 0.45) : mix(P.dark, P.glow, 0.2));
  const ms = v.sig ? v.sig[S_LOCK] : 0, lv = sigLevel(ms, T, BEAT, PULSE);
  rect(s.x + s.w - 4, y, 3, 2, lv > 0 ? mix(P.dark, LAMP_COL[sigCol(ms)] || ALERT, lv) : mix(P.dark, ALERT, 0.15));
}

/**
 * The arm plate's special bar: draining while it is in use, filling as it recharges, green when ready (flashing in on
 * the beat); and beside SPC (a: the rows up to it) the word for it in its colour: RDY, ON, CHG.
 */
function armBar(s: Widget, v: CockpitView): void {
  const sp = v.special;
  if (!sp) return;
  const n = Math.round(s.w * Math.max(0, Math.min(1, sp.frac)));
  const c = sp.state === 'active' ? GOLD : sp.state === 'charge' ? WHITE : sp.state === 'ready' ? (sp.flash > 0 || !PULSE || BEAT % 1 < 0.5 ? GREEN : mix(GREEN, P.dark, 0.4)) : P.glow;
  for (let i = 0; i < s.w; i++) rect(s.x + i, s.y, 1, s.h, i < n ? c : mix(P.dark, P.glow, 0.15));
  if (s.w >= 30) {
    const word = sp.state === 'ready' ? 'RDY' : sp.state === 'active' ? 'ON' : sp.state === 'charge' ? 'CHG' : '';
    if (word) { rect(s.x + 13, s.y + s.a - 1, textWidth(word) + 2, 7, HAND_INK); txt(word, s.x + 14, s.y + s.a, c); }
  }
}

/** The shuttle's ROUTE screen: where the tracked job goes, and the warp fuel as pips. */
function route(s: Widget, v: CockpitView): void {
  const f = v.fuel, dest = v.cargo?.dest ?? '';
  const pips = f ? Math.min(f.max, 12) : 0, pw = pips * 2;
  const room = Math.floor((s.w - pw - 3) / 4);
  // (Where to, in whole words: KESTREL PORT, else KESTREL.; NO ROUTE, else NONE.)
  const ty = s.y + Math.max(0, (s.h - 5) >> 1);
  if (room > 1 && dest) { txt('>', s.x + 1, ty, GREEN); txt(fitWords(dest, room - 1), s.x + 5, ty, GREEN); }
  else if (room > 1) txt(room >= 8 ? 'NO ROUTE' : 'NONE', s.x + 1, ty, P.dim);
  if (f) for (let i = 0; i < pips; i++) rect(s.x + s.w - pw - 1 + i * 2, s.y + 1, 1, Math.max(2, s.h - 2), i < f.n ? (f.n <= 1 ? AMBER : P.glow) : mix(P.dark, P.glow, 0.2));
}

/** The transport's HOLD board: twelve bays lit in turn as the hold fills, each good its own shade (contraband amber). a: columns, b: a bay's width. */
function hold(s: Widget, v: CockpitView): void {
  const c = v.cargo;
  const cols = s.a, cw = s.b, n = cols * 2;
  let used = 0;
  if (c) for (const u of c.units) used += u;
  const lit = c ? Math.round((n * Math.min(c.cap, used)) / Math.max(1, c.cap)) : 0;
  let g = 0, acc = 0;
  for (let i = 0; i < n; i++) {
    const bx = s.x + (i % cols) * cw, by = s.y + Math.floor(i / cols) * 6;
    let col = mix(P.screen, P.glow, 0.12);
    if (c && i < lit) {
      // (Which good fills this bay: walk the hold's goods in order.)
      while (g < c.units.length - 1 && acc + c.units[g] <= (i * c.cap) / n) { acc += c.units[g]; g++; }
      col = g === 4 ? mix(AMBER, P.dark, 0.2) : mix(GREEN, P.dark, 0.25 + 0.06 * (g % 3));
    }
    rect(bx + 1, by + 1, cw - 3, 3, col);
  }
}

/** The camera on the hold: crates stacked as the hold has goods in it, a stack a good, swaying a little as she turns. */
const CRATES = [[0.18, 0.7, 0.26], [0.36, 0.75, 0.22], [0.66, 0.68, 0.24], [0.8, 0.74, 0.2], [0.26, 0.47, 0.17], [0.52, 0.5, 0.15], [0.7, 0.46, 0.14]];
function holdCam(s: Widget, v: CockpitView): void {
  const c = v.cargo;
  if (!c) return;
  const sway = Math.round((v.turn ?? 0) * 1.2);
  let k = 0;
  for (let g = 0; g < c.units.length && k < CRATES.length; g++) {
    if (!c.units[g]) continue;
    const [u, vv, sz] = CRATES[k++];
    const fill = Math.min(1, (c.units[g] / Math.max(1, c.cap)) * 3);
    const cw = s.w * sz * 0.8, ch = s.h * sz * (0.5 + 0.5 * fill);
    const cx = s.x + s.w * u + sway, cy = s.y + s.h * vv;
    const crate = g === 4 ? mix(ALERT, P.screen, 0.45) : mix(AMBER, P.screen, 0.45), edge = mix(AMBER, P.glow, 0.3);
    rect(cx - cw / 2, cy - ch, cw, ch, crate);
    rect(cx - cw / 2, cy - ch, cw, 1, edge);
    ln(cx - cw / 2, cy - ch, cx + cw / 2, cy - 1, mix(crate, P.screen, 0.4));
  }
}

// ---- the bridge -------------------------------------------------------------------------------------------------

/**
 * A bridge station's readout by its role (a): 0 the helm's speed tape, 1 gunnery's reload ring, 2 the shields' bar,
 * 3 the engines' bars, 4 sensors' lock ring, 5 the comm's voice line, 6 the target's picture (ATTACK, FIRE CTL).
 * No words: each is one bar, ring or tape.
 */
function role(s: Widget, v: CockpitView): void {
  const x = s.x, y = s.y, w = s.w, h = s.h, cx = x + w / 2, cy = y + h / 2;
  switch (s.a) {
    case 0: { // the speed tape, ticks running by with her speed, the caret at the speed asked for
      const f = Math.max(0, Math.min(1, v.speed / Math.max(1, v.top))), off = Math.floor((v.time * v.speed * 0.05) % 4);
      for (let j = 0; j < h; j++) if ((j + off) % 4 === 0) rect(x + 1, y + j, 3, 1, P.dim);
      const fy = y + h - 1 - Math.round((h - 1) * f);
      rect(x + 5, fy, w - 6, h - (fy - y), mix(P.dark, P.glow, 0.5));
      if (v.set !== undefined) rect(x + 4, y + h - 1 - Math.round((h - 1) * Math.min(1, v.set / Math.max(1, v.top))), w - 4, 1, WHITE);
      return;
    }
    case 1: { // the batteries' reload, a ring filling
      let sum = 0, n = 0;
      if (v.mounts) for (const m of v.mounts) { sum += Math.min(1, m.reload); n++; }
      const f = n ? sum / n : 1, r = Math.max(2, Math.min(w, h) / 2 - 1);
      for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283; put(cx + Math.sin(a) * r, cy - Math.cos(a) * r, k / 24 < f ? (f >= 1 ? GREEN : P.glow) : P.dim); }
      return;
    }
    case 2: { // the shields, a bar of cells, white as they take a hit
      const f = v.shieldMax > 0 ? Math.max(0, v.shield / v.shieldMax) : 0, hit = !!v.shieldHits && v.shieldHits.n > 0 && v.shieldHits.at[1] < FLASH;
      const n = Math.max(3, Math.floor(w / 3));
      for (let i = 0; i < n; i++) rect(x + i * 3, y + 1, 2, h - 2, i < Math.round(n * Math.min(1, f)) ? (hit ? WHITE : CYAN) : P.dim);
      return;
    }
    case 3: { // the engines: bars with the thrust, gold while the boost burns
      const f = Math.max(0, Math.min(1, Math.abs(v.thrust ?? v.speed / Math.max(1, v.top)))), burn = v.sig ? sigMode(v.sig[S_BST]) === 1 : false;
      const n = Math.max(2, Math.floor(w / 3));
      for (let i = 0; i < n; i++) { const hh = Math.max(1, Math.round((h - 1) * Math.min(1, f * (0.7 + 0.3 * Math.sin(T * (6 + i) + i))))); rect(x + i * 3, y + h - hh, 2, hh, burn ? GOLD : P.glow); }
      return;
    }
    case 4: { // sensors: the lock, a ring closing amber and burning red
      const lk = v.lock, r = Math.max(2, Math.min(w, h) / 2 - 1);
      const f = lk?.done ? 1 : lk?.on ? lk.t : 0, c = lk?.done ? ALERT : AMBER;
      for (let k = 0; k < 24; k++) { const a = (k / 24) * 6.283; put(cx + Math.sin(a) * r, cy - Math.cos(a) * r, k / 24 < f ? c : P.dim); }
      put(cx, cy, v.blips.length ? P.glow : P.dim);
      return;
    }
    case 5: { // the comm: a voice while a line comes in, flat while it is quiet
      const talk = !!v.comm && v.comm.chars < v.comm.text.length;
      let prev = Math.round(cy);
      for (let i = 0; i < w; i++) { const yy = Math.round(cy + (talk ? Math.sin(i * 0.9 + T * 21) * Math.sin(i * 0.2 - T * 4) * (h / 2 - 1) : 0)); ln(x + i - 1, prev, x + i, yy, talk ? P.glow : P.dim); prev = yy; }
      return;
    }
    default: { // the target's picture, small, bracketed while it is locked
      const t = v.target;
      if (!t?.model) { if (Math.floor(T * 1.5) % 2) rect(cx - 1, cy, 3, 1, P.dim); return; }
      const pic = picture(t.model, t.aspect ?? 0, t.roll ?? 0);
      if (pic) {
        const k = Math.max(PIC_W / w, PIC_H / h);
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
          const sx = Math.floor((i - (w - PIC_W / k) / 2) * k), sy = Math.floor((j - (h - PIC_H / k) / 2) * k);
          if (sx < 0 || sy < 0 || sx >= PIC_W || sy >= PIC_H) continue;
          const l = pic.lum[sy * PIC_W + sx];
          if (s.b === 1 && (i + 0.5 - w / 2) ** 2 + (j + 0.5 - h / 2) ** 2 > (Math.min(w, h) / 2) ** 2) continue;
          if (l) put(x + i, y + j, mix(P.dark, P.glow, 0.2 + 0.8 * (l / 255)));
        }
      }
      if (v.lock?.done) for (let q = 0; q < 4; q++) { const px = q & 1 ? x + w - 1 : x, py = q & 2 ? y + h - 1 : y, sx = q & 1 ? -1 : 1, sy = q & 2 ? -1 : 1; put(px, py, ALERT); put(px + sx, py, ALERT); put(px, py + sy, ALERT); }
    }
  }
}

/** A carrier's launch (a 0) and recover (a 1) boards: a lane a fighter of her wing, lit as it stands (b: a lane's height). */
function board(s: Widget, v: CockpitView): void {
  const wg = v.wing, lanes = Math.max(1, Math.floor(s.h / Math.max(1, s.b)));
  for (let i = 0; i < lanes; i++) {
    const y = s.y + i * s.b + 1, h = Math.max(1, s.b - 3);
    let f = 0, c = P.dim;
    if (wg?.down) { f = 1; c = mix(ALERT, P.dark, Math.floor(T * 2) % 2 ? 0.2 : 0.5); }
    else if (wg && i < wg.size) {
      const aloft = i < wg.out;
      if (s.a === 0) { f = aloft ? 1 : wg.cd > 0 ? 0.4 : 1; c = aloft ? CYAN : wg.cd > 0 ? AMBER : GREEN; }
      else { f = aloft ? 0.35 + 0.15 * Math.sin(T * 1.3 + i) : 0; c = mix(CYAN, P.dark, 0.3); }
    }
    rect(s.x + 1, y, Math.round((s.w - 2) * f), h, mix(c, P.dark, 0.25));
  }
}

/** The captain's armrests (a 0 left: the master caution and the speed; a 1 right: a beat strip a battery). */
function armrest(s: Widget, v: CockpitView): void {
  if (s.a === 0) {
    const red = v.sig ? sigMode(v.sig[S_MSL]) !== M_OFF || v.hull < v.hullMax * 0.3 : false;
    rect(s.x, s.y, 2, s.h, red && Math.floor(T * 4) % 2 ? ALERT : mix(P.dark, ALERT, 0.2));
    const f = Math.max(0, Math.min(1, v.speed / Math.max(1, v.top)));
    rect(s.x + 3, s.y + 1, Math.round((s.w - 4) * f), Math.max(1, s.h - 2), P.glow);
    return;
  }
  const six = Math.floor(v.line ?? BEAT * 4) & 3, ms = v.mounts;
  if (!ms) return;
  for (let b = 0, row = 0; b < 4 && row < s.h; b++) {
    let sum = 0, n = 0;
    for (const m of ms) if (m.battery === b) { sum += Math.min(1, m.reload); n++; }
    if (!n) continue;
    const ready = sum / n >= 1, cw = Math.max(1, Math.floor(s.w / 4));
    for (let c = 0; c < 4; c++) rect(s.x + c * cw, s.y + row, cw - 1, 1, c === six && PULSE ? (ready ? GREEN : P.glow) : ready ? mix(P.dark, GREEN, 0.4) : P.dim);
    row++;
  }
}

/** FIRE CTL's lamps: one a mount, green loaded, filling as it reloads, red out of action, a friend's colour where one works it. */
function mountLamps(s: Widget, v: CockpitView): void {
  const ms = v.mounts;
  if (!ms) return;
  const n = Math.min(ms.length, Math.floor(s.w / 4));
  for (let i = 0; i < n; i++) {
    const m = ms[i], c = m.down ? ALERT : m.colour ? m.colour : m.reload >= 1 ? GREEN : AMBER;
    rect(s.x + i * 4, s.y, 2, 2, m.reload >= 1 || m.down ? c : mix(P.dark, c, 0.3 + 0.6 * m.reload));
  }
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

/**
 * Crew member: arms on the console, torso in uniform with a trim stripe, a head by species with rim light from
 * behind and screen glow ahead. a = index, b = head (low four bits) and role + 1 (above: deck.ts; 9 a co-pilot),
 * w = radius, h = reach. They answer the ship: gunnery leans in on a salvo, sensors turn to the lock, a co-pilot
 * turns to the pilot while a call comes in, and everyone lurches from a hit.
 */
function crew(s: Widget, v: CockpitView): void {
  const idx = s.a, r = s.w, period = 7 + h32(idx, 17) * 5, u = (T + idx * 2.3 + h32(idx, 3) * 9) % period;
  const role = (s.b >> 4) - 1, head = s.b & 15;
  let turn = u < 1.1 ? -1 : u > 3.2 && u < 4.3 ? 1 : 0;
  if (role === 4 && (v.lock?.on || v.lock?.done)) turn = 1;
  if (role === 8 && v.comm) turn = -1;
  let salvo = false;
  if (role === 1 && v.mounts) for (const m of v.mounts) if (m.reload < 0.18) { salvo = true; break; }
  const hit = since(fx.hitT) < 0.35 ? (fx.hitB < 0 ? 1 : -1) * Math.round(2 * (1 - since(fx.hitT) / 0.35)) : 0;
  const x = s.x + turn * (r > 5 ? 2 : 1) + hit, y = s.y + (salvo ? 1 : 0) + (hit ? 1 : 0);
  const uni = mix(P.uni, P.rim, 0.18), hair = mix(P.skin, P.dark, 0.45), torsoY = y + r * 1.4;
  const reachSide = salvo ? (idx % 2 ? 1 : -1) : ((T * 0.31 + idx * 0.37) % 1) < 0.3 ? (idx % 2 ? 1 : -1) : 0;
  // Both arms go forward to the console; one lifts to a control now and then.
  for (const d of SIDES) {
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
  switch (head) {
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
  }
  const wx = s.x + s.w / 2 - 8, wy = s.y + 2;
  // The hologram: the target's picture when there is one (cockpit/picture.ts), standing on the table over its middle,
  // big, in the glow's colours with scan lines rolling through it; else a ship turning.
  const t = v.target, pic = t?.model ? picture(t.model, t.aspect ?? 0, t.roll ?? 0) : null;
  if (pic) {
    const w = Math.round(Math.min(48, rx * 0.9)), h = Math.round(Math.max(12, Math.min(w * 0.75, cy - ry * 0.4 - top - 2)));
    const x0 = Math.round(cx - w / 2), y0 = Math.round(cy - ry * 0.4 - h), k = Math.max(PIC_W / w, PIC_H / h);
    const roll = Math.floor(T * 8);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const sx = Math.floor((i - (w - PIC_W / k) / 2) * k), sy = Math.floor((j - (h - PIC_H / k) / 2) * k);
      if (sx < 0 || sy < 0 || sx >= PIC_W || sy >= PIC_H) continue;
      const l = pic.lum[sy * PIC_W + sx];
      if (!l) continue;
      const f = l / 255;
      if (((j + roll) & 3) === 0) tintPx(x0 + i, y0 + j, P.glow, 0.35);
      else put(x0 + i, y0 + j, mix(mix(P.dark, P.glow, 0.35 + 0.55 * f), WHITE, f > 0.8 ? 0.3 : 0));
    }
    // Its foot of light on the table.
    for (let i = -w / 2; i <= w / 2; i += 2) tintPx(cx + i, cy - ry * 0.4 + 1, P.glow, 0.5);
    return;
  }
  TABLE_SUB.layer = s.layer; TABLE_SUB.x = wx; TABLE_SUB.y = wy; TABLE_SUB.h = Math.max(8, cy - top - 6);
  wire(TABLE_SUB, v);
}
const TABLE_SUB: Widget = { layer: 0, kind: 'wire', x: 0, y: 0, w: 16, h: 8, a: 0, b: 0 };

/** A wisp of steam rising from a mug or vent. */
function steam(s: Widget): void {
  for (let k = 0; k < 3; k++) {
    const ph = (T * 0.8 + k * 0.33) % 1, y = s.y - ph * s.h, x = s.x + Math.sin(T * 2 + k * 2) * 1.2 + k - 1;
    tintPx(x, y, WHITE, 0.45 * (1 - ph));
  }
}

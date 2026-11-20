/**
 * First-person interiors: a cockpit for small craft and a bridge for capital ships,
 * different for every race and hull class.
 *
 * The frame is painted once per (race, class, screen size) onto a transparent layer:
 * the whole screen is plated, the windows are cut out of it, the race's materials and
 * details go on top (see `cockpit/`), light and shade are dithered over the lot, and a
 * handful of faint glass effects are recorded for the draw. Small craft get a canopy (a
 * fighter's bubble opens wide; a freighter's flight deck has a three-pane windshield and
 * an overhead panel); capital ships get a panoramic bridge window, a console row with
 * crew at their stations, side consoles and the captain's chair. Each race brings its
 * own motifs: Helios ivory and gold sunbursts, Nadir bare bolted plate and pipes, Vex
 * chitin ribs and amber sacs, Ossar riveted stone with hazard stripes, Thyren vines with
 * glowing veins, Kaelos crystal facets, Morvak patched scrap and dangling cables, Dreyne
 * gilded art-deco on plum velvet, Ixara white honeycomb. Live instruments and animated
 * props are drawn every frame by `cockpit/live.ts`.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex, mix } from '../render/color';
import { Built, Ctx, DepthLayer, Layer, MARGIN, Style, WindowShape, h32 } from './cockpit/kit';
import { chamfer, glassTints, paintBase, scatterDetail, shadeAll } from './cockpit/surface';
import { dashFar, dashGeom, dashLip, dashMid, dashNear } from './cockpit/dash';
import { deckFar, deckGeom, deckMid, deckNear } from './cockpit/deck';
import { haze, nose, pillarFaces } from './cockpit/persp';
import { wallFlair } from './cockpit/races';
import { drawLive } from './cockpit/live';
import { BAYER4 } from '../core/math';

const STYLES: Style[] = [
  { ramp: [0x5a4a34, 0x9a8a68, 0xcfc3a4, 0xf2eadb], trim: 0xf2c14e, glow: 0xffb850, screen: 0x24180a, motif: 'sun', head: 'round' }, // Helios
  { ramp: [0x101018, 0x1e1e28, 0x30303e, 0x4c4c5e], trim: 0x8a8aa6, glow: 0xb8d4f0, screen: 0x080a12, motif: 'slit', head: 'round' }, // Nadir
  { ramp: [0x24080c, 0x461018, 0x701c26, 0xa83434], trim: 0xff8a3a, glow: 0xffb030, screen: 0x180406, motif: 'chitin', head: 'antenna' }, // Vex
  { ramp: [0x34302a, 0x544c42, 0x786c5e, 0x9a8e7e], trim: 0xc89a4a, glow: 0x4ad8e0, screen: 0x08181a, motif: 'rivet', head: 'square' }, // Ossar
  { ramp: [0x1e1028, 0x341e48, 0x52366e, 0x74558e], trim: 0x58e8b0, glow: 0x58e8b0, screen: 0x08180f, motif: 'vine', head: 'tendril' }, // Thyren
  { ramp: [0x142240, 0x23406e, 0x3e64a6, 0x7eaaf4], trim: 0xd8ecff, glow: 0x6ff3ff, screen: 0x061226, motif: 'facet', head: 'diamond' }, // Kaelos
  { ramp: [0x281c12, 0x46301e, 0x664628, 0x886640], trim: 0xe0743a, glow: 0xffb040, screen: 0x120a04, motif: 'patch', head: 'hood' }, // Morvak
  { ramp: [0x200c1a, 0x38182e, 0x582844, 0x7a3a5a], trim: 0xf0d080, glow: 0xf0e2c0, screen: 0x160c16, motif: 'deco', head: 'round' }, // Dreyne
  { ramp: [0x5e6c6c, 0x92a2a2, 0xc4d2d0, 0xecf4f2], trim: 0x5af0d0, glow: 0x5af0d0, screen: 0x08201c, motif: 'hex', head: 'dome' }, // Ixara
];

/** Faint glass tint at the window edge per race. */
const TINT = [0xffd890, 0xbcd8ff, 0xff9060, 0xb8a888, 0x70f0b0, 0x80d0ff, 0xa89060, 0xf0a0c0, 0x90fff0];

const cache = new Map<string, Built>();

/** Pixels of a layer with a replicated margin (so it can shift) and its opaque runs. */
function depthLayer(arr: Uint32Array, W: number, H: number): DepthLayer {
  const FW = W + MARGIN * 2, FH = H + MARGIN * 2;
  const px = new Uint32Array(FW * FH);
  for (let y = 0; y < FH; y++) {
    const sy = Math.min(H - 1, Math.max(0, y - MARGIN));
    for (let x = 0; x < FW; x++) px[y * FW + x] = arr[sy * W + Math.min(W - 1, Math.max(0, x - MARGIN))];
  }
  const runs: number[] = [];
  for (let y = 0; y < FH; y++) {
    let x = 0;
    while (x < FW) {
      if (!px[y * FW + x]) { x++; continue; }
      const x0 = x;
      while (x < FW && px[y * FW + x]) x++;
      runs.push(y, x0, x);
    }
  }
  return { px, runs: Int32Array.from(runs) };
}

/** The painted interior for a race and hull class at this screen size, in three depth layers. */
function build(race: number, cls: number, W: number, H: number): Built {
  const key = `${race}:${cls}:${W}x${H}`;
  const hit = cache.get(key);
  if (hit) return hit;
  const st = STYLES[race] ?? STYLES[0];
  const ctx = new Ctx(st, race, cls, W, H);
  const { L } = ctx;
  const bridge = cls >= 5;

  // FAR: plated walls, the windows cut out, the ship's own bow beyond the glass, roof and sill.
  ctx.cur = 0;
  const plates = paintBase(ctx);
  ctx.win = bridge ? bridgeWindow(st, cls, W, H) : cockpitWindow(st, cls, W, H);
  L.fill(ctx.win.inside, 0);
  const glass = new Uint8Array(W * H);
  for (let i = 0; i < glass.length; i++) glass[i] = L.px[i] ? 0 : 1;
  ctx.dist = chamfer(glass, W, H);
  nose(ctx, bridge ? 0.25 : cls === 0 ? 0.2 : 0.17, bridge ? 0.1 : 0.065, bridge ? 0 : Math.round(dashLip(cls, W, H)(W / 2) - H * 0.052));
  scatterDetail(ctx, plates);
  motifs(L, st, cls, W, H, ctx.R, ctx.TRIM, ctx.win);
  wallFlair(ctx);
  const dg = bridge ? null : dashGeom(ctx);
  const kg = bridge ? deckGeom(ctx) : null;
  if (dg) dashFar(ctx, dg);
  if (kg) deckFar(ctx, kg);
  if (cls === 0) hudRing(ctx);
  const farSnap = L.px.slice();

  // MIDDLE: consoles, binnacle, instruments, crew. NEAR: seat, knees, chair, controls.
  ctx.cur = 1;
  if (dg) dashMid(ctx, dg);
  if (kg) deckMid(ctx, kg);
  const midSnap = L.px.slice();
  ctx.cur = 2;
  if (dg) dashNear(ctx, dg);
  else deckNear(ctx);
  const nearSnap = L.px.slice();

  // Live parts that something later covered are dropped.
  const glows = ctx.glows.filter((g) => L.get(g.x, g.y) === g.c);
  const lamps = ctx.lamps.filter((l) => L.get(l.x, l.y) !== 0);

  // Split into layers: a pixel belongs to the layer that last painted it; each layer keeps what it covered.
  const far = farSnap.slice(), mid = new Uint32Array(W * H), near = new Uint32Array(W * H);
  for (let i = 0; i < mid.length; i++) {
    if (midSnap[i] !== farSnap[i]) mid[i] = midSnap[i];
    if (nearSnap[i] !== midSnap[i]) near[i] = nearSnap[i];
  }
  pillarFaces(ctx, far);
  const hz = hex(0xa0b0c8);
  shadeAll(ctx, far, 1);
  shadeAll(ctx, mid, 1.15);
  shadeAll(ctx, near, 1.4);
  haze(far, 0.14, hz);
  haze(mid, 0.04, hz);
  haze(near, 0.2, hex(0x04050a));

  // Crisp edges: an ink rim where the frame meets the view, a highlight on top edges.
  const arrs = [far, mid, near], flat = new Uint32Array(W * H), owner = new Uint8Array(W * H);
  for (let i = 0; i < flat.length; i++) {
    const o = near[i] ? 2 : mid[i] ? 1 : 0;
    owner[i] = o;
    flat[i] = arrs[o][i];
  }
  const hi = mix(ctx.R[3], ctx.TRIM, 0.25);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!flat[i]) continue;
      const up = y > 0 ? flat[i - W] : 1, dn = y < H - 1 ? flat[i + W] : 1;
      const lf = x > 0 ? flat[i - 1] : 1, rt = x < W - 1 ? flat[i + 1] : 1;
      if (!up || !dn || !lf || !rt) arrs[owner[i]][i] = ctx.INK;
      else if (y > 1 && !flat[i - 2 * W]) arrs[owner[i]][i] = hi;
    }
  for (let i = 0; i < flat.length; i++) flat[i] = arrs[owner[i]][i];

  // Glass: edge tint, glare streak, hairlines (old races), frost (Nadir).
  glassTints(ctx, hex(TINT[race] ?? TINT[0]), st.motif === 'patch' ? 1 : st.motif === 'rivet' ? 0.7 : 0, st.motif === 'slit');

  const built: Built = {
    px: flat, layers: arrs.map((a) => depthLayer(a, W, H)), widgets: ctx.widgets, lamps, glows, tints: ctx.tints,
  };
  cache.set(key, built);
  return built;
}

/** A thin sight ring and tick marks floating in the canopy (blended, not opaque). */
function hudRing(ctx: Ctx): void {
  const { W, H, GLOW } = ctx;
  const cx = Math.round(W / 2), cy = Math.round(H * 0.36), r = Math.round(H * 0.095);
  const put = (x: number, y: number, a: number) => {
    x = Math.round(x); y = Math.round(y);
    if (x >= 0 && y >= 0 && x < W && y < H && !ctx.L.px[y * W + x]) ctx.tint(x, y, GLOW, a);
  };
  for (let k = 0; k < 72; k++) { const a = (k / 72) * 6.283; put(cx + Math.cos(a) * r, cy + Math.sin(a) * r, k % 6 < 4 ? 8 : 4); }
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let t = r + 2; t < r + 6; t++) put(cx + dx * t, cy + dy * t, 8);
  put(cx, cy, 11); put(cx - 1, cy, 8); put(cx + 1, cy, 8); put(cx, cy - 1, 8); put(cx, cy + 1, 8);
}

/** Canopy: A-pillars converging toward the roof, optional side glass and mullions. */
function cockpitWindow(st: Style, cls: number, W: number, H: number): WindowShape {
  // fighter, shuttle, transport, freighter, frigate
  const roofV = [-0.2, 0.08, 0.1, 0.13, 0.1][cls];
  const pb = [0.13, 0.1, 0.07, 0.05, 0.08][cls]; // pillar foot (u)
  const pt = [0.36, 0.28, 0.22, 0.16, 0.24][cls]; // pillar head (u)
  const pw = ([0.012, 0.022, 0.03, 0.036, 0.028][cls] * (st.motif === 'slit' ? 1.8 : st.motif === 'rivet' ? 1.4 : 1)) * W;
  const mullions = [[], [], [0.5], [0.38, 0.62], [0.36, 0.64]][cls];
  const side = [true, true, true, false, true][cls];
  const dashC = [0.71, 0.7, 0.69, 0.67, 0.68][cls], dashS = dashC - 0.09;
  const dashV = (u: number) => dashC + (dashS - dashC) * ((u - 0.5) * 2) ** 2;
  const roofY = (u: number) => (roofV + 0.06 * ((u - 0.5) * 2) ** 2) * H;
  const asym = st.motif === 'chitin' ? 1.6 : 1;
  const pillarX = (side: -1 | 1, y: number) => {
    const t = Math.max(0, Math.min(1, (dashS * H - y) / Math.max(1, dashS * H - roofV * H)));
    const u = pb + (pt - pb) * t;
    return (side < 0 ? u : 1 - u) * W;
  };
  const inside = (x: number, y: number): boolean => {
    const u = x / W;
    if (y >= (dashV(u) - 0.012) * H) return false;
    if (y <= roofY(u)) return false;
    const lx = pillarX(-1, y), rx = pillarX(1, y);
    const lw = pw * asym, rw = pw;
    if (Math.abs(x - lx) < lw || Math.abs(x - rx) < rw) return false;
    if (x < lx || x > rx) {
      // Side glass, framed against the cockpit wall.
      if (!side) return false;
      const edge = 0.025 * W;
      if (x < edge || x > W - edge) return false;
      return y > roofY(u) + 0.08 * H && y < (dashV(u) - 0.05) * H;
    }
    for (const m of mullions) if (Math.abs(u - m) * W < pw * 0.6) return false;
    // A fighter's bubble canopy has a thin bow across it.
    if (cls === 0 && Math.abs(y - (0.04 + 0.22 * ((u - 0.5) * 2) ** 2) * H) < 1.2) return false;
    return true;
  };
  const struts = [pb * W, dashS * H, pt * W, roofV * H, (1 - pb) * W, dashS * H, (1 - pt) * W, roofV * H];
  return { inside, sill: dashC * H, struts, roof: Math.max(0, roofV * H) };
}

/** Bridge: a panoramic window of N panes under the ceiling, shaped by the race. */
function bridgeWindow(st: Style, cls: number, W: number, H: number): WindowShape {
  const k = cls - 5; // destroyer .. dreadnought
  const panes = [3, 4, 5, 5, 6][k];
  const ceil = [0.12, 0.11, 0.1, 0.1, 0.08][k] * H;
  const sill = [0.55, 0.56, 0.58, 0.57, 0.6][k] * H;
  const u0 = 0.05 * W, u1 = 0.95 * W;
  const mull = (st.motif === 'slit' ? 0.045 : st.motif === 'rivet' ? 0.022 : 0.014) * W;
  const archH = 0.07 * H;
  const span = (u1 - u0) / panes;
  const inside = (x: number, y: number): boolean => {
    if (x < u0 || x >= u1 || y >= sill || y <= ceil) return false;
    const i = Math.min(panes - 1, Math.floor((x - u0) / span));
    const a = u0 + i * span + mull / 2, b = u0 + (i + 1) * span - mull / 2;
    if (x < a || x > b) return false;
    const xm = ((x - a) / (b - a)) * 2 - 1; // -1..1 across the pane
    let top = ceil;
    switch (st.motif) {
      case 'sun': case 'deco': top += archH * (1 - Math.sqrt(Math.max(0, 1 - xm * xm))); break; // round arches
      case 'chitin': top += archH * Math.abs(xm); break; // pointed
      case 'facet': case 'hex': top += archH * Math.max(0, (Math.abs(xm) - 0.55) / 0.45); break; // chamfered
      case 'vine': top += archH * 0.8 * xm * xm; break; // soft, organic
      default: break;
    }
    if (st.motif === 'hex' || st.motif === 'facet') {
      // Chamfered bottoms too.
      if (y > sill - archH * Math.max(0, (Math.abs(xm) - 0.55) / 0.45)) return false;
    }
    return y > top;
  };
  const struts: number[] = [];
  for (let i = 1; i < panes; i++) {
    const x = u0 + i * span;
    struts.push(x, ceil, x, sill);
  }
  return { inside, sill, struts, roof: ceil };
}


/** Race details on the structure. */
function motifs(L: Layer, st: Style, cls: number, W: number, H: number, R: number[], TRIM: number, win: WindowShape): void {
  const bridge = cls >= 5;
  const solid = (x: number, y: number) => L.get(x, y) !== 0;
  const cx = W / 2;
  switch (st.motif) {
    case 'sun': {
      // A gold sunburst crowning the window, and gold beading along the struts.
      const sy = Math.max(6, win.roof - (bridge ? 2 : 1));
      const r = bridge ? H * 0.06 : H * 0.045;
      for (let a = 0; a < 13; a++) {
        const ang = Math.PI + (a / 12) * Math.PI;
        L.line(cx + Math.cos(ang) * r * 0.6, sy + Math.sin(ang) * r * 0.6, cx + Math.cos(ang) * r * 1.6, sy + Math.sin(ang) * r * 1.6, a % 2 ? 1.2 : 2, TRIM);
      }
      L.disc(cx, sy, r * 0.55, (_x, y) => (y < sy - r * 0.2 ? hex(0xfff0b0) : TRIM));
      for (let i = 0; i < win.struts.length; i += 4) L.line(win.struts[i], win.struts[i + 1], win.struts[i + 2], win.struts[i + 3], 1, (x, y) => (solid(x, y) ? TRIM : 0));
      break;
    }
    case 'slit': {
      // Bare dark metal; only thin pale edge lights.
      for (let i = 0; i < win.struts.length; i += 4) L.line(win.struts[i], win.struts[i + 1], win.struts[i + 2], win.struts[i + 3], 1, (x, y) => (solid(x, y) && (y & 3) === 0 ? hex(st.glow) : solid(x, y) ? R[0] : 0));
      break;
    }
    case 'chitin': {
      // Curved rib bands over the walls and ceiling, darker between.
      L.fill((x, y) => solid(x, y) && Math.floor((Math.hypot(x - cx, (y - H * 1.4) * 1.3) / (H * 0.05))) % 2 === 0, (x, y) => mix(L.get(x, y), R[0], 0.45));
      // Spikes reaching up from the console corners.
      for (const s of [-1, 1]) {
        const bx = cx + s * W * 0.43, by = (bridge ? win.sill : H * 0.62) + 4;
        for (let k = 0; k < 3; k++) L.line(bx + s * k * 6, by, bx + s * (k * 6 - 4), by - H * (0.08 - k * 0.02), 3 - k * 0.6, R[3]);
      }
      break;
    }
    case 'rivet': {
      // Rivets along every edge of the structure.
      for (let y = 2; y < H; y += 6)
        for (let x = 2; x < W; x += 6) {
          if (!solid(x, y)) continue;
          const nearEdge = !solid(x - 4, y) || !solid(x + 4, y) || !solid(x, y - 4) || !solid(x, y + 4);
          if (nearEdge) { L.set(x, y, R[3]); L.set(x + 1, y + 1, R[0]); }
        }
      break;
    }
    case 'vine': {
      // Vines with leaves creeping over the frame, veins glowing in them.
      for (let v = 0; v < 6; v++) {
        let x = (v + 0.5) * (W / 6), y = 0;
        for (let s = 0; s < 70; s++) {
          const nx = x + Math.sin(s * 0.35 + v * 1.7) * 2.2, ny = y + 2;
          if (solid(nx | 0, ny | 0)) {
            L.line(x, y, nx, ny, 2, R[3]);
            if (s % 3 === 0) L.set(nx, ny, TRIM);
            if (s % 9 === 4) L.disc(nx + (s % 2 ? 3 : -3), ny, 2, mix(R[2], TRIM, 0.4));
          }
          x = nx; y = ny;
        }
      }
      break;
    }
    case 'facet': {
      // Crystal: the structure broken into triangular facets, each lit its own way.
      L.fill(solid, (x, y) => {
        const gx = Math.floor(x / 14), gy = Math.floor(y / 12);
        const upper = (x % 14) / 14 + (y % 12) / 12 < 1;
        const t = h32(gx * 2 + (upper ? 1 : 0), gy);
        const c = L.get(x, y);
        return t > 0.7 ? mix(c, R[3], 0.45) : t < 0.25 ? mix(c, R[0], 0.4) : c;
      });
      for (let i = 0; i < win.struts.length; i += 4) L.line(win.struts[i], win.struts[i + 1], win.struts[i + 2], win.struts[i + 3], 1, (x, y) => (solid(x, y) ? hex(st.glow) : 0));
      break;
    }
    case 'patch': {
      // Mismatched patch plates with bolts, and cables sagging across the top of the view.
      for (let k = 0; k < 26; k++) {
        const px = h32(k, 7) * W, py = h32(k, 11) * H, pw = 10 + h32(k, 13) * 22, ph = 6 + h32(k, 17) * 14;
        const tone = [R[2], mix(R[1], hex(0x4a5a3c), 0.3), mix(R[2], hex(st.trim), 0.25)][k % 3];
        L.rect(px, py, px + pw, py + ph, (x, y) => (solid(x, y) ? (x === Math.round(px) || y === Math.round(py) ? R[0] : tone) : 0));
        for (const [bx, by] of [[px + 1, py + 1], [px + pw - 2, py + 1], [px + 1, py + ph - 2], [px + pw - 2, py + ph - 2]]) if (solid(bx | 0, by | 0)) L.set(bx, by, R[3]);
      }
      for (let k = 0; k < 2; k++) {
        const xa = W * (0.18 + k * 0.5), xb = W * (0.34 + k * 0.48), top = Math.max(1, win.roof + 1);
        for (let s = 0; s <= 40; s++) {
          const t = s / 40, x = xa + (xb - xa) * t, y = top + Math.sin(t * Math.PI) * H * 0.07;
          L.set(x, y, R[0]);
          L.set(x, y + 1, hex(0x14100c));
        }
      }
      break;
    }
    case 'deco': {
      // Gilded fluting on the struts and stepped gold bands under the ceiling.
      for (let i = 0; i < win.struts.length; i += 4) {
        for (const off of [-2, 0, 2]) L.line(win.struts[i] + off, win.struts[i + 1], win.struts[i + 2] + off, win.struts[i + 3], 0.8, (x, y) => (solid(x, y) ? TRIM : 0));
      }
      const ry = Math.max(3, win.roof - 3);
      for (let s = 0; s < 3; s++) L.rect(cx - W * (0.1 + s * 0.08), ry - s * 2, cx + W * (0.1 + s * 0.08), ry - s * 2 + 1, (x, y) => (solid(x, y) ? TRIM : 0));
      break;
    }
    case 'hex': {
      // Honeycomb over the structure, some cells glowing.
      const r = 6;
      L.fill(solid, (x, y) => {
        const qy = y / (r * 1.5), row = Math.floor(qy);
        const qx = x / (r * 1.732) - (row & 1) * 0.5, col = Math.floor(qx);
        const fx = qx - col - 0.5, fy = qy - row - 0.5;
        const edge = Math.abs(fx) > 0.44 || Math.abs(fy) > 0.4;
        const c = L.get(x, y);
        if (edge) return mix(c, R[0], 0.35);
        return h32(col, row) > 0.93 ? mix(c, hex(st.glow), 0.6) : c;
      });
      break;
    }
  }
}


export interface CockpitView {
  race: number;
  cls: number;
  speed: number;
  top: number;
  hull: number;
  hullMax: number;
  shield: number;
  shieldMax: number;
  boost: number;
  time: number;
  target: { label: string; dist: number; hull: number; shield: number } | null;
  /** Nearby contacts in the ship's frame: r = metres to starboard, f = metres ahead. */
  blips: { r: number; f: number; c: number }[];
  /** Radar range (world units). */
  range: number;
  /** The sector map for the nav screen (the HUD minimap's image, blips and pilot). */
  map: { img: Uint32Array; size: number; px: number; py: number; blips: { x: number; y: number; color: number }[] } | null;
  /** Current turning rate, -1..1 (positive = turning right). Drives the parallax between depth layers and the stick. */
  turn?: number;
  /** Current thrust, -1..1. Nudges the throttle and settles the near layers back under hard thrust. */
  thrust?: number;
  /** Bank angle in radians. The whole interior sways a pixel or two with it. */
  roll?: number;
}

const OFF_X = new Int32Array(3), OFF_Y = new Int32Array(3);

/**
 * Draw the interior over the finished frame. `alpha` (0..1) fades it in with an
 * ordered dither as the camera settles into the seat. The three depth layers are
 * composited with small integer offsets so the far frame, the consoles and the near
 * seat and controls shift against each other (parallax).
 */
export function drawCockpit(fb: FrameBuffer, v: CockpitView, alpha: number): void {
  if (alpha <= 0) return;
  const W = fb.width, H = fb.height, out = fb.color;
  const b = build(v.race, v.cls, W, H);
  if (alpha < 1) {
    const px = b.px;
    for (let y = 0; y < H; y++) {
      const row = (y & 3) << 2;
      for (let x = 0, i = y * W; x < W; x++, i++) if (px[i] && BAYER4[row | (x & 3)] < alpha) out[i] = px[i];
    }
    return; // instruments come on once the frame is solid
  }
  const turn = Math.max(-1, Math.min(1, v.turn ?? 0)), thrust = Math.max(-1, Math.min(1, v.thrust ?? 0)), roll = Math.max(-0.4, Math.min(0.4, v.roll ?? 0));
  const breath = Math.sin(v.time * 0.6) > 0.4 ? 1 : 0;
  OFF_X[0] = Math.round(-turn * 1.5 + roll * 1.5); OFF_Y[0] = 0;
  OFF_X[1] = Math.round(turn * 0.7 + roll * 3); OFF_Y[1] = Math.round(thrust * 0.5);
  OFF_X[2] = Math.round(turn * 2.5 + roll * 4.5); OFF_Y[2] = Math.round(thrust * 1.2 + breath);
  const FW = W + MARGIN * 2;
  for (let l = 0; l < 3; l++) {
    const px = b.layers[l].px, runs = b.layers[l].runs, ox = OFF_X[l], oy = OFF_Y[l];
    for (let r = 0; r < runs.length; r += 3) {
      const y = runs[r] - MARGIN + oy;
      if (y < 0 || y >= H) continue;
      const d0 = Math.max(0, runs[r + 1] - MARGIN + ox), d1 = Math.min(W, runs[r + 2] - MARGIN + ox);
      for (let x = d0, src = runs[r] * FW + (d0 - ox + MARGIN), dst = y * W + d0; x < d1; x++) out[dst++] = px[src++];
    }
  }
  drawLive(fb, v, b, STYLES[v.race] ?? STYLES[0], OFF_X, OFF_Y);
}

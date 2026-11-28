/**
 * What makes each hull's cockpit or bridge its own (docs/views-3d.md, Per-hull), in the race's materials:
 * the fighter's gunsight and master-arm panel; the shuttle's co-pilot beside the pilot; the transport's
 * cargo board and the camera on her hold; the freighter's co-pilot station and throttle quadrant; the
 * frigate's close walls; the destroyer's splayed walls and attack console; the battlecruiser's armour and
 * gunnery station; the carrier's launch boards and the well over her flight deck; the dreadnought's tiers
 * and plot table. The glass and the layout of the stations are cockpit/design.ts's.
 */
import { hex, mix } from '../../render/color';
import { Ctx, bevel, bezel, hazard, switchBank } from './kit';
import { bridgeHull } from './design';
import { S_ARC, S_AUTO, S_SPC, S_WNG } from './sig';
import { radial } from './persp';
import type { DashGeom } from './dash';
import type { DeckGeom } from './deck';

const RED = hex(0xd83a2a), AMBER = hex(0xf0a030), GREEN = hex(0x50d070);

// ---- small craft ------------------------------------------------------------------------------------

/** Middle layer, over the race's dash. */
export function cockpitHullMid(ctx: Ctx, g: DashGeom): void {
  switch (ctx.cls) {
    case 0: gunsight(ctx, g); armPanel(ctx); break;
    case 1: courierPanel(ctx); break;
    case 2: cargoBoard(ctx, g); holdCam(ctx); break;
    default: quadrant(ctx); copilotPod(ctx); break;
  }
}

/** Near layer: whoever sits beside the pilot. */
export function cockpitHullNear(ctx: Ctx): void {
  const { W, H, cls } = ctx;
  if (cls !== 1 && cls !== 3) return;
  const r = Math.round(H * 0.055), x = W * (cls === 3 ? 0.94 : 0.925), hy = H * (cls === 3 ? 0.86 : 0.8);
  copilotSeat(ctx, x, hy, r);
  ctx.cur = 2;
  // (A co-pilot: role 8 in the high bits, live.ts crew.)
  ctx.widget('crew', x, hy, r, H * 1.05, 3 + cls, headOf(ctx) | (9 << 4));
  // (The co-pilot's control follows the pilot's: b 1.)
  if (cls === 3) ctx.widget('yoke', x, H * 0.95, W * 0.08, H * 0.05, ctx.race, 1);
  else ctx.widget('stick', x, H * 0.93, 8, H * 0.07, ctx.race, 1);
}

const HEADS = ['round', 'antenna', 'square', 'tendril', 'diamond', 'hood', 'dome'];
const headOf = (ctx: Ctx): number => Math.max(0, HEADS.indexOf(ctx.st.head));

/** The co-pilot's seat: its wings either side of them and its headrest over their head (the figure itself is live). */
function copilotSeat(ctx: Ctx, x: number, hy: number, r: number): void {
  const { L, R, H, TRIM, st } = ctx;
  const back = mix(hex(0x06060a), R[0], 0.45), hi = mix(R[1], TRIM, 0.35);
  const top = hy - r * 2.3;
  // Headrest above the head, wings beside the shoulders (the middle left open: the crew are clipped by the near layer).
  L.rect(x - r * 1.3, top, x + r * 1.3, hy - r * 1.15, back);
  L.rect(x - r * 1.3, top, x + r * 1.3, top + 1, hi);
  for (const s of [-1, 1]) {
    const x0 = s < 0 ? x - r * 2.9 : x + r * 1.75, x1 = s < 0 ? x - r * 1.75 : x + r * 2.9;
    L.rect(x0, hy - r * 0.4, x1, H, (xx, yy) => (yy < hy - r * 0.4 + 1 || xx === Math.round(x0) ? hi : ((xx + yy) & 5) === 0 ? mix(back, R[1], 0.3) : back));
  }
  if (st.motif === 'sun' || st.motif === 'deco') L.rect(x - r * 1.3, top + 2, x + r * 1.3, top + 3, TRIM);
}

/** A fighter's gunsight: the combiner glass standing on the glare shield over its projector, the pipper on it. */
function gunsight(ctx: Ctx, g: DashGeom): void {
  const { L, R, W, H, GLOW, TRIM } = ctx;
  const cx = W / 2, base = Math.round(g.lip(cx) - 1);
  const ph = Math.round(H * 0.028), top = Math.round(base - ph - H * 0.11);
  const bw = W * 0.042, tw = W * 0.058;
  const frame = mix(R[0], hex(0x000000), 0.25), edge = mix(R[3], TRIM, 0.45);
  // The projector housing on the glare shield; its face carries the beat strip and the missile lamp (live).
  bevel(L, cx - W * 0.05, base - ph, cx + W * 0.05, base + 2, mix(R[1], R[0], 0.3), mix(R[2], R[3], 0.4), R[0], true);
  L.rect(cx - W * 0.035, base - ph + 2, cx + W * 0.035, base - ph + 4, mix(R[0], hex(0x000000), 0.5));
  // The combiner's frame: a tilted plate, wider at the top, lit along its edges.
  const yb = base - ph;
  for (const s of [-1, 1]) {
    L.line(cx + s * bw, yb, cx + s * tw, top, 3, frame);
    L.line(cx + s * bw - s, yb, cx + s * tw - s, top, 1, edge);
  }
  L.line(cx - tw, top, cx + tw, top, 3, frame);
  L.line(cx - tw, top - 1, cx + tw, top - 1, 1, edge);
  // A faint sheen on the glass and the pipper: a small ring and its cross.
  for (let y = top + 2; y < yb; y++) {
    const e = tw + ((bw - tw) * (y - top)) / (yb - top);
    for (let x = Math.round(cx - e + 2); x < cx + e - 2; x++) if (((x + y) & 3) === 0) ctx.tint(x, y, GLOW, 2);
  }
  // The pipper is live: it closes as the lock builds and burns red with the lock held in the guns' arc.
  const py = Math.round((top + yb) / 2), pr = Math.max(3, Math.round(H * 0.018));
  ctx.widget('sight', cx, py, Math.round(W * 0.035), base - ph + 2 - py, pr, Math.max(4, Math.round(tw - 3)));
}

/**
 * The ARM / SPEC plate (it stands in for the special's readout that floats over the dash in the other views):
 * a guarded switch; ARM lit green while the aim is in the guns' arc, amber out of it; SPC with the special's
 * lamp, and its bar under it (live).
 */
/** Where a fighter's ARM / SPC plate is: x0, y0, w, h (the knees' shadow leaves it lit: cockpit/dash.ts). */
export function armPlate(race: number, W: number, H: number): [number, number, number, number] {
  // (Clear of each race's left screen, annunciator and nav: a Morvak's under its television, a Dreyne's, Vex's and Ixara's right of the stick.)
  const at = [0.16, 0.15, 0.6, 0.15, 0.16, 0.16, 0.06, 0.6, 0.6][race] ?? 0.15;
  // (A Morvak's a little lower, under its annunciator.)
  ARM[0] = Math.round(W * at); ARM[1] = Math.round(H * (race === 6 ? 0.905 : 0.885)); ARM[2] = Math.round(W * 0.1); ARM[3] = Math.round(H * 0.06);
  return ARM;
}
const ARM: [number, number, number, number] = [0, 0, 0, 0];

function armPanel(ctx: Ctx): void {
  const { L, R, W, H, GLOW } = ctx;
  const [x0, y0, w, h] = armPlate(ctx.race, W, H);
  bevel(L, x0, y0, x0 + w, y0 + h, mix(R[1], R[0], 0.4), mix(R[2], R[3], 0.4), R[0], true);
  hazard(L, x0 + 2, y0 + 2, 9, h - 4, hex(0xf2c14e), hex(0x1a1a1a), 2);
  L.rect(x0 + 4, y0 + 4, x0 + 9, y0 + h - 4, RED, true);
  // (The labels in the race's full glow on the dark face, so they read at a glance.)
  L.rect(x0 + 12, y0 + 1, x0 + 25, y0 + 14, mix(R[0], hex(0x000000), 0.45));
  ctx.text('ARM', x0 + 13, y0 + 2, GLOW);
  ctx.text('SPC', x0 + 13, y0 + 8, GLOW);
  ctx.slamp(x0 + w - 6, y0 + 3, S_ARC, 2);
  ctx.slamp(x0 + w - 6, y0 + 9, S_SPC, 2);
  L.rect(x0 + 13, y0 + h - 3, x0 + w - 3, y0 + h - 1, ctx.SCREEN);
  ctx.widget('arm', x0 + 13, y0 + h - 3, w - 16, 2, 11 - h);
}

/** A courier's panel between the seats: the manifest, the route. */
function courierPanel(ctx: Ctx): void {
  const { L, R, W, H, GLOW } = ctx;
  const x0 = Math.round(W * 0.15), y0 = Math.round(H * 0.895), w = Math.round(W * 0.15), h = Math.round(H * 0.065);
  bevel(L, x0, y0, x0 + w, y0 + h, mix(R[1], R[0], 0.4), mix(R[2], R[3], 0.4), R[0], true);
  ctx.text('ROUTE', x0 + 3, y0 + 2, mix(GLOW, R[0], 0.4));
  // (Where the tracked job goes, and the warp fuel to get there: live.)
  ctx.screen('route', x0 + 3, y0 + 9, w - 6, h - 11);
}

/** A transport's cargo board: the hold's bays lit as they are loaded, and the load and trim gauges. */
function cargoBoard(ctx: Ctx, g: DashGeom): void {
  const { L, R, W, H, GLOW, SCREEN } = ctx;
  void g;
  const x0 = Math.round(W * 0.6), y0 = Math.round(H * 0.885), w = Math.round(W * 0.2), h = Math.round(H * 0.085);
  bevel(L, x0, y0, x0 + w, y0 + h, mix(R[1], R[0], 0.3), mix(R[2], R[3], 0.4), R[0], true);
  ctx.text('HOLD', x0 + 3, y0 + 2, mix(GLOW, R[0], 0.3));
  // The bays, two rows of six, lit as the hold fills (live: a bay a sixth of a row's share of the hold).
  const cols = 6, cw = Math.floor((w - 30) / cols);
  for (let r = 0; r < 2; r++)
    for (let c = 0; c < cols; c++) {
      const bx = x0 + 3 + c * cw, by = y0 + 9 + r * 6;
      L.rect(bx, by, bx + cw - 1, by + 5, SCREEN);
    }
  ctx.widget('hold', x0 + 3, y0 + 9, cols * cw, 11, cols, cw);
  // The load and trim gauges: the hold's fill, and how it sits.
  const gr = Math.round(Math.min(10, h * 0.42));
  for (const [i, lab] of [[0, 'LD'], [1, 'TR']] as const) {
    const cx = x0 + w - 24 + i * 13, cy = y0 + 4 + gr;
    L.disc(cx, cy, gr / 2 + 2, R[0]);
    L.disc(cx, cy, gr / 2 + 1, SCREEN);
    ctx.widget('gauge', cx - gr / 2, cy - gr / 2, gr, gr, 5 + i);
    ctx.text(lab, cx - 4, cy + gr / 2 + 3, mix(GLOW, R[0], 0.5));
  }
  void GREEN;
}

/** The camera on the hold, hung from the cab's roof beam: crates under work lights. */
function holdCam(ctx: Ctx): void {
  const { L, R, W, H, GLOW, SCREEN } = ctx;
  const w = Math.round(W * 0.2), h = Math.round(H * 0.13), x0 = Math.round(W * 0.765), y0 = Math.round(H * 0.245);
  for (const s of [0.25, 0.75]) L.rect(x0 + w * s, H * 0.2, x0 + w * s + 1, y0, R[0]);
  bevel(L, x0 - 2, y0 - 2, x0 + w + 2, y0 + h + 2, R[0], mix(R[1], R[3], 0.3), mix(R[0], hex(0x000000), 0.4), true);
  // The hold in perspective: floor and walls running to the far bulkhead, crates stacked.
  const vx = x0 + w / 2, vy = y0 + h * 0.42, back = mix(SCREEN, GLOW, 0.12), line = mix(SCREEN, GLOW, 0.45);
  L.rect(x0, y0, x0 + w, y0 + h, SCREEN);
  L.rect(vx - w * 0.18, vy - h * 0.2, vx + w * 0.18, vy + h * 0.2, back);
  for (const [ax, ay] of [[x0, y0], [x0 + w, y0], [x0, y0 + h], [x0 + w, y0 + h]]) L.line(ax, ay, vx + Math.sign(ax - vx) * w * 0.18, vy + Math.sign(ay - vy) * h * 0.2, 1, line);
  void AMBER;
  for (let y = y0; y < y0 + h; y += 2) L.rect(x0, y, x0 + w, y + 1, (x, yy) => mix(L.get(x, yy), SCREEN, 0.25), true);
  ctx.text('CAM', x0 + 2, y0 + 1, mix(GLOW, R[0], 0.2));
  // The crates are live: as many stacks as the hold has goods in it, swaying a little as she turns.
  ctx.widget('holdcam', x0, y0, w, h);
  ctx.slamp(x0 + w - 4, y0 + 3, S_AUTO);
}

/** A freighter's co-pilot station: its own console and screens (the engines, the hull's systems) over the co-pilot's knees. */
function copilotPod(ctx: Ctx): void {
  const { L, R, W, H, TRIM } = ctx;
  const x0 = Math.round(W * 0.865), y0 = Math.round(H * 0.6), x1 = W + 2;
  const lo = mix(R[0], hex(0x000000), 0.35);
  L.fill((x, y) => x >= x0 + Math.max(0, (H * 0.66 - y) * 0.6) && x < x1 && y >= y0, (x, y) => {
    const e = x - (x0 + Math.max(0, (H * 0.66 - y) * 0.6));
    if (y < y0 + 2) return mix(R[3], TRIM, 0.25);
    if (e < 2) return mix(R[2], R[3], 0.4);
    return y > H * 0.9 ? lo : mix(mix(R[2], R[1], 0.4), R[0], (y - y0) / (H - y0) * 0.6);
  });
  const sw = Math.round(W * 0.115), sh = Math.round(H * 0.055);
  ctx.screen('engine', x0 + 6, y0 + 5, sw, sh);
  ctx.screen('schem', x0 + 6, y0 + sh + 9, sw, sh);
  ctx.text('CO', x0 + 6, y0 + sh * 2 + 13, mix(ctx.GLOW, R[0], 0.4));
}

/** A freighter's throttle quadrant on the pedestal between the seats: four levers. */
function quadrant(ctx: Ctx): void {
  const { L, R, W, H, TRIM } = ctx;
  const x0 = Math.round(W * 0.15), y0 = Math.round(H * 0.885), w = Math.round(W * 0.12), h = H - y0;
  bevel(L, x0, y0, x0 + w, y0 + h, mix(R[1], R[0], 0.4), mix(R[2], R[3], 0.4), R[0], true);
  L.rect(x0 + 3, y0 + 4, x0 + w - 3, y0 + 6, hex(0x05050a));
  // The four levers are live: the two throttles at the speed commanded, the two boost levers up while it burns.
  ctx.widget('quad', x0, y0, w, h, ctx.race);
  void TRIM;
  switchBank(ctx, x0 + 4, y0 + 11, Math.max(2, Math.floor((w - 8) / 5)), 1, 5, 61, R[1], R[3]);
}

// ---- bridges ----------------------------------------------------------------------------------------

/** Far layer: the walls closing in on the window, the armour, the launch boards, the flag. */
export function bridgeHullFar(ctx: Ctx, g: DeckGeom): void {
  const { L, R, W, H, TRIM, GLOW } = ctx;
  const h = bridgeHull(ctx.cls), ox = Math.round(W * h.inset);
  const lo = mix(R[0], hex(0x000000), 0.35);
  if (ox > 4) {
    // The walls run back to the window: their seams converge on it, a lit edge where the glass begins.
    for (const s of [-1, 1]) {
      const xe = s < 0 ? ox : W - ox - 1;
      for (let i = 0; i < 4; i++) {
        const y = H * (0.08 + i * 0.17), x = s < 0 ? 0 : W - 1;
        radial(ctx, x, y, Math.abs(xe - x) * 0.9, lo);
        radial(ctx, x, y + 1, Math.abs(xe - x) * 0.9, mix(R[2], R[3], 0.4));
      }
      L.rect(xe - 1, ctx.win.roof, xe + 1, g.sill, (x, y) => (L.get(x, y) ? mix(R[3], TRIM, 0.3) : 0), true);
    }
  }
  for (let i = 0; i < h.armour.length; i += 2) {
    // Armour bands: bolted plate, a row of heads along each edge.
    const yc = h.armour[i] * H, th = Math.max(4, h.armour[i + 1] * H);
    for (const e of [-1, 1]) {
      const y = Math.round(yc + e * (th / 2 - 2));
      for (let x = 3; x < W - 3; x += 7) if (L.get(x, y)) { L.set(x, y, R[3]); L.set(x + 1, y + 1, R[0]); }
    }
    L.rect(0, yc - 1, W, yc, (x, y) => (L.get(x, y) ? lo : 0), true);
  }
  if (ctx.deck!.well) launchBoards(ctx);
  if (ctx.cls >= 9) {
    // The flagship's pennant over the middle of the glass.
    const cx = W / 2, y0 = 1, y1 = Math.max(6, ctx.win.roof + H * 0.06);
    L.rect(cx - W * 0.03, y0, cx + W * 0.03, y1, (x, y) => (Math.abs(x - cx) < W * 0.03 - (y - y0) * 0.35 + W * 0.03 * ((y - y0) / (y1 - y0)) ? (x + y) % 5 ? TRIM : mix(TRIM, R[0], 0.3) : 0));
    L.disc(cx, y0 + (y1 - y0) * 0.4, Math.max(2, W * 0.012), mix(GLOW, TRIM, 0.4));
  }
}

/** A carrier's launch boards, hung over the wings: each catapult's lane, its state lit. */
function launchBoards(ctx: Ctx): void {
  const { L, R, W, H, GLOW } = ctx;
  const y0 = Math.max(2, Math.round(ctx.win.roof + 2)), h = Math.round(H * 0.15);
  for (const [u0, u1, title] of [[0.03, 0.27, 'LAUNCH'], [0.73, 0.97, 'RECOVER']] as const) {
    const x0 = Math.round(W * u0), x1 = Math.round(W * u1);
    for (const s of [0.2, 0.8]) L.rect(x0 + (x1 - x0) * s, 0, x0 + (x1 - x0) * s + 1, y0, R[0]);
    bevel(L, x0, y0, x1, y0 + h, mix(R[0], hex(0x000000), 0.3), mix(R[1], R[3], 0.4), R[0], true);
    ctx.text(title, x0 + 3, y0 + 2, mix(GLOW, R[0], 0.15));
    const lanes = 4, lh = Math.floor((h - 10) / lanes);
    for (let i = 0; i < lanes; i++) {
      const y = y0 + 9 + i * lh;
      ctx.text(`${title[0]}${i + 1}`, x0 + 3, y, mix(GLOW, R[0], 0.45));
      L.rect(x0 + 13, y + 1, x1 - 14, y + lh - 2, ctx.SCREEN);
    }
    // The lanes read her wing, live: a fighter a lane, lit as it stands (aloft, ready, readying).
    ctx.widget('board', x0 + 13, y0 + 9, x1 - x0 - 27, lanes * lh, title === 'LAUNCH' ? 0 : 1, lh);
    ctx.slamp(x1 - 8, y0 + 3, S_WNG, 2);
  }
}

/** Middle layer: the destroyer's attack console, the battlecruiser's gunnery station, the carrier's well, the dreadnought's tier and plot table. */
export function bridgeHullMid(ctx: Ctx, g: DeckGeom): void {
  const { L, R, W, H, TRIM, GLOW } = ctx;
  const cx = W / 2, plan = ctx.deck!;
  const centre = plan.stations.find((s) => s.kind === 'target');
  if (centre) {
    // A scope on the console's face and its name plate; the battlecruiser's turret lamps under it.
    const r = Math.round(Math.min((centre.y1 - centre.y0) * 0.42, W * 0.03)), sx = centre.x1 - r - 6, sy = centre.y0 + r + 3;
    // (The target's picture on its scope: docs/dashboards.md.)
    bezel(ctx, sx, sy, r);
    L.disc(sx, sy, r, ctx.SCREEN);
    ctx.widget('role', sx - r, sy - r, r * 2, r * 2, 6, 1);
    ctx.text(ctx.cls === 7 ? 'FIRE CTL' : 'ATTACK', centre.x0 + 3, centre.y1 + 3, mix(RED, GLOW, 0.3));
    // FIRE CTL's lamps, one a mount (live).
    if (ctx.cls === 7) { L.rect(centre.x0 + 39, centre.y1 + 3, centre.x1 - 2, centre.y1 + 7, mix(R[0], hex(0x000000), 0.4)); ctx.widget('mounts', centre.x0 + 40, centre.y1 + 4, centre.x1 - centre.x0 - 43, 2); }
    for (let x = centre.x0; x < centre.x1; x += 2) ctx.glow(x, centre.y0 - 1, x * 0.1, 1.6, 1);
  }
  if (plan.well) {
    const [x0, x1, y1] = plan.well;
    // The well's frame: lit edges down its sides, amber deck lights along its foot.
    for (const x of [x0, x1 - 2]) L.rect(x, g.sill, x + 2, y1 + 2, (xx) => (xx === x ? mix(R[3], TRIM, 0.4) : R[0]));
    L.rect(x0, y1, x1, y1 + 3, TRIM);
    for (let x = x0 + 4; x < x1 - 3; x += 6) ctx.lamp(x, y1 + 1, 1, 2.4, 0.4, (x - x0) / (x1 - x0), 0, 2);
  }
  if (ctx.cls >= 9) {
    // The lower tier's balustrade, right across the deck, and the plot table on the upper tier, its officers either side.
    const ry = Math.round(H * 0.715), x0 = Math.round(W * 0.03), x1 = Math.round(W * 0.97);
    for (let x = x0 + 3; x < x1; x += Math.round(W * 0.025)) {
      L.rect(x, ry + 3, x + 2, ry + H * 0.045, R[0]);
      L.rect(x, ry + 3, x + 1, ry + H * 0.045, mix(R[2], TRIM, 0.4));
    }
    L.rect(x0, ry, x1, ry + 3, mix(R[3], TRIM, 0.45));
    L.rect(x0, ry + 3, x1, ry + 4, R[0]);
    L.rect(x0, Math.round(ry + H * 0.045), x1, Math.round(ry + H * 0.045) + 2, mix(R[1], R[0], 0.3));
    for (let x = x0 + 2; x < x1; x += 3) ctx.glow(x, ry + 1, x * 0.05, 0.7, 1);
    const tw = W * 0.3, tcy = Math.round(H * 0.8), tr = H * 0.05;
    L.fill((x, y) => ((x - cx) / (tw / 2 + 4)) ** 2 + ((y - tcy) / tr) ** 2 < 1, (x, y) => (((x - cx) / (tw / 2 + 4)) ** 2 + ((y - tcy) / tr) ** 2 > 0.8 ? mix(R[3], TRIM, 0.5) : y < tcy ? mix(R[1], R[0], 0.3) : mix(R[1], R[0], 0.6)));
    L.rect(cx - tw * 0.3, tcy + tr - 2, cx + tw * 0.3, H, (_x, y) => mix(R[1], R[0], 0.5 + 0.3 * ((y - tcy) / (H - tcy))));
    ctx.widget('table', cx - tw / 2, g.sill - H * 0.12, tw, tcy + 4 - g.sill + H * 0.12, 0, H * 2);
  }
}

/** Near layer: the carrier's rail over the well. */
export function bridgeHullNear(ctx: Ctx): void {
  const { L, R, W, H, TRIM } = ctx;
  const well = ctx.deck!.well;
  if (!well) return;
  const ry = Math.round(H * 0.9);
  L.rect(W * 0.3, ry, W * 0.7, ry + 3, mix(R[2], R[3], 0.5));
  L.rect(W * 0.3, ry + 3, W * 0.7, ry + 4, R[0]);
  for (let x = Math.round(W * 0.31); x < W * 0.7; x += Math.round(W * 0.06)) {
    L.rect(x, ry + 4, x + 3, H, R[0]);
    L.rect(x, ry + 4, x + 1, H, mix(R[1], R[3], 0.3));
  }
  L.rect(W * 0.3, ry - 1, W * 0.7, ry, TRIM);
}

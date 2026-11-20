/**
 * RESEARCH STATION: a round laboratory under an observatory dome. The wall
 * curves away (its floor rim bows down and its dome rim lifts toward the
 * sides), a great telescope or particle ring stands in the middle, specimen
 * tanks and a catwalk ring line the wall. The pilot's ship rests on a docking
 * boom seen through a big observation window (REPAIR); the airlock, the cafe
 * nook, the stores counter, the survey holo-table and the design screen on
 * the catwalk are the other stops. Scientists pace, survey drones hover.
 */
import { hex, mix, shade } from '../../../render/color';
import { INK, RC, Sp, TAU, WHITE, arc, bayer, box3, dgrad, disc, ell, glow, hash2, line, put, rect, type Rect, type Surf } from '../kit';
import { Garb, droneSprite } from '../actors';
import { bottles, counter, screen, sitter, spaceView, steam, stool, tankV, traffic } from '../props';
import { SIGN_C, type Stage } from '../stage';

const sp = new Sp();

/** A glass specimen tank with something floating in it and rising bubbles. */
function specimen(st: Stage, s: Surf, x: number, by: number, w: number, h: number): void {
  const p = st.p, rnd = st.rnd;
  const y0 = by - h;
  const liquid = [hex(0x2a8a7a), hex(0x4a7a2a), hex(0x6a3a8a), hex(0x2a5a9a)][(rnd() * 4) | 0];
  rect(s, x - 2, y0 - 4, w + 4, 4, INK); rect(s, x - 1, y0 - 3, w + 2, 2, p.metal);
  rect(s, x - 1, y0, w + 2, h, INK);
  dgrad(s, x, y0, w, h, shade(liquid, 0.7), shade(liquid, 1.2), 3);
  rect(s, x + 1, y0 + 1, 1, h - 2, mix(liquid, WHITE, 0.5));
  const cx = x + (w >> 1), cy = y0 + Math.round(h * (0.35 + rnd() * 0.25)), kind = (rnd() * 3) | 0;
  const cc = mix(hex(0xd0b8a0), liquid, 0.3);
  if (kind === 0) { ell(s, cx, cy, Math.max(1, (w >> 1) - 2), 3, cc); for (let i = -1; i <= 1; i++) rect(s, cx + i * 2, cy + 3, 1, 4 + (i & 1) * 2, shade(cc, 0.8)); put(s, cx + 1, cy - 1, INK); }
  else if (kind === 1) { disc(s, cx, cy, Math.max(1, Math.min(4, (w >> 1) - 1)), cc); put(s, cx - 1, cy - 1, WHITE); put(s, cx, cy, INK); }
  else { for (let i = 0; i < 8; i++) put(s, cx + Math.round(Math.sin(i * 0.9) * 2), cy - 4 + i, cc); }
  rect(s, x - 2, by, w + 4, 3, INK); rect(s, x - 1, by, w + 2, 2, p.metal);
  const ph = rnd() * 9;
  st.anim(0, (o, t) => {
    for (let k = 0; k < 3; k++) {
      const q = (t * 0.4 + k / 3 + ph) % 1;
      put(o, x + 2 + ((k * 5 + (ph | 0)) % Math.max(1, w - 3)), Math.round(by - 2 - q * (h - 4)), mix(liquid, WHITE, 0.7));
    }
  });
}

export function buildResearch(st: Stage): void {
  const { W, H, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore;
  const T = st.top, B = st.bot, U = B - T;
  const cx = Math.round(W / 2);
  const vy = Math.round(T + U * 0.47);
  const rx = W * 0.62;
  const g = (x: number): number => { const u = Math.min(0.95, Math.abs(x - cx) / rx); return 1 / Math.sqrt(1 - u * u); };
  const aF = U * 0.11, aD = -U * 0.18, aC = -U * 0.065;
  const floorY = (x: number): number => Math.round(vy + aF * g(x));
  const domeY = (x: number): number => Math.round(vy + aD * g(x));
  const catY = (x: number): number => Math.round(vy + aC * g(x));

  // Dome: race ceiling pattern wrapped onto the vault, an observation slit at the crown.
  const apex = T - 30;
  const memo = new Map<number, number>();
  for (let x = 0; x < W; x++) {
    const yb = domeY(x);
    for (let y = 0; y < yb; y++) {
      const v = (yb - y) / Math.max(1, yb - apex);
      const u = Math.round(((x - cx) / W) * 400 * (1 - v * 0.6));
      let c = k.ceilPix(u, Math.round(v * 160));
      const fkey = c * 4 + (y < T + 10 ? 1 : 0);
      let d = memo.get(fkey);
      if (d === undefined) { d = shade(c, y < T + 10 ? 0.55 : 0.72); memo.set(fkey, d); }
      c = d;
      s.color[y * W + x] = c;
    }
  }
  for (let i = -6; i <= 6; i++) { // meridian ribs
    const bx = cx + i * (W / 9);
    const by = domeY(bx);
    for (let t = 0; t <= 1; t += 0.01) {
      const x = Math.round(cx + (bx - cx) * Math.sin(t * Math.PI / 2)), y = Math.round(apex + (by - apex) * t);
      put(s, x, y, shade(p.trim, 0.8)); put(s, x + 1, y, shade(p.trim, 0.5));
    }
  }
  const slit: Rect = { x: cx - Math.round(W * 0.07), y: T - 4, w: Math.round(W * 0.14), h: Math.round((vy + aD) - (T - 4) - 10) };
  spaceView(st, false, true)(s, slit);
  rect(s, slit.x - 2, slit.y, 2, slit.h, INK); rect(s, slit.x + slit.w, slit.y, 2, slit.h, INK);
  rect(s, slit.x - 4, slit.y, 2, slit.h, p.trim); rect(s, slit.x + slit.w + 2, slit.y, 2, slit.h, p.trim);
  rect(s, slit.x - 4, slit.y + slit.h, slit.w + 8, 2, p.trim);
  traffic(st, { x: slit.x, y: T, w: slit.w, h: slit.h - (T - slit.y) }, 1);

  // Curved wall band between the dome rim and the floor rim.
  for (let x = 0; x < W; x++) {
    const y0 = domeY(x), y1 = floorY(x), gx = g(x);
    for (let y = y0; y < y1; y++) {
      const c = k.wallPix(Math.round((x - cx) / gx) + 600, Math.round((y - vy) / gx) + 300);
      const dk = 0.62 + 0.25 * (1 - (gx - 1));
      s.color[y * W + x] = shade(c, bayer(x, y) < 0.5 ? dk : dk * 0.94);
    }
    put(s, x, y0, INK); put(s, x, y0 + 1, p.trim); put(s, x, y0 + 2, shade(p.trim, 0.7));
  }
  // Floor: the round lab floor.
  const fvy = vy - Math.round(U * 0.05);
  k.floor(s, 0, W, Math.round(vy + aF) - 1, H, cx, fvy, 0.5, 0.3);
  for (let x = 0; x < W; x++) {
    const y1 = floorY(x);
    for (let y = Math.round(vy + aF) - 1; y < y1; y++) s.color[y * W + x] = shade(k.wallPix(x + 600, y + 300), 0.7);
    put(s, x, y1, INK); put(s, x, y1 + 1, shade(p.trim, 0.8));
  }
  {
    const fcy = floorY(cx) + (H - floorY(cx)) * 0.42;
    for (const [rr, c] of [[0.2, p.accent], [0.38, p.trim], [0.6, p.trim]] as [number, number][]) {
      const R = W * rr, Ry = R * 0.2;
      for (let a = 0; a < TAU; a += 0.6 / R) {
        const x = Math.round(cx + Math.cos(a) * R), y = Math.round(fcy + Math.sin(a) * Ry);
        if (y > floorY(x) + 1) { put(s, x, y, shade(c, 0.85)); put(s, x, y + 1, shade(c, 0.55)); }
      }
    }
    glow(s, cx, fcy, W * 0.3, (H - floorY(cx)) * 0.4, p.accent, 0.2);
  }

  // Observation window with the pilot's ship on its boom.
  const sw = Math.max(100, Math.min(160, Math.round(W * 0.33)));
  const winW = Math.max(sw + 14, Math.round(W * 0.4));
  const wx = st.mx(W - winW - 4, winW);
  const wy1 = floorY(wx + winW / 2) - 6;
  let wy0 = Math.max(T + 8, domeY(wx + winW / 2) + 6);
  const ship: Rect = { x: 0, y: 0, w: sw, h: Math.round(sw / 2) };
  // Fit the hull inside this race's window outline: grow the window up into the dome, then shrink the hull.
  const fits = (r: Rect): boolean => {
    const t = 4, iw = winW - 2 * t, ih = wy1 - wy0 - 2 * t;
    const box = { x: r.x - wx - t, y: r.y - Math.round(r.h * 0.3) - wy0 - t, w: r.w, h: Math.round(r.h * 1.05) };
    for (const [qx, qy] of [[0, 0], [1, 0], [0.5, 0], [0, 0.5], [1, 0.5], [0, 1], [1, 1], [0.25, 0], [0.75, 0]]) if (!k.inside(Math.round(box.x + qx * (box.w - 1)), Math.round(box.y + qy * (box.h - 1)), iw, ih)) return false;
    return true;
  };
  const place = (): void => { ship.h = Math.round(ship.w / 2); ship.x = Math.round(wx + (winW - ship.w) / 2); ship.y = wy1 - 8 - Math.round(ship.h * 0.95); };
  place();
  for (let guard = 0; guard < 80 && !fits(ship); guard++) {
    if (wy0 > T + 4) wy0 -= 2; else if (ship.w > 100) ship.w -= 4; else break;
    place();
  }
  const win: Rect = { x: wx, y: wy0, w: winW, h: wy1 - wy0 };
  st.ship = ship;
  const keel = ship.y + Math.round(ship.h * 0.6);
  const view = spaceView(st, true, true);
  k.window(s, st.glass, win, (o, r) => {
    view(o, r);
    // the docking boom and cradle outside
    const bx0 = st.mirror ? r.x + r.w : r.x, bmid = ship.x + ship.w / 2;
    for (let j = -2; j <= 2; j++) line(o, bx0, keel + 10 + j, bmid, keel + 4 + j, j === -2 ? shade(p.metal, 1.3) : j === 2 ? INK : shade(p.metal, 0.8));
    for (let t = 0; t < 1; t += 0.08) { const xx = Math.round(bx0 + (bmid - bx0) * t), yy = Math.round(keel + 10 - 6 * t); put(o, xx, yy - 1, INK); }
    box3(o, Math.round(bmid - ship.w * 0.3), keel + 1, Math.round(ship.w * 0.6), 4, shade(p.metal, 0.9));
    for (let i = 0; i < 5; i++) put(o, Math.round(bmid - ship.w * 0.28 + i * ship.w * 0.14), keel + 2, hex(0xffd060));
  }, { x: ship.x - 4, y: ship.y - Math.round(ship.h * 0.35), w: ship.w + 8, h: Math.round(ship.h * 1.1) + 4 }, 4);
  {
    const ph = rnd() * 9;
    st.anim(0, (o, t) => { // maintenance drone outside
      const a = t * 0.5 + ph;
      const dx = ship.x + ship.w / 2 + Math.cos(a) * ship.w * 0.45, dy = ship.y + ship.h * 0.25 + Math.sin(a * 2) * ship.h * 0.2;
      sp.clear(); droneSprite(sp, ((t * 8) | 0) & 1, true, p); sp.flush(o, dx, dy, Math.sin(a) > 0 ? -1 : 1, true, { x: win.x + 4, y: win.y + 4, w: win.w - 8, h: win.h - 8 });
      if (((t * 3 + ph) % 2) < 0.5) put(o, Math.round(dx), Math.round(dy + 2), WHITE);
    });
  }
  const rs = k.sign(s, win.x + win.w / 2, Math.max(T + 3, win.y - 12), 'REPAIR', SIGN_C.repair, 'repair');
  st.spot('repair', win.x, Math.min(rs.y - 1, win.y), win.w, win.y + win.h - Math.min(rs.y - 1, win.y));

  // Centerpiece: a great telescope or a particle ring.
  const ring = st.variant !== 0;
  const crx = Math.round(Math.min(W * 0.16, U * 0.26));
  const ccx = st.mx(Math.round(W * 0.44), 0);
  if (ring) {
    const ccy = Math.round(vy - U * 0.04);
    for (let r = crx + 4; r >= crx - 4; r--) arc(s, ccx, ccy, r, Math.round(r * 0.96), r === crx + 4 || r === crx - 4 ? INK : r > crx + 1 ? shade(p.metal, 1.2) : r < crx - 1 ? shade(p.metal, 0.6) : p.metal);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU, mx = Math.round(ccx + Math.cos(a) * crx), my = Math.round(ccy + Math.sin(a) * crx * 0.96);
      rect(s, mx - 3, my - 3, 7, 7, INK); rect(s, mx - 2, my - 2, 5, 5, i & 1 ? p.trim : shade(p.accent, 0.6)); put(s, mx, my, p.accent);
    }
    rect(s, ccx - 4, ccy + crx, 9, floorY(ccx) - ccy - crx + 2, INK); rect(s, ccx - 3, ccy + crx, 7, floorY(ccx) - ccy - crx + 2, p.metal);
    rect(s, ccx - 12, floorY(ccx) - 2, 25, 5, INK); rect(s, ccx - 11, floorY(ccx) - 1, 23, 3, shade(p.metal, 0.8));
    st.anim(0, (o, t) => {
      for (let q = 0; q < 3; q++) {
        const a = t * (2.2 + q * 0.7) + q * 2.1;
        for (let tail = 0; tail < 6; tail++) {
          const aa = a - tail * 0.06;
          put(o, Math.round(ccx + Math.cos(aa) * crx), Math.round(ccy + Math.sin(aa) * crx * 0.96), tail === 0 ? WHITE : tail < 3 ? p.light : p.accent);
        }
      }
      if (((t * 0.7) % 3) < 0.15) glowDot(o, ccx, ccy, 6, p.light);
    });
  } else {
    const by = floorY(ccx);
    const px0 = ccx, py0 = by - Math.round(U * 0.12);
    const tx = slit.x + slit.w / 2 + (st.mirror ? -6 : 6), ty = slit.y + slit.h - 8;
    rect(s, ccx - 10, py0, 21, by - py0, INK); rect(s, ccx - 9, py0, 19, by - py0, shade(p.metal, 0.8)); rect(s, ccx - 9, py0, 3, by - py0, shade(p.metal, 1.2));
    rect(s, ccx - 16, by - 3, 33, 5, INK); rect(s, ccx - 15, by - 2, 31, 3, p.trim);
    disc(s, px0, py0, 7, INK); disc(s, px0, py0, 6, p.trim); disc(s, px0, py0, 2, INK);
    const dx = tx - px0, dy = ty - py0, L = Math.hypot(dx, dy), nx = -dy / L, ny = dx / L;
    for (let j = -7; j <= 7; j++) line(s, px0 - dx * 0.25 + nx * j, py0 - dy * 0.25 + ny * j, tx + nx * j * 0.8, ty + ny * j * 0.8, Math.abs(j) === 7 ? INK : j < -3 ? shade(p.metal, 1.25) : j > 3 ? shade(p.metal, 0.6) : p.metal);
    for (const t2 of [0.15, 0.55, 0.9]) { const bx = px0 + dx * t2, byy = py0 + dy * t2; for (let j = -8; j <= 8; j++) put(s, bx + nx * j, byy + ny * j, p.trim); }
    ell(s, Math.round(tx), Math.round(ty), 5, 3, INK); ell(s, Math.round(tx), Math.round(ty), 4, 2, hex(0x3a6ab0));
  }

  // Catwalk ring with its railing (people walk it).
  for (let x = 0; x < W; x++) {
    const y = catY(x);
    rect(s, x, y, 1, 3, shade(p.metal, 0.7)); put(s, x, y, shade(p.metal, 1.2)); put(s, x, y + 3, INK);
    if (x % 9 === 0) for (let yy = y + 4; yy < y + 9; yy++) put(s, x, yy, shade(p.metal, 0.5));
  }
  for (let x = 0; x < W; x += 1) {
    const y = catY(x);
    put(f, x, y - 6, k.p.trim); if (x % 7 === 0) rect(f, x, y - 6, 1, 6, k.p.trim);
    if ((x & 3) === 0 && (st.race === 5 || st.race === 8)) put(f, x, y - 3, shade(p.accent, 0.6));
  }
  st.lane(catY(cx) - 1, 4, W - 4, 0, 3, Garb.Coat, 0.3);

  // Airlock (LAUNCH) on the near wall, the cafe nook beside it.
  const ax = st.mx(Math.round(W * 0.03), Math.max(30, Math.round(W * 0.11)));
  const aw = Math.max(30, Math.round(W * 0.11));
  {
    const by = floorY(ax + aw / 2), ah = Math.round((by - catY(ax + aw / 2)) * 0.82);
    const r: Rect = { x: ax, y: by - ah, w: aw, h: ah };
    k.door(s, r);
    disc(s, r.x + (aw >> 1), r.y + Math.round(ah * 0.45), Math.max(3, (aw >> 2)), INK);
    disc(s, r.x + (aw >> 1), r.y + Math.round(ah * 0.45), Math.max(2, (aw >> 2) - 1), shade(p.metal, 0.9));
    rect(s, r.x + (aw >> 1) - 1, r.y + Math.round(ah * 0.45) - Math.max(2, (aw >> 2) - 1), 2, Math.max(2, (aw >> 2) - 1) * 2, INK);
    const sg = k.sign(s, r.x + aw / 2, r.y + 3, 'LAUNCH', SIGN_C.launch, aw > 40 ? 'launch' : undefined);
    st.blink(r.x + 2, r.y + ah - 6, SIGN_C.launch, 1.1, 0, 0.5, 2, 2);
    st.blink(r.x + aw - 4, r.y + ah - 6, hex(0xff4a3a), 1.1, 0.5, 0.5, 2, 2);
    st.spot('launch', Math.min(r.x, sg.x), r.y, Math.max(aw, sg.w), ah + 3);
  }
  const cfW = Math.max(46, Math.round(W * 0.15));
  const cfx = st.mirror ? ax - cfW - 8 : ax + aw + 8;
  {
    const by = floorY(cfx + cfW / 2), ch = Math.round((by - catY(cfx + cfW / 2)) * 0.8);
    const r: Rect = { x: cfx, y: by - ch, w: cfW, h: ch };
    k.opening(s, r, (o, q) => {
      dgrad(o, q.x, q.y, q.w, q.h, hex(0x2a1a14), hex(0x8a5a30), 3);
      bottles(o, q.x + 3, q.y + Math.round(q.h * 0.45), q.w - 6, rnd, hex(0x4a2a18));
      box3(o, q.x + q.w - 12, q.y + Math.round(q.h * 0.5), 8, 10, hex(0x9aa2ae));
      put(o, q.x + q.w - 9, q.y + Math.round(q.h * 0.5) + 4, hex(0xff4a3a));
      counter(o, q.x + 1, q.y + q.h - 8, q.w - 2, 8, hex(0xc8b090), hex(0x6a5040));
      for (let x = q.x + 5; x < q.x + q.w - 4; x += 10) stool(o, x, q.y + q.h, hex(0xd0d0d8));
      sitter(o, q.x + 6, q.y + q.h - 1, (st.race + 2) % 9, 3, 1);
    }, 2, true, true);
    steam(st, cfx + cfW - 8, r.y + Math.round(ch * 0.5) - 1, 12, hex(0xe0e0e8), 0.8, 0);
    const sg = k.sign(s, cfx + cfW / 2, r.y - 12, 'CAFE', SIGN_C.bar, 'bar');
    st.spot('bar', cfx, Math.min(sg.y - 1, r.y), cfW, by - Math.min(sg.y - 1, r.y) + 2);
  }

  // Design screen on the catwalk (shipyard), or more tanks.
  {
    const sx = st.mirror ? Math.round(W * 0.58) - cfW : Math.round(W * 0.06), swd = Math.max(48, Math.round(W * 0.2));
    const top = Math.max(T + 4, domeY(sx) + 3), bot = catY(sx + swd / 2) - 8;
    if (st.has.has('shipyard') && bot - top >= 22) {
      const r: Rect = { x: sx, y: top + 10, w: swd, h: bot - top - 10 };
      rect(s, r.x - 2, r.y - 2, r.w + 4, r.h + 4, INK); rect(s, r.x - 1, r.y - 1, r.w + 2, r.h + 2, p.trim);
      dgrad(s, r.x, r.y, r.w, r.h, hex(0x061a30), hex(0x1a5a8a), 3);
      const mx = r.x + r.w / 2, my = r.y + r.h / 2, hl = hex(0x8fe8ff);
      line(s, mx - 16, my, mx + 10, my - 5, hl); line(s, mx - 16, my, mx + 10, my + 5, hl); line(s, mx + 10, my - 5, mx + 16, my, hl); line(s, mx + 10, my + 5, mx + 16, my, hl);
      for (let i = -12; i <= 8; i += 5) line(s, mx + i, my - 3, mx + i, my + 3, shade(hl, 0.6));
      screen(st, { x: r.x + 2, y: r.y + r.h - 4, w: r.w - 4, h: 3 }, 'scan', hl);
      k.sign(s, r.x + r.w / 2, top, 'SHIPYARD', SIGN_C.shipyard, swd > 52 ? 'shipyard' : undefined);
      st.spot('shipyard', r.x - 2, top - 1, r.w + 4, r.y + r.h + 2 - top + 1);
    } else {
      for (let i = 0; i < 3; i++) specimen(st, s, sx + 6 + i * 14, catY(sx) - 9, 8, Math.max(10, catY(sx) - 9 - top - 6));
    }
  }

  // Specimen tanks along the wall near the centerpiece.
  {
    const tx0 = st.mirror ? Math.round(W * 0.56) : Math.round(W * 0.28), n = W > 380 ? 3 : 2;
    for (let i = 0; i < n; i++) {
      const x = tx0 + (st.mirror ? -i : i) * 13, by = floorY(x) - 1;
      if (Math.abs(x - ccx) < crx + 10) continue;
      specimen(st, s, x, by, 9, Math.round((by - catY(x)) * 0.7));
    }
  }

  // Stores counter (market) in the near corner.
  {
    const mw = Math.max(70, Math.round(W * 0.26)), mx0 = st.mx(4, mw), base = B - 3, top = base - 40;
    for (let i = 0; i < 3; i++) {
      const cx2 = mx0 + 6 + i * Math.round((mw - 16) / 3);
      rect(s, cx2 - 1, top + 4, 14, 26, INK); rect(s, cx2, top + 5, 12, 24, shade(p.metal, 0.75));
      for (let y = top + 8; y < top + 28; y += 5) { rect(s, cx2 + 1, y, 10, 1, shade(p.metal, 0.5)); for (let x = cx2 + 2; x < cx2 + 11; x += 3) put(s, x, y - 1, [hex(0x6aff8a), hex(0xff6ad0), hex(0x6ff3ff), hex(0xffd060)][(x + y) & 3]); }
    }
    counter(f, mx0, base - 12, mw, 12, hex(0xc8d0d8), shade(p.metal, 0.7));
    for (let x = mx0 + 4; x < mx0 + mw - 6; x += 8) { rect(f, x, base - 17, 4, 5, hex(0xaadde8)); rect(f, x, base - 15, 4, 3, [hex(0x6aff8a), hex(0xff6ad0), hex(0x6ff3ff)][(x >> 3) % 3]); }
    const sg = k.sign(f, mx0 + mw / 2, top - 8, 'STORES', SIGN_C.market, 'market');
    st.spot('market', mx0, sg.y - 1, mw, base - sg.y + 1);
  }

  // Survey holo-table (contracts) in front of the centerpiece.
  {
    const hx = st.mx(Math.round(W * 0.43), 0), by = Math.round(floorY(hx) + (B - floorY(hx)) * 0.62), rr = Math.max(14, Math.round(W * 0.045));
    ell(s, hx, by - 8, rr + 1, 4, INK); ell(s, hx, by - 8, rr, 3, p.trim); ell(s, hx, by - 8, rr - 3, 2, shade(p.accent, 0.5));
    rect(s, hx - 4, by - 6, 9, 7, INK); rect(s, hx - 3, by - 6, 7, 6, shade(p.metal, 0.7));
    const hc = SIGN_C.contracts;
    st.anim(1, (o, t) => {
      const a = t * 0.9, R = rr - 4, cy = by - 22;
      for (let i = 0; i < 24; i++) {
        const lat = ((i % 6) / 6 - 0.4) * Math.PI, lon = (Math.floor(i / 6) / 4) * TAU + a;
        const px = hx + Math.cos(lon) * Math.cos(lat) * R, py = cy + Math.sin(lat) * R * 0.9;
        if (Math.sin(lon) > -0.2) put(o, Math.round(px), Math.round(py), i & 1 ? hc : shade(hc, 0.6));
      }
      arc(o, hx, cy, R, Math.round(R * 0.9), shade(hc, 0.5));
      for (let i = 0; i < 4; i++) if (bayer(i, (t * 10) | 0) < 0.5) put(o, hx - 3 + i * 2, by - 10 - i * 3, shade(hc, 0.7));
    }, by - 1);
    rect(s, hx + rr - 3, by - 38, 2, 32, INK); rect(s, hx + rr - 2, by - 38, 1, 31, p.metal);
    const sg = k.sign(s, hx + rr - 2, by - 46, 'CONTRACTS', SIGN_C.contracts, W > 300 ? 'contracts' : undefined);
    st.lane(by + 1, hx - rr - 10, hx + rr + 10, 0, 3, Garb.Coat, 1, 0.6);
    st.spot('contracts', Math.min(hx - rr - 4, sg.x - 1), sg.y - 1, Math.max(rr * 2 + 8, sg.w + 2), by + 2 - sg.y + 1);
  }

  // People: scientists on the floor.
  st.lane(Math.round(floorY(cx) + 6), W * 0.08, W * 0.92, 0, 4, Garb.Coat, 0.2);
  const nearY = Math.round(floorY(cx) + (B - floorY(cx)) * 0.8);
  st.lane(nearY, st.mx(Math.round(W * 0.3), 0), st.mx(Math.round(W * 0.6), 0), 1, 2, Garb.Coat, 0.2);

  // Survey drones in the dome.
  for (let i = 0; i < 2; i++) {
    const ph = rnd() * 10, yy = T + 14 + rnd() * U * 0.18;
    st.anim(2, (o, t) => {
      const x = W * 0.5 + Math.sin(t * 0.17 + ph) * W * 0.38, y = yy + Math.sin(t * 1.3 + ph) * 3;
      sp.clear(); droneSprite(sp, ((t * 8) | 0) & 1, ((t + ph) % 1) < 0.6, p);
      sp.flush(o, x, y, Math.cos(t * 0.17 + ph) > 0 ? 1 : -1, true);
    });
  }
  // A ceiling lamp ring.
  for (let i = 1; i < 6; i++) k.lamp(s, Math.round(W * (i / 6)), domeY(W * (i / 6)) + 2, st.blink, 4);
  void hash2; void RC; void tankV;
}

function glowDot(s: Surf, x: number, y: number, r: number, c: number): void {
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) if (i * i + j * j <= r * r && bayer(x + i, y + j) < 0.5) put(s, x + i, y + j, c);
}

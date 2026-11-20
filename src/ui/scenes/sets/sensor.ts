/**
 * SENSOR ARRAY: a dark, cramped listening post. A low ceiling of ducts and
 * hanging cables presses down on a wall of screens around a great circular
 * sweep scope (CONTRACTS); operators sit at the console in its glow. A slit
 * window shows the big dish turning outside. The airlock and the shipyard
 * terminal are on the near wall, the pilot's ship waits behind the docking
 * viewport (REPAIR); the galley corner (vending machine, two stools, bunks) and
 * the supply lockers sit in the foreground.
 */
import { hex, mix, shade } from '../../../render/color';
import { INK, Sp, TAU, WHITE, arc, bayer, box3, dgrad, disc, ell, glow, hash2, line, put, rect, tint, type Rect, type Surf } from '../kit';
import { droneSprite } from '../actors';
import { counter, pipeH, screen, sitter, spaceView, stool, traffic } from '../props';
import { SIGN_C, type Stage } from '../stage';

const sp = new Sp();
const PHOS = hex(0x6aff8a);

export function buildSensor(st: Stage): void {
  const { W, H, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore;
  const T = st.top, B = st.bot, U = B - T;
  const cY = Math.round(T + U * 0.18), fy = Math.round(T + U * 0.66);
  const L = (x: number, w: number): number => st.mx(Math.round(x), Math.round(w));

  // Room: wall, low ceiling, floor grating; then the lights go down.
  k.wall(s, 0, cY, W, fy - cY, 0.4, 0.7);
  k.ceiling(s, 0, W, 0, cY, W / 2, cY + Math.round(U * 0.5), 1.4);
  rect(s, 0, cY, W, 3, INK); rect(s, 0, cY + 1, W, 1, shade(p.trim, 0.8));
  k.floor(s, 0, W, fy, H, W / 2, fy - Math.round((H - fy) * 1.6), 1.2, 0.2);
  for (let y = fy; y < H; y++) for (let x = (y & 1); x < W; x += 3) if (((x + y) % 6) === 0) s.color[y * W + x] = INK;
  rect(s, 0, fy, W, 1, INK);
  tint(s, 0, 0, W, H, 0.55);
  pipeH(s, 0, W, T + 2, 6, shade(p.metal, 0.5), 50);
  pipeH(s, 0, W, T + 11, 3, shade(hex(0x8a3a2a), 0.6), 36);
  for (let i = 0; i < 6; i++) { // hanging cable loops
    const xa = rnd() * W, xb = xa + 30 + rnd() * 60, y0 = cY - 2, sag = 6 + rnd() * 10;
    for (let x = Math.round(xa); x < xb; x++) put(s, x, Math.round(y0 + Math.sin(((x - xa) / (xb - xa)) * Math.PI) * sag), i & 1 ? hex(0x1a1a20) : hex(0x3a2a20));
  }
  for (let x = Math.round(W * 0.1); x < W; x += Math.round(W * 0.27)) { rect(s, x, cY - 3, 10, 2, hex(0x401010)); st.blink(x, cY - 3, hex(0xff4040), 0.15, x * 0.01, 0.95, 10, 1); }

  // Slit window with the dish turning outside.
  const slit: Rect = { x: L(W * 0.24, W * 0.3), y: cY + 5, w: Math.round(W * 0.3), h: Math.max(14, Math.round(U * 0.07)) };
  k.window(s, st.glass, slit, spaceView(st, false, false), null, 2);
  {
    const dx = slit.x + Math.round(slit.w * 0.6), dy = slit.y + Math.round(slit.h * 0.55), R = Math.max(5, slit.h - 6);
    const clip = { x: slit.x + 2, y: slit.y + 2, w: slit.w - 4, h: slit.h - 4 };
    st.anim(0, (o, t) => {
      const a = t * 0.15, rx = Math.max(1, Math.round(Math.abs(Math.cos(a)) * R));
      for (let y = -R; y <= R; y++) {
        const hw = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y * y) / (R * R))));
        for (let x = -hw; x <= hw; x++) {
          const px = dx + x, py = dy + y;
          if (px < clip.x || py < clip.y || px >= clip.x + clip.w || py >= clip.y + clip.h) continue;
          put(o, px, py, x * Math.sin(a) > 0 ? hex(0x8a92a0) : hex(0x5a6270));
        }
      }
      const fx = dx + Math.round(Math.sin(a) * R * 0.8);
      line(o, dx, dy, fx, dy - 2, hex(0x3a4250)); put(o, fx, dy - 2, hex(0xff4a3a));
      for (let y = dy + 1; y < clip.y + clip.h; y++) put(o, dx, y, hex(0x3a4250));
    });
  }

  // The sweep scope.
  const R = Math.max(24, Math.round(Math.min(W * 0.15, (fy - 12 - (slit.y + slit.h + 6)) / 2)));
  const scx = L(W * 0.38, 0), scy = Math.round(slit.y + slit.h + 6 + R);
  {
    disc(s, scx, scy, R + 6, INK); disc(s, scx, scy, R + 5, shade(p.trim, 0.7)); disc(s, scx, scy, R + 3, shade(p.trim, 0.45));
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; put(s, scx + Math.round(Math.cos(a) * (R + 4)), scy + Math.round(Math.sin(a) * (R + 4)), i % 6 === 0 ? p.accent : shade(p.trim, 1.1)); }
    disc(s, scx, scy, R, hex(0x041a0c));
    for (let y = -R; y <= R; y++) for (let x = -R; x <= R; x++) { const d = Math.hypot(x, y) / R; if (d < 1 && bayer(scx + x, scy + y) < (1 - d) * 0.35) put(s, scx + x, scy + y, hex(0x0a3a1a)); }
    for (const rr of [0.33, 0.66, 1]) arc(s, scx, scy, Math.round(R * rr) - (rr === 1 ? 1 : 0), Math.round(R * rr) - (rr === 1 ? 1 : 0), shade(PHOS, 0.35));
    rect(s, scx - R, scy, 2 * R, 1, shade(PHOS, 0.25)); rect(s, scx, scy - R, 1, 2 * R, shade(PHOS, 0.25));
    glow(s, scx, scy, R * 1.6, R * 1.4, PHOS, 0.22);
    const blips: [number, number][] = [];
    for (let i = 0; i < 6; i++) blips.push([rnd() * TAU, 0.2 + rnd() * 0.75]);
    st.anim(0, (o, t) => {
      const a = (t * 0.9) % TAU;
      for (let tr = 0; tr < 10; tr++) {
        const aa = a - tr * 0.07, c = tr === 0 ? hex(0xc0ffc8) : tr < 3 ? PHOS : shade(PHOS, 0.5);
        const ca = Math.cos(aa), sa = Math.sin(aa);
        for (let i = 2; i < R; i += tr < 2 ? 1 : 2) put(o, scx + Math.round(ca * i), scy + Math.round(sa * i), c);
      }
      for (const [ba, br] of blips) {
        const age = ((a - ba) % TAU + TAU) % TAU;
        if (age < 3.5) {
          const bx = scx + Math.round(Math.cos(ba) * br * R), by = scy + Math.round(Math.sin(ba) * br * R);
          const c = age < 0.5 ? WHITE : age < 1.5 ? PHOS : shade(PHOS, 0.5);
          put(o, bx, by, c); if (age < 1.5) { put(o, bx + 1, by, c); put(o, bx, by + 1, c); }
        }
      }
    });
  }

  // Console desk with operators in the glow.
  {
    const dw = Math.round(R * 2.6), dx = scx - (dw >> 1), dy = fy - 4;
    for (let i = 0; i < 3; i++) {
      const ox = dx + Math.round(dw * (0.2 + i * 0.3));
      sitter(s, ox, dy + 2, i === 1 ? (st.race + 4) % 9 : st.race, i + 1, i & 1 ? -1 : 1);
      glow(s, ox, dy - 8, 8, 6, PHOS, 0.4);
    }
    counter(s, dx, dy, dw, 7, shade(p.metal, 0.9), shade(p.metal, 0.45));
    for (let x = dx + 3; x < dx + dw - 3; x += 3) put(s, x, dy + 3, hash2(x, 1, 2) < 0.3 ? PHOS : hash2(x, 2, 2) < 0.2 ? hex(0xffd060) : shade(p.metal, 0.3));
    const sg = k.sign(s, scx, dy + 1, 'CONTRACTS', SIGN_C.contracts, 'contracts');
    const y0 = scy - R - 6;
    st.spot('contracts', Math.min(scx - R - 6, sg.x), y0 - 1, Math.max(2 * R + 12, sg.w), sg.y + sg.h - y0 + 2);
    // floor hatch lit from below, cable runs to it, a crate stack
    const hx = scx + (st.mirror ? -1 : 1) * Math.round(R * 0.4), hy = Math.round(fy + (B - fy) * 0.55), hw = Math.max(28, Math.round(W * 0.1));
    rect(s, hx - (hw >> 1) - 1, hy - 1, hw + 2, 12, INK);
    rect(s, hx - (hw >> 1), hy, hw, 10, hex(0x0a1810));
    glow(s, hx, hy + 5, hw * 0.7, 9, PHOS, 0.45);
    for (let x = hx - (hw >> 1) + 2; x < hx + (hw >> 1); x += 4) rect(f, x, hy, 1, 10, shade(p.metal, 0.6));
    rect(f, hx - (hw >> 1) - 1, hy - 1, hw + 2, 1, shade(p.metal, 0.9)); rect(f, hx - (hw >> 1) - 1, hy + 10, hw + 2, 1, shade(p.metal, 0.4));
    for (let c = 0; c < 3; c++) { const x0 = dx + 10 + c * 8, y0c = dy + 7; for (let q = 0; q <= 1; q += 0.02) { const xx = x0 + (hx - (hw >> 1) + 4 + c * 6 - x0) * q, yy = y0c + (hy - y0c) * q + Math.sin(q * 3.14) * 3; put(s, Math.round(xx), Math.round(yy), c === 1 ? hex(0x8a3a2a) : hex(0x1a1a22)); } }
    st.anim(0, (o, t) => { if (((t * 2) | 0) & 1) put(o, hx, hy + 5, WHITE); });
  }

  // Docking viewport: the pilot's ship waits outside.
  {
    const sw0 = Math.max(100, Math.min(160, Math.round(W * 0.33)));
    const winW = Math.max(sw0 + 16, Math.round(W * 0.38));
    const wx = L(W - winW - 4, winW), wy0 = slit.y, wy1 = fy - 4;
    const ship: Rect = { x: 0, y: 0, w: sw0, h: Math.round(sw0 / 2) };
    const place = (): void => { ship.h = Math.round(ship.w / 2); ship.x = Math.round(wx + (winW - ship.w) / 2); ship.y = wy1 - 6 - Math.round(ship.h * 0.85); };
    const fits = (): boolean => {
      const t = 3, iw = winW - 2 * t, ih = wy1 - wy0 - 2 * t;
      const bx = ship.x - wx - t, by = ship.y - Math.round(ship.h * 0.3) - wy0 - t, bw = ship.w, bh = Math.round(ship.h * 0.95);
      for (const [qx, qy] of [[0, 0], [1, 0], [0.5, 0], [0, 1], [1, 1], [0, 0.5], [1, 0.5]]) if (!k.inside(Math.round(bx + qx * (bw - 1)), Math.round(by + qy * (bh - 1)), iw, ih)) return false;
      return true;
    };
    place();
    for (let g = 0; g < 30 && !fits() && ship.w > 100; g++) { ship.w -= 4; place(); }
    st.ship = ship;
    const keel = ship.y + Math.round(ship.h * 0.6);
    const view = spaceView(st, true, true);
    const win: Rect = { x: wx, y: wy0, w: winW, h: wy1 - wy0 };
    k.window(s, st.glass, win, (o, r) => {
      view(o, r);
      const ax = st.mirror ? r.x + r.w : r.x;
      for (let j = -3; j <= 3; j++) line(o, ax, keel + 8 + j, ship.x + ship.w / 2, keel + 3 + j, j === -3 ? shade(p.metal, 1.2) : j === 3 ? INK : shade(p.metal, 0.6));
      box3(o, Math.round(ship.x + ship.w * 0.2), keel, Math.round(ship.w * 0.6), 3, shade(p.metal, 0.8));
    }, { x: ship.x - 4, y: ship.y - Math.round(ship.h * 0.35), w: ship.w + 8, h: Math.round(ship.h * 1.1) + 4 }, 3);
    traffic(st, { x: win.x + 4, y: win.y + 4, w: win.w - 8, h: Math.round(win.h * 0.3) }, 1);
    const ph = rnd() * 9;
    st.anim(0, (o, t) => {
      const a = t * 0.4 + ph, x = ship.x + ship.w / 2 + Math.cos(a) * ship.w * 0.4, y = ship.y + Math.sin(a * 1.7) * 4;
      sp.clear(); droneSprite(sp, ((t * 8) | 0) & 1, true, p); sp.flush(o, x, y, Math.sin(a) > 0 ? -1 : 1, true, { x: win.x + 3, y: win.y + 3, w: win.w - 6, h: win.h - 6 });
    });
    const rs = k.sign(s, win.x + win.w / 2, win.y + win.h + 2 < fy - 9 ? win.y + win.h + 2 : win.y - 11 > cY ? win.y - 11 : win.y + 4, 'REPAIR', SIGN_C.repair, 'repair');
    const y0 = Math.min(rs.y - 1, win.y);
    st.spot('repair', win.x, y0, win.w, Math.max(win.y + win.h, rs.y + rs.h) - y0 + 1);
  }

  // Near wall: airlock below, shipyard terminal above.
  {
    const aw = Math.max(32, Math.round(W * 0.12)), ax = L(W * 0.025, aw);
    const ah = Math.max(30, Math.round((fy - cY) * 0.45));
    const r: Rect = { x: ax, y: fy - ah, w: aw, h: ah };
    k.door(s, r);
    disc(s, ax + (aw >> 1), r.y + (ah >> 1), Math.max(4, (aw >> 2) + 1), INK);
    disc(s, ax + (aw >> 1), r.y + (ah >> 1), Math.max(3, aw >> 2), shade(p.metal, 0.8));
    for (let i = 0; i < 4; i++) { const a = i * (TAU / 4) + 0.4; line(s, ax + (aw >> 1), r.y + (ah >> 1), ax + (aw >> 1) + Math.round(Math.cos(a) * (aw >> 2)), r.y + (ah >> 1) + Math.round(Math.sin(a) * (aw >> 2)), INK); }
    const sg = k.sign(s, ax + aw / 2, r.y - 11, 'LAUNCH', SIGN_C.launch, aw > 40 ? 'launch' : undefined);
    st.blink(ax + 2, r.y + 2, SIGN_C.launch, 1.1, 0, 0.5, 2, 2);
    st.spot('launch', Math.min(ax, sg.x), sg.y - 1, Math.max(aw, sg.w), fy - sg.y + 1);
    const ty0 = slit.y, ty1 = sg.y - 3;
    if (st.has.has('shipyard') && ty1 - ty0 >= 24) {
      const tw = Math.max(aw, 44), tx = L(W * 0.025, tw);
      const tr: Rect = { x: tx, y: ty0 + 10, w: tw, h: ty1 - ty0 - 10 };
      rect(s, tr.x - 2, tr.y - 2, tr.w + 4, tr.h + 4, INK); rect(s, tr.x - 1, tr.y - 1, tr.w + 2, tr.h + 2, shade(p.trim, 0.6));
      dgrad(s, tr.x, tr.y, tr.w, tr.h, hex(0x061a30), hex(0x1a4a7a), 3);
      const mx = tr.x + tr.w / 2, my = tr.y + tr.h / 2, hl = hex(0x8fe8ff);
      line(s, mx - 12, my, mx + 8, my - 4, hl); line(s, mx - 12, my, mx + 8, my + 4, hl); line(s, mx + 8, my - 4, mx + 12, my, hl); line(s, mx + 8, my + 4, mx + 12, my, hl);
      screen(st, { x: tr.x + 2, y: tr.y + tr.h - 4, w: tr.w - 4, h: 3 }, 'scan', hl);
      glow(s, mx, my, tr.w, tr.h, hl, 0.15);
      k.sign(s, mx, ty0, 'SHIPYARD', SIGN_C.shipyard, tw > 50 ? 'shipyard' : undefined);
      st.spot('shipyard', Math.min(tr.x, Math.round(mx - 25)), ty0 - 1, Math.max(tr.w, 50), tr.y + tr.h + 2 - ty0 + 1);
    }
  }

  // Screen wall either side of the scope.
  {
    const kinds: ('trace' | 'bars' | 'scan' | 'text' | 'map')[] = ['trace', 'bars', 'text', 'map', 'scan'];
    const sw = Math.max(16, Math.round(W * 0.05)), sh = Math.max(11, Math.round(sw * 0.65));
    const rows = Math.max(2, Math.floor((fy - 30 - (slit.y + slit.h + 4)) / (sh + 4)));
    for (const side of [-1, 1]) {
      for (let c = 0; c < 2; c++) for (let r = 0; r < rows; r++) {
        const x = scx + side * (R + 12 + c * (sw + 4)) - (side < 0 ? sw : 0), y = slit.y + slit.h + 6 + r * (sh + 4);
        if (x < 4 || x + sw > W - 4) continue;
        if (st.hot.some((h) => x < h.x + h.w + 2 && h.x - 2 < x + sw && y < h.y + h.h + 2 && h.y - 2 < y + sh)) continue;
        const kc = [PHOS, hex(0x6ff3ff), hex(0xffd060), hex(0xff6a4a)][(r + c + (side > 0 ? 1 : 0)) & 3];
        screen(st, { x, y, w: sw, h: sh }, kinds[(r * 2 + c + (side > 0 ? 3 : 0)) % kinds.length], kc, shade(p.trim, 0.6));
        glow(s, x + sw / 2, y + sh / 2, sw, sh, kc, 0.15);
      }
    }
  }

  // Galley corner: vending machine, two stools, bunks.
  {
    const gw = Math.max(70, Math.round(W * 0.25)), gx = L(W * 0.02, gw), base = B - 3, top = fy + 15;
    const vm: Rect = { x: gx + 3, y: top + 6, w: Math.max(18, Math.round(gw * 0.3)), h: base - top - 8 };
    rect(f, vm.x - 1, vm.y - 1, vm.w + 2, vm.h + 2, INK); rect(f, vm.x, vm.y, vm.w, vm.h, hex(0x8a2a3a));
    const pan: Rect = { x: vm.x + 2, y: vm.y + 3, w: vm.w - 7, h: vm.h - 12 };
    rect(f, pan.x, pan.y, pan.w, pan.h, hex(0x1a0a10));
    for (let y = pan.y + 2; y < pan.y + pan.h - 1; y += 4) for (let x = pan.x + 1; x < pan.x + pan.w - 1; x += 3) rect(f, x, y, 2, 2, [hex(0xff6ad0), hex(0x6aff8a), hex(0xffd060), hex(0x6ff3ff)][(x + y) & 3]);
    rect(f, vm.x + vm.w - 4, vm.y + 6, 2, 6, hex(0x3a3a3a)); rect(f, pan.x, vm.y + vm.h - 6, pan.w, 3, INK);
    glow(s, vm.x + vm.w / 2, vm.y + vm.h / 2, vm.w * 1.2, vm.h * 0.8, hex(0xff6ad0), 0.35);
    st.blink(pan.x, pan.y, hex(0xffe0f0), 0.7, 0.2, 0.15, pan.w, 1);
    const bx = vm.x + vm.w + 4, bw = gx + gw - bx - 2;
    for (let i = 0; i < 2; i++) { const by = top + 2 + i * 12; rect(s, bx - 1, by - 1, bw + 2, 8, INK); rect(s, bx, by, bw, 6, shade(p.metal, 0.5)); rect(s, bx + 1, by + 1, bw - 2, 3, hex(0x4a5a7a)); rect(s, bx + 2, by + 1, 5, 2, hex(0xd8d8d0)); }
    for (let i = 0; i < 2; i++) stool(f, bx + 6 + i * 12, base, shade(p.metal, 1.1));
    sitter(f, bx + 6, base - 1, (st.race + 6) % 9, 4, 1);
    const sg = k.sign(f, gx + gw / 2, top - 6, 'GALLEY', SIGN_C.bar, 'bar');
    st.spot('bar', gx, sg.y - 1, gw, base - sg.y + 1);
  }

  // Supply lockers under the viewport.
  {
    const lw = Math.max(76, Math.round(W * 0.3)), lx = L(W - lw - 8, lw), base = B - 3, top = fy + 14;
    const n = Math.max(3, Math.floor(lw / 16));
    for (let i = 0; i < n; i++) {
      const x = lx + Math.round((i * lw) / n), w = Math.round(lw / n) - 2;
      rect(f, x - 1, top - 1, w + 2, base - top + 2, INK);
      dgrad(f, x, top, w, base - top, shade(p.metal, 0.75), shade(p.metal, 0.45), 2);
      for (let y = top + 3; y < top + 9; y += 2) rect(f, x + 2, y, w - 4, 1, shade(p.metal, 0.3));
      put(f, x + w - 3, top + Math.round((base - top) * 0.5), i === 1 ? hex(0x6aff8a) : hex(0xff4a3a));
      if (i === n - 1 && st.variant !== 1) { rect(f, x + 1, top + 12, w - 2, base - top - 14, hex(0x0a0a10)); for (let y = top + 14; y < base - 3; y += 4) box3(f, x + 2, y, w - 5, 2, [hex(0x8a8a98), hex(0xd08030), hex(0x4a7ad0)][(y >> 2) % 3]); }
    }
    const sg = k.sign(f, lx + lw / 2, top - 12, 'STORES', SIGN_C.market, 'market');
    st.spot('market', lx, sg.y - 1, lw, base - sg.y + 1);
  }

  st.lane(fy + 4, W * 0.2, W * 0.8, 0, 2, 0, 0.3);
  void ell; void mix;
}

export type { Surf };

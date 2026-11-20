/**
 * REFINERY: heavy industry under a soot-dark roof. A furnace mouth in the
 * race's arch glows at one end, where a ladle on the crane rail tips a molten
 * pour on a cycle into a glowing runnel; cracking towers climb out of the
 * roof; a catwalk runs over the bar shack, the shift office and the launch
 * door, with the porthole above it showing the flare stack outside. In front,
 * the ore exchange counter and the pilot's ship on a fuelling pad with its
 * hoses coupled. Steam bursts, heat shimmer, hooded workers.
 */
import { hex, mix, shade } from '../../../render/color';
import { HAZ, INK, Sp, WHITE, bayer, box3, dgrad, disc, ell, glow, hash2, line, put, rect, tint, type Rect, type Surf } from '../kit';
import { Garb, walkerSprite } from '../actors';
import { barrel, bottles, counter, crates, hazard, loaderRun, pipeH, pipeV, screen, spaceView, steam, tankV } from '../props';
import { SIGN_C, type Stage } from '../stage';

const sp = new Sp();
const MOLTEN = hex(0xff8a20), HOT = hex(0xffe070), EMBER = hex(0xc03a10);

/** A valve wheel on a pipe. */
function valve(s: Surf, x: number, y: number, c: number): void {
  disc(s, x, y, 3, INK); disc(s, x, y, 2, c); put(s, x, y, INK);
  line(s, x - 2, y, x + 2, y, shade(c, 0.6)); line(s, x, y - 2, x, y + 2, shade(c, 0.6));
}

export function buildRefinery(st: Stage): void {
  const { W, H, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore;
  const T = st.top, B = st.bot, U = B - T;
  const fy = Math.round(T + U * 0.58);
  const cy = Math.round(T + U * 0.36);
  const L = (x: number, w: number): number => st.mx(Math.round(x), Math.round(w));

  // Soot-dark hall.
  k.wall(s, 0, 0, W, fy, 0.9, 0.55);
  for (let y = 0; y < fy; y++) for (let x = 0; x < W; x++) if (hash2(x >> 2, y >> 2, 31) < 0.18 && bayer(x, y) < 0.5) s.color[y * W + x] = shade(s.color[y * W + x], 0.75);

  // Cracking towers out through the roof.
  const tx0 = L(W * 0.33, W * 0.24);
  const nT = st.variant === 1 ? 2 : 3;
  for (let i = 0; i < nT; i++) {
    const tw = Math.round(W * (0.045 + (i === 1 ? 0.02 : 0))), tx = tx0 + Math.round(i * W * 0.075);
    tankV(s, tx, -6, tw, fy + 6, mix(p.metal, hex(0x8a8a98), 0.5));
    for (let y = 8; y < fy; y += 5) put(s, tx + tw + 1, y, shade(p.metal, 0.5));
    rect(s, tx + tw + 1, 0, 1, fy, INK); rect(s, tx + tw + 3, 0, 1, fy, INK);
    for (let y = T + 10 + i * 9; y < fy - 10; y += 34) { rect(s, tx - 2, y, tw + 4, 3, INK); rect(s, tx - 1, y, tw + 2, 2, HAZ); }
  }
  // Pipe runs and valves across the upper wall.
  pipeH(s, 0, W, T + 6, 6, mix(p.metal, hex(0xd08030), 0.4), 40);
  pipeH(s, 0, W, T + 16, 4, mix(p.metal, hex(0x8a8a98), 0.5), 34);
  for (let x = Math.round(W * 0.1); x < W; x += Math.round(W * 0.23)) { pipeV(s, x, T + 16, fy, 4, mix(p.metal, hex(0x8a8a98), 0.5), 26); valve(s, x + 2, Math.round(T + U * 0.25), hex(0xc03a30)); steam(st, x + 2, Math.round(T + U * 0.25) - 3, 18, hex(0xd8d8e0), 0.5 + rnd() * 0.4, 2); }

  // Furnace mouth in the race's arch, pour from the ladle.
  const fw = Math.max(70, Math.round(W * 0.27)), fx = L(W * 0.03, fw), fh = Math.round((fy - T) * 0.62);
  const fur: Rect = { x: fx, y: fy - fh, w: fw, h: fh };
  glow(s, fx + fw / 2, fy - fh * 0.4, fw * 1.1, fh * 1.1, MOLTEN, 0.45);
  k.opening(s, { x: fx - 6, y: fur.y - 6, w: fw + 12, h: fh + 6 }, (o, r) => {
    k.wall(o, r.x, r.y, r.w, r.h, 0, 0.5);
  }, 6, true, false);
  k.opening(s, fur, (o, r) => {
    dgrad(o, r.x, r.y, r.w, r.h, EMBER, HOT, 4);
    for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (hash2(x >> 1, y >> 1, 7) < 0.035) put(o, x, y, hash2(x, y, 8) < 0.5 ? WHITE : HOT);
    for (let x = r.x; x < r.x + r.w; x += 7) rect(o, x, r.y + r.h - 6, 3, 6, INK);
  }, 3, true, true);
  hazard(s, fx - 6, fy - 3, fw + 12, 3, 2);
  {
    // crucible mold and the glowing runnel across the floor
    const mx = fx + (st.mirror ? 10 : fw - 22), my = fy + 10;
    rect(s, mx - 1, my - 7, 14, 8, INK); rect(s, mx, my - 6, 12, 6, shade(p.metal, 0.6)); rect(s, mx + 1, my - 5, 10, 2, MOLTEN);
    const rx1 = st.mirror ? 4 : Math.round(W * 0.5);
    for (let x = Math.min(mx + 6, rx1); x < Math.max(mx + 6, rx1); x++) { put(s, x, my + 1, INK); put(s, x, my + 2, MOLTEN); put(s, x, my + 3, EMBER); }
    glow(s, (mx + rx1) / 2, my + 2, Math.abs(rx1 - mx) / 2 + 6, 6, MOLTEN, 0.5);
    const lx = mx + 6, ly = fur.y - 8;
    rect(s, Math.min(lx, fx) - 10, ly - 12, Math.abs(lx - fx) + 40, 3, INK);
    rect(s, Math.min(lx, fx) - 10, ly - 11, Math.abs(lx - fx) + 40, 1, HAZ);
    st.anim(1, (o, t) => {
      const cyc = (t * 0.12) % 1, tilt = cyc > 0.3 && cyc < 0.7 ? Math.min(1, (cyc - 0.3) * 8, (0.7 - cyc) * 8) : 0;
      line(o, lx - 3, ly - 10, lx - 3, ly - 3, INK); line(o, lx + 3, ly - 10, lx + 3, ly - 3, INK);
      const dx = Math.round(tilt * 3);
      for (let j = 0; j < 7; j++) rect(o, lx - 4 + Math.round((j / 7) * dx), ly - 3 + j, 9 - j, 1, j === 0 ? MOLTEN : j < 2 ? shade(p.metal, 1.2) : shade(p.metal, 0.6));
      if (tilt > 0.6) {
        for (let y = ly + 1; y < my - 5; y++) { put(o, lx + 4, y, ((y + (t * 30 | 0)) & 3) ? HOT : MOLTEN); put(o, lx + 5, y, MOLTEN); }
        put(o, lx + 4 + ((t * 20 | 0) % 3), my - 7, WHITE);
      }
    }, fy);
    // heat shimmer above the mouth
    const sx0 = Math.max(0, fx), sx1 = Math.min(W, fx + fw), sy0 = Math.max(0, fur.y - 18), sy1 = fur.y + 6;
    st.anim(2, (o, t) => {
      for (let y = sy0; y < sy1; y++) {
        const sh = Math.round(Math.sin(y * 0.7 + t * 6) * 0.9);
        if (!sh) continue;
        const row = y * W;
        if (sh > 0) o.color.copyWithin(row + sx0 + 1, row + sx0, row + sx1 - 1); else o.color.copyWithin(row + sx0, row + sx0 + 1, row + sx1);
      }
    });
  }

  // Catwalk over the right half, the porthole and the cabins under it.
  const cwx0 = L(W * 0.4, W * 0.6), cwx1 = cwx0 + Math.round(W * 0.6);
  rect(s, cwx0, cy, cwx1 - cwx0, 4, INK); rect(s, cwx0, cy + 1, cwx1 - cwx0, 2, shade(p.metal, 0.8)); rect(s, cwx0, cy + 1, cwx1 - cwx0, 1, shade(p.metal, 1.2));
  for (let x = cwx0 + 10; x < cwx1; x += 40) { rect(s, x - 1, cy + 4, 4, fy - cy - 4, INK); rect(s, x, cy + 4, 2, fy - cy - 4, shade(p.metal, 0.6)); }
  k.railing(f, cwx0, cwx1, cy, 7);
  st.lane(cy, cwx0 + 4, cwx1 - 4, 0, 3, Garb.Hood, 0.2, 0.7);

  // Porthole with the flare stack outside.
  {
    const pw = Math.max(44, Math.round(W * 0.15)), ph = Math.min(pw, cy - T - 12);
    const px = L(W * 0.84 - pw, pw), py = T + 6;
    const view = spaceView(st, false, true);
    const fsx = px + Math.round(pw * 0.62), fsy = py + Math.round(ph * 0.35);
    k.window(s, st.glass, { x: px, y: py, w: pw, h: ph }, (o, r) => {
      view(o, r);
      for (let y = fsy; y < r.y + r.h; y++) { rect(o, fsx - 2, y, 5, 1, shade(p.metal, 0.4)); put(o, fsx - 2, y, shade(p.metal, 0.6)); }
      for (let y = fsy + 4; y < r.y + r.h; y += 6) line(o, fsx - 4, y, fsx + 4, y + 5, shade(p.metal, 0.35));
      for (let y = r.y; y < r.y + r.h; y++) for (let x = r.x; x < r.x + r.w; x++) if (hash2(x >> 1, y >> 1, 77) < 0.25 && bayer(x, y) < 0.45) put(o, x, y, mix(o.color[y * o.width + x], hex(0x4a3a20), 0.6));
    }, null, 3);
    st.anim(0, (o, t) => {
      const fr = (t * 12) | 0;
      for (let i = 0; i < 9; i++) {
        const hgt = 4 + ((hash2(fr, i, 3) * 7) | 0);
        const xx = fsx - 2 + (i % 5), top = fsy - hgt + (i > 4 ? 2 : 0);
        for (let y = top; y < fsy; y++) put(o, xx, y, y < top + 2 ? HOT : y < fsy - 2 ? MOLTEN : EMBER);
      }
    });
  }

  // Under the catwalk: bar shack, shift office, launch door (side by side).
  const slots = [0.42, 0.6, 0.78].map((v) => L(W * v, W * 0.16));
  const slotW = Math.max(36, Math.round(W * 0.16)), under = fy - cy - 6;
  const [barX, jobX, launchX] = st.mirror ? [slots[0], slots[1], slots[2]] : slots;
  {
    const r: Rect = { x: barX, y: cy + 6, w: slotW, h: under };
    rect(s, r.x - 1, r.y - 1, r.w + 2, r.h + 1, INK);
    for (let y = r.y; y < r.y + r.h; y += 4) rect(s, r.x, y, r.w, 4, [hex(0x5a4a3a), hex(0x4a3a2a), hex(0x6a5a40)][(y >> 2) % 3]);
    const hx = r.x + 4, hw = r.w - 8, hy = r.y + 10, hh = r.h - 16;
    rect(s, hx, hy, hw, hh, hex(0x2a0c08)); glow(s, hx + hw / 2, hy + hh / 2, hw * 0.6, hh * 0.6, hex(0xff5a8a), 0.35);
    bottles(s, hx + 1, hy + 6, hw - 2, rnd, hex(0x3a1008));
    walk(s, hx + (hw >> 1), hy + hh - 1, st.race, Garb.Apron);
    counter(s, hx - 1, hy + hh - 5, hw + 2, 5, hex(0x7a4a2a), hex(0x4a2a18));
    const sg = k.sign(s, r.x + r.w / 2, r.y + 1, 'BAR', SIGN_C.bar, 'bar');
    st.blink(sg.x, sg.y, SIGN_C.bar, 2.3, 0.1, 0.85, sg.w, 1);
    st.spot('bar', r.x, r.y, r.w, r.h);
  }
  {
    const r: Rect = { x: jobX, y: cy + 6, w: slotW, h: under };
    rect(s, r.x - 1, r.y - 1, r.w + 2, r.h + 1, INK); k.wall(s, r.x, r.y, r.w, r.h, 0, 0.75);
    const dr: Rect = { x: r.x + 3, y: r.y + r.h - 22, w: 13, h: 22 };
    k.door(s, dr);
    const bd: Rect = { x: r.x + 19, y: r.y + 12, w: r.w - 22, h: r.h - 16 };
    rect(s, bd.x - 1, bd.y - 1, bd.w + 2, bd.h + 2, INK); rect(s, bd.x, bd.y, bd.w, bd.h, hex(0x2a3a2a));
    for (let y = bd.y + 2; y < bd.y + bd.h - 2; y += 3) rect(s, bd.x + 2, y, Math.max(2, bd.w - 4 - ((hash2(y, 1, 3) * 8) | 0)), 1, shade(SIGN_C.contracts, 0.55));
    disc(s, r.x + r.w - 8, r.y + 8, 3, INK); disc(s, r.x + r.w - 8, r.y + 8, 2, WHITE);
    st.anim(0, (o, t) => { const a = t * 0.5; line(o, r.x + r.w - 8, r.y + 8, r.x + r.w - 8 + Math.round(Math.cos(a) * 2), r.y + 8 + Math.round(Math.sin(a) * 2), INK); });
    k.sign(s, r.x + r.w / 2 - 4, r.y + 1, 'JOBS', SIGN_C.contracts, 'contracts');
    st.spot('contracts', r.x, r.y, r.w, r.h);
  }
  {
    const r: Rect = { x: launchX, y: cy + 6, w: slotW, h: under };
    k.door(s, r);
    const m = r.x + (r.w >> 1);
    for (let q = 0; q < 2; q++) { const yy = r.y + r.h - 14 + q * 4; line(s, m - 4, yy + 3, m, yy, SIGN_C.launch); line(s, m + 4, yy + 3, m, yy, SIGN_C.launch); }
    k.sign(s, m, r.y + 5, 'LAUNCH', SIGN_C.launch, r.w > 44 ? 'launch' : undefined);
    st.blink(r.x + 2, r.y + 2, hex(0xff4a3a), 1.2, 0, 0.5, 2, 2);
    st.spot('launch', r.x, r.y, r.w, r.h);
  }
  // Up on the catwalk: the tug yard office, or a valve manifold.
  {
    const ow = Math.max(44, Math.round(W * 0.16)), ox = st.mirror ? L(W * 0.44, ow) - 0 : L(W * 0.44, ow), oy = T + 8, oh = cy - oy - 1;
    if (st.has.has('shipyard') && oh >= 22) {
      rect(s, ox - 1, oy - 1, ow + 2, oh + 2, INK); k.wall(s, ox, oy, ow, oh, 0.1, 0.85);
      const win: Rect = { x: ox + 4, y: oy + 12, w: ow - 8, h: oh - 15 };
      rect(s, win.x - 1, win.y - 1, win.w + 2, win.h + 2, INK);
      dgrad(s, win.x, win.y, win.w, win.h, hex(0x061a30), hex(0x1a5a8a), 3);
      const mx = win.x + win.w / 2, my = win.y + win.h / 2, hl = hex(0x8fe8ff);
      line(s, mx - 12, my, mx + 8, my - 4, hl); line(s, mx - 12, my, mx + 8, my + 4, hl); line(s, mx + 8, my - 4, mx + 12, my, hl); line(s, mx + 8, my + 4, mx + 12, my, hl);
      k.sign(s, ox + ow / 2, oy + 2, 'SHIPYARD', SIGN_C.shipyard, ow > 50 ? 'shipyard' : undefined);
      st.spot('shipyard', ox, oy, ow, oh);
    } else {
      for (let i = 0; i < 3; i++) { pipeV(s, ox + 6 + i * 12, T + 20, cy, 5, mix(p.metal, hex(0xd08030), 0.3 * i), 14); valve(s, ox + 8 + i * 12, T + 30 + i * 8, hex(0xc03a30)); }
    }
  }

  // Floor: grimy plates with soot.
  k.floor(s, 0, W, fy, H, W / 2, fy - Math.round((H - fy) * 1.0), 1, 0.3);
  tint(s, 0, fy, W, H - fy, 0.72);
  for (let y = fy; y < H; y++) for (let x = 0; x < W; x++) if (hash2(x >> 3, y >> 2, 13) < 0.2 && bayer(x, y) < 0.4) s.color[y * W + x] = shade(s.color[y * W + x], 0.7);
  rect(s, 0, fy, W, 1, INK);
  glow(s, fx + fw / 2, fy + 8, fw * 0.9, 18, MOLTEN, 0.35);

  // The pilot's ship on the fuelling pad, hoses coupled.
  const sw = Math.max(100, Math.min(165, Math.round(W * 0.36))), shh = Math.round(sw / 2);
  const keel = B - 12;
  const ship: Rect = { x: st.mx(W - sw - 8, sw), y: keel - Math.round(shh * 0.6), w: sw, h: shh };
  st.ship = ship;
  {
    const pcx = ship.x + sw / 2, rx = Math.round(sw * 0.55), ry = Math.max(8, Math.round(shh * 0.24));
    ell(s, Math.round(pcx), keel + 2, rx + 2, ry + 2, INK);
    ell(s, Math.round(pcx), keel + 2, rx, ry, shade(p.metal, 0.55));
    for (let a = 0; a < 6.283; a += 0.05) { const x = Math.round(pcx + Math.cos(a) * (rx - 3)), y = Math.round(keel + 2 + Math.sin(a) * (ry - 2)); put(s, x, y, ((a * 6) | 0) & 1 ? HAZ : INK); }
    glow(s, pcx, keel + 1, sw * 0.42, 4, INK, 0.8);
    const mfx = st.mirror ? ship.x + sw + 4 : ship.x - 14, mfy = keel - 26;
    box3(s, mfx, mfy, 12, 26, hex(0xc03a30));
    for (let y = mfy + 3; y < mfy + 24; y += 5) rect(s, mfx + 2, y, 8, 2, shade(hex(0xc03a30), 0.6));
    valve(s, mfx + 6, mfy + 6, HAZ);
    for (let hI = 0; hI < 2; hI++) {
      const sx0 = st.mirror ? mfx : mfx + 12, sy0 = mfy + 10 + hI * 8;
      const ex = ship.x + sw * (st.mirror ? 0.7 - hI * 0.15 : 0.3 + hI * 0.15), ey = keel - 2;
      for (let q = 0; q <= 1; q += 0.02) {
        const x = sx0 + (ex - sx0) * q, y = sy0 + (ey - sy0) * q + Math.sin(q * Math.PI) * 10;
        rect(s, Math.round(x) - 1, Math.round(y) - 1, 3, 3, INK);
      }
      for (let q = 0; q <= 1; q += 0.02) {
        const x = sx0 + (ex - sx0) * q, y = sy0 + (ey - sy0) * q + Math.sin(q * Math.PI) * 10;
        put(s, Math.round(x), Math.round(y), hI ? hex(0x3a3a3a) : hex(0x5a4a2a));
      }
    }
    const rs = k.sign(s, ship.x + sw / 2, Math.max(fy + 4, ship.y - Math.round(shh * 0.4) - 12), 'REPAIR', SIGN_C.repair, 'repair');
    st.blink(mfx + 4, mfy - 3, hex(0xff4a3a), 0.9, 0, 0.5, 4, 2);
    st.spot('repair', ship.x - 6, rs.y - 1, sw + 12, keel + ry + 2 - rs.y + 1);
  }

  // The ore exchange in front.
  {
    const mw = Math.max(80, Math.round(W * 0.3)), mx0 = st.mx(6, mw), base = B - 3;
    const bd: Rect = { x: mx0 + 4, y: base - 40, w: mw - 8, h: 20 };
    rect(s, bd.x - 2, bd.y - 2, bd.w + 4, bd.h + 4, INK); rect(s, bd.x - 1, bd.y - 1, bd.w + 2, bd.h + 2, shade(p.metal, 0.7));
    screen(st, bd, 'text', SIGN_C.market);
    st.anim(2, (o, t) => {
      const rows = 4;
      for (let r = 0; r < rows; r++) {
        const up = hash2(r, ((t * 0.7) | 0), 9) < 0.5;
        const yy = bd.y + 2 + r * 5;
        put(o, bd.x + bd.w - 4, yy, up ? hex(0x6aff8a) : hex(0xff4a3a)); put(o, bd.x + bd.w - 4, yy + (up ? 1 : -1), up ? hex(0x6aff8a) : hex(0xff4a3a));
      }
    });
    for (let x = bd.x + 6; x < bd.x + bd.w; x += 14) rect(s, x, bd.y + bd.h + 2, 2, 6, INK);
    counter(f, mx0, base - 12, mw, 12, shade(p.metal, 0.85), shade(p.metal, 0.5));
    for (let i = 0; i < 4; i++) { const ox = mx0 + 6 + i * 8; rect(f, ox, base - 15, 5, 3, [hex(0x8a8a98), hex(0xc08040), hex(0x6a6a72), hex(0xd8c050)][i]); }
    crates(f, mx0 + mw - 16, base - 11, 2, hex(0x6a5a48), rnd);
    barrel(f, mx0 + mw - 26, base - 11, hex(0x8a3a2a));
    const sg = k.sign(f, mx0 + mw / 2, base - 53, 'EXCHANGE', SIGN_C.market, 'market');
    st.spot('market', mx0, sg.y - 1, mw, base - sg.y + 1);
  }

  // Ore heap and a loader working it.
  {
    const hx = st.mx(Math.round(W * 0.45), 0), hy = Math.round(fy + (B - fy) * 0.32), hr = Math.max(16, Math.round(W * 0.06));
    for (let r = 0; r < hr; r++) {
      const ww = Math.round(Math.sqrt(1 - (r / hr) ** 2) * hr);
      for (let x = -ww; x <= ww; x++) put(s, hx + x, hy - Math.round(r * 0.55), hash2(hx + x, r, 4) < 0.15 ? hex(0xff9a40) : hash2(hx + x, r, 5) < 0.5 ? shade(hex(0x5a5048), 1 - r / hr * 0.3 + 0.2) : hex(0x3a342e));
      put(s, hx - ww - 1, hy - Math.round(r * 0.55), INK); put(s, hx + ww + 1, hy - Math.round(r * 0.55), INK);
    }
    loaderRun(st, hy + 2, hx + hr + 6, st.mirror ? hx + hr + W * 0.25 : hx + hr + W * 0.12, hex(0x6a6a72));
  }

  // Workers.
  st.lane(fy + 4, st.mirror ? W * 0.3 : 6, st.mirror ? W - 6 : W * 0.7, 0, 4, Garb.Hood, 0.2, 0.6);
  st.lane(Math.round(fy + (B - fy) * 0.45), st.mirror ? ship.x + sw + 10 : W * 0.36, st.mirror ? W * 0.64 : ship.x - 18, 1, 2, Garb.Hood, 0.3, 0.6);
  for (let i = 0; i < 3; i++) k.lamp(s, Math.round(W * (0.2 + i * 0.3)), T + 22, st.blink, 4);
  void crates; void bottles;
}

function walk(s: Surf, x: number, by: number, race: number, garb: number): void {
  sp.clear(); walkerSprite(sp, race, 0, 0, 5, garb); sp.flush(s, x, by, 1, true);
}

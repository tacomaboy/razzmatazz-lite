/**
 * MILITARY OUTPOST: a hangar deck seen down its length. Race-shaped portal
 * ribs recede to a bulkhead holding the blast doors (LAUNCH) between the mess
 * and briefing hatches, under an overhead control booth. Fighters are parked
 * along both sides; the quartermaster's cage fills the near corner on one side
 * with the requisition office above it, and the pilot's ship sits in an
 * armoured pit under a crane arm on the other. A squad marches, a deck officer
 * waves light wands, a tug tows a missile cart.
 */
import { hex, mix, shade } from '../../../render/color';
import { HAZ, INK, RC, Sp, box3, dgrad, disc, glow, line, poly, put, rect, textWidth, type Rect } from '../kit';
import { Garb, tugSprite, walkerSprite } from '../actors';
import { Hall, fighter, hazard, screen, steam, sunkenBay } from '../props';
import { SIGN_C, type Stage } from '../stage';

const sp = new Sp();

export function buildMilitary(st: Stage): void {
  const { W, H, kit: k, p, rnd } = st;
  const s = st.bg, f = st.fore;
  const T = st.top, B = st.bot, U = B - T;
  const vx = Math.round(W / 2), vy = Math.round(T + U * 0.4);
  const fw = Math.round(W * 0.5), fh = Math.round(U * 0.4);
  const far: Rect = { x: vx - (fw >> 1), y: vy - (fh >> 1), w: fw, h: fh };
  const fb = far.y + far.h;
  const hall = new Hall(vx, vy, far, H);
  const alert = st.variant === 2;
  hall.paint(st, 0.78, 0.6, 0.95);

  // Ceiling strip lights and the pools they throw.
  for (const u of [-0.42, 0.42]) {
    const uu = u * hall.Wl;
    for (let z = 1.02; z < hall.zf - 0.05; z += 0.3) {
      hall.ceilQuad(s, uu - 6, uu + 6, z, Math.min(hall.zf, z + 0.27), alert ? hex(0xffb0a0) : p.light);
      hall.ceilQuad(s, uu - 6, uu + 6, z + 0.27, Math.min(hall.zf, z + 0.3), INK);
      glow(s, hall.px(uu, z + 0.13), hall.floorY(z + 0.13), 46 / z, 10 / z, alert ? hex(0xff6040) : p.light, 0.3);
    }
  }

  // Deck markings: hazard lanes to the doors and the deck number.
  const dw = Math.round(fw * 0.42), dh = Math.round(fh * 0.78);
  for (const sgn of [-1, 1]) {
    const u = sgn * (dw / 2) * hall.zf;
    for (let z = 1; z < hall.zf; z += 0.12) hall.floorQuad(s, u - 3, u + 3, z, Math.min(hall.zf, z + 0.07), HAZ);
  }
  hall.floorText(s, String(1 + (st.ctx.seed % 9)).padStart(2, '0'), 0, 1.45, 5, mix(p.floor, HAZ, 0.55));

  // Portal ribs in the race's profile.
  for (const z of [2.6, 1.85, 1.3]) {
    if (z > hall.zf - 0.25) continue;
    const t = Math.max(3, Math.round(11 / z));
    const x0 = hall.px(-hall.Wl, z), x1 = hall.px(hall.Wl, z), y0 = hall.ceilY(z), y1 = hall.floorY(z);
    k.opening(s, { x: x0 - t, y: y0 - t, w: x1 - x0 + 2 * t, h: y1 - y0 + t }, null, t, true, false);
  }

  // Fighters parked along both sides.
  const hull = mix(RC[st.race], hex(0x8a92a0), 0.6);
  const fz: number[] = [];
  for (let z = st.variant === 1 ? 2.3 : 2.0; z < hall.zf - 0.15; z += 0.55) fz.push(z);
  for (let i = fz.length - 1; i >= 0; i--) {
    const z = fz[i];
    for (const sgn of [-1, 1]) {
      const cx = hall.px(sgn * hall.Wl * 0.62, z), by = Math.round(hall.floorY(z));
      glow(s, cx, by, 60 / z, 4, INK, 0.7);
      fighter(s, Math.round(cx), by, 4.2 / z, i & 1 ? shade(hull, 0.9) : hull, -sgn);
    }
  }

  // The far bulkhead: blast doors, hatches, booth.
  const door: Rect = { x: vx - (dw >> 1), y: fb - dh, w: dw, h: dh };
  k.opening(s, door, (o, r) => {
    const half = r.w >> 1;
    dgrad(o, r.x, r.y, r.w, r.h, shade(p.metal, 0.9), shade(p.metal, 0.6), 3);
    for (let y = r.y; y < r.y + r.h; y++) {
      const d = Math.abs(y - (r.y + r.h * 0.55));
      for (let x = r.x + half - 6; x < r.x + half + 6; x++) put(o, x, y, (((x - (r.x + half)) * (y > r.y + r.h * 0.55 ? 1 : -1) + y + d) >> 2) & 1 ? HAZ : INK);
    }
    rect(o, r.x + half, r.y, 1, r.h, INK);
    for (let y = r.y + 6; y < r.y + r.h; y += 9) { rect(o, r.x + 3, y, half - 10, 1, shade(p.metal, 0.5)); rect(o, r.x + half + 7, y, half - 10, 1, shade(p.metal, 0.5)); }
    hazard(o, r.x, r.y + r.h - 4, r.w, 4, 2);
  }, Math.max(3, Math.round(dw * 0.05)), true, true);
  k.sign(s, vx, door.y + 6, 'LAUNCH', SIGN_C.launch, 'launch');
  for (const sgn of [-1, 1]) {
    const bx = vx + sgn * ((dw >> 1) + 5) - 1;
    rect(s, bx - 1, door.y - 1, 4, 5, INK); rect(s, bx, door.y, 2, 3, shade(hex(0xff4a3a), 0.4));
    st.blink(bx, door.y, hex(0xff4a3a), 1.4, sgn > 0 ? 0.5 : 0, 0.45, 2, 3);
  }
  st.spot('launch', door.x, door.y, door.w, door.h);

  const hw = Math.max(26, Math.round(fw * 0.16)), hh = Math.max(24, Math.round(fh * 0.5));
  const hatchX = (sgn: number): number => Math.round(vx + sgn * (fw * 0.5 - fw * 0.15) - hw / 2);
  const messSide = st.mirror ? 1 : -1;
  const hatch = (id: 'bar' | 'contracts', sgn: number): void => {
    const r: Rect = { x: hatchX(sgn), y: fb - hh, w: hw, h: hh };
    k.door(s, r);
    const txt = id === 'bar' ? 'MESS' : 'BRIEFING';
    const withIcon = textWidth(txt) + 15 <= Math.max(hw + 14, 34);
    const sg = k.sign(s, r.x + hw / 2, r.y - 13, txt, SIGN_C[id], withIcon ? id : undefined);
    if (id === 'contracts') {
      const sb: Rect = { x: r.x + (sgn > 0 ? hw + 5 : -17), y: r.y + 2, w: 12, h: 9 };
      if (sb.x > far.x + 2 && sb.x + sb.w < far.x + far.w - 2) screen(st, sb, 'text', SIGN_C.contracts);
      st.blink(r.x + 2, r.y + 3, hex(0x6aff8a), 0.5, 0.1, 0.7, 2, 1);
    } else {
      st.blink(r.x + hw - 4, r.y + 3, hex(0xffd060), 0.4, 0.3, 0.8, 2, 1);
      steam(st, sgn > 0 ? r.x - 4 : r.x + hw + 3, r.y + 6, 14, hex(0xd0d0d8), 0.6, 0);
    }
    const top = Math.min(sg.y - 4, r.y);
    let hx0 = Math.min(r.x, sg.x - 4) - 1, hx1 = Math.max(r.x + r.w, sg.x + sg.w + 4) + 1;
    if (sgn < 0) hx1 = Math.min(hx1, door.x - 2); else hx0 = Math.max(hx0, door.x + door.w + 2);
    st.spot(id, hx0, top - 1, hx1 - hx0, r.y + r.h - top + 2);
  };
  hatch('bar', messSide);
  hatch('contracts', -messSide);

  // Control booth over the doors.
  {
    const bw = Math.round(dw * 1.15), bh = Math.max(16, Math.round(fh * 0.24));
    const bx = vx - (bw >> 1), by = Math.max(T + 3, door.y - bh - 18);
    for (const sx of [bx + 6, bx + bw - 8]) rect(s, sx, 0, 2, by, shade(p.metal, 0.6));
    poly(s, [bx - 1, by - 1, bx + bw + 1, by - 1, bx + bw - 5, by + bh + 1, bx + 5, by + bh + 1], INK);
    poly(s, [bx, by, bx + bw, by, bx + bw - 6, by + bh, bx + 6, by + bh], shade(p.metal, 0.75));
    const wy0 = by + 3, wy1 = by + bh - 4;
    poly(s, [bx + 4, wy0, bx + bw - 4, wy0, bx + bw - 8, wy1, bx + 8, wy1], hex(0x0a2a3a));
    glow(s, bx + bw / 2, wy1, bw * 0.45, bh * 0.6, hex(0x3ab8d0), 0.5);
    for (let i = 0; i < 3; i++) { const ox = bx + Math.round(bw * (0.25 + i * 0.25)); rect(s, ox - 1, wy1 - 6, 3, 2, shade(RC[st.race], 1.1)); rect(s, ox - 2, wy1 - 4, 5, 4, shade(RC[st.race], 0.6)); }
    for (let x = bx + 10; x < bx + bw - 10; x += 14) line(s, x, wy0, x - 3, wy1, shade(p.trim, 0.9));
    rect(s, bx + 2, by, bw - 4, 1, shade(p.metal, 1.3));
    k.beam(s, bx - 2, bx + bw + 2, by + bh, 3);
    st.blink(bx + bw / 2 - 1, wy1 - 2, hex(0x6ff3ff), 0.9, 0.4, 0.3, 3, 1);
  }

  // The pilot's ship in an armoured pit under a crane arm.
  const sw = Math.max(100, Math.min(165, Math.round(W * 0.36))), shh = Math.round(sw / 2);
  const keel = B - 10;
  const ship: Rect = { x: st.mx(W - sw - 8, sw), y: keel - Math.round(shh * 0.6), w: sw, h: shh };
  st.ship = ship;
  const pit: Rect = { x: ship.x - 10, y: keel - Math.round(shh * 0.95), w: sw + 20, h: H };
  sunkenBay(st, pit, Math.max(8, Math.round(shh * 0.3)), vx);
  glow(s, ship.x + ship.w / 2, keel + 2, sw * 0.45, 5, INK, 0.8);
  {
    const mxp = st.mirror ? pit.x + 4 : pit.x + pit.w - 10, top = fb + 4;
    rect(s, mxp - 1, top, 8, keel - top, INK); rect(s, mxp, top, 6, keel - top, HAZ);
    for (let y = top; y < keel; y += 6) rect(s, mxp, y, 6, 3, INK);
    const ex = ship.x + ship.w / 2 + (st.mirror ? -10 : 10), ey = top + 8;
    for (let o = -2; o <= 2; o++) line(s, mxp + 3, top + 3 + o, ex, ey + o, o === -2 ? shade(p.metal, 1.3) : o === 2 ? INK : p.metal);
    disc(s, mxp + 3, top + 3, 4, INK); disc(s, mxp + 3, top + 3, 3, shade(p.metal, 0.8));
    const cable0 = ey + 3;
    st.anim(1, (o, t) => {
      const drop = 6 + Math.round((Math.sin(t * 0.4) + 1) * 4);
      rect(o, Math.round(ex), cable0, 1, drop, INK);
      rect(o, Math.round(ex) - 2, cable0 + drop, 5, 1, shade(p.metal, 1.2));
      put(o, Math.round(ex) - 2, cable0 + drop + 1, shade(p.metal, 1.2)); put(o, Math.round(ex) + 2, cable0 + drop + 1, shade(p.metal, 1.2));
    }, ship.y);
    const rs = k.sign(s, st.mirror ? pit.x + 34 : pit.x + pit.w - 34, top + 2, 'REPAIR', SIGN_C.repair, 'repair');
    st.blink(mxp + 1, top - 3, hex(0xffa040), 0.9, 0, 0.5, 4, 2);
    const y0 = Math.min(top, rs.y) - 2;
    st.spot('repair', pit.x, y0, pit.w, keel + 2 - y0);
  }

  // Quartermaster's cage in the near corner opposite the pit.
  const cw = Math.max(76, Math.round(W * 0.24));
  {
    const cx0 = st.mx(4, cw), top = fb + 16, ch = B - 2 - top;
    rect(s, cx0 - 1, top - 1, cw + 2, ch + 3, INK);
    dgrad(s, cx0, top, cw, ch, hex(0x1a1e18), hex(0x2a3022), 3);
    for (let i = 0; i < 9; i++) {
      const bx = cx0 + 4 + ((i * 13) % Math.max(10, cw - 18)), by = top + ch - 14 - ((i / 3) | 0) * 9;
      box3(s, bx, by, 11, 7, i & 1 ? hex(0x4a5a32) : hex(0x5a6a3a));
      rect(s, bx + 2, by + 3, 7, 1, HAZ);
    }
    for (let y = top + 1; y < top + ch - 20; y++) for (let x = cx0 + 1; x < cx0 + cw - 1; x++) if (((x + y) % 5 === 0 || (x - y + 500) % 5 === 0)) put(s, x, y, shade(p.metal, 0.75));
    const wx = cx0 + Math.round(cw * 0.3), ww = Math.round(cw * 0.4), wy = top + 10;
    rect(s, wx, wy, ww, 16, hex(0x2a3022)); glow(s, wx + ww / 2, wy + 8, ww * 0.6, 10, p.light, 0.3);
    walk(s, wx + (ww >> 1), wy + 14, st.race, Garb.Soldier);
    rect(s, wx - 2, wy + 15, ww + 4, 4, INK); rect(s, wx - 1, wy + 15, ww + 2, 3, shade(p.trim, 0.9)); rect(s, wx - 1, wy + 15, ww + 2, 1, shade(p.trim, 1.3));
    k.column(f, cx0, top - 2, top + ch, 5);
    k.column(f, cx0 + cw - 5, top - 2, top + ch, 5);
    k.beam(f, cx0 - 2, cx0 + cw + 2, top - 4, 4);
    const sg = k.sign(f, cx0 + cw / 2, top - 13, 'SUPPLY', SIGN_C.market, 'market');
    st.spot('market', cx0, sg.y - 1, cw, top + ch - sg.y + 1);
  }

  // Requisition office (or the squadron banner) above the cage.
  {
    const hatchTop = fb - hh - 19;
    const ox = st.mx(4, cw), oy = T + 4, oh = Math.max(30, Math.min(56, Math.round(vy - 10 - oy), hatchTop - 9 - oy));
    if (st.has.has('shipyard')) {
      for (const lx of [ox + 6, ox + cw - 9]) { rect(s, lx - 1, oy + oh, 4, fb + 16 - oy - oh, INK); rect(s, lx, oy + oh, 2, fb + 16 - oy - oh, shade(p.metal, 0.8)); }
      rect(s, ox - 1, oy - 1, cw + 2, oh + 2, INK);
      k.wall(s, ox, oy, cw, oh, 0.2, 0.75);
      const win: Rect = { x: ox + 4, y: oy + 13, w: cw - 8, h: oh - 17 };
      k.window(s, st.glass, win, (o, r) => {
        dgrad(o, r.x, r.y, r.w, r.h, hex(0x061a30), hex(0x1a5a8a), 3);
        const cx = r.x + r.w * 0.6, cy = r.y + r.h * 0.45, hl = hex(0x8fe8ff);
        line(o, cx - 14, cy, cx + 10, cy - 4, hl); line(o, cx - 14, cy, cx + 10, cy + 4, hl); line(o, cx + 10, cy - 4, cx + 15, cy, hl); line(o, cx + 10, cy + 4, cx + 15, cy, hl);
        line(o, cx - 14, cy, cx + 15, cy, shade(hl, 0.6));
        for (let x = r.x + 2; x < r.x + r.w - 1; x += 4) put(o, x, r.y + r.h - 3, shade(hl, 0.5));
        walk(o, r.x + Math.round(r.w * 0.22), r.y + r.h - 1, st.race, Garb.Plain);
      }, null, 2);
      k.railing(f, ox - 2, ox + cw + 2, oy + oh + 1, 5);
      k.sign(s, ox + cw / 2, oy + 2, 'SHIPYARD', SIGN_C.shipyard, cw > 52 ? 'shipyard' : undefined);
      st.spot('shipyard', ox, oy, cw, oh + 1);
    } else {
      k.banner(s, ox + cw / 2, oy, Math.min(26, cw - 20), Math.round(oh * 0.85), p.accent);
    }

    // The armoury: a twin of the office on the far side, over the pit, its armoured window
    // half shuttered on racks of rifles under red light (the two never meet: the hatches and
    // the booth over the blast doors lie between them).
    if (st.has.has('armory')) {
      const ax = st.mx(W - 4 - cw, cw), legY = fb + 2;
      for (const lx of [ax + 6, ax + cw - 9]) { rect(s, lx - 1, oy + oh, 4, legY - oy - oh, INK); rect(s, lx, oy + oh, 2, legY - oy - oh, shade(p.metal, 0.8)); }
      rect(s, ax - 1, oy - 1, cw + 2, oh + 2, INK);
      k.wall(s, ax, oy, cw, oh, 0.2, 0.7);
      const win: Rect = { x: ax + 4, y: oy + 13, w: cw - 8, h: oh - 17 };
      const red = hex(0xff6a4a);
      k.window(s, st.glass, win, (o, r) => {
        dgrad(o, r.x, r.y, r.w, r.h, hex(0x2a0c0a), hex(0x4a1a14), 3);
        glow(o, r.x + r.w / 2, r.y + r.h, r.w * 0.6, r.h * 0.8, red, 0.35);
        // Rifles stood in a rack along the back, barrels up; a pistol board beside them.
        const rb = r.y + r.h - 4, rt = r.y + 6;
        for (let x = r.x + 3; x < r.x + r.w - 14; x += 4) {
          rect(o, x, rt + ((x >> 2) & 1), 1, rb - rt - 3, shade(p.metal, 0.5));
          rect(o, x - 1, rb - 5, 2, 5, hex(0x5a3a24)); put(o, x + 1, rb - 9, INK);
        }
        rect(o, r.x + 1, rb, r.w - 2, 2, shade(p.metal, 0.7));
        const pb = r.x + r.w - 12;
        rect(o, pb, rt, 10, rb - rt - 2, hex(0x3a2a20));
        for (let y = rt + 2; y < rb - 5; y += 4) { rect(o, pb + 2, y, 5, 1, INK); put(o, pb + 2, y + 1, INK); }
        walk(o, r.x + Math.round(r.w * 0.55), r.y + r.h - 1, st.race, Garb.Soldier);
        // The shutter, half down.
        hazard(o, r.x, r.y, r.w, 4, 2); rect(o, r.x, r.y + 4, r.w, 1, INK);
      }, null, 2);
      k.railing(f, ax - 2, ax + cw + 2, oy + oh + 1, 5);
      const sg = k.sign(s, ax + cw / 2, oy + 2, 'ARMOURY', SIGN_C.armory, cw > 60 ? 'armory' : undefined);
      st.blink(sg.x + sg.w + 2 < ax + cw - 2 ? sg.x + sg.w + 2 : ax + cw - 4, oy + 4, red, 1.1, 0.2, 0.5, 2, 2);
      st.spot('armory', ax, oy, cw, oh + 1);
    }
  }

  // Crew: walkers at two depths, the marching squad, the deck officer, the tug.
  const laneA = Math.round(hall.floorY(hall.zf - 0.08));
  st.lane(laneA, far.x + 4, far.x + far.w - 4, 0, 3, Garb.Plain, 0.2);
  const laneB = Math.round(hall.floorY(2.6));
  st.lane(laneB, hall.px(-hall.Wl * 0.45, 2.6), hall.px(hall.Wl * 0.45, 2.6), 0, 2, Garb.Plain, 0.3);
  {
    const z = 1.9, y = Math.round(hall.floorY(z)), x0 = hall.px(-hall.Wl * 0.4, z), x1 = hall.px(hall.Wl * 0.4, z);
    const span = x1 - x0;
    st.anim(1, (o, t) => {
      const q = (t * 7) % (2 * span), dir = q < span ? 1 : -1, x = q < span ? x0 + q : x1 - (q - span);
      const fr = ((t * 2.4) | 0) & 1;
      for (let i = 0; i < 4; i++) {
        sp.clear(); walkerSprite(sp, st.race, fr, 0, 7, Garb.Soldier);
        sp.flush(o, x - dir * i * 6, y, dir, true);
      }
    }, y);
  }
  {
    const z = 1.32, y = Math.round(hall.floorY(z));
    const x = st.mirror ? pit.x + pit.w + 12 : pit.x - 12;
    st.anim(1, (o, t) => {
      sp.clear(); walkerSprite(sp, st.race, 0, 1, 2, Garb.HardHat);
      const up = ((t * 1.6) | 0) & 1, wc = hex(0xff8a30);
      for (let i = 0; i < 3; i++) { sp.add(-2, -8 - i - (up ? 2 : 0), wc); sp.add(2, -8 - i - (up ? 0 : 2), wc); }
      sp.flush(o, x, y, st.mirror ? -1 : 1, true);
    }, y);
  }
  {
    const z = 1.55, y = Math.round(hall.floorY(z));
    const a = st.mirror ? pit.x + pit.w + 20 : st.mx(4, cw) + cw + 26, b = st.mirror ? st.mx(4, cw) - 26 : pit.x - 30;
    const span = Math.max(10, b - a);
    st.anim(1, (o, t) => {
      const q = (t * 9 + 40) % (2 * span), dir = q < span ? 1 : -1, x = q < span ? a + q : b - (q - span);
      sp.clear(); tugSprite(sp, ((t * 6) | 0) & 1, ((t * 2) % 1) < 0.5);
      sp.flush(o, x, y, dir, true);
    }, y);
  }

  // Alert lighting on one shift in three.
  if (alert) for (let y = T; y < H; y += 1) for (let x = (y & 1); x < W; x += 4) s.color[y * W + x] = mix(s.color[y * W + x], hex(0x801010), 0.25);
  void rnd;
}

/** A painted figure behind a counter. */
function walk(s: Parameters<typeof rect>[0], x: number, by: number, race: number, garb: number): void {
  sp.clear(); walkerSprite(sp, race, 0, 1, 5, garb); sp.flush(s, x, by, 1, true);
}

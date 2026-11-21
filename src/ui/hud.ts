/**
 * Retro HUD drawn straight into the framebuffer with the 3x5 pixel font:
 * view tabs + transition progress, credits/kills/wave, hull/shield/boost bars,
 * minimap with camera footprint, event feed, lock brackets, crosshair and help.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex, mix, PAL } from '../render/color';
import { drawText, textWidth, fillRect, shadeRect } from './font';
import { region, wrap } from './menus';

const INK = hex(PAL.ink);
const GOLD = hex(PAL.gold);
const WHITE = hex(PAL.white);
const CYAN = hex(PAL.cyan);
const ALERT = hex(PAL.alert);
const PANEL = hex(PAL.panel);
const HULL = hex(0xff8a3a);
const BOOST = hex(0xf2c14e);
const DIM = hex(0x6b7288);
const NEB = hex(0xe0607a);

export interface HudMessage {
  text: string;
  color: number;
  age: number;
}

export interface HudState {
  viewIndex: number;
  viewNames: string[];
  /** 0..1 camera transition progress (1 = settled). */
  transition: number;
  hull: number; hullMax: number;
  shield: number; shieldMax: number;
  /** Warp fuel in the tank. */
  fuel: number; fuelMax: number;
  boost: number;
  /** 0..1: how bright the boost bar flashes from the beat that just refilled it. */
  boostFlash?: number;
  /**
   * The ship's special (game/specials.ts): its name, its race's colour, what it is doing (charging,
   * in use, recharging, ready), how far along that is (0..1), and 0..1 how bright READY flashes as it comes back.
   */
  special?: { name: string; color: number; state: 'charge' | 'active' | 'recharge' | 'ready'; frac: number; flash: number } | null;
  credits: number; kills: number; wave: number;
  speed: number;
  /** e.g. "HELIOS SHUTTLE" and "3/12". */
  shipLabel: string;
  hold: string;
  /**
   * Aboard a crewed warship: the seat the pilot has (or YOUR CREW, for her owner) and who is at each,
   * a gunner's own mounts under their seat with how far each has reloaded (0..1).
   */
  crew?: { title: string; lines: { text: string; color: number; bar?: number }[] } | null;
  messages: HudMessage[];
  docked: boolean;
  jammed: boolean;
  /** First-person: the cockpit's own instruments replace the ship panel. */
  cockpit: boolean;
  /** Current sector name and threat level (0-4), shown above the minimap. */
  sector: string;
  threat: number;
  dead: boolean; respawnIn: number;
  showHelp: boolean;
  time: number;
  mouseX: number; mouseY: number;
  locked: boolean; lockX: number; lockY: number;
  /** 0..1 while the missile lock builds; 1 = locked. */
  lockProgress: number;
  /** Lowest line of the event feed (it moves up above the comms panel). */
  feedBottom: number;
  /** While chat is visible, use the gap between the ship block and the minimap for game messages. */
  feedInGap?: boolean;
  multiplayer?: boolean;
  minimap: {
    img: Uint32Array; size: number;
    px: number; py: number; heading: number;
    blips: { x: number; y: number; color: number }[];
    frustum: number[];
  };
  debug: string[] | null;
}

function put(fb: FrameBuffer, x: number, y: number, c: number): void {
  x = Math.floor(x);
  y = Math.floor(y);
  if (x >= 0 && y >= 0 && x < fb.width && y < fb.height) fb.color[y * fb.width + x] = c;
}

/** Bresenham line clipped to a rectangle. */
function line(fb: FrameBuffer, x0: number, y0: number, x1: number, y1: number, c: number, rx0: number, ry0: number, rx1: number, ry1: number): void {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 2000; guard++) {
    if (x0 >= rx0 && x0 < rx1 && y0 >= ry0 && y0 < ry1) put(fb, x0, y0, c);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function textShadow(fb: FrameBuffer, text: string, x: number, y: number, c: number): void {
  drawText(fb, text, x, y, c, INK);
}

function bar(fb: FrameBuffer, x: number, y: number, w: number, frac: number, c: number): void {
  fillRect(fb, x - 1, y - 1, w + 2, 5, INK);
  const f = Math.max(0, Math.min(1, frac));
  fillRect(fb, x, y, Math.round(w * f), 3, c);
}

/**
 * The ship's special on one line: the key and its name, then a bar (draining while it is in use,
 * filling as it recharges or charges) or READY, which flashes white as it comes back.
 */
function special(fb: FrameBuffer, sp: NonNullable<HudState['special']>, x: number, y: number): void {
  const label = `Z ${sp.name}`, bx = x + textWidth(label) + 4;
  const lit = mix(sp.color, WHITE, sp.flash);
  textShadow(fb, label, x, y, sp.state === 'ready' ? lit : sp.state === 'recharge' ? DIM : WHITE);
  if (sp.state === 'ready') textShadow(fb, 'READY', bx, y, lit);
  else bar(fb, bx, y + 1, 18, sp.frac, sp.state === 'recharge' ? mix(sp.color, INK, 0.55) : sp.state === 'charge' ? WHITE : sp.color);
}

export function drawHud(fb: FrameBuffer, s: HudState): void {
  const W = fb.width, H = fb.height;
  const blink = Math.floor(s.time * 3) % 2 === 0;

  // 1. Title + view tabs.
  textShadow(fb, 'RAZZMATAZZ', 4, 4, GOLD);
  const tabs = ['TOP', 'ISO', '3RD', '1ST'];
  for (let i = 0; i < tabs.length; i++) {
    const x = 4 + i * 18;
    if (i === s.viewIndex) {
      fillRect(fb, x - 2, 10, 15, 9, PANEL);
      drawText(fb, tabs[i], x, 12, WHITE);
    } else {
      drawText(fb, tabs[i], x, 12, DIM);
    }
  }
  if (s.transition < 0.995) fillRect(fb, 2, 20, Math.round(71 * s.transition), 1, CYAN);
  textShadow(fb, s.viewNames[s.viewIndex], 4, 23, CYAN);

  // 2. Top-right stats.
  const right = (t: string, y: number, c: number) => textShadow(fb, t, W - 4 - textWidth(t), y, c);
  right(`CR ${s.credits}`, 4, GOLD);
  right(`KILLS ${s.kills}`, 11, WHITE);
  right(`WAVE ${s.wave}`, 18, WHITE);

  // 3. Ship status panel (the cockpit has its own instruments).
  if (!s.cockpit) {
  shadeRect(fb, 2, H - 61, 98, 59, PANEL);
  drawText(fb, s.shipLabel, 6, H - 57, GOLD);
  const hullLow = s.hull < s.hullMax * 0.3;
  drawText(fb, 'HULL', 6, H - 48, hullLow && blink ? ALERT : WHITE);
  bar(fb, 26, H - 47, 64, s.hull / s.hullMax, HULL);
  drawText(fb, 'SHLD', 6, H - 40, WHITE);
  // (An overcharged shield, past full, shows gold.)
  bar(fb, 26, H - 39, 64, s.shieldMax > 0 ? s.shield / s.shieldMax : 0, s.shield > s.shieldMax + 0.5 ? GOLD : CYAN);
  drawText(fb, 'BST', 6, H - 32, WHITE);
  bar(fb, 26, H - 31, 64, s.boost, s.boostFlash ? mix(BOOST, hex(0xffffff), s.boostFlash) : BOOST);
  // Warp fuel: one notch per unit.
  drawText(fb, 'FUEL', 6, H - 24, s.fuel <= 0 && blink ? ALERT : WHITE);
  bar(fb, 26, H - 23, 64, s.fuelMax > 0 ? s.fuel / s.fuelMax : 0, hex(0xc890ff));
  for (let i = 1; i < s.fuelMax; i++) fillRect(fb, 26 + Math.round((64 * i) / s.fuelMax), H - 23, 1, 3, INK);
  if (s.special) special(fb, s.special, 6, H - 16);
  drawText(fb, `SPD ${Math.round(s.speed)}  HOLD ${s.hold}`, 6, H - 8, DIM);
  } else if (s.special && !s.dead) {
    // In the cockpit the readout floats over the foot of the dash.
    const w = textWidth(`Z ${s.special.name}`) + 24;
    special(fb, s.special, Math.floor((W - w) / 2), H - 15);
  }

  // 3b. The crew of a warship, top left under the view's name.
  if (s.crew) {
    let y = s.debug ? 34 + s.debug.length * 7 : 32;
    textShadow(fb, s.crew.title, 4, y, CYAN);
    y += 8;
    for (const l of s.crew.lines) {
      textShadow(fb, l.text, 4, y, l.color);
      if (l.bar !== undefined) bar(fb, 8 + textWidth(l.text), y + 1, 24, l.bar, l.bar >= 1 ? CYAN : DIM);
      y += 7;
    }
  }

  // 4. Minimap (in the cockpit it is on the nav screen instead).
  if (!s.cockpit) {
  const mm = s.minimap, m = mm.size;
  const ox = W - m - 4, oy = H - m - 4;
  fillRect(fb, ox - 1, oy - 1, m + 2, m + 2, INK);
  for (let y = 0; y < m; y++) {
    const yy = oy + y;
    if (yy < 0 || yy >= H) continue;
    for (let x = 0; x < m; x++) {
      const xx = ox + x;
      if (xx >= 0 && xx < W) fb.color[yy * W + xx] = mm.img[y * m + x];
    }
  }
  const f = mm.frustum;
  for (let i = 0; i < f.length; i += 2) {
    const j = (i + 2) % f.length;
    line(fb, ox + f[i], oy + f[i + 1], ox + f[j], oy + f[j + 1], WHITE, ox, oy, ox + m, oy + m);
  }
  for (const b of mm.blips) {
    const bx = Math.floor(b.x), by = Math.floor(b.y);
    for (let dy = 0; dy < 2; dy++)
      for (let dx = 0; dx < 2; dx++) {
        const x = bx + dx, y = by + dy;
        if (x >= 0 && y >= 0 && x < m && y < m) put(fb, ox + x, oy + y, b.color);
      }
  }
  const pxm = Math.floor(mm.px), pym = Math.floor(mm.py);
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if (pxm + dx >= 0 && pym + dy >= 0 && pxm + dx < m && pym + dy < m) put(fb, ox + pxm + dx, oy + pym + dy, GOLD);
  line(fb, ox + pxm, oy + pym, ox + pxm + Math.sin(mm.heading) * 4, oy + pym - Math.cos(mm.heading) * 4, GOLD, ox, oy, ox + m, oy + m);
  const sectorCol = [0x8fe08a, 0xc8e070, 0xf2d36b, 0xff9a4a, 0xff5d5d][Math.max(0, Math.min(4, s.threat))];
  textShadow(fb, s.sector, ox + m - textWidth(s.sector), oy - 8, hex(sectorCol));
  if (s.jammed && blink) textShadow(fb, 'JAMMED', ox, oy - 15, NEB);
  }

  // 5. Event feed (newest at the bottom).
  const feedLeft = s.feedInGap ? 103 : 0;
  const feedWidth = s.feedInGap ? W - s.minimap.size - 8 - feedLeft : W;
  let my = s.feedInGap ? H - 16 : s.feedBottom;
  for (let i = s.messages.length - 1; i >= 0; i--) {
    const msg = s.messages[i];
    if (msg.age > 3.5) continue;
    const lines = s.feedInGap ? wrap(msg.text, feedWidth) : [msg.text];
    if (s.feedInGap && my - (lines.length - 1) * 7 < H - 52) break;
    for (let k = lines.length - 1; k >= 0; k--) {
      if (msg.age <= 2.5 || blink) textShadow(fb, lines[k], feedLeft + Math.floor((feedWidth - textWidth(lines[k])) / 2), my, msg.color);
      my -= 7;
    }
  }

  // 6. Docking / death banners.
  if (s.docked && blink) {
    const t = 'DOCKED - REPAIRING';
    textShadow(fb, t, Math.floor((W - textWidth(t)) / 2), 34, CYAN);
  }
  if (s.dead) {
    const t1 = 'SHIP DESTROYED', t2 = `RESPAWN IN ${Math.ceil(s.respawnIn)}`;
    textShadow(fb, t1, Math.floor((W - textWidth(t1)) / 2), Math.floor(H / 2) - 10, ALERT);
    textShadow(fb, t2, Math.floor((W - textWidth(t2)) / 2), Math.floor(H / 2), WHITE);
  }

  // 7. Missile lock brackets (13x13 box corners).
  if (s.locked) {
    // Brackets close in while the lock builds; solid red once it holds.
    const done = s.lockProgress >= 1;
    const r = Math.round(6 + (1 - s.lockProgress) * 12);
    const c = done ? ALERT : blink ? GOLD : hex(0x8a6a2a);
    const x0 = Math.round(s.lockX) - r, y0 = Math.round(s.lockY) - r, x1 = x0 + r * 2, y1 = y0 + r * 2;
    for (let i = 0; i < 3; i++) {
      put(fb, x0 + i, y0, c); put(fb, x0, y0 + i, c);
      put(fb, x1 - i, y0, c); put(fb, x1, y0 + i, c);
      put(fb, x0 + i, y1, c); put(fb, x0, y1 - i, c);
      put(fb, x1 - i, y1, c); put(fb, x1, y1 - i, c);
    }
    const t = done ? 'LOCK' : `${Math.round(s.lockProgress * 100)}%`;
    textShadow(fb, t, Math.round(s.lockX) - textWidth(t) / 2, y1 + 3, c);
  }

  // 8. Crosshair: four 3px arms with a 2px gap, ink-capped, gold centre.
  const cx = Math.floor(s.mouseX), cy = Math.floor(s.mouseY);
  for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    put(fb, cx + ux * 6, cy + uy * 6, INK);
    for (let r = 3; r <= 5; r++) put(fb, cx + ux * r, cy + uy * r, WHITE);
  }
  put(fb, cx, cy, GOLD);

  // 9. Debug overlay.
  if (s.debug) for (let i = 0; i < s.debug.length; i++) textShadow(fb, s.debug[i], 4, 32 + i * 7, WHITE);

  // 10. Help: the panel itself is drawn by drawHelp (after the frame's click regions are reset, for its tabs).
  if (!s.showHelp) {
    const t = 'H - HELP';
    drawText(fb, t, Math.floor((W - textWidth(t)) / 2), H - 7, DIM);
  }
}

/** The help screen's pages (H): the controls, grouped by what the pilot is doing. */
export const HELP_PAGES: { tab: string; lines: string[] }[] = [
  {
    tab: 'FLIGHT',
    lines: [
      'W/S  THRUST   A/D  TURN   SHIFT  BOOST',
      'A A / D D  BARREL ROLL   W W S  FAST 180',
      'S S  REVERSE KICK   A D A  JINK + FLARES',
      'M  NAV COMPUTER - WARP (BURNS FUEL, NEEDS TO COOL)',
      'WARP NEAR HOSTILES: A SLOW CHARGE; HITS SET IT BACK',
      'ENTER  JUMP (CRUISE SLOWLY INTO A GATE RING)',
      '1 2 3 4  TOP / ISO / 3RD / COCKPIT VIEW',
      'WHEEL  ZOOM (PAST 3RD VIEW: INTO THE COCKPIT)',
      'C  CYCLE VIEW   Q/E  ROTATE VIEW',
    ],
  },
  {
    tab: 'COMBAT',
    lines: [
      'MOUSE  AIM   LMB/SPACE  LASERS (INSIDE THE GUN ARC)',
      'RMB  SELECT TARGET (DETAILS)',
      'MMB/F  MISSILE (NEEDS A LOCK; LOCKING TAKES TIME)',
      "Z  YOUR SHIP'S RACE SPECIAL (OSSAR: HOLD TO CHARGE)",
      'ENTER  BOARD (WARSHIP, SHIELDS DOWN, CLOSE + SLOW)',
      'ABOARD: WASD MOVE, MOUSE AIM, LMB FIRE, E USE',
      'ABOARD: WRECK HER SYSTEMS OR TAKE HER BRIDGE',
      'ENTER  TAKE COMMAND OF A CAPTURED SHIP (ALONGSIDE)',
    ],
  },
  {
    tab: 'PORTS',
    lines: [
      'ENTER  TALK / DOCK (SLOW DOWN NEAR A STATION)',
      'ENTER  LAND (SLOW, OVER A PLANET WITH A PORT)',
      'IN PORT: CLICK A DOOR OR 1-6, ESC BACK / LAUNCH',
      'TRADE GOODS, TAKE CONTRACTS, BUY BIGGER HULLS',
      'J  JOURNAL: STORY, CONTRACTS, SIDE JOBS, TRACKING',
    ],
  },
  {
    tab: 'CO-OP',
    lines: [
      'ESC  THE SESSION CODE AND SHARE INVITE',
      'T  PILOT CHAT    ENTER SENDS   ESC CANCELS',
      "ENTER  JOIN A FRIEND'S WARSHIP AS A GUNNER / LAUNCH",
      'GUNNER: A PORT, D STARBOARD, S POINT DEFENCE',
      'THE HELM KEEPS THE FORWARD GUNS',
      'FRIENDS CAN BOARD THE SAME SHIP TOGETHER',
    ],
  },
  {
    tab: 'SETTINGS',
    lines: [
      'N  SOUND ON/OFF   B  MUSIC ON/OFF   - / =  VOLUME',
      'U  MUTE EVERYTHING (ON A PHONE: THE MUTE BUTTON)',
      'F2  SHARP OR PIXEL TEXT   O  OUTLINES',
      'P  PAUSE (SINGLE PLAYER)   F3  DEBUG',
      'ESC  MENU: OPTIONS, SAVE, LOAD',
    ],
  },
];

/**
 * The help screen (H): a row of tabs and one page of controls under it. The panel keeps the size of
 * its longest page so it does not jump between pages. TAB (or a click on a tab: `help:<n>`) turns
 * the page. Drawn after the frame's click regions are reset, so its tabs can be clicked.
 */
export function drawHelp(fb: FrameBuffer, page: number): void {
  const W = fb.width, H = fb.height;
  const rows = Math.max(...HELP_PAGES.map((p) => p.lines.length));
  const textW = Math.max(...HELP_PAGES.flatMap((p) => p.lines.map((l) => textWidth(l))));
  const pw = Math.min(W - 4, Math.max(196, textW + 12)), ph = 34 + rows * 7;
  const px = Math.floor((W - pw) / 2), py = Math.max(2, Math.floor((H - ph) / 2));
  shadeRect(fb, px, py, pw, ph, PANEL);
  fillRect(fb, px, py, pw, 1, GOLD);
  fillRect(fb, px, py + ph - 1, pw, 1, GOLD);
  fillRect(fb, px, py, 1, ph, GOLD);
  fillRect(fb, px + pw - 1, py, 1, ph, GOLD);
  // The tabs: the open page lit, the rest dim (lit while the pointer is over them).
  let x = px + 6;
  HELP_PAGES.forEach((p, i) => {
    const w = textWidth(p.tab) + 6, on = i === page;
    const hot = region(x, py + 4, w, 9, `help:${i}`);
    fillRect(fb, x, py + 4, w, 9, on ? GOLD : hot ? hex(0x3a4470) : hex(0x161a2c));
    drawText(fb, p.tab, x + 3, py + 6, on ? hex(0x161a2c) : hot ? WHITE : DIM);
    x += w + 3;
  });
  fillRect(fb, px + 6, py + 14, pw - 12, 1, mix(GOLD, PANEL, 0.6));
  const lines = HELP_PAGES[page]?.lines ?? [];
  for (let i = 0; i < lines.length; i++) textShadow(fb, lines[i], px + 6, py + 19 + i * 7, WHITE);
  const foot = 'TAB OR CLICK A TAB - NEXT PAGE    H - CLOSE';
  drawText(fb, foot, px + Math.floor((pw - textWidth(foot)) / 2), py + ph - 8, DIM);
}

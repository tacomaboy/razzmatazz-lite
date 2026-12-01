/**
 * Retro HUD drawn straight into the framebuffer with the 3x5 pixel font:
 * view tabs + transition progress, credits/kills/wave, hull/shield/boost bars,
 * minimap with camera footprint, event feed, lock brackets, crosshair and help.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { hex, mix, PAL } from '../render/color';
import { worldBeat } from '../render/worldBeat';
import { drawText, drawTextScaled, textWidth, fillRect, shadeRect } from './font';
import { region, wrap } from './menus';
import { G, glyph as gl } from './glyphs';
import { act, keys as keyHint, padPrompts } from './prompts';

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
  boostMax?: number;
  topSpeed?: number;
  /** 0..1: how bright the boost bar flashes from the beat that just refilled it. */
  boostFlash?: number;
  /**
   * The ship's special (game/specials.ts): its name, its race's colour, what it is doing (charging,
   * in use, recharging, ready), how far along that is (0..1), and 0..1 how bright READY flashes as it comes back.
   */
  special?: { name: string; color: number; state: 'charge' | 'active' | 'recharge' | 'ready'; frac: number; flash: number } | null;
  /** A fighter's cockpit shows the special on its ARM / SPC plate (ui/cockpit/hull.ts): no readout floats over its dash. */
  armPlate?: boolean;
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
  /** The pilot's guns, a line each (a warship's by battery), shown over the ship panel. */
  weapons?: { text: string; color: number }[] | null;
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
  /** The sight's flash on a kill of the pilot's own, 1 fading to 0 (game/juice.ts). */
  killFlash?: number;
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
  /**
   * The Seam (game/trench.ts): bars until the cache wakes, and the count to the Bellows' next opening (3, 2, 1;
   * 0 is NOW, -1 none), and whether a shot just met it shut.
   */
  trench?: { bars: number; count: number; shut: boolean; won: boolean; lost: boolean } | null;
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
  const label = keyHint(`Z ${sp.name}`, 'flight'), bx = x + textWidth(label) + 4;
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

  // 3. Ship status panel (the cockpit has its own instruments), and over it what the ship is armed with.
  if (!s.cockpit) {
  if (s.weapons?.length) {
    const top = H - 63 - 9 - s.weapons.length * 7;
    // (As wide as the longest line needs: a dreadnought's broadside is a mouthful.)
    const wide = Math.max(98, ...s.weapons.map((l) => textWidth(l.text) + 10));
    shadeRect(fb, 2, top, wide, 9 + s.weapons.length * 7, PANEL);
    drawText(fb, 'WEAPONS', 6, top + 3, DIM);
    s.weapons.forEach((l, i) => drawText(fb, l.text, 6, top + 10 + i * 7, l.color));
  }
  shadeRect(fb, 2, H - 61, 98, 59, PANEL);
  drawText(fb, s.shipLabel, 6, H - 57, GOLD);
  const hullLow = s.hull < s.hullMax * 0.3;
  drawText(fb, 'HULL', 6, H - 48, hullLow && blink ? ALERT : WHITE);
  bar(fb, 26, H - 47, 64, s.hull / s.hullMax, HULL);
  drawText(fb, 'SHLD', 6, H - 40, WHITE);
  // (An overcharged shield, past full, shows gold.)
  bar(fb, 26, H - 39, 47, s.shieldMax > 0 ? s.shield / s.shieldMax : 0, s.shield > s.shieldMax + 0.5 ? GOLD : CYAN);
  drawText(fb, String(Math.round(s.shieldMax)), 77, H - 40, CYAN);
  drawText(fb, 'BST', 6, H - 32, WHITE);
  bar(fb, 26, H - 31, 47, s.boost / (s.boostMax ?? 1), s.boostFlash ? mix(BOOST, hex(0xffffff), s.boostFlash) : BOOST);
  drawText(fb, String(Math.round((s.boostMax ?? 1) * 100)), 77, H - 32, BOOST);
  // Warp fuel: one notch per unit.
  drawText(fb, 'FUEL', 6, H - 24, s.fuel <= 0 && blink ? ALERT : WHITE);
  bar(fb, 26, H - 23, 64, s.fuelMax > 0 ? s.fuel / s.fuelMax : 0, hex(0xc890ff));
  for (let i = 1; i < s.fuelMax; i++) fillRect(fb, 26 + Math.round((64 * i) / s.fuelMax), H - 23, 1, 3, INK);
  if (s.special) special(fb, s.special, 6, H - 16);
  drawText(fb, `SPD ${Math.round(s.speed)}${s.topSpeed ? '/' + Math.round(s.topSpeed) : ''}  HOLD ${s.hold}`, 6, H - 8, DIM);
  } else if (s.special && !s.dead && !s.armPlate) {
    // In the cockpit the readout floats over the foot of the dash.
    const w = textWidth(keyHint(`Z ${s.special.name}`, 'flight')) + 24;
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
    const lines = s.feedInGap || textWidth(msg.text) > feedWidth ? wrap(msg.text, feedWidth) : [msg.text];
    if (s.feedInGap && my - (lines.length - 1) * 7 < H - 52) break;
    for (let k = lines.length - 1; k >= 0; k--) {
      if (msg.age <= 2.5 || blink) textShadow(fb, lines[k], feedLeft + Math.floor((feedWidth - textWidth(lines[k])) / 2), my, msg.color);
      my -= 7;
    }
  }

  // 5b. The Seam: the cache's clock, and the count to the Bellows' next opening.
  if (s.trench) {
    const tr = s.trench;
    const t = tr.won ? 'THE WARD IS FALLING' : tr.lost ? 'THE CACHE IS AWAKE' : `THE CACHE WAKES IN ${tr.bars} BAR${tr.bars === 1 ? '' : 'S'}`;
    const c = tr.won ? CYAN : tr.lost || tr.bars <= 8 ? (blink || tr.lost ? ALERT : WHITE) : hex(0xff9a5a);
    textShadow(fb, t, Math.floor((W - textWidth(t)) / 2), 34, c);
    if (tr.count >= 0 && !tr.won && !tr.lost) {
      const n = tr.count === 0 ? 'NOW' : String(tr.count);
      const sc = tr.count === 0 ? 3 : 2;
      const cc = tr.count === 0 ? mix(CYAN, WHITE, worldBeat.kick) : mix(hex(0xff9a5a), WHITE, worldBeat.kick * 0.6);
      drawTextScaled(fb, n, Math.floor((W - textWidth(n) * sc) / 2), 44, cc, sc, INK);
    }
    if (tr.shut && blink) { const u = 'SHUT'; textShadow(fb, u, Math.floor((W - textWidth(u)) / 2), 66, ALERT); }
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
    const base = done ? ALERT : GOLD;
    const c = mix(base, WHITE, worldBeat.kick * 0.12);
    const x0 = Math.round(s.lockX) - r, y0 = Math.round(s.lockY) - r, x1 = x0 + r * 2, y1 = y0 + r * 2;
    for (let i = 0; i < 3; i++) {
      put(fb, x0 + i, y0, c); put(fb, x0, y0 + i, c);
      put(fb, x1 - i, y0, c); put(fb, x1, y0 + i, c);
      put(fb, x0 + i, y1, c); put(fb, x0, y1 - i, c);
      put(fb, x1 - i, y1, c); put(fb, x1, y1 - i, c);
    }
    const t = done ? 'LOCK' : `${Math.round(s.lockProgress * 100)}%`;
    textShadow(fb, t, Math.round(s.lockX) - textWidth(t) / 2, y1 + 3, base);
  }

  // 8. Crosshair.
  drawCrosshair(fb, Math.floor(s.mouseX), Math.floor(s.mouseY), s.killFlash ?? 0);

  // 9. Debug overlay.
  if (s.debug) for (let i = 0; i < s.debug.length; i++) textShadow(fb, s.debug[i], 4, 32 + i * 7, WHITE);

  // 10. Help: the panel itself is drawn by drawHelp (after the frame's click regions are reset, for its tabs).
  if (!s.showHelp) {
    const t = padPrompts() ? `HOLD ${gl(G.BACK)} HELP` : 'H - HELP';
    drawText(fb, t, Math.floor((W - textWidth(t)) / 2), H - 7, DIM);
  }
}

/**
 * The crosshair: four 3px arms with a 2px gap, ink-capped, gold centre. `kill` (1 fading to 0): a kill of the pilot's
 * own, the sight blazes white and a ring flies out of it.
 */
export function drawCrosshair(fb: FrameBuffer, cx: number, cy: number, kill = 0): void {
  for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    put(fb, cx + ux * 6, cy + uy * 6, INK);
    for (let r = 3; r <= 5; r++) put(fb, cx + ux * r, cy + uy * r, WHITE);
  }
  put(fb, cx, cy, mix(GOLD, WHITE, worldBeat.kick * 0.24));
  if (kill > 0.02 && cx > -50) {
    // (Two rings of white, flying out and fading to gold, over four fat arms.)
    const rr = 9 + Math.round((1 - kill) * 12), col = mix(GOLD, WHITE, Math.min(1, kill * 1.3));
    for (let k = 0; k < 120; k++) { const a = (k / 120) * Math.PI * 2; for (const d of [0, 1]) put(fb, Math.round(cx + Math.cos(a) * (rr + d)), Math.round(cy + Math.sin(a) * (rr + d)), col); }
    for (const [ux, uy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let r = 2; r <= 7; r++) for (const o of [-1, 0, 1]) put(fb, cx + ux * r + (uy ? o : 0), cy + uy * r + (ux ? o : 0), mix(GOLD, WHITE, kill));
  }
}

/** The help screen's pages (H): one control a line, its key, then what it does, grouped by what the pilot is doing. */
export const HELP_PAGES: { tab: string; rows: [string, string][] }[] = [
  {
    tab: 'FLY',
    rows: [
      ['W / S', 'THRUST / BRAKE'], ['A / D', 'TURN'], ['SHIFT', 'BOOST'],
      ['A A  D D', 'BARREL ROLL'], ['W W S', 'FAST 180'], ['S S', 'REVERSE KICK'], ['A D A', 'JINK AND FLARES'],
      ['M', 'WARP (SLOW TO CHARGE NEAR HOSTILES)'], ['ENTER', 'JUMP (SLOWLY INTO A GATE RING)'],
    ],
  },
  {
    tab: 'VIEW',
    rows: [
      ['1 2 3 4', 'TOP / ISO / 3RD / COCKPIT'], ['WHEEL', 'ZOOM'], ['C', 'NEXT VIEW'], ['Q / E', 'TURN THE VIEW; COCKPIT: SCREEN PAGES'], [', / .', 'COCKPIT SCREENS: A PAGE BACK'], ['O', 'OUTLINES ON / OFF'],
      ['RMB DRAG', 'FREE CAMERA (OPTIONS > DISPLAY)'], ['HOME', 'FREE CAMERA BACK TO THE VIEW'],
    ],
  },
  {
    tab: 'FIGHT',
    rows: [
      ['MOUSE', 'AIM'], ['LMB / SPACE', 'FIRE'], ['MMB / RMB', 'SELECT A TARGET (RMB: NOT IN FREE CAMERA)'], ['T', 'NEXT TARGET, NEAREST FIRST'], ['F', 'MISSILE (ONCE LOCKED ON)'],
      ['Z', "YOUR SHIP'S RACE SPECIAL"], ['L', 'LAUNCH FIGHTER WING (CARRIER, DREADNOUGHT)'], ['ENTER', 'BOARD (SHIELDS DOWN, CLOSE, SLOW)'], ['ENTER', 'TAKE A CAPTURED SHIP'],
    ],
  },
  {
    tab: 'BOARD',
    rows: [['W A S D', 'MOVE'], ['MOUSE', 'AIM'], ['LMB', 'FIRE'], ['E', 'USE: DOORS, CONSOLES'], ['', 'WRECK HER SYSTEMS, OR TAKE THE BRIDGE'], ['', 'LEAVE BY THE AIRLOCK YOU CAME IN BY']],
  },
  {
    tab: 'PORT',
    rows: [['ENTER', 'DOCK OR TALK (SLOW, NEAR A STATION)'], ['ENTER', 'DESCEND (SLOW, OVER A PLANET)'], ['ENTER', 'LAND (SLOW, AT A CITY DOWN THERE)'], ['CLICK / 1-6', 'GO THROUGH A DOOR'], ['ESC', 'BACK / LAUNCH'], ['J', 'JOURNAL: STORY, CONTRACTS, JOBS']],
  },
  {
    tab: 'CO-OP',
    rows: [['ESC', 'SESSION CODE AND INVITE'], ['Y', 'CHAT  (ENTER SENDS)'], ['ENTER', "JOIN A FRIEND'S CREW / LAUNCH"], ['A / D / S', 'GUNNER: PORT / STARBOARD / DEFENCE'], ['', "THE HELM KEEPS HER FORWARD GUNS"]],
  },
  {
    tab: 'OPTIONS',
    rows: [['N', 'SOUND ON / OFF'], ['B', 'MUSIC ON / OFF'], ['- / =', 'SOUND EFFECTS VOLUME'], ['U', 'MUTE EVERYTHING'], ['F2', 'SHARP OR PIXEL TEXT'], ['P', 'PAUSE (SINGLE PLAYER)'], ['ESC', 'MENU: OPTIONS, SAVE, LOAD']],
  },
];

/** The help by pad (docs/controllers.md): the same pages, the pad's buttons (as swapped in OPTIONS > CONTROLLER). */
export function padHelpPages(): { tab: string; rows: [string, string][] }[] {
  return [
    { tab: 'FLY', rows: [
      [gl(G.LS), 'FLY: POINT, OR CLASSIC BY VIEW'], [act('boost'), 'BOOST'], [gl(G.LS), 'FLICK SIDEWAYS: JINK AND FLARES'],
      [gl(G.UP) + ' / ' + gl(G.LS), 'FAST 180 (OR FLICK BACK)'], [gl(G.DPAD_LR), 'BARREL ROLL'], [gl(G.DOWN), 'REVERSE KICK'],
      [gl(G.BACK), 'MAP AND WARP'], [act('use'), 'THE PROMPT: DOCK, LAND, JUMP, BOARD'],
    ] },
    { tab: 'FIGHT', rows: [
      [gl(G.RS), 'AIM (PULLED ONTO A HOSTILE NEAR IT)'], [act('fire'), 'FIRE'], [act('missile'), 'MISSILES AT A LOCK'],
      [act('special'), 'SPECIAL (HOLD TO CHARGE)'], [gl(G.R3), 'NEXT TARGET'], [act('view'), 'HOLD: LAUNCH THE WING'],
    ] },
    { tab: 'VIEW', rows: [
      [act('view'), 'NEXT VIEW'], [gl(G.BACK) + gl(G.DPAD_UD), 'HOLD BACK: ZOOM'], [act('camL') + ' / ' + act('camR'), 'TURN THE VIEW'],
      [gl(G.RS), 'FIRST PERSON: PAN THE SIGHT'], [gl(G.L3), 'JOURNAL'], [gl(G.BACK), 'HOLD: HELP (IN A SESSION: CHAT)'], [gl(G.START), 'PAUSE MENU'],
    ] },
    { tab: 'ON FOOT', rows: [
      [gl(G.LS), 'WALK (ALL THE WAY OR CLICKED IN: RUN)'], [gl(G.RS), 'AIM'], [act('fire') + ' / ' + gl(G.A), 'FIRE'],
      [gl(G.X), 'USE'], [gl(G.DPAD), 'THE HACKING PANEL ARROWS'], [gl(G.B), 'OUT OF A PANEL'], [gl(G.Y), 'VIEW'],
    ] },
    { tab: 'MENUS', rows: [
      [gl(G.DPAD) + ' / ' + gl(G.LS), 'MOVE'], [gl(G.A), 'CHOOSE'], [gl(G.B), 'BACK'], [gl(G.LB) + ' / ' + gl(G.RB), 'CHANGE A SETTING, OR THE TAB'],
      [gl(G.X), 'REFUEL, RECHARGE'], [gl(G.RT), 'HOLD: TEN AT A TIME'], [gl(G.RS), 'MAP, YARD, OUTFIT: POINTER (A CLICKS)'], [gl(G.START), 'IN PORT: THE PAUSE MENU'],
    ] },
  ];
}
/**
 * The help is up: does this frame's input close it? Esc (a pad's B or START) or a pad's BACK (G.BACK is its button's number). The Esc is
 * taken, so nothing under the help (the flight's pause menu, a port screen's step back) hears the same press.
 */
export function helpCloses(input: { pressed(code: string): boolean; unpress(code: string): void }, padEdges: readonly number[], pad: boolean): boolean {
  if (!input.pressed('Escape') && !(pad && padEdges.includes(G.BACK))) return false;
  input.unpress('Escape');
  return true;
}
/** The help's pages for the device in hand. */
export function helpPages(): { tab: string; rows: [string, string][] }[] {
  return padPrompts() ? padHelpPages() : HELP_PAGES;
}

const HELP_BG = hex(0x0b1024);
const CAP_FACE = hex(0xe4e8f2), CAP_SHINE = hex(0xffffff), CAP_SKIRT = hex(0x8e94ac), CAP_RIM = hex(0x2a3048), CAP_INK = hex(0x1a2040);

/**
 * One key drawn as a physical keycap seen from a little above: a dark outline, the key's skirt (its
 * darker sides and front), and the raised top face narrower than the skirt, with a shine along its top
 * edge and the label on it. Returns its width.
 */
function keycap(fb: FrameBuffer, label: string, x: number, y: number): number {
  const w = Math.max(11, textWidth(label) + 8);
  fillRect(fb, x + 1, y, w - 2, 11, CAP_RIM);
  fillRect(fb, x, y + 1, w, 9, CAP_RIM);
  fillRect(fb, x + 1, y + 1, w - 2, 9, CAP_SKIRT);
  fillRect(fb, x + 2, y + 1, w - 4, 7, CAP_FACE);
  fillRect(fb, x + 2, y + 1, w - 4, 1, CAP_SHINE);
  drawText(fb, label, x + Math.floor((w - textWidth(label)) / 2), y + 2, CAP_INK);
  return w;
}

/**
 * A control's keys, as keycaps in a row (drawn when `draw`), and the row's width: words are keys, a
 * slash between them means either, and a double space parts two presses (A A  D D).
 */
function keys(fb: FrameBuffer, k: string, x: number, y: number, draw: boolean): number {
  let w = 0;
  for (const t of k.split(' ')) {
    if (t === '') { w += 3; continue; }
    // (A pad's buttons are pictures already: no keycap round them.)
    if (/[\uE000-\uE0FE]/.test(t)) { if (draw) drawText(fb, t, x + w, y + 2, WHITE); w += textWidth(t) + 2; continue; }
    if (t === '/') { if (draw) drawText(fb, '/', x + w + 1, y + 2, DIM); w += textWidth('/') + 3; continue; }
    w += (draw ? keycap(fb, t, x + w, y) : Math.max(11, textWidth(t) + 8)) + 2;
  }
  return Math.max(0, w - 2);
}

/**
 * The help screen (H): a row of tabs and one page under it, a key column (cyan) and what each does
 * (white), on solid ground: `full` (single player, where help pauses the game) fills the whole screen
 * dark blue; in a session, where space runs on, only the panel is solid. TAB or a click on a tab
 * (`help:<n>`) turns the page. Drawn after the frame's click regions are reset, so its tabs take clicks.
 */
export function drawHelp(fb: FrameBuffer, page: number, full: boolean): void {
  const W = fb.width, H = fb.height;
  const HELP_PAGES = helpPages();
  const rows = Math.max(...HELP_PAGES.map((p) => p.rows.length));
  const keyW = Math.max(...HELP_PAGES.flatMap((p) => p.rows.map((r) => keys(fb, r[0], 0, 0, false))));
  const actW = Math.max(...HELP_PAGES.flatMap((p) => p.rows.map((r) => textWidth(r[1]))));
  const tabsW = HELP_PAGES.reduce((n, p) => n + textWidth(p.tab) + 9, -3);
  const pw = Math.min(W - 4, Math.max(tabsW, keyW + 10 + actW) + 16), ph = 40 + rows * 13;
  const px = Math.floor((W - pw) / 2), py = Math.max(2, Math.floor((H - ph) / 2));
  if (full) fillRect(fb, 0, 0, W, H, HELP_BG);
  else fillRect(fb, px, py, pw, ph, HELP_BG);
  fillRect(fb, px, py, pw, 1, GOLD);
  fillRect(fb, px, py + ph - 1, pw, 1, GOLD);
  fillRect(fb, px, py, 1, ph, GOLD);
  fillRect(fb, px + pw - 1, py, 1, ph, GOLD);
  // The tabs: the open page lit gold, the rest dim (lit while the pointer is over them).
  let x = px + 8;
  HELP_PAGES.forEach((p, i) => {
    const w = textWidth(p.tab) + 6, on = i === page;
    const hot = region(x, py + 6, w, 11, `help:${i}`);
    fillRect(fb, x, py + 6, w, 11, on ? GOLD : hot ? hex(0x2a3460) : hex(0x161c38));
    drawText(fb, p.tab, x + 3, py + 9, on ? HELP_BG : hot ? WHITE : DIM);
    x += w + 3;
  });
  fillRect(fb, px + 8, py + 19, pw - 16, 1, mix(GOLD, HELP_BG, 0.55));
  // The page: keycaps right-aligned in their column, what they do beside them.
  const kx = px + 8 + keyW, ax = kx + 10;
  (HELP_PAGES[page]?.rows ?? []).forEach(([k, a], i) => {
    const y = py + 25 + i * 13;
    if (k) keys(fb, k, kx - keys(fb, k, 0, 0, false), y, true);
    drawText(fb, a, k ? ax : px + 8, y + 2, k ? WHITE : DIM);
  });
  const foot = padPrompts() ? `${gl(G.DPAD_LR)} PAGES     ${gl(G.B)} CLOSE` : 'TAB / CLICK - NEXT PAGE     H - CLOSE';
  drawText(fb, foot, px + Math.floor((pw - textWidth(foot)) / 2), py + ph - 9, DIM);
}

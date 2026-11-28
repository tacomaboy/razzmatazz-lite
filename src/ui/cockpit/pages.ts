/**
 * The pages of the cockpit's two screens (docs/dashboards.md): which ones a seat has, which one each screen
 * shows, how a key, a right click, a pad's bumper or a tap turns them, and when they turn by themselves.
 *
 * Small craft: the left screen SHIP, DMG, WPN; the right TGT, COM (and CRG on a hauler). A bridge's side
 * consoles: TAC, DMG, WPN and NAV, TGT, COM. A screen never has more than three.
 *
 * By themselves (unless OPTIONS > DISPLAY > COCKPIT SCREENS is MANUAL): the left screen shows DMG for four
 * seconds after a hit of a tenth of the hull or a system going down; the right shows TGT on a lock or a new
 * target, and COM while a line comes in, unless a hostile is locked. A page turned by hand holds for six seconds.
 */

export const P_SHIP = 0, P_DMG = 1, P_WPN = 2, P_TAC = 3, P_TGT = 4, P_COM = 5, P_CRG = 6, P_NAV = 7;
export const PAGE_CODE = ['SHP', 'DMG', 'WPN', 'TAC', 'TGT', 'COM', 'CRG', 'NAV'];
/** Each page's 5 x 5 icon, top row first, one bit a pixel (the high bit is the top left). */
export const PAGE_ICON = [
  0b00100_01110_01110_11111_10101, // SHP: a hull from above
  0b10101_01110_11011_01110_10101, // DMG: a burst
  0b00100_00000_10101_00000_00100, // WPN: a sight
  0b01110_10001_10101_10011_01110, // TAC: a scope
  0b11011_10001_00100_10001_11011, // TGT: brackets
  0b10001_01010_00100_00100_01110, // COM: an aerial
  0b11111_10101_11111_10101_11111, // CRG: a crate
  0b00100_01110_10101_00100_00100, // NAV: a heading
];

/** Seconds a page turned by hand holds against the automatic choice; and how long DMG shows after a hard hit. */
export const HOLD = 6, DMG_SHOW = 4;

export interface DashUi {
  /** This seat's pages, left screen then right (set by dashSeat). */
  readonly pages: [number[], number[]];
  /** Which page each screen shows (an index into its list). */
  readonly at: [number, number];
  /** Seconds a hand-turned page still holds. */
  readonly hold: [number, number];
  /** An automatic page's seconds left (0: none) and the page it took over from. */
  readonly autoT: [number, number];
  readonly back: [number, number];
  /** Seconds since each screen last changed page (a new page wipes in). */
  readonly turned: [number, number];
  /** OPTIONS: the screens never turn by themselves. */
  manual: boolean;
  /** The master caution was acknowledged (a page press); it stays dark until something new is wrong. */
  ack: boolean;
  /** Where each screen is drawn this frame: x, y, w, h (w 0: none). The mouse and the touch layer read it. */
  readonly rects: Int16Array;
  /** Which seat the lists are for (a change starts both screens on their first page): -1 none yet. */
  seat: number;
  /** Presses waiting for the next drawn frame: +1 / -1 per screen. */
  readonly press: [number, number];
}

export const dash: DashUi = {
  pages: [[P_SHIP, P_DMG, P_WPN], [P_TGT, P_COM]], at: [0, 0], hold: [0, 0], autoT: [0, 0], back: [0, 0], turned: [9, 9],
  manual: false, ack: false, rects: new Int16Array(8), seat: -1, press: [0, 0],
};

/**
 * The pages a seat has: a hauler's right screen has CRG; a bridge's consoles TAC and NAV (`mirror`: the scope's
 * console is on the right, so its pages are the right screen's); a narrow screen one page fewer on the right
 * (TGT and COM share it: a call shows on TGT unless a hostile is locked).
 */
export function dashSeat(cls: number, bridge: boolean, narrow: boolean, mirror = false): void {
  // (The seat as a number: nothing is built each frame to compare it.)
  const key = cls * 8 + (bridge ? 4 : 0) + (narrow ? 2 : 0) + (mirror ? 1 : 0);
  if (dash.seat === key) return;
  dash.seat = key;
  const L = dash.pages[mirror ? 1 : 0], R = dash.pages[mirror ? 0 : 1];
  L.length = 0; R.length = 0;
  if (bridge) { L.push(P_TAC, P_DMG, P_WPN); R.push(P_NAV, P_TGT, P_COM); }
  else {
    L.push(P_SHIP, P_DMG, P_WPN);
    R.push(P_TGT);
    if (!narrow) R.push(P_COM);
    if (cls >= 1 && cls <= 3) R.push(P_CRG);
  }
  dash.at[0] = dash.at[1] = 0;
  dash.autoT[0] = dash.autoT[1] = 0;
  dash.hold[0] = dash.hold[1] = 0;
}

/** The page a screen shows. */
export function pageOf(screen: number): number {
  const list = dash.pages[screen];
  return list[Math.min(list.length - 1, dash.at[screen])] ?? -1;
}

/** Turn a screen's page by hand (+1 on, -1 back): it holds for HOLD seconds, and the master caution is acknowledged. */
export function pressPage(screen: number, dir: number): void {
  const n = dash.pages[screen].length;
  if (!n) return;
  dash.at[screen] = (dash.at[screen] + (dir < 0 ? n - 1 : 1)) % n;
  dash.hold[screen] = HOLD;
  dash.autoT[screen] = 0;
  dash.turned[screen] = 0;
  dash.ack = true;
}

/** The screen that has a page: `hint` if it does, else the other (a mirrored bridge has them the other way round); -1 if neither. */
export function screenOf(page: number, hint: number): number {
  return dash.pages[hint].includes(page) ? hint : dash.pages[1 - hint].includes(page) ? 1 - hint : -1;
}

/** Show a page by itself (the automatic choice), unless a hand-turned one holds or the screens are MANUAL. `t`: for how long (0: until told otherwise). */
export function autoPage(hint: number, page: number, t: number): void {
  const screen = screenOf(page, hint);
  if (screen < 0 || dash.manual || dash.hold[screen] > 0) return;
  const i = dash.pages[screen].indexOf(page);
  if (i < 0 || i === dash.at[screen]) { if (i >= 0 && t > 0) dash.autoT[screen] = Math.max(dash.autoT[screen], t); return; }
  if (dash.autoT[screen] <= 0) dash.back[screen] = dash.at[screen];
  dash.at[screen] = i;
  dash.autoT[screen] = t > 0 ? t : 0;
  dash.turned[screen] = 0;
}

/** Leave an automatic page for the one it took over from. */
export function autoBack(screen: number): void {
  if (dash.manual || dash.hold[screen] > 0) return;
  if (dash.back[screen] !== dash.at[screen]) { dash.at[screen] = Math.min(dash.back[screen], dash.pages[screen].length - 1); dash.turned[screen] = 0; }
  dash.autoT[screen] = 0;
}

/** Time passes for the screens (dt 0: a still, nothing moves on). Presses made since the last frame are applied. */
export function tickPages(dt: number): void {
  for (let s = 0; s < 2; s++) {
    if (dash.press[s]) { pressPage(s, dash.press[s]); dash.press[s] = 0; }
    if (dt <= 0) continue;
    dash.turned[s] += dt;
    if (dash.hold[s] > 0) dash.hold[s] = Math.max(0, dash.hold[s] - dt);
    if (dash.autoT[s] > 0) { dash.autoT[s] -= dt; if (dash.autoT[s] <= 0) autoBack(s); }
  }
}

/** Which screen is under a point of the frame (-1: neither). */
export function screenAt(x: number, y: number): number {
  const r = dash.rects;
  for (let s = 0; s < 2; s++) if (r[s * 4 + 2] > 0 && x >= r[s * 4] && y >= r[s * 4 + 1] && x < r[s * 4] + r[s * 4 + 2] && y < r[s * 4 + 1] + r[s * 4 + 3]) return s;
  return -1;
}

/** Back to a fresh seat: first pages, nothing held, nothing automatic (tools/gallery/dash.ts, tools/dash/test.ts). */
export function resetDash(): void {
  dash.seat = -1;
  dash.at[0] = dash.at[1] = 0; dash.hold[0] = dash.hold[1] = 0; dash.autoT[0] = dash.autoT[1] = 0;
  dash.back[0] = dash.back[1] = 0; dash.turned[0] = dash.turned[1] = 9; dash.press[0] = dash.press[1] = 0;
  dash.ack = false;
  dash.rects.fill(0);
}

/** No screens on the frame (the view is not the cockpit's): nothing for the mouse or a finger to hit. */
export function clearScreens(): void {
  dash.rects.fill(0);
}

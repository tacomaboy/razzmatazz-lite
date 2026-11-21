/**
 * A new game's opening scenes, before flight begins and before Mara Vann's first call.
 *
 *   1. Razz asleep in the bunk of a cramped courier cabin, docked at Kestrel Haven: night lights,
 *      the alarm blinking unanswered, clutter that says Razz scrapes by hauling other people's cargo.
 *   2. A call comes in. Razz stirs, grumbles and sits up, and the cabin lights come on.
 *   3. The wall screen flickers on: Ambrose Telk, estate counsel, nervous, with the news. Corwin
 *      Vann is dead, Razz is in the will, and Corwin's sealed case is at the hatch. Two replies
 *      on the call set flags the story remembers (warm, cold or doubtful about Corwin; trusting or
 *      suspicious of Telk).
 *   4. Razz pulls on a jacket, picks up the case and heads for the flight deck.
 *   5. Which ship Razz flies: three light hulls on turntables (a scrapper fighter, the all-round
 *      shuttle, a hauling transport), with honest numbers.
 *
 * Drawn into the game's framebuffer at the port rooms' scale (people about fifty pixels tall),
 * the cabin in one-point perspective. Enter or a click moves things on, Esc (or SKIP) jumps
 * straight to the ship. Space does not run while this plays; main.ts hands the result (flags,
 * the journal's record, the hull) to the world once Razz launches.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { Camera } from '../render/camera';
import { makeInstance, type StackRenderer } from '../render/stack';
import { hex, mix, shade } from '../render/color';
import { sfx } from '../audio/sound';
import { drawText, fillRect, textWidth } from './font';
import { border, region, text, wrap } from './menus';
import { CONTACT_LOOKS, Portrait, PH, PW } from './portraits';
import { CONTACTS } from '../game/story';
import { CLASSES, RACES, modelId, topSpeed } from '../game/races';
import { voxelModel } from '../game/shipModels';
import { INK, bayer, disc, glow, line, poly, put, rect, type Surf } from './scenes/kit';

const H_ = hex;
const WHITE = H_(0xeef2f6), GOLD = H_(0xf2d36b), DIM = H_(0x6b7288), SEL = H_(0x2a3150), HOVER = H_(0x222842), CYAN = H_(0x6ff3ff), RED = H_(0xff5d5d);

type Who = 'razz' | 'telk';
interface Say { who: Who; text: string }
interface Option { text: string; set: string; log: string; reply: string[] }
type Item = Say | { ask: Option[] };

/** The call, in Telk's voice: fussy, formal, and frightened of something he does not name. */
const CALL: Item[] = [
  { who: 'telk', text: "Ah. You're awake. Ambrose Telk, of Telk and Marrow, estate counsel. You are Razz?" },
  { who: 'telk', text: "Courier licence four-four-nine? Good. Good. I'm afraid I have difficult news." },
  { who: 'telk', text: 'Your uncle, Corwin Vann, died nine days ago. A docking accident, at Korrex.' },
  {
    ask: [
      { text: "WE HADN'T SPOKEN IN YEARS.", set: 'cold', log: "CORWIN AND RAZZ HADN'T SPOKEN IN YEARS.", reply: ['So I gathered. He spoke of you all the same. Often enough to name you in his will.'] },
      { text: 'HE WAS FAMILY. WHAT HAPPENED?', set: 'warm', log: 'RAZZ TOOK THE NEWS OF CORWIN HARD.', reply: ["I'm so sorry. A clamp failure, the report says. It says it was very quick."] },
      { text: 'A DOCKING ACCIDENT? CORWIN?', set: 'doubt', log: "RAZZ DIDN'T BELIEVE IN THE DOCKING ACCIDENT.", reply: ['That is what the report says. I only read reports, Razz. I find it safer.'] },
    ],
  },
  { who: 'telk', text: 'To business. You are named in the will. The estate is, regrettably, mostly debts.' },
  { who: 'telk', text: 'After the creditors you receive a modest sum, and one sealed personal case from his ship.' },
  { who: 'telk', text: 'It went out to you by bonded courier last night. It should be at your hatch by now.' },
  { who: 'telk', text: "I'd keep it sealed, if I were you. And close. I-- that is, the estate would advise it." },
  {
    ask: [
      { text: 'YOU SEEM NERVOUS, MR TELK.', set: 'suspicious', log: 'TELK WAS NERVOUS ABOUT SOMETHING, AND RAZZ NOTICED.', reply: ['Nervous? No. No, it is the hour. Early calls. Indigestion.', 'Good day, Razz. Do be careful.'] },
      { text: 'THANK YOU, MR TELK.', set: 'trusting', log: 'RAZZ TRUSTED THE ESTATE ATTORNEY.', reply: ["Of course. It's what I'm-- of course.", 'If anyone asks you about the case, refer them to me. Anyone at all.'] },
    ],
  },
];

/** The three hulls Razz might have been scraping by in. */
export interface Starter { race: number; cls: number; role: string; blurb: string; flag: string }
export const STARTERS: Starter[] = [
  { race: 6, cls: 0, role: 'THE SCRAPPER', blurb: 'PATCHED TOGETHER FROM THREE MORVAK WRECKS. QUICK AND MEAN, WITH MISSILES, BUT SHE HOLDS ALMOST NOTHING.', flag: 'ship_fighter' },
  { race: 0, cls: 1, role: 'THE ALL-ROUNDER', blurb: 'A HELIOS COURIER SHUTTLE ON HER THIRD OWNER. NIMBLE, DECENTLY ARMED, A FAIR HOLD. A BIT OF EVERYTHING.', flag: 'ship_shuttle' },
  { race: 3, cls: 2, role: 'THE HAULER', blurb: 'A SECOND-HAND OSSAR TRANSPORT BUILT LIKE A VAULT. SLOW TO TURN, BUT TOUGH, AND SHE CARRIES THIRTY.', flag: 'ship_transport' },
];

type Phase = 'sleep' | 'ring' | 'grumble' | 'wake' | 'answer' | 'connect' | 'call' | 'hangup' | 'think' | 'leave' | 'fade' | 'ship' | 'done';
/** Seconds the timed phases take (the talking ones wait for the player). */
const DUR: Partial<Record<Phase, number>> = { sleep: 5.5, ring: 2.6, wake: 1.7, connect: 1.0, hangup: 0.8, leave: 6.4, fade: 0.8 };

/** What main.ts passes in each frame (the game's Input, or the gallery's scripted one). */
export interface OpeningInput { pressed(code: string): boolean }

// ---- palette ------------------------------------------------------------------------------------
const C = {
  wall: H_(0x8c8678), wallLo: H_(0x7a7468), seam: H_(0x5c5850), rivet: H_(0xb4ac94), trim: H_(0xb08a3a),
  ceil: H_(0x5a5652), ceilLo: H_(0x4a4744), floor: H_(0x4c4e58), floorLine: H_(0x383a44), mat: H_(0x3c5848),
  recess: H_(0x46423e), mattress: H_(0xcfc6b0), sheet: H_(0xe2ddcf), blanket: H_(0x4a6a9a), patch: H_(0xa0623a), pillow: H_(0xeae6da),
  crateO: H_(0xc8782c), crateB: H_(0x3a6a9a), crateT: H_(0xa08a5a), label: H_(0xe8e2d0),
  frame: H_(0x3a3c46), glass: H_(0x142028), hatch: H_(0x9a948a), haz: H_(0xe8b020), locker: H_(0x667686),
  // Razz
  skin: H_(0xb07a52), hair: H_(0x2a1e2a), streak: H_(0x3ad8c8), tee: H_(0x8a909c), jacket: H_(0xd8742c), pants: H_(0x3a4050), boots: H_(0x24242c),
  case: H_(0x3a3e4a), caseTrim: H_(0xb08a3a),
};

const darkMemo = new Map<number, number>();
/** The cabin on its night cycle: everything dim and blue. */
function dark(c: number): number {
  let d = darkMemo.get(c);
  if (d === undefined) {
    d = mix(shade(c, 0.42), H_(0x0c1430), 0.2);
    darkMemo.set(c, d);
  }
  return d;
}

/** Pixel Z (5x5) for the sleeper. */
const ZED = ['11111', '00010', '00100', '01000', '11111'];

export class Opening {
  phase: Phase = 'sleep';
  /** Seconds into the current phase, and into the whole opening. */
  pt = 0;
  t = 0;
  done = false;
  /** What Razz said on the call (flags for the story) and the journal's record of it. */
  readonly flags: string[] = [];
  readonly log: string[] = [];
  /** The hull picked on the last page. */
  shipSel = 1;
  get ship(): Starter { return STARTERS[this.shipSel]; }

  // Talking.
  private queue: Item[] = [];
  private cur: Say | null = null;
  private chars = 0;
  private asking: Option[] | null = null;
  private sel = 0;
  private said = '';
  private ringT = 0;

  // Drawing.
  private W = 0;
  private H = 0;
  private bg = new Uint32Array(0);
  /** 1 where the backdrop gives its own light (it stays bright at night). */
  private emis = new Uint8Array(0);
  private fig: Surf = { width: 0, height: 0, color: new Uint32Array(0) };
  private telk = new Portrait(CONTACT_LOOKS.telk);
  private razz = new Portrait(CONTACT_LOOKS.razz);
  private off: Surf = { width: PW + 2, height: PH + 2, color: new Uint32Array((PW + 2) * (PH + 2)) };
  private off2: Surf = { width: PW + 2, height: PH + 2, color: new Uint32Array((PW + 2) * (PH + 2)) };
  private cam = new Camera();
  private spin = 0.6;
  // Layout (set by build).
  private cx = 0; private fl = 0; private top = 0; private vy = 0; private bx0 = 0; private bx1 = 0;
  /** The wall screen and the hatch (set by build). */
  private scr = { x: 0, y: 0, w: 60, h: 62 };
  private hatch = { x: 0, w: 36, h: 62 };

  // ---- flow -------------------------------------------------------------------------------------

  private go(p: Phase): void {
    this.phase = p;
    this.pt = 0;
    this.cur = null;
    this.chars = 0;
    this.said = '';
    this.asking = null;
    if (p === 'grumble') this.talk([{ who: 'razz', text: 'Mmh... who calls at six in the morning?' }]);
    else if (p === 'answer') this.talk([{ who: 'razz', text: 'Lights. ...Lights! Okay, okay. Answer call.' }]);
    else if (p === 'call') this.talk(CALL.slice());
    else if (p === 'think') {
      const f = this.flags;
      const t = f.includes('cold') ? 'A modest sum and a box. Thanks, Uncle Corwin. Very you.'
        : f.includes('warm') ? "...Okay, Corwin. Let's see what you left me."
        : f.includes('doubt') ? 'A docking accident. Corwin could dock blind drunk in a solar storm.'
        : 'A modest sum and a sealed case. Huh.';
      this.talk([{ who: 'razz', text: t }]);
    } else if (p === 'connect' || p === 'hangup') sfx('comm');
    else if (p === 'ship') sfx('mapOpen');
  }

  private talk(items: Item[]): void {
    this.queue = items;
    this.next();
  }

  /** The next thing on the channel: a line, or a question with replies. */
  private next(): void {
    const it = this.queue.shift();
    if (!it) { this.cur = null; this.endTalk(); return; }
    if ('ask' in it) { this.asking = it.ask; this.sel = 0; return; }
    this.cur = it;
    this.chars = 0;
    if (it.who === 'telk' && this.phase === 'call' && !this.said) sfx('comm');
  }

  private endTalk(): void {
    const after: Partial<Record<Phase, Phase>> = { grumble: 'wake', answer: 'connect', call: 'hangup', think: 'leave' };
    this.go(after[this.phase] ?? 'ship');
  }

  /** Enter or a click: finish the line, the next line, or the rest of a timed moment. */
  advance(): void {
    if (this.phase === 'ship' || this.phase === 'done') return;
    if (this.asking) return;
    if (this.cur) {
      if (this.chars < this.cur.text.length) { this.chars = this.cur.text.length; return; }
      this.said = '';
      this.next();
      return;
    }
    // A timed moment: skip to its end.
    if (this.phase === 'leave') this.go('fade');
    else if (DUR[this.phase] !== undefined) this.pt = DUR[this.phase]!;
  }

  /** A reply on the call. */
  choose(i: number): void {
    const o = this.asking?.[i];
    if (!o) return;
    sfx('uiSelect');
    this.flags.push(o.set);
    this.log.push(o.log);
    this.asking = null;
    this.queue.unshift(...o.reply.map((text): Say => ({ who: 'telk', text })));
    this.next();
    this.said = o.text;
  }

  /** Esc: past the scenes, straight to the ship. */
  skip(): void {
    if (this.phase === 'ship' || this.phase === 'done') return;
    sfx('uiBack');
    this.go('ship');
  }

  pickShip(i: number): void {
    if (i < 0 || i >= STARTERS.length || i === this.shipSel) return;
    this.shipSel = i;
    sfx('uiMove');
  }

  launch(): void {
    if (this.phase !== 'ship') return;
    sfx('launch');
    this.flags.push(this.ship.flag);
    this.done = true;
    this.phase = 'done';
  }

  /** Keys and last frame's click (an id from menus' click regions). */
  handle(input: OpeningInput, clicked: string | null): void {
    const ok = input.pressed('Enter') || input.pressed('Space');
    if (this.phase === 'ship') {
      if (input.pressed('KeyA') || input.pressed('ArrowLeft') || input.pressed('KeyW') || input.pressed('ArrowUp')) this.pickShip((this.shipSel + 2) % 3);
      if (input.pressed('KeyD') || input.pressed('ArrowRight') || input.pressed('KeyS') || input.pressed('ArrowDown')) this.pickShip((this.shipSel + 1) % 3);
      for (let i = 0; i < 3; i++) if (input.pressed(`Digit${i + 1}`)) this.pickShip(i);
      if (clicked && clicked.startsWith('op:ship:')) {
        const i = +clicked.slice(8);
        if (i === this.shipSel) this.launch(); else this.pickShip(i);
      }
      if (ok || clicked === 'op:launch') this.launch();
      return;
    }
    if (input.pressed('Escape') || clicked === 'op:skip') { this.skip(); return; }
    if (this.asking) {
      const n = this.asking.length;
      if (input.pressed('KeyW') || input.pressed('ArrowUp')) { this.sel = (this.sel + n - 1) % n; sfx('uiMove'); }
      if (input.pressed('KeyS') || input.pressed('ArrowDown')) { this.sel = (this.sel + 1) % n; sfx('uiMove'); }
      for (let i = 0; i < n; i++) if (input.pressed(`Digit${i + 1}`)) { this.choose(i); return; }
      if (clicked && clicked.startsWith('op:choice:')) { this.choose(+clicked.slice(10)); return; }
      if (ok) this.choose(this.sel);
      return;
    }
    if (ok || clicked === 'op:panel' || clicked === 'op:scene') this.advance();
  }

  update(dt: number): void {
    if (this.done) return;
    this.t += dt;
    this.pt += dt;
    this.spin += dt * 0.7;
    if (this.cur && this.chars < this.cur.text.length) this.chars = Math.min(this.cur.text.length, this.chars + dt * 48);
    // The call chimes until it is answered.
    if (this.phase === 'ring' || this.phase === 'grumble' || this.phase === 'wake' || this.phase === 'answer') {
      this.ringT -= dt;
      if (this.ringT <= 0) { sfx('comm'); this.ringT = 1.6; }
    }
    const d = DUR[this.phase];
    if (d !== undefined && this.pt >= d) {
      const after: Partial<Record<Phase, Phase>> = { sleep: 'ring', ring: 'grumble', wake: 'answer', connect: 'call', hangup: 'think', leave: 'fade', fade: 'ship' };
      this.go(after[this.phase] ?? 'ship');
    }
    // A few sounds that belong to moments of the walk out.
    if (this.phase === 'leave') {
      for (const [at, s] of [[1.55, 'pickup'], [3.55, 'pickup'], [5.1, 'door']] as const)
        if (this.pt >= at && this.pt - dt < at) sfx(s);
    }
    if (this.phase === 'wake' && this.pt >= 0.6 && this.pt - dt < 0.6) sfx('uiTab');
  }

  /** The player is being asked something, or the scene waits for Enter (for the gallery). */
  get waiting(): boolean {
    return !!this.asking || (!!this.cur && this.chars >= this.cur.text.length);
  }
  get choosing(): boolean { return !!this.asking; }

  // ---- drawing ----------------------------------------------------------------------------------

  draw(fb: FrameBuffer, stacks: StackRenderer | null, dt: number): void {
    if (fb.width !== this.W || fb.height !== this.H) this.build(fb.width, fb.height);
    const W = this.W, Hh = this.H;
    region(0, 0, W, Hh, 'op:scene');
    if (this.phase === 'ship' || this.phase === 'done') {
      this.drawShips(fb, stacks);
      return;
    }
    const px = fb.color;
    px.set(this.bg);
    this.drawProps(fb);
    this.drawRazz(fb);
    if (this.through()) this.hatchDoor(fb as unknown as Surf, this.hatchOpen());
    // Night: everything but the lights dims; the lights come up as Razz wakes.
    const k = this.lightLevel();
    if (k < 1) {
      for (let y = 0; y < Hh; y++) {
        const row = y * W;
        for (let x = 0; x < W; x++) {
          const i = row + x;
          if (!this.emis[i] && bayer(x, y) >= k) px[i] = dark(px[i]);
        }
      }
    }
    this.drawLights(fb, k);
    this.drawScreen(fb, dt);
    // Through the hatch and gone: the picture goes dark.
    if (this.phase === 'fade') {
      const a = Math.min(1, this.pt / (DUR.fade! * 0.8));
      for (let y = 0; y < Hh; y++) for (let x = 0; x < W; x++) if (bayer(x, y) < a) px[y * W + x] = INK;
    }
    this.drawCaption(fb);
    this.drawPanel(fb, dt);
    // SKIP, quietly in the corner.
    const sk = 'ESC  SKIP';
    const sx = W - textWidth(sk) - 6;
    const hot = region(sx - 3, 3, textWidth(sk) + 6, 10, 'op:skip');
    fillRect(fb, sx - 3, 3, textWidth(sk) + 6, 10, hot ? H_(0x2a3150) : H_(0x0c0e18));
    border(fb, sx - 3, 3, textWidth(sk) + 6, 10, hot ? WHITE : H_(0x3a4060));
    text(fb, sk, sx, 5, hot ? WHITE : H_(0x9aa4c8));
  }

  /** 0 = night, 1 = the cabin lights fully on (they flicker up as Razz sits up). */
  private lightLevel(): number {
    const p = this.phase;
    if (p === 'sleep' || p === 'ring' || p === 'grumble') return 0;
    if (p === 'wake') {
      const t = this.pt;
      if (t < 0.6) return 0;
      if (t < 0.66) return 0.75;
      if (t < 0.8) return 0.1;
      if (t < 0.86) return 0.9;
      if (t < 0.95) return 0.35;
      return Math.min(1, 0.55 + (t - 0.95) * 1.2);
    }
    return 1;
  }

  // ---- the cabin, painted once per size ----------------------------------------------------------

  /** A point on the back wall's plane (x, y), brought d toward the viewer (one-point perspective). */
  private P(x: number, y: number, d: number): [number, number] {
    return [this.cx + (x - this.cx) * (1 + d), this.vy + (y - this.vy) * (1 + d)];
  }
  private quad(s: Surf, a: [number, number], b: [number, number], c: [number, number], d: [number, number], col: number): void {
    poly(s, [a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]], col);
  }
  /** A line between two points on a side wall (x fixed), the floor or the ceiling. */
  private pline(s: Surf, a: [number, number], b: [number, number], col: number): void {
    line(s, a[0], a[1], b[0], b[1], col);
  }

  private build(W: number, H: number): void {
    this.W = W;
    this.H = H;
    this.bg = new Uint32Array(W * H);
    this.emis = new Uint8Array(W * H);
    this.fig = { width: W, height: H, color: new Uint32Array(W * H) };
    const s: Surf = { width: W, height: H, color: this.bg };
    const cx = (this.cx = W >> 1);
    const fl = (this.fl = H - 72);
    const top = (this.top = fl - 112);
    this.vy = fl - 50;
    const bx0 = (this.bx0 = cx - 150), bx1 = (this.bx1 = cx + 150);
    const P = (x: number, y: number, d: number) => this.P(x, y, d);
    const FAR = 4;
    // Ceiling, side walls and deck.
    this.quad(s, P(bx0, top, 0), P(bx1, top, 0), P(bx1, top, FAR), P(bx0, top, FAR), C.ceil);
    this.quad(s, P(bx0, top, 0), P(bx0, fl, 0), P(bx0, fl, FAR), P(bx0, top, FAR), C.wallLo);
    this.quad(s, P(bx1, top, 0), P(bx1, fl, 0), P(bx1, fl, FAR), P(bx1, top, FAR), shade(C.wallLo, 0.92));
    this.quad(s, P(bx0, fl, 0), P(bx1, fl, 0), P(bx1, fl, FAR), P(bx0, fl, FAR), C.floor);
    // Ceiling panels.
    for (let x = bx0; x <= bx1; x += 60) this.pline(s, P(x, top, 0), P(x, top, FAR), C.ceilLo);
    for (const d of [0.15, 0.4, 0.75, 1.25]) this.pline(s, P(bx0, top, d), P(bx1, top, d), C.ceilLo);
    // Deck plates: seams running at the viewer and across.
    for (let x = bx0; x <= bx1; x += 30) this.pline(s, P(x, fl, 0), P(x, fl, FAR), C.floorLine);
    for (const d of [0.12, 0.3, 0.55, 0.9, 1.4]) this.pline(s, P(bx0, fl, d), P(bx1, fl, d), C.floorLine);
    // A rubber mat in front of the bunk.
    this.quad(s, P(bx0 + 20, fl, 0.04), P(bx0 + 124, fl, 0.04), P(bx0 + 128, fl, 0.3), P(bx0 + 16, fl, 0.3), C.mat);
    for (let i = 0; i < 8; i++) this.pline(s, P(bx0 + 26 + i * 12, fl, 0.06), P(bx0 + 24 + i * 13, fl, 0.28), shade(C.mat, 0.8));
    // Ceiling: two conduits running at the viewer, a strip light, a vent grille.
    for (const x of [bx0 + 30, bx1 - 40]) for (let k = 0; k < 4; k++) this.pline(s, P(x + k * 2, top, 0.02), P(x + k * 2, top, FAR), k === 1 ? H_(0x86827a) : k === 3 ? H_(0x3a3836) : H_(0x6a6660));
    this.quad(s, P(cx - 42, top, 0.12), P(cx + 42, top, 0.12), P(cx + 42, top, 0.34), P(cx - 42, top, 0.34), H_(0x34343a));
    this.quad(s, P(cx - 39, top, 0.14), P(cx + 39, top, 0.14), P(cx + 39, top, 0.32), P(cx - 39, top, 0.32), H_(0x8a8a84));
    for (let k = 0; k < 7; k++) this.pline(s, P(bx1 - 112 + k * 4, top, 0.5), P(bx1 - 112 + k * 4, top, 0.7), C.ceilLo);
    // A cargo net slung from the ceiling, sagging with parcels.
    {
      const a = P(bx0 + 40, top, 0.55), b = P(bx0 + 120, top, 0.55);
      const sag = (u: number) => Math.round(Math.sin(u * Math.PI) * 14);
      for (let i = 0; i < 4; i++) {
        const u = 0.15 + i * 0.22, x = a[0] + (b[0] - a[0]) * u, y = a[1] + sag(u);
        rect(s, x - 7, y - 2, 14, 9, [C.crateT, C.label, C.crateO, C.crateB][i]);
        rect(s, x - 7, y - 2, 14, 1, shade([C.crateT, C.label, C.crateO, C.crateB][i], 1.2));
      }
      for (let i = 0; i <= 12; i++) { const u = i / 12; line(s, a[0] + (b[0] - a[0]) * u, a[1], a[0] + (b[0] - a[0]) * u, a[1] + sag(u) + 8, H_(0x2a2622)); }
      for (let r = 0; r < 3; r++) for (let i = 0; i < 12; i++) { const u0 = i / 12, u1 = (i + 1) / 12; line(s, a[0] + (b[0] - a[0]) * u0, a[1] + sag(u0) * (r / 2) + r * 3, a[0] + (b[0] - a[0]) * u1, a[1] + sag(u1) * (r / 2) + r * 3, H_(0x2a2622)); }
    }
    // Back wall: plating, seams, rivets, a brass rail, and a row of stowage bins along the top.
    rect(s, bx0, top, bx1 - bx0, fl - top, C.wall);
    for (let x = bx0; x < bx1; x += 50) { rect(s, x, top, 1, fl - top, C.seam); for (let y = top + 26; y < fl; y += 14) put(s, x + 3, y, C.rivet); }
    rect(s, bx0, fl - 8, bx1 - bx0, 8, shade(C.wall, 0.8));
    rect(s, bx0, fl - 9, bx1 - bx0, 1, C.trim);
    rect(s, bx0, top, bx1 - bx0, 22, shade(C.wall, 0.86));
    for (let x = bx0 + 2; x + 46 <= bx1; x += 49) {
      rect(s, x, top + 2, 46, 17, shade(C.wall, 0.95));
      rect(s, x, top + 2, 46, 1, shade(C.wall, 1.15));
      rect(s, x, top + 18, 46, 1, shade(C.wall, 0.7));
      rect(s, x + 19, top + 14, 8, 2, C.trim);
    }
    rect(s, bx0 + 60, top + 6, 12, 7, H_(0xe8d878)); rect(s, bx0 + 61, top + 8, 9, 1, H_(0x6a6040));
    rect(s, bx0 + 110, top + 5, 10, 10, H_(0xd84a3a)); rect(s, bx0 + 112, top + 9, 6, 2, WHITE);
    rect(s, bx0, top + 21, bx1 - bx0, 1, C.trim);
    // Corners where the walls meet.
    for (const x of [bx0, bx1]) this.pline(s, P(x, top, 0), P(x, fl, 0), C.seam);
    this.pline(s, P(bx0, fl, 0), P(bx0, fl, FAR), C.seam);
    this.pline(s, P(bx1, fl, 0), P(bx1, fl, FAR), C.seam);
    this.pline(s, P(bx0, top, 0), P(bx0, top, FAR), C.seam);
    this.pline(s, P(bx1, top, 0), P(bx1, top, FAR), C.seam);

    // Left wall: two lockers.
    for (let k = 0; k < 2; k++) {
      const d0 = 0.06 + k * 0.14, d1 = d0 + 0.12;
      this.quad(s, P(bx0, fl - 92, d0), P(bx0, fl - 92, d1), P(bx0, fl, d1), P(bx0, fl, d0), shade(C.locker, 0.8));
      this.quad(s, P(bx0, fl - 90, d0 + 0.012), P(bx0, fl - 90, d1 - 0.012), P(bx0, fl - 2, d1 - 0.012), P(bx0, fl - 2, d0 + 0.012), C.locker);
      for (const y of [fl - 84, fl - 80, fl - 76]) this.pline(s, P(bx0, y, d0 + 0.03), P(bx0, y, d1 - 0.03), shade(C.locker, 0.65));
      const h = P(bx0, fl - 48, d1 - 0.025); rect(s, h[0] - 1, h[1], 2, 6, H_(0xc0c4c8));
      const st = P(bx0, fl - 64, d0 + 0.05); rect(s, st[0], st[1], 5, 5, k ? H_(0xe85a8a) : H_(0x5ad85a)); put(s, st[0] + 1, st[1] + 1, WHITE);
    }
    // Right wall: pipes, a first-aid box, a poster of somewhere warmer.
    for (let k = 0; k < 2; k++) {
      const c = k ? H_(0x9a8a6a) : H_(0x6a6a72);
      this.pline(s, P(bx1, top, 0.08 + k * 0.035), P(bx1, fl, 0.08 + k * 0.035), c);
      this.pline(s, P(bx1, top, 0.09 + k * 0.035), P(bx1, fl, 0.09 + k * 0.035), shade(c, 0.7));
    }
    this.quad(s, P(bx1, fl - 82, 0.2), P(bx1, fl - 82, 0.3), P(bx1, fl - 62, 0.3), P(bx1, fl - 62, 0.2), H_(0xc83a3a));
    { const c = P(bx1, fl - 72, 0.25); rect(s, c[0] - 1, c[1] - 4, 3, 9, WHITE); rect(s, c[0] - 4, c[1] - 1, 9, 3, WHITE); }
    this.quad(s, P(bx1, fl - 100, 0.38), P(bx1, fl - 100, 0.62), P(bx1, fl - 48, 0.62), P(bx1, fl - 48, 0.38), H_(0x2a3a5a));
    this.quad(s, P(bx1, fl - 96, 0.4), P(bx1, fl - 96, 0.6), P(bx1, fl - 70, 0.6), P(bx1, fl - 70, 0.4), H_(0xe07a3a));
    this.quad(s, P(bx1, fl - 72, 0.4), P(bx1, fl - 72, 0.6), P(bx1, fl - 64, 0.6), P(bx1, fl - 64, 0.4), H_(0x3a8ac8));
    { const a = P(bx1, fl - 86, 0.47), b = P(bx1, fl - 80, 0.53); disc(s, (a[0] + b[0]) >> 1, (a[1] + b[1]) >> 1, 4, H_(0xfff0a0)); }

    // The bunk, set into the wall: recess, mattress, sheets, drawers below, a curtain.
    const ax0 = bx0 + 6, ax1 = bx0 + 132, ay0 = fl - 62, ay1 = fl - 10;
    rect(s, ax0 - 3, ay0 - 3, ax1 - ax0 + 6, ay1 - ay0 + 6, shade(C.wall, 0.7));
    rect(s, ax0 - 3, ay0 - 3, ax1 - ax0 + 6, 1, C.trim);
    rect(s, ax0, ay0, ax1 - ax0, ay1 - ay0, C.recess);
    rect(s, ax0, ay0, ax1 - ax0, 4, shade(C.recess, 0.75));
    for (let x = ax0 + 14; x < ax1; x += 22) rect(s, x, ay0 + 4, 1, 28, shade(C.recess, 0.85));
    // A small round port in the back of the bunk: the dock outside.
    this.port(s, bx0 + 104, fl - 42, 9);
    // Photos and a note taped up inside the bunk.
    rect(s, bx0 + 54, fl - 52, 9, 11, H_(0xe8e2d0)); rect(s, bx0 + 55, fl - 51, 7, 7, H_(0x6a8ab0)); rect(s, bx0 + 57, fl - 48, 3, 3, H_(0xd0a070)); rect(s, bx0 + 56, fl - 46, 5, 2, H_(0x4a6a3a));
    rect(s, bx0 + 66, fl - 54, 10, 8, H_(0xe8d878)); for (let i = 0; i < 3; i++) rect(s, bx0 + 67, fl - 53 + i * 2, 7 - i * 2, 1, H_(0x6a6040));
    // Mattress and sheet.
    rect(s, ax0, fl - 22, ax1 - ax0, 6, C.sheet);
    rect(s, ax0, fl - 22, ax1 - ax0, 1, shade(C.sheet, 0.85));
    rect(s, ax0, fl - 16, ax1 - ax0, 6, C.mattress);
    for (let x = ax0 + 6; x < ax1; x += 10) put(s, x, fl - 13, shade(C.mattress, 0.8));
    // Drawers under the bunk.
    rect(s, ax0, fl - 10, ax1 - ax0, 10, shade(C.wall, 0.62));
    for (const x of [ax0 + 4, ax0 + 66]) { rect(s, x, fl - 8, 56, 7, shade(C.wall, 0.75)); rect(s, x + 24, fl - 6, 8, 2, C.trim); }
    // The curtain, bunched at the foot.
    for (let i = 0; i < 6; i++) rect(s, ax1 - 10 + i * 2, ay0, 2, ay1 - ay0 - 8 + (i & 1) * 3, i & 1 ? H_(0x7a3a3a) : H_(0x9a4a44));
    rect(s, ax0 - 2, ay0 + 1, ax1 - ax0 + 4, 1, H_(0x9a9aa4));
    // A shelf over the bunk: the clock, a mug, a plant in a ration tin, a model ship, a stack of chips.
    const sy = ay0 - 8;
    rect(s, ax0, sy, ax1 - ax0, 2, C.trim);
    rect(s, ax0, sy + 2, ax1 - ax0, 1, shade(C.trim, 0.6));
    rect(s, bx0 + 10, sy - 9, 22, 9, H_(0x1a1a20)); rect(s, bx0 + 10, sy - 9, 22, 1, H_(0x3a3a44));
    rect(s, bx0 + 38, sy - 7, 6, 7, H_(0xd85a4a)); rect(s, bx0 + 44, sy - 5, 2, 3, H_(0xd85a4a));
    rect(s, bx0 + 52, sy - 6, 7, 6, H_(0x8a8a90)); for (const [x, y] of [[54, -10], [55, -12], [57, -9], [53, -8], [56, -7]]) put(s, bx0 + x, sy + y, H_(0x4aa84a)); line(s, bx0 + 55, sy - 6, bx0 + 55, sy - 11, H_(0x3a7a3a));
    poly(s, [bx0 + 68, sy, bx0 + 90, sy, bx0 + 86, sy - 5, bx0 + 72, sy - 5], H_(0xc8c0a8)); rect(s, bx0 + 78, sy - 7, 4, 2, H_(0x6ff3ff)); put(s, bx0 + 66, sy - 2, H_(0xc8c0a8));
    for (let i = 0; i < 4; i++) rect(s, bx0 + 98 + i, sy - 2 - i * 2, 9, 2, [H_(0x4a7ad0), H_(0xe0c040), H_(0x4aa84a), H_(0xb060d0)][i]);

    // The jacket's hook (the jacket is a prop: Razz takes it).
    rect(s, bx0 + 141, fl - 49, 6, 2, H_(0x9a9aa4)); put(s, bx0 + 146, fl - 47, H_(0x9a9aa4));
    // The vid screen in its frame.
    const sc = this.scr;
    sc.x = bx0 + 154; sc.y = fl - 90; sc.w = 60; sc.h = 62;
    rect(s, sc.x - 1, sc.y - 1, sc.w + 2, sc.h + 2, INK);
    rect(s, sc.x, sc.y, sc.w, sc.h, C.frame);
    rect(s, sc.x, sc.y, sc.w, 1, shade(C.frame, 1.3));
    rect(s, sc.x + sc.w - 1, sc.y, 1, sc.h, shade(C.frame, 0.7));
    rect(s, sc.x + 3, sc.y + 3, sc.w - 6, sc.h - 6, C.glass);
    put(s, sc.x + (sc.w >> 1), sc.y + 1, H_(0x101014));
    // Crates stacked beside it, the night's clutter on top: a noodle cup, manifests, a datapad.
    this.crate(s, bx0 + 218, fl - 26, 30, 26, C.crateO, 'FRAGILE');
    this.crate(s, bx0 + 220, fl - 44, 26, 17, C.crateB, 'KH-14');
    const ty = fl - 45;
    rect(s, bx0 + 222, ty - 8, 7, 8, WHITE); rect(s, bx0 + 222, ty - 6, 7, 2, H_(0xd84a3a)); line(s, bx0 + 225, ty - 8, bx0 + 229, ty - 15, H_(0xc8a060)); line(s, bx0 + 226, ty - 8, bx0 + 231, ty - 14, H_(0xc8a060));
    for (let i = 0; i < 3; i++) rect(s, bx0 + 232 + i, ty - 2 - i, 12, 2, i & 1 ? H_(0xe8e2d0) : H_(0xd8d0b8));
    // The hatch to the flight deck.
    const h = this.hatch;
    h.x = bx0 + 254; h.w = 36; h.h = 62;
    rect(s, h.x - 4, fl - h.h - 4, h.w + 8, h.h + 4, shade(C.wall, 0.7));
    for (let y = fl - h.h - 4; y < fl - h.h; y++) for (let x = h.x - 4; x < h.x + h.w + 4; x++) if (((x + y) >> 2) & 1) put(s, x, y, C.haz);
    rect(s, h.x, fl - h.h, h.w, h.h, H_(0x14161e));
    for (let y = fl - h.h + 6; y < fl; y += 9) rect(s, h.x + 4, y, h.w - 8, 1, H_(0x22242e));
    rect(s, h.x + (h.w >> 1) - 3, fl - h.h + 4, 6, 2, H_(0x3a5a7a));
    drawText(s as unknown as FrameBuffer, 'FLIGHT', h.x + ((h.w - textWidth('FLIGHT')) >> 1), fl - h.h - 18, H_(0x2a2a30));
    drawText(s as unknown as FrameBuffer, 'DECK', h.x + ((h.w - textWidth('DECK')) >> 1), fl - h.h - 11, H_(0x2a2a30));

    // Foreground: crates in the near corners, cut off by the frame, and a pair of boots on the mat.
    {
      const a = P(bx0 - 10, fl, 0.6);
      this.crate(s, a[0] - 66, a[1] - 44, 62, 44, C.crateT, 'HAUL SAFE');
      this.crate(s, a[0] - 52, a[1] - 70, 44, 26, C.crateO, '');
      const b = P(bx1 + 6, fl, 0.55);
      this.crate(s, b[0] + 4, b[1] - 40, 56, 40, C.crateB, 'KESTREL');
      const c = P(bx0 + 34, fl, 0.2);
      for (const ox of [0, 9]) { rect(s, c[0] + ox - 1, c[1] - 8, 6, 9, INK); rect(s, c[0] + ox, c[1] - 7, 4, 5, C.boots); rect(s, c[0] + ox, c[1] - 2, 7, 3, C.boots); rect(s, c[0] + ox, c[1] - 7, 4, 1, shade(C.boots, 1.6)); }
    }
    // Emissive: the bunk port's view, the clock face and the screen keep their own light at night.
    const mark = (x: number, y: number, w: number, hh: number) => { for (let yy = Math.max(0, y); yy < Math.min(H, y + hh); yy++) for (let xx = Math.max(0, x); xx < Math.min(W, x + w); xx++) this.emis[yy * W + xx] = 1; };
    mark(bx0 + 95, fl - 51, 19, 19);
    mark(bx0 + 10, sy - 9, 22, 9);
    mark(sc.x + 3, sc.y + 3, sc.w - 6, sc.h - 6);
  }

  /** A round port onto the dock outside: stars, Kestrel Haven's gold plating, a docking arm. */
  private port(s: Surf, x: number, y: number, r: number): void {
    disc(s, x, y, r + 2, H_(0x5a5a64));
    disc(s, x, y, r, H_(0x0a0e1c));
    for (let i = 0; i < 14; i++) { const a = i * 2.39, d = ((i * 0.37) % 1) * r; put(s, x + Math.round(Math.cos(a) * d), y - Math.abs(Math.round(Math.sin(a) * d)), H_(0xc8d0e8)); }
    for (let yy = 1; yy <= r; yy++) {
      const hw = Math.round(Math.sqrt(Math.max(0, r * r - yy * yy)));
      if (yy > 3) rect(s, x - hw, y + yy, hw * 2 + 1, 1, yy > 6 ? H_(0x8a7440) : H_(0xc8a860));
    }
    rect(s, x - r, y + 1, r, 2, H_(0x6a6a78));
    put(s, x + 3, y + 5, H_(0xff5d5d));
  }

  private crate(s: Surf, x: number, y: number, w: number, h: number, c: number, label: string): void {
    rect(s, x - 1, y - 1, w + 2, h + 2, INK);
    rect(s, x, y, w, h, c);
    rect(s, x, y, w, 2, shade(c, 1.2));
    rect(s, x + w - 2, y, 2, h, shade(c, 0.72));
    rect(s, x, y + h - 2, w, 2, shade(c, 0.8));
    rect(s, x + 2, y + 2, 1, h - 4, shade(c, 0.85));
    rect(s, x + w - 4, y + 2, 1, h - 4, shade(c, 0.85));
    if (label && textWidth(label) < w - 6) {
      const lx = x + ((w - textWidth(label)) >> 1), ly = y + (h >> 1) - 3;
      rect(s, lx - 2, ly - 1, textWidth(label) + 3, 7, C.label);
      drawText(s as unknown as FrameBuffer, label, lx, ly, H_(0x2a2a30));
    }
  }

  /** The hatch's door leaves, open by `o` (0 shut, 1 fully open). */
  private hatchDoor(s: Surf, o: number): void {
    const { x: hx0, w: hw, h: hh } = this.hatch, fl = this.fl;
    const leaf = Math.round((hw / 2) * (1 - o));
    for (const side of [0, 1]) {
      const x = side ? hx0 + hw - leaf : hx0;
      if (leaf <= 0) continue;
      rect(s, x, fl - hh, leaf, hh, C.hatch);
      rect(s, x, fl - hh, leaf, 1, shade(C.hatch, 1.2));
      rect(s, side ? x : x + leaf - 1, fl - hh, 1, hh, shade(C.hatch, 0.6));
      for (let y = fl - hh + 8; y < fl - 14; y += 12) rect(s, x + 2, y, Math.max(0, leaf - 4), 1, shade(C.hatch, 0.8));
      if (leaf > 6) for (let y = fl - 12; y < fl - 2; y++) for (let xx = x + 1; xx < x + leaf - 1; xx++) if (((xx + y) >> 2) & 1) put(s, xx, y, C.haz);
    }
    // The status lamp beside it: amber shut, green open.
    rect(s, hx0 + hw + 6, fl - 40, 3, 5, o > 0 ? H_(0x5af05a) : H_(0xe8b020));
  }

  // ---- what moves ------------------------------------------------------------------------------

  private drawProps(fb: FrameBuffer): void {
    const s = fb as unknown as Surf;
    const bx0 = this.bx0, fl = this.fl, t = this.t, p = this.phase, pt = this.pt;
    // The jacket on its hook until Razz takes it.
    if (!this.jacketOn()) {
      const jx = bx0 + 144, jy = fl - 47, J = C.jacket, JD = shade(C.jacket, 0.7), JL = shade(C.jacket, 1.15);
      // Ink first, a pixel bigger all round, then the cloth.
      poly(s, [jx - 4, jy - 1, jx + 4, jy - 1, jx + 9, jy + 4, jx + 10, jy + 26, jx - 10, jy + 26, jx - 9, jy + 4], INK);
      poly(s, [jx - 3, jy, jx + 3, jy, jx + 8, jy + 4, jx + 9, jy + 25, jx - 9, jy + 25, jx - 8, jy + 4], J);
      // Sleeves hanging down either side, the body between, a zip, a patch, the collar turned up.
      rect(s, jx - 9, jy + 5, 3, 19, JD); rect(s, jx + 6, jy + 5, 3, 19, JD);
      rect(s, jx - 9, jy + 22, 3, 2, H_(0x5a3a24)); rect(s, jx + 6, jy + 22, 3, 2, H_(0x5a3a24));
      rect(s, jx, jy + 3, 1, 22, shade(C.jacket, 0.6));
      rect(s, jx - 4, jy + 9, 3, 3, H_(0x3a6a9a));
      rect(s, jx + 2, jy + 15, 3, 3, JL);
      rect(s, jx - 3, jy, 6, 2, JL); put(s, jx, jy - 2, H_(0x9a9aa4));
    }
    // The sealed case by the hatch, its seal light blinking, until Razz picks it up.
    if (!this.caseTaken()) this.drawCase(s, bx0 + 229, fl + 10, Math.floor(t * 2) % 2 === 0);
    // The hatch (in front of Razz once Razz is through it).
    if (!this.through()) this.hatchDoor(s, this.hatchOpen());
    // The duvet thrown back once Razz is up, and the pillow.
    if (p === 'leave' || p === 'fade') {
      rect(s, bx0 + 10, fl - 27, 20, 6, C.pillow);
      poly(s, [bx0 + 70, fl - 21, bx0 + 78, fl - 29, bx0 + 90, fl - 33, bx0 + 100, fl - 30, bx0 + 108, fl - 35, bx0 + 120, fl - 30, bx0 + 126, fl - 20, bx0 + 128, fl - 10, bx0 + 96, fl - 9, bx0 + 72, fl - 14], INK);
      poly(s, [bx0 + 72, fl - 21, bx0 + 79, fl - 28, bx0 + 90, fl - 32, bx0 + 100, fl - 29, bx0 + 108, fl - 34, bx0 + 119, fl - 29, bx0 + 125, fl - 20, bx0 + 127, fl - 11, bx0 + 96, fl - 10, bx0 + 74, fl - 15], C.blanket);
      line(s, bx0 + 82, fl - 26, bx0 + 96, fl - 14, shade(C.blanket, 0.7)); line(s, bx0 + 104, fl - 30, bx0 + 110, fl - 14, shade(C.blanket, 0.7)); line(s, bx0 + 90, fl - 31, bx0 + 99, fl - 28, shade(C.blanket, 1.25));
      rect(s, bx0 + 112, fl - 24, 8, 5, C.patch);
    }
    // Zs over the sleeper.
    if (p === 'sleep' || (p === 'ring' && pt < 1.2)) {
      for (let k = 0; k < 3; k++) {
        const a = (t * 0.35 + k / 3) % 1;
        if (a > 0.85) continue;
        const zx = bx0 + 26 + Math.round(a * 14 + Math.sin(t * 2 + k) * 2), zy = fl - 40 - Math.round(a * 22);
        for (let j = 0; j < 5; j++) for (let i = 0; i < 5; i++) if (ZED[j][i] === '1') put(s, zx + i, zy + j, a < 0.6 ? H_(0xc8d4f0) : H_(0x7a88b0));
      }
    }
  }

  private drawCase(s: Surf, x: number, by: number, lamp: boolean): void {
    rect(s, x - 1, by - 12, 20, 13, INK);
    rect(s, x, by - 11, 18, 11, C.case);
    rect(s, x, by - 11, 18, 1, shade(C.case, 1.4));
    rect(s, x, by - 6, 18, 1, C.caseTrim);
    rect(s, x + 7, by - 14, 4, 3, INK); rect(s, x + 8, by - 13, 2, 2, shade(C.case, 1.3));
    rect(s, x + 13, by - 9, 3, 2, lamp ? H_(0x5af05a) : H_(0x2a5a2a));
    rect(s, x + 2, by - 9, 6, 2, H_(0xd84a3a));
  }

  /** How far the hatch is open: it opens as Razz reaches it and shuts behind. */
  private hatchOpen(): number {
    const p = this.phase, pt = this.pt;
    return p === 'leave' ? Math.max(0, Math.min(1, (pt - 4.75) / 0.35)) - Math.max(0, Math.min(1, (pt - 6.05) / 0.3)) : 0;
  }
  private through(): boolean {
    return (this.phase === 'leave' && this.pt >= 5.3) || this.phase === 'fade';
  }
  private jacketOn(): boolean {
    return (this.phase === 'leave' && this.pt >= 1.55) || this.phase === 'fade';
  }
  private caseTaken(): boolean {
    return (this.phase === 'leave' && this.pt >= 3.55) || this.phase === 'fade';
  }

  /** The lights that work at night: the clock, the dock's glow on the sleeper, the call lamp, the ceiling strip. */
  private drawLights(fb: FrameBuffer, k: number): void {
    const s = fb as unknown as Surf;
    const bx0 = this.bx0, fl = this.fl, t = this.t, p = this.phase;
    const sy = fl - 70;
    // The clock: the alarm went off and nobody stopped it.
    const alarm = p === 'sleep' || p === 'ring' || p === 'grumble';
    if (!alarm || Math.floor(t * 2) % 2 === 0) text(fb, '06:12', bx0 + 12, sy - 7, alarm ? H_(0xff4a3a) : H_(0x7affc8));
    if (alarm && Math.floor(t * 2) % 2 === 0) glow(s, bx0 + 21, sy - 4, 24, 12, H_(0xff3a2a), 0.55);
    if (k < 1) {
      // Light from the dock outside falling across the bunk, and a night strip along the deck.
      glow(s, bx0 + 84, fl - 26, 40, 12, H_(0x5a7ac8), 0.4 * (1 - k));
      glow(s, bx0 + 104, fl - 42, 16, 14, H_(0x8aa4e8), 0.45 * (1 - k));
      for (let x = this.bx0 + 1; x < this.bx1; x += 3) put(s, x, fl - 1, H_(0x2a8a7a));
    }
    // The ceiling strip, once the lights are on.
    if (k >= 0.5) {
      const a = this.P(this.cx - 39, this.top, 0.14), b = this.P(this.cx + 39, this.top, 0.14), c = this.P(this.cx + 39, this.top, 0.32), d = this.P(this.cx - 39, this.top, 0.32);
      this.quad(s, a, b, c, d, H_(0xfff6d8));
      glow(s, this.cx, a[1] + 6, 130, 18, H_(0xfff0c0), 0.3);
    }
    // The call lamp on the screen's frame, blinking while the call waits.
    const ringing = p === 'ring' || p === 'grumble' || p === 'wake' || p === 'answer';
    const sc = this.scr;
    if (ringing && Math.floor(t * 3) % 2 === 0) { rect(s, sc.x + sc.w - 5, sc.y - 4, 3, 3, H_(0xff4a3a)); glow(s, sc.x + sc.w - 4, sc.y - 3, 16, 12, H_(0xff3a2a), 0.6); }
  }

  /** The wall screen: dark glass, the incoming call, static, Telk at twice size, static again. */
  private drawScreen(fb: FrameBuffer, dt: number): void {
    const s = fb as unknown as Surf;
    const sc = this.scr;
    const sx = sc.x + 3, sy = sc.y + 3, sw = sc.w - 6, sh = sc.h - 6;
    const p = this.phase, t = this.t, pt = this.pt;
    const ringing = p === 'ring' || p === 'grumble' || p === 'wake' || p === 'answer';
    // Telk's face is drawn once a frame (his mouth moves only for his own lines).
    const telkSpeaks = this.cur?.who === 'telk';
    const col = H_(CONTACTS.telk.color);
    this.off.color.fill(0);
    this.telk.draw(this.off as unknown as FrameBuffer, 1, 1, col, dt, t, telkSpeaks ? this.cur!.text : '', telkSpeaks ? this.chars : 0);
    if (ringing) {
      const pulse = Math.floor(t * 2) % 2 === 0;
      rect(s, sx, sy, sw, sh, pulse ? H_(0x16304a) : H_(0x10223a));
      for (let y = sy; y < sy + sh; y += 2) rect(s, sx, y, sw, 1, H_(0x0c1a2c));
      const lines = ['INCOMING', 'CALL', '', 'TELK AND', 'MARROW', 'ESTATE', 'COUNSEL'];
      lines.forEach((l, i) => { if (l) text(fb, l, sx + ((sw - textWidth(l)) >> 1), sy + 5 + i * 7, i < 2 ? (pulse ? WHITE : CYAN) : H_(0x9ab4d0)); });
      glow(s, sx + sw / 2, sy + sh / 2, 46, 40, H_(0x4a8ad8), 0.35);
      return;
    }
    const live = p === 'call' || (p === 'connect' && pt > 0.55) || (p === 'hangup' && pt < 0.25);
    const noisy = (p === 'connect' && pt < 0.75) || (p === 'hangup' && pt < 0.6);
    if (live) {
      // Twice size, nearest neighbour, head and shoulders, with the feed's scanlines; its light on the wall around it.
      glow(s, sx + sw / 2, sy + sh / 2, 52, 46, H_(0xd8c890), 0.18);
      const src = this.off.color, ow = this.off.width;
      const ox = sx + ((sw - PW * 2) >> 1), rows = Math.min(PH * 2, sh);
      rect(s, sx, sy, sw, sh, mix(col, H_(0x100c0a), 0.86));
      for (let y = 0; y < rows; y++) for (let x = 0; x < PW * 2; x++) {
        const c = src[((y >> 1) + 1) * ow + (x >> 1) + 1];
        if (c) put(s, ox + x, sy + y, (y & 1) ? shade(c, 0.86) : c);
      }
      if (Math.floor(t * 1.5) % 2 === 0) rect(s, sx + sw - 22, sy + sh - 7, 3, 3, RED);
      text(fb, 'LIVE', sx + sw - 17, sy + sh - 8, H_(0xd8c890));
    } else if (!noisy) {
      // Dark glass with a reflection, and the standby light.
      line(s, sx + 4, sy + 26, sx + 26, sy + 4, H_(0x22323e));
      line(s, sx + 6, sy + 32, sx + 32, sy + 6, H_(0x1c2a34));
      put(s, sx + sw - 3, sy + sh - 3, Math.floor(t) % 3 === 0 ? H_(0x3aff7a) : H_(0x1a6a3a));
    }
    if (noisy) {
      // Static, rolling; hanging up, it collapses to a line.
      let seed = Math.floor(t * 30) * 7919;
      const band = p === 'hangup' ? Math.round(sh * Math.min(1, pt / 0.6)) : 0;
      for (let y = sy; y < sy + sh; y++) for (let x = sx; x < sx + sw; x++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        if (p === 'hangup' && Math.abs(y - (sy + sh / 2)) < band / 2) { put(s, x, y, C.glass); continue; }
        const v = (seed >> 16) & 255;
        if (v < 110) put(s, x, y, v < 30 ? H_(0xe8ecf4) : v < 70 ? H_(0x5a6070) : H_(0x1a1e28));
      }
      if (p === 'hangup' && pt > 0.45) rect(s, sx + 8, sy + (sh >> 1), sw - 16, 1, WHITE);
    }
  }

  // ---- Razz --------------------------------------------------------------------------------------

  /**
   * Razz, in whatever the moment needs: asleep on the back under the duvet, stirring, sitting up
   * in frames, sitting up in bed for the call, then up and out with the jacket and the case.
   */
  private drawRazz(fb: FrameBuffer): void {
    const bx0 = this.bx0, fl = this.fl, p = this.phase, pt = this.pt, t = this.t;
    const speaking = this.cur?.who === 'razz' && this.chars < this.cur.text.length;
    const mouth = speaking && Math.floor(t * 12) % 3 !== 0 ? 1 : 0;
    const hipX = bx0 + 46, hipY = fl - 23;
    this.figBegin();
    if (p === 'sleep' || p === 'ring' || p === 'grumble' || p === 'wake' || p === 'answer' || p === 'connect' || p === 'call' || p === 'hangup' || p === 'think') {
      // In bed. The torso turns up from lying flat in a few frames.
      let ang = -Math.PI / 2;
      let eyes = 0, arm: Arm = 'rest';
      if (p === 'sleep') eyes = 0;
      else if (p === 'ring') { eyes = pt > 1.4 ? 2 : pt > 1.0 ? 1 : 0; arm = pt > 1.9 ? 'face' : 'rest'; }
      else if (p === 'grumble') { eyes = 2; arm = 'face'; }
      else if (p === 'wake') {
        const frames = [-90, -72, -52, -30, -12, 0];
        const i = Math.min(frames.length - 1, Math.floor(pt / 0.16));
        ang = (frames[i] * Math.PI) / 180;
        eyes = 2;
        arm = i < 4 ? 'prop' : 'rest';
      } else {
        ang = 0;
        eyes = 2;
        arm = p === 'answer' && pt < 0.8 ? 'stretch' : 'rest';
      }
      const breath = p === 'sleep' && Math.sin(t * 1.6) > 0.3 ? 1 : 0;
      // The pillow under the head, the sleeper, then the duvet over the legs (lying down, up to the chest).
      const s = fb as unknown as Surf;
      const lying = ang < -1.2;
      rect(s, bx0 + 9, fl - 27, 22, 6, C.pillow);
      rect(s, bx0 + 9, fl - 27, 22, 1, shade(C.pillow, 1.1));
      rect(s, bx0 + 9, fl - 22, 22, 1, shade(C.pillow, 0.8));
      this.upper(hipX, hipY, ang, { eyes, mouth, arm, jacket: false, breath, look: p === 'call' || p === 'connect' || p === 'hangup' ? 1 : 0 });
      this.figEnd(fb);
      const topY = fl - 31 + (lying ? -breath : 0);
      const x0 = lying ? hipX - 12 : hipX - 4;
      poly(s, [x0, topY + 2, x0 + 8, topY, bx0 + 96, topY + 1, bx0 + 110, topY - 2, bx0 + 118, topY + 2, bx0 + 124, fl - 18, bx0 + 126, fl - 9, x0 - 4, fl - 9], C.blanket);
      line(s, x0, topY + 2, x0 + 8, topY, INK); line(s, x0 + 8, topY, bx0 + 96, topY + 1, INK); line(s, bx0 + 96, topY + 1, bx0 + 110, topY - 2, INK); line(s, bx0 + 110, topY - 2, bx0 + 118, topY + 2, INK); line(s, bx0 + 118, topY + 2, bx0 + 126, fl - 9, INK);
      line(s, x0 - 4, fl - 9, x0, topY + 2, INK);
      rect(s, x0 + 2, topY + 3, bx0 + 120 - x0, 1, shade(C.blanket, 1.25));
      for (let k = 0; k < 3; k++) line(s, x0 + 20 + k * 22, topY + 4, x0 + 16 + k * 24, fl - 11, shade(C.blanket, 0.75));
      rect(s, bx0 + 78, topY + 5, 9, 6, C.patch);
      rect(s, x0 - 3, fl - 12, bx0 + 128 - x0, 3, shade(C.blanket, 0.8));
      return;
    }
    // Up and out: the moments of the walk, on the walk's own clock.
    const T = p === 'fade' ? 99 : pt;
    const jacket = this.jacketOn(), carry = this.caseTaken();
    const standY = fl + 9;
    if (T < 0.35) {
      // Sitting on the edge of the bunk.
      this.seated(bx0 + 112, fl - 17, false);
      this.figEnd(fb);
      return;
    }
    // Where Razz is along the walk: to the hook, to the case, to the hatch.
    const hc = this.hatch.x + (this.hatch.w >> 1);
    const keys: [number, number][] = [[0.35, bx0 + 118], [1.2, bx0 + 131], [1.9, bx0 + 131], [3.0, bx0 + 219], [3.9, bx0 + 219], [4.75, hc - 4], [5.3, hc - 4], [6.0, hc + 2]];
    let x = keys[0][1], walking = false;
    for (let i = 0; i + 1 < keys.length; i++) {
      const [ta, xa] = keys[i], [tb, xb] = keys[i + 1];
      if (T >= ta && T <= tb) { x = xa + (xb - xa) * ((T - ta) / (tb - ta)); walking = xb !== xa; break; }
      if (T > tb) x = xb;
    }
    const reach = T >= 1.2 && T < 1.9;
    const crouch = T >= 3.0 && T < 3.9;
    const into = T >= 5.3;
    const by = into ? standY - Math.round(Math.min(1, (T - 5.3) / 0.6) * 9) : standY;
    const ph = T * 7.5;
    this.legs(x, by, walking ? ph : -1, crouch ? Math.min(1, (T - 3.0) / 0.25) * (T < 3.65 ? 1 : Math.max(0, (3.9 - T) / 0.25)) : 0);
    const dip = crouch ? Math.round(6 * Math.min(1, (T - 3.0) / 0.25) * (T < 3.65 ? 1 : Math.max(0, (3.9 - T) / 0.25))) : 0;
    const hy = by - 22 + dip + (walking && Math.abs(Math.cos(ph)) > 0.7 ? -1 : 0);
    const arm: Arm = reach ? 'up' : crouch ? 'down' : carry ? 'carry' : walking ? 'swing' : 'rest';
    this.upper(x, hy, crouch ? 0.4 * (dip / 6) : 0, { eyes: 2, mouth: 0, arm, jacket, breath: 0, look: crouch ? 2 : 0, swing: Math.sin(ph) });
    if (carry) { const cx0 = Math.round(x) + 1, cy0 = hy + 15; this.drawCase(this.fig, cx0, cy0, false); this.figGrow(cx0 - 1, cy0 - 14, cx0 + 19, cy0 + 1); }
    // Going through the hatch: clipped to the doorway.
    if (into) {
      const clip = { x: this.hatch.x, y: fl - this.hatch.h, w: this.hatch.w, h: this.hatch.h };
      this.figEnd(fb, clip);
      return;
    }
    this.figEnd(fb);
  }

  // A tiny articulated figure, drawn into a scratch surface and copied out with an ink outline.
  private fx0 = 0; private fy0 = 0; private fx1 = 0; private fy1 = 0;
  /** Things drawn straight into the scratch figure (the case in hand) widen what is copied out. */
  private figGrow(x0: number, y0: number, x1: number, y1: number): void {
    this.fx0 = Math.min(this.fx0, x0); this.fy0 = Math.min(this.fy0, y0); this.fx1 = Math.max(this.fx1, x1); this.fy1 = Math.max(this.fy1, y1);
  }
  private figBegin(): void {
    this.fx0 = 1e9; this.fy0 = 1e9; this.fx1 = -1e9; this.fy1 = -1e9;
  }
  private fput(x: number, y: number, c: number): void {
    x = Math.round(x); y = Math.round(y);
    const f = this.fig;
    if (x < 1 || y < 1 || x >= f.width - 1 || y >= f.height - 1) return;
    f.color[y * f.width + x] = c;
    if (x < this.fx0) this.fx0 = x; if (y < this.fy0) this.fy0 = y; if (x > this.fx1) this.fx1 = x; if (y > this.fy1) this.fy1 = y;
  }
  private frect(x: number, y: number, w: number, h: number, c: number): void {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.fput(x + i, y + j, c);
  }
  /** A limb: a thick stroke, darker down one side. */
  private flimb(x0: number, y0: number, x1: number, y1: number, w: number, c: number, sh: number): void {
    const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
    const a = -(w >> 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
      this.frect(x + a, y + a, w, w, c);
      this.fput(x + a + w - 1, y + a + w - 1, sh);
    }
  }
  private figEnd(fb: FrameBuffer, clip?: { x: number; y: number; w: number; h: number }): void {
    if (this.fx1 < this.fx0) return;
    const f = this.fig, W = f.width, src = f.color, out = fb.color;
    const x0 = Math.max(1, this.fx0 - 1), x1 = Math.min(W - 2, this.fx1 + 1), y0 = Math.max(1, this.fy0 - 1), y1 = Math.min(f.height - 2, this.fy1 + 1);
    const inClip = (x: number, y: number) => !clip || (x >= clip.x && x < clip.x + clip.w && y >= clip.y && y < clip.y + clip.h);
    for (let pass = 0; pass < 2; pass++)
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const i = y * W + x, v = src[i];
          if (!inClip(x, y)) continue;
          if (pass === 0) { if (!v && (src[i - 1] || src[i + 1] || src[i - W] || src[i + W])) out[i] = INK; }
          else if (v) out[i] = v;
        }
    for (let y = y0; y <= y1; y++) src.fill(0, y * W + x0, y * W + x1 + 1);
  }

  /**
   * The upper body, hip at (hx, hy), drawn upright facing right and turned by `ang` about the hip
   * (-90 degrees: lying on the back, head to the left, face up).
   */
  private upper(hx: number, hy: number, ang: number, o: { eyes: number; mouth: number; arm: Arm; jacket: boolean; breath: number; look: number; swing?: number }): void {
    const ca = Math.cos(ang), sa = Math.sin(ang);
    // Local (x right/forward, y down) to the screen, rotated about the hip.
    const P = (lx: number, ly: number): [number, number] => [hx + lx * ca - ly * sa, hy + lx * sa + ly * ca];
    const pts: [number, number, number][] = [];
    const put2 = (lx: number, ly: number, c: number) => pts.push([lx, ly, c]);
    const rectL = (x: number, y: number, w: number, h: number, c: number) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) put2(x + i, y + j, c); };
    const limbL = (x0: number, y0: number, x1: number, y1: number, w: number, c: number, sh: number) => {
      const n = Math.max(1, Math.round(Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0))));
      const a = -(w >> 1);
      for (let i = 0; i <= n; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / n), y = Math.round(y0 + ((y1 - y0) * i) / n);
        rectL(x + a, y + a, w, w, c);
        put2(x + a + w - 1, y + a, sh);
      }
    };
    const top = o.jacket ? C.jacket : C.tee, topD = shade(top, 0.7);
    const skinD = shade(C.skin, 0.74);
    const sw = o.swing ?? 0;
    // Far arm, behind the body.
    const far = o.arm === 'swing' ? [Math.round(-sw * 3), -6, Math.round(-sw * 5), 1] : [-1, -6, 0, 1];
    limbL(-1, -14, far[0], far[1], 3, shade(top, 0.6), shade(top, 0.5));
    limbL(far[0], far[1], far[2], far[3], 3, shade(top, 0.6), shade(top, 0.5));
    rectL(far[2] - 1, far[3], 2, 2, skinD);
    // Torso: back to chest, hips to shoulders; the chest rises as Razz breathes.
    for (let y = -16; y <= 0; y++) {
      const w0 = y < -12 ? -4 : -3, w1 = (y < -6 ? 4 : 3) + (y < -8 && y > -14 ? o.breath : 0);
      for (let x = w0; x <= w1; x++) put2(x, y, x <= w0 + 1 ? topD : top);
    }
    if (o.jacket) { rectL(-4, -16, 9, 2, shade(top, 1.15)); rectL(3, -15, 1, 13, H_(0x2a2a30)); rectL(-2, -10, 2, 2, H_(0x3a6a9a)); }
    else { rectL(1, -16, 3, 1, C.skin); }
    rectL(-3, -1, 7, 2, C.pants);
    // Neck and head (centre at (1, -23)), facing right.
    rectL(0, -18, 2, 3, skinD);
    const hc = [1, -23];
    for (let y = -6; y <= 6; y++) for (let x = -5; x <= 5; x++) {
      if ((x / 5.3) ** 2 + (y / 6.3) ** 2 > 1) continue;
      put2(hc[0] + x, hc[1] + y, x < -2 ? skinD : C.skin);
    }
    // Hair: a messy crop over the top and the back of the head, a dyed streak through it.
    for (let y = -7; y <= 1; y++) for (let x = -6; x <= 5; x++) {
      const inHead = (x / 5.8) ** 2 + ((y + 1) / 6.5) ** 2 <= 1;
      if (!inHead) continue;
      const back = x <= -2 && y <= 1;
      const crown = y <= -3 && x <= 4 - (y + 3 < 0 ? 0 : 1);
      if (back || crown) put2(hc[0] + x, hc[1] + y, C.hair);
    }
    for (const [x, y] of [[-4, -8], [-1, -8], [2, -8], [-6, -5], [4, -7]]) put2(hc[0] + x, hc[1] + y, C.hair);
    for (const [x, y] of [[1, -7], [2, -6], [3, -5], [3, -4]]) put2(hc[0] + x, hc[1] + y, C.streak);
    put2(hc[0] - 1, hc[1], skinD); put2(hc[0] - 1, hc[1] + 1, skinD);
    // Face: eye (shut, half, open), brow, nose, mouth.
    const ex = hc[0] + 3 + (o.look === 2 ? 0 : 0), ey = hc[1] - 1 + (o.look === 2 ? 1 : 0);
    if (o.eyes === 0) put2(ex, ey + 1, H_(0x5a3a2a)), put2(ex + 1, ey + 1, H_(0x5a3a2a));
    else if (o.eyes === 1) put2(ex, ey + 1, H_(0x1a1418)), put2(ex + 1, ey + 1, skinD);
    else { put2(ex, ey, H_(0x1a1418)); put2(ex, ey + 1, H_(0x1a1418)); put2(ex + 1, ey, H_(0xf0ece0)); }
    put2(ex - 1, ey - 2, C.hair); put2(ex, ey - 2, C.hair); put2(ex + 1, ey - 2, C.hair);
    put2(hc[0] + 6, hc[1], C.skin); put2(hc[0] + 6, hc[1] + 1, skinD);
    put2(hc[0] + 4, hc[1] + 4, H_(0x6a3a2a));
    if (o.mouth) put2(hc[0] + 4, hc[1] + 5, H_(0x3a1018));
    // The near arm, by what it is doing.
    const sh: [number, number] = [1, -14];
    let el: [number, number], hd: [number, number];
    switch (o.arm) {
      case 'face': el = [6, -12]; hd = [4, -22]; break;
      case 'prop': el = [-3, -8]; hd = [-7, -1]; break;
      case 'stretch': el = [3, -26]; hd = [5, -33]; break;
      case 'up': el = [6, -22]; hd = [8, -30]; break;
      case 'down': el = [5, -8]; hd = [8, 0]; break;
      case 'carry': el = [2, -7]; hd = [2, 0]; break;
      case 'swing': el = [Math.round(sw * 3), -7]; hd = [Math.round(sw * 5), 0]; break;
      default: el = [2, -7]; hd = [3, 0];
    }
    limbL(sh[0], sh[1], el[0], el[1], 3, top, topD);
    limbL(el[0], el[1], hd[0], hd[1], 3, o.jacket ? top : C.skin, o.jacket ? topD : skinD);
    rectL(hd[0] - 1, hd[1] - 1, 3, 3, C.skin);
    // Onto the screen, rotated.
    if (Math.abs(ang) < 1e-3) { for (const [x, y, c] of pts) this.fput(hx + x, hy + y, c); return; }
    // Turned: fill by sampling backwards so the rotated figure has no holes.
    const map = new Map<number, number>();
    for (const [x, y, c] of pts) map.set((y + 64) * 256 + (x + 128), c);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (const [x, y] of pts) { const q = P(x, y); minX = Math.min(minX, q[0]); maxX = Math.max(maxX, q[0]); minY = Math.min(minY, q[1]); maxY = Math.max(maxY, q[1]); }
    for (let Y = Math.floor(minY) - 1; Y <= Math.ceil(maxY) + 1; Y++)
      for (let X = Math.floor(minX) - 1; X <= Math.ceil(maxX) + 1; X++) {
        const dx = X - hx, dy = Y - hy;
        const lx = Math.round(dx * ca + dy * sa), ly = Math.round(-dx * sa + dy * ca);
        const c = map.get((ly + 64) * 256 + (lx + 128));
        if (c !== undefined) this.fput(X, Y, c);
      }
  }

  /** Legs standing (feet at by), walking (phase), or bending to pick something up (crouch 0..1). */
  private legs(x: number, by: number, ph: number, crouch: number): void {
    const hip = by - 22 + Math.round(crouch * 6);
    const pc = C.pants, pd = shade(C.pants, 0.7), boot = C.boots;
    const walking = ph >= 0;
    const sw = walking ? Math.sin(ph) : 0;
    const leg = (s: number, c: number, d: number) => {
      const fx = x + Math.round(s * sw * 6) + (crouch ? s * 2 : 0);
      const lift = walking && s * Math.cos(ph) > 0.3 ? 2 : 0;
      const kx = crouch ? x + 6 + s : Math.round((x + fx) / 2) + (walking ? 1 : 0);
      const ky = crouch ? hip + 7 : Math.round((hip + by) / 2);
      this.flimb(x, hip, kx, ky, 4, c, d);
      this.flimb(kx, ky, fx, by - 2 - lift, 4, c, d);
      this.frect(fx - 2, by - 3 - lift, 6, 3, boot);
    };
    leg(-1, shade(pc, 0.8), shade(pd, 0.8));
    leg(1, pc, pd);
  }

  /** Sitting on the edge of the bunk, side on, feet on the deck. */
  private seated(x: number, hy: number, jacket: boolean): void {
    const pc = C.pants, pd = shade(C.pants, 0.7);
    for (const s of [0, 1]) {
      const c = s ? pc : shade(pc, 0.8);
      this.flimb(x, hy, x + 9, hy + 1 - s, 4, c, pd);
      this.flimb(x + 9, hy + 1 - s, x + 10, this.fl + 6 - s, 4, c, pd);
      this.frect(x + 8, this.fl + 4 - s, 6, 3, C.boots);
    }
    this.upper(x, hy, 0, { eyes: 2, mouth: 0, arm: 'rest', jacket, breath: 0, look: 1 });
  }

  // ---- words -----------------------------------------------------------------------------------

  /** The time and place, typed in over the first scene. */
  private drawCaption(fb: FrameBuffer): void {
    if (this.phase !== 'sleep' && !(this.phase === 'ring' && this.pt < 1.2)) return;
    const T = this.phase === 'sleep' ? this.pt : DUR.sleep! + this.pt;
    const l1 = 'KESTREL HAVEN, ORIGIN REACH', l2 = 'BERTH 14. 06:12 STATION TIME.';
    const n1 = Math.max(0, Math.floor((T - 0.5) * 22)), n2 = Math.max(0, Math.floor((T - 2.0) * 22));
    text(fb, l1.slice(0, n1), 8, 8, GOLD);
    text(fb, l2.slice(0, n2), 8, 16, WHITE);
  }

  /** The talking box along the bottom, in the comms panel's style: who, the line, Razz's replies. */
  private drawPanel(fb: FrameBuffer, dt: number): void {
    const cur = this.cur;
    if (!cur && !this.asking) return;
    const W = this.W, H = this.H;
    const who: Who = cur?.who ?? 'telk';
    const contact = CONTACTS[who];
    const col = H_(contact.color);
    const pw = Math.min(W - 8, 340), tx = PW + 10;
    const full = cur?.text ?? '';
    const lines = wrap(full, pw - tx - 6);
    const opts = this.asking ?? [];
    const saidRow = this.said && who === 'telk' ? 7 : 0;
    const textTop = 12 + saidRow;
    const ph = Math.max(PH + 8, textTop + lines.length * 7 + 11 + (opts.length ? opts.length * 9 + 5 : 0));
    const px = Math.floor((W - pw) / 2), py = H - ph - 3;
    fillRect(fb, px, py, pw, ph, H_(0x0c0e18));
    border(fb, px, py, pw, ph, col);
    region(px, py, pw, ph, opts.length ? 'op:panelc' : 'op:panel');
    // The speaker's face (Telk's was already drawn this frame for the wall screen).
    let face = this.off;
    if (who === 'razz') {
      this.off2.color.fill(0);
      this.razz.draw(this.off2 as unknown as FrameBuffer, 1, 1, col, dt, this.t, full, this.chars);
      face = this.off2;
    }
    for (let y = 0; y < face.height; y++) for (let x = 0; x < face.width; x++) {
      const c = face.color[y * face.width + x];
      if (c) put(fb as unknown as Surf, px + 3 + x, py + 3 + y, c);
    }
    text(fb, contact.name, px + tx, py + 4, col);
    if (saidRow) text(fb, `YOU: ${this.said}`, px + tx, py + 12, GOLD);
    let left = Math.floor(this.chars);
    lines.forEach((l, i) => {
      text(fb, l.slice(0, Math.max(0, left)), px + tx, py + textTop + i * 7, WHITE);
      left -= l.length + 1;
    });
    if (opts.length) {
      const oy = py + textTop + lines.length * 7 + 3;
      opts.forEach((o, i) => {
        const ry = oy + i * 9;
        const hot = region(px + tx - 2, ry - 1, pw - tx - 4, 9, `op:choice:${i}`);
        const sel = i === this.sel;
        if (sel || hot) fillRect(fb, px + tx - 2, ry - 1, pw - tx - 4, 9, sel ? SEL : HOVER);
        text(fb, `${i + 1}  ${o.text}`, px + tx, ry + 1, sel ? GOLD : hot ? WHITE : H_(0xb8c0d8));
      });
      const hint = 'REPLY: 1-3, W/S + ENTER OR CLICK';
      text(fb, hint, px + pw - 6 - textWidth(hint), py + ph - 9, DIM);
    } else if (cur && this.chars >= full.length && Math.floor(this.t * 2.5) % 2 === 0) text(fb, 'ENTER >', px + pw - 32, py + ph - 9, GOLD);
  }

  // ---- the ship ------------------------------------------------------------------------------------

  private drawShips(fb: FrameBuffer, stacks: StackRenderer | null): void {
    const W = this.W, H = this.H, px = fb.color, t = this.t;
    // A dark deck, a grid, stars through the canopy.
    for (let y = 0; y < H; y++) {
      const c = mix(H_(0x0a0c18), H_(0x161a2c), y / H);
      px.fill(c, y * W, y * W + W);
    }
    for (let i = 0; i < 90; i++) {
      const x = (i * 97 + Math.floor(t * (1 + (i % 3)) * 4)) % W, y = (i * 53) % Math.max(1, H - 40);
      px[y * W + x] = i % 4 ? H_(0x3a4060) : H_(0x9aa4c8);
    }
    for (let y = H - 40; y < H; y += 6) px.fill(H_(0x1e2440), y * W, y * W + W);
    const head = "RAZZ'S SHIP";
    text(fb, head, (W - textWidth(head)) >> 1, 8, GOLD);
    const sub = 'WHICH HULL HAS RAZZ BEEN SCRAPING BY IN? ANY SHIPYARD WILL TRADE IT IN LATER.';
    const subs = wrap(sub, W - 20);
    subs.forEach((l, i) => text(fb, l, (W - textWidth(l)) >> 1, 17 + i * 7, DIM));
    const gap = 6;
    const cw = Math.min(150, Math.floor((W - 12 - gap * 2) / 3));
    const x0 = (W - (cw * 3 + gap * 2)) >> 1;
    const cy = 20 + subs.length * 7, ch = H - cy - 26;
    const defs = STARTERS.map((s) => CLASSES[s.cls]);
    const maxOf = (f: (c: typeof defs[number]) => number) => Math.max(...defs.map(f));
    STARTERS.forEach((st, i) => {
      const c = CLASSES[st.cls];
      const x = x0 + i * (cw + gap), sel = i === this.shipSel;
      const hot = region(x, cy, cw, ch, `op:ship:${i}`);
      fillRect(fb, x, cy, cw, ch, sel ? H_(0x161c34) : hot ? H_(0x121628) : H_(0x0e1120));
      border(fb, x, cy, cw, ch, sel ? GOLD : hot ? H_(0x9aa4c8) : H_(0x3a4060));
      text(fb, `${i + 1}  ${st.role}`, x + 5, cy + 4, sel ? GOLD : WHITE);
      const name = `${RACES[st.race].name} ${c.name}`;
      text(fb, name, x + 5, cy + 11, H_(RACES[st.race].color));
      // The hull on a turntable.
      const bx = x + 4, by = cy + 19, bw = cw - 8, bh = Math.min(84, Math.max(36, Math.floor(ch * 0.38) - Math.max(0, 230 - ch)));
      fillRect(fb, bx, by, bw, bh, H_(0x080a14));
      border(fb, bx, by, bw, bh, H_(0x2a3050));
      if (stacks) this.turntable(fb, stacks, modelId(st.race, st.cls), bx, by, bw, bh, sel);
      let y = by + bh + 4;
      // Honest numbers, with a bar against the best of the three.
      const stat = (k: string, v: number, max: number, shown: string) => {
        text(fb, k, x + 5, y, DIM);
        text(fb, shown, x + cw - 5 - textWidth(shown), y, WHITE);
        fillRect(fb, x + 5, y + 6, cw - 10, 2, H_(0x1e2440));
        fillRect(fb, x + 5, y + 6, Math.round((cw - 10) * (v / max)), 2, sel ? GOLD : H_(0x6a7aa8));
        y += 11;
      };
      stat('SPEED', topSpeed(c), maxOf(topSpeed), `${Math.round(topSpeed(c))}`);
      stat('TURN', c.turn, maxOf((d) => d.turn), `${Math.round((c.turn * 180) / Math.PI)}/S`);
      stat('HULL', c.hull, maxOf((d) => d.hull), `${c.hull}`);
      stat('SHIELDS', c.shield, maxOf((d) => d.shield), `${c.shield}`);
      stat('HOLD', c.cargo, maxOf((d) => d.cargo), `${c.cargo}`);
      text(fb, 'GUNS', x + 5, y, DIM);
      const g = `${c.guns} LASERS${c.missiles ? ' + MISSILES' : ''}`;
      text(fb, g, x + cw - 5 - textWidth(g), y, WHITE);
      y += 10;
      for (const l of wrap(st.blurb, cw - 10)) {
        if (y > cy + ch - 8) break;
        text(fb, l, x + 5, y, sel ? H_(0xc8d0e8) : H_(0x8a92b0));
        y += 7;
      }
    });
    // Launch.
    const hint = 'A/D OR 1-3 CHOOSE   ENTER LAUNCH';
    text(fb, hint, x0, H - 15, DIM);
    const lb = `LAUNCH IN THE ${CLASSES[this.ship.cls].name}`;
    const lw = textWidth(lb) + 10, lx = x0 + cw * 3 + gap * 2 - lw, ly = H - 18;
    const hot = region(lx, ly, lw, 12, 'op:launch');
    fillRect(fb, lx, ly, lw, 12, hot ? H_(0x5a4a1a) : H_(0x2a2410));
    border(fb, lx, ly, lw, 12, GOLD);
    text(fb, lb, lx + 5, ly + 3, hot || Math.floor(t * 2) % 2 === 0 ? WHITE : GOLD);
  }

  /** A hull turning slowly in its box (as the shipyard shows them). */
  private turntable(fb: FrameBuffer, stacks: StackRenderer, id: string, bx: number, by: number, bw: number, bh: number, sel: boolean): void {
    const model = voxelModel(id);
    if (!model) return;
    const cam = this.cam;
    cam.set({ tx: 0, ty: 0, tz: 0, yaw: sel ? this.spin : 0.9, pitch: 0.55, fov: 0, zoom: (Math.min(bw, bh) * 1.25) / Math.max(20, model.radius * 2) });
    cam.update(fb.width, fb.height);
    cam.cx = bx + bw / 2;
    cam.cy = by + bh / 2;
    for (let yy = by + 1; yy < by + bh - 1; yy++) fb.depth.fill(Infinity, yy * fb.width + bx + 1, yy * fb.width + bx + bw - 1);
    const inst = makeInstance(model, 65000);
    inst.z = 0;
    const saved = stacks.camera;
    stacks.camera = cam;
    stacks.draw(inst);
    stacks.camera = saved;
  }
}

type Arm = 'rest' | 'face' | 'prop' | 'stretch' | 'up' | 'down' | 'carry' | 'swing';

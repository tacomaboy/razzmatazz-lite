/**
 * Test: the live dash (docs/dashboards.md).
 *   npx rolldown tools/dash/test.ts --file .gallery/dash.mjs --platform node && node .gallery/dash.mjs
 *
 * - Every race's every hull, at the desktop's, a phone's and a narrow size: both screens are drawn, inside the
 *   frame, apart, clear of the bow (nothing new over the lip in the middle but a fighter's combiner); a bridge's
 *   side screens sit on its consoles (mirrored where its scope is on the right). Every small craft's dash has an
 *   annunciator (Vex and Ixara too), inside the frame, off the screens and clear of the panel under the dash.
 * - In a cockpit the comm panel stands in the gap between the screens (or above them), never over one.
 * - Pages: Q / E (pressPage) turn them, back as well; a right click or a tap finds the screen under it; a seat
 *   has at most three a screen; the screens turn by themselves (DMG on a heavy hit for four seconds, TGT on a new
 *   target or a lock, COM for a call unless a hostile is locked), a page turned by hand holds six seconds, and
 *   MANUAL stops them.
 * - Lamps read the signals; the annunciator lights whole cells; texture lamps are never red; flashes are short.
 * - What changed sets things off: a hull hit from port tears the left screen two frames and throws sparks from
 *   that side; under 30% a screen can drop out, and a Morvak pilot thumps it back sooner; under half the glass
 *   cracks (at most three), at 90% it mends. A still (dt 0) draws the same picture every time.
 * - The target's picture: none the first frame (her footprint), then hers; one rendered a frame (the nearest kept
 *   view standing in meanwhile); at most 48 kept.
 * - The world: a hit on a hull goes into her ring (host and mirror); a hostile's hail names her; the seat's head
 *   flinches away from a hit.
 * - Frames of a full fight drawn over and over leave the heap where it was.
 */
import { readFileSync } from 'node:fs';
import '../gallery/common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { drawCockpit, type CockpitView } from '../../src/ui/cockpit';
import { dashPlan, deckPlan, isBridge, scopeRight } from '../../src/ui/cockpit/design';
import { armPlate } from '../../src/ui/cockpit/hull';
import { HOLD, P_COM, P_DMG, P_SHIP, P_TAC, P_TGT, P_WPN, dash, pageOf, pressPage, resetDash, screenAt } from '../../src/ui/cockpit/pages';
import { fx, resetFx } from '../../src/ui/cockpit/fx';
import { clearPictures, picture, pictureFrame, picturesKept, pictureStats } from '../../src/ui/cockpit/picture';
import { L_RED, M_BLINK, M_ON, S_HUL, S_LOCK, S_MSL, sig } from '../../src/ui/cockpit/sig';
import { FLASH } from '../../src/ui/cockpit/screens';
import { addVoxelFile, voxelModelTinted } from '../../src/game/shipModels';
import { CLASSES, RACES } from '../../src/game/races';
import { Ship, World, type Pilot } from '../../src/game/world';
import { buildModels } from '../../src/game/models';
import { setFlagsFromString } from 'node:v8';
import { runInNewContext } from 'node:vm';
import { SeatView } from '../../src/game/seat';
import { TouchPad } from '../../src/core/touch';
import { DOUBLE_GAP } from '../../src/core/controls';
import { commsRect } from '../../src/ui/menus';

let failed = 0, passed = 0;
function check(ok: boolean, what: string): void {
  if (ok) { passed++; return; }
  failed++;
  console.log(`FAIL: ${what}`);
}

const fb = new FrameBuffer();
const SKY = 0xff201008;
function model(race: number, cls: number): Ship {
  const id = `${RACES[race].key}_${CLASSES[cls].key}`;
  addVoxelFile(readFileSync(`public/models/${id}.json`, 'utf8'));
  return new Ship(race, cls, 1, voxelModelTinted(id, RACES[race].color)!, 1);
}

/** A plain view (what test:views gives), dt 0. */
const view = (race: number, cls: number): CockpitView => ({
  race, cls, speed: 60, top: 100, hull: 40, hullMax: 45, shield: 20, shieldMax: 25, boost: 0.7, time: 12.3,
  target: null, blips: [], range: 3000, map: null, turn: 0, thrust: 0, roll: 0,
});
function draw(v: CockpitView, W = 480, H = 270): Uint32Array {
  fb.resize(W, H);
  fb.beginFrame();
  fb.color.fill(SKY);
  drawCockpit(fb, v, 1);
  return fb.color;
}
const rect = (s: number): [number, number, number, number] => [dash.rects[s * 4], dash.rects[s * 4 + 1], dash.rects[s * 4 + 2], dash.rects[s * 4 + 3]];

// ---- every seat: both screens, inside, apart, clear of the bow ----------------------------------------------
for (const [W, H] of [[480, 270], [507, 234], [320, 180]] as const) {
  for (let race = 0; race < RACES.length; race++)
    for (let cls = 0; cls < CLASSES.length; cls++) {
      const name = `${RACES[race].key} ${CLASSES[cls].key} ${W}x${H}`;
      resetDash(); resetFx();
      draw(view(race, cls), W, H);
      const [lx, ly, lw, lh] = rect(0), [rx, ry, rw, rh] = rect(1);
      check(lw > 0 && rw > 0, `${name}: both screens are drawn`);
      check([lx, ly, rx, ry].every((q) => q >= 0) && lx + lw <= W && rx + rw <= W && ly + lh <= H && ry + rh <= H, `${name}: the screens are inside the frame`);
      check(lx + lw <= rx || rx + rw <= lx || ly + lh <= ry || ry + rh <= ly, `${name}: the screens do not overlap`);
      check(dash.pages[0].length >= 2 && dash.pages[0].length <= 3 && dash.pages[1].length >= 1 && dash.pages[1].length <= 3, `${name}: one to three pages a screen`);
      if (!isBridge(cls)) {
        // The screens ride the consoles: wherever one stands over the foot of the glass, it is in front of one of the
        // race's pods (nothing new stands in the glass by itself), and none is in the middle fifth over the lip.
        const plan = dashPlan(race, cls, W, H, W < 340);
        const onPod = (x: number, y: number): boolean => plan.pods.some((p) => p.inside(x, y));
        let loose = 0, middle = 0;
        for (const [x, y, w, h] of [[lx, ly, lw, lh], [rx, ry, rw, rh], ...(cls === 0 || cls === 2 ? [] : [])]) {
          for (let k = 0; k < 2 * (w + h); k += 2) {
            const px = k < w ? x + k : k < w + h ? x + w - 1 : k < 2 * w + h ? x + (2 * w + h - k) - 1 : x;
            const py = k < w ? y : k < w + h ? y + (k - w) : k < 2 * w + h ? y + h - 1 : y + (2 * (w + h) - k) - 1;
            if (py >= plan.lip(px) - 2) continue;
            if (!onPod(px, py)) loose++;
            if (px > W * 0.4 && px < W * 0.6) middle++;
          }
        }
        check(loose === 0, `${name}: the screens ride the consoles (${loose} edge points stand over the glass off any pod)`);
        check(middle === 0, `${name}: no screen stands over the lip in the middle of the glass (${middle})`);
        check(W >= 340 || lw <= 61, `${name}: a narrow dash's screens are about 52 px`);
        // Every race has an annunciator (Vex and Ixara too), inside the frame and off the screens.
        check(plan.ann.length >= 3, `${name}: the dash has an annunciator`);
        for (let i = 0; i < plan.ann.length; i += 3) {
          const cols = Math.abs(plan.ann[i + 2]), four = W < 340 || plan.ann[i + 2] < 0, ax = plan.ann[i], ay = plan.ann[i + 1];
          const aw = cols * 17, ah = Math.ceil((four ? 4 : 6) / cols) * 8;
          check(ax >= 2 && ay >= 0 && ax + aw <= W - 2 && ay + ah <= H, `${name}: the annunciator is inside the frame (${ax},${ay} ${aw}x${ah})`);
          const hits = (x: number, y: number, w: number, h: number): boolean => ax < x + w && x < ax + aw && ay < y + h && y < ay + ah;
          check(!hits(lx, ly, lw, lh) && !hits(rx, ry, rw, rh), `${name}: the annunciator is off the screens`);
          // (And off the panels below the dash: a fighter's ARM / SPC plate, a shuttle's ROUTE, a freighter's quadrant.)
          const ap = cls === 0 ? armPlate(race, W, H) : cls === 1 ? [Math.round(W * 0.15), Math.round(H * 0.895), Math.round(W * 0.15), Math.round(H * 0.065)] : cls === 3 ? [Math.round(W * 0.15), Math.round(H * 0.885), Math.round(W * 0.12), H - Math.round(H * 0.885)] : null;
          check(!ap || !hits(ap[0], ap[1], ap[2], ap[3]), `${name}: the annunciator is clear of the panel under the dash`);
        }
      } else {
        // A bridge's side screens on its side consoles, the scope's (TAC) on its side.
        const deck = deckPlan(race, cls, W, H);
        check(ly >= H * deck.sideTop - 1 && ry >= H * deck.sideTop - 1, `${name}: the side screens sit on the side consoles`);
        const tacSide = dash.pages[0][0] === P_TAC ? 0 : 1;
        check(tacSide === (scopeRight(race) ? 1 : 0) && deck.radarLeft === !scopeRight(race), `${name}: TAC is on the scope's side`);
      }
    }
}

// ---- the comm panel in a cockpit: never over the dash's screens ------------------------------------------------
{
  const long = 'RAZZ, THE CONVOY IS TWO MINUTES OUT. KEEP THEIR ESCORTS BUSY AND LEAVE THE FREIGHTERS TO ME. AND WATCH THE PICKETS.';
  const choices = [{ text: 'ON MY WAY, KEEP THE LANE OPEN FOR ME' }, { text: 'HOW MANY ESCORTS ARE WE TALKING ABOUT' }, { text: 'NOT THIS TIME, I HAVE A JOB ON' }];
  const calls = [
    { speaker: 'mara', line: 0, text: long.slice(0, 60), choosing: false, choices: [], replying: false, said: '' },
    { speaker: 'mara', line: 0, text: long, choosing: false, choices: [], replying: false, said: '' },
    { speaker: 'mara', line: 0, text: long, choosing: true, choices, replying: true, said: 'WHAT?' },
  ];
  let over = 0, outside = 0, shown = 0;
  const bad: string[] = [];
  for (const [W, H] of [[480, 270], [507, 234], [320, 180]] as const)
    for (let race = 0; race < RACES.length; race++)
      for (let cls = 0; cls < CLASSES.length; cls++) {
        resetDash(); resetFx();
        draw(view(race, cls), W, H);
        for (const story of calls) {
          const r = commsRect(fb, { story } as unknown as World, true);
          if (!r) continue;
          shown++;
          if (r.x < 0 || r.y < 0 || r.x + r.w > W || r.y + r.h > H) outside++;
          for (let sc = 0; sc < 2; sc++) {
            const [x, y, w, h] = rect(sc);
            if (w > 0 && r.x < x + w && x < r.x + r.w && r.y < y + h && y < r.y + r.h) { over++; if (bad.length < 6) bad.push(`${RACES[race].key} ${CLASSES[cls].key} ${W}x${H}`); }
          }
        }
      }
  check(shown > 0 && over === 0, `in a cockpit the comm panel never covers a screen (${over} of ${shown}: ${bad.join(', ')})`);
  check(outside === 0, `and stays inside the frame (${outside})`);
}

// ---- pages: by hand, by themselves ----------------------------------------------------------------------------
{
  resetDash(); resetFx();
  const v = view(0, 0);
  draw(v);
  check(pageOf(0) === P_SHIP && pageOf(1) === P_TGT, 'a fighter starts on SHIP and TGT');
  pressPage(0, 1); check(pageOf(0) === P_DMG, 'Q turns the left screen on (DMG)');
  pressPage(0, 1); check(pageOf(0) === P_WPN, 'and on (WPN)');
  pressPage(0, 1); check(pageOf(0) === P_SHIP, 'and round to SHIP');
  pressPage(0, -1); check(pageOf(0) === P_WPN, ', turns it back');
  pressPage(1, 1); check(pageOf(1) === P_COM, 'E turns the right screen (COM)');
  const [lx, ly, lw, lh] = rect(0), [rx, ry] = rect(1);
  check(screenAt(lx + 2, ly + 2) === 0 && screenAt(rx + 2, ry + 2) === 1 && screenAt(lx - 3, ly - 3) === -1 && screenAt(lx + lw + 1, ly + lh + 1) !== 0, 'a click finds the screen under it, and nothing beside it');
  check(dash.hold[0] === HOLD, 'a page turned by hand holds six seconds');
  // A hauler's right screen has the hold; a narrow fighter's has TGT alone (COM shows on it).
  resetDash(); draw(view(0, 2)); check(dash.pages[1].join() === [P_TGT, P_COM, 6].join(), 'a transport: TGT, COM, CRG');
  resetDash(); draw(view(0, 0), 320, 180); check(dash.pages[1].join() === String(P_TGT), 'narrow: TGT alone on the right');
  // A mirrored bridge (a Vex cruiser's scope is on the right): a new target turns the left screen, which has TGT.
  resetDash(); resetFx();
  const vb: CockpitView = { ...view(2, 6), dt: 1 / 60 };
  draw(vb);
  vb.target = { label: 'RAIDER', dist: 900, hull: 1, shield: 1, ref: { alive: true } };
  draw(vb);
  check(dash.pages[0][0] !== P_TAC && pageOf(0) === P_TGT && pageOf(1) === P_TAC, 'a mirrored bridge: TAC on the right, and a new target turns the left screen to TGT');
}
{
  // By themselves: a heavy hit shows DMG for four seconds; a new target, TGT; a call, COM, and back after it.
  resetDash(); resetFx();
  const ring = new Float32Array(8);
  const tgt = { alive: true };
  const v: CockpitView = { ...view(0, 0), dt: 1 / 60, hullHits: { ring, n: 0, now: 0 } };
  draw(v);
  pressPage(1, 1); dash.hold[1] = 0; dash.hold[0] = 0;
  check(pageOf(1) === P_COM, '(set up: the right screen on COM)');
  v.hull = 40 * 0.85; ring[0] = -1.2; ring[1] = 0; v.hullHits = { ring, n: 1, now: 0 };
  draw(v);
  check(pageOf(0) === P_DMG, 'a hit of a tenth of the hull turns the left screen to DMG');
  check(fx.tear[0] > 0 && fx.tear[1] === 0, 'a hit from port tears the left screen');
  check(Array.from({ length: 12 }, (_, i) => fx.sparks[i * 5 + 4] > 0 && fx.sparks[i * 5] < 240).some(Boolean), 'and throws sparks from the left console');
  draw(v); draw(v);
  check(fx.tear[0] === 0, 'the tear lasts two frames');
  for (let i = 0; i < 60 * 4.2; i++) draw(v);
  check(pageOf(0) === P_SHIP, 'DMG gives way after four seconds');
  v.target = { label: 'RAIDER', dist: 900, hull: 1, shield: 1, ref: tgt };
  draw(v);
  check(pageOf(1) === P_TGT, 'a new target turns the right screen to TGT');
  check(fx.newT === fx.t, '(and wipes in)');
  v.comm = { face: 'mara', name: 'MARA VANN', color: 0xff6bd3f2, text: 'ON MY WAY', chars: 2 };
  draw(v);
  check(pageOf(1) === P_COM, 'a call turns it to COM');
  v.comm = null; draw(v);
  check(pageOf(1) === P_TGT, 'and back once the call is over');
  v.lock = { t: 1, on: true, done: true };
  draw(v);
  v.comm = { face: 'mara', name: 'MARA VANN', color: 0xff6bd3f2, text: 'AGAIN', chars: 2 };
  draw(v);
  check(pageOf(1) === P_TGT, 'not while a hostile is locked');
  v.comm = null; v.lock = { t: 0, on: false, done: false }; draw(v);
  // A page turned by hand holds against them for six seconds.
  pressPage(0, 1); pressPage(0, 1);
  check(pageOf(0) === P_WPN, '(by hand: WPN)');
  v.hull *= 0.8; ring[2] = 1; ring[3] = 1; v.hullHits = { ring, n: 2, now: 1 };
  draw(v);
  check(pageOf(0) === P_WPN, 'a hand-turned page holds against a heavy hit');
  // MANUAL: never by themselves.
  for (let i = 0; i < 60 * 6.5; i++) draw(v);
  dash.manual = true;
  v.hull *= 0.8; ring[4] = 1; ring[5] = 2; v.hullHits = { ring, n: 3, now: 2 };
  draw(v);
  check(pageOf(0) === P_WPN, 'MANUAL: a heavy hit turns nothing');
  dash.manual = false;
}

// ---- lamps, the annunciator, flashes ------------------------------------------------------------------------
{
  resetDash(); resetFx();
  const v = view(0, 0), quiet = draw(v).slice();
  const S = new Uint8Array(16);
  S[S_LOCK] = sig(M_ON, L_RED); S[S_MSL] = sig(M_ON, L_RED); S[S_HUL] = sig(M_BLINK, L_RED);
  v.sig = S; v.time = 12.3;
  const lit = draw(v).slice();
  let diff = 0;
  for (let i = 0; i < lit.length; i++) if (lit[i] !== quiet[i]) diff++;
  check(diff > 40, `the lamps and the annunciator answer the signals (${diff} pixels)`);
  check(FLASH <= 3 / 60 + 1e-9, 'a white flash lasts three frames at most');
  // The same still twice: the same picture.
  const again = draw(v).slice();
  check(again.every((c, i) => c === lit[i]), 'a still draws the same picture twice');
}

// ---- damage: dropouts, the thump, cracks ------------------------------------------------------------------
for (const race of [6, 0]) {
  resetDash(); resetFx();
  const ring = new Float32Array(8);
  const v: CockpitView = { ...view(race, 0), dt: 1 / 60, hull: 45 * 0.25, hullHits: { ring, n: 0, now: 0 } };
  draw(v);
  let dropped = -1, crackMax = 0;
  for (let k = 1; k <= 12 && dropped < 0; k++) {
    ring[((k - 1) & 3) * 2] = (k & 1 ? -1 : 1) * 0.8; ring[((k - 1) & 3) * 2 + 1] = k; v.hullHits = { ring, n: k, now: k };
    draw(v);
    if (fx.drop[0] > 0 || fx.drop[1] > 0) dropped = k;
    crackMax = Math.max(crackMax, fx.crackN);
  }
  check(dropped > 0, `${RACES[race].key}: under 30% a hit drops a screen out`);
  check(crackMax >= 1 && crackMax <= 3, `${RACES[race].key}: under half the glass cracks (${crackMax}, at most three)`);
  let frames = 0;
  while ((fx.drop[0] > 0 || fx.drop[1] > 0) && frames < 200) { draw(v); frames++; }
  check(race === 6 ? frames < 36 : frames >= 44, `${RACES[race].key}: the screen comes back ${race === 6 ? 'when a fist thumps it' : 'by itself'} (${frames} frames)`);
  v.hull = 45 * 0.95; draw(v);
  check(fx.crackN === 0, `${RACES[race].key}: at 90% the glass mends`);
}

// ---- the target's picture ---------------------------------------------------------------------------------------
{
  clearPictures();
  const s = model(3, 0), m = s.inst.model;
  pictureFrame();
  const r0 = pictureStats.rendered;
  const first = picture(m, 0.3, 0), second = picture(m, 1.9, 0);
  check(first !== null && second === first && pictureStats.rendered === r0 + 1, 'one picture is rendered a frame (the second waits, the nearest view kept standing in)');
  pictureFrame();
  const later = picture(m, 1.9, 0);
  check(later !== null && later !== first && picture(m, 0.3, 0) === first, 'the next frame it is rendered; the first is kept');
  check(first!.lum.some((l) => l > 0), 'the picture has her in it');
  for (let i = 0; i < 120; i++) { pictureFrame(); picture(m, (i / 120) * 6.283 * 7, (i % 5) * 0.35 - 0.7); }
  check(picturesKept() <= 48, `at most 48 pictures are kept (${picturesKept()})`);
  // On the TGT page: her footprint the first frame, the picture after.
  clearPictures(); resetDash(); resetFx();
  const v: CockpitView = { ...view(0, 0), target: { label: 'OSSAR', dist: 700, hull: 1, shield: 1, ref: { alive: true }, model: m, aspect: 2, roll: 0 } };
  const before = pictureStats.rendered;
  draw(v);
  check(pictureStats.rendered === before + 1, 'drawing TGT renders her picture once');
  draw(v); draw(v);
  check(pictureStats.rendered === before + 1, 'and keeps it');
}

// ---- the world: the hit ring, a hail's name; the seat's flinch ---------------------------------------------------
{
  const fbw = new FrameBuffer(); fbw.resize(64, 64);
  const world = new World(buildModels(), new StackRenderer(fbw, new Camera()), {});
  const me = world.local, s = me.ship;
  const dmg = (world as unknown as { damage(s: Ship, d: number, x: number, y: number, z: number, a: Ship | null): void }).damage.bind(world);
  s.shield = 0;
  const n0 = s.hullHitN;
  dmg(s, 1, s.x - 50 * Math.cos(s.heading), s.y + 50 * Math.sin(s.heading), 0, null);
  check(s.hullHitN === n0 + 1 && s.hullHits[(n0 & 3) * 2] < -1.2, `a hit from her port side goes into her ring (bearing ${s.hullHits[(n0 & 3) * 2].toFixed(2)})`);
  const other = world.ships.find((o) => o !== s) ?? s;
  world.tell(me, 'TEST HAIL', 0xffffffff, other);
  check(me.messages.at(-1)?.from === other, "a hail on the feed names who said it");
  // The seat: the head is thrown away from the side the hit came from.
  const seat = new SeatView(), helm = { crewOf: null, battery: 0 } as unknown as Pilot, aim = { x: 0, y: 0, valid: false, u: 0, v: 0 };
  const stacks = new StackRenderer(fbw, new Camera());
  for (let i = 0; i < 30; i++) seat.update(1 / 60, s, helm, aim, stacks, []);
  const rest = seat.hx;
  s.hullHits[(s.hullHitN & 3) * 2] = 1.3; s.hullHitN++;
  seat.update(1 / 60, s, helm, aim, stacks, []);
  check(seat.hx < rest - 0.05 * seat.reach, `a hit from starboard throws the head to port (${(seat.hx - rest).toFixed(3)})`);
}

// ---- touch: a tap on a screen pages it once no second tap comes; a double tap on the stick is still a jink ---------
{
  const pad = new TouchPad();
  pad.live = true; pad.W = 480; pad.H = 270;
  const rects = new Int16Array([10, 180, 70, 46, 380, 180, 90, 46]);
  pad.screens = rects;
  pad.down(1, 30, 200, 10); pad.up(1, 30, 200, 10.05);
  let f = pad.frame(10.1);
  check(f.page === -1 && !f.double, 'a tap on the left screen waits for a second');
  f = pad.frame(10.05 + DOUBLE_GAP + 0.01);
  check(f.page === 0, 'then turns its page');
  pad.down(2, 30, 200, 20); pad.up(2, 30, 200, 20.05);
  pad.down(3, 30, 200, 20.15); pad.up(3, 30, 200, 20.2);
  f = pad.frame(21);
  check(f.double && f.page === -1, 'two quick taps there are a jink, and turn nothing');
  pad.down(4, 400, 200, 30); pad.up(4, 400, 200, 30.05);
  f = pad.frame(30.06);
  check(f.select === null, 'a tap on the right screen picks no ship');
  f = pad.frame(31);
  check(f.page === 1, 'it turns the right screen');
}

// ---- the heap: frames of a fight leave it where it was ----------------------------------------------------
{
  resetDash(); resetFx(); clearPictures();
  const s = model(3, 0);
  const ring = new Float32Array(8), shieldAt = new Float32Array(8), inc = new Float32Array(32), sigs = new Uint8Array(16);
  const guns = [{ weapon: 0, pace: 2, next: 0 }, { weapon: 1, pace: 4, next: 0 }];
  const feed = [{ text: 'A LINE', color: 0xffffffff, age: 2 }];
  const v: CockpitView = {
    ...view(0, 0), dt: 1 / 60, beat: 0, line: 0, model: s.inst.model, guns, rack: { n: 2, reload: 1, queued: false },
    lock: { t: 1, on: true, done: true }, incoming: { n: 1, at: inc }, shieldHits: { n: 1, at: shieldAt }, hullHits: { ring, n: 0, now: 0 },
    target: { label: 'OSSAR', dist: 700, hull: 1, shield: 1, ref: { alive: true }, model: s.inst.model, aspect: 2, roll: 0, closing: 40, colour: 0xff4a4aff, state: 'lock', ripples: { n: 1, at: shieldAt } },
    sig: sigs, feed, fuel: { n: 4, max: 6 }, special: { name: 'X', state: 'ready', frac: 1, flash: 0 },
  };
  const step = (k: number): void => { v.time = 20 + k / 60; v.beat = v.time * 1.93; v.line = v.beat * 4; guns[0].next = Math.floor(v.line / 2) * 2 + 2; const n = Math.floor(k / 90); if (n !== v.hullHits!.n) { ring[((n - 1) & 3) * 2] = k % 2 ? 1 : -1; ring[((n - 1) & 3) * 2 + 1] = v.time; } v.hullHits!.n = n; v.hullHits!.now = v.time; draw(v); };
  for (let k = 0; k < 400; k++) step(k);
  // (A full collection before each reading: what is left is what the frames kept.)
  setFlagsFromString('--expose-gc');
  const gc = runInNewContext('gc') as () => void;
  const heap = (): number => { gc(); return process.memoryUsage().heapUsed; };
  let lo0 = Infinity, lo1 = Infinity;
  for (let b = 0; b < 5; b++) { for (let k = 0; k < 100; k++) step(400 + b * 100 + k); lo0 = Math.min(lo0, heap()); }
  for (let b = 0; b < 5; b++) { for (let k = 0; k < 100; k++) step(2400 + b * 100 + k); lo1 = Math.min(lo1, heap()); }
  for (let k = 0; k < 1500; k++) step(900 + k);
  for (let b = 0; b < 5; b++) { for (let k = 0; k < 100; k++) step(3400 + b * 100 + k); lo1 = Math.min(lo1, heap()); }
  check(lo1 - lo0 < 1.5e6, `frames of a fight leave the heap where it was (${((lo1 - lo0) / 1e6).toFixed(2)} MB)`);
}

if (failed) { console.log(`${failed} of ${failed + passed} checks failed`); process.exit(1); }
console.log(`OK: ${passed} checks: the dash's screens sit on their consoles clear of the bow, its pages turn by hand and by themselves, its lamps read the ship, hits and damage show, the target's picture is kept, and the heap holds.`);

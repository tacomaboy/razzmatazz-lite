/**
 * Touch, pads and phone screens (docs/mobile-plan.md, phases 0-2), headless: synthesized pointer
 * events go through the real Input (core/input.ts) into the touch flight controls (core/touch.ts),
 * and are checked against the Controls and actions they should produce: the stick's heading and
 * throttle, braking, aim and fire, the buttons as keys, gestures to maneuvers, pinch and twist;
 * then game controllers, the phone keyboard, the turn-your-phone rule, and a fold or unfold.
 *
 *   npm run test:touch
 */
import { Input } from '../../src/core/input';
import { AIM_GAIN, TOUCH_KEYS, TouchPad, touchKeys, type TouchFrame } from '../../src/core/touch';
import { PAD_HOLD, PadReader, type PadLike } from '../../src/core/gamepad';
import { BRAKE_ANGLE, askToTurn, assistAim, fitScale, flickManeuver, noseError, pointToFly } from '../../src/core/controls';

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
const near = (a: number, b: number, eps = 1e-3): boolean => Math.abs(a - b) <= eps;

// ---- a page, as far as Input needs one ------------------------------------------------------
type Fn = (e: unknown) => void;
class Target {
  ls = new Map<string, Fn[]>();
  style: Record<string, string> = {};
  value = '';
  addEventListener(t: string, f: Fn): void { this.ls.set(t, [...(this.ls.get(t) ?? []), f]); }
  removeEventListener(): void { /* not needed */ }
  emit(t: string, e: unknown): void { for (const f of this.ls.get(t) ?? []) f(e); }
  getBoundingClientRect(): { left: number; top: number; width: number; height: number } { return { left: 0, top: 0, width: 800, height: 400 }; }
  focus(): void { doc.activeElement = this; }
  blur(): void { if (doc.activeElement === this) doc.activeElement = null; }
  setAttribute(): void { /* not needed */ }
  remove(): void { /* not needed */ }
}
const win = new Target();
const doc = { activeElement: null as Target | null, body: { appendChild: (_: unknown): void => { /* the field */ } }, createElement: (): Target => field };
const field = new Target();
Object.assign(win, { innerHeight: 400, visualViewport: { height: 200 } });
(globalThis as unknown as Record<string, unknown>).window = win;
(globalThis as unknown as Record<string, unknown>).document = doc;

const canvas = new Target();
const input = new Input(canvas as unknown as HTMLElement);
// The framebuffer is half the CSS size here (800 x 400 CSS pixels, 400 x 200 game pixels).
input.fbScale = 0.5;
const pad = new TouchPad();
pad.live = true;
input.touch = pad;
let hitBand = -1;
pad.hit = (_x, y) => hitBand >= 0 && y >= hitBand;
pad.layout(400, 200, { lefty: false, chat: true, context: 'DOCK', contextY: 148 });

/** A finger, in game pixels and milliseconds. */
const finger = (kind: 'down' | 'move' | 'up', id: number, x: number, y: number, ms: number): void => {
  const target = kind === 'down' ? canvas : win;
  target.emit(`pointer${kind}`, { pointerType: 'touch', pointerId: id, clientX: x / 0.5, clientY: y / 0.5, timeStamp: ms, preventDefault: () => {} });
};
const R = pad.stickR;
/** The frame's Controls part that comes from the stick, with the ship's nose straight up the screen. */
const fly = (f: TouchFrame): { steer: number; thrust: number } | null => f.stick && pointToFly(noseError(f.stick.x, f.stick.y, -Math.PI / 2, -Math.PI / 2 + 0.3), f.stick.push);

console.log('the stick: point to fly');
finger('down', 1, 60, 120, 0);
finger('move', 1, 60, 120 - R, 400);
let f = pad.frame();
let c = fly(f);
check(!!c && near(c.steer, 0) && near(c.thrust, 1), `pushed full up (the nose's way): straight ahead, full throttle (${JSON.stringify(c)})`);
finger('move', 1, 60 + R, 120, 500);
c = fly(pad.frame());
check(!!c && c.steer === 1 && c.thrust > 0 && c.thrust < 1, `pushed right: hard to starboard, easing the throttle (${JSON.stringify(c)})`);
finger('move', 1, 60 - R * 0.5, 120, 600);
f = pad.frame();
c = fly(f);
check(!!f.stick && near(f.stick.push, (0.5 - 0.15) / 0.85) && !!c && c.steer === -1, 'half pushed left: to port, at part throttle');
finger('move', 1, 60, 120 + R, 700);
c = fly(pad.frame());
check(!!c && c.steer === 0 && near(c.thrust, -0.6), `pulled back behind the nose: brakes, no turn (${JSON.stringify(c)})`);
finger('move', 1, 62, 121, 800);
check(pad.frame().stick === null, 'a thumb resting near the centre is no command (dead zone)');
finger('up', 1, 62, 121, 900);
f = pad.frame();
check(f.stick === null && f.stickBase === null && f.flick === null, 'let go: the stick is gone, and a slow release is no flick');
check(near(pointToFly(BRAKE_ANGLE - 0.05, 1).steer, 1) && pointToFly(BRAKE_ANGLE + 0.05, 1).thrust < 0, 'the brake starts past the brake angle');
// The screen's handedness: a camera that mirrors the turn flips the steer.
check(noseError(1, 0, -Math.PI / 2, -Math.PI / 2 - 0.3) < 0 && noseError(1, 0, -Math.PI / 2, -Math.PI / 2 + 0.3) > 0, 'steering follows the screen\'s handedness');
check(noseError(1, 0, null, null) > 0 && Math.abs(noseError(0, 1, null, null)) > 3, 'from the cockpit: right turns right, down is behind');

console.log('the right thumb: aim and fire');
finger('down', 2, 300, 80, 1000);
f = pad.frame();
check(!!f.aim && near(f.aim.x, 300) && near(f.aim.y, 80) && f.fire, 'touch and hold on the right: aims there and fires');
finger('move', 2, 310, 80, 1300);
f = pad.frame();
check(!!f.aim && near(f.aim.x, 300 + 10 * AIM_GAIN) && f.fire, 'dragging sweeps the aim further than the thumb');
finger('up', 2, 310, 80, 1400);
f = pad.frame();
check(!f.fire && f.aim === null && f.select === null, 'let go: no fire, and a long hold is no target pick');
finger('down', 3, 250, 60, 2000);
finger('up', 3, 250, 60, 2080);
f = pad.frame();
check(!!f.select && near(f.select.x, 250), 'a quick tap on the right picks the ship there as the target');
const pulled = assistAim(100, 100, [{ x: 112, y: 104 }, { x: 160, y: 100 }], 20);
check(pulled.on && Math.hypot(pulled.x - 112, pulled.y - 104) < 3, 'aim assist pulls onto a hostile near the aim');
check(!assistAim(100, 100, [{ x: 160, y: 100 }], 20).on, 'and leaves the aim alone with none near');

console.log('buttons are keys');
const at = (id: string): { x: number; y: number } => { const b = pad.buttons.find((q) => q.id === id)!; return { x: b.x + b.w / 2, y: b.y + b.h / 2 }; };
const held = new Set<string>();
const press = (id: string, n: number, ms: number): void => { const p = at(id); finger('down', n, p.x, p.y, ms); };
for (const [id, key] of [['map', 'KeyM'], ['journal', 'KeyJ'], ['pause', 'Escape'], ['context', 'Enter'], ['view', 'KeyC'], ['chat', 'KeyY'], ['missile', 'KeyF']] as const) {
  press(id, 10, 3000);
  finger('up', 10, at(id).x, at(id).y, 3050);
  touchKeys(pad.frame(), input, held);
  check(input.pressed(key) && TOUCH_KEYS[id] === key, `${id.toUpperCase()} presses ${key}`);
  input.endFrame();
}
press('boost', 11, 3100);
press('special', 12, 3100);
touchKeys(pad.frame(), input, held);
check(input.down('ShiftLeft') && input.down('KeyZ') && input.pressed('ShiftLeft'), 'BOOST and SPECIAL hold Shift and Z');
input.endFrame();
touchKeys(pad.frame(), input, held);
check(input.down('ShiftLeft') && !input.pressed('ShiftLeft'), 'and keep them down from frame to frame');
input.endFrame();
finger('up', 11, at('boost').x, at('boost').y, 3500);
finger('up', 12, at('special').x, at('special').y, 3500);
touchKeys(pad.frame(), input, held);
check(!input.down('ShiftLeft') && input.released('ShiftLeft') && !input.down('KeyZ'), 'until the finger lifts');
input.endFrame();
touchKeys(null, input, held);
check(held.size === 0, 'the controls leaving the screen let go of every key');

console.log('gestures');
const flick = (dx: number, dy: number, ms: number): TouchFrame => {
  finger('down', 20, 60, 120, ms);
  finger('move', 20, 60 + dx * R, 120 + dy * R, ms + 80);
  finger('up', 20, 60 + dx * R, 120 + dy * R, ms + 140);
  return pad.frame();
};
const man = (fr: TouchFrame): ReturnType<typeof flickManeuver> => (fr.flick === null ? null : flickManeuver(noseError(Math.cos(fr.flick), Math.sin(fr.flick), -Math.PI / 2, -Math.PI / 2 + 0.3)));
let m = man(flick(1, 0, 5000));
check(m?.kind === 'roll' && m.dir === 1, `a quick flick right: barrel roll to starboard (${JSON.stringify(m)})`);
m = man(flick(-1, 0, 6000));
check(m?.kind === 'roll' && m.dir === -1, 'a quick flick left: barrel roll to port');
m = man(flick(0, 1, 7000));
check(m?.kind === 'flip', 'a quick flick back: fast 180');
check(man(flick(0, -1, 8000)) === null, 'a quick flick forward: nothing');
finger('down', 21, 60, 120, 9000);
finger('up', 21, 60, 120, 9080);
check(!pad.frame().double, 'one tap on the stick: nothing yet');
finger('down', 22, 61, 120, 9250);
finger('up', 22, 61, 120, 9320);
check(pad.frame().double, 'a double tap on the stick: jink (main.ts calls it, with flares)');
// Pinch and twist: two fingers landing together on one side.
finger('down', 30, 60, 100, 10000);
finger('down', 31, 100, 100, 10100);
f = pad.frame();
check(f.stick === null && f.aim === null, 'two fingers together: a camera gesture, not the stick');
finger('move', 31, 140, 100, 10200);
f = pad.frame();
check(near(f.zoom, 2), `spreading them zooms in (factor ${f.zoom.toFixed(3)})`);
finger('move', 31, 60 + 80 * Math.cos(0.6), 100 + 80 * Math.sin(0.6), 10300);
f = pad.frame();
check(f.rotate === 1 && near(f.zoom, 1), `twisting them turns the camera a step (${f.rotate})`);
finger('up', 30, 60, 100, 10400);
finger('up', 31, 120, 140, 10400);
f = pad.frame();
check(f.stick === null && !f.fire && f.zoom === 1, 'and lifting them leaves nothing behind');

console.log('taps that are not the controls\'');
hitBand = 180;
input.tapLeaves = true;
finger('down', 40, 200, 190, 11000);
f = pad.frame();
check(input.mousePressed(0) && near(input.mouseX * 0.5, 200) && near(input.mouseY * 0.5, 190) && !f.aim && !f.stick, 'a tap on one of the game\'s click regions is a click there');
finger('up', 40, 200, 190, 11050);
input.endFrame();
input.endFrame();
check(!input.mouseInside, 'and afterwards the pointer leaves (no hover where the finger was)');
hitBand = -1;
pad.live = false;
finger('down', 41, 60, 120, 12000);
check(input.mousePressed(0) && input.mouseDown(0), 'with the controls off screen (menus, ports) a finger is the mouse');
finger('up', 41, 60, 120, 12050);
check(input.mouseReleased(0) && !input.mouseDown(0), 'and lifting it lets the button go');
input.endFrame();
pad.live = true;
check(input.source === 'touch', 'touch is the last input source');
win.emit('keydown', { code: 'KeyW', key: 'w', repeat: false, target: win, preventDefault: () => {} });
check(input.source === 'keys' && input.pressed('KeyW'), 'a real key takes over (AUTO hides the touch controls)');
win.emit('keyup', { code: 'KeyW', key: 'w', target: win });
input.endFrame();

console.log('the phone\'s keyboard');
input.softKeyboard(true);
check(doc.activeElement === field && field.value === '  ', 'a text field focuses the hidden input (the phone shows its keyboard)');
field.value = '  RA';
field.emit('input', {});
check(input.typed === 'RA', `typing arrives as typed letters (${input.typed})`);
input.endFrame();
field.value = '  R';
field.emit('input', {});
check(input.pressed('Backspace') && input.typed === '', 'deleting presses Backspace');
input.endFrame();
field.value = '  RAZZ';
field.emit('input', {});
field.value = '  RAZ';
field.emit('input', {});
check(input.typed === 'AZ' && !input.pressed('Backspace'), 'a letter typed and deleted in one frame just goes');
input.endFrame();
field.emit('keydown', { key: 'Enter', preventDefault: () => {} });
check(input.pressed('Enter'), 'the keyboard\'s Enter is Enter');
input.endFrame();
input.softKeyboard(false);
check(doc.activeElement !== field && field.value === '  ', 'closing the field puts the keyboard away');

console.log('game controllers');
const pads = new PadReader();
const mk = (axes: number[], pressed: number[] = []): PadLike => ({ connected: true, axes, buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });
let pf = pads.poll([mk([0, -1, 0, 0])], 1, true, input);
check(!!pf.stick && near(pf.stick.y, -1) && near(pf.stick.push, 1) && pf.active, 'left stick up: point to fly, full push');
pf = pads.poll([mk([0.1, 0.05, 0, 0])], 1.5, true, input);
check(pf.stick === null, 'a stick at rest (inside the dead zone) is no command');
pf = pads.poll([mk([0, 0, 1, 0], [7, 6, 2])], 2, true, input);
check(!!pf.aim && near(pf.aim.x, 1) && pf.fire && pf.boost && pf.special, 'right stick aims; RT fires, LT boosts, X holds the special');
pf = pads.poll([mk([0, 0, 0, 0], [1, 0, 3, 12])], 2.1, true, input);
check(pf.missile && input.pressed('Enter') && !input.pressed('KeyC') && input.pressed('KeyM'), 'B fires a missile; A is the prompt (Enter), d-pad up the map');
input.endFrame();
pf = pads.poll([mk([0, 0, 0, 0], [1, 0, 3, 12])], 2.2, true, input);
check(!pf.missile && !input.pressed('Enter'), 'held buttons press once');
input.endFrame();
pads.poll([mk([0, 0, 0, 0], [1, 0, 12])], 2.3, true, input);
check(input.pressed('KeyC') && !input.pressed('KeyL'), 'Y, let go quickly, changes the view');
input.endFrame();
pads.poll([mk([0, 0, 0, 0], [3])], 3, true, input);
pads.poll([mk([0, 0, 0, 0], [3])], 3 + PAD_HOLD + 0.05, true, input);
check(input.pressed('KeyL') && !input.pressed('KeyC'), 'Y held launches the fighter wing (L)');
input.endFrame();
pads.poll([mk([0, 0, 0, 0], [3])], 3.8, true, input);
pads.poll([mk([0, 0, 0, 0], [])], 3.9, true, input);
check(!input.pressed('KeyL') && !input.pressed('KeyC'), 'and letting go of that hold changes nothing more');
input.endFrame();
pf = pads.poll([mk([0, 0, 0, 0], [4])], 2.3, true, input);
check(pf.call?.kind === 'jink' && pf.call.dir === -1, 'LB jinks to port');
pf = pads.poll([mk([0, 0, 0, 0], [10])], 2.4, true, input);
check(pf.call?.kind === 'kick', 'L3 is the reverse kick');
pads.poll([mk([1, 0, 0, 0])], 3, true, input);
pf = pads.poll([mk([0, 0, 0, 0])], 3.1, true, input);
check(pf.flick !== null && near(pf.flick, 0), 'a quick flick of the left stick is a flick (a roll, by the nose)');
input.endFrame();
pf = pads.poll([mk([0, 0, 0, 0], [13])], 4, false, input);
check(input.pressed('ArrowDown') && input.down('ArrowDown') && pf.stick === null, 'in a menu the d-pad is the arrows');
input.endFrame();
pf = pads.poll([mk([0, 0, 0, 0], [0])], 4.1, false, input);
check(!input.down('ArrowDown') && input.released('ArrowDown') && input.pressed('Enter'), 'A chooses (Enter)');
input.endFrame();
pads.poll([mk([0, 0, 0, 0], [1])], 4.2, false, input);
check(input.pressed('Escape'), 'B goes back (Esc)');
input.endFrame();
pads.poll([mk([0, 0.9, 0, 0])], 5, false, input);
check(input.pressed('ArrowDown'), 'the left stick steps through a menu');
input.endFrame();
pads.poll([mk([0, 0.9, 0, 0])], 5.2, false, input);
const early = input.pressed('ArrowDown');
input.endFrame();
pads.poll([mk([0, 0.9, 0, 0])], 5.45, false, input);
check(!early && input.pressed('ArrowDown'), 'and repeats while held, after a pause');
input.endFrame();
pf = pads.poll([null], 6, true, input);
check(!pf.active && pf.stick === null, 'no pad: nothing');

console.log('screens: phones, foldables, turning');
check(askToTurn(390, 844), 'a phone held upright asks to be turned');
check(!askToTurn(844, 390), 'a phone held sideways plays');
check(!askToTurn(904, 387), 'a foldable\'s cover screen sideways (about 21:9) plays');
check(!askToTurn(840, 757) && !askToTurn(757, 840), 'a foldable\'s inner screen (near square) plays either way up');
check(askToTurn(387, 904), 'the cover screen upright asks to be turned');
check(fitScale(1920, 1080, 1080, false) === 4 && fitScale(2560, 1440, 1440, false) === 5, 'with a mouse: about 270 rows, as before');
const phone = fitScale(2400, 1080, 412, true);
check(phone === 5 && 1080 / phone === 216, `a phone sideways: 216 rows, text readable (x${phone})`);
const cover = fitScale(2520, 1080, 387, true), inner = fitScale(2184, 1968, 757, true);
check(2520 / cover >= 280 && 1080 / cover >= 200 && 1968 / inner >= 250 && 2184 / inner >= 280, `the Fold's cover (${Math.ceil(2520 / cover)}x${Math.ceil(1080 / cover)}) and inner (${Math.ceil(2184 / inner)}x${Math.ceil(1968 / inner)}) screens both fit the HUD`);

// Every layout from ultra-wide to square, either hand: buttons on screen, clear of each other and of the HUD's corners.
const overlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }): boolean => a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
for (const [W, H] of [[504, 216], [480, 216], [384, 216], [312, 281], [281, 312], [300, 300]]) {
  for (const lefty of [false, true]) {
    const p = new TouchPad();
    p.layout(W, H, { lefty, chat: true, context: 'TAKE COMMAND', contextY: H - 52 });
    const bad: string[] = [];
    for (const b of p.buttons) {
      if (b.x < 0 || b.y < 0 || b.x + b.w > W || b.y + b.h > H) bad.push(`${b.id} off screen`);
      for (const q of p.buttons) if (q !== b && overlap(b, q)) bad.push(`${b.id}/${q.id}`);
      if (b.round && overlap(b, { x: W - 80, y: H - 80, w: 80, h: 80 })) bad.push(`${b.id} on the minimap`);
      if (b.round && overlap(b, { x: 0, y: H - 63, w: 102, h: 63 })) bad.push(`${b.id} on the ship panel`);
      if (!b.round && b.id !== 'context' && (b.x < 76 || b.x + b.w > W - 44)) bad.push(`${b.id} on the view tabs or stats`);
    }
    check(bad.length === 0, `${W}x${H} ${lefty ? 'left-handed' : 'right-handed'}: the controls fit${bad.length ? ` (${[...new Set(bad)].join(', ')})` : ''}`);
  }
}

console.log('a fold or unfold mid-game');
const fold = new TouchPad();
fold.live = true;
fold.layout(504, 216, { lefty: false, chat: false, context: '', contextY: 160 });
fold.down(50, 80, 130, 20);
fold.move(50, 80 + fold.stickR, 130, 20.2);
const boost = fold.buttons.find((b) => b.id === 'boost')!;
fold.down(51, boost.x + boost.w / 2, boost.y + boost.h / 2, 20.1);
const before = fold.frame();
// Unfolded: the page jumps to the inner screen, and the framebuffer with it.
fold.layout(312, 281, { lefty: false, chat: false, context: '', contextY: 225 });
const after = fold.frame();
check(!!before.stick && !!after.stick && near(after.stick.x, 1, 0.05) && after.held.has('boost'), 'unfolding keeps the held stick (still to the right) and BOOST held');
check(!!after.stickBase && after.stickBase.x < 312 && after.stickBase.y < 281, 'the stick\'s base moves with the new screen');
const newBoost = fold.buttons.find((b) => b.id === 'boost')!;
check(newBoost.x + newBoost.w <= 312 && newBoost.y + newBoost.h <= 281, 'the buttons are laid out again for the inner screen');
fold.layout(504, 216, { lefty: false, chat: false, context: '', contextY: 160 });
fold.up(50, 400, 100, 21);
fold.up(51, 0, 0, 21);
const folded = fold.frame();
check(folded.stick === null && folded.held.size === 0, 'folded back, the fingers lift cleanly');

console.log('mute');
{
  const p = new TouchPad();
  p.layout(480, 216, { lefty: false, chat: false, context: '', contextY: 150 });
  const m = p.buttons.find((b) => b.id === 'mute');
  check(!!m && m.label === 'MUTE' && TOUCH_KEYS.mute === 'KeyU', 'a MUTE button in the top row: everything off (U)');
  p.layout(480, 216, { lefty: false, chat: false, context: '', contextY: 150, muted: true });
  check(p.buttons.find((b) => b.id === 'mute')?.label === 'SOUND', 'muted, it reads SOUND: everything back on');
}

console.log(failures === 0 ? 'OK: touch, pads and phone screens give the controls they should.' : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);

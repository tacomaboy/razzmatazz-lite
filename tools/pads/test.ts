/**
 * Game controllers, headless (docs/controllers.md): fake pads (PadLike) through the reader, the prompts
 * and their pictures by pad, the rumble against a fake motor, pads coming and going, drift and the dead
 * zone, pads without the standard mapping, the swapped buttons, the on-screen keyboard, the pointer, the
 * flight sticks and aim assist, and the title's menus (OPTIONS > CONTROLLER, JOIN's fields) by pad alone.
 *
 *   npm run test:pads
 */
import { Input } from '../../src/core/input';
import {
  B, DEFAULT_BINDS, DEFAULT_PAD, PadReader, bindSwap, cleanBinds, curve, normalize, padKind, padName,
  type PadFrame, type PadLike, type RumbleLike,
} from '../../src/core/gamepad';
import { KICKS, Rumble } from '../../src/core/rumble';
import { assistCone, classicStick, cleanPad } from '../../src/core/controls';
import { G, drawGlyph, glyph, glyphName, glyphsIn, stripGlyphs } from '../../src/ui/glyphs';
import { keys, padText, padWords, setMenuExtras, setPromptDevice } from '../../src/ui/prompts';
import { Osk, OSK_ROWS } from '../../src/ui/osk';
import { PadPointer, hop } from '../../src/ui/padPointer';
import { helpPages, HELP_PAGES } from '../../src/ui/hud';
import { GameMenu, type MenuOptions } from '../../src/ui/gameMenu';
import { CODE_ALPHABET } from '../../src/net/code';
import { PROTOCOL } from '../../src/net/protocol';
import { textWidth } from '../../src/ui/font';

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
const near = (a: number, b: number, eps = 1e-3): boolean => Math.abs(a - b) <= eps;

// ---- a page, as far as Input and the menus need one --------------------------------------------
type Fn = (e: unknown) => void;
class Target {
  ls = new Map<string, Fn[]>();
  style: Record<string, string> = {};
  value = '';
  addEventListener(t: string, f: Fn): void { this.ls.set(t, [...(this.ls.get(t) ?? []), f]); }
  removeEventListener(): void { /* not needed */ }
  emit(t: string, e: unknown): void { for (const f of this.ls.get(t) ?? []) f(e); }
  getBoundingClientRect(): { left: number; top: number; width: number; height: number } { return { left: 0, top: 0, width: 800, height: 400 }; }
  focus(): void { /* not needed */ }
  blur(): void { /* not needed */ }
  setAttribute(): void { /* not needed */ }
  remove(): void { /* not needed */ }
  getContext(): unknown { return { putImageData: (): void => undefined }; }
}
class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
const G_ = globalThis as unknown as Record<string, unknown>;
G_.ImageData = NodeImageData;
const win = new Target();
Object.assign(win, { innerHeight: 400, visualViewport: { height: 200 } });
G_.window = win;
G_.document = { activeElement: null, body: { appendChild: (): void => undefined }, createElement: (): Target => new Target() };
const store = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
} });
const canvas = new Target();
const input = new Input(canvas as unknown as HTMLElement);

/** A standard pad: axes, the buttons held, and an optional id, index, mapping and motor. */
const mk = (axes: number[], pressed: number[] = [], o: Partial<PadLike> = {}): PadLike => ({
  connected: true, axes, mapping: 'standard',
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })), ...o,
});
const rest = [0, 0, 0, 0];

console.log('glyphs by Gamepad.id');
check(padKind('Xbox Wireless Controller (STANDARD GAMEPAD Vendor: 045e Product: 02fd)') === 'xbox', 'an Xbox pad: Xbox letters');
check(padKind('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c Product: 0ce6)') === 'ps', 'a DualSense: PlayStation shapes');
check(padKind('054c-09cc-Wireless Controller') === 'ps' && padKind('DUALSHOCK 4') === 'ps', 'a DualShock (by vendor 054c, or by name): PlayStation shapes');
check(padKind('Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)') === 'nintendo', 'a Switch Pro Controller: Nintendo letters');
check(padKind('') === 'xbox' && padKind('8BitDo SN30 Pro') === 'xbox', 'anything else: Xbox style by default');
check(glyphName(G.A, 'xbox') === 'A' && glyphName(G.A, 'ps') === 'CROSS' && glyphName(G.A, 'nintendo') === 'B', 'the bottom face button is A, CROSS, or B on a Switch pad');
check(glyphName(G.Y, 'ps') === 'TRIANGLE' && glyphName(G.RT, 'ps') === 'R2' && glyphName(G.LT, 'nintendo') === 'ZL', 'shoulders and the rest named by pad');
check(padName('DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)') === 'PLAYSTATION PAD', 'a toast names the pad');
{
  const pix = (k: 'xbox' | 'ps' | 'nintendo', id: number): Uint32Array => {
    const fb = { width: 12, height: 10, color: new Uint32Array(120) };
    drawGlyph(fb as never, id, 2, 2, 1, k);
    return fb.color;
  };
  const same = (a: Uint32Array, b: Uint32Array): boolean => a.every((v, i) => v === b[i]);
  check(!same(pix('xbox', G.A), pix('ps', G.A)) && !same(pix('ps', G.A), pix('nintendo', G.A)), 'the A button is drawn differently on each kind of pad');
  check(!same(pix('ps', G.A), pix('ps', G.B)) && !same(pix('ps', G.X), pix('ps', G.Y)), 'the four PlayStation shapes differ');
  const lit = pix('xbox', G.A).filter((v) => v !== 0).length;
  check(lit > 30 && lit < 70, `a face button fills its 7x7 cell (${lit} pixels lit)`);
  check(glyph(G.LB).length === 3 && glyph(G.A).length === 2 && textWidth(glyph(G.A)) === 7, 'a picture takes whole letter cells (text widths still measure it)');
}

console.log('prompts follow the device');
setPromptDevice('keys');
check(keys('ENTER - DOCK AT HELIOS', 'flight') === 'ENTER - DOCK AT HELIOS', 'by keys: the keys\' words, untouched');
setPromptDevice('pad', 'xbox', DEFAULT_BINDS);
let s = keys('ENTER - DOCK AT HELIOS', 'flight');
check(glyphsIn(s)[0] === G.A && !s.includes('ENTER') && stripGlyphs(s).includes('DOCK AT HELIOS'), `by pad: the prompt's button as a picture (${stripGlyphs(s)})`);
s = keys('W/S CHOOSE   ENTER SELECT   ESC BACK');
check(glyphsIn(s).join() === [G.DPAD_UD, G.A, G.B].join() && !/W\/S|ENTER|ESC/.test(s), 'a menu\'s foot line: d-pad, A, B');
s = keys('CLICK OR W/S + D BUY / A SELL  SHIFT X10');
check(!s.includes('CLICK') && glyphsIn(s).includes(G.RIGHT) && glyphsIn(s).includes(G.LEFT), 'the market: no CLICK, the d-pad buys and sells');
s = keys('ESC  SKIP');
check(glyphsIn(s)[0] === G.START, 'SKIP is START by pad (B never skips the opening)');
s = keys('REPLY: 1-3, W/S + ENTER OR CLICK');
check(!/1-3|CLICK|ENTER/.test(s) && glyphsIn(s).length === 2, `replies: the d-pad and A (${stripGlyphs(s)})`);
s = keys('WING  READY (L)', 'flight');
check(glyphsIn(s)[0] === G.Y && s.includes('HOLD'), 'the wing: hold Y');
s = keys('Z SHIELD BURST', 'flight');
check(glyphsIn(s)[0] === G.X, 'the special: X');
setPromptDevice('pad', 'ps', bindSwap(DEFAULT_BINDS, 'use', B.X));
s = keys('ENTER - BOARD THE WRECK', 'flight');
check(glyphsIn(s)[0] === B.X, 'with the prompt swapped onto X, the prompt shows X');
setPromptDevice('pad', 'xbox', DEFAULT_BINDS);
setMenuExtras({ [B.X]: 'KeyU', [B.Y]: 'KeyR' });
s = keys('A/D HARDPOINT  W/S GUN  ENTER FIT  U UPGRADE');
check(glyphsIn(s).includes(G.X) && !/ U UPGRADE/.test(s), 'OUTFIT: U UPGRADE is X by pad');
check(glyphsIn(keys('TO ARMORY (R)'))[0] === G.Y, '(R) is Y at the OUTFIT counter');
setMenuExtras({});
check(keys('GIVE UP (X)') === 'GIVE UP (X)', 'a letter the screen has not given a button stays a letter');
s = padWords('AIM THE RIGHT STICK - HOLD RT - B FOR MISSILES');
check(glyphsIn(s).join() === [G.RS, G.RT, G.B].join(), 'the tutorial\'s pad words become pictures');
check(glyphsIn(padWords('X AT THE PADLOCK - THEN THE D-PAD ARROWS SHOWN')).join() === [G.X, G.DPAD].join(), 'and on foot: X, the d-pad');
check(helpPages() !== HELP_PAGES && helpPages().every((p) => p.rows.every(([k]) => glyphsIn(k).length > 0)), 'the help (H) by pad: every row a pad button');
setPromptDevice('keys');
check(helpPages() === HELP_PAGES, 'by keys: the keyboard\'s help');
check(padText('ENTER - DOCK', 'flight') !== 'ENTER - DOCK', '(the rewrite itself, for the stills, whatever the device)');

console.log('the last device used');
{
  const pads = new PadReader();
  const f = pads.poll([mk(rest, [B.A])], 1, false, input);
  if (f.active) input.source = 'pad';
  check(input.source === 'pad', 'a pad pressed: the pad is the device (main.ts)');
  input.endFrame();
  win.emit('keydown', { code: 'KeyW', key: 'w', preventDefault: (): void => undefined, target: null });
  check(input.source === 'keys', 'a key pressed: back to keys at once');
  win.emit('keyup', { code: 'KeyW', key: 'w', preventDefault: (): void => undefined });
  input.source = 'pad';
  win.emit('mousemove', { clientX: 10, clientY: 10, movementX: 3, movementY: 0 });
  check(input.source === 'mouse', 'the mouse moved: back to the mouse at once');
  input.endFrame();
  const g = pads.poll([mk([0.18, 0.1, 0.1, 0.17])], 1.2, false, input);
  check(!g.active, 'a stick resting off centre is not the pad being used (the mouse stays the device)');
  input.endFrame();
}

console.log('rumble');
{
  const calls: { strong: number; weak: number; duration: number }[] = [];
  const motor: RumbleLike = { playEffect: (_t, p) => { calls.push({ strong: p.strongMagnitude, weak: p.weakMagnitude, duration: p.duration }); return Promise.resolve('complete'); } };
  const r = new Rumble();
  check(!r.kick(KICKS.shot, 0), 'no motor (no pad, or a browser without rumble): silent');
  r.motor = motor;
  check(r.kick(KICKS.shot, 0) && calls.length === 1 && calls[0].strong === 0 && calls[0].weak > 0, 'a shot: a light buzz on the weak motor');
  check(r.kick(KICKS.hit(1), 10) && calls[1].strong > 0.9, 'a heavy hit: the strong motor, hard');
  check(!r.kick(KICKS.shot, 20), 'a shot does not cut a hit short');
  check(r.kick(KICKS.shot, 1000), 'once it has run out, the shots buzz again');
  check(KICKS.hit(0.1).strong < KICKS.hit(0.6).strong && KICKS.blast(0.2).strong < KICKS.blast(0.9).strong, 'hits by weight, explosions by how near');
  check(KICKS.shotBeat.weak > KICKS.shot.weak, 'a shot on the beat is felt a touch more');
  r.strength = 0.5;
  r.kick(KICKS.death, 5000);
  check(near(calls.at(-1)!.strong, 0.5), 'RUMBLE at 50%: half as strong');
  r.strength = 0;
  const n = calls.length;
  check(!r.kick(KICKS.death, 9000) && calls.length === n, 'RUMBLE off: nothing');
  r.strength = 1;
  r.motor = { playEffect: () => { throw new Error('no'); } };
  check(!r.kick(KICKS.death, 20000) && r.motor === null, 'a motor that refuses: dropped, silently');
  const pads = new PadReader();
  pads.poll([mk(rest, [], { vibrationActuator: motor })], 1, true, input);
  check(pads.current?.vibrationActuator === motor, 'the motor is the pad in hand\'s');
  input.endFrame();
}

console.log('pads coming and going');
{
  const pads = new PadReader();
  const a = (p: number[] = []): PadLike => mk(rest, p, { id: 'Xbox Wireless Controller', index: 0 });
  const b = (p: number[] = []): PadLike => mk(rest, p, { id: 'DualSense Wireless Controller (Vendor: 054c)', index: 1 });
  let f = pads.poll([a()], 2, true, input);
  check(f.plugged === 'Xbox Wireless Controller', 'a pad connects: a toast');
  f = pads.poll([a(), b()], 2.1, true, input);
  check(f.plugged !== null && pads.current?.index === 0, 'a second connects: a toast, the first still in hand');
  f = pads.poll([a(), b([B.RT])], 2.2, true, input);
  check(pads.current?.index === 1 && f.fire, 'pressed, the second pad takes over (and its press counts)');
  f = pads.poll([a([B.A]), b()], 2.3, true, input);
  check(pads.current?.index === 0, 'the first pressed again: back to it');
  f = pads.poll([a()], 2.4, true, input);
  check(f.unplugged !== null && f.unplugged.includes('DualSense') && pads.current?.index === 0, 'one pulled out: a toast (main.ts pauses if it was flying)');
  f = pads.poll([null], 2.5, true, input);
  check(f.unplugged !== null && !f.active && pads.current === null, 'the last pulled out: nothing read');
  input.endFrame();
}

console.log('drift and the dead zone');
{
  const pads = new PadReader();
  let steps = 0, stick = 0, active = 0;
  for (let i = 0; i < 300; i++) {
    const f = pads.poll([mk([0.12, -0.09, 0.08, 0.13])], 3 + i / 60, false, input);
    if (input.pressed('ArrowLeft') || input.pressed('ArrowUp') || input.pressed('ArrowRight') || input.pressed('ArrowDown')) steps++;
    if (f.active) active++;
    input.endFrame();
  }
  for (let i = 0; i < 60; i++) { const f = pads.poll([mk([0.12, -0.09, 0.08, 0.13])], 8 + i / 60, true, input); if (f.stick || f.aim) stick++; input.endFrame(); }
  check(steps === 0 && stick === 0 && active === 0, 'a worn stick drifting at rest neither scrolls a menu nor steers');
  const late = new PadReader();
  late.poll([mk(rest)], 1, true, input);
  for (let i = 0; i < 120; i++) late.poll([mk([0.13, 0, 0, 0])], 1 + i / 60, true, input);
  const f = late.poll([mk([0.13 + 0.15, 0, 0, 0])], 4, true, input);
  check(f.stick === null, 'drift that starts later is learned as the new rest (a still stick for a second and a half)');
  late.settings = { ...DEFAULT_PAD, dead: 0.35 };
  check(late.poll([mk([0.13 + 0.4, 0, 0, 0])], 5, true, input).stick !== null && late.poll([mk([0.13 + 0.33, 0, 0, 0])], 5.1, true, input).stick === null, 'DEAD ZONE raised: more of the stick is rest');
  check(near(curve(0.5, 1), 0.5) && curve(0.5, 0.5) < 0.5 && curve(0.5, 2) > 0.5, 'STICK RESPONSE: gentle below 1, quick above');
  input.endFrame();
}

console.log('pads without the standard mapping');
{
  // A pad reporting 12 buttons and 8 axes: triggers on axes 2 and 5 (rest -1 once touched), a d-pad on 6 and 7.
  const raw = (axes: number[], pressed: number[] = []): PadLike => ({ connected: true, mapping: '', id: 'Generic USB Joystick', axes, buttons: Array.from({ length: 12 }, (_, i) => ({ pressed: pressed.includes(i), value: pressed.includes(i) ? 1 : 0 })) });
  const pads = new PadReader();
  let f = pads.poll([raw([0, -1, -1, 0, 0, -1, 0, 0])], 1, true, input);
  check(!!f.stick && near(f.stick.y, -1), 'its left stick flies');
  f = pads.poll([raw([0, 0, -1, 0.9, 0, 1, 0, 0])], 1.1, true, input);
  check(!!f.aim && f.aim.x > 0.9, 'its right stick (axes 3, 4) aims');
  check(normalize(raw([0, 0, -1, 0, 0, 1, 0, 0]), undefined, [true, true]).btn[B.RT], 'its trigger on an axis is RT');
  input.endFrame();
  pads.poll([raw([0, 0, -1, 0, 0, -1, 0, 1])], 2, false, input);
  check(input.pressed('ArrowDown'), 'its d-pad on axes works the menus');
  input.endFrame();
  const few = new PadReader();
  f = few.poll([{ connected: true, axes: [0, 0], buttons: [{ pressed: true, value: 1 }, { pressed: false, value: 0 }] }], 1, false, input);
  check(input.pressed('Enter'), 'even a two-button pad chooses with its first button');
  input.endFrame();
}

console.log('swapped buttons');
{
  let b = bindSwap(DEFAULT_BINDS, 'fire', B.A);
  check(b.fire === B.A && b.use === B.RT, 'FIRE onto A: the prompt takes RT (a swap, every action keeps a button)');
  check(new Set(Object.values(b)).size === 8, 'eight actions, eight different buttons');
  const pads = new PadReader();
  pads.settings = { ...DEFAULT_PAD, binds: b };
  let f = pads.poll([mk(rest, [B.A])], 1, true, input);
  check(f.fire && !input.pressed('Enter'), 'A now fires');
  input.endFrame();
  f = pads.poll([mk(rest, [B.RT])], 1.1, true, input);
  check(!f.fire && input.pressed('Enter'), 'and RT is the prompt');
  input.endFrame();
  b = cleanBinds({ ...DEFAULT_BINDS, boost: B.RT });
  check(b.boost === DEFAULT_BINDS.boost, 'a saved map with two actions on one button falls back to the defaults');
  const saved = cleanPad({ dead: 9, sens: 0.1, flight: 'classic', rumble: 0.5, invert: true, binds: bindSwap(DEFAULT_BINDS, 'missile', B.Y) });
  check(saved.dead === 0.4 && saved.sens === 0.5 && saved.flight === 'classic' && saved.rumble === 0.5 && saved.invert && saved.binds.missile === B.Y, 'the saved CONTROLLER settings, checked and clamped');
}

console.log('flight: BACK, zoom, maneuvers');
{
  const pads = new PadReader();
  pads.poll([mk(rest, [B.BACK])], 1, true, input);
  let f = pads.poll([mk(rest, [B.BACK, B.UP])], 1.1, true, input);
  check(f.zoom === 1 && !input.pressed('KeyM'), 'BACK held, d-pad up: zoom in (not the map)');
  input.endFrame();
  f = pads.poll([mk(rest, [B.BACK, B.DOWN])], 1.2, true, input);
  check(f.zoom === -1 && !input.pressed('KeyJ'), 'BACK held, d-pad down: zoom out (not the journal)');
  input.endFrame();
  f = pads.poll([mk(rest)], 1.3, true, input);
  check(!f.backTap, 'letting BACK go after zooming: no press');
  pads.poll([mk(rest, [B.BACK])], 2, true, input);
  f = pads.poll([mk(rest)], 2.1, true, input);
  check(f.backTap, 'BACK alone: a press (the help; in a session the chat)');
  f = pads.poll([mk(rest, [B.UP])], 2.2, true, input);
  check(input.pressed('KeyM'), 'the d-pad up alone is still the map');
  input.endFrame();
  f = pads.poll([mk(rest, [B.RB])], 3, true, input);
  check(f.call?.kind === 'jink' && f.call.dir === 1, 'RB: a jink, one press');
  f = pads.poll([mk(rest, [B.L3])], 3.1, true, input);
  check(f.call?.kind === 'kick', 'L3: the reverse kick');
  input.endFrame();
}

console.log('flight sticks and aim assist');
{
  let c = classicStick(0, -1);
  check(near(c.steer, 0) && c.thrust === 1, 'classic: up is full throttle, no turn');
  c = classicStick(1, 0);
  check(c.steer === 1 && near(c.thrust, 0), 'classic: sideways turns (to starboard), throttle untouched');
  c = classicStick(0.7, -0.7);
  check(c.steer > 0.7 && c.thrust > 0.7, 'classic: turning and full throttle together (point to fly slows in a hard turn)');
  check(classicStick(0, 1).thrust < 0 && classicStick(0, 1).thrust >= -0.6, 'classic: pulled back, the brake');
  const foes = [{ x: 200, y: 100 }, { x: 100, y: 200 }];
  const a = assistCone(100, 100, Math.cos(0.12), Math.sin(0.12), foes, 0.2, 400);
  check(!!a && a.x === 200, 'aim assist: a hostile within the cone of the right stick takes the aim');
  check(assistCone(100, 100, Math.cos(0.6), Math.sin(0.6), foes, 0.2, 400) === null, 'outside the cone: the stick\'s own direction');
}

console.log('the on-screen keyboard');
{
  const pads = new PadReader(), osk = new Osk();
  osk.show('SESSION CODE');
  let t = 10;
  const step = (pressed: number[] = []): PadFrame => {
    const f = pads.poll([mk(rest, pressed)], (t += 0.05), 'osk', input);
    osk.update(f, input);
    return f;
  };
  step(); step([B.DOWN]); step();
  check(osk.current() === OSK_ROWS[2][0], `the d-pad moves over the keys (${osk.current()})`);
  for (let i = 0; i < 5; i++) { step([B.RIGHT]); step(); }
  check(osk.current() === 'H', 'to H');
  step([B.A]); step();
  check(input.typed === 'H' && !input.pressed('Enter'), 'A types the key, and presses nothing else');
  input.endFrame();
  step([B.Y]);
  check(input.typed === ' ', 'Y: a space');
  input.endFrame();
  step(); step([B.X]);
  check(input.pressed('Backspace'), 'X: rub out');
  input.endFrame();
  step(); step([B.START]);
  check(input.pressed('Enter'), 'START: done (Enter)');
  input.endFrame();
  step(); step([B.B]);
  check(input.pressed('Escape'), 'B: back (Esc)');
  input.endFrame();
  step(); step([B.UP]); step(); step([B.UP]); step(); step([B.UP]); step();
  check(osk.current() === 'SPACE' || osk.current() === 'DEL' || osk.current() === 'DONE', `up from the top row wraps to the wide keys (${osk.current()})`);
  step([B.A]); step();
  input.endFrame();
}

console.log('the pointer (whatever only a click reaches)');
{
  const pads = new PadReader(), ptr = new PadPointer();
  const rects = [{ x: 40, y: 40, w: 20, h: 10 }, { x: 140, y: 42, w: 20, h: 10 }, { x: 40, y: 140, w: 20, h: 10 }];
  let t = 20;
  const frame = (axes: number[], pressed: number[] = []): { f: PadFrame; click: boolean } => {
    pads.pointer = ptr.on;
    const f = pads.poll([mk(axes, pressed)], (t += 1 / 60), false, input);
    return { f, click: ptr.update(f, 1 / 60, 480, 270, rects) };
  };
  frame([0, 0, 1, 0]);
  check(ptr.on && ptr.x > 240, 'the right stick brings the pointer up and moves it');
  input.endFrame();
  ptr.x = 50; ptr.y = 45;
  frame(rest); frame(rest, [B.RIGHT]);
  check(ptr.x === 150 && ptr.y === 47 && !input.pressed('ArrowRight'), 'with it up, the d-pad hops to the next button that way (no arrow key)');
  input.endFrame();
  frame(rest);
  const c = frame(rest, [B.A]);
  check(c.click && !input.pressed('Enter'), 'A clicks where it is (not Enter)');
  input.endFrame();
  check(hop(50, 45, 2, rects)?.y === 140 && hop(50, 45, 0, rects) === null, 'hops go the way asked, or nowhere');
  frame(rest); frame([0, 0.9, 0, 0]);
  check(!ptr.on, 'the left stick (the menu\'s own steps) puts it away');
  input.endFrame();
}

console.log('the title by pad alone');
{
  const pads = new PadReader();
  let settings = { ...DEFAULT_PAD, binds: { ...DEFAULT_BINDS } };
  const opts = {
    difficulty: () => 1, difficultyLocked: () => false, sfx: () => 1, music: () => 1, musical: () => true, sharp: () => false, outlines: () => false,
    controls: () => 'AUTO', lefty: () => false, freeCam: () => false, dof: () => true, worldPulse: () => true, razzLook: () => 'm', razzTone: () => 0,
    pad: () => settings, padSet: (p: typeof settings) => { settings = p; }, padKind: () => 'ps',
  } as unknown as MenuOptions;
  const m = new GameMenu('title', opts);
  const view = m as unknown as { items(): { id: string; label: string; value?: string }[]; sel: number };
  let t = 30;
  const press = (b: number): void => {
    pads.poll([mk(rest, [b])], (t += 0.1), false, input);
    m.handle(input, -100, -100, false);
    input.endFrame();
    pads.poll([mk(rest)], (t += 0.1), false, input);
    m.handle(input, -100, -100, false);
    input.endFrame();
  };
  const goTo = (id: string): boolean => {
    for (let i = 0; i < 20 && view.items()[view.sel]?.id !== id; i++) press(B.DOWN);
    return view.items()[view.sel]?.id === id;
  };
  check(goTo('options'), 'the d-pad reaches OPTIONS');
  press(B.A);
  check(m.page === 'options' && goTo('opt:pad'), 'A opens it; CONTROLLER is there');
  press(B.A);
  check(m.page === 'pad', 'A opens CONTROLLER');
  press(B.RIGHT);
  check(settings.flight === 'point', 'the d-pad right steps FLIGHT STICK (AUTO > POINT TO FLY)');
  press(B.RB);
  check(settings.flight === 'classic', 'and RB too (CLASSIC)');
  goTo('padrumble'); press(B.LEFT);
  check(settings.rumble === 0.75, 'RUMBLE down a step');
  goTo('padinvert'); press(B.RIGHT);
  check(settings.invert, 'INVERT SIGHT on');
  goTo('opt:padmap'); press(B.A);
  check(m.page === 'padmap' && view.items()[0].value === 'R2', 'BUTTONS: the map in the pad\'s own names (a PlayStation pad: R2 fires)');
  press(B.RIGHT);
  check(settings.binds.fire !== B.RT && new Set(Object.values(settings.binds)).size === 8, 'FIRE moved to the next button, swapped with its owner');
  goTo('padreset'); press(B.A);
  check(settings.binds.fire === B.RT, 'RESET TO DEFAULTS');
  press(B.B); press(B.B);
  check(m.page === 'options', 'B backs out, page by page');
  press(B.B);
  check(m.page === 'main', 'to the title');
  goTo('mp'); press(B.A); goTo('join'); press(B.A);
  check(m.typingField() === 'code', 'MULTIPLAYER > JOIN: on the CODE field (main.ts brings up the on-screen keyboard)');
  const osk = new Osk();
  osk.show('SESSION CODE');
  const want = CODE_ALPHABET[0];
  for (let r = 0; r < OSK_ROWS.length; r++) { const c = OSK_ROWS[r].indexOf(want); if (c >= 0) { osk.row = r; osk.col = c; } }
  const f = pads.poll([mk(rest, [B.A])], (t += 0.1), 'osk', input);
  osk.update(f, input);
  m.handle(input, -100, -100, false);
  input.endFrame();
  pads.poll([mk(rest)], (t += 0.1), 'osk', input);
  check(view.items().find((q) => q.id === 'code')?.value?.startsWith(want) === true, `the keyboard types into the code (${want})`);
  input.endFrame();
}

console.log('multiplayer');
check(PROTOCOL === 24, 'the protocol is still 24 (nothing pad-only goes over the wire)');

if (failures) { console.error(`${failures} FAILED`); process.exit(1); }
console.log('OK: pads play the game, by their own buttons.');

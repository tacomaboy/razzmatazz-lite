/**
 * Review checks for the screen (docs/review-screen.md): the renderer, the views, cockpits, the HUD and
 * menus, input, touch, pads. One check per bug found in the review, each written to fail before its fix.
 *
 *   npx rolldown tools/review/screen.ts --file .gallery/rv-screen.mjs --platform node && node .gallery/rv-screen.mjs
 */
import '../gallery/common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { B, PadReader, type KeySink, type PadLike } from '../../src/core/gamepad';
import { TouchPad } from '../../src/core/touch';
import { cockpitsCached, drawCockpit, type CockpitView } from '../../src/ui/cockpit';
import { DEFAULT_PAD } from '../../src/core/gamepad';
import { Camera } from '../../src/render/camera';
import { drawBeam } from '../../src/render/particles';
import { GameMenu, type MenuOptions } from '../../src/ui/gameMenu';
import type { Input } from '../../src/core/input';

let failed = 0;
const check = (ok: boolean, what: string): void => {
  if (!ok) { failed++; console.log(`FAIL: ${what}`); } else console.log(`  ok  ${what}`);
};

// ---- pads ----------------------------------------------------------------------------------------
class Keys implements KeySink {
  taps: string[] = [];
  tapKey(code: string): void { this.taps.push(code); }
  holdKey(): void { /* not needed */ }
}
const pad = (axes: number[], held: number[] = []): PadLike => ({
  connected: true, id: 'Test pad', index: 0, mapping: 'standard', axes,
  buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: held.includes(i), value: held.includes(i) ? 1 : 0 })),
});
const REST = [0, 0, 0, 0];

{
  // The view button held in flight, a menu opened before its hold is up, and still held as flight comes back:
  // the hold belongs to the flight it began in, so no fighter wing launches on the way back.
  const r = new PadReader(), k = new Keys();
  r.poll([pad(REST)], 1, true, k);
  r.poll([pad(REST, [B.Y])], 1.05, true, k);
  r.poll([pad(REST, [B.Y])], 1.2, true, k);
  for (let t = 1.25; t < 2; t += 1 / 60) r.poll([pad(REST, [B.Y])], t, false, k);
  r.poll([pad(REST, [B.Y])], 2.1, true, k);
  r.poll([pad(REST, [B.Y])], 2.3, true, k);
  r.poll([pad(REST)], 2.4, true, k);
  check(!k.taps.includes('KeyL'), `the view button held through a menu does not launch the wing back in flight (${k.taps.join(' ') || 'no keys'})`);
  // (And the hold still works in flight alone.)
  const r2 = new PadReader(), k2 = new Keys();
  r2.poll([pad(REST)], 1, true, k2);
  for (let t = 1.05; t < 1.7; t += 1 / 60) r2.poll([pad(REST, [B.Y])], t, true, k2);
  check(k2.taps.includes('KeyL'), 'held in flight, the view button still launches the wing');
}

{
  // A stick's new rest is learned after a second and a half still, at any frame rate (not after 90 frames:
  // at 144 Hz that was 0.6 s, so a thumb holding a slight push steady lost it).
  const r = new PadReader(), k = new Keys();
  r.poll([pad(REST)], 1, true, k);
  for (let i = 1; i <= 100; i++) r.poll([pad([0.13, 0, 0, 0])], 1 + i / 144, true, k);
  const f = r.poll([pad([0.23, 0, 0, 0])], 1 + 101 / 144, true, k);
  check(f.stick !== null, 'at 144 Hz a push held steady for 0.7 s is not taken for the stick\'s rest');
  for (let i = 102; i <= 400; i++) r.poll([pad([0.13, 0, 0, 0])], 1 + i / 144, true, k);
  check(r.poll([pad([0.23, 0, 0, 0])], 1 + 401 / 144, true, k).stick === null, 'after 1.5 s still it is (drift learned as the rest)');
}

// ---- touch ---------------------------------------------------------------------------------------
{
  // Two fingers on one side pinch and twist; a phone's pointer ids need not rise in the order fingers land.
  for (const [a, b] of [[3, 7], [7, 3]]) {
    const t = new TouchPad();
    t.live = true;
    t.down(a, 40, 100, 0);
    t.down(b, 70, 100, 0.1);
    t.move(b, 71, 100, 0.15);
    const f = t.frame();
    check(f.rotate === 0, `a pinch with no twist turns the camera nothing (ids ${a} then ${b}: ${f.rotate})`);
  }
}

// ---- cockpits ------------------------------------------------------------------------------------
{
  // A window dragged wider is a new framebuffer size every frame: the painted interiors are not all kept.
  const view = (): CockpitView => ({
    race: 0, cls: 0, speed: 60, top: 100, hull: 40, hullMax: 45, shield: 20, shieldMax: 25, boost: 0.7, time: 1,
    target: null, blips: [], range: 3000, map: null, turn: 0, thrust: 0, roll: 0,
  });
  for (let w = 300; w < 316; w++) {
    const fb = new FrameBuffer();
    fb.resize(w, 180);
    drawCockpit(fb, view(), 1);
  }
  check(cockpitsCached() <= 8, `resizing the window does not keep every size's interior (${cockpitsCached()} kept)`);
}

// ---- beams ---------------------------------------------------------------------------------------
{
  // A thick shot's glow over open space: the sky is painted afterwards wherever the depth is still empty, so
  // the halo must not leave it empty (it showed only in front of a planet, gas or a hull).
  const fb = new FrameBuffer();
  fb.resize(64, 64);
  fb.beginFrame();
  fb.color.fill(0);
  const cam = new Camera();
  cam.update(64, 64);
  const GLOW = 0xff00ff00, CORE = 0xffffffff;
  drawBeam(fb, cam, -20, 0, 0, 20, 0, 0, CORE, GLOW, true);
  let halo = 0, open = 0;
  for (let i = 0; i < fb.color.length; i++) if (fb.color[i] === GLOW) { halo++; if (fb.depth[i] === Infinity) open++; }
  check(halo > 0 && open === 0, `a thick beam's halo over open space is kept from the sky (${open} of ${halo} pixels left open)`);
}

// ---- the session lobby ---------------------------------------------------------------------------
{
  // Hosting: while the session opens LAUNCH and SHARE are held; Enter must not land on CLOSE SESSION.
  const opts = {
    difficulty: () => 1, difficultyLocked: () => false, sfx: () => 1, music: () => 1, musical: () => true, sharp: () => false, outlines: () => false,
    controls: () => 'AUTO', lefty: () => false, freeCam: () => false, dof: () => true, worldPulse: () => true, razzLook: () => 'm', razzTone: () => 0,
    pad: () => DEFAULT_PAD, padSet: () => undefined, padKind: () => 'xbox',
  } as unknown as MenuOptions;
  const m = new GameMenu('title', opts);
  m.lobby = { role: 'host', code: 'ABCDE', pilots: ['HOST'], status: 'OPENING THE SESSION...', busy: true };
  m.showLobby();
  const keys = new Set<string>();
  const input = {
    typed: '', pressed: (c: string) => keys.has(c), down: () => false, released: () => false, unpress: (c: string) => { keys.delete(c); },
    mousePressed: () => false, mouseDown: () => false, mouseReleased: () => false, wheel: 0,
  } as unknown as Input;
  m.handle(input, -100, -100, false);
  keys.add('Enter');
  const a = m.handle(input, -100, -100, false);
  keys.clear();
  check(a?.type !== 'leave', `Enter while the session opens does not close it (${a?.type ?? 'nothing'})`);
  m.lobby.busy = false;
  m.handle(input, -100, -100, false);
  keys.add('Enter');
  const b = m.handle(input, -100, -100, false);
  check(b?.type !== 'leave' && b !== null, `once open, Enter launches (${b?.type ?? 'nothing'})`);
}

if (failed) { console.log(`${failed} checks failed`); process.exit(1); }
console.log('OK: the screen review checks hold (pads, touch, cockpits, the lobby).');

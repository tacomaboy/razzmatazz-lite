/**
 * The flight's juice (game/juice.ts, core/vibrate.ts): the screen shake is off unless asked for and moves nothing
 * but the picture; a kill holds the picture, never the world; a capital shot to zero burns for a few seconds and
 * then goes up, the kill and the bounty the shooter's; an enemy pilot's shout is rate-limited and never goes over
 * a story contact; the phone buzzes only with the option on.
 *
 *   npm run test:juice
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { ROLE_PIRATE, World, type Controls, type Pilot, type Ship } from '../../src/game/world';
import { HITSTOP_MS, Juice, SHAKE_PX, SHOUT_GAP, Shake, Shouts, storyBusy } from '../../src/game/juice';
import { PIRATE_SHOUTS, RACE_SHOUTS, type ShoutKind } from '../../src/game/shoutLines';
import { RACES } from '../../src/game/races';
import { Buzz, BUZZES } from '../../src/core/vibrate';
import { loadPrefs } from '../../src/core/controls';
import { sound, type SfxName } from '../../src/audio/sound';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); } };

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
type Hidden = { damage(s: Ship, dmg: number, x: number, y: number, z: number, attacker: Ship | null, pen?: number, gunner?: Pilot | null): void; placeShip(s: Ship, x: number, y: number, heading: number): Ship; raidTimer: number; distressTimer: number; trafficTimer: number };
const hid = (w: World): Hidden => w as unknown as Hidden;
const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
function run(w: World, n: number): void {
  for (let i = 0; i < n; i++) {
    for (const p of w.pilots) if (!p.auto) w.control(p, IDLE);
    w.update(1 / 60);
  }
}
function talk(w: World): void {
  const s = w.story;
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
    if (s.choosing) w.chooseReply(0);
  }
}
/** The sounds the world makes for the pilot's own ears. */
const heard: SfxName[] = [];
sound.watch = (name) => { heard.push(name); };

console.log('Screen shake:');
{
  store.clear();
  check(loadPrefs().shake === undefined, 'a fresh install has no shake saved: OFF');
  store.set('razz.controls', JSON.stringify({ controls: 'auto', lefty: false, dof: true }));
  check(loadPrefs().shake !== true, 'an existing save (made before the option) loads with it OFF');
  store.set('razz.controls', JSON.stringify({ controls: 'auto', lefty: false, shake: true }));
  check(loadPrefs().shake === true, 'a saved ON comes back ON');
  store.set('razz.controls', JSON.stringify({ controls: 'auto', lefty: false, vibrate: false }));
  check(loadPrefs().vibrate === false, 'a saved VIBRATION OFF comes back OFF');
  store.clear();
  check(loadPrefs().vibrate !== false, 'VIBRATION is on unless turned off');
  const sh = new Shake();
  check(sh.on === false, 'a new Shake is off');
  sh.add(1); sh.update(1 / 60, 0.3);
  check(sh.trauma === 0 && sh.x === 0 && sh.y === 0, 'off: a hit, a blast, a launch add nothing and the view never moves');
  sh.on = true;
  sh.add(1);
  let worst = 0;
  for (let i = 0; i < 90; i++) { sh.update(1 / 60, i / 60); worst = Math.max(worst, Math.abs(sh.x), Math.abs(sh.y)); }
  check(worst > 0 && worst <= SHAKE_PX, `on: it shakes, by a few pixels at most (${worst}px of ${SHAKE_PX})`);
  check(sh.trauma === 0 && sh.x === 0 && sh.y === 0, 'and settles in about half a second');
  sh.add(1); sh.on = false; sh.update(1 / 60, 1);
  check(sh.trauma === 0 && sh.x === 0 && sh.y === 0, 'turned off mid-shake, it stops at once');
}

console.log('Hit-stop:');
const w = new World(models, stacks);
talk(w);
hid(w).raidTimer = 1e9; hid(w).distressTimer = 1e9; hid(w).trafficTimer = 1e9;
for (const s of w.ships) if (s.role >= ROLE_PIRATE && !s.pilot) s.alive = false;
const me = w.host;
me.ship.x = 8000; me.ship.y = 8000;
const put = (s: Ship, dx: number, dy = 0): Ship => { hid(w).placeShip(s, me.ship.x + dx, me.ship.y + dy, 0); s.vx = s.vy = 0; return s; };
const keepWell = (): void => { me.ship.hull = me.ship.hullMax; me.ship.shield = me.ship.shieldMax; };
const juice = new Juice();
// (What main.ts does with the sounds of her own kills.)
let clock = 1000;
sound.watch = (name) => {
  heard.push(name);
  if (name === 'killConfirm' || name === 'killBig') juice.kill(clock, name === 'killBig');
};
{
  const f = put(w.makeShip(0, 0, ROLE_PIRATE), 400);
  heard.length = 0;
  const t0 = w.time;
  hid(w).damage(f, 1e6, f.x, f.y, 0, me.ship);
  check(!f.alive, 'a fighter shot down goes up at once');
  check(heard.includes('killConfirm'), 'the kill confirm cue plays for her own kill (a sound of its own, not the credits chime)');
  check(juice.flash === 1, 'and the sight flashes');
  check(juice.stop.held(clock + 10) && !juice.stop.held(clock + HITSTOP_MS + 1), `the picture is held for ${HITSTOP_MS} ms, no longer`);
  check(HITSTOP_MS >= 50 && HITSTOP_MS <= 70, 'a hold of about 50-70 ms');
  run(w, 6);
  check(Math.abs(w.time - t0 - 6 / 60) < 1e-6, 'the world went on stepping while the picture was held (no pause)');
  keepWell();
}
{
  const j2 = new Juice();
  j2.kill(5000, true);
  check(j2.flash === 1 && !j2.stop.held(5001), 'a capital\'s kill flashes the sight but is not held');
  // The tick: her shot landing on an enemy, not on herself.
  const f = put(w.makeShip(0, 0, ROLE_PIRATE), 400);
  heard.length = 0;
  hid(w).damage(f, 2, f.x, f.y, 0, me.ship);
  check(heard.includes('hitTick'), 'her shot landing on an enemy ticks');
  heard.length = 0;
  hid(w).damage(me.ship, 2, me.ship.x, me.ship.y, 0, f);
  check(!heard.includes('hitTick'), 'being hit does not');
  f.alive = false; keepWell();
}

console.log('A capital shot to zero:');
{
  const cap = put(w.makeShip(0, 6, ROLE_PIRATE), 900);
  check(cap.length >= 120, `a cruiser is a capital (${cap.length} long)`);
  const credits = me.credits, kills = me.kills;
  const tagged: string[] = [];
  const onKill = w.story.onKill.bind(w.story);
  w.story.onKill = (tag: string, how: string) => { tagged.push(`${tag}:${how}`); return onKill(tag, how); };
  cap.tag = 'juicetest';
  heard.length = 0;
  hid(w).damage(cap, 1e7, cap.x, cap.y, 0, me.ship);
  check(cap.alive && cap.hull <= 0, 'her hull is at zero but she does not explode at once');
  check(cap.overloadT >= 3 && cap.overloadT <= 4, `she burns for a few seconds (${cap.overloadT.toFixed(2)} s)`);
  check(me.kills === kills && me.credits === credits && !heard.includes('killBig'), 'the kill is not paid out yet');
  check(cap.target === null, 'she hunts no one while she burns');
  hid(w).damage(cap, 1e7, cap.x, cap.y, 0, me.ship);
  const left = cap.overloadT;
  check(cap.alive && left <= 4 && left >= 3, 'more shots do not restart her countdown');
  let fires = 0;
  for (let i = 0; i < 60; i++) { run(w, 1); fires += w.booms.length; }
  check(cap.alive && cap.overloadT < left - 0.9 && fires > 0, `the countdown runs and fires break out along her hull (${fires} frames' worth)`);
  const bolts = w.bolts.filter((b) => b.owner === cap).length;
  check(bolts === 0, 'she is silent while she dies');
  run(w, 60 * 4);
  check(!cap.alive, 'then she goes up');
  check(me.kills === kills + 1 && me.credits >= credits + 30 + 6 * 25, `the shooter has the kill and the bounty (+${me.credits - credits} CR)`);
  check(heard.includes('killBig'), 'and the capital kill cue');
  check(tagged.includes('juicetest:destroyed'), 'a story ship\'s kill still completes its objective when she goes');
  w.story.onKill = onKill;
  keepWell();
}
{
  // A guest's mirror hears of it as it does of a boarding overload.
  const cap = put(w.makeShip(0, 6, ROLE_PIRATE), 900);
  w.mirrorOverload(cap, true);
  check(cap.overloadT >= 0, 'a mirror is told the reactor is going');
  w.mirrorOverload(cap, false);
  check(cap.overloadT < 0, 'and that it is not');
  cap.alive = false;
}

console.log('Enemy shouts:');
{
  // (The lines.)
  let bad = 0, n = 0;
  const kinds: ShoutKind[] = ['engage', 'hurt', 'dying', 'bighit'];
  for (const bank of [...RACE_SHOUTS, PIRATE_SHOUTS]) for (const k of kinds) {
    if (bank[k].length < 3) bad++;
    for (const l of bank[k]) { n++; if (l !== l.toUpperCase() || l.length > 40 || /[^A-Z0-9 .,!?':-]/.test(l)) bad++; }
  }
  check(RACE_SHOUTS.length === RACES.length && bad === 0, `every race and the raiders have upper-case lines of every kind (${n} lines)`);
  const s = new Shouts();
  const f = put(w.makeShip(0, 0, ROLE_PIRATE), 300);
  check(s.offer('engage', f, 10000, false) && s.get(10000, false) !== null, 'a shout goes up when the panel is free');
  check(s.get(10000 + 2300 + 1, false) === null, 'and comes down after about two seconds');
  check(!s.offer('hurt', f, 10000 + SHOUT_GAP - 1, false), 'not another within the gap');
  check(s.offer('hurt', f, 10000 + SHOUT_GAP, false), 'one again once the gap has passed');
  check(SHOUT_GAP >= 6000 && SHOUT_GAP <= 8000, 'a gap of about 6-8 s');
  const up = s.shown;
  check(!s.offer('dying', f, 100000, true) && s.shown === up, 'never while a story contact speaks: it is dropped');
  s.offer('engage', f, 200000, false);
  check(s.get(200100, true) === null && s.get(200200, false) === null, 'and one already up gives way when the story starts');
  f.alive = false;
}
{
  // The scan, against the real story's panel: a fresh world opens on a story line.
  const w2 = new World(models, stacks);
  hid(w2).raidTimer = 1e9; hid(w2).distressTimer = 1e9; hid(w2).trafficTimer = 1e9;
  for (const s of w2.ships) if (s.role >= ROLE_PIRATE && !s.pilot) s.alive = false;
  const p = w2.host.ship;
  p.x = 8000; p.y = 8000;
  const hunter = w2.makeShip(0, 0, ROLE_PIRATE);
  hid(w2).placeShip(hunter, 8400, 8000, 0);
  hunter.target = p;
  const j = new Juice();
  const busy = storyBusy(w2);
  j.scan(w2, p, 50000);
  if (busy) check(j.shouts.cur === null && j.shouts.shown === 0, 'with the opening comm on the panel, a hostile picking her out says nothing');
  else console.log('  (the opening is not on the panel: the story-busy scan is covered by the Shouts checks above)');
  talk(w2);
  check(!storyBusy(w2), 'the story\'s words are done');
  hunter.target = null;
  j.scan(w2, p, 60000);
  hunter.target = p;
  j.scan(w2, p, 60100);
  check(j.shouts.shown === 1 && j.shouts.cur !== null && j.shouts.cur.kind === 'engage', 'a hostile picking her out shouts');
  check(j.shouts.cur !== null && j.shouts.cur.name === 'RAIDER', 'a raider is a RAIDER');
  const before = j.shouts.shown;
  hunter.hull = hunter.hullMax * 0.1; hunter.hitT = 0;
  j.scan(w2, p, 60200);
  check(j.shouts.shown === before, 'a second line right behind it is held back (rate limit)');
  j.scan(w2, p, 60200 + SHOUT_GAP);
  check(j.shouts.shown === before, 'a state that has been and gone is not said late');
}

console.log('Phone vibration:');
{
  const calls: (number | number[])[] = [];
  let visible = true;
  const buzz = new Buzz({ vibrate: (p) => { calls.push(p); return true; } }, () => visible);
  buzz.touch = true;
  check(!buzz.pulse(BUZZES.kill, 0) && calls.length === 0, 'before the player has touched the page: no buzz');
  buzz.arm();
  check(buzz.pulse(BUZZES.kill, 0) && calls.length === 1, 'after a touch: a buzz');
  buzz.on = false;
  check(!buzz.pulse(BUZZES.hit(1), 1000) && calls.length === 1, 'with the option off: none');
  buzz.on = true; visible = false;
  check(!buzz.pulse(BUZZES.hit(1), 2000) && calls.length === 1, 'with the page hidden: none');
  visible = true; buzz.touch = false;
  check(!buzz.pulse(BUZZES.hit(1), 3000) && calls.length === 1, 'not touch play (a pad or a keyboard): none');
  buzz.touch = true;
  check(buzz.pulse(BUZZES.hit(1), 4000) && calls.length === 2, 'back on: it buzzes');
  check(!buzz.pulse(BUZZES.missile, 4010), 'a short one does not cut a longer one off');
  check(BUZZES.hit(0) < BUZZES.hit(1) && BUZZES.hit(1) <= 80 && BUZZES.missile <= 30, 'every buzz is short, a heavy hit longer than a light one');
  const none = new Buzz({}, () => true); none.touch = true; none.arm();
  check(!none.pulse(30, 0) && none.played === 0, 'where the browser has no vibrate (iOS): quietly nothing');
  const off = new Buzz(null, () => true); off.touch = true; off.arm();
  check(!off.pulse(30, 0), 'and with no navigator at all');
}

console.log(failures === 0 ? 'OK' : `${failures} FAILED`);
process.exit(failures === 0 ? 0 : 1);

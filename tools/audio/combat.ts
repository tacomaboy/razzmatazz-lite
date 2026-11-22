/**
 * Render a stretch of combat to a WAV, with the game's own music and sound engines on the offline
 * Web Audio in offline.ts: the combat song, and over it a scripted fight asked for the way the world
 * asks (each shot a frame ahead, at its grid line's time). Ten bars:
 *   0-1  the music alone;
 *   2-3  a fighter's nose lasers held on the hi-hats, a missile;
 *   4-5  its nose cannon on the beat, raiders answering on the hats, shield hits;
 *   6-7  a destroyer: beam turrets and cannons on the half beat, launchers every other beat, a raider blows up;
 *   8-9  all of it, the boost, a hull hit and a big explosion.
 *
 *   npm run render:musical -- musical|plain|music [out.wav]
 */
import { readFileSync, mkdirSync } from 'node:fs';
import { OfflineCtx, readWav, writeWav } from './offline';
import { lookAhead, music } from '../../src/audio/music';
import { sfx, sound } from '../../src/audio/sound';

// The same fight every time: a seeded Math.random (the engines draw on it only once they play).
let seed = 7;
Math.random = (): number => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
// The music's scheduler is driven by hand here, not by a timer.
const g = globalThis as unknown as Record<string, unknown>;
g.window = globalThis;
g.setInterval = (): number => 0;
// Timers run on the audio clock, as they would beside a browser playing in real time.
const timers: { at: number; fn: () => void }[] = [];
g.setTimeout = (fn: () => void, ms = 0): number => { timers.push({ at: ctx.currentTime + ms / 1000, fn }); return 0; };

/** musical / plain: the fight with MUSICAL WEAPONS on / off; music: the song alone; guns-*: the fight alone (for levels). */
const arg = process.argv[2] ?? 'musical', alone = arg.startsWith('guns-');
const mode = (alone ? arg.slice(5) : arg) as 'musical' | 'plain' | 'music';
const out = process.argv[3] ?? `gallery/musical/combat_${arg}.wav`;

type Opts = Parameters<typeof sfx>[1];
type Name = Parameters<typeof sfx>[0];

const RATE = 44100, ctx = new OfflineCtx(RATE);
const ac = ctx as unknown as AudioContext;
sound.open(ac);
(sound as unknown as { tuned: boolean }).tuned = mode === 'musical';
const man = JSON.parse(readFileSync('public/sfx/manifest.json', 'utf8')) as Record<string, { files: string[]; loop: boolean }>;
for (const [name, m] of Object.entries(man)) if (!m.loop) sound.addTakes(name, m.files.map((f) => readWav(`public/sfx/${f}`) as unknown as AudioBuffer));
music.start(ac, sound.output!, 'combat');
if (alone) music.volume(-1);
ctx.pin();
sound.listener(0, 0, 1, 0);

// ---- the script: every shot on its grid line, as the world would ask for it ----------------------
interface Ev { t: number; name: Name; o: Opts; grid: boolean }
const evs: Ev[] = [];
const line = (L: number): number => music.timeOfBeat(L / 4);
const hat = (L: number): number => music.hatNear(line(L)) ?? line(L);
const shot = (L: number, name: Name, o: Opts, onHat = true): void => { evs.push({ t: 0, name, o: { ...o }, grid: true, L, onHat } as Ev & { L: number; onHat: boolean }); };
const now = (t: number, name: Name, o: Opts): void => { evs.push({ t, name, o, grid: false }); };
const raiders: [number, number][] = [[320, 520], [-420, 300]];
if (mode !== 'music') for (let L = 32; L < 160; L++) {
  const bar = Math.floor(L / 16), s = L % 16;
  // A fighter's nose lasers, every other sixteenth while the trigger is held (let go for a beat in bar 3).
  if (bar >= 2 && bar < 4 && s % 2 === 0 && !(bar === 3 && s >= 8 && s < 12)) shot(L, 'laser', { x: 0, y: 0, size: 20 });
  if (bar === 3 && s === 12) shot(L, 'missile', { x: 0, y: 0, size: 20 });
  // Its nose cannon on every beat.
  if (bar >= 4 && bar < 6 && s % 4 === 0) shot(L, 'cannon', { x: 0, y: 0, size: 120 });
  // Raiders on the hats, now and then; their hits on the fighter fall where the bolts land.
  if (bar >= 4 && (L * 7) % 5 === 0) { const [x, y] = raiders[L % 2]; shot(L, 'laser', { x, y, size: 20 }); }
  if (bar >= 4 && bar < 6 && s === 6) now(line(L) + 0.31, 'shieldHit', { x: 0, y: 0, size: 20 });
  // The destroyer: beams and cannons on every half beat, launchers every other beat.
  if (bar >= 6 && s % 2 === 0) {
    shot(L, 'laser', { x: 30, y: 10, size: 300, beam: true }, false);
    shot(L, 'cannon', { x: -30, y: 10, size: 300 }, false);
  }
  if (bar >= 6 && s % 8 === 0) shot(L, 'missile', { x: 0, y: -20, size: 300 }, false);
}
if (mode !== 'music') {
  now(line(7 * 16 + 6) + 0.05, 'explode', { x: 320, y: 520, size: 40 });
  shot(8 * 16, 'boost', {}, false);
  now(line(8 * 16 + 9) + 0.12, 'hullHit', { x: 0, y: 0, size: 300 });
  now(line(9 * 16) + 0.03, 'explode', { x: -420, y: 300, size: 140 });
}

// ---- play it out, a frame at a time ----------------------------------------------------------------
const end = music.timeOfBeat(10 * 4) + 1.5, frame = 1 / 60;
const fired = new Set<Ev>();
let most = 0;
for (let t = 0; t < end; t += frame) {
  ctx.currentTime = t;
  for (let i = 0; i < timers.length;) if (timers[i].at <= t) timers.splice(i, 1)[0].fn(); else i++;
  (music as unknown as { schedule(): void }).schedule();
  const reach = t + lookAhead(frame);
  for (const e of evs as (Ev & { L?: number; onHat?: boolean })[]) {
    if (fired.has(e)) continue;
    if (e.grid) {
      const at = e.onHat ? hat(e.L!) : line(e.L!);
      if (line(e.L!) > reach) continue;
      fired.add(e);
      sfx(e.name, { ...e.o, at });
    } else if (e.t <= t) { fired.add(e); sfx(e.name, e.o); }
  }
  ctx.renderUntil(t + frame);
  most = Math.max(most, (sound as unknown as { voices: number }).voices);
}
mkdirSync('gallery/musical', { recursive: true });
// (4 dB of headroom for the file, the same for every render: the music's own compressor lets its kicks
// through a little over full scale, which a browser clips.)
const trim = 10 ** (-4 / 20);
writeWav(out, ctx.left.map((v) => v * trim), ctx.right.map((v) => v * trim), RATE);
let pk = 0;
for (const v of ctx.left) pk = Math.max(pk, Math.abs(v));
console.log(`${out}: ${(ctx.left.length / RATE).toFixed(1)} s, peak ${pk.toFixed(2)}, ${sound.dropped} sounds dropped in the pile-up (at most ${most} voices counted)`);
process.exit(0);

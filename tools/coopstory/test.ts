/**
 * The story in co-op (docs/coop-story.md): the host's campaign, played by the party, in MemoryNet sessions with a
 * host and two guests (a third joins mid-call):
 *   - a NEW session opens at Mara's call; the same call (contact, line, replies), objective and journal on every
 *     machine; ENTER from any pilot moves it on, once per line;
 *   - votes: each pilot's mark and the clock on every screen, the majority, the host's tie-break, the timer, a
 *     pilot who never picks;
 *   - the ready check: NOT YET by the majority; everyone READY; the host's READY and the timeout;
 *   - every pilot paid (a beat's pay, a contact's advance), standing per pilot, a costly reply on the host's purse;
 *   - story spawns scaled to the party (tail, enforcers, hauler, Ashgrave) and the party's extra fighters;
 *   - the retry only when the whole party is down at once (a pilot shot down alone respawns and rejoins);
 *   - each trigger met by the party: talk, station (a guest arriving; a guest docked), planet, pirates and boss (a
 *     guest's kill), escort (a guest's convoy with Mara), hive (a guest carrying the recorder out), the Spindle (a
 *     guest's shot through the Bellows);
 *   - interludes: the party's goals and CONTINUE THE STORY by vote;
 *   - a guest joining mid-beat and mid-call; a session save loaded resumes the story (mid-beat, and in an
 *     interlude); a guest's own single-player save untouched;
 *   - single player and the sandbox session as before.
 *
 *   npx rolldown tools/coopstory/test.ts --file .gallery/coopstory.mjs --platform node && node .gallery/coopstory.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { MARA_TO, PARTY_HULL, PARTY_TAG, World, type Controls, type Pilot, type Ship } from '../../src/game/world';
import { BEAT, storyPay } from '../../src/game/story';
import { READY_WAIT, VOTE_SECONDS } from '../../src/game/coopStory';
import { journalEntries } from '../../src/game/quests';
import { readSave, saveWorld, type SessionSave } from '../../src/game/save';
import type { StoredPilot } from '../../src/game/keep';
import { C_FIGHTER, R_HELIOS } from '../../src/game/races';
import { SURFACES, TRENCH_SURFACE, surfaceIndexOf } from '../../src/world/surface';
import { TRENCH_X, TR_RUN, TR_WON, VENT_R, WELL_Y } from '../../src/game/trench';
import { MemoryNet } from '../../src/net/memory';
import { GuestSession, HostSession } from '../../src/net/session';
import { BEAT_MS, PROTOCOL } from '../../src/net/protocol';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
{
  let s = 4242;
  Math.random = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}
// A browser's storage, for the guest's own single-player save.
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
};

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
const note = (msg: string): void => console.log(`      ${msg}`);
/* eslint-disable @typescript-eslint/no-explicit-any */

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
const DT = 1 / 60;
const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
const dist = (a: { x: number; y: number }, b: { x: number; y: number }): number => Math.hypot(a.x - b.x, a.y - b.y);
const put = (s: Ship, x: number, y: number): void => { s.x = x; s.y = y; s.vx = s.vy = 0; s.angVel = 0; };
const kill = (w: World, s: Ship, by: Ship | null): void => { (w as any).kill(s, by); };
const noHull = (flags: Iterable<string>): string => [...flags].filter((f) => !f.startsWith('hull:')).sort().join(',');
const save0 = (id: string, flags: string[] = [], log: string[] = []) => ({ id, flags, timer: -1, log, complete: false, ending: '' });

// ---- the rig: a host World and its HostSession, guests' mirror Worlds, one network, true time -----------

let T = 0;
interface G { name: string; w: World; s: GuestSession; fly: Partial<Controls>; keep: StoredPilot | null }
interface Rig {
  hw: World; host: HostSession; guests: G[]; keepHulls: boolean;
  join(name: string): G;
  run(sec: number, until?: () => boolean, each?: () => void): number;
  pilot(g: G): Pilot;
}
function quiet(w: World): void {
  const h = w as any;
  h.raidTimer = h.distressTimer = h.trafficTimer = 1e9;
  w.bugs.ambient = false;
}
/** Nobody but the party: every other ship gone. */
function calm(w: World): void {
  for (const s of w.ships) if (!s.pilot) s.alive = false;
}
function rig(code: string, save?: SessionSave): Rig {
  const net = new MemoryNet({ latency: 40, jitter: 15, loss: 0.03 });
  const hw = new World(models, stacks, { multiplayer: true, story: true });
  if (save) hw.loadSession(save);
  else hw.chooseStarter(hw.host, R_HELIOS, C_FIGHTER);
  hw.npcSpecials = false;
  hw.host.name = save?.hostName ?? 'HOSTESS';
  hw.beatClock = () => (T + 5000) / BEAT_MS;
  if (hw.host.docked || hw.host.berthed) hw.undock(hw.host);
  quiet(hw);
  const host = new HostSession(hw, net.host(code), { now: () => T + 5000, epoch: () => 0, hulls: [{ race: R_HELIOS, cls: C_FIGHTER }] });
  const r: Rig = {
    hw, host, guests: [], keepHulls: true,
    join(name) {
      const w = new World(models, stacks, { mirror: true });
      const clock = 777 + r.guests.length * 1111;
      const g: G = { name, w, fly: {}, keep: null, s: null as unknown as GuestSession };
      g.s = new GuestSession(w, net.join(), { name, hull: 0, now: () => T + clock, kept: null, key: '', onKeep: (s) => { g.keep = s; } });
      w.beatClock = () => { const b = g.s.hostBeatAt(T + clock); return Number.isFinite(b) ? b : null; };
      r.guests.push(g);
      return g;
    },
    run(sec, until, each) {
      let n = 0;
      for (; n < Math.round(sec * 60); n++) {
        for (let k = 0; k < 4; k++) { T += (DT * 1000) / 4; net.pump(T); }
        quiet(hw);
        each?.();
        hw.beginFrame();
        host.before();
        hw.control(hw.host, IDLE);
        if (r.keepHulls) for (const s of hw.ships) if (s.alive && (s.pilot || s.tag === 'vip')) { s.hull = s.hullMax; s.shield = s.shieldMax; }
        hw.update(DT / 2);
        hw.update(DT / 2);
        host.after(DT);
        for (const g of r.guests) {
          if (g.s.state === 'ended') continue;
          g.w.beginFrame();
          g.s.before();
          g.s.control({ ...IDLE, ...g.fly }, DT);
          g.w.update(DT / 2);
          g.w.update(DT / 2);
        }
        if (until?.()) { n++; break; }
      }
      return n / 60;
    },
    pilot: (g) => hw.pilots.find((q) => q.name === g.name)!,
  };
  return r;
}

/** The host presses ENTER through the channel until replies are up or it closes. */
function talk(r: Rig): void {
  const st = r.hw.story;
  for (let i = 0; i < 120 && st.talking && !st.choosing; i++) r.hw.storyNext(r.hw.host);
}
/** A pilot picks the reply that reads `text` on their own screen (null: the host). */
function vote(r: Rig, who: G | null, text: string): void {
  const w = who ? who.w : r.hw, me = who ? who.w.local : r.hw.host;
  const i = w.story.choices.findIndex((c) => c.text === text);
  if (i < 0) { check(false, `${who?.name ?? 'the host'} has "${text}" to pick (has ${w.story.choices.map((c) => c.text).join(' | ')})`); return; }
  w.storyPick(me, i);
}
/** Everyone picks the same reply (the first, or `text`), and the count is taken. */
function allVote(r: Rig, text = ''): void {
  r.run(0.5);
  const t = text || r.hw.story.choices[0]?.text || '';
  vote(r, null, t);
  for (const g of r.guests) if (g.s.state !== 'ended') vote(r, g, t);
  r.run(0.6, () => !r.hw.story.choosing);
}
/** Play a beat's call through: its lines, everyone's reply (`text` or the first), the answer; stops at a READY prompt. */
function through(r: Rig, text = ''): void {
  talk(r);
  if (r.hw.story.choosing && !r.hw.story.readyCheck) { allVote(r, text); talk(r); }
  r.run(0.5);
}
/** Every guest's screen shows the host's call as it is now. */
function sameCall(r: Rig, what: string): void {
  const h = r.hw.story;
  const bad = r.guests.filter((g) => {
    if (g.s.state === 'ended') return false;
    const s = g.w.story;
    return !(s.mirror && s.active && s.id === h.id && s.line === h.line && s.text === h.text && s.speaker === h.speaker
      && s.choosing === h.choosing && s.choices.map((c) => c.text).join('|') === h.choices.map((c) => c.text).join('|')
      && !!s.interlude === !!h.interlude && (s.current?.objective ?? '') === (h.current?.objective ?? ''));
  });
  check(bad.length === 0, `${what}${bad.length ? ` (differs on ${bad.map((g) => g.name).join(', ')}: "${bad[0].w.story.text}" line ${bad[0].w.story.line} vs "${h.text}" line ${h.line})` : ''}`);
}
const credits = (ps: Pilot[]): number[] => ps.map((q) => q.credits);
/** The extra fighters a party of these hulls is sent (World.partyExtra: one per pilot beyond the strongest, two for a warship). */
const extraFor = (ps: Pilot[]): number => { const k = ps.map((q) => (q.combatRating >= 2.5 ? 2 : 1)); return k.reduce((a, b) => a + b, 0) - Math.max(...k); };
/** A single-player world at a beat (to compare a story ship against). */
function solo(id: string, flags: string[], diff: number): World {
  const w = new World(models, stacks);
  w.npcSpecials = false;
  w.difficulty = diff;
  w.story.resume(save0(id, flags));
  if (w.host.docked || w.host.berthed) w.undock(w.host);
  calm(w);
  return w;
}
const tagged = (w: World, tag: string): Ship[] => w.ships.filter((s) => s.alive && s.tag === tag);

// ---- 0. Single player and the sandbox, as before ---------------------------------------------------------
console.log('Single player and the sandbox, as before:');
{
  const sp = new World(models, stacks);
  check(sp.coop === null && !sp.coopStory && sp.storyParty().length === 1 && sp.storyScale === 1 && sp.storyWire() === null && !sp.story.mirror,
    'single player: no party vote, Razz alone, nothing scaled, nothing on a wire');
  const sb = new World(models, stacks, { multiplayer: true });
  check(!sb.story.active && sb.coop === null && sb.storyWire() === null, 'a session world without the story (the tests\' sandbox) has none');
  check(PROTOCOL === 27, `PROTOCOL is ${PROTOCOL} (27: the story in a session)`);
}

// The guest's machine has a single-player game of its own (chapter 3), saved.
const mine = solo('reyes', ['deacon_trust', 'warm'], 1);
mine.story.log.push('REMINDED DEACON OF THE KORREX RUN.');
check(saveWorld('1', mine), "the guest's machine has its own single-player save (CH 3)");
const mineBefore = JSON.stringify(readSave('1')?.story);

// ---- 1. A new session: Mara's call, the same on every machine -------------------------------------------------
console.log('A new session opens at the first beat; the same call everywhere:');
const r = rig('STORYA');
const hw = r.hw;
check(hw.coopStory && hw.story.active && !!hw.coop && hw.story.id === 'call' && hw.story.talking && hw.story.line === 0,
  "a NEW session skips the opening: the story begins at Mara's call, on the channel");
check(noHull(hw.story.flags) === '' && hw.story.log.length === 0, 'with defaults: no flags from the attorney\'s call, an empty record');
check([1, 2, 3, 4].every((i) => hw.unlocked(i)), 'every jump route is open, as in every session');
const ada = r.join('ADA'), ben = r.join('BEN');
r.run(1.5);
r.host.launch();
r.run(2);
const H = hw.host, A = r.pilot(ada), B = r.pilot(ben);
check(!!A && !!B && ada.s.state === 'playing' && ben.s.state === 'playing', 'two guests are in');
for (const q of [A, B]) if (q.docked || q.berthed) hw.undock(q);
calm(hw);
const kh = hw.stations.find((s) => s.def.name === 'KESTREL HAVEN')!;
const home = { x: kh.x + 2600, y: kh.y + 400 };
const gather = (): void => { put(H.ship, home.x, home.y); put(A.ship, home.x + 300, home.y); put(B.ship, home.x, home.y + 300); };
gather();
r.run(1);
sameCall(r, "every machine shows Mara's call: the same contact (portrait), the same line, the same objective");
check(journalEntries(ada.w, ada.w.local)[0].title === journalEntries(hw, H)[0].title && journalEntries(ben.w, ben.w.local)[0].group === 'STORY',
  `and the same journal STORY entry (${journalEntries(hw, H)[0].title})`);
{
  const l0 = hw.story.line;
  ada.w.storyNext(ada.w.local);
  check(hw.story.line === l0 && ada.w.story.chars >= ada.w.story.text.length, "a guest's first ENTER finishes the line on their own screen");
  ada.w.storyNext(ada.w.local);
  ben.w.storyNext(ben.w.local);
  ben.w.storyNext(ben.w.local);
  r.run(0.6);
  check(hw.story.line === l0 + 1, `ENTER from two guests on the same line moves the call on once (line ${l0} -> ${hw.story.line})`);
  r.run(0.3);
  sameCall(r, 'and everyone is on the next line');
}

// ---- 2. Votes --------------------------------------------------------------------------------------------
console.log('Replies by party vote:');
talk(r);
r.run(0.6);
sameCall(r, `the replies are on every screen (${hw.story.choices.map((c) => c.text).join(' | ')})`);
{
  const opts = hw.story.choices.map((c) => c.text);
  vote(r, null, opts[0]);
  vote(r, ada, opts[1]);
  r.run(0.6);
  const cv = ben.w.story.coop;
  check(hw.story.choosing, 'not counted while a pilot has still to pick and the clock runs');
  check(!!cv && cv.party === 3 && cv.votes.length === 2 && cv.votes.some((v) => v[0] === H.id && v[1] === 0) && cv.votes.some((v) => v[0] === A.id && v[1] === 1),
    "every screen has each pilot's mark on the reply they picked (BEN sees the host's and ADA's)");
  check(!!cv && cv.left > VOTE_SECONDS - 2 && cv.left <= VOTE_SECONDS, `and the clock, started by the first pick (${cv?.left} s left of ${VOTE_SECONDS})`);
  const c0 = credits([H, A, B]);
  vote(r, ben, opts[1]);
  r.run(0.6);
  check(hw.story.replying && hw.story.said === opts[1] && ada.w.story.said === opts[1] && ben.w.story.said === opts[1],
    `everyone picked: the majority's reply is said (${opts[1]}), on every screen`);
  talk(r);
  r.run(0.5);
  const pay = storyPay(BEAT.call);
  const got = credits([H, A, B]).map((c, i) => c - c0[i]);
  check(hw.story.flags.has('call:ok') && got.every((d) => d === pay), `the call is done and every pilot is paid its ${pay} CR (${got.join(', ')})`);
}
{
  // Deacon's meeting: a tie, the clock, a pilot who never picks.
  check(hw.story.id === 'deacon_meet' && hw.story.choosing, 'the next beat\'s replies are up (TRADINGPOST ALPHA)');
  r.run(0.5);
  vote(r, ada, 'WHY WOULD DEACON HELP ME?');
  r.run(3);
  vote(r, null, 'ANY ADVICE?');
  r.run(0.5);
  check(hw.story.choosing && (ben.w.story.coop?.left ?? -1) > 0, `one each and BEN silent: it waits for the clock (${ben.w.story.coop?.left} s on BEN's screen)`);
  const t = r.run(VOTE_SECONDS, () => !hw.story.choosing);
  const took = 3.5 + t;
  check(hw.story.said === 'ANY ADVICE?' && took > VOTE_SECONDS - 1 && took < VOTE_SECONDS + 1,
    `a tie, counted when the clock ran out ${took.toFixed(1)} s after the first pick: the host's pick (BEN, who never picked, did not count)`);
  talk(r);
}

// ---- 3. Triggers: a station (a guest arrives) ---------------------------------------------------------------
console.log('A station beat met by a guest:');
{
  const tpa = hw.stations.find((s) => s.def.name === 'TRADINGPOST ALPHA')!;
  r.run(1);
  check(hw.story.id === 'deacon_meet' && !hw.story.talking && hw.story.flags.has('call:ok') && !hw.story.flags.has('deacon_meet:ok'), 'the party is far from TRADINGPOST ALPHA: not yet');
  const c0 = credits([H, A, B]);
  r.run(2, () => hw.story.flags.has('deacon_meet:ok'), () => put(B.ship, tpa.x + tpa.dockRange + 60, tpa.y));
  check(hw.story.flags.has('deacon_meet:ok'), 'BEN (a guest) reaches the station: the beat is met for the party, the host far off');
  const got = credits([H, A, B]).map((c, i) => c - c0[i]);
  check(got.every((d) => d === storyPay(BEAT.deacon_meet)), `every pilot is paid (${got.join(', ')})`);
}

// ---- 4. An interlude: the party's goals, CONTINUE by vote ------------------------------------------------------
console.log('An interlude, for the party:');
let ilSave: SessionSave | null = null;
{
  gather();
  r.run(0.8);
  check(!!hw.story.interlude && !!ada.w.story.interlude && ada.w.story.speaker === hw.story.speaker, `the interlude on every machine (${hw.story.speaker} says why there is time)`);
  talk(r);
  r.run(0.5);
  const earnOf = (w: World) => w.story.goals.find((g) => g.progress.includes('/600'));
  check(!!earnOf(hw) && earnOf(ben.w)?.progress === earnOf(hw)?.progress && ben.w.story.goals.length === hw.story.goals.length,
    `the goals read the same on every screen (${hw.story.goals.map((g) => `${g.text} ${g.progress}`).join('; ')})`);
  A.credits += 400;
  r.run(1);
  check(earnOf(hw)?.progress === '400/600' && earnOf(ada.w)?.progress === '400/600', `a guest's earnings count for the party (${earnOf(ada.w)?.progress} on ADA's screen)`);
  ilSave = JSON.parse(JSON.stringify(hw.sessionState())) as SessionSave;
  r.keepHulls = false;
  B.ship.hull = Math.round(B.ship.hullMax / 2);
  const kitHurt = hw.storyKit().repaired;
  B.ship.hull = B.ship.hullMax;
  check(!kitHurt && hw.storyKit().repaired, 'hull at 100% reads every pilot\'s hull (BEN\'s half hull keeps it from being met)');
  r.keepHulls = true;
  // CONTINUE THE STORY: BEN alone is not enough; with ADA it is a majority.
  check(ben.w.storyContinue(ben.w.local), "BEN asks to CONTINUE THE STORY from the journal");
  r.run(0.6);
  check(!hw.story.talking && hw.story.coop?.cont.length === 1 && ada.w.story.coop?.cont.includes(B.id) === true, 'one of three: the call waits (every screen shows 1/3 ASKED)');
  ada.w.storyContinue(ada.w.local);
  r.run(0.6);
  check(hw.story.talking && !!hw.story.interlude, 'ADA asks too: two of three, the contact calls');
  talk(r);
  r.run(0.5);
  check(hw.story.id === 'deacon_price' && !hw.story.interlude && hw.story.choosing, "and the next chapter begins (DEACON'S PRICE)");
}

// ---- 5. Rewards: a contact's advance for everyone; a costly reply on the host's purse; standing per pilot --------
console.log('Rewards:');
{
  const c0 = credits([H, A, B]);
  allVote(r, "WHAT'S IN IT FOR ME?");
  const got = credits([H, A, B]).map((c, i) => c - c0[i]);
  check(got.every((d) => d === 300), `Deacon's advance (300 CR) is paid to every pilot (${got.join(', ')})`);
  talk(r);
  r.run(0.3);
  const got2 = credits([H, A, B]).map((c, i) => c - c0[i] - 300);
  check(got2.every((d) => d === storyPay(BEAT.deacon_price)), `and the beat's pay too (${got2.join(', ')})`);
  calm(hw);
  // Reyes: a bribe is offered only when the host can pay it (the guests' purses do not count).
  H.credits = 100;
  A.credits = B.credits = 5000;
  hw.story.resume(save0('reyes', ['deacon_trust']));
  r.run(0.4);
  talk(r);
  r.run(0.6);
  const bribe = 'I CAN MAKE IT WORTH YOUR WHILE.';
  check(hw.story.choosing && !hw.story.choices.some((c) => c.text === bribe) && !ada.w.story.choices.some((c) => c.text === bribe),
    'the host has 100 CR: the 500 CR bribe is not offered (though the guests have 5000)');
  H.credits = 2000;
  hw.story.resume(save0('reyes', ['deacon_trust']));
  r.run(0.4);
  talk(r);
  r.run(0.6);
  check(ada.w.story.choices.some((c) => c.text === bribe), 'with 2000 CR it is offered on every screen');
  const c1 = credits([H, A, B]), s1 = [H, A, B].map((q) => q.standing[R_HELIOS]);
  allVote(r, bribe);
  const paid = credits([H, A, B]).map((c, i) => c - c1[i]), st = [H, A, B].map((q, i) => q.standing[R_HELIOS] - s1[i]);
  check(paid[0] === -500 && paid[1] === 0 && paid[2] === 0, `the host pays it (the story is the host's): ${paid.join(', ')}`);
  check(st.every((d) => d === -3), `and every pilot's Hegemony standing moves (${st.join(', ')})`);
  talk(r);
}

// ---- 6. A fight: the tail, scaled; extra fighters; a guest's kill; the clock on every screen ---------------------
console.log('The tail, for a party of three:');
{
  calm(hw);
  gather();
  hw.story.resume(save0('tail', ['deacon_trust']));
  r.run(0.4);
  through(r, 'CONSIDER IT DONE.');
  r.run(0.5);
  const tail = tagged(hw, 'tail')[0];
  const sp = solo('tail', ['deacon_trust'], hw.difficulty);
  sp.spawnStoryShips('tail');
  const one = tagged(sp, 'tail')[0];
  const k = 1 + PARTY_HULL * 2;
  check(!!tail && !!one && Math.abs(tail.hullMax - one.hullMax * k) <= 1 && Math.abs(tail.shieldMax - one.shieldMax * k) <= 1,
    `the shadow has ${k}x a lone pilot's hull and shield (${tail?.hullMax}/${tail?.shieldMax} against ${one?.hullMax}/${one?.shieldMax})`);
  const extra = tagged(hw, PARTY_TAG), want = extraFor([H, A, B]);
  check(extra.length === want && extra.every((s) => s.target === A.ship || s.target === B.ship), `and ${want} more fighters come with it, for the guests (${extra.length})`);
  r.run(1.5);
  check(tagged(ada.w, 'tail').length === 1 && tagged(ben.w, PARTY_TAG).length === want, "the guests' screens know the story's ships (their tags came with the channel)");
  check(hw.story.timer > 0 && Math.abs(ada.w.story.timer - hw.story.timer) <= 1.01, `the beat's clock is on every screen (${Math.ceil(hw.story.timer)} s)`);
  check(ada.w.objectivePos()?.label === hw.objectivePos()?.label, `the gold marker points the same way (${hw.objectivePos()?.label ?? 'none'})`);
  const c0 = credits([H, A, B]);
  kill(hw, tail, A.ship);
  r.run(0.5);
  check(hw.story.flags.has('tail:ok'), "ADA's kill wins the fight for the party");
  const got = credits([H, A, B]).map((c, i) => c - c0[i]), pay = storyPay(BEAT.tail);
  check(got[0] === pay && got[2] === pay && got[1] >= pay, `every pilot is paid the beat's ${pay} CR (${got.join(', ')}: ADA's own kill bounty on top)`);
  r.run(2);
  check(tagged(hw, PARTY_TAG).length === 0, "the party's extra fighters withdraw with the fight");
}

// ---- 7. Triggers: a station by docking, a planet ------------------------------------------------------------------
console.log('Arrivals: a guest docked at the station; a guest at the planet:');
{
  check(hw.story.id === 'manifest_lead', 'the trail leads to OUTPOST KORREX');
  talk(r);
  if (hw.story.choosing) { allVote(r); talk(r); }
  r.run(0.5);
  const korrex = hw.stations.find((s) => s.def.name === 'OUTPOST KORREX')!;
  check(!hw.story.flags.has('manifest_lead:ok'), 'not yet');
  hw.dock(A, korrex);
  r.run(1, () => hw.story.flags.has('manifest_lead:ok'));
  check(hw.story.flags.has('manifest_lead:ok'), 'ADA docks at OUTPOST KORREX: the party is there');
  hw.undock(A);
  calm(hw);
  hw.story.resume(save0('graxis_run', ['deacon_trust', 'reyes_honest']));
  r.run(0.4);
  through(r, 'ON MY WAY.');
  const gx = hw.sector.planets.find((p) => p.name === 'GRAXIS')!;
  r.run(1);
  check(hw.story.id === 'graxis_run' && hw.story.timer > 0, 'the race to GRAXIS is on');
  r.run(2, () => hw.story.id !== 'graxis_run', () => put(B.ship, gx.x + gx.r + 250, gx.y));
  check(hw.story.flags.has('graxis_run:ok'), "BEN reaches GRAXIS's approach first: the race is the party's");
}

// ---- 8. The ready check, scaling, and the party's retry: Halvarn's enforcers --------------------------------
console.log('A decisive fight: the ready check, the enforcers for three, the party retry:');
{
  calm(hw);
  gather();
  hw.story.resume(save0('hunted', ['deacon_trust', 'reyes_honest', 'graxis_run:ok']));
  r.run(0.4);
  through(r, 'SEND MORE.');
  sameCall(r, 'the READY prompt is on every machine');
  check(hw.story.readyCheck && ada.w.story.readyCheck, 'and it is a ready check');
  // NOT YET by the majority (the host said READY).
  vote(r, null, 'READY.');
  vote(r, ada, 'NOT YET.');
  r.run(0.4);
  vote(r, ben, 'NOT YET.');
  r.run(0.6, () => !hw.story.choosing);
  check(hw.story.said === 'NOT YET.', 'NOT YET from two of three (the host READY): not yet');
  talk(r);
  r.run(1);
  check(hw.story.waiting && !hw.story.talking && tagged(hw, 'enforcer').length === 0, 'the fight waits; nothing comes');
  check(ada.w.story.waiting && journalEntries(ben.w, ben.w.local)[0].status === 'DECISIVE', 'every screen shows the beat DECISIVE and who waits');
  // A guest's ENTER in flight hails; everyone READY starts it at once.
  ben.w.storyHail(ben.w.local);
  r.run(0.6);
  check(hw.story.talking, "BEN's ENTER in flight hails the contact: the question comes again");
  talk(r);
  r.run(0.5);
  vote(r, null, 'READY.');
  vote(r, ada, 'READY.');
  vote(r, ben, 'READY.');
  r.run(0.6, () => !hw.story.choosing);
  check(hw.story.said === 'READY.', 'everyone READY: at once');
  talk(r);
  r.run(0.8);
  check(hw.story.ready && hw.story.fighting && tagged(hw, 'enforcer').length > 0, `the fight starts (${tagged(hw, 'enforcer').length} enforcers)`);
  const sp = solo('hunted', [], hw.difficulty);
  sp.spawnStoryShips('enforcers');
  const one = tagged(sp, 'enforcer')[0], k = 1 + PARTY_HULL * 2;
  check(!!one && tagged(hw, 'enforcer').every((s) => s.cls !== one.cls || Math.abs(s.hullMax - one.hullMax * k) <= 1),
    `each enforcer has ${k}x a lone pilot's (${tagged(hw, 'enforcer').map((s) => s.hullMax).join(', ')} against ${one?.hullMax})`);
  check(tagged(hw, PARTY_TAG).length === extraFor([H, A, B]), `and ${extraFor([H, A, B])} extra fighters ride with the wave`);
  // One pilot down: the fight goes on; they come back.
  kill(hw, A.ship, null);
  r.run(0.5);
  check(hw.story.retries === 0 && hw.story.fighting, 'ADA shot down alone: the fight goes on');
  r.run(4.5);
  check(A.ship.alive && hw.story.fighting, 'and ADA respawns and rejoins it');
  kill(hw, H.ship, null);
  r.run(0.5);
  check(hw.story.retries === 0 && hw.story.fighting, 'the host shot down alone: the fight goes on');
  r.run(4.5);
  // The whole party down at once: a retry.
  kill(hw, H.ship, null);
  kill(hw, A.ship, null);
  kill(hw, B.ship, null);
  r.run(0.5);
  check(hw.story.retries === 1 && hw.story.waiting && !hw.story.fighting && hw.story.id === 'hunted', 'all three down at once: the fight is lost and retried (the beat waits again)');
  r.run(1);
  check(tagged(hw, 'enforcer').length === 0 && tagged(hw, PARTY_TAG).length === 0, 'the enforcers and the extra fighters withdraw');
  const back = r.run(14, () => hw.story.talking);
  check(hw.story.talking && [H, A, B].every((q) => q.ship.alive), `the party back in flight, the contact asks again (${back.toFixed(1)} s)`);
  talk(r);
  r.run(0.5);
  // The host READY, the others silent: the host goes after READY_WAIT.
  vote(r, null, 'READY.');
  r.run(READY_WAIT - 2);
  const hr = ada.w.story.coop?.hostReady ?? -1;
  check(hw.story.choosing && hr > 0 && hr <= 3, `the host READY alone: everyone sees the countdown (${hr} s on ADA's screen)`);
  const t = r.run(4, () => !hw.story.choosing);
  check(hw.story.said === 'READY.', `${READY_WAIT} s after the host's READY, the fight starts without the rest (${(READY_WAIT - 2 + t).toFixed(1)} s)`);
  talk(r);
  r.run(0.5);
  check(hw.story.fighting && tagged(hw, 'enforcer').length > 0, 'the enforcers are back');
  // The guests finish them.
  r.run(40, () => hw.story.id !== 'hunted', () => { for (const s of tagged(hw, 'enforcer')) kill(hw, s, B.ship); });
  check(hw.story.flags.has('hunted:ok'), "the guests' kills win it: NO CLEAN EXIT done");
}

// ---- 9. Mara's run: a guest's convoy -------------------------------------------------------------------------
console.log("Mara's run, by a guest's convoy:");
{
  calm(hw);
  gather();
  check(hw.story.id === 'mara_run', "on to Mara's run");
  through(r, 'ON MY WAY.');
  r.run(0.5);
  const vip = tagged(hw, 'vip')[0];
  check(!!vip && vip.holding, 'her LANTERN holds off KESTREL HAVEN until one of the party is with her');
  if (vip) {
    vip.ambushes = 9; // (no interceptors on this one: the drive and the trigger alone)
    put(H.ship, vip.x + 6000, vip.y + 6000);
    put(B.ship, vip.x - 6000, vip.y + 6000);
    put(A.ship, vip.x + 400, vip.y);
    A.fuel = A.fuelMax;
    A.warpCool = 0;
    r.run(2.5);
    check(!vip.holding, 'ADA (a guest) comes alongside, the host far off: she is under way');
    const gt = ada.w.warpTargets(ada.w.local)[0];
    check(gt?.label === `CONVOY TO ${MARA_TO}` && ada.w.warpFuel(ada.w.local, gt) === 0, `ADA's own nav menu offers ${gt?.label}, no fuel`);
    const c0 = credits([H, A, B]);
    if (gt) ada.w.startWarp(ada.w.local, gt);
    r.run(3, () => A.warp.phase > 0);
    check(A.warp.convoy === vip, "the host takes ADA's warp as a convoy jump with Mara");
    r.run(40, () => A.warp.phase === 0);
    r.run(0.2);
    check(dist(vip, A.ship) < A.ship.half + vip.half + 500 || hw.story.flags.has('mara_run:ok'), 'she arrives beside ADA');
    r.run(60, () => hw.story.flags.has('mara_run:ok') || hw.story.flags.has('mara_run:fail'));
    check(hw.story.flags.has('mara_run:ok'), "she makes port: RUNNING LIGHTS is the party's");
    const got = credits([H, A, B]).map((c, i) => c - c0[i]);
    check(got.every((d) => d === storyPay(BEAT.mara_run)), `every pilot is paid (${got.join(', ')})`);
  }
}

// ---- 10. Scaling: the hauler and the Ashgrave; a boss kill by a guest -----------------------------------------
console.log('The hauler and the Ashgrave for three; the boss:');
{
  calm(hw);
  gather();
  hw.story.resume(save0('cache_lost', ['deacon_trust']));
  hw.spawnStoryShips('hauler');
  const sp = solo('cache_lost', ['deacon_trust'], hw.difficulty);
  sp.spawnStoryShips('hauler');
  const h3 = tagged(hw, 'hauler')[0], h1 = tagged(sp, 'hauler')[0], k = 1 + PARTY_HULL * 2;
  check(!!h3 && !!h1 && Math.abs(h3.hullMax - h1.hullMax * k) <= 1, `the hauler: ${h3?.hullMax} against ${h1?.hullMax}`);
  calm(hw);
  const fl = ['deacon_trust', 'trench_run:ok'];
  hw.story.resume(save0('ashgrave', fl));
  r.run(0.4);
  through(r, 'THIS ENDS NOW.');
  check(hw.story.readyCheck, 'the Ashgrave waits for READY');
  allVote(r, 'READY.');
  talk(r);
  r.run(1);
  const boss = tagged(hw, 'boss')[0];
  const sb = solo('ashgrave', fl, hw.difficulty);
  sb.spawnStoryShips('boss');
  const b1 = tagged(sb, 'boss')[0];
  check(!!boss && !!b1 && Math.abs(boss.hullMax - b1.hullMax * k) <= 1 && Math.abs(boss.shieldMax - b1.shieldMax * k) <= 1,
    `the Ashgrave: ${boss?.hullMax}/${boss?.shieldMax} against ${b1?.hullMax}/${b1?.shieldMax}`);
  check(!!boss && boss.shield === 0, "and the Bellows' window still has her shields out");
  if (boss) kill(hw, boss, B.ship);
  r.run(0.5);
  check(hw.story.flags.has('ashgrave:ok'), "BEN's kill brings her down: ASHGRAVE done");
}

// ---- 11. The Spindle: the party in the Seam, a guest's shot ---------------------------------------------------------
console.log('The Spindle: the Seam for the party:');
{
  calm(hw);
  gather();
  hw.story.resume(save0('trench_run', ['warm']));
  r.run(0.4);
  through(r, 'ON MY WAY.');
  check(!hw.spindleWanted(), 'before READY the Spindle takes nobody');
  allVote(r, 'READY.');
  talk(r);
  r.run(0.3);
  check(hw.spindleWanted(), 'READY: the Spindle takes the party');
  hw.practiceTrench();
  r.run(2);
  check(!hw.trench.practice && hw.trench.phase === TR_RUN && ada.w.sectorIndex === TRENCH_SURFACE && ben.w.sectorIndex === TRENCH_SURFACE,
    "the party is down in the Seam together, on the story's run");
  const shoot = (s: Ship): void => {
    hw.bolts.push({ x: TRENCH_X, y: WELL_Y - VENT_R - 2, z: 0, vx: 0, vy: 600, vz: 0, life: 1, dmg: 10, pen: 0, thick: false, len: 0.02, owner: s, core: 0, glow: 0, missile: null, target: null, k: 0 } as any);
  };
  r.run(12, () => hw.trench.phase !== TR_RUN, () => { if (hw.trench.open && hw.trench.phase === TR_RUN) shoot(A.ship); });
  check(hw.trench.phase === TR_WON && hw.trench.hitBy === A, `a guest's shot through the open Bellows (${hw.trench.hitBy?.name ?? 'nobody'})`);
  r.run(0.5);
  check(hw.story.flags.has('trench_run:ok'), 'settles the Seam for the party');
  r.run(14, () => hw.sectorIndex === 0 && hw.descent.phase === 0);
  check(hw.sectorIndex === 0, 'and the party is thrown clear together');
}

// ---- 12. The hive: a guest carries Corwin's recorder out ---------------------------------------------------------
console.log("The hive: a guest brings the recorder out:");
{
  const LUMEN = surfaceIndexOf(2, 'LUMEN SHARD'), site = SURFACES.find((d) => d.planet === 'LUMEN SHARD')!.hive!;
  hw.loadSector(LUMEN, false);
  calm(hw);
  // (Over the clearing, clear of the storm wall: holding into it takes the party up.)
  put(H.ship, site.x + 700, site.y + 300);
  put(A.ship, site.x + 800, site.y - 300);
  put(B.ship, site.x + 900, site.y);
  r.run(2);
  calm(hw);
  check(ada.w.sectorIndex === LUMEN && ben.w.sectorIndex === LUMEN, 'the party is on LUMEN SHARD');
  hw.story.resume(save0('hive_cave', ['deacon_trust', 'hive_descent:ok']));
  r.run(0.4);
  through(r);
  r.run(0.5, undefined, () => put(B.ship, site.x + 120, site.y));
  B.hivePrompt = true;
  hw.beginHive(B);
  r.run(5, () => B.boarding !== null);
  const bd = B.boarding as any;
  check(!!bd && bd.hive, 'BEN lands at the mouth and goes in');
  if (bd) {
    const av = bd.avatar(B.id);
    if (av) av.tally.item = true;
    if (bd.item) bd.item.taken = true;
    if (!av) bd.result.item = true;
    hw.endBoarding(B);
  }
  r.run(0.6);
  check(hw.story.flags.has('recorder') && hw.story.flags.has('hive_cave:ok'), "BEN carries Corwin's recorder out: WHAT CORWIN LEFT is met for the party");
  r.run(1);
  check(ada.w.story.flags.has('recorder') && ada.w.story.log.join('|') === hw.story.log.join('|'), "and every guest's journal has it");
  hw.loadSector(0, false);
  calm(hw);
  r.run(2);
  gather();
}

// ---- 13. A guest joining mid-beat and mid-call ---------------------------------------------------------------------
console.log('A guest joining mid-call:');
let cy: G | null = null;
{
  calm(hw);
  hw.story.resume(save0('offer', ['deacon_trust', 'reyes_honest'], ['BURNED THE TAIL BEFORE IT REPORTED IN.', 'TOLD COMMANDER REYES THE TRUTH.']));
  r.run(0.4);
  hw.storyNext(H);
  hw.storyNext(H);
  r.run(0.3);
  check(hw.story.line === 1, 'the call is on its second line');
  cy = r.join('CY');
  r.run(3, () => cy!.s.state === 'playing' && cy!.w.story.active);
  r.run(0.6);
  const C = r.pilot(cy);
  check(!!C && cy.w.story.id === 'offer' && cy.w.story.line === hw.story.line && cy.w.story.text === hw.story.text, `CY joins mid-call and hears the rest of it (line ${cy.w.story.line}: "${cy.w.story.text.slice(0, 40)}...")`);
  check(cy.w.story.log.join('|') === hw.story.log.join('|') && journalEntries(cy.w, cy.w.local)[0].lines.some((l) => l.startsWith('SO FAR:')),
    "with the journal's record so far");
  talk(r);
  r.run(0.5);
  const [first, second] = hw.story.choices.map((c) => c.text);
  vote(r, null, first);
  r.run(0.6);
  check(cy.w.story.choosing && cy.w.story.coop?.party === 4 && cy.w.story.coop.votes.some((v) => v[0] === H.id), "the replies, the host's mark and a party of four on CY's screen");
  vote(r, ada, first);
  vote(r, ben, first);
  r.run(0.6);
  check(hw.story.choosing, 'three of four have picked: it waits for CY (or the clock)');
  vote(r, cy, second);
  r.run(0.6, () => !hw.story.choosing);
  check(!hw.story.choosing && hw.story.said === first, `CY's pick counts: four picked, the majority's reply is said (${first})`);
}

// ---- 14. Saves: the guest's own; the host's session, loaded ------------------------------------------------------
console.log('Saves:');
{
  check(JSON.stringify(readSave('1')?.story) === mineBefore, "the guest's own single-player save is untouched");
  check(!saveWorld('1', ada.w) && !saveWorld('auto', ada.w) && JSON.stringify(readSave('1')?.story) === mineBefore, "a guest's copy of the host's story can never be saved over it");
  check(!!ada.keep && !('story' in (ada.keep as any)) && !('story' in (ada.keep.pilot as any)), "what a guest's machine keeps of the session is its pilot, never the story");
  // A session saved mid-beat, loaded: the story picks up from the beat's start, for everyone.
  hw.story.resume(save0('long_trail', ['deacon_trust', 'reyes_honest', 'long_game'], ['THE LONG GAME.']));
  r.run(0.5);
  const save = JSON.parse(JSON.stringify(hw.sessionState())) as SessionSave;
  const r2 = rig('STORYB', save);
  check(r2.hw.story.id === 'long_trail' && noHull(r2.hw.story.flags) === noHull(hw.story.flags) && r2.hw.story.log.join('|') === hw.story.log.join('|') && r2.hw.story.talking,
    'a session save loaded: the host has the story where it was (the beat replays its call)');
  const eve = r2.join('EVE');
  r2.run(1.5);
  r2.host.launch();
  r2.run(2);
  sameCall(r2, "and a guest joining the loaded session hears it");
  // A session saved in an interlude: it goes on where it was, the party's earnings kept.
  const r3 = rig('STORYC', ilSave!);
  r3.run(0.5);
  const e3 = r3.hw.story.goals.find((g) => g.progress.includes('/600'));
  check(!!r3.hw.story.interlude && r3.hw.story.id === 'deacon_price' && e3?.progress === '400/600', `an interlude's session save resumes the interlude (${e3?.progress})`);
  void eve;
}

console.log(failures ? `${failures} FAILED` : 'OK');
if (failures) process.exitCode = 1;

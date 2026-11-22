/**
 * A session against a guest (or host) that does not play fair: the checks from the security review
 * of the multiplayer code (findings 2 to 6), headless.
 *
 * - A benched pilot is had back only with the key the host gave it: someone else who types the name
 *   gets a fresh pilot as NAME 2; the key survives the session's save; a pilot from a save before keys
 *   goes to whoever joins first, who is given one. A copy offered from the future is held to now, on
 *   the host and on the guest's machine.
 * - A link drops a message too long to be the game's, a send that throws or a peer that stops reading
 *   ends the link (not the host's frame), a long batch goes in parts.
 * - The host's rates: normal play (controls every frame of a 240 Hz display, pings, requests, chat)
 *   never meets them; a flood is dropped, and a guest who keeps it up is disconnected.
 * - A link that never says hello is closed; an offer whose channels never open is given up (and the
 *   peer connection closed), a few at a time; a full session answers none.
 * - A guest holds a host's lines, names and numbers to sane sizes.
 *
 *   npm run test:guard
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, LABEL_MAX, type Controls } from '../../src/game/world';
import { readPilot, writePilot, type StoredPilot } from '../../src/game/keep';
import { MemoryNet } from '../../src/net/memory';
import { MAX_BUFFERED, MAX_MESSAGE, RtcLink, hostRtc, type Host, type Link } from '../../src/net/transport';
import type { Signal } from '../../src/net/signal';
import { BATCH_SPLIT, FLOOD_MS, GuestSession, HostSession } from '../../src/net/session';
import { MAX_PILOTS, PROTOCOL } from '../../src/net/protocol';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: unknown }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); }, removeItem: (k: string) => { store.delete(k); },
  key: (i: number) => [...store.keys()][i] ?? null, get length() { return store.size; },
};

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };
const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
const IDLE: Controls = { steer: 0, thrust: 0, boost: false, fire: false, missile: false, aimX: 0, aimY: 0, aimValid: false };
const HULLS = [{ race: 0, cls: 1 }, { race: 6, cls: 0 }];
const DT = 1 / 60;

// ---- the rig: one host, guests over an in-memory network ------------------------------------------

let T = 0;
let net = new MemoryNet({ latency: 30, jitter: 10, loss: 0 });
let hostWorld = new World(models, stacks, { multiplayer: true });
let host = new HostSession(hostWorld, net.host('GUARDS'), { now: () => T, epoch: () => 0, hulls: HULLS });
interface G { name: string; world: World; session: GuestSession; link: Link; keep: StoredPilot | null; key: string; ended: string | null }
const guests: G[] = [];
function addGuest(name: string, key = '', kept: StoredPilot | null = null): G {
  const world = new World(models, stacks, { mirror: true });
  const link = net.join();
  const g: G = { name, world, link, keep: null, key: '', ended: null, session: null as unknown as GuestSession };
  g.session = new GuestSession(world, link, { name, hull: 0, now: () => T, kept, key, onKeep: (s, k) => { g.keep = s; g.key = k; } });
  g.session.onEnd = (why) => { g.ended = why; };
  guests.push(g);
  return g;
}
function frame(): void {
  for (let k = 0; k < 4; k++) { T += (DT * 1000) / 4; net.pump(T); }
  hostWorld.beginFrame();
  host.before();
  hostWorld.control(hostWorld.host, IDLE);
  hostWorld.update(DT);
  host.after(DT);
  for (const g of guests) {
    if (g.session.state === 'ended') continue;
    g.world.beginFrame();
    g.session.before();
    g.session.control(IDLE, DT);
    g.world.update(DT);
  }
}
const run = (seconds: number): void => { for (let i = 0; i < Math.round(seconds * 60); i++) frame(); };
const leave = (g: G): void => { g.session.leave(); guests.splice(guests.indexOf(g), 1); run(0.5); };
const pilotNamed = (n: string) => hostWorld.pilots.find((p) => p.name === n);
function newHost(code: string): void {
  host.close();
  run(0.5);
  guests.length = 0;
  net = new MemoryNet({ latency: 30, jitter: 10, loss: 0 });
  host = new HostSession(hostWorld, net.host(code), { now: () => T, epoch: () => 0, hulls: HULLS });
  host.launch();
}
host.launch();

// ---- finding 2: a benched pilot is had back with its key, not by its name alone ---------------------

console.log('Pilots and their keys');
{
  const ada = addGuest('ADA');
  run(2);
  const pa = pilotNamed('ADA')!;
  check(!!pa && /^[0-9a-f]{32}$/.test(ada.key) && hostWorld.pilotKeys.get('ADA') === ada.key, `a guest's pilot is given a key, sent with the pilot to keep (${ada.key.slice(0, 8)}...)`);
  pa.credits = 31337;
  run(4);
  check(ada.keep?.pilot.credits === 31337, 'and kept on their machine as the host sent it');
  const adaKey = ada.key, adaKept = ada.keep!;
  leave(ada);
  check(hostWorld.benched.has('ADA') && !pilotNamed('ADA'), 'the guest leaves: their pilot waits on the bench');

  // Somebody else types ADA, with no key, offering a copy of their own from the future.
  const fake: StoredPilot = { at: 1e300, pilot: { ...adaKept.pilot, credits: 1 } };
  const mallory = addGuest('ADA', '', fake);
  run(2);
  check(!!pilotNamed('ADA 2') && pilotNamed('ADA 2')!.credits !== 31337 && hostWorld.benched.has('ADA') && hostWorld.benched.get('ADA')!.credits === 31337,
    `someone who types the name without the key is a new pilot, ADA 2 (${pilotNamed('ADA 2')?.credits} cr); ADA waits untouched`);
  check(mallory.world.local.name === 'ADA 2' && mallory.key !== adaKey, 'their mirror says so, and their key is not ADA\'s');
  // The wrong key is no better than none.
  const eve = addGuest('ADA', 'f'.repeat(32));
  run(2);
  check(!!pilotNamed('ADA 3') && hostWorld.benched.has('ADA'), 'the wrong key is no key: ADA 3');
  leave(eve);
  leave(mallory);

  // ADA comes back with her key (and her older copy): her own pilot, not the bench's copy replaced.
  const back = addGuest('ADA', adaKey, adaKept);
  run(2);
  check(pilotNamed('ADA')?.credits === 31337 && back.key === adaKey && !hostWorld.benched.has('ADA'), 'with the key, the name has their pilot back (31337 cr) and keeps its key');

  // The welcome clamps a copy from the future (World.welcome).
  const w2 = new World(models, stacks, { multiplayer: true });
  w2.welcome('ZED', adaKept.pilot, 1e300);
  check((w2.benched.get('ZED')?.at ?? Infinity) <= Date.now(), 'World.welcome holds a time from the future to now');

  // The session's save keeps the keys: a host that loads it knows ADA's.
  const saved = hostWorld.sessionState();
  check(saved.pilots.find((q) => q.name === 'ADA')?.secret === adaKey, 'the session\'s save keeps each pilot\'s key');
  leave(back);
  hostWorld = new World(models, stacks, { multiplayer: true });
  hostWorld.loadSession(JSON.parse(JSON.stringify(saved)));
  newHost('GUARD2');
  const thief = addGuest('ADA');
  run(2);
  check(thief.world.local.name === 'ADA 4' && hostWorld.benched.has('ADA') && hostWorld.benched.has('ADA 2'), `a loaded session still keeps ADA (and ADA 2, ADA 3) for the ones with their keys: the newcomer is ${thief.world.local.name}`);
  leave(thief);
  const ada2 = addGuest('ADA', adaKey);
  run(2);
  check(pilotNamed('ADA')?.credits === 31337, 'and gives her back to it');
  leave(ada2);

  // A save from before keys: the first to join under the name has the pilot, and is given a key.
  const legacy = JSON.parse(JSON.stringify(hostWorld.sessionState()));
  for (const q of legacy.pilots) delete q.secret;
  hostWorld = new World(models, stacks, { multiplayer: true });
  hostWorld.loadSession(legacy);
  newHost('GUARD3');
  check(hostWorld.pilotKeys.size === 0, 'a save from before keys has none');
  const first = addGuest('ADA');
  run(2);
  check(pilotNamed('ADA')?.credits === 31337 && /^[0-9a-f]{32}$/.test(first.key) && hostWorld.pilotKeys.get('ADA') === first.key, 'its pilot goes to the first to join under the name, who is given a key');
  leave(first);
  const second = addGuest('ADA');
  run(2);
  check(!!pilotNamed('ADA 2'), 'after which the name needs it');
  leave(second);
}

// ---- finding 4 (and 2 on the guest's side): what a host sends to keep is cleaned, and never from the future

console.log('What a guest keeps');
{
  const g = addGuest('KEEPER');
  run(1);
  const sent: unknown[] = [];
  // A hostile host's 'pv': a time far in the future, a poisoned job, junk fields.
  const poisoned = { race: 0, cls: 0, junk: 'x'.repeat(5000), missions: [{ kind: 'survey', title: 'X', sector: 0, giver: 0, target: 0, good: 0, qty: 0, count: 0, progress: 0, reward: 0, standing: 0, done: false, failed: false, side: true, points: 1 }] };
  const onKeep = (g.session as unknown as { opts: { onKeep: (s: StoredPilot, k: string) => void } }).opts;
  const was = onKeep.onKeep;
  onKeep.onKeep = (s, k) => { sent.push(s); was(s, k); };
  (g.session as unknown as { event(e: unknown[], at: number): void }).event(['pv', 1e300, poisoned, 'not a key'], T);
  const s = sent[0] as StoredPilot | undefined;
  check(!!s && s.at <= Date.now() && s.pilot.missions.length === 0 && !('junk' in s.pilot) && g.key === '', `the guest's machine gets it cleaned, held to now, with no key unless it is one (${s?.at})`);
  // writePilot keeps it as cleaned, and the keys beside it by session code.
  check(writePilot('KEEPER', { at: 1e300, pilot: poisoned } as unknown as StoredPilot, 'GUARDS', 'a'.repeat(32)), 'it is written');
  const r = readPilot('KEEPER');
  check(!!r && r.at <= Date.now() && r.keys?.GUARDS === 'a'.repeat(32) && !store.get('razz.pilot.KEEPER')!.includes('junk'), 'kept cleaned, no later than now, with its key by session code');
  // An older copy (another session's) does not replace it, but its key is kept beside it.
  check(writePilot('KEEPER', { at: 5, pilot: { race: 1, cls: 0 } } as unknown as StoredPilot, 'OTHERS', 'b'.repeat(32)), 'another session\'s key is kept');
  const r2 = readPilot('KEEPER');
  check(r2?.pilot.race === 0 && r2.keys?.GUARDS === 'a'.repeat(32) && r2.keys?.OTHERS === 'b'.repeat(32), 'beside the newer pilot, and the first session\'s key too');
  leave(g);
}

// ---- finding 3: rates -------------------------------------------------------------------------------

console.log('Rates');
{
  const g = addGuest('BUSY');
  run(1);
  const hs = host as unknown as { request(...a: unknown[]): void };
  const real = hs.request.bind(host);
  let served = 0;
  hs.request = (...a: unknown[]) => { served++; real(...a); };
  // Normal play for 20 seconds, heavier than any player: controls every frame of a 240 Hz display,
  // four pings and six requests a second, a line of chat every second.
  const sendAt = (ms: number, msg: unknown, reliable = true): void => net.post(T + ms, () => { if (g.link.open) (g.link as unknown as { other: { onMessage(m: unknown): void } }).other.onMessage(JSON.parse(JSON.stringify(msg))); void reliable; });
  let seq = 1e6, asked = 0;
  for (let s = 0; s < 20; s++) {
    for (let k = 0; k < 240; k++) sendAt(s * 1000 + (k * 1000) / 240, ['c', seq++, 0, 0, 0, 0, 0, 0, 0, 1], false);
    for (let k = 0; k < 4; k++) sendAt(s * 1000 + k * 250, { t: 'ping', c: T });
    for (let k = 0; k < 6; k++) { sendAt(s * 1000 + k * 166, ['r', 'sel', 0]); asked++; }
    sendAt(s * 1000 + 500, ['r', 'chat', `HELLO ${s}`]);
    asked++;
  }
  served = 0;
  run(20.5);
  check(served >= asked && g.session.state !== 'ended' && !!pilotNamed('BUSY'), `normal play meets no limit: ${served} of ${asked} requests served, still connected`);
  // A flood: 5000 requests at once. Most are dropped; the host keeps stepping.
  served = 0;
  for (let k = 0; k < 5000; k++) sendAt(1, ['r', 'sel', 0]);
  run(0.2);
  check(served > 0 && served <= 120, `a flood of 5000 requests is held to the burst (${served} served)`);
  // Kept up for longer than FLOOD_MS: disconnected.
  for (let s = 0; s * 100 < FLOOD_MS + 2000; s++) for (let k = 0; k < 300; k++) sendAt(s * 100 + k / 3, ['r', 'sel', 0]);
  run((FLOOD_MS + 3000) / 1000);
  check(g.ended === 'DISCONNECTED: TOO MANY MESSAGES' && !pilotNamed('BUSY'), `a guest who keeps flooding is disconnected (${g.ended})`);
  hs.request = real;
  guests.splice(guests.indexOf(g), 1);
}

// ---- finding 3: a long batch goes in parts -----------------------------------------------------------

console.log('Batches');
{
  const g = addGuest('LONG');
  run(1);
  const sizes: number[] = [];
  let tells = 0;
  const hostEnd = (g.link as unknown as { other: Link }).other;
  const send = hostEnd.send.bind(hostEnd);
  hostEnd.send = (m: unknown, r?: boolean) => { const t = JSON.stringify(m); if ((m as unknown[])[0] === 'e') { sizes.push(t.length); tells += (m as unknown[][]).filter((e) => Array.isArray(e) && e[0] === 'm').length; } send(m, r); };
  const gs = (host as unknown as { guests: { link: Link; out: unknown[][] }[] }).guests.find((q) => q.link === hostEnd)!;
  for (let k = 0; k < 3000; k++) gs.out.push(['m', `LINE ${k} ${'X'.repeat(60)}`, 0xffffff]);
  (host as unknown as { flushOne(g: unknown): void }).flushOne(gs);
  check(tells === 3000 && sizes.length > 1 && Math.max(...sizes) <= BATCH_SPLIT + 200 && gs.out.length === 0, `3000 lines (${(3000 * 75 / 1024).toFixed(0)} KB) go in ${sizes.length} parts, the longest ${Math.max(...sizes)} characters`);
  leave(g);
}

// ---- finding 3: an RTC link's limits ------------------------------------------------------------------

console.log('Links');
interface FakeChannel { readyState: string; bufferedAmount: number; sent: string[]; onmessage: ((ev: { data: unknown }) => void) | null; onclose: (() => void) | null; send(t: string): void; close(): void }
const channel = (): FakeChannel => ({
  readyState: 'open', bufferedAmount: 0, sent: [], onmessage: null, onclose: null,
  send(t: string) { this.sent.push(t); }, close() { this.readyState = 'closed'; },
});
const fakePc = () => ({ connectionState: 'connected', closed: 0, onconnectionstatechange: null as unknown, close() { this.closed++; } });
{
  const rel = channel(), unrel = channel(), pc = fakePc();
  const link = new RtcLink('x', pc as unknown as RTCPeerConnection, rel as unknown as RTCDataChannel, unrel as unknown as RTCDataChannel);
  const got: unknown[] = [];
  link.onMessage = (m) => got.push(m);
  rel.onmessage!({ data: JSON.stringify(['c', 'x'.repeat(MAX_MESSAGE)]) });
  rel.onmessage!({ data: JSON.stringify(['r', 'chat', 'HI']) });
  rel.onmessage!({ data: new ArrayBuffer(8) });
  check(got.length === 1 && (got[0] as unknown[])[2] === 'HI', 'a message too long to be the game\'s is dropped before it is parsed; the next is taken');

  // A send that throws: the caller goes on, and the link ends as a lost connection would.
  let ended = 0;
  link.onClose = () => { ended++; };
  rel.send = () => { throw new Error('OperationError: queue is full'); };
  let threw = false;
  try { link.send(['e', 0]); link.send(['e', 1]); } catch { threw = true; }
  check(!threw && !link.open, 'a send that throws does not throw at the caller; the link is shut at once');
  await sleep(5);
  check(ended === 1 && pc.closed > 0, 'and ends (once) as a lost connection does');

  // A peer that stops reading: the reliable queue grows past MAX_BUFFERED and the link is closed.
  const rel2 = channel(), pc2 = fakePc();
  const link2 = new RtcLink('y', pc2 as unknown as RTCPeerConnection, rel2 as unknown as RTCDataChannel, channel() as unknown as RTCDataChannel);
  let ended2 = 0;
  link2.onClose = () => { ended2++; };
  link2.send(['e', 0]);
  rel2.bufferedAmount = MAX_BUFFERED + 1;
  link2.send(['e', 1]);
  await sleep(5);
  check(rel2.sent.length === 1 && ended2 === 1, 'a peer whose reliable queue passes 4 MB is disconnected');

  // The host's frame over such a link: a guest whose sends throw does not stop the host.
  const w = new World(models, stacks, { multiplayer: true });
  const fakeHost: Host = { code: 'FAKEXX', onJoin: null, close() { /* */ } };
  const hs = new HostSession(w, fakeHost, { now: () => T, epoch: () => 0, hulls: HULLS });
  hs.launch();
  const r3 = channel(), pc3 = fakePc();
  const l3 = new RtcLink('z', pc3 as unknown as RTCPeerConnection, r3 as unknown as RTCDataChannel, channel() as unknown as RTCDataChannel);
  fakeHost.onJoin!(l3);
  r3.onmessage!({ data: JSON.stringify(['h', PROTOCOL, 'ZOE', 0, 0, '']) });
  check(w.pilots.length === 2, 'a guest joins over it');
  r3.send = () => { throw new Error('too big'); };
  let ok = true;
  try { for (let i = 0; i < 30; i++) { T += 1000 / 60; w.beginFrame(); hs.before(); w.update(DT); hs.after(DT); } } catch { ok = false; }
  await sleep(5);
  check(ok && w.pilots.length === 1 && w.benched.has('ZOE'), 'the host\'s frames go on, and the guest is let go as if they had left');
  hs.close();
}

// ---- finding 5: hello, offers, a full session -------------------------------------------------------

console.log('Offers and hellos');
{
  // A link that never says hello is closed.
  const n2 = new MemoryNet({ latency: 10, jitter: 0, loss: 0 });
  const w = new World(models, stacks, { multiplayer: true });
  const hs = new HostSession(w, n2.host('HELLO1'), { now: () => T, epoch: () => 0, hulls: HULLS, helloMs: 100 });
  const silent = n2.join();
  n2.pump(20);
  await sleep(150);
  n2.pump(200);
  check(!silent.open, 'a link that does not say hello in time is closed');
  hs.close();

  // Offers whose channels never open: a few answered at a time, each given up (its connection closed).
  const pcs: { closed: number; ondatachannel: unknown }[] = [];
  class NeverPc {
    closed = 0; ondatachannel: unknown = null; iceGatheringState = 'complete'; localDescription = { sdp: 'answer' };
    constructor() { pcs.push(this); }
    async setRemoteDescription(): Promise<void> { /* */ }
    async createAnswer(): Promise<unknown> { return {}; }
    async setLocalDescription(): Promise<void> { /* */ }
    addEventListener(): void { /* */ }
    close(): void { this.closed++; }
  }
  (globalThis as unknown as { RTCPeerConnection: unknown }).RTCPeerConnection = NeverPc;
  let batch: { id: string; sdp: string; n: number }[] = Array.from({ length: 10 }, (_, i) => ({ id: `p${i}`, sdp: 'offer', n: i + 1 }));
  let full = false, answered = 0;
  const sig = {
    async open() { return 'a'.repeat(32); },
    async close() { /* */ },
    async offers() { const b = batch; batch = []; return b; },
    async answer() { answered++; },
  } as unknown as Signal;
  const h = await hostRtc('FLOODS', sig, [], '', { acceptMs: 200, maxAccepts: 4 });
  h.full = () => full;
  h.pace?.(300);
  await sleep(100);
  check(pcs.length === 4 && answered === 4, `ten offers at once: four are answered (${pcs.length} peer connections)`);
  await sleep(250);
  check(pcs.every((p) => p.closed > 0), 'each whose channels never open is given up in time, its connection closed');
  full = true;
  batch = Array.from({ length: 3 }, (_, i) => ({ id: `q${i}`, sdp: 'offer', n: 20 + i }));
  await sleep(400);
  check(pcs.length === 4, `a full session answers no offers at all (${MAX_PILOTS} pilots)`);
  full = false;
  batch = [{ id: 'r0', sdp: 'offer', n: 30 }];
  await sleep(400);
  check(pcs.length === 5, 'and answers again once there is room');
  h.close();
}

// ---- finding 6: what a guest takes from its host ------------------------------------------------------

console.log('A guest\'s checks');
{
  const g = addGuest('WARY');
  run(1);
  const ev = (e: unknown[]): void => (g.session as unknown as { event(e: unknown[], at: number): void }).event(e, T);
  const rx = (m: unknown): void => (g.session as unknown as { receive(m: unknown): void }).receive(m);
  const t0 = performance.now();
  ev(['c', 'X'.repeat(1000), 0xff00ff, `${'HELLO '.repeat(40000)}<script>`, 1]);
  ev(['m', 'Y'.repeat(200000), 0xffffff]);
  const line = g.world.chatLog[g.world.chatLog.length - 1];
  check(line.text.length <= LABEL_MAX && line.name.length <= LABEL_MAX && !/[<>]/.test(line.text), `a host's chat line is held to ${LABEL_MAX} characters and the chat's own (${line.text.length})`);
  check(g.world.local.messages[g.world.local.messages.length - 1].text.length <= LABEL_MAX && performance.now() - t0 < 500, 'and a line for the feed too');
  const before = g.session.clock.offset;
  rx({ t: 'pong', c: T - 10, h: 'soon' });
  rx({ t: 'pong', c: NaN, h: 5 });
  check(Number.isFinite(g.session.clock.offset) && g.session.clock.offset === before, 'a pong whose times are not numbers is ignored');
  const names = g.session.names.slice();
  rx(['l', Array.from({ length: 100000 }, () => 'N'), true]);
  check(g.session.names.join() === names.join(), 'a lobby of a hundred thousand names is not taken');
  rx(['e', 'later', ['c', 'X', 0, 'BAD TIME']]);
  check(g.world.chatLog[g.world.chatLog.length - 1].text !== 'BAD TIME', 'a batch whose time is not a number is dropped');
  leave(g);
}

host.close();
if (failures) { console.error(`\n${failures} FAILED`); process.exit(1); }
console.log('\nOK: the session holds against a guest or a host that does not play fair.');
process.exit(0);

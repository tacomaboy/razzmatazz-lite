/**
 * Review checks for the wiring (src/net, src/audio, src/main.ts): bugs found in the review, each
 * checked here so it stays fixed.
 *
 * - A guest's hello with a hull index the host has no hull for starts them in the default hull (the
 *   second of HostOptions.hulls, as the host's own default is), not the first.
 * - joinRtc lets go of its peer connection when the join fails (the session refused, the channels
 *   never opened), instead of leaving it open until the page closes.
 * - main.ts (it cannot run headless, so its source is read): going back to the title opens the
 *   music's filter again (a pause menu or the map had closed it), and a new world does not inherit
 *   the old one's danger (its combat music).
 *
 *   npx rolldown tools/review/wiring.ts --file .gallery/rv-wiring.mjs --platform node && node .gallery/rv-wiring.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World } from '../../src/game/world';
import { MemoryNet } from '../../src/net/memory';
import { joinRtc } from '../../src/net/transport';
import type { Signal } from '../../src/net/signal';
import { HostSession } from '../../src/net/session';
import { PROTOCOL } from '../../src/net/protocol';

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

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());

// ---- a hello with a hull the host does not have ---------------------------------------------------
{
  const HULLS = [{ race: 0, cls: 0 }, { race: 6, cls: 1 }];
  let T = 0;
  const net = new MemoryNet();
  const w = new World(models, stacks, { multiplayer: true });
  const hs = new HostSession(w, net.host('HULLS'), { now: () => T, epoch: () => 0, hulls: HULLS });
  for (const [i, bad] of [-1, 99].entries()) {
    const link = net.join(`odd${i}`);
    link.send(['h', PROTOCOL, `ODD ${i}`, bad, 0, '']);
    T += 50;
    net.pump(T);
    const p = w.pilots.find((q) => q.name === `ODD ${i}`);
    check(!!p && p.ship.race === HULLS[1].race && p.ship.cls === HULLS[1].cls, `a hello with hull ${JSON.stringify(bad)} starts in the default (second) hull`);
  }
  // (A hull the host does have is still the one flown.)
  const link = net.join('good');
  link.send(['h', PROTOCOL, 'GOOD', 0, 0, '']);
  T += 50;
  net.pump(T);
  const g = w.pilots.find((q) => q.name === 'GOOD');
  check(!!g && g.ship.race === HULLS[0].race && g.ship.cls === HULLS[0].cls, 'a hello with hull 0 starts in the first hull');
  hs.close();
}

// ---- joinRtc lets go of its peer connection when the join fails -----------------------------------
{
  const made: { closed: boolean }[] = [];
  class FakeChannel { readyState = 'connecting'; addEventListener(): void { /* never opens */ } close(): void { /* */ } }
  class FakePc {
    closed = false;
    iceGatheringState = 'complete';
    localDescription = { sdp: 'v=0' };
    constructor() { made.push(this); }
    createDataChannel(): FakeChannel { return new FakeChannel(); }
    async createOffer(): Promise<{ type: string; sdp: string }> { return { type: 'offer', sdp: 'v=0' }; }
    async setLocalDescription(): Promise<void> { /* */ }
    async setRemoteDescription(): Promise<void> { /* */ }
    addEventListener(): void { /* */ }
    close(): void { this.closed = true; }
  }
  (globalThis as unknown as { RTCPeerConnection: unknown }).RTCPeerConnection = FakePc;
  const refusing = { offer: async () => { throw new Error('NO SESSION WITH THAT CODE'); }, answerFor: async () => null } as unknown as Signal;
  let threw = false;
  try { await joinRtc('ABCDEF', refusing, [], 50); } catch { threw = true; }
  check(threw && made.length === 1 && made[0].closed, 'a join the session refuses closes its peer connection');
  // Answered, but the channels never open (a route that does not connect).
  const answering = { offer: async () => undefined, answerFor: async () => 'v=0' } as unknown as Signal;
  threw = false;
  try { await joinRtc('ABCDEF', answering, [], 50); } catch { threw = true; }
  check(threw && made.length === 2 && made[1].closed, 'a join whose channels never open closes its peer connection');
}

// ---- main.ts ------------------------------------------------------------------------------------
{
  const src = readFileSync('src/main.ts', 'utf8');
  const body = (name: string): string => {
    const at = src.indexOf(`const ${name} = (`);
    if (at < 0) return '';
    const end = src.indexOf('\n  };', at);
    return src.slice(at, end < 0 ? undefined : end);
  };
  // The title's screens return before the frame's sound section, which is what opens the filter again.
  check(/music\.muffle\(false\)/.test(body('toTitle')), 'back to the title, the music is no longer muffled (quit from a pause menu, or a session ended with the map open)');
  check(/danger\s*=\s*0/.test(body('adopt')), 'a new world starts without the old one\'s danger (no combat music carried over)');
}

if (failures) { console.error(`${failures} check(s) failed.`); process.exit(1); }
console.log('OK: the wiring review\'s fixes hold.');

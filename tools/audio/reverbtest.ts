/**
 * The effects' graph is built whole even when the browser refuses the reverb's impulse, headless
 * (`npm run test:audio`). On 23 November a player's game threw "the buffer sample rate of 48000 does
 * not match the context rate of 44100 Hz" while turning sound on (the sound device changed rate as the
 * context was made): the graph stopped halfway and that visit had no effects. A made-up context here
 * reports one rate and takes another, as that browser did.
 */
import { sound } from '../../src/audio/sound';

function check(cond: boolean, what: string): void {
  if (cond) console.log(`  ok  ${what}`);
  else { console.log(`FAIL: ${what}`); process.exitCode = 1; }
}

class Param { value = 0; }
class Node { gain = new Param(); threshold = new Param(); knee = new Param(); ratio = new Param(); attack = new Param(); release = new Param(); connect<T>(n: T): T { return n; } }
class Buffer { readonly data: Float32Array[]; constructor(ch: number, readonly length: number, readonly sampleRate: number) { this.data = Array.from({ length: ch }, () => new Float32Array(length)); } getChannelData(c: number): Float32Array { return this.data[c]; } }

/** A context that says it runs at `reported` but only takes a convolver buffer at `real` (as the browser that threw did). */
function context(reported: number, real: number) {
  const tried: number[] = [];
  let held: Buffer | null = null;
  const ac = {
    sampleRate: reported, state: 'running', destination: new Node(),
    createDynamicsCompressor: () => new Node(),
    createGain: () => new Node(),
    createBuffer: (ch: number, n: number, rate: number) => new Buffer(ch, n, rate),
    createConvolver: () => {
      const node = new Node();
      Object.defineProperty(node, 'buffer', {
        get: () => held,
        set: (b: Buffer) => {
          tried.push(b.sampleRate);
          if (b.sampleRate !== real) throw new Error(`NotSupportedError: The buffer sample rate of ${b.sampleRate} does not match the context rate of ${real} Hz.`);
          held = b;
        },
      });
      return node;
    },
  };
  return { ac: ac as unknown as AudioContext, tried, held: () => held };
}

const opened = (reported: number, real: number) => {
  const c = context(reported, real);
  let threw: unknown = null;
  try { sound.open(c.ac); } catch (e) { threw = e; }
  const noise = (sound as unknown as { noise: AudioBuffer | null }).noise;
  return { ...c, threw, whole: sound.context === c.ac && !!sound.output && !!noise && noise.sampleRate === reported };
};

const fine = opened(48000, 48000);
check(!fine.threw && fine.whole && fine.tried.join() === '48000' && fine.held()?.sampleRate === 48000 && fine.held()!.length === Math.floor(48000 * 2.4),
  'a device that keeps its rate: the reverb is made once, at the context\'s rate (2.4 s of it)');

const moved = opened(48000, 44100);
check(!moved.threw && moved.whole && moved.tried.join() === '48000,44100' && moved.held()?.sampleRate === 44100 && moved.held()!.length === Math.floor(44100 * 2.4),
  'the 23 November case (says 48000, takes 44100): refused once, then made at 44100, and the graph is whole');

const back = opened(44100, 48000);
check(!back.threw && back.whole && back.tried.join() === '44100,48000' && back.held()?.sampleRate === 48000, 'and the other way round');

const odd = opened(48000, 96000);
check(!odd.threw && odd.whole && odd.tried.join() === '48000,44100' && odd.held() === null,
  'a rate it never tries (96000): no reverb, but nothing thrown and the rest of the graph is built');

const impulse = fine.held()!;
const peak = Math.max(...Array.from(impulse.getChannelData(0).subarray(0, 48000), Math.abs));
const tail = Math.max(...Array.from(impulse.getChannelData(0).subarray(impulse.length - 4800), Math.abs));
check(peak > 0.05 && tail < peak * 0.05 && impulse.getChannelData(0)[0] === 0, 'the impulse is still a reverb: it fades in from silence and decays to almost nothing');

if (process.exitCode !== 1) console.log('OK: the effects\' graph is built whole, whatever rate the browser takes.');

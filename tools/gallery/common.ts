/**
 * Headless rendering helpers for the gallery tools: the game's software renderer needs
 * nothing from a browser except ImageData, so frames can be rendered in Node and saved
 * as PNGs (for looking at, and for the art judges in tools/judge.mjs).
 *
 * Build and run one gallery with, for example:
 *   npx rolldown tools/gallery/sky.ts --file .gallery/sky.mjs --platform node
 *   node .gallery/sky.mjs
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { BPM } from '../../src/audio/music';
import { setWorldBeat } from '../../src/render/worldBeat';

class NodeImageData {
  data: Uint8ClampedArray;
  constructor(public width: number, public height: number) {
    this.data = new Uint8ClampedArray(width * height * 4);
  }
}
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;

const { PNG } = createRequire(`${process.cwd()}/package.json`)('pngjs');

/** Where galleries are written (relative to the project root the tool is run from). */
export const OUT = 'gallery';

export interface Shot {
  /** File name without extension, also the judge's id for the picture. */
  name: string;
  /** What the picture is meant to show, in a sentence: the judge is told this. */
  what: string;
  /** Free-form tags the report groups by (race, type, class...). */
  tags: Record<string, string | number>;
}

/** Save packed 0xAABBGGRR pixels as a PNG, each game pixel drawn `scale` x `scale`. */
export function savePng(set: string, name: string, color: Uint32Array, W: number, H: number, scale = 3): void {
  mkdirSync(`${OUT}/${set}`, { recursive: true });
  const png = new PNG({ width: W * scale, height: H * scale });
  for (let y = 0; y < H * scale; y++)
    for (let x = 0; x < W * scale; x++) {
      const c = color[((y / scale) | 0) * W + ((x / scale) | 0)];
      const d = (y * W * scale + x) * 4;
      png.data[d] = c & 255;
      png.data[d + 1] = (c >> 8) & 255;
      png.data[d + 2] = (c >> 16) & 255;
      png.data[d + 3] = 255;
    }
  writeFileSync(`${OUT}/${set}/${name}.png`, PNG.sync.write(png));
}

/** The list of pictures in a set, for the judge. */
export function saveManifest(set: string, shots: Shot[]): void {
  mkdirSync(`${OUT}/${set}`, { recursive: true });
  writeFileSync(`${OUT}/${set}/manifest.json`, JSON.stringify(shots, null, 1));
}

/** Compare the same scene at a bar downbeat and between beats. Time draws without PNG I/O. */
export function beatPair(set: string, shot: Shot, shots: Shot[], render: () => void, save: (name: string) => void): void {
  for (const [phase, beat] of [['peak', 32], ['between', 32.9]] as const) {
    setWorldBeat(beat);
    render();
    const name = `${shot.name}_beat_${phase}`;
    save(name);
    shots.push({ ...shot, name, what: `${shot.what} (beat ${phase})`, tags: { ...shot.tags, beat: phase } });
  }
  const measure = (beat: number, enabled: boolean): number => {
    const start = performance.now();
    setWorldBeat(beat, enabled);
    render();
    return performance.now() - start;
  };
  const on: number[] = [], off: number[] = [], delta: number[] = [];
  for (let i = -20; i < 124; i++) {
    // A bar at 60 fps lets the renderer update its pulse colors as it would during play.
    const beat = 32 + i * BPM / 3600;
    // Alternate order to keep drift or extra work in the first draw from favoring either side.
    const firstOn = i % 2 === 0, first = measure(beat, firstOn), second = measure(beat, !firstOn);
    if (i >= 0) {
      const a = firstOn ? first : second, b = firstOn ? second : first;
      on.push(a);
      off.push(b);
      delta.push(a - b);
    }
  }
  setWorldBeat(0, false);
  const median = (runs: number[]): number => {
    runs.sort((a, b) => a - b);
    const mid = runs.length / 2;
    return (runs[mid - 1] + runs[mid]) / 2;
  };
  const a = median(on), b = median(off);
  console.log(`${set} beat frame median: ${a.toFixed(3)} ms on, ${b.toFixed(3)} ms off, ${median(delta).toFixed(3)} ms paired difference`);
}

/** An Input that answers from scripted sets (same methods as src/core/input.ts). */
export class ScriptInput {
  held = new Set<string>();
  hit = new Set<string>();
  mouse = false;
  mouseHit = false;
  mouseX = 0;
  mouseY = 0;
  mouseInside = false;
  mouseMoved = false;
  wheel = 0;
  down(code: string): boolean { return this.held.has(code); }
  pressed(code: string): boolean { return this.hit.has(code); }
  released(_code: string): boolean { return false; }
  mouseDown(b: number): boolean { return b === 0 && this.mouse; }
  mousePressed(b: number): boolean { return b === 0 && this.mouseHit; }
  mouseReleased(_b: number): boolean { return false; }
  endFrame(): void { this.hit.clear(); this.mouseHit = false; }
}

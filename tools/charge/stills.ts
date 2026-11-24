/**
 * Stills of the charging points (docs/charge.md) at the game's size (480x270, saved at 2x into
 * gallery/charge): a point idle, in use, coming back up; a hive's crystal node idle and in use; the
 * BATTERY LOW pointer by keys and by pad (off screen and in view), and BATTERY FLAT.
 *
 *   npx rolldown tools/charge/stills.ts --file .gallery/chargestills.mjs --platform node && node .gallery/chargestills.mjs
 */
import { readdirSync, readFileSync } from 'node:fs';
import { savePng } from '../gallery/common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { Boarding, FOOT_REST, type BoardingSetup, type FootCommand } from '../../src/game/boarding';
import { TILE } from '../../src/game/boardingDeck';
import { CHARGE_COOL } from '../../src/game/charge';

for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
/* eslint-disable @typescript-eslint/no-explicit-any */
const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const stacks = new StackRenderer(fb, new Camera());
let time = 0;
const cmd = (o: Partial<FootCommand> = {}): FootCommand => ({ ...FOOT_REST, aimX: NaN, aimY: NaN, ...o });

function deck(setup: BoardingSetup): any {
  const b = new Boarding(setup) as any;
  for (const c of b.crew) { c.x = -9999; c.y = -9999; c.state = 4; c.hp = 0; }
  b.titleT = 9;
  return b;
}
function at(b: any, x: number, y: number): void {
  b.me.x = x; b.me.y = y; b.camX = x; b.camY = y;
}
function run(b: any, secs: number, c: FootCommand): void {
  for (let k = 0; k < Math.round(secs * 60); k++) { b.frame(1 / 60, c); time += 1 / 60; b.titleT = 9; }
}
function snap(b: any, name: string): void {
  fb.beginFrame();
  b.draw(fb, stacks, time);
  savePng('charge', name, fb.color, W, H, 2);
  console.log(`gallery/charge/${name}.png`);
}

const SHIP: BoardingSetup = { race: 3, cls: 6, label: 'A CRUISER', seed: 4242, down: [], damage: 0 };
{
  // Idle: standing a tile off it, the battery full.
  const b = deck(SHIP), t = b.taps[0];
  const DX = [0, 0, -1, 1], DY = [-1, 1, 0, 0], sp = b.deck.taps[0];
  at(b, t.sx - DX[sp.side] * TILE * 1.5, t.sy - DY[sp.side] * TILE * 1.5);
  run(b, 1, cmd());
  snap(b, 'tap_idle');
  // In use: at it, USE held, the battery filling.
  at(b, t.sx, t.sy);
  b.me.charge = 20;
  run(b, 2, cmd({ hold: true }));
  snap(b, 'tap_in_use');
  // Coming back up: it has just filled a battery.
  run(b, 6, cmd({ hold: true }));
  at(b, t.sx - DX[sp.side] * TILE * 1.5, t.sy - DY[sp.side] * TILE * 1.5);
  t.cool = CHARGE_COOL * 0.6;
  run(b, 0.5, cmd());
  snap(b, 'tap_cooling');
}
{
  // BATTERY LOW by keys and by pad: from the airlock, the point off screen; then in view.
  for (const dev of ['keys', 'pad', 'touch'] as const) {
    const b = deck(SHIP);
    b.controls = dev;
    const d = b.deck, rm = d.rooms[d.airlock], c = rm.cells[Math.floor(rm.cells.length / 2)];
    at(b, ((c % d.W) + 0.5) * TILE, (((c / d.W) | 0) + 0.5) * TILE);
    b.me.charge = 18;
    run(b, 1, cmd());
    { const n = b.taps[b.nearestTap.index]; console.log(`  nearest ${b.nearestTap.index} at dx ${((n.sx - b.me.x) / 6).toFixed(0)} dy ${((n.sy - b.me.y) / 6).toFixed(0)} tiles (deck y up)`); }
    snap(b, `low_${dev}_offscreen`);
    const t = b.taps[b.nearestTap.index];
    at(b, t.sx + 3 * TILE, t.sy + 2 * TILE);
    b.tapNearT = 0;
    run(b, 1, cmd());
    snap(b, `low_${dev}_inview`);
    if (dev === 'keys') {
      at(b, ((c % d.W) + 0.5) * TILE, (((c / d.W) | 0) + 0.5) * TILE);
      b.me.charge = 0;
      b.tapNearT = 0;
      run(b, 1, cmd());
      snap(b, 'flat_keys_offscreen');
    }
  }
}
{
  // The hive: a crystal node idle, and drawn on.
  const setup: BoardingSetup = {
    race: 0, cls: 6, label: 'THE HIVE UNDER LUMEN SHARD', seed: 11, down: [], damage: 0,
    hive: { kind: 'crystal', item: 'RECORDER', brood: true, count: 1, hp: 1 },
  };
  const b = deck(setup), ti = Math.max(0, b.deck.taps.findIndex((q: any) => b.deck.rooms[q.room].kind === 12)), t = b.taps[ti];
  const DX = [0, 0, -1, 1], DY = [-1, 1, 0, 0], sp = b.deck.taps[ti];
  at(b, t.sx - DX[sp.side] * TILE * 1.5, t.sy - DY[sp.side] * TILE * 1.5);
  run(b, 1, cmd());
  snap(b, 'hive_node_idle');
  at(b, t.sx, t.sy);
  b.me.charge = 15;
  run(b, 2.2, cmd({ hold: true }));
  snap(b, 'hive_node_in_use');
}

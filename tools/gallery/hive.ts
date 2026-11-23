/**
 * Gallery: the hive under a hive world (docs/planet-plan.md 3.2). On a few seeds and two planet kinds
 * (LUMEN SHARD's crystal, and a toxic world), by helmet lamp and growth glow, in both views: the mouth
 * where the boarder comes in, an egg chamber, the larder, and the heart with the relic (and the cut
 * under way, the heart awake). Pictures go to gallery/hive (top-down) and gallery/hive-iso.
 */
import { ScriptInput, saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { Boarding, type BoardingSetup } from '../../src/game/boarding';
import { TILE, type Deck } from '../../src/game/boardingDeck';
import { K_HEART, K_LARDER, K_NEST } from '../../src/game/hiveDeck';
import type { PlanetKind } from '../../src/world/sector';

const W = 480, H = 270;
const fb = new FrameBuffer();
fb.resize(W, H);
const stacks = new StackRenderer(fb, new Camera());
const input = new ScriptInput();
let time = 0;

type Inner = { me: { x: number; y: number; yaw: number; inst: { x: number; y: number } }; camX: number; camY: number; titleT: number; deck: Deck; startCut(av: unknown): void; crew: { state: number; x: number; y: number }[] };

function step(b: Boarding, view: number, n: number): void {
  b.setView(view);
  for (let i = 0; i < n; i++) {
    b.update(1 / 60, input as never, -100, -100);
    time += 1 / 60;
    input.endFrame();
  }
}

/** Put the boarder (and the camera) on a floor tile of a room near its middle; the title card is skipped. */
function standIn(b: Boarding, room: number): void {
  const a = b as unknown as Inner, d = a.deck, rm = d.rooms[room];
  let best = rm.cells[0], bd = Infinity;
  for (const c of rm.cells) {
    if (d.block[c] !== 0) continue;
    const x = c % d.W, y = (c / d.W) | 0, dd = Math.hypot(x + 0.5 - rm.cx, y + 0.5 - rm.cy) + (d.itemCell >= 0 && Math.abs(c - d.itemCell) < 3 ? 1.6 : 0);
    if (dd < bd && dd > 0.9) { bd = dd; best = c; }
  }
  const x = ((best % d.W) + 0.5) * TILE, y = (((best / d.W) | 0) + 0.5) * TILE;
  a.me.x = x; a.me.y = y; a.camX = x; a.camY = y;
  a.me.inst.x = x; a.me.inst.y = y;
  a.titleT = 9;
}

const shots: Shot[] = [];
const KINDS: [PlanetKind, string][] = [['crystal', 'LUMEN SHARD (violet resin over pale crystal, cyan veins, violet fungus glow)'], ['toxic', 'a toxic hive world (olive rock, green resin, acid-green growths)']];
for (const view of [0, 1]) {
  const dir = view ? 'hive-iso' : 'hive';
  shots.length = 0;
  for (const [kind, blurb] of KINDS)
    for (const seed of [11, 2024]) {
      const setup: BoardingSetup = {
        race: 0, cls: 6, label: `THE HIVE UNDER ${kind === 'crystal' ? 'LUMEN SHARD' : 'A TOXIC WORLD'}`, seed, down: [], damage: 0,
        hive: { kind, item: 'RECORDER', brood: true, count: 1, hp: 1 },
      };
      const viewName = view ? 'an isometric (45 degree) view' : 'a top-down view';
      const base = `${viewName} of a dark bug-hive cave on ${blurb}, lit only by the boarder's helmet lamp, glowing growths on the rock and daylight at the cave mouth`;
      const tag = (room: string) => ({ kind, seed: String(seed), room, view: view ? 'iso' : 'top' });
      const shot = (b: Boarding, name: string, what: string, room: string): void => {
        fb.beginFrame();
        b.draw(fb, stacks, time);
        savePng(dir, name, fb.color, W, H);
        shots.push({ name, what, tags: tag(room) });
      };
      // The mouth: where the boarder comes in.
      let b = new Boarding(setup);
      const a = () => b as unknown as Inner;
      step(b, view, 8);
      a().titleT = 9;
      step(b, view, 2);
      shot(b, `${kind}_${seed}_mouth`, `${base}: the cave mouth, where the boarder (the white-and-gold figure) has just come in from the daylight on the left.`, 'mouth');
      const d = a().deck;
      const room = (k: number): number => d.rooms.findIndex((r) => r.kind === k);
      // A nest: its clutches of eggs on a slick of resin (one may wobble and hatch with the boarder this near).
      b = new Boarding(setup);
      standIn(b, room(K_NEST));
      step(b, view, 50);
      shot(b, `${kind}_${seed}_nest`, `${base}: an egg chamber, with clutches of glowing eggs (one may be hatching a crawler) and bugs on the floor.`, 'nest');
      b = new Boarding(setup);
      standIn(b, room(K_LARDER));
      step(b, view, 6);
      shot(b, `${kind}_${seed}_larder`, `${base}: the larder, resin cocoons along its walls (the loot).`, 'larder');
      // The heart: the relic sealed in its resin mound, the queen and guardians.
      b = new Boarding(setup);
      standIn(b, room(K_HEART));
      step(b, view, 6);
      shot(b, `${kind}_${seed}_heart`, `${base}: the heart of the hive, the relic glowing inside a resin mound in the middle, the big queen bug and armoured guardians about.`, 'heart');
      // The cut: the heart wakes, bugs breaking out of its walls.
      a().startCut(a().me);
      step(b, view, 150);
      shot(b, `${kind}_${seed}_cut`, `${base}: the relic being cut free and the hive awake: bugs pouring out of the heart's walls toward the boarder, globs of acid in the air.`, 'heart awake');
    }
  saveManifest(dir, shots);
  console.log(`${shots.length} pictures in gallery/${dir}`);
}

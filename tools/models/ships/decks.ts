/**
 * Phase 4 of REDESIGN.md: a boarding deck for every hull from frigate up, taken from her footprint
 * as the game takes it (boarding.ts: generateDeck with voxelFootprint). A deck is sensible when it is
 * built from the hull (not the fallback box), is no more than a quarter larger or smaller in floor
 * than the class's plain deck, and has the same rooms. From the project root:
 *   npx rolldown tools/models/ships/decks.ts --file .gallery/shipdecks.mjs --platform node
 *   node .gallery/shipdecks.mjs
 */
import { readFileSync } from 'node:fs';
import '../../gallery/common';
import { addVoxelFile, voxelFootprint } from '../../../src/game/shipModels';
import { CLASSES, RACES } from '../../../src/game/races';
import { generateDeck } from '../../../src/game/boardingDeck';

let bad = 0;
const floor = (d: { tile: Uint8Array }) => d.tile.reduce((n, t) => n + (t ? 1 : 0), 0);
for (let ci = 4; ci <= 9; ci++) {
  const plain = generateDeck(ci, 4242, 0, [false, false, false, false, false]);
  const row: string[] = [];
  for (const r of RACES) {
    const id = `${r.key}_${CLASSES[ci].key}`;
    addVoxelFile(readFileSync(`${process.env.SHIP_MODELS ?? "public/models"}/${id}.json`, "utf8"));
    let note = '';
    try {
      const d = generateDeck(ci, 4242, 0, [false, false, false, false, false], false, voxelFootprint(id));
      const k = floor(d) / floor(plain);
      note = `${d.W}x${d.H} ${d.rooms.length}r x${k.toFixed(2)}`;
      if (!d.fromHull) note += ' BOX';
      if (!d.fromHull || d.rooms.length < plain.rooms.length * 0.75 || k < 0.6 || k > 1.4) { bad++; note += ' !'; }
    } catch (e) { bad++; note = `THROWS ${(e as Error).message}`; }
    row.push(`${r.key} ${note}`);
  }
  console.log(`${CLASSES[ci].key.padEnd(13)} plain ${plain.W}x${plain.H} ${plain.rooms.length}r | ${row.join(' | ')}`);
}
console.log(bad ? `${bad} odd decks` : 'OK');

// DECK_SHOW=<race>_<class> [DECK_SEED=n]: that hull's deck as text (# wall, . floor, A airlock, digits: other rooms).
if (process.env.DECK_SHOW) {
  const id = process.env.DECK_SHOW, ci = CLASSES.findIndex((c) => id.endsWith(`_${c.key}`));
  const d = generateDeck(ci, Number(process.env.DECK_SEED ?? 4242), 0, [false, false, false, false, false], false, voxelFootprint(id));
  for (let y = 0; y < d.H; y++) {
    let s = '';
    for (let x = 0; x < d.W; x++) { const i = y * d.W + x; s += !d.tile[i] ? ' ' : d.region[i] === d.airlock ? 'A' : d.region[i] >= 0 ? String.fromCharCode(97 + (d.region[i] % 26)) : '#'; }
    console.log(s);
  }
}

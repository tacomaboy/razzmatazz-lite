import { readFileSync, writeFileSync } from 'node:fs';
const p = 'tools/models/stations/check.mjs';
let t = readFileSync(p, 'utf8');
const rep = (a, b) => { if (!t.includes(a)) throw new Error(a); t = t.replace(a, b); };
rep(`/** The hull tried at each point, as fractions of its length: [half beam, half height]. The widest and
 *  tallest hull of the published fleet in the classes a point takes (pads: frigates; berths: cruisers;
 *  the den: transports and destroyers), so a wider fleet is caught here (ships/REDESIGN.md, phase 4).
 *  Never less than the sleek fleet's box (.2 / .16 and .07), which the stations were laid out for. */`,
`/** The hull tried at each point, as fractions of its length: [half beam, half height]. Every race's
 *  own published hull in the class a point takes (pads: frigates; berths: cruisers; the den:
 *  transports and destroyers), one race at a time, so a wider fleet is caught here
 *  (ships/REDESIGN.md, phase 4). --sleek-box: the one box the stations were laid out for. */`);
rep(`const hullBox = (cls, hb0) => {
  let hb = hb0, hh = 0.07;
  for (const r of RACES) {
    const f = \`public/models/\${r}_\${cls}.json\`;
    if (!existsSync(f)) continue;
    const s = JSON.parse(readFileSync(f, 'utf8'));
    hb = Math.max(hb, s.sx / s.sy / 2); hh = Math.max(hh, s.sz / s.sy / 2);
  }
  return [hb, hh];
};`, `let RACE = '';
const hullBox = (cls, hb0) => {
  const f = \`public/models/\${RACE}_\${cls}.json\`;
  if (!existsSync(f)) return [hb0, 0.07];
  const s = JSON.parse(readFileSync(f, 'utf8'));
  return [s.sx / s.sy / 2, s.sz / s.sy / 2];
};`);
rep(`const BOX = { pad: SLEEK ? [0.2, 0.07] : hullBox('frigate', 0.2), cap: SLEEK ? [0.16, 0.07] : hullBox('cruiser', 0.16) };
const BOX_OF = { den: { pad: SLEEK ? [0.2, 0.07] : hullBox('transport', 0.2), cap: SLEEK ? [0.16, 0.07] : hullBox('destroyer', 0.16) } };`,
`const boxFor = (type, cap) => SLEEK ? [cap ? 0.16 : 0.2, 0.07]
  : hullBox(type === 'den' ? (cap ? 'destroyer' : 'transport') : cap ? 'cruiser' : 'frigate', cap ? 0.16 : 0.2);`);
rep("[kb, kh] = (BOX_OF[type] ?? BOX)[p.cap ? 'cap' : 'pad'],", "[kb, kh] = boxFor(type, p.cap),");
rep("  checkPoints(type, m, T, spec, scale, zTop, partVox, deckZ, onDeck);",
`  for (RACE of SLEEK ? [''] : RACES) checkPoints(type, m, T, spec, scale, zTop, partVox, deckZ, onDeck);`);
writeFileSync(p, t);

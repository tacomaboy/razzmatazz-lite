import { readFileSync, writeFileSync } from 'node:fs';
const p = 'tools/models/stations/check.mjs';
let t = readFileSync(p, 'utf8');
const a = "const PAD_LEN = 90, CAP_LEN = 250;";
const b = `const PAD_LEN = 90, CAP_LEN = 250;
/** The hull tried at each point, as fractions of its length: [half beam, half height]. The widest and
 *  tallest hull of the published fleet in the classes a point takes (pads: frigates; berths: cruisers;
 *  the den: transports and destroyers), so a wider fleet is caught here (ships/REDESIGN.md, phase 4).
 *  Never less than the sleek fleet's box (.2 / .16 and .07), which the stations were laid out for. */
const RACES = ['helios', 'nadir', 'vex', 'ossar', 'thyren', 'kaelos', 'morvak', 'dreyne', 'ixara'];
const hullBox = (cls, hb0) => {
  let hb = hb0, hh = 0.07;
  for (const r of RACES) {
    const f = \`public/models/\${r}_\${cls}.json\`;
    if (!existsSync(f)) continue;
    const s = JSON.parse(readFileSync(f, 'utf8'));
    hb = Math.max(hb, s.sx / s.sy / 2); hh = Math.max(hh, s.sz / s.sy / 2);
  }
  return [hb, hh];
};
const SLEEK = args.includes('--sleek-box');
const BOX = { pad: SLEEK ? [0.2, 0.07] : hullBox('frigate', 0.2), cap: SLEEK ? [0.16, 0.07] : hullBox('cruiser', 0.16) };
const BOX_OF = { den: { pad: SLEEK ? [0.2, 0.07] : hullBox('transport', 0.2), cap: SLEEK ? [0.16, 0.07] : hullBox('destroyer', 0.16) } };`;
if (!t.includes(a)) throw 1;
t = t.replace(a, b);
const c = "hl = len * 0.42, hb = len * (p.cap ? 0.16 : 0.2), hh = len * 0.07;";
if (!t.includes(c)) throw 2;
t = t.replace(c, "hl = len * 0.42, [kb, kh] = (BOX_OF[type] ?? BOX)[p.cap ? 'cap' : 'pad'], hb = len * kb, hh = len * kh;");
writeFileSync(p, t);

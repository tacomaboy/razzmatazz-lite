/**
 * Gallery: a new game's opening (src/ui/opening.ts), frame by frame: Razz asleep in the cabin,
 * the call coming in, sitting up as the lights come on, Ambrose Telk on the wall screen and the
 * replies, the walk out with the jacket and the case, and the starter ship page. A few frames
 * again at a narrow and a wide window, to check the layout holds.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { saveManifest, savePng, type Shot } from './common';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { Opening } from '../../src/ui/opening';
import { RACES } from '../../src/game/races';
import { beginUi } from '../../src/ui/menus';

for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

const shots: Shot[] = [];
const DT = 1 / 60;

function play(W: number, H: number, tag: string, only?: Set<string>, look: 'm' | 'f' = 'm', races = false): void {
  const fb = new FrameBuffer();
  fb.resize(W, H);
  const stacks = new StackRenderer(fb, new Camera());
  const op = new Opening();
  const frame = (): void => {
    fb.beginFrame();
    beginUi({ x: -100, y: -100, click: false });
    op.draw(fb, stacks, DT);
  };
  const run = (sec: number): void => { for (let i = 0; i < Math.round(sec / DT); i++) { op.update(DT); if (i % 4 === 0) frame(); } };
  const until = (pred: () => boolean): void => { for (let i = 0; i < 3000 && !pred(); i++) { op.update(DT); if (i % 4 === 0) frame(); } };
  const snap = (name: string, what: string): void => {
    if (only && !only.has(name) && !(races && name.startsWith('race_'))) return;
    frame();
    const file = `${tag}${name}`;
    savePng('opening', file, fb.color, W, H, 3);
    shots.push({ name: file, what, tags: { size: `${W}x${H}`, phase: op.phase } });
  };
  run(0.5); snap('00_look', 'The first page: two cards, MALE (picked, gold border) and FEMALE, each with Razz standing about at full size and the comms portrait at twice size; the story is the same either way.');
  op.pickLook('f'); run(0.3); snap('00_look_f', 'The FEMALE card picked: hair tied back in a tail, a teal top under the orange jacket.');
  // Each skin tone in turn, in the picked card's look: the swatch row, and Razz and the portrait redrawn.
  for (let i = 0; i < 6; i++) { op.pickTone(i); run(0.2); snap(`00_look_tone${i}`, `The skin row with tone ${i} picked (gold ring on its swatch, its name after the row); Razz and the comms portrait in that skin.`); }
  op.pickTone(3);
  op.pickLook(look);
  op.confirmLook();
  run(2.8); snap('01_asleep', 'Night: Razz asleep in the bunk under a duvet, the alarm clock blinking red, Zs rising, the location typed in at the top.');
  run(3.2); snap('02_ring', 'The wall screen lights up with INCOMING CALL, its lamp blinking red; Razz still asleep.');
  run(1.7); snap('03_stir', 'Razz stirs, eyes open, an arm over the face.');
  until(() => op.waiting); snap('04_grumble', 'Razz grumbles on the bottom panel (Razz portrait).');
  op.advance();
  run(0.2); snap('05_situp_a', 'Sitting up, frame 2: torso lifting from the mattress.');
  run(0.2); snap('05_situp_b', 'Sitting up, frame 3.');
  run(0.25); snap('05_situp_c', 'Lights flickering on.');
  run(0.4); snap('05_situp_d', 'Sat up in bed, the cabin lit.');
  until(() => op.waiting); snap('06_answer', 'Lit cabin: Razz sitting up in bed facing the ringing screen.');
  op.advance();
  run(0.3); snap('07_static', 'The screen flickers on with static.');
  run(0.9); snap('08_telk', 'Ambrose Telk on the wall screen at twice size, talking; his line types on the bottom panel.');
  let asks = 0;
  for (let k = 0; k < 40 && op.phase === 'call'; k++) {
    until(() => op.waiting);
    if (op.choosing) {
      asks++;
      snap(asks === 1 ? '09_ask1' : '11_ask2', 'Razz picks a reply to Telk (choices on the panel).');
      op.choose(asks === 1 ? 1 : 0);
      run(0.6);
      if (asks === 1) snap('10_reply', "Telk answers Razz's reply (YOU: shown above).");
      continue;
    }
    op.advance();
  }
  run(0.3); snap('12_hangup', 'The call ends: static collapsing to a line.');
  until(() => op.waiting); snap('13_think', 'Razz, alone again, says one line.');
  op.advance();
  run(0.2); snap('14_seated', 'Razz on the edge of the bunk, duvet thrown back.');
  run(0.6); snap('15_walk', 'Walking toward the jacket hook.');
  run(0.6); snap('16_jacket', 'Reaching for the jacket on its hook.');
  run(0.9); snap('17_walk_jacket', 'Walking right in the orange jacket.');
  run(0.9); snap('18_crouch', 'Crouching for the sealed case by the hatch.');
  run(0.9); snap('19_carry', 'Carrying the case to the hatch.');
  run(0.6); snap('20_hatch', 'The hatch open, Razz at the threshold.');
  run(0.5); snap('21_through', 'Razz stepping through into the dark.');
  until(() => op.phase === 'fade'); run(0.35); snap('22_fade', 'Fading to black.');
  until(() => op.phase === 'ship'); run(0.6); snap('23_ship', 'Helios background and shuttle on the turntable.');
  if (races) {
    for (const [i, race] of RACES.entries()) {
      op.pickRace(i);
      do {
        const page = op.racePage;
        snap(`race_${race.key}_${page + 1}`, `${race.name}, page ${page + 1}.`);
        op.handle({ pressed: (key) => key === 'ArrowRight' }, null);
        if (op.racePage === page) break;
      } while (true);
    }
  }
  op.pickRace(6); run(0.5); snap('23b_race_morvak', 'Morvak picked.');
  op.pickShip(0); run(0.5); snap('24_ship_fighter', 'The ship page: the Morvak fighter (the old scrapper).');
  op.pickShip(2); run(0.5); snap('25_ship_transport', 'The Ossar transport.');
  op.pickClass(9); run(0.5); snap('25b_ship_dreadnought', 'Any class: the Ossar dreadnought, with next to no money.');
  op.forward(); run(0.5); snap('26_difficulty', 'The difficulty page: NORMAL picked.');
  op.pickDifficulty(2); run(0.3); snap('27_difficulty_hard', 'HARD picked.');
}

play(480, 270, '', undefined, 'm', true);
play(360, 216, 'phone_', new Set(), 'm', true);
play(400, 243, 'narrow_', new Set(['01_asleep', '08_telk', '09_ask1', '23_ship', '25b_ship_dreadnought', '26_difficulty']));
play(640, 270, 'wide_', new Set(['00_look', '06_answer', '08_telk', '23_ship', '25b_ship_dreadnought', '26_difficulty']));
// The other look through the cabin: the same scenes with the female Razz.
play(480, 270, 'f_', new Set(['01_asleep', '04_grumble', '05_situp_d', '13_think', '16_jacket', '19_carry', '20_hatch']), 'f');
play(400, 243, 'narrow_', new Set(['00_look']));
saveManifest('opening', shots);
console.log(`${shots.length} pictures in gallery/opening`);

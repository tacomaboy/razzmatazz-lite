/**
 * Gallery: the flight's juice (game/juice.ts), over the seats' real scene (tools/gallery/seats.ts). The boost's
 * speed lines and field-of-view push in the chase view and the cockpit, the sight's flash on a kill (the HUD's
 * crosshair, the combiner's ring), and an enemy pilot's shout on the comms panel with its face on the dash's
 * COM screen. Writes gallery/juice/*.png.
 *
 *   npx rolldown tools/gallery/juice.ts --file .gallery/galleryjuice.mjs --platform node && node .gallery/galleryjuice.mjs
 */
import { savePng } from './common';
import { helm, mk, place, run, seatCam, seatCockpit, seatFb, setPose } from './seats';
import { VIEW_FIRST, VIEW_THIRD } from '../../src/game/cameraRig';
import { SpaceDust } from '../../src/render/backdrop';
import { drawCrosshair } from '../../src/ui/hud';
import { drawShout } from '../../src/ui/menus';
import { RACES } from '../../src/game/races';
import { hex } from '../../src/render/color';
import { pressPage, resetDash } from '../../src/ui/cockpit/pages';
import { resetFx } from '../../src/ui/cockpit/fx';
import { L_GREEN, M_BEAT, S_COM, sig } from '../../src/ui/cockpit/sig';
import { RACE_SHOUTS, PIRATE_SHOUTS } from '../../src/game/shoutLines';
import type { Shout } from '../../src/game/juice';
import type { World } from '../../src/game/world';

const W = 480, H = 270;
const fighter = place(mk(0, 0, 'helios_fighter', 1), 0, 0, 0);
const fake = { story: { speaker: '', line: -1 } } as unknown as World;
const dust = new SpaceDust(77, 84), more = new SpaceDust(91, 150);
const shot = (name: string): void => savePng('juice', name, seatFb.color, W, H);

/** The boost's lines, as main.ts draws them: every speck trailing back along her course (she flies north at 420 a second). */
const lines = (k: number) => (fb: typeof seatFb): void => {
  dust.draw(fb, seatCam, k, 0, 420);
  if (k > 0.02) more.draw(fb, seatCam, k, 0, 420);
};

// Chase view: calm, then boosting (about 9 degrees wider, the speck trails).
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_THIRD }, W, H, lines(0) as never);
shot('chase_calm');
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_THIRD, fovKick: 0.16 }, W, H, lines(1) as never);
shot('chase_boost');
// The cockpit: a smaller push and the same lines.
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_FIRST }, W, H, lines(0) as never);
shot('cockpit_calm');
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_FIRST, fovKick: 0.05 }, W, H, lines(1) as never);
shot('cockpit_boost');

// The kill flash: chase (the crosshair), at the start and a little way into it; cockpit (the combiner's ring).
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_THIRD }, W, H);
drawCrosshair(seatFb, W / 2 + 40, H / 2 - 30, 0);
shot('chase_sight');
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_THIRD }, W, H);
drawCrosshair(seatFb, W / 2 + 40, H / 2 - 30, 1);
shot('chase_kill_flash');
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_THIRD }, W, H);
drawCrosshair(seatFb, W / 2 + 40, H / 2 - 30, 0.55);
shot('chase_kill_flash_late');
seatCockpit.killFlash = 1;
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_FIRST }, W, H);
shot('cockpit_kill_flash');
seatCockpit.killFlash = 0.5;
run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_FIRST }, W, H);
shot('cockpit_kill_flash_late');
seatCockpit.killFlash = 0;

// Shouts: a Vex pilot and a raider in the chase view's comms panel; a Kaelos one in the cockpit (its face on the COM screen, the words in the gap).
const mkShout = (race: number, kind: 'engage' | 'hurt' | 'dying' | 'bighit', pirate: boolean): Shout => ({
  text: (pirate ? PIRATE_SHOUTS : RACE_SHOUTS[race])[kind][1], name: pirate ? 'RAIDER' : `${RACES[race].name} PILOT`, color: RACES[race].color, race, kind, born: 0, until: 2300,
});
for (const [name, race, kind, pirate] of [['shout_vex', 2, 'engage', false], ['shout_raider', 3, 'dying', true], ['shout_dreyne', 7, 'bighit', false]] as const) {
  run({ name: '', what: '', ship: fighter, me: helm, mode: VIEW_THIRD }, W, H);
  drawShout(seatFb, fake, mkShout(race, kind, pirate), 2000, 1 / 60, false);
  shot(`chase_${name}`);
}
const sh = mkShout(5, 'dying', false);
// (A shuttle's dash with nothing locked: its right screen turns to COM for a call, as in the dash gallery.)
const shuttle = place(mk(0, 1, 'helios_shuttle', 1), 0, 0, 0);
const lamps = new Uint8Array(16);
lamps[S_COM] = sig(M_BEAT, L_GREEN);
setPose((v, _s, k) => { v.target = undefined; v.lock = undefined; v.sig = lamps; if (k === 12) pressPage(1, 1); v.comm = k < 10 ? null : { face: `race${sh.race}`, name: sh.name, color: hex(sh.color), text: sh.text, chars: 99 }; });
for (let i = 0; i < 1; i++) run({ name: '', what: '', ship: shuttle, me: helm, mode: VIEW_FIRST, frames: 70, settle: true, settled: () => { resetFx(); resetDash(); } }, W, H);
drawShout(seatFb, fake, sh, 2000, 1 / 60, true);
shot('cockpit_shout_kaelos');
setPose(null);
console.log('wrote gallery/juice');

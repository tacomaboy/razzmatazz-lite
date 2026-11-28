/**
 * Gallery: the live dash (docs/dashboards.md). Poses a seat's dash with what a fight gives it (calm, fight,
 * hurt, warp: SHEET_POSE for the sheets), and stills of the screens answering: a lock, a hit from one side, a
 * missile ready, a call with the speaker's face, a badly hurt ship, every page in turn, a bridge in a fight, a
 * hauler, the warp, and the narrow and phone sizes. Part of `npm run gallery:cockpits` (DASH=1 alone: only these,
 * written to gallery/cockpits/dash_*.png).
 */
import { readFileSync } from 'node:fs';
import { savePng, type Shot } from './common';
import { drawCockpit, type CockpitView } from '../../src/ui/cockpit';
import { RACES, CLASSES } from '../../src/game/races';
import { hex } from '../../src/render/color';
import { FrameBuffer } from '../../src/render/framebuffer';
import { addVoxelFile, voxelModelTinted } from '../../src/game/shipModels';
import { mountBattery, type Ship } from '../../src/game/world';
import { VIEW_FIRST } from '../../src/game/cameraRig';
import { helm, mk, others, place, run, seatFb, setPose } from './seats';
import { dash, pressPage, resetDash, P_COM, P_CRG, P_DMG, P_SHIP, P_TGT, P_WPN } from '../../src/ui/cockpit/pages';
import { DROP_LEN, fx, resetFx } from '../../src/ui/cockpit/fx';
import {
  L_AMBER, L_CYAN, L_GOLD, L_GREEN, L_RED, M_BEAT, M_BLINK, M_ON, S_ARC, S_AUTO, S_BST, S_COM, S_ENG, S_FUEL, S_HUL, S_LOCK, S_MSL,
  S_PWR, S_SHD, S_SPC, S_WNG, S_WRP, sig,
} from '../../src/ui/cockpit/sig';

export type PoseName = 'calm' | 'fight' | 'hurt' | 'warp';

interface Script {
  /** The frame the lock starts building, and is complete (-1: never). */
  lockFrom?: number; lockAt?: number;
  /** Frames a hull hit lands on, and its bearing (radians off the nose, + starboard). */
  hits?: [number, number][];
  /** Hull share before and after the hits. */
  hull?: number; hullAfter?: number;
  /** A call: the frame it starts. */
  call?: number;
  /** Pages to turn by hand on a frame: [frame, screen, dir]. */
  press?: [number, number, number][];
  /** No target. */
  noTarget?: boolean;
  /** The frame the left screen drops out (a Morvak pilot thumps it back: a still timed to the thump). */
  dropAt?: number;
}

/** The data a fight gives the dash, filled into `v` frame by frame (a scene that plays out: a lock builds, hits land). */
export function poser(name: PoseName, ship: Ship, script: Script = {}): (v: CockpitView, s: Ship, k: number) => void {
  const tgt = others[0];
  const cls = ship.cls, bridge = cls >= 4, def = CLASSES[cls];
  const ring = new Float32Array(8);
  let hitN = 0;
  const S = new Uint8Array(16);
  const guns = [{ weapon: 0, pace: 2, next: 0 }, { weapon: 1, pace: 4, next: 0 }];
  const mounts = bridge ? ship.mounts.filter((m) => m.weapon >= 0).map((m, i) => ({ battery: mountBattery(m), reload: (i * 0.37) % 1 < 0.6 ? 1 : (i * 0.37) % 1, colour: 0, down: false })) : [];
  const hurt = name === 'hurt';
  const hull0 = script.hull ?? (hurt ? 0.24 : name === 'fight' ? 0.72 : 0.96);
  const hull1 = script.hullAfter ?? hull0;
  const feed = [
    { text: 'DOCKING CLEARANCE GRANTED', color: hex(0x6ff3ff), age: 9 },
    { text: 'CONTRACT: 12 MEDICINE TO KESTREL PORT', color: hex(0xf2d36b), age: 7 },
    { text: 'PATROL WING ON STATION', color: hex(0x8ab4ff), age: 5 },
    { text: 'ROGUE CLUTCH FRIGATE RETURNS FIRE', color: hex(0xff9a4a), age: 2 },
  ];
  const callText = 'RAZZ, THE CONVOY IS TWO MINUTES OUT. KEEP THEIR ESCORTS BUSY AND LEAVE THE FREIGHTERS TO ME.';
  const shieldAt = new Float32Array(8), ripAt = new Float32Array(8);
  return (v, s, k) => {
    const t = 12.3 + k / 60;
    v.dt = 1 / 60; v.time = t; v.beat = t * (116 / 60); v.pulse = true; v.line = v.beat * 4;
    v.heading = 0.6 + k * 0.002; v.model = s.inst.model;
    v.top = 100;
    v.speed = name === 'warp' ? 100 : name === 'calm' ? 45 : 78;
    const thrust = name === 'calm' ? 0.45 : 0.85;
    v.thrust = thrust; v.steer = name === 'fight' ? 0.45 : 0.1; v.set = 100 * thrust * (name === 'fight' && !bridge ? 1.5 : 1);
    v.turn = name === 'fight' ? 0.5 : 0.1;
    // Hits land on their frames; the hull drops with them.
    let hn = 0;
    for (const [f, b] of script.hits ?? (hurt ? [[2, -1.1], [9, 0.7], [16, -2.4], [24, 1.9], [31, -0.4]] as [number, number][] : name === 'fight' ? [[26, -1.3]] as [number, number][] : [])) {
      if (k < f) continue;
      if (hn >= hitN) { const o = (hitN & 3) * 2; ring[o] = b; ring[o + 1] = t; hitN++; }
      hn++;
    }
    const nHits = (script.hits ?? []).length || 1;
    const hf = hn ? hull0 + (hull1 - hull0) * Math.min(1, hn / nHits) : hull0;
    v.hullMax = def.hull; v.hull = def.hull * hf;
    v.shieldMax = def.shield; v.shield = def.shield * (hurt ? 0 : name === 'fight' ? 0.45 : 0.9);
    v.boost = name === 'fight' ? 0.55 : 1;
    v.hullHits = { ring, n: hitN, now: t };
    v.down = hurt ? ['shields', 'weapons'] : [];
    v.fuel = { n: name === 'warp' ? 2 : 5, max: 6 + cls };
    v.firing = name === 'fight' && k % 20 < 12; v.inArc = true; v.arc = bridge ? 0 : 0.5;
    v.guns = bridge ? [] : guns;
    if (!bridge) { guns[0].next = Math.floor(v.line / 2) * 2 + (v.firing ? 2 : 0); guns[1].next = Math.floor(v.line / 4) * 4 + (v.firing ? 4 : 0); }
    v.rack = bridge ? (ship.mounts.some((m) => m.weapon === 5) ? { n: 1, reload: 1, queued: false } : null) : { n: 2, reload: name === 'fight' ? 1 : 0.6, queued: false };
    // The lock builds over its frames.
    const lf = script.lockFrom ?? (name === 'fight' ? 0 : -1), la = script.lockAt ?? (name === 'fight' ? 20 : -1);
    const locking = lf >= 0 && k >= lf, done = la >= 0 && k >= la;
    v.lock = { t: done ? 1 : locking ? Math.min(0.99, (k - lf) / Math.max(1, la - lf)) : 0, on: locking, done };
    v.incoming = name === 'fight' ? { n: 1, at: new Float32Array([-700, 1100, 140, -320]) } : { n: 0, at: new Float32Array(4) };
    shieldAt[0] = -1.0; shieldAt[1] = (k % 24) / 60;
    v.shieldHits = name === 'fight' ? { n: 1, at: shieldAt } : { n: 0, at: shieldAt };
    // The target: an Ossar fighter crossing, seen from her quarter.
    if (name === 'warp' || name === 'calm' || script.noTarget) {
      v.target = null;
      v.nearest = name === 'calm' ? { b: -0.9, d: 2300 } : null;
    } else {
      ripAt[0] = 0.4; ripAt[1] = (k % 30) / 60;
      v.target = {
        label: 'ROGUE CLUTCH FIGHTER', dist: 820 - k * 3, hull: hurt ? 0.3 : 0.62, shield: hurt ? 0 : 0.35,
        ref: tgt, cls: tgt.cls, model: tgt.inst.model, aspect: 2.3 + k * 0.01, roll: 0.25, closing: 180, colour: hex(0xff4a4a),
        state: done ? 'lock' : locking ? 'locking' : '', ripples: { n: name === 'fight' ? 1 : 0, at: ripAt },
      };
    }
    v.mounts = mounts;
    for (const m of mounts) m.reload = Math.min(1, m.reload + (m.reload < 1 ? 1 / 90 : 0));
    v.wing = cls >= 8 ? { out: 2, size: 4, cd: 0, down: false } : null;
    const call = script.call ?? -1;
    v.comm = call >= 0 && k >= call ? { face: 'mara', name: 'MARA VANN', color: hex(0xf2d36b), text: callText, chars: Math.min(callText.length, (k - call) * 1.2) } : null;
    v.feed = feed;
    v.cargo = cls >= 1 && cls <= 3 ? { units: [0, 0.35, 0, 0.2, 0.08, 0.15, 0].map((f) => Math.round(f * def.cargo)), cap: def.cargo, dest: 'KESTREL PORT' } : null;
    v.warp = name === 'warp' ? { phase: 2, f: Math.min(1, 0.3 + k / 80), massLock: k % 120 > 60 } : null;
    v.special = { name: 'SPECIAL', state: name === 'fight' ? 'ready' : name === 'hurt' ? 'recharge' : 'ready', frac: name === 'hurt' ? 0.4 : 1, flash: 0 };
    v.auto = name === 'warp';
    // The lamps' signals, as main.ts sets them (ui/cockpit/feed.ts).
    S.fill(0);
    if (done) S[S_LOCK] = sig(M_ON, L_RED); else if (locking) S[S_LOCK] = sig(M_BEAT, L_AMBER);
    if (v.incoming.n) S[S_MSL] = sig(M_BLINK, L_RED);
    S[S_SHD] = v.shield <= 0 ? sig(M_BLINK, L_AMBER) : v.shield < v.shieldMax * 0.3 ? sig(M_BEAT, L_CYAN) : sig(M_ON, L_CYAN);
    if (hf < 0.3) S[S_HUL] = sig(M_BLINK, L_RED); else if (hf < 0.6) S[S_HUL] = sig(M_ON, L_AMBER);
    if (!bridge) S[S_ARC] = sig(M_ON, L_GREEN);
    S[S_BST] = name === 'fight' && !bridge ? sig(M_ON, L_GOLD) : v.boost < 1 ? sig(M_BEAT, L_GOLD) : 0;
    if (v.fuel.n < 3) S[S_FUEL] = sig(M_ON, L_AMBER);
    if (v.warp) S[S_WRP] = v.warp.massLock ? sig(M_BLINK, L_RED) : sig(M_BEAT, L_AMBER);
    S[S_SPC] = v.special.state === 'ready' ? sig(M_BEAT, L_GREEN) : 0;
    if (v.wing) S[S_WNG] = sig(M_ON, L_CYAN);
    if (v.comm) S[S_COM] = sig(M_BEAT, L_GREEN);
    if (v.auto) S[S_AUTO] = sig(M_ON, L_GREEN);
    S[S_PWR] = sig(M_ON, L_GREEN);
    S[S_ENG] = name === 'fight' ? sig(M_ON, L_GOLD) : sig(M_ON, L_GREEN);
    v.sig = S;
    for (const [f, sc, d] of script.press ?? []) if (k === f) pressPage(sc, d);
    if (k === script.dropAt) { fx.drop[0] = DROP_LEN; fx.dropT = fx.t; fx.thump = -1; }
  };
}

/** Pose every seat of a sheet (seats.ts SHEET_POSE). */
export function sheetPose(name: string, ship: Ship): void {
  resetFx(); resetDash();
  setPose(poser((['calm', 'fight', 'hurt', 'warp'].includes(name) ? name : 'fight') as PoseName, ship));
}

const need = ['helios_fighter', 'helios_shuttle', 'helios_transport', 'helios_freighter', 'helios_dreadnought', 'helios_carrier', 'ossar_fighter', 'morvak_fighter', 'kaelos_fighter', 'vex_fighter', 'vex_cruiser', 'dreyne_cruiser', 'nadir_fighter'];

/**
 * Every race's own ship on the left screen, SHIP and DMG, for each small hull (gallery/cockpits/dash_plans.png: a
 * row a race, a fighter, shuttle, transport and freighter across, each SHIP then DMG): the plans checked together.
 */
function planSheet(): void {
  const fbp = new FrameBuffer();
  const TW = 84, TH = 52, cols = 8, rows = RACES.length;
  const sheet = new Uint32Array(TW * cols * TH * rows).fill(0xff101010);
  for (let race = 0; race < rows; race++)
    for (let cls = 0; cls < 4; cls++) {
      const id = `${RACES[race].key}_${CLASSES[cls].key}`;
      addVoxelFile(readFileSync(`public/models/${id}.json`, 'utf8'));
      const model = voxelModelTinted(id, RACES[race].color)!;
      for (const page of [P_SHIP, P_DMG]) {
        resetFx(); resetDash();
        if (page === P_DMG) { fx.scars.set([-1.1, 0.6, 0.7, 0.5, 2.6, 0.4]); fx.scarN = 3; }
        const v: CockpitView = {
          race, cls, speed: 60, top: 100, hull: page === P_DMG ? 22 : 40, hullMax: 45, shield: 20, shieldMax: 25, boost: 0.7, time: 12.3,
          target: null, blips: [], range: 3000, map: null, turn: 0, thrust: 0, roll: 0, model, dt: 0, down: page === P_DMG ? ['shields'] : [],
        };
        fbp.resize(480, 270);
        for (let k = 0; k < 4; k++) {
          fbp.beginFrame(); fbp.color.fill(0xff000000);
          if (page === P_DMG) { dash.at[0] = 1; dash.hold[0] = 99; }
          drawCockpit(fbp, v, 1);
        }
        const x = dash.rects[0], y = dash.rects[1], w = Math.min(TW, dash.rects[2]), h = Math.min(TH, dash.rects[3]);
        const tx = (cls * 2 + (page === P_DMG ? 1 : 0)) * TW, ty = race * TH;
        for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) sheet[(ty + j) * TW * cols + tx + i] = fbp.color[(y + j) * 480 + x + i];
      }
    }
  savePng('cockpits', 'dash_plans', sheet, TW * cols, TH * rows, 3);
}

/** The stills of the screens answering (gallery/cockpits/dash_*.png). DASH=<regexp> (not 1): only the stills it matches. */
export function dashShots(shots: Shot[]): void {
  for (const m of need) addVoxelFile(readFileSync(`public/models/${m}.json`, 'utf8'));
  const only = process.env.DASH && process.env.DASH !== '1' ? new RegExp(process.env.DASH) : null;
  const want = (name: string): boolean => !only || only.test(name);
  if (want('dash_plans')) planSheet();
  const seat = (race: number, cls: number) => place(mk(race, cls, `${RACES[race].key}_${CLASSES[cls].key}`, 1), 0, 0, 0);
  const still = (name: string, what: string, ship: Ship, pose: PoseName, script: Script, frames = 60, W = 480, H = 270, turn = 0.3): void => {
    if (!want(name)) return;
    setPose(poser(pose, ship, script));
    run({ name, what, ship, me: helm, mode: VIEW_FIRST, turn, u: 0.2, frames, settle: true, settled: () => { resetFx(); resetDash(); } }, W, H);
    setPose(null);
    savePng('cockpits', name, seatFb.color, W, H);
    shots.push({ name, what: `The live dash: ${what}.`, tags: { dash: name } });
  };
  // A lock: the brackets close in step and burn red, the pipper closes, the target's picture on TGT, LOCK.
  still('dash_lock', 'a Helios fighter locks an Ossar fighter: TGT shows her live picture with closed red brackets and LOCK, the pipper on the combiner is red, the LCK cell is lit', seat(0, 0), 'fight', { lockFrom: 10, lockAt: 50, hits: [] }, 60);
  still('dash_locking', 'the same lock half built: amber brackets part way in, LOCKING blinking, the pipper wide', seat(0, 0), 'fight', { lockFrom: 10, lockAt: 70, hits: [] }, 40);
  // A hit from port: sparks off the left console, the left screen torn, the shield ring's tick, DMG by itself.
  still('dash_hit_port', 'a Kaelos fighter hit hard from port on the last frame: sparks fly off the left console, its screen tears and has turned to DMG with the newest scar pulsing; the scope rim flashes on the left', seat(5, 0), 'fight', { hits: [[59, -1.4]], hull: 0.8, hullAfter: 0.62 }, 60);
  // A missile ready: the WPN page by hand, the rack red with the lock held, the special READY.
  still('dash_missile_ready', 'a Nadir fighter with the WPN page turned by hand: each nose gun beat bar, the rack lit red (locked and loaded), the special READY on the beat', seat(1, 0), 'fight', { press: [[5, 0, 1], [6, 0, 1]] }, 60);
  // A call: the speaker's face on COM, a voice line, the words.
  still('dash_comm', 'a Helios shuttle takes a call: COM shows the speaker live (a face, a voice line, the words so far), the COM cell lit', seat(0, 1), 'calm', { call: 10 }, 70);
  // Badly hurt: scars, cracks, systems down, a screen out (a Morvak thumps it back).
  still('dash_hurt', 'a Helios fighter hit hard three times: the glass cracked, DMG turned up by itself, scarred, with shields and weapons down, HUL blinking red, the master caution lit', seat(0, 0), 'hurt', { hits: [[8, -1.1], [20, 0.7], [32, -2.4]], hull: 0.55, hullAfter: 0.22 }, 44);
  // (The television drops out on frame 40; the fist comes down a fifth of a second later and lands a quarter after that: the last frame.)
  still('dash_dropout', 'a Morvak fighter under 30%: the television is out (snow, the hull still read through it) and a gloved fist comes down to thump it back', seat(6, 0), 'hurt', { hits: [[4, -1.1], [8, 0.7], [12, -2.4], [16, 1.9], [20, -0.4]], hull: 0.34, hullAfter: 0.2, dropAt: 40 }, 66);
  // Each page, by hand (the stills dash_page_*.png).
  const pages: [string, number, number][] = [['ship', 0, P_SHIP], ['dmg', 0, P_DMG], ['wpn', 0, P_WPN], ['tgt', 1, P_TGT], ['com', 1, P_COM], ['crg', 1, P_CRG]];
  for (const [label, sc, page] of pages) {
    if (!want(`dash_page_${label}`)) continue;
    const ship = seat(0, label === 'crg' ? 1 : 0);
    resetFx(); resetDash();
    // (Turn to the page by hand once the seat's pages are known.)
    // (The other screen on another page than its first, so no two of these stills are the same picture.)
    const other = sc === 0 ? (label === 'ship' ? P_COM : P_TGT) : (label === 'tgt' ? P_WPN : label === 'com' ? P_DMG : P_SHIP);
    const turnTo = (): void => {
      const i = dash.pages[sc].indexOf(page), j = dash.pages[1 - sc].indexOf(other);
      if (i >= 0) dash.at[sc] = i; if (j >= 0) dash.at[1 - sc] = j; dash.hold[sc] = dash.hold[1 - sc] = 99;
    };
    const wrap = poser('fight', ship, { call: label === 'com' ? 5 : undefined, hits: [[20, -0.8]] });
    setPose((v, s, k) => { wrap(v, s, k); if (k >= 2) turnTo(); });
    run({ name: '', what: '', ship, me: helm, mode: VIEW_FIRST, turn: 0.3, u: 0.2, frames: 50, settle: true, settled: () => { resetFx(); resetDash(); } }, 480, 270);
    setPose(null);
    savePng('cockpits', `dash_page_${label}`, seatFb.color, 480, 270);
    shots.push({ name: `dash_page_${label}`, what: `The live dash: the ${label.toUpperCase()} page.`, tags: { dash: label } });
  }
  void P_TGT;
  // A bridge in a fight, a hauler, the warp, and the narrow and phone sizes.
  still('dash_bridge', 'a Helios dreadnought bridge in a fight: TAC and NAV/TGT on the side consoles, the plot table holds the target picture, stations show their roles, armrests live', seat(0, 9), 'fight', {}, 60);
  still('dash_carrier', 'a Helios carrier bridge: the LAUNCH and RECOVER boards read her wing', seat(0, 8), 'fight', {}, 40);
  still('dash_bridge_vex', "a Vex cruiser bridge: its scope on the right, so TAC is the right console's screen and NAV / TGT the left's; the station roles", seat(2, 6), 'fight', {}, 40);
  still('dash_bridge_dreyne', 'a Dreyne cruiser bridge (scope left), the station roles and side screens', seat(7, 6), 'fight', {}, 40);
  still('dash_transport', 'a Helios transport: the HOLD board and hold camera show the cargo, the overhead lamps read power, boost, engines, fuel, comms and lock; both hands on the yoke', seat(0, 2), 'fight', {}, 40);
  still('dash_freighter', 'a Helios freighter: the co-pilot console (ENG, SYS), the quadrant, the CRG page (turned to by hand: TGT, COM, CRG)', seat(0, 3), 'calm', { press: [[3, 1, 1], [4, 1, 1]] }, 40);
  still('dash_warp', 'a Helios fighter charging its warp drive under an autopilot: NAV rings closing, MASS LOCK, AUTO on the speed strip, the hand off the stick', seat(0, 0), 'warp', {}, 70);
  still('dash_narrow', 'a Helios fighter at 320 x 180 (narrow: one 52 px screen a pod)', seat(0, 0), 'fight', {}, 40, 320, 180);
  still('dash_phone', 'a Vex fighter at a phone\'s 507 x 234: both screens on the claw', seat(2, 0), 'fight', {}, 40, 507, 234);
  still('dash_ossar', 'an Ossar fighter in a fight: the compass reads her heading, the visor bezels', seat(3, 0), 'fight', {}, 40);
}

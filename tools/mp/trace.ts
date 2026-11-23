/**
 * A scripted single-player session with a trace of the whole world's state, for proving that a
 * change to the simulation has not moved single player: run it before and after and compare.
 * The script flies, fires, rolls, docks, trades, signs contracts and side jobs, outfits, fights,
 * warps, boards and captures a frigate, takes her helm, buys a carrier, breaches a reactor, is shot
 * down, takes a gate, saves and loads, and runs an escort. Everything is seeded, so two runs of
 * the same code give the same trace, line for line.
 *
 *   npm run trace:sp                       writes .gallery/sp-trace.txt and prints its digest
 *   npm run trace:sp -- new.txt old.txt    writes new.txt and compares it with old.txt
 *
 * The move to pilots was checked this way: this script, through an adapter for the old one-player
 * World, gave the same trace before and after. The script only touches the game through `api`.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World } from '../../src/game/world';
import { C_CARRIER, C_DESTROYER, C_FRIGATE } from '../../src/game/races';

/** How the script reaches the game. */
interface Api {
  mk(): any;
  /** The object that holds the player's own state: the local pilot. */
  P(w: any): any;
  ship(w: any): any;
  ctl(w: any, steer: number, thrust: number, boost: boolean, fire: boolean, missile: boolean, ax: number, ay: number, av: boolean): void;
  /** A world method that acts for the player. */
  act(w: any, name: string, ...args: any[]): any;
  /** A helper that is the player's own (cargoUsed, hardpoints, ...). */
  own(w: any, name: string, ...args: any[]): any;
  escorting(s: any): boolean;
  K: { C_FRIGATE: number; C_CARRIER: number; C_DESTROYER: number };
}

function run(api: Api): string[] {
  // The market restocks with Math.random: give both runs the same dice.
  let seed = 987654321;
  Math.random = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const out: string[] = [];
  const r3 = (v: number): number => Math.round(v * 1000) / 1000;
  let w = api.mk();
  let tickNo = 0;
  const snap = (tag: string): void => {
    const P = api.P(w), p = api.ship(w);
    let sx = 0, n = 0, hull = 0, ids = 0;
    for (const s of w.ships) { sx += s.x * 1.37 + s.y * 0.71 + s.heading * 11; hull += s.hull + s.shield * 0.5; n++; ids += s.inst.id * (s.alive ? 1 : 3) + (s.target ? s.target.inst.id * 0.01 : 0) + s.provoked * 0.1; }
    let bx = 0;
    for (const b of w.bolts) bx += b.x + b.y * 0.3 + b.dmg;
    let px = 0;
    for (const c of w.pickups) px += c.x + c.y;
    let rx = 0;
    for (const r of w.rocks) rx += r.x + r.y + r.hp;
    out.push([
      tag, tickNo, r3(w.time), `p ${r3(p.x)} ${r3(p.y)} ${r3(p.heading)} ${r3(p.vx)} ${r3(p.vy)} h${r3(p.hull)} s${r3(p.shield)} b${r3(p.boost)} a${p.alive ? 1 : 0} c${p.cls} r${p.race}`,
      `cr ${P.credits} k${P.kills} f${P.fuel} wc${r3(P.warpCool)} cargo ${P.cargo.join(',')} cost ${P.cargoCost.map(r3).join(',')}`,
      `st ${P.standing.map(r3).join(',')}`,
      `ships ${n} ${r3(sx)} ${r3(hull)} ${r3(ids)} bolts ${w.bolts.length} ${r3(bx)} pk ${w.pickups.length} ${r3(px)} rocks ${w.rocks.length} ${r3(rx)} parts ${w.particles.count}`,
      `wave ${w.wave} ${w.waveKills} sec ${w.sectorIndex} jump ${w.jump.phase} warp ${P.warp.phase} dock ${P.dockSeq.phase} ${P.docked ? P.docked.index : -1} board ${P.boardSeq.phase} lock ${P.lock ? P.lock.label : '-'} ${r3(P.lockT)} sel ${P.selected ? P.selected.label : '-'}`,
      `miss ${P.missions.map((m: any) => `${m.kind}:${m.progress}:${m.done ? 1 : 0}${m.failed ? 1 : 0}:${m.stage ?? 0}`).join('|')} tr ${P.tracked ? P.tracked.title : '-'} arm ${P.armory.map((f: any) => `${f.weapon}.${f.tier}`).join(',')} fits ${api.own(w, 'hardpoints').map((h: any) => (h.fit ? `${h.fit.weapon}.${h.fit.tier}` : '-')).join(',')}`,
      `story ${w.story.id} ${w.story.line} ${r3(w.story.timer)} msg ${P.messages.map((m: any) => m.text).join(' / ')}`,
      `man ${P.maneuver ? P.maneuver.kind : '-'} edge ${P.edgeHit ? r3(P.edgeHit.t) : '-'} aim ${P.aimInArc ? 1 : 0} gate ${P.gatePrompt ? 1 : 0} prompts ${P.dockPrompt ? P.dockPrompt.index : '-'} ${P.boardPrompt ? P.boardPrompt.label : '-'} ${P.commandPrompt ? P.commandPrompt.label : '-'} jam ${P.jammed ? 1 : 0} dead ${r3(P.deadTimer)}`,
    ].join(' ; '));
  };
  /** Controls for a tick, chosen by the script. */
  let script: (t: number) => [number, number, boolean, boolean, boolean, number, number, boolean] = () => [0, 0, false, false, false, 0, 0, false];
  let heal = false;
  const step = (n: number, every = 30): void => {
    for (let i = 0; i < n; i++) {
      const p = api.ship(w);
      if (heal && tickNo % 20 === 0 && p.alive) p.hull = p.hullMax;
      const c = script(tickNo);
      api.ctl(w, ...c);
      w.update(1 / 60);
      tickNo++;
      if (tickNo % every === 0) snap('t');
    }
  };
  const talk = (): void => {
    const s = w.story;
    for (let k = 0; k < 6; k++) {
      for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
      if (s.choosing) w.chooseReply(0);
    }
  };
  const nearestFoe = (): any => {
    const p = api.ship(w);
    let best: any = null, bd = 1e9;
    for (const s of w.ships) {
      if (s === p || !s.alive || !w.hostile(p, s)) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      if (d < bd) { bd = d; best = s; }
    }
    return best;
  };
  const fight = (t: number): [number, number, boolean, boolean, boolean, number, number, boolean] => {
    const p = api.ship(w), f = nearestFoe();
    if (!f) return [Math.sin(t * 0.02), 1, t % 300 < 80, false, false, 0, 0, false];
    const want = Math.atan2(f.x - p.x, f.y - p.y);
    let err = want - p.heading;
    while (err > Math.PI) err -= Math.PI * 2;
    while (err < -Math.PI) err += Math.PI * 2;
    const d = Math.hypot(f.x - p.x, f.y - p.y);
    return [Math.max(-1, Math.min(1, err * 2)), d > 260 ? 1 : 0.3, d > 900, d < 520, t % 40 === 0, f.x, f.y, true];
  };
  const dockAt = (st: any): void => {
    const p = api.ship(w);
    p.x = st.x + st.dockRange - 30; p.y = st.y; p.vx = p.vy = 0;
    script = () => [0, 0, false, false, false, 0, 0, false];
    step(3, 1);
    api.act(w, 'beginDock', st);
    for (let i = 0; i < 1200 && !api.P(w).docked; i++) step(1);
    snap('docked');
  };

  // ---- 1. a new game: the call, then free flight with every control exercised -----------------
  snap('start');
  api.act(w, 'chooseStarter', 6, 0);
  w.story.begin(['cold', 'suspicious', 'ship_fighter'], ['X']);
  talk();
  snap('talked');
  script = (t) => [Math.sin(t * 0.03), t % 400 < 330 ? 1 : -1, t % 200 < 90, t % 90 < 60, t % 70 === 0, api.ship(w).x + Math.sin(t * 0.011) * 300, api.ship(w).y + Math.cos(t * 0.013) * 300, t % 500 < 420];
  const calls: [number, string, number][] = [[100, 'roll', 1], [220, 'kick', 0], [340, 'jink', -1], [470, 'flip', 0], [600, 'roll', -1], [610, 'roll', 1], [900, 'jink', 1]];
  for (let i = 0; i < 1200; i++) {
    for (const [at, kind, dir] of calls) if (i === at) out.push(`maneuver ${kind} ${api.act(w, 'startManeuver', kind, dir)}`);
    if (i === 500) api.act(w, 'selectAt', api.ship(w).x + 50, api.ship(w).y + 50);
    step(1);
  }
  // ---- 2. dock, trade, contracts, a job, outfit, repairs, launch -------------------------------
  heal = true;
  const st0 = w.stations[0];
  dockAt(st0);
  const P0 = api.P(w);
  P0.credits += 6000;
  for (let g = 0; g < 6; g++) out.push(api.act(w, 'buy', g, 2));
  out.push(api.act(w, 'sell', 1, 1));
  out.push(`missions ${st0.missions.map((m: any) => m.kind).join(',')} jobs ${st0.jobs.map((m: any) => m.kind).join(',')}`);
  for (let k = 0; k < 4; k++) out.push(api.act(w, 'acceptMission', st0, 0));
  for (const j of [...st0.jobs]) out.push(api.act(w, 'takeJob', st0, j));
  out.push(api.act(w, 'fitGun', 0, { weapon: 1, tier: 1 }));
  out.push(api.act(w, 'buySpare', { weapon: 0, tier: 2 }));
  out.push(api.act(w, 'fitSpare', 1, 0));
  out.push(api.act(w, 'storeGun', 1));
  out.push(api.act(w, 'fitSpare', 1, 0));
  out.push(api.act(w, 'upgradeGun', 0, [{ weapon: 1, tier: 2 }]));
  api.ship(w).hull -= 20;
  out.push(`${api.act(w, 'repairCost')} ${api.act(w, 'repair')} ${api.act(w, 'refuelCost')} ${api.act(w, 'refuel')} ${api.act(w, 'buyRound', 25)}`);
  out.push(JSON.stringify(api.act(w, 'priceStats', 2)));
  out.push(JSON.stringify(api.act(w, 'warpTargets').map((t: any) => `${t.label}:${Math.round(t.x)}`)));
  snap('traded');
  step(120);
  api.act(w, 'undock');
  step(300);
  // ---- 3. a fight: raiders, locks, missiles, kills, pickups ------------------------------------
  {
    const p = api.ship(w);
    w.spawnPirates(3, p.x + 500, p.y + 200, p);
    script = fight;
    step(2400);
    snap('fought');
  }
  // ---- 4. the warp drive -----------------------------------------------------------------------
  {
    const ts = api.act(w, 'warpTargets');
    const t = ts.find((q: any) => q.kind === 'station' && !api.act(w, 'warpBlock', q)) ?? ts[ts.length - 1];
    out.push(`warp to ${t.label}: ${api.act(w, 'warpBlock', t)} fuel ${api.act(w, 'warpFuel', t)} locked ${api.act(w, 'massLocked')}`);
    for (const s of w.ships) if (s !== api.ship(w) && s.role >= 3) s.alive = false;
    step(2);
    api.act(w, 'startWarp', t);
    script = () => [0, 0, false, false, false, 0, 0, false];
    step(900);
    snap('warped');
  }
  // ---- 5. boarding, a prize, taking her helm ---------------------------------------------------
  {
    const p = api.ship(w);
    const [prey] = w.spawnPirates(1, p.x + 400, p.y, null, [api.K.C_FRIGATE]);
    prey.shield = 0; prey.shieldDelay = 60; prey.vx = prey.vy = 0;
    p.x = prey.x + prey.rad + p.rad + 40; p.y = prey.y; p.vx = p.vy = 0;
    step(4, 1);
    out.push(`boardable ${api.act(w, 'boardable', prey)} prompt ${api.P(w).boardPrompt ? api.P(w).boardPrompt.label : '-'}`);
    api.act(w, 'beginBoard', prey);
    for (let i = 0; i < 600 && !api.P(w).boarding; i++) step(1);
    snap('aboard');
    const b = api.P(w).boarding;
    if (b) {
      b.result.loot = 140;
      b.result.cargo.push([3, 4]);
      b.result.destroyed.push('engines');
      b.result.captured = true;
      api.act(w, 'endBoarding');
    }
    step(200);
    snap('cast off');
    const me = api.ship(w);
    me.x = prey.x + prey.rad + me.rad + 30; me.y = prey.y; me.vx = prey.vx; me.vy = prey.vy;
    step(3, 1);
    out.push(`command ${api.P(w).commandPrompt ? api.P(w).commandPrompt.label : '-'} sale ${api.own(w, 'hullSale')} tradeIn ${api.own(w, 'tradeIn')}`);
    if (api.P(w).commandPrompt) api.act(w, 'takeCommand', api.P(w).commandPrompt, true);
    snap('helm');
    const q = api.ship(w);
    w.spawnPirates(2, q.x + 500, q.y - 300, q);
    script = fight;
    step(1500);
    snap('frigate fight');
  }
  // ---- 6. a carrier and her wing, a reactor breach ---------------------------------------------
  {
    const yard = w.stations.find((s: any) => s.def.yard.length && s.lawful && !s.planet) ?? w.stations[0];
    for (const s of w.ships) if (s !== api.ship(w) && s.role >= 3) s.alive = false;
    dockAt(yard);
    api.P(w).credits += 900000;
    out.push(api.act(w, 'buyShip', yard.def.yard[0] ?? 0, api.K.C_CARRIER));
    api.act(w, 'undock');
    script = () => [0, 0.5, false, false, false, 0, 0, false];
    step(400);
    const q = api.ship(w);
    const gang = w.spawnPirates(3, q.x + 900, q.y + 300, q, [api.K.C_DESTROYER, 0, 0]);
    script = fight;
    step(1500);
    snap('carrier fight');
    const big = gang[0];
    if (big.alive) {
      big.shield = 0; big.shieldDelay = 60;
      const me = api.ship(w);
      me.x = big.x + big.rad + me.rad + 60; me.y = big.y; me.vx = big.vx; me.vy = big.vy;
      step(4, 1);
      api.act(w, 'beginBoard', big);
      for (let i = 0; i < 600 && !api.P(w).boarding; i++) step(1);
      const b = api.P(w).boarding;
      if (b) { b.result.overload = true; b.result.destroyed.push('reactor'); api.act(w, 'endBoarding'); }
      step(900);
      snap('breach');
    }
  }
  // ---- 7. shot down, and back ---------------------------------------------------------------------
  w.kill(api.ship(w), null);
  script = () => [0, 0, false, false, false, 0, 0, false];
  step(400);
  snap('respawned');
  // ---- 8. through the gate (the route itself is the story's to open) ------------------------------
  {
    const p = api.ship(w), g = w.gate;
    p.x = g.x; p.y = g.y; p.vx = p.vy = 0;
    step(5, 1);
    out.push(`gate prompt ${api.P(w).gatePrompt}`);
    api.act(w, 'requestJump');
    out.push(`menu ${w.jump.menu} unlocked ${[0, 1, 2, 3, 4].map((i) => w.unlocked(i)).join(',')}`);
    api.act(w, 'startJump', 1);
    step(60);
    w.jump.menu = false;
    w.loadSector(1, true);
    script = fight;
    step(1800);
    snap('ember reach');
  }
  // ---- 9. save, and load into a fresh world -------------------------------------------------------
  {
    const sorted = (v: any): any => (Array.isArray(v) ? v.map(sorted) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
    const save = JSON.parse(JSON.stringify(w.saveState()));
    save.at = 0;
    out.push(`save ${JSON.stringify(sorted(save))}`);
    w = api.mk();
    w.loadState(JSON.parse(JSON.stringify(save)));
    { const rs = JSON.parse(JSON.stringify(w.saveState())); rs.at = 0; out.push(`resave ${JSON.stringify(sorted(rs))}`); }
    snap('loaded');
    script = fight;
    step(900);
    const again = JSON.parse(JSON.stringify(w.saveState()));
    again.at = 0;
    out.push(`save2 ${JSON.stringify(sorted(again))}`);
    // An escort contract, if a station offers one: the freighter waits, sails, is ambushed.
    const st = w.stations.find((s: any) => s.lawful && !s.planet);
    dockAt(st);
    for (let k = 0; k < 5 && api.P(w).missions.filter((m: any) => !m.side).length < 3; k++) {
      const i = st.missions.findIndex((m: any) => m.kind === 'escort');
      out.push(api.act(w, 'acceptMission', st, Math.max(0, i)));
    }
    api.act(w, 'undock');
    script = (t) => {
      const f = w.ships.find((s: any) => s.alive && api.escorting(s));
      const p = api.ship(w);
      if (!f) return fight(t);
      const foe = nearestFoe();
      if (foe && Math.hypot(foe.x - p.x, foe.y - p.y) < 700) return fight(t);
      const want = Math.atan2(f.x - p.x, f.y - p.y);
      let err = want - p.heading;
      while (err > Math.PI) err -= Math.PI * 2;
      while (err < -Math.PI) err += Math.PI * 2;
      return [Math.max(-1, Math.min(1, err * 2)), Math.hypot(f.x - p.x, f.y - p.y) > 250 ? 1 : 0, false, false, false, 0, 0, false];
    };
    step(5400);
    snap('escort');
  }
  return out;
}

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as any).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());

/** Helpers that are the pilot's own rather than the world's. */
const OWN = new Set(['cargoUsed', 'paidFor', 'hardpoints', 'tradeIn', 'hullSale', 'arcOn']);
const text = run({
  mk: () => new World(models, stacks),
  P: (w) => w.local,
  ship: (w) => w.local.ship,
  ctl: (w, steer, thrust, boost, fire, missile, aimX, aimY, aimValid) => w.control(w.local, { steer, thrust, boost, fire, missile, aimX, aimY, aimValid }),
  act: (w, name, ...args) => w[name](w.local, ...args),
  own: (w, name, ...args) => (OWN.has(name) ? w.local[name](...args) : w[name](...args)),
  escorting: (s) => s.escortOf !== null,
  K: { C_FRIGATE, C_CARRIER, C_DESTROYER },
}).join('\n') + '\n';
const [outFile = '.gallery/sp-trace.txt', against] = process.argv.slice(2);
writeFileSync(outFile, text);
console.log(`${outFile}: ${text.split('\n').length - 1} lines, sha1 ${createHash('sha1').update(text).digest('hex')}`);
if (against) {
  const a = readFileSync(against, 'utf8').replace(/\r\n/g, '\n').split('\n'), b = text.split('\n');
  const i = b.findIndex((l, k) => l !== a[k]);
  if (i < 0 && a.length === b.length) console.log(`OK: the same as ${against}.`);
  else {
    console.error(`DIFFERENT from ${against} at line ${i + 1}:\n  was: ${(a[i] ?? '').slice(0, 400)}\n  now: ${(b[i] ?? '').slice(0, 400)}`);
    process.exit(1);
  }
}

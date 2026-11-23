import { readdirSync, readFileSync } from 'node:fs';
import { Camera } from '../../src/render/camera';
import { FrameBuffer } from '../../src/render/framebuffer';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { C_CRUISER, C_DREADNOUGHT, C_FRIGATE, CLASSES, R_HELIOS } from '../../src/game/races';
import { TURRET_SIZE } from '../../src/game/weapons';
import { World, type Ship } from '../../src/game/world';
import { SURFACES, surfaceIndexOf } from '../../src/world/surface';

// Two mirrors cover the ship under local autopilot and the same ship seen by another pilot.
export function flightTrials(shot?: (phase: string, ship: Ship) => void): number {
  class NodeImageData {
    data: Uint8ClampedArray;
    constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); }
  }
  (globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
  for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));
  const fb = new FrameBuffer();
  fb.resize(320, 180);
  const models = buildModels(), stacks = new StackRenderer(fb, new Camera());
  const dt = 1 / 60, a = { x: 0, y: 0, z: 0 }, b = { ...a };
  const gap = (): number => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
  let worst = 0;
  for (const cls of [C_FRIGATE, C_CRUISER, C_DREADNOUGHT]) {
    const host = new World(models, stacks, { multiplayer: true });
    const guest = new World(models, stacks, { mirror: true });
    const other = new World(models, stacks, { mirror: true });
    const pilot = host.host;
    const observer = host.addPilot({ name: 'OBSERVER' });
    pilot.credits = 1e9;
    host.buyShip(pilot, R_HELIOS, cls);
    const p = pilot.ship;
    if (p.cls !== cls || !p.mounts.some((m) => m.inst)) throw new Error('Warship missing turrets');
    guest.mirrorAuto = true;
    const sync = (world: World, localId: number): Ship => {
      const wire = host.sectorWire(), id = host.shipRef(p);
      if (!world.mirrorShipOf(id) || world.sectorIndex !== host.sectorIndex) {
        world.mirrorSector(wire, [host.shipWire(p), host.shipWire(observer.ship)], host.pilotWire(), localId);
      } else {
        world.mirrorWorld(wire);
        world.mirrorPilots(host.pilotWire(), localId);
      }
      world.mirrorDock(host.dockWire(pilot));
      const ship = world.mirrorShipOf(id);
      if (!ship) throw new Error('Mirror missing warship');
      return ship;
    };
    const error = (s: Ship): [number, number] => {
      if (s.cls !== cls || !s.mounts.some((m) => m.inst)) throw new Error('Missing warship turrets');
      let drift = 0, pose = 0;
      for (const m of s.mounts) if (m.inst) {
        stacks.localToWorld(s.inst, m.lx, m.ly, m.lz, a);
        b.x = m.inst.x; b.y = m.inst.y; b.z = m.inst.z;
        drift = Math.max(drift, gap());
        const k = TURRET_SIZE[s.cls];
        const co = Math.cos(m.yaw), si = Math.sin(m.yaw);
        for (const [lx, ly, lz] of [[1, 0, 0], [0, 1, 0], [0, 0, 1]]) {
          const dx = lx * co + ly * si, dy = ly * co - lx * si;
          stacks.localToWorld(s.inst, m.lx + dx * k, m.ly + dy * k, m.lz + lz * k, a);
          stacks.localToWorld(m.inst, lx, ly, lz, b);
          pose = Math.max(pose, gap());
        }
      }
      return [drift, pose];
    };
    const run = (phase: string, done: () => boolean): void => {
      const hivePhase = pilot.hiveSeq.phase;
      let mirrorHiveMoved = false;
      const peaks = [0, 0, 0, 0, 0, 0];
      let frame = 0;
      do {
        const local = sync(guest, pilot.id);
        const remote = sync(other, observer.id);
        host.update(dt);
        guest.update(dt);
        other.update(dt);
        const errors = [...error(p), ...error(local), ...error(remote)];
        errors.forEach((e, i) => peaks[i] = Math.max(peaks[i], e));
        if (++frame > 1800) throw new Error(`${phase} timed out`);
        if (guest.local.hiveSeq.phase === hivePhase && guest.local.hiveSeq.t > 0) mirrorHiveMoved = true;
        const d = phase === 'surface descent' ? host.descent : pilot.dockSeq;
        if (cls === C_CRUISER && (phase === 'berth' || phase === 'planet' || phase === 'surface descent') && d.phase === 2) {
          for (const percent of [25, 50, 75]) {
            const t = d.dur * percent / 100;
            if (d.t >= t && d.t - dt < t) shot?.(`${phase}-${percent}pct`, p);
          }
        }
      } while (!done());
      if (!shot && (phase === 'hive landing' || phase === 'hive lift') && !mirrorHiveMoved) throw new Error(`Mirror skipped ${phase}`);
      worst = Math.max(worst, ...peaks);
      console.log(`${CLASSES[cls].name} ${phase} (${frame} frames), host drift/pose ${peaks.slice(0, 2).map((e) => e.toFixed(6))}, local mirror ${peaks.slice(2, 4).map((e) => e.toFixed(6))}, remote mirror ${peaks.slice(4).map((e) => e.toFixed(6))}`);
    };
    const put = (x: number, y: number): void => {
      p.x = p.inst.x = x; p.y = p.inst.y = y; p.heading = p.inst.yaw = 0.8;
      p.vx = p.vy = 0;
      for (const world of [guest, other]) {
        const mirror = world.mirrorShipOf(host.shipRef(p));
        if (!mirror) continue;
        mirror.x = mirror.inst.x = x; mirror.y = mirror.inst.y = y;
        mirror.heading = mirror.inst.yaw = p.heading;
        mirror.vx = mirror.vy = 0;
      }
    };
    const dock = (planet: boolean): void => {
      for (const st of host.stations) {
        if (!!st.planet !== planet) continue;
        put(st.x + 250, st.y);
        host.beginDock(pilot, st);
        if (!pilot.dockSeq.phase) continue;
        const mode = pilot.dockSeq.mode;
        run(mode, () => !!pilot.docked);
        host.undock(pilot);
        run(`${mode} departure`, () => !pilot.berthed);
        return;
      }
      throw new Error('No available docking point');
    };
    dock(false);
    // Exercise pads even on hulls that normally only get offered a berth.
    if (p.takesBerth) { p.takesBerth = false; dock(false); p.takesBerth = true; }
    dock(true);
    pilot.descendPrompt = surfaceIndexOf(2, 'LUMEN SHARD');
    host.requestDescend(pilot);
    run('surface descent', () => host.descent.phase === 0 && !!host.surface);
    const site = SURFACES.find((s) => s.planet === 'LUMEN SHARD')!.hive!;
    put(site.x + 120, site.y);
    pilot.hivePrompt = true;
    host.beginHive(pilot);
    run('hive landing', () => pilot.hiveSeq.phase === 2);
    host.endBoarding(pilot);
    run('hive lift', () => pilot.hiveSeq.phase === 0);
    pilot.climbPrompt = true;
    host.requestClimb(pilot);
    run('surface climb', () => host.descent.phase === 0 && !host.surface);
  }
  return worst;
}

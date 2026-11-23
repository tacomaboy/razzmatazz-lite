/**
 * A scripted boarder for the multiplayer tests: one frame's command (Boarding.frame) toward a goal
 * on the deck, found with the interior's own path finding. It works on any interior (a shared one
 * on the host, for the host's own avatar, or a guest's mirror of one), reading it through `any`,
 * since what it needs (the deck, the doors, the hacking panel) is private to the game.
 */
import { FOOT_REST, type Boarding, type FootCommand } from '../../src/game/boarding';
import { TILE } from '../../src/game/boardingDeck';

/* eslint-disable @typescript-eslint/no-explicit-any */
export interface Goal {
  x: number;
  y: number;
  /** Press E when the prompt offers this (1 airlock, 3 locker, 4 bridge console, 5 pod, 6 item). Locked doors in the way are always hacked. */
  use?: number;
  /** Shoot at the goal once it is in sight. */
  shoot?: boolean;
}

const path = new Int32Array(512);

/** Whether a shot from (x0, y0) would reach (x1, y1) (or the tile it stands on) without stopping at cover on the way. */
function clearShot(b: any, x0: number, y0: number, x1: number, y1: number): boolean {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  const goal = b.tileAt(x1, y1);
  // (The muzzle is ahead of the body and off to one side: a shot from a doorway into its jamb never leaves.)
  const l = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / l, uy = (y1 - y0) / l;
  for (const [a, s] of [[2, 0], [4, 1.5], [4, -1.5], [5, 0]]) if (b.shotStop(x0 + ux * a - uy * s, y0 + uy * a + ux * s)) return false;
  for (let k = 1; k <= n; k++) {
    const x = x0 + ((x1 - x0) * k) / n, y = y0 + ((y1 - y0) * k) / n;
    if (b.tileAt(x, y) === goal) return true;
    if (b.shotStop(x, y)) return false;
  }
  return true;
}

/** The local boarder of an interior. */
export const meOf = (b: Boarding): { id: number; x: number; y: number; yaw: number; hp: number; suit: number; dead: boolean; tally: { kills: number; loot: number; cargo: [number, number][] } } => (b as any).me;

/** The walkable spot nearest a thing and the first step toward it: [x, y, steps], or null if there is no way. */
function toward(b: any, x0: number, y0: number, gx: number, gy: number): [number, number, number] | null {
  const d = b.deck;
  const cx = (i: number): number => ((i % d.W) + 0.5) * TILE, cy = (i: number): number => (((i / d.W) | 0) + 0.5) * TILE;
  let best: [number, number, number] | null = null;
  for (let oy = -1; oy <= 1; oy++)
    for (let ox = -1; ox <= 1; ox++) {
      const tx = gx + ox * TILE, ty = gy + oy * TILE;
      // (cellAt: a room reaches into the open edges of its thin walls, and a thing lying there is in that room.)
      if (b.cellAt(tx, ty) === b.cellAt(x0, y0)) return [gx, gy, 0];
      const n = b.findPath(x0, y0, tx, ty, path);
      if (n > 0 && (!best || n < best[2])) best = [cx(path[0]), cy(path[0]), n];
    }
  return best;
}

/**
 * One frame for the boarder of `b`: fight any crew in sight (with `fight`), else walk toward the
 * goal, hacking locked doors in the way and pressing E at what the goal names; the hacking panel's
 * keys are pressed as it asks for them. `f` is a frame counter (keys are pressed every few frames).
 */
export function botFrame(bb: Boarding, goal: Goal | null, f: number, fight = true): FootCommand {
  const b = bb as any, p = b.me;
  const c: FootCommand = { ...FOOT_REST };
  if (p.dead) return c;
  if (b.hack) {
    if (f % 4 === 0) c.key = b.hack.seq[b.hack.idx];
    return c;
  }
  if (b.logOpen) { c.use = f % 30 === 0; return c; }
  let tx = p.x, ty = p.y, fire = false, close = false;
  let foe: any = null, fd = 70;
  if (fight)
    for (const cr of b.crew) {
      if (cr.state >= 3) continue;
      const dd = Math.hypot(cr.x - p.x, cr.y - p.y);
      if (dd < fd && b.los(p.x, p.y, cr.x, cr.y)) { fd = dd; foe = cr; }
    }
  if (foe && !clearShot(b, p.x, p.y, foe.x, foe.y)) {
    // (Cover in the way: go round it to the foe rather than shoot the crate.)
    const s2 = toward(b, p.x, p.y, foe.x, foe.y);
    if (s2) { tx = s2[0]; ty = s2[1]; }
  } else if (foe) { tx = foe.x; ty = foe.y; fire = true; }
  else if (goal) {
    let step = toward(b, p.x, p.y, goal.x, goal.y);
    if (!step && b.hive) {
      // The hive: a membrane in the way is shot through; a sealed one wants its egg chamber's clutches shot first.
      let near: any = null, ns: [number, number, number] | null = null;
      for (const dr of b.doors) {
        if (!dr.locked) continue;
        const s2 = toward(b, p.x, p.y, dr.x, dr.y);
        if (s2 && (!ns || s2[2] < ns[2])) { ns = s2; near = dr; }
      }
      if (near && near.seal >= 0) {
        let cl: any = null, cs: [number, number, number] | null = null;
        for (const q of b.clutches) {
          if (q.burst || q.room !== near.seal) continue;
          const s2 = toward(b, p.x, p.y, q.x, q.y);
          if (s2 && (!cs || s2[2] < cs[2])) { cs = s2; cl = q; }
        }
        if (cl && cs) {
          tx = cs[0]; ty = cs[1];
          if (Math.hypot(cl.x - p.x, cl.y - p.y) < 40 && b.los(p.x, p.y, cl.x, cl.y) && clearShot(b, p.x, p.y, cl.x, cl.y)) { tx = cl.x; ty = cl.y; fire = true; close = true; }
        }
      } else if (near && ns) {
        tx = ns[0]; ty = ns[1];
        if (Math.hypot(near.x - p.x, near.y - p.y) < 30) { tx = near.x; ty = near.y; fire = true; close = true; }
      }
    } else if (!step)
      for (const dr of b.doors) {
        if (!dr.locked) continue;
        const s2 = toward(b, p.x, p.y, dr.x, dr.y);
        if (s2 && (!step || s2[2] < step[2])) step = s2;
      }
    if (step) { tx = step[0]; ty = step[1]; }
    if (goal.shoot && Math.hypot(goal.x - p.x, goal.y - p.y) < 45 && b.los(p.x, p.y, goal.x, goal.y)) { tx = goal.x; ty = goal.y; fire = true; }
  }
  const dx = tx - p.x, dy = ty - p.y, dl = Math.hypot(dx, dy);
  // (A clutch or a membrane is shot from close by: from across a chamber a jamb or a spire too often takes the shot.)
  if (dl > 0.8 && !(fire && dl < (close ? 11 : 26))) { c.ix = dx / dl; c.iy = dy / dl; }
  if (fire) { c.fire = true; c.aim = true; c.aimX = tx; c.aimY = ty; }
  if (f % 6 === 0 && typeof b.prompt === 'string' && b.prompt.startsWith('E') && (b.promptKind === 2 || (goal && goal.use === b.promptKind))) c.use = true;
  return c;
}

/** Where things are on a deck, for goals. */
export function spots(bb: Boarding): { hatch: Goal; console: Goal; lockers: Goal[]; pods: Goal[]; machine: (sys: number) => Goal | null; lockedDoors: { i: number; x: number; y: number }[] } {
  const b = bb as any, d = b.deck;
  const hx = ((d.hatch % d.W) + 0.5) * TILE, hy = (((d.hatch / d.W) | 0) + 0.5) * TILE;
  return {
    hatch: { x: hx, y: hy, use: 1 },
    console: { x: b.consoleInst.x, y: b.consoleInst.y, use: 4 },
    lockers: b.lockers.map((l: any) => ({ x: l.x, y: l.y, use: 3 })),
    pods: b.pods.map((l: any) => ({ x: l.x, y: l.y, use: 5 })),
    machine: (sys: number) => { const m = b.machines.find((q: any) => q.sys === sys); return m ? { x: m.x, y: m.y, shoot: true } : null; },
    lockedDoors: b.doors.map((dr: any, i: number) => ({ i, x: dr.x, y: dr.y, locked: dr.locked })).filter((q: any) => q.locked),
  };
}

/** A free spot on the deck beside a thing (to stand a boarder there by fiat): the nearest walkable tile's centre. */
export function standBy(bb: Boarding, x: number, y: number): [number, number] {
  const b = bb as any, d = b.deck;
  let best: [number, number] = [x, y], bd = Infinity;
  for (let oy = -2; oy <= 2; oy++)
    for (let ox = -2; ox <= 2; ox++) {
      const tx = Math.floor(x / TILE) + ox, ty = Math.floor(y / TILE) + oy;
      if (tx < 0 || ty < 0 || tx >= d.W || ty >= d.H) continue;
      const i = ty * d.W + tx;
      if (b.solidInset(i) >= 0) continue;
      // The near side of the tile (a body's width in from its edge): people are small, and reach with them.
      const m = TILE / 2 - 1.5;
      const px = (tx + 0.5) * TILE + Math.max(-m, Math.min(m, x - (tx + 0.5) * TILE));
      const py = (ty + 0.5) * TILE + Math.max(-m, Math.min(m, y - (ty + 0.5) * TILE)), dd = Math.hypot(px - x, py - y);
      if (dd < bd) { bd = dd; best = [px, py]; }
    }
  return best;
}

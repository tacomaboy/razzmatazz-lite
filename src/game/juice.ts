/**
 * The small things that make flying feel good, all of them render-side or local to one player (nothing here
 * touches the simulation, the sessions or the aim): the optional screen shake, the hit-stop's held picture,
 * the sight's flash on a kill, the boost's field-of-view kick, and the enemy pilots' shouts.
 */
import { RACES } from './races';
import { CONTACTS } from './story';
import { PIRATE_SHOUTS, RACE_SHOUTS, type ShoutKind } from './shoutLines';
import { ROLE_PIRATE, type Ship, type World } from './world';

/** The shake's biggest push on the screen centre (framebuffer pixels): a few pixels, never more. */
export const SHAKE_PX = 3;

/**
 * Decaying trauma, the usual way: events add to it, it drains in about half a second, and the push is its
 * square (so little knocks barely show and big ones bite). It moves the camera's screen centre only
 * (main.ts), never a ship or the aim, and when the option is off nothing is ever added.
 */
export class Shake {
  /** OPTIONS > SCREEN SHAKE: off unless the pilot turns it on. */
  on = false;
  trauma = 0;
  /** The push this frame (whole pixels). */
  x = 0;
  y = 0;
  add(amount: number): void {
    if (!this.on || !(amount > 0)) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }
  update(dt: number, t: number): void {
    if (!this.on) this.trauma = 0;
    this.trauma = Math.max(0, this.trauma - dt * 1.9);
    const k = this.trauma * this.trauma * SHAKE_PX;
    this.x = k > 0 ? Math.round(k * (Math.sin(t * 61) * 0.6 + Math.sin(t * 37 + 1.7) * 0.4)) : 0;
    this.y = k > 0 ? Math.round(k * (Math.sin(t * 53 + 0.4) * 0.6 + Math.sin(t * 29 + 2.9) * 0.4)) : 0;
  }
}

/** How long a kill holds the picture (ms). */
export const HITSTOP_MS = 60;

/**
 * The hit-stop: the PICTURE holds for a few frames when the pilot's own shot kills a ship. It is only asked
 * of the renderer (main.ts skips drawing while `held`): the world keeps updating, the net session keeps
 * ticking and the sound keeps playing, so co-op never waits on it.
 */
export class HitStop {
  until = 0;
  /** Holds asked for (tests count them). */
  count = 0;
  hold(now: number, ms = HITSTOP_MS): void {
    this.until = Math.max(this.until, now + ms);
    this.count++;
  }
  held(now: number): boolean { return now < this.until; }
}

/** One enemy pilot's line on the comms panel. */
export interface Shout { text: string; name: string; color: number; race: number; kind: ShoutKind; born: number; until: number }

/** At least this long between one shout and the next (ms), and how long one stays up. */
export const SHOUT_GAP = 7000;
export const SHOUT_SHOW = 2300;

/** A story contact on the comms panel: a shout never goes over (or instead of) that. */
export function storyBusy(world: World): boolean {
  return !!CONTACTS[world.story.speaker] && world.story.line >= 0;
}

export class Shouts {
  cur: Shout | null = null;
  private last = -1e9;
  private n = 0;
  /** Shouts shown / left unsaid (tests). */
  shown = 0;
  dropped = 0;

  /** A line from this ship's pilot, if the panel is free and it has been a while. Returns whether it went up. */
  offer(kind: ShoutKind, s: Ship, now: number, story: boolean): boolean {
    if (story || now - this.last < SHOUT_GAP) { this.dropped++; return false; }
    const bank = s.role >= ROLE_PIRATE && !s.tag ? PIRATE_SHOUTS : RACE_SHOUTS[s.race] ?? PIRATE_SHOUTS;
    const lines = bank[kind];
    if (!lines.length) return false;
    const text = lines[(this.n++ + s.inst.id) % lines.length];
    const pirate = bank === PIRATE_SHOUTS;
    this.cur = { text, name: pirate ? 'RAIDER' : `${RACES[s.race].name} PILOT`, color: RACES[s.race].color, race: s.race, kind, born: now, until: now + SHOUT_SHOW };
    this.last = now;
    this.shown++;
    return true;
  }

  /** The line on the panel now (none while a story contact speaks: story always wins). */
  get(now: number, story: boolean): Shout | null {
    if (this.cur && (story || now >= this.cur.until)) this.cur = null;
    return this.cur;
  }
}

/** What the scan remembers of one enemy ship: her hull, whether she was hunting the pilot, and a line she wants to say. */
interface Seen { frac: number; hunting: boolean; want: ShoutKind | null; wantAt: number }

/** A line that could not go up (the panel was busy) waits this long (ms) before it is dropped as stale. */
const WANT_MS = 4000;

/** A hit this big (of the hull and shield together) draws a gloat. */
const BIG_HIT = 0.1;
/** Enemies farther than this say nothing (world units). */
const SHOUT_RANGE = 1600;

export class Juice {
  readonly shake = new Shake();
  readonly stop = new HitStop();
  readonly shouts = new Shouts();
  /** The sight's flash on a kill, 1 fading to 0. */
  flash = 0;
  /** The boost's push on the field of view, 0..1 (eased). */
  boost = 0;
  private seen = new Map<Ship, Seen>();
  private hp = -1;
  private ship: Ship | null = null;

  /** The pilot's own kill (`big`: a capital, which is not held on). */
  kill(now: number, big: boolean): void {
    this.flash = 1;
    if (!big) this.stop.hold(now);
  }

  /** Ease the boost's kick and drain the flash. */
  update(dt: number, boosting: boolean): void {
    this.flash = Math.max(0, this.flash - dt * 4);
    this.boost += ((boosting ? 1 : 0) - this.boost) * (1 - Math.exp(-dt * (boosting ? 7 : 4)));
    if (this.boost < 0.002 && !boosting) this.boost = 0;
  }

  /**
   * What the enemy pilots around the pilot's ship are up to, once a frame: one that has just picked her out,
   * one that is badly hurt or about to die, one that has just landed a heavy hit on her. The most urgent of
   * them is offered as a shout (Shouts decides whether it is heard).
   */
  scan(world: World, p: Ship, now: number): void {
    const hpNow = p.hull + p.shield;
    const drop = this.ship === p && this.hp >= 0 ? this.hp - hpNow : 0;
    this.ship = p; this.hp = hpNow;
    // (Not in the flight sim: its drone is a target, not an enemy pilot.)
    if (!p.alive || world.tutorial) { this.seen.clear(); return; }
    let best: Ship | null = null, bestKind: ShoutKind = 'engage', bestRank = -1, bestD = Infinity, bestRec: Seen | null = null;
    const rank: Record<ShoutKind, number> = { engage: 0, hurt: 1, bighit: 2, dying: 3 };
    const big = drop / Math.max(1, p.hullMax + p.shieldMax) >= BIG_HIT;
    for (const s of world.ships) {
      if (!s.alive || s === p || s.pilot || s.drone || s.wing || s.fauna || s.captured || s.derelict || s.tag || s.overloadT >= 0) continue;
      const d = Math.hypot(s.x - p.x, s.y - p.y);
      let rec = this.seen.get(s);
      const frac = s.hull / Math.max(1, s.hullMax);
      if (!rec) { rec = { frac, hunting: false, want: null, wantAt: 0 }; this.seen.set(s, rec); }
      if (rec.want && now - rec.wantAt > WANT_MS) rec.want = null;
      if (d > SHOUT_RANGE || !world.hostile(s, p)) { rec.frac = frac; rec.hunting = false; rec.want = null; continue; }
      let kind: ShoutKind | null = null;
      if (rec.frac >= 0.15 && frac < 0.15) kind = 'dying';
      else if (big && s.target === p && d < 1200) kind = 'bighit';
      else if (rec.frac >= 0.4 && frac < 0.4 && s.hitT < 1.5) kind = 'hurt';
      else if (s.target === p && !rec.hunting) kind = 'engage';
      rec.hunting = s.target === p;
      rec.frac = frac;
      // (What she wants to say stands for a few seconds, if the panel is not free: then it is dropped, not said late.)
      if (kind && (!rec.want || rank[kind] >= rank[rec.want])) { rec.want = kind; rec.wantAt = now; }
      const want = rec.want;
      if (want && (rank[want] > bestRank || (rank[want] === bestRank && d < bestD))) { best = s; bestKind = want; bestRank = rank[want]; bestD = d; bestRec = rec; }
    }
    if (this.seen.size > 64) for (const s of this.seen.keys()) if (!s.alive) this.seen.delete(s);
    if (best && this.shouts.offer(bestKind, best, now, storyBusy(world)) && bestRec) bestRec.want = null;
  }
}

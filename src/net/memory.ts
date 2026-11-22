/**
 * A transport inside one process, for tests: a host and its guests joined by links of the same
 * shape as transport.ts, with a network between them that is made up. Reliable messages arrive in
 * order after the latency (and some jitter); unreliable ones arrive after it in whatever order the
 * jitter gives, or not at all. Nothing moves until `pump(now)` is called with the test's clock, so a
 * run is the same every time. Every message is turned to JSON and back, as on a real wire, and its
 * bytes are counted.
 */
import { MAX_MESSAGE, type Host, type Link } from './transport';

export interface MemoryConditions {
  /** One-way delay, and the most extra a message may take (ms). */
  latency: number;
  jitter: number;
  /** Chance an unreliable message is lost, 0..1. */
  loss: number;
}

/** Bytes and messages one end has sent, by channel. */
export interface LinkStats { reliable: number; unreliable: number; messages: number; lost: number; /** The longest message sent, and how many were too long to arrive. */ biggest: number; dropped: number }

/** Over every memory link in this process: the longest message sent, and how many were too long to arrive. */
export const memoryTotals = { biggest: 0, dropped: 0 };

class MemoryLink implements Link {
  open = true;
  onMessage: ((msg: unknown) => void) | null = null;
  onClose: (() => void) | null = null;
  other!: MemoryLink;
  readonly stats: LinkStats = { reliable: 0, unreliable: 0, messages: 0, lost: 0, biggest: 0, dropped: 0 };
  /** When the last reliable message is due: the next never arrives before it. */
  private lastDue = 0;

  constructor(readonly peer: string, private net: MemoryNet) {}

  send(msg: unknown, reliable = true): void {
    if (!this.open) return;
    const text = JSON.stringify(msg), c = this.net.conditions;
    this.stats.messages++;
    this.stats.biggest = Math.max(this.stats.biggest, text.length);
    memoryTotals.biggest = Math.max(memoryTotals.biggest, text.length);
    // (What a real link would drop unread: transport.ts.)
    if (text.length > MAX_MESSAGE) { this.stats.dropped++; memoryTotals.dropped++; return; }
    if (reliable) this.stats.reliable += text.length;
    else this.stats.unreliable += text.length;
    if (!reliable && this.net.rnd() < c.loss) { this.stats.lost++; return; }
    let due = this.net.now + c.latency + this.net.rnd() * c.jitter;
    if (reliable) { due = Math.max(due, this.lastDue); this.lastDue = due; }
    const to = this.other;
    this.net.post(due, () => { if (to.open) to.onMessage?.(JSON.parse(text)); });
  }

  close(): void {
    if (!this.open) return;
    this.open = false;
    const to = this.other;
    this.net.post(this.net.now + this.net.conditions.latency, () => to.ended());
    this.onClose?.();
  }

  ended(): void {
    if (!this.open) return;
    this.open = false;
    this.onClose?.();
  }
}

export class MemoryNet {
  now = 0;
  private queue: { due: number; n: number; fn: () => void }[] = [];
  private n = 0;
  private seed = 20261120;
  private hostEnd: Host | null = null;
  private links: MemoryLink[] = [];

  constructor(public conditions: MemoryConditions = { latency: 0, jitter: 0, loss: 0 }) {}

  /** The network's own dice (seeded: a run repeats). */
  rnd = (): number => {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  };

  post(due: number, fn: () => void): void {
    this.queue.push({ due, n: this.n++, fn });
  }

  /** Open a session. */
  host(code = 'MEMORY'): Host {
    const links = this.links;
    const host: Host = {
      code,
      onJoin: null,
      close: () => { for (const l of [...links]) if (l.peer !== 'host') l.close(); this.hostEnd = null; },
    };
    this.hostEnd = host;
    return host;
  }

  /** Join it: the guest's end of a new link (the host hears of its end at the next pump). */
  join(id = `guest${this.links.length / 2 + 1}`): Link {
    const host = this.hostEnd;
    if (!host) throw new Error('NO SESSION WITH THAT CODE');
    const atGuest = new MemoryLink('host', this), atHost = new MemoryLink(id, this);
    atGuest.other = atHost;
    atHost.other = atGuest;
    this.links.push(atHost, atGuest);
    this.post(this.now, () => host.onJoin?.(atHost));
    return atGuest;
  }

  /** What an end has sent: the host's end of a guest's link, or the guest's. */
  stats(guestLink: Link, end: 'host' | 'guest'): LinkStats {
    const l = guestLink as MemoryLink;
    return end === 'guest' ? l.stats : l.other.stats;
  }

  /** Move the clock to `now` and deliver everything due by then, in order. */
  pump(now: number): void {
    this.now = now;
    for (;;) {
      let best = -1;
      for (let i = 0; i < this.queue.length; i++) {
        const q = this.queue[i];
        if (q.due > now) continue;
        if (best < 0 || q.due < this.queue[best].due || (q.due === this.queue[best].due && q.n < this.queue[best].n)) best = i;
      }
      if (best < 0) return;
      const [q] = this.queue.splice(best, 1);
      q.fn();
    }
  }
}

/**
 * Clock sync: how far a guest's clock is from the host's. The guest pings, the host answers with its
 * own time, and the guest takes the sample with the shortest round trip (the one least smeared by
 * queuing) from the last several: offset = host time + half the round trip - guest time on arrival.
 * Re-sampled every few seconds, so drift and a changing route are followed.
 *
 * The music then starts its transport on the host's beat (see the protocol): every player's bar
 * lines and sixteenths line up to within a few milliseconds, so shots stay on the hi-hats for all.
 *
 * Times are performance.now() milliseconds on each side.
 */
export interface Ping { t: 'ping'; c: number }
export interface Pong { t: 'pong'; c: number; h: number }

export class ClockSync {
  /** Host time = guest time + offset (ms). */
  offset = 0;
  /** Round trip of the sample in use (ms); Infinity until the first answer. */
  rtt = Infinity;
  private samples: { rtt: number; offset: number }[] = [];
  private lastPing = -1e9;

  /** A ping to send now, or null if one went out recently (every 250 ms at first, then every 3 s). */
  ping(now: number): Ping | null {
    const every = this.samples.length < 6 ? 250 : 3000;
    if (now - this.lastPing < every) return null;
    this.lastPing = now;
    return { t: 'ping', c: now };
  }

  /** The host's answer to a ping. */
  pong(p: Pong, now: number): void {
    const rtt = now - p.c;
    if (rtt < 0 || rtt > 5000) return;
    this.samples.push({ rtt, offset: p.h + rtt / 2 - now });
    if (this.samples.length > 8) this.samples.shift();
    let best = this.samples[0];
    for (const s of this.samples) if (s.rtt < best.rtt) best = s;
    this.rtt = best.rtt;
    this.offset = best.offset;
  }

  get synced(): boolean {
    return this.samples.length >= 3;
  }

  /** Host time now, by this guest's clock. */
  hostNow(now: number): number {
    return now + this.offset;
  }
}

/** The host's side: answer a ping straight away. */
export function answerPing(p: Ping, now: number): Pong {
  return { t: 'pong', c: p.c, h: now };
}

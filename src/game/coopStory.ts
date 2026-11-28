/**
 * The story in a session (docs/coop-story.md): the host's campaign, played by the whole party. The host's
 * World runs the Story as in single player; this counts the party's say in it.
 *
 * - Replies: every pilot picks one. The count is taken when everyone has picked, or VOTE_SECONDS after the
 *   first pick: the reply most picked wins, a tie goes to the host's pick (if the host is in the tie; else the
 *   first of the tied replies on the list). A pilot who has not picked does not count.
 * - A decisive beat's READY prompt is a ready check: READY when every pilot has said READY, or once the
 *   host has said READY and READY_WAIT seconds have passed; NOT YET (or the concession) when a majority picks it
 *   (half the party, if the host is in that half). If everyone has answered, or the vote's clock runs out,
 *   and neither holds while the host has not said READY, the party is not ready: NOT YET.
 * - An interlude's CONTINUE THE STORY: it goes on when a majority of the party has asked (half, with the host).
 */
import type { CoopVotes } from './story';
import type { Pilot } from './pilot';
import type { World } from './world';

/** Seconds a vote runs from its first pick. */
export const VOTE_SECONDS = 20;
/** Seconds after the host's READY that a ready check starts the fight without the rest. */
export const READY_WAIT = 15;

export class CoopStory {
  /** Each pilot's pick (by pilot id), the channel's line count the vote is for, and its clocks. */
  private votes = new Map<number, number>();
  private key = -1;
  private left = -1;
  private hostT = -1;
  /** Pilots who have asked to go on (an interlude), and the interlude it was for. */
  private cont = new Set<number>();
  private contKey = '';
  /** Who was in the party last frame. */
  private ids = '';

  constructor(private w: World) {}

  /** The pilots who count: everyone flying in the session (not a wingman the world flies). */
  party(): Pilot[] {
    return this.w.storyParty();
  }

  /** A pilot picks reply `i` (again: their pick changes). False if there is nothing to pick. */
  vote(p: Pilot, i: number): boolean {
    const st = this.w.story;
    if (!st.choosing || !Number.isInteger(i) || i < 0 || i >= st.choices.length || !this.party().includes(p)) return false;
    this.sync();
    this.votes.set(p.id, i);
    if (this.left < 0) this.left = VOTE_SECONDS;
    // (The host's READY starts its own clock; saying READY again does not set it back.)
    if (st.readyCheck && p === this.w.host) this.hostT = i === 0 ? Math.max(0, this.hostT) : -1;
    this.decide();
    return true;
  }

  /** A pilot asks to CONTINUE THE STORY in an interlude. True if it was taken (the call may come now). */
  goOn(p: Pilot): boolean {
    const st = this.w.story;
    if (!st.interlude || !this.party().includes(p)) return false;
    this.syncCont();
    this.cont.add(p.id);
    const n = this.party().length, k = this.cont.size;
    if (k * 2 > n || (k * 2 === n && this.cont.has(this.w.host.id))) {
      if (!st.continueStory()) return false;
      this.cont.clear();
    }
    this.publish();
    return true;
  }

  /** Each frame: the clocks run, a count is taken when it is due, and every pilot is shown how it stands. */
  update(dt: number): void {
    // (A pilot who joins brings their purse: it is not what the party earned in an interlude.)
    const ids = this.party().map((p) => p.id).join();
    if (ids !== this.ids) { this.ids = ids; this.w.story.resetFunds(); }
    this.sync();
    this.syncCont();
    if (this.w.story.choosing && this.votes.size) {
      this.left = Math.max(0, this.left - dt);
      if (this.hostT >= 0) this.hostT += dt;
      this.decide();
    }
    this.publish();
  }

  /** Votes are for one set of replies: a new set (or none) starts afresh; pilots who left no longer count. */
  private sync(): void {
    const st = this.w.story;
    const key = st.choosing ? st.serial : -1;
    if (key !== this.key) { this.key = key; this.votes.clear(); this.left = -1; this.hostT = -1; }
    const ids = new Set(this.party().map((p) => p.id));
    for (const id of [...this.votes.keys()]) if (!ids.has(id)) this.votes.delete(id);
  }

  private syncCont(): void {
    const st = this.w.story, key = st.interlude ? `${st.id}` : '';
    if (key !== this.contKey) { this.contKey = key; this.cont.clear(); }
    const ids = new Set(this.party().map((p) => p.id));
    for (const id of [...this.cont]) if (!ids.has(id)) this.cont.delete(id);
  }

  /** The reply the votes settle on now, or -1 (not yet). */
  pick(): number {
    const st = this.w.story;
    if (!st.choosing || !this.votes.size) return -1;
    const n = this.party().length, hostVote = this.votes.get(this.w.host.id) ?? -1;
    const tally = st.choices.map(() => 0);
    for (const v of this.votes.values()) if (v < tally.length) tally[v]++;
    const all = this.votes.size >= n, timeUp = this.left <= 0;
    if (st.readyCheck) {
      const most = (k: number): boolean => tally[k] * 2 > n || (tally[k] * 2 === n && hostVote === k);
      if (most(1)) return 1;
      if (tally.length > 2 && most(2)) return 2;
      if (tally[0] >= n) return 0;
      if (hostVote === 0) return this.hostT >= READY_WAIT || timeUp ? 0 : -1;
      return all || timeUp ? 1 : -1;
    }
    if (!all && !timeUp) return -1;
    const top = Math.max(...tally);
    const tied = tally.map((c, i) => (c === top ? i : -1)).filter((i) => i >= 0);
    return tied.includes(hostVote) ? hostVote : tied[0];
  }

  private decide(): void {
    const i = this.pick();
    if (i < 0) return;
    this.votes.clear();
    this.key = -1;
    this.left = this.hostT = -1;
    this.w.chooseReply(i);
  }

  /** How the votes stand, on the story for every pilot's screen (it goes out with the channel). */
  private publish(): void {
    const st = this.w.story;
    const v: CoopVotes = {
      votes: [...this.votes.entries()],
      left: this.votes.size ? Math.ceil(this.left) : -1,
      hostReady: st.readyCheck && this.hostT >= 0 ? Math.max(0, Math.ceil(READY_WAIT - this.hostT)) : -1,
      cont: [...this.cont],
      party: this.party().length,
    };
    st.coop = v;
  }
}

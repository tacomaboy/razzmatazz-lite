/**
 * The signaling service's rooms, in memory: one per session code, holding guests' offers until the
 * host collects them and the host's answers until each guest collects its own. No game traffic goes
 * through here, only the two connection descriptions per guest. The HTTP API is described in
 * src/net/signal.ts; the dev server serves it (vite.config.ts), and the deployed Worker wraps the
 * same class (worker.ts).
 *
 * On the open internet a session code is not much of a secret (friends pass it around, and there are
 * only about a billion), so it only lets a guest knock. Everything a host does (collect the offers,
 * which carry guests' network addresses; answer them; close the room) needs the host's token, a
 * random secret the room hands out once, when it is opened. A code that is in use cannot be opened
 * again (except by its own host, with that token: a reloaded page takes its session's code back), and each caller's address is held to a few failed lookups (so codes cannot be guessed in
 * bulk), a few new rooms and a steady rate of calls. What the rooms hold is capped too (an offer's size,
 * how many wait in a room, and how much all rooms hold together), so the object's memory cannot be filled.
 */
import { addressKey } from './address';

interface Room { opened: number; touched: number; n: number; token: string; offers: { n: number; id: string; sdp: string; t: number }[]; answers: Map<string, { sdp: string; t: number }> }

export interface Reply { status: number; json?: unknown }

/** Who is calling: the host's token if they sent one, and their network address (for the limits). */
export interface Caller { token?: string | null; ip?: string | null }

const CODE = /^[A-Z2-9]{6}$/, ID = /^[a-f0-9]{8,32}$/;
/** Rooms and their messages go stale: a room after two hours untouched, an offer or answer after two minutes. */
const ROOM_TTL = 2 * 3600e3, MSG_TTL = 120e3;
/** Session descriptions are a few kilobytes (one that lists every network path of a busy machine: under ten); anything bigger is not one. */
export const MAX_SDP = 16 * 1024;
/** The largest body a room call may have: an offer or an answer as JSON (its line breaks escaped), with room to spare. */
export const ROOM_BODY_MAX = 2 * MAX_SDP + 1024;
/** Rooms open at once (each is a few kilobytes at most), and offers (or answers) waiting in one: a session has at most three guests. */
const MAX_ROOMS = 5000, MAX_WAITING = 8;
/**
 * Characters of session descriptions held in all rooms together (about 8 MB in memory; real use is a
 * few dozen kilobytes). Past it, new offers and answers are refused (503) until stale ones go, so no
 * flood of them, from however many addresses, can fill the object's memory (128 MB).
 */
const MAX_HELD = 4 * 1024 * 1024;
/**
 * Per caller address, in fixed windows: calls of any kind (a host polls about 90 a minute, a guest
 * joining about 120; a household may do both at once), rooms opened, and lookups of a code with no
 * room (a guest mistyping is a few; guessing codes is thousands).
 */
const CALLS = { n: 900, ms: 60e3 }, OPENS = { n: 20, ms: 10 * 60e3 }, MISSES = { n: 30, ms: 10 * 60e3 };

interface Budget { callsT: number; calls: number; opensT: number; opens: number; missesT: number; misses: number }

/** A random secret, as hex. */
function secret(bytes = 16): string {
  const b = new Uint8Array(bytes);
  globalThis.crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
}

/** String comparison that takes as long for a near miss as for a far one. */
function same(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

export class Rooms {
  private rooms = new Map<string, Room>();
  private budgets = new Map<string, Budget>();
  private swept = 0;
  /** Characters of offers and answers held (counted afresh at each sweep; only added to between). */
  private held = 0;

  handle(method: string, op: string, q: URLSearchParams, body: unknown, now = Date.now(), caller: Caller = {}): Reply {
    this.sweep(now);
    // (No address: a test, or the dev server on this machine. One shared budget.)
    // (An IPv6 caller is held by its /64 network: tools/signal/address.ts.)
    const who = this.budget(addressKey(caller.ip || '-'), now);
    if (++who.calls > CALLS.n) return { status: 429, json: { error: 'too many calls' } };
    if (who.misses >= MISSES.n) return { status: 429, json: { error: 'too many tries' } };
    const code = q.get('code') ?? '';
    if (!CODE.test(code)) return { status: 400, json: { error: 'bad code' } };
    let room = this.rooms.get(code);
    if (op === 'open' && method === 'POST') {
      if (room) {
        // The host that opened it, back after a reload with the token it was given: theirs again,
        // emptied of what was waiting for the page that went away.
        if (typeof caller.token === 'string' && same(caller.token, room.token)) {
          room.touched = now;
          room.offers = [];
          room.answers.clear();
          return { status: 200, json: { ok: true, token: room.token } };
        }
        return { status: 409, json: { error: 'code in use' } };
      }
      if (++who.opens > OPENS.n) return { status: 429, json: { error: 'too many sessions' } };
      if (this.rooms.size >= MAX_ROOMS) return { status: 503, json: { error: 'busy' } };
      room = { opened: now, touched: now, n: 0, token: secret(), offers: [], answers: new Map() };
      this.rooms.set(code, room);
      return { status: 200, json: { ok: true, token: room.token } };
    }
    if (!room) {
      who.misses++;
      return { status: 404, json: { error: 'no such session' } };
    }
    const host = typeof caller.token === 'string' && same(caller.token, room.token);
    const hostOnly = (op === 'close' && method === 'POST') || (op === 'offers' && method === 'GET') || (op === 'answer' && method === 'POST');
    if (hostOnly && !host) return { status: 403, json: { error: 'not the host' } };
    room.touched = now;
    if (op === 'close' && method === 'POST') {
      this.rooms.delete(code);
      return { status: 200, json: { ok: true } };
    }
    const b = (body ?? {}) as { id?: unknown; sdp?: unknown };
    const valid = typeof b.id === 'string' && ID.test(b.id) && typeof b.sdp === 'string' && b.sdp.length <= MAX_SDP;
    if (op === 'offer' && method === 'POST') {
      if (!valid) return { status: 400, json: { error: 'bad offer' } };
      if (room.offers.length >= MAX_WAITING) return { status: 429, json: { error: 'too many guests waiting' } };
      if (!this.hold((b.sdp as string).length)) return { status: 503, json: { error: 'busy' } };
      room.offers.push({ n: ++room.n, id: b.id as string, sdp: b.sdp as string, t: now });
      return { status: 200, json: { ok: true } };
    }
    if (op === 'offers' && method === 'GET') {
      const after = Number(q.get('after') ?? 0) || 0;
      return { status: 200, json: { offers: room.offers.filter((o) => o.n > after).map(({ n, id, sdp }) => ({ n, id, sdp })) } };
    }
    if (op === 'answer' && method === 'POST') {
      if (!valid) return { status: 400, json: { error: 'bad answer' } };
      if (!room.answers.has(b.id as string) && room.answers.size >= MAX_WAITING) return { status: 429, json: { error: 'too many answers waiting' } };
      if (!this.hold((b.sdp as string).length)) return { status: 503, json: { error: 'busy' } };
      room.answers.set(b.id as string, { sdp: b.sdp as string, t: now });
      room.offers = room.offers.filter((o) => o.id !== b.id);
      return { status: 200, json: { ok: true } };
    }
    if (op === 'answer' && method === 'GET') {
      const id = q.get('id') ?? '';
      const a = ID.test(id) ? room.answers.get(id) : undefined;
      if (!a) return { status: 204 };
      room.answers.delete(id);
      return { status: 200, json: { sdp: a.sdp } };
    }
    return { status: 405, json: { error: 'no such call' } };
  }

  /** How many rooms are open (for tests). */
  get size(): number {
    return this.rooms.size;
  }

  /** Room for this many more characters of offers and answers in all? Then they are counted as held. */
  private hold(chars: number): boolean {
    if (this.held + chars > MAX_HELD) return false;
    this.held += chars;
    return true;
  }

  /** A caller's budget, its windows started afresh where they have run out. */
  private budget(ip: string, now: number): Budget {
    let b = this.budgets.get(ip);
    if (!b) {
      b = { callsT: now, calls: 0, opensT: now, opens: 0, missesT: now, misses: 0 };
      this.budgets.set(ip, b);
    }
    if (now - b.callsT >= CALLS.ms) { b.callsT = now; b.calls = 0; }
    if (now - b.opensT >= OPENS.ms) { b.opensT = now; b.opens = 0; }
    if (now - b.missesT >= MISSES.ms) { b.missesT = now; b.misses = 0; }
    return b;
  }

  private sweep(now: number): void {
    // (At most once a second: every call would otherwise walk every room.)
    if (now - this.swept < 1000 && now >= this.swept) return;
    this.swept = now;
    let held = 0;
    for (const [code, r] of this.rooms) {
      if (now - r.touched > ROOM_TTL) { this.rooms.delete(code); continue; }
      r.offers = r.offers.filter((o) => now - o.t < MSG_TTL);
      for (const [id, a] of r.answers) if (now - a.t > MSG_TTL) r.answers.delete(id);
      for (const o of r.offers) held += o.sdp.length;
      for (const a of r.answers.values()) held += a.sdp.length;
    }
    this.held = held;
    const old = Math.max(CALLS.ms, OPENS.ms, MISSES.ms);
    for (const [ip, b] of this.budgets) if (now - Math.max(b.callsT, b.opensT, b.missesT) > old) this.budgets.delete(ip);
  }
}

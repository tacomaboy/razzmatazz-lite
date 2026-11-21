/**
 * The signaling service's rooms, in memory: one per session code, holding guests' offers until the
 * host collects them and the host's answers until each guest collects its own. No game traffic goes
 * through here, only the two connection descriptions per guest. The HTTP API is described in
 * src/net/signal.ts; the dev server serves it (vite.config.ts), and a deployed service can wrap the
 * same class.
 */
interface Room { opened: number; touched: number; n: number; offers: { n: number; id: string; sdp: string; t: number }[]; answers: Map<string, { sdp: string; t: number }> }

export interface Reply { status: number; json?: unknown }

const CODE = /^[A-Z2-9]{6}$/, ID = /^[a-f0-9]{8,32}$/;
/** Rooms and their messages go stale: a room after two hours untouched, an offer or answer after two minutes. */
const ROOM_TTL = 2 * 3600e3, MSG_TTL = 120e3;
/** Session descriptions are a few kilobytes; anything far bigger is not one. */
const MAX_SDP = 64 * 1024;

export class Rooms {
  private rooms = new Map<string, Room>();

  handle(method: string, op: string, q: URLSearchParams, body: unknown, now = Date.now()): Reply {
    this.sweep(now);
    const code = q.get('code') ?? '';
    if (!CODE.test(code)) return { status: 400, json: { error: 'bad code' } };
    let room = this.rooms.get(code);
    if (op === 'open' && method === 'POST') {
      this.rooms.set(code, { opened: now, touched: now, n: 0, offers: [], answers: new Map() });
      return { status: 200, json: { ok: true } };
    }
    if (!room) return { status: 404, json: { error: 'no such session' } };
    room.touched = now;
    if (op === 'close' && method === 'POST') {
      this.rooms.delete(code);
      return { status: 200, json: { ok: true } };
    }
    const b = (body ?? {}) as { id?: string; sdp?: string };
    if (op === 'offer' && method === 'POST') {
      if (!b.id || !ID.test(b.id) || typeof b.sdp !== 'string' || b.sdp.length > MAX_SDP) return { status: 400, json: { error: 'bad offer' } };
      if (room.offers.length > 32) return { status: 429, json: { error: 'too many guests waiting' } };
      room.offers.push({ n: ++room.n, id: b.id, sdp: b.sdp, t: now });
      return { status: 200, json: { ok: true } };
    }
    if (op === 'offers' && method === 'GET') {
      const after = Number(q.get('after') ?? 0) || 0;
      return { status: 200, json: { offers: room.offers.filter((o) => o.n > after).map(({ n, id, sdp }) => ({ n, id, sdp })) } };
    }
    if (op === 'answer' && method === 'POST') {
      if (!b.id || !ID.test(b.id) || typeof b.sdp !== 'string' || b.sdp.length > MAX_SDP) return { status: 400, json: { error: 'bad answer' } };
      room.answers.set(b.id, { sdp: b.sdp, t: now });
      room.offers = room.offers.filter((o) => o.id !== b.id);
      return { status: 200, json: { ok: true } };
    }
    if (op === 'answer' && method === 'GET') {
      const id = q.get('id') ?? '';
      const a = room.answers.get(id);
      if (!a) return { status: 204 };
      room.answers.delete(id);
      return { status: 200, json: { sdp: a.sdp } };
    }
    return { status: 405, json: { error: 'no such call' } };
  }

  private sweep(now: number): void {
    for (const [code, r] of this.rooms) {
      if (now - r.touched > ROOM_TTL) { this.rooms.delete(code); continue; }
      r.offers = r.offers.filter((o) => now - o.t < MSG_TTL);
      for (const [id, a] of r.answers) if (now - a.t > MSG_TTL) r.answers.delete(id);
    }
  }
}

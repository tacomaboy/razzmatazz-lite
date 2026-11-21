/**
 * The game on the internet, as one Cloudflare Worker (wrangler.toml at the repository root): the
 * built game (dist/) served as static assets, and the signaling API at /signal/* (the same small API
 * the dev server serves; see src/net/signal.ts), held in one Durable Object so every call sees the
 * same rooms. Being on the game's own address, the API needs no cross-site permissions at all, and
 * calls from any other site are refused. Rooms are in memory only; if the object is evicted while
 * idle, open sessions simply have to be hosted again.
 *
 * Static files get their security headers from public/_headers; the API's replies get theirs here.
 * See docs/hosting.md.
 */
import { Rooms } from './rooms';

interface Env {
  ROOMS: DurableObjectNamespace;
  ASSETS: { fetch(req: Request): Promise<Response> };
}

// Minimal Workers types, so this file does not need the workers type package to read.
interface DurableObjectNamespace { idFromName(name: string): unknown; get(id: unknown): { fetch(req: Request): Promise<Response> } }

/** What every reply from the API carries. */
const API_HEADERS: Record<string, string> = {
  'content-type': 'application/json',
  'cache-control': 'no-store',
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'no-referrer',
};

function reply(status: number, json?: unknown): Response {
  return new Response(json === undefined ? null : JSON.stringify(json), { status, headers: API_HEADERS });
}

export class SignalRooms {
  private rooms = new Rooms();
  constructor(_state: unknown, _env: Env) {}

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const op = url.pathname.split('/').filter(Boolean).pop() ?? '';
    let body: unknown;
    if (req.method === 'POST') {
      const text = await req.text();
      if (text.length > 256 * 1024) return reply(413);
      try { body = text ? JSON.parse(text) : undefined; } catch { body = undefined; }
    }
    const r = this.rooms.handle(req.method, op, url.searchParams, body, Date.now(), {
      token: req.headers.get('x-razz-host'),
      ip: req.headers.get('cf-connecting-ip'),
    });
    return reply(r.status, r.json);
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (!url.pathname.startsWith('/signal/')) return env.ASSETS.fetch(req);
    // Only the game's own pages may call the API (a browser always names the site a cross-site call comes from).
    const origin = req.headers.get('origin');
    if (origin !== null && origin !== url.origin) return reply(403, { error: 'wrong site' });
    if (req.method !== 'GET' && req.method !== 'POST') return reply(405, { error: 'no such call' });
    return env.ROOMS.get(env.ROOMS.idFromName('rooms')).fetch(req);
  },
};

/**
 * The signaling service for play over the internet, as a Cloudflare Worker: the same small API the
 * dev server serves (see src/net/signal.ts), held in one Durable Object so every request sees the
 * same rooms. Rooms are in memory only; if the object is evicted while idle, open sessions simply
 * have to be hosted again.
 *
 * NOT DEPLOYED and untested outside the dev server's copy of the room logic: see README.md here.
 */
import { Rooms } from './rooms';

interface Env {
  ROOMS: DurableObjectNamespace;
  /** The game's own origin (e.g. https://razzmatazz-lite.pages.dev), allowed to call this service. */
  ALLOW_ORIGIN?: string;
}

// Minimal Workers types, so this file does not need the workers type package to read.
interface DurableObjectNamespace { idFromName(name: string): unknown; get(id: unknown): { fetch(req: Request): Promise<Response> } }

function cors(env: Env): Record<string, string> {
  return {
    'access-control-allow-origin': env.ALLOW_ORIGIN ?? '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
  };
}

export class SignalRooms {
  private rooms = new Rooms();
  constructor(_state: unknown, private env: Env) {}

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const op = url.pathname.split('/').filter(Boolean).pop() ?? '';
    let body: unknown;
    if (req.method === 'POST') {
      const text = await req.text();
      if (text.length > 256 * 1024) return new Response(null, { status: 413, headers: cors(this.env) });
      try { body = text ? JSON.parse(text) : undefined; } catch { body = undefined; }
    }
    const r = this.rooms.handle(req.method, op, url.searchParams, body);
    return new Response(r.json === undefined ? null : JSON.stringify(r.json), {
      status: r.status,
      headers: { 'content-type': 'application/json', ...cors(this.env) },
    });
  }
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors(env) });
    return env.ROOMS.get(env.ROOMS.idFromName('rooms')).fetch(req);
  },
};

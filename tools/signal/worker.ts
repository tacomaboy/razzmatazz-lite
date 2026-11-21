/**
 * The game on the internet, as one Cloudflare Worker (wrangler.toml at the repository root): the
 * built game (dist/) served as static assets, and the signaling API at /signal/* (the same small API
 * the dev server serves; see src/net/signal.ts), held in one Durable Object so every call sees the
 * same rooms. Being on the game's own address, the API needs no cross-site permissions at all, and
 * calls from any other site are refused. Rooms are in memory only; if the object is evicted while
 * idle, open sessions simply have to be hosted again.
 *
 * It also takes the game's play reports at /signal/pulse (tools/signal/pulse.ts: written to Workers
 * Analytics Engine, crashes also to Workers Logs), and serves the stats page at /stats
 * (tools/signal/stats.ts, behind Cloudflare Access).
 *
 * Static files get their security headers from public/_headers; the API's replies get theirs here.
 * See docs/hosting.md.
 */
import { Rooms } from './rooms';
import { PULSE_MAX, pulseLog, pulsePoint, type DataPoint } from './pulse';
import { statsResponse, type StatsEnv } from './stats';
import { STATS_STYLE } from './statsStyle';

interface Env extends StatsEnv {
  ROOMS: DurableObjectNamespace;
  ASSETS: { fetch(req: Request): Promise<Response> };
  /** The play reports (wrangler.toml: analytics_engine_datasets). */
  PLAY?: { writeDataPoint(p: DataPoint): void };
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

/** POST /signal/pulse: one play report, checked, then kept (204), or refused whole (400). */
async function pulse(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: 'no such call' });
  const text = await req.text();
  if (text.length > PULSE_MAX) return reply(413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return reply(400, { error: 'bad report' }); }
  const cf = (req as Request & { cf?: { country?: string } }).cf;
  const point = pulsePoint(body, { country: cf?.country ?? null, ua: req.headers.get('user-agent') });
  if (!point) return reply(400, { error: 'bad report' });
  env.PLAY?.writeDataPoint(point);
  // Every report also goes to Workers Logs as one structured line (kept 3 days), for the Cloudflare
  // dashboard's charts; crashes at the error level.
  const log = pulseLog(point);
  if (point.blobs[0] === 'error') console.error(log);
  else console.log(log);
  return reply(204);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/stats') return await statsResponse(req, env, STATS_STYLE);
      if (!url.pathname.startsWith('/signal/')) return env.ASSETS.fetch(req);
      // Only the game's own pages may call the API (a browser always names the site a cross-site call comes from).
      const origin = req.headers.get('origin');
      if (origin !== null && origin !== url.origin) return reply(403, { error: 'wrong site' });
      if (url.pathname === '/signal/pulse') return await pulse(req, env);
      if (req.method !== 'GET' && req.method !== 'POST') return reply(405, { error: 'no such call' });
      return await env.ROOMS.get(env.ROOMS.idFromName('rooms')).fetch(req);
    } catch (e) {
      // The service's own failures, in Workers Logs.
      console.error(`worker: ${req.method} ${url.pathname}: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
      return reply(500, { error: 'server error' });
    }
  },
};

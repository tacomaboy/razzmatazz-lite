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
import { ROOM_BODY_MAX, Rooms } from './rooms';
import { readCapped } from './body';
import { PULSE_MAX, pulseLog, pulsePoint, type DataPoint } from './pulse';
import { statsResponse, type StatsEnv } from './stats';
import { STATS_STYLE } from './statsStyle';
import { FEEDBACK_MAX, FeedbackQuota, feedbackEmail, feedbackLog, parseFeedback } from './feedback';
import { family } from './pulse';

interface Env extends StatsEnv {
  ROOMS: DurableObjectNamespace;
  ASSETS: { fetch(req: Request): Promise<Response> };
  /** The play reports (wrangler.toml: analytics_engine_datasets). */
  PLAY?: { writeDataPoint(p: DataPoint): void };
  /** Player feedback by email (wrangler.toml: send_email; docs/hosting.md, "Player feedback"). */
  FEEDBACK_EMAIL?: { send(m: { to: string; from: { email: string; name: string }; subject: string; text: string; replyTo?: string; attachments?: { content: Uint8Array; filename: string; type: string; disposition: 'attachment' }[] }): Promise<unknown> };
  /** Secret: the verified address feedback goes to (never in the repository). */
  FEEDBACK_TO?: string;
  /** The sender, on the game's own domain. */
  FEEDBACK_FROM?: string;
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

/**
 * The other sites the game is played on, which may call the API across sites: itch.io serves HTML
 * games from this address (the build from `npm run build:itch`, which names the API in full). Every
 * itch.io HTML game shares it, so this is no more than what any caller outside a browser can do
 * already: the API sends no cookies and keeps no logins, and its limits hold per caller address.
 */
const OTHER_SITES = new Set(['https://html-classic.itch.zone']);

/** A reply readable by the other site that called (CORS), when it is one of OTHER_SITES. */
function shared(res: Response, origin: string | null): Response {
  if (origin === null || !OTHER_SITES.has(origin)) return res;
  const out = new Response(res.body, res);
  out.headers.set('access-control-allow-origin', origin);
  out.headers.append('vary', 'origin');
  return out;
}

export class SignalRooms {
  private rooms = new Rooms();
  /** How often feedback may be sent (one object, so every Worker instance sees the same counts). */
  private quota = new FeedbackQuota();
  constructor(_state: unknown, _env: Env) {}

  async fetch(req: Request): Promise<Response> {
    const url = new URL(req.url);
    const op = url.pathname.split('/').filter(Boolean).pop() ?? '';
    // The Worker's own question before it sends feedback (callers outside never reach this: see below).
    if (op === 'feedback-quota') {
      const r = this.quota.take(req.headers.get('x-razz-ip') ?? 'unknown', Date.now());
      return r === 'ok' ? reply(200, { ok: true }) : reply(429, { error: r === 'day' ? 'too much feedback today' : 'too much feedback from this address' });
    }
    let body: unknown;
    if (req.method === 'POST') {
      // (The Worker has already cut the body to size; this object checks again, as it may never read a large one.)
      const text = await readCapped(req, ROOM_BODY_MAX);
      if (text === null) return reply(413, { error: 'too long' });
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
  const text = await readCapped(req, PULSE_MAX);
  if (text === null) return reply(413, { error: 'too long' });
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

/** POST /signal/feedback: checked, limited, logged, then emailed (204), or why not (400/413/429/503/502). */
async function feedback(req: Request, env: Env): Promise<Response> {
  if (req.method !== 'POST') return reply(405, { error: 'no such call' });
  // (A screenshot makes a body of up to about a megabyte; anything bigger is refused unread.)
  const raw = await readCapped(req, FEEDBACK_MAX);
  if (raw === null) return reply(413, { error: 'too long' });
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return reply(400, { error: 'bad feedback' }); }
  const fb = parseFeedback(body);
  if (!fb) return reply(400, { error: 'bad feedback' });
  const ip = req.headers.get('cf-connecting-ip') ?? 'unknown';
  const q = await env.ROOMS.get(env.ROOMS.idFromName('rooms')).fetch(new Request('https://rooms/signal/feedback-quota', { method: 'POST', headers: { 'x-razz-ip': ip } }));
  if (q.status === 429) return reply(429, await q.json());
  const country = (req as Request & { cf?: { country?: string } }).cf?.country ?? null;
  // The copy in Workers Logs comes first, so a report survives an email that cannot be sent.
  console.log(feedbackLog(fb, country));
  if (!env.FEEDBACK_EMAIL || !env.FEEDBACK_TO || !env.FEEDBACK_FROM) return reply(503, { error: 'feedback email is not set up' });
  const { browser, os } = family(req.headers.get('user-agent'));
  const mail = feedbackEmail(fb, { country, browser, os, at: new Date() });
  try {
    await env.FEEDBACK_EMAIL.send({ to: env.FEEDBACK_TO, from: { email: env.FEEDBACK_FROM, name: 'Razzmatazz feedback' }, ...mail });
  } catch (e) {
    console.error(`feedback: the email was not sent: ${e instanceof Error ? e.message : String(e)}`);
    return reply(502, { error: 'feedback could not be emailed' });
  }
  return reply(204);
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    try {
      if (url.pathname === '/stats') return await statsResponse(req, env, STATS_STYLE);
      if (!url.pathname.startsWith('/signal/')) return env.ASSETS.fetch(req);
      // Only the game's own pages may call the API, here or on the other sites it is played on (a browser
      // always names the site a cross-site call comes from).
      const origin = req.headers.get('origin');
      if (origin !== null && origin !== url.origin && !OTHER_SITES.has(origin)) return reply(403, { error: 'wrong site' });
      return shared(await api(req, env, url), origin);
    } catch (e) {
      // The service's own failures, in Workers Logs.
      console.error(`worker: ${req.method} ${url.pathname}: ${e instanceof Error ? e.stack ?? e.message : String(e)}`);
      return reply(500, { error: 'server error' });
    }
  },
};

/** The API's calls, from a caller already let through. */
async function api(req: Request, env: Env, url: URL): Promise<Response> {
  // Another site's browser asks first whether it may send the room calls' headers (a CORS preflight).
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: {
      'access-control-allow-methods': 'GET, POST',
      'access-control-allow-headers': 'content-type, x-razz-host',
      'access-control-max-age': '86400',
    } });
  }
  if (url.pathname === '/signal/pulse') return await pulse(req, env);
  if (url.pathname === '/signal/feedback') return await feedback(req, env);
  // Only the Worker itself asks the rooms object about the feedback quota.
  if (url.pathname.split('/').filter(Boolean).pop() === 'feedback-quota') return reply(404, { error: 'no such call' });
  if (req.method !== 'GET' && req.method !== 'POST') return reply(405, { error: 'no such call' });
  // The rooms object gets a copy of the call cut to size (a body over the limit never reaches it),
  // with only the headers it reads.
  let text: string | undefined;
  if (req.method === 'POST') {
    const t = await readCapped(req, ROOM_BODY_MAX);
    if (t === null) return reply(413, { error: 'too long' });
    text = t;
  }
  const headers = new Headers();
  for (const k of ['x-razz-host', 'cf-connecting-ip']) {
    const v = req.headers.get(k);
    if (v !== null) headers.set(k, v);
  }
  return await env.ROOMS.get(env.ROOMS.idFromName('rooms')).fetch(new Request(req.url, { method: req.method, headers, body: text }));
}

/**
 * The live game's stats page, /stats on the hosted game (docs/hosting.md, "Watching the live game"):
 * players now, the last 30 days, what they play on, how fast it runs, and the crashes they hit, read
 * from the play reports (tools/signal/pulse.ts) in Workers Analytics Engine.
 *
 * Who may see it: Cloudflare Access stands in front of /stats (only Jason's email gets through), and
 * this page checks Access's signed pass itself as well, so it stays shut if Access is ever switched
 * off. It needs, as Worker settings (ACCOUNT_ID in wrangler.toml [vars], the rest Worker secrets):
 *   ACCOUNT_ID    the Cloudflare account (the SQL API's address);
 *   STATS_TOKEN   secret: an API token with Account Analytics Read, nothing else;
 *   ACCESS_TEAM   the Access team's domain, <team>.cloudflareaccess.com;
 *   ACCESS_AUD    the Access application's audience tag.
 * Until they are all set the page says so and shows nothing.
 *
 * The page runs no script (its policy forbids any) and every value from a report is escaped. It reads
 * six queries a view and refreshes every five minutes: an open tab uses about 1,700 of the free
 * plan's 10,000 daily reads.
 */
import { POINT } from './pulse';

export const DATASET = 'razzmatazz_play';

export interface StatsEnv {
  ACCOUNT_ID?: string;
  STATS_TOKEN?: string;
  ACCESS_TEAM?: string;
  ACCESS_AUD?: string;
}

type Row = Record<string, string | number | null>;

const PAGE_HEADERS: Record<string, string> = {
  'content-type': 'text/html; charset=utf-8',
  'cache-control': 'no-store',
  'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'x-robots-tag': 'noindex',
};

// ---- Access: the signed pass (a JWT) Cloudflare Access adds to every request it lets through.

function b64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
}

let certs: { at: number; keys: (JsonWebKey & { kid?: string })[] } | null = null;

/** Access's pass on this request is genuine, current and for this application. */
export async function accessAllows(req: Request, team: string, aud: string, now = Date.now()): Promise<boolean> {
  const jwt = req.headers.get('cf-access-jwt-assertion');
  if (!jwt || !/^[a-z0-9-]+\.cloudflareaccess\.com$/.test(team)) return false;
  const [h, p, s] = jwt.split('.');
  if (!h || !p || !s) return false;
  try {
    const head = JSON.parse(new TextDecoder().decode(b64url(h))) as { alg?: string; kid?: string };
    const body = JSON.parse(new TextDecoder().decode(b64url(p))) as { aud?: string | string[]; iss?: string; exp?: number; nbf?: number };
    if (head.alg !== 'RS256') return false;
    const auds = Array.isArray(body.aud) ? body.aud : [body.aud];
    const t = now / 1000;
    if (!auds.includes(aud) || body.iss !== `https://${team}` || typeof body.exp !== 'number' || body.exp < t || (body.nbf ?? 0) > t + 60) return false;
    if (!certs || now - certs.at > 3600_000 || !certs.keys.some((k) => k.kid === head.kid)) {
      const r = await fetch(`https://${team}/cdn-cgi/access/certs`);
      if (!r.ok) return false;
      certs = { at: now, keys: ((await r.json()) as { keys: (JsonWebKey & { kid?: string })[] }).keys ?? [] };
    }
    const jwk = certs.keys.find((k) => k.kid === head.kid);
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64url(s), new TextEncoder().encode(`${h}.${p}`));
  } catch {
    return false;
  }
}

// ---- The queries (Analytics Engine SQL; every count weighs each row by its sample interval).

const T = DATASET;
const KIND = POINT.kind, BUILD = POINT.build, SCENE = POINT.scene, MODE = POINT.mode, CTRL = POINT.controls;
const COUNTRY = POINT.country, BROWSER = POINT.browser, OS = POINT.os, MSG = POINT.message, AT = POINT.at;
const ACTIVE = POINT.active, FPS = POINT.fps, LOAD = POINT.load;

export const QUERIES = {
  /** Pages played in the last ten minutes (a start, or a beat with a control touched), by mode. */
  now: `SELECT ${MODE} AS mode, count(DISTINCT index1) AS players FROM ${T}
    WHERE timestamp > NOW() - INTERVAL '10' MINUTE AND (${KIND} = 'start' OR (${KIND} = 'beat' AND ${ACTIVE} = 1))
    GROUP BY mode`,
  /** The last 30 days, a row a day (UTC). */
  days: `SELECT formatDateTime(toStartOfInterval(timestamp, INTERVAL '1' DAY), '%Y-%m-%d') AS day,
    count(DISTINCT index1) AS visits,
    sumIf(_sample_interval, ${KIND} = 'beat' AND ${ACTIVE} = 1) AS beats,
    sumIf(_sample_interval, ${KIND} = 'beat' AND ${MODE} != 'single') AS mpBeats,
    sumIf(_sample_interval, ${KIND} = 'error') AS errors
    FROM ${T} WHERE timestamp > NOW() - INTERVAL '30' DAY GROUP BY day ORDER BY day`,
  /** The last 7 days' starts and beats, by everything worth breaking down (tallied here). */
  mix: `SELECT ${KIND} AS kind, ${SCENE} AS scene, ${MODE} AS mode, ${CTRL} AS controls, ${COUNTRY} AS country,
    ${BROWSER} AS browser, ${OS} AS os, SUM(_sample_interval) AS n FROM ${T}
    WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${KIND} IN ('start', 'beat')
    GROUP BY kind, scene, mode, controls, country, browser, os LIMIT 5000`,
  /** Median frame rate (beats) and load time (starts) by controls, last 7 days. */
  speed: `SELECT ${KIND} AS kind, ${CTRL} AS controls,
    quantileExactWeighted(0.5)(${FPS}, _sample_interval) AS fps,
    quantileExactWeighted(0.5)(${LOAD}, _sample_interval) AS load,
    SUM(_sample_interval) AS n FROM ${T}
    WHERE timestamp > NOW() - INTERVAL '7' DAY AND ${KIND} IN ('start', 'beat') GROUP BY kind, controls`,
  /** The last 7 days' crashes, grouped. */
  errors: `SELECT ${MSG} AS message, ${AT} AS place, ${BUILD} AS build, SUM(_sample_interval) AS n,
    count(DISTINCT index1) AS pages, formatDateTime(max(timestamp), '%Y-%m-%d %H:%i') AS lastSeen,
    argMax(${SCENE}, timestamp) AS scene, argMax(${BROWSER}, timestamp) AS browser, argMax(${OS}, timestamp) AS os
    FROM ${T} WHERE ${KIND} = 'error' AND timestamp > NOW() - INTERVAL '7' DAY
    GROUP BY message, place, build ORDER BY n DESC LIMIT 25`,
  /** Builds still running in players' tabs (an old tab keeps the build it opened with). */
  builds: `SELECT ${BUILD} AS build, count(DISTINCT index1) AS pages,
    formatDateTime(min(timestamp), '%Y-%m-%d %H:%i') AS firstSeen, formatDateTime(max(timestamp), '%Y-%m-%d %H:%i') AS lastSeen
    FROM ${T} WHERE timestamp > NOW() - INTERVAL '7' DAY GROUP BY build ORDER BY lastSeen DESC LIMIT 10`,
} as const;

type QueryName = keyof typeof QUERIES;

async function sql(env: StatsEnv, q: string): Promise<Row[]> {
  const r = await fetch(`https://api.cloudflare.com/client/v4/accounts/${env.ACCOUNT_ID}/analytics_engine/sql`, {
    method: 'POST',
    headers: { authorization: `Bearer ${env.STATS_TOKEN}` },
    body: `${q.replace(/\s+/g, ' ')} FORMAT JSON`,
  });
  const text = await r.text();
  if (!r.ok) throw new Error(`SQL API ${r.status}: ${text.slice(0, 300)}`);
  return (JSON.parse(text) as { data?: Row[] }).data ?? [];
}

// ---- The page.

const esc = (v: unknown): string => String(v ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const n = (v: unknown): number => { const x = Number(v); return Number.isFinite(x) ? x : 0; };
const fmt = (x: number, d = 0): string => x.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: d });

/** A small table of name -> count, largest first, with a bar for each. */
function tally(title: string, rows: Map<string, number>, unit: string, top = 8): string {
  const list = [...rows.entries()].sort((a, b) => b[1] - a[1]).slice(0, top);
  if (!list.length) return `<div class="card"><h3>${esc(title)}</h3><p class="empty">Nothing yet.</p></div>`;
  const max = Math.max(...list.map(([, v]) => v), 1);
  return `<div class="card"><h3>${esc(title)}</h3><table><tr><th></th><th class="n">${esc(unit)}</th></tr>${list
    .map(([k, v]) => `<tr><td>${esc(k)}</td><td class="n">${fmt(v)}<span class="meter" style="width:${Math.max(2, Math.round((v / max) * 60))}px"></span></td></tr>`)
    .join('')}</table></div>`;
}

function add(m: Map<string, number>, k: string, v: number): void { m.set(k, (m.get(k) ?? 0) + v); }

export function renderStats(data: Record<QueryName, Row[]>, nowIso: string, style: string): string {
  const now = data.now.reduce((s, r) => s + n(r.players), 0);
  const inSessions = data.now.filter((r) => r.mode !== 'single').reduce((s, r) => s + n(r.players), 0);
  const today = nowIso.slice(0, 10);
  const day = data.days.find((r) => r.day === today);
  const visitsToday = n(day?.visits), hoursToday = (n(day?.beats) * 5) / 60, errorsToday = n(day?.errors);

  // The 30-day chart: one bar a day, missing days drawn empty.
  const byDay = new Map(data.days.map((r) => [String(r.day), r]));
  const days: string[] = [];
  for (let i = 29; i >= 0; i--) days.push(new Date(Date.parse(`${today}T00:00:00Z`) - i * 86_400_000).toISOString().slice(0, 10));
  const peak = Math.max(1, ...days.map((d) => n(byDay.get(d)?.visits)));
  const chart = days.map((d) => {
    const r = byDay.get(d), v = n(r?.visits), h = (n(r?.beats) * 5) / 60, mp = (n(r?.mpBeats) * 5) / 60, e = n(r?.errors);
    const tip = `${d}: ${fmt(v)} visits, ${fmt(h, 1)} h played (${fmt(mp, 1)} h in sessions), ${fmt(e)} errors`;
    return `<div class="day" title="${esc(tip)}"><div class="bar" style="height:${Math.round((v / peak) * 100)}%"></div><div class="lbl">${esc(d.slice(8))}</div></div>`;
  }).join('');

  // The last 7 days broken down.
  const controls = new Map<string, number>(), browsers = new Map<string, number>(), countries = new Map<string, number>();
  const scenes = new Map<string, number>(), modes = new Map<string, number>();
  for (const r of data.mix) {
    const v = n(r.n);
    if (r.kind === 'start') {
      add(controls, String(r.controls), v);
      add(browsers, `${r.browser} / ${r.os}`, v);
      add(countries, String(r.country), v);
    } else {
      add(scenes, String(r.scene), (v * 5) / 60);
      add(modes, String(r.mode), (v * 5) / 60);
    }
  }
  const round = (m: Map<string, number>): Map<string, number> => new Map([...m].map(([k, v]) => [k, Math.round(v * 10) / 10]));

  // Frame rate from beats (the controls in use while playing), load time from starts (the controls
  // the page opened with): two tables, since a game opened with the mouse is often flown with keys.
  const speedTable = (kind: string, title: string, col: string, key: 'fps' | 'load', d: number, none: string): string => {
    const rows = data.speed.filter((r) => r.kind === kind).sort((a, b) => n(b.n) - n(a.n));
    return `<div class="card"><h3>${esc(title)}</h3>${rows.length
      ? `<table><tr><th>Controls</th><th class="n">${esc(col)}</th><th class="n">${kind === 'beat' ? 'Beats' : 'Visits'}</th></tr>${rows
        .map((r) => `<tr><td>${esc(r.controls)}</td><td class="n">${fmt(n(r[key]), d)}</td><td class="n">${fmt(n(r.n))}</td></tr>`).join('')}</table>`
      : `<p class="empty">${esc(none)}</p>`}</div>`;
  };
  const speed = speedTable('beat', 'Frame rate while playing', 'Median FPS', 'fps', 0, 'No beats yet (the first comes five minutes into a game).')
    + speedTable('start', 'Loading the game', 'Median seconds', 'load', 1, 'No visits yet.');
  const short = (v: unknown): string => esc(String(v ?? '').slice(5));

  const errors = data.errors.length
    ? `<div class="scroll"><table class="wide"><tr><th>Error</th><th class="n">Times</th><th class="n">Pages</th><th>Last seen (UTC)</th><th>Build</th><th>Where</th></tr>${data.errors
      .map((r) => `<tr><td><div class="msg">${esc(r.message)}</div><pre class="at">${esc(r.place)}</pre></td><td class="n">${fmt(n(r.n))}</td><td class="n">${fmt(n(r.pages))}</td><td>${esc(r.lastSeen)}</td><td>${esc(r.build)}</td><td>${esc(r.scene)}<br>${esc(r.browser)} / ${esc(r.os)}</td></tr>`).join('')}</table></div>`
    : '<p class="empty">No errors reported in the last 7 days.</p>';

  const builds = data.builds.length
    ? `<table><tr><th>Build</th><th class="n">Pages</th><th>First seen</th><th>Last seen</th></tr>${data.builds
      .map((r) => `<tr><td>${esc(r.build)}</td><td class="n">${fmt(n(r.pages))}</td><td>${short(r.firstSeen)}</td><td>${short(r.lastSeen)}</td></tr>`).join('')}</table>`
    : '<p class="empty">Nothing yet.</p>';

  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="300"><title>Razzmatazz Stats</title><style>${style}</style></head><body>
<h1>Razzmatazz live</h1><p class="sub">${esc(nowIso.slice(0, 16).replace('T', ' '))} UTC &middot; refreshes every 5 minutes</p>
<div class="tiles">
<div class="tile"><div class="num">${fmt(now)}</div><div class="label">Playing now${inSessions ? ` &middot; ${fmt(inSessions)} in sessions` : ''}</div></div>
<div class="tile"><div class="num">${fmt(visitsToday)}</div><div class="label">Visits today</div></div>
<div class="tile"><div class="num">${fmt(hoursToday, 1)}</div><div class="label">Hours played today</div></div>
<div class="tile${errorsToday ? ' bad' : ''}"><div class="num">${fmt(errorsToday)}</div><div class="label">Errors today</div></div>
</div>
<h2>Last 30 days: visits a day</h2><div class="chart">${chart}</div>
<h2>Last 7 days</h2><div class="grid">
${tally('Controls', controls, 'visits')}${tally('Browser / system', browsers, 'visits')}${tally('Countries', countries, 'visits')}
${tally('Where the time goes', round(scenes), 'hours')}${tally('Single player or session', round(modes), 'hours')}
<div class="card"><h3>Builds running</h3>${builds}</div>
</div>
<h2>Speed, last 7 days</h2><div class="grid">${speed}</div>
<h2>Errors, last 7 days</h2><div class="card">${errors}</div>
<footer class="note">From the game's play reports (Workers Analytics Engine, kept 3 months). A visit is one page opened; play time counts five minutes for each beat with a control touched. Days are UTC. Locations in errors are in the minified build: <code>node tools/signal/where.mjs</code> turns them into source lines.</footer>
</body></html>`;
}

function page(status: number, html: string): Response {
  return new Response(html, { status, headers: PAGE_HEADERS });
}

/** GET /stats. */
export async function statsResponse(req: Request, env: StatsEnv, style: string): Promise<Response> {
  if (req.method !== 'GET') return page(405, 'Method not allowed');
  if (!env.ACCESS_TEAM || !env.ACCESS_AUD) {
    return page(503, `<!doctype html><meta charset="utf-8"><title>Razzmatazz Stats</title><style>${style}</style><body><h1>Razzmatazz live</h1><p class="warn">The stats page is not set up yet: it needs Cloudflare Access in front of it (docs/hosting.md, "Watching the live game").</p></body>`);
  }
  if (!(await accessAllows(req, env.ACCESS_TEAM, env.ACCESS_AUD))) return page(403, 'Forbidden');
  if (!env.ACCOUNT_ID || !env.STATS_TOKEN) {
    return page(503, `<!doctype html><meta charset="utf-8"><title>Razzmatazz Stats</title><style>${style}</style><body><h1>Razzmatazz live</h1><p class="warn">The stats page needs the account id and the read-only API token (docs/hosting.md, "Watching the live game").</p></body>`);
  }
  const names = Object.keys(QUERIES) as QueryName[];
  try {
    const rows = await Promise.all(names.map((k) => sql(env, QUERIES[k])));
    const data = Object.fromEntries(names.map((k, i) => [k, rows[i]])) as Record<QueryName, Row[]>;
    return page(200, renderStats(data, new Date().toISOString(), style));
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    // Before the first report arrives the dataset does not exist yet.
    const empty = /unknown table|does not exist|UNKNOWN_TABLE/i.test(msg);
    console.error(`stats: ${msg}`);
    return page(empty ? 200 : 502, `<!doctype html><meta charset="utf-8"><title>Razzmatazz Stats</title><style>${style}</style><body><h1>Razzmatazz live</h1><p class="${empty ? 'empty' : 'warn'}">${empty ? 'No play reports yet: the first arrives when someone opens the game.' : `The stats could not be read: ${esc(msg)}`}</p></body>`);
  }
}

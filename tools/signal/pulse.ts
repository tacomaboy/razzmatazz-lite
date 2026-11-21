/**
 * Play reports ("pulses"): what a running game tells its server, so the live game can be watched
 * (docs/hosting.md, "Watching the live game"). The game (src/net/pulse.ts) posts one of these to
 * /signal/pulse:
 *
 *   start  once the game has loaded: how long that took, the screen, the controls;
 *   beat   every five minutes while it is played: the scene, the mode, whether anyone touched a
 *          control lately, the frame rate;
 *   error  a crash in the page (at most a few a session): the message and where it happened.
 *
 * A pulse carries a random id for the page (made fresh each time the game opens, never stored), so
 * beats can be told apart from players; nothing else identifies anyone. The server adds the country
 * and the browser family (from the request) and keeps no address.
 *
 * Everything here is checked and cut to size: a pulse that does not fit is refused whole. The Worker
 * (tools/signal/worker.ts) writes accepted pulses to Workers Analytics Engine; the dev server
 * (vite.config.ts) prints them. The layout of a data point is POINT below; tools/signal/stats.ts reads
 * it back.
 */

export const KINDS = ['start', 'beat', 'error'] as const;
export const SCENES = ['title', 'lobby', 'opening', 'arcade', 'sim', 'space', 'docked', 'aboard'] as const;
export const MODES = ['single', 'host', 'guest'] as const;
export const CONTROLS = ['keys', 'mouse', 'touch', 'pad'] as const;

export type Kind = typeof KINDS[number];
export type Scene = typeof SCENES[number];
export type Mode = typeof MODES[number];
export type Controls = typeof CONTROLS[number];

/** What the game sends (short keys: a beat is a few dozen bytes). */
export interface PulseBody {
  k: Kind;
  /** The page's random id: 16 hex digits. */
  id: string;
  /** The build: the hash in the game script's file name (assets/index-<hash>.js), or 'dev'. */
  b: string;
  sc: Scene;
  m: Mode;
  c: Controls;
  /** The window in CSS pixels, "1280x720". */
  s: string;
  /** Minutes since the game opened. */
  t: number;
  /** 1 if a key, button, pad or finger was used in the last five minutes and the tab is in front. */
  a: 0 | 1;
  /** The sector the pilot is in. */
  sec: number;
  /** Pilots in the session (1 alone). */
  n: number;
  /** Frames a second lately. */
  fps: number;
  /** start: seconds from opening the page to the game being ready. */
  load?: number;
  /** error: the message, and the top of the stack ("file:line:col" lines, the site's address cut off). */
  msg?: string;
  at?: string;
}

/** Where each field goes in an Analytics Engine data point (blobN / doubleN in the SQL API). */
export const POINT = {
  kind: 'blob1', build: 'blob2', scene: 'blob3', mode: 'blob4', controls: 'blob5', country: 'blob6',
  browser: 'blob7', os: 'blob8', screen: 'blob9', message: 'blob10', at: 'blob11',
  minutes: 'double1', active: 'double2', sector: 'double3', pilots: 'double4', fps: 'double5', load: 'double6',
  id: 'index1',
} as const;

export interface DataPoint { blobs: string[]; doubles: number[]; indexes: string[] }

/** Largest body accepted, in bytes. */
export const PULSE_MAX = 4096;

/** Printable ASCII only (no control characters, no markup worth the name), at most `max` characters. */
export function clean(s: unknown, max: number): string {
  if (typeof s !== 'string') return '';
  return s.replace(/[^\x20-\x7e\n]/g, '?').replace(/\n{2,}/g, '\n').trim().slice(0, max);
}

function num(v: unknown, lo: number, hi: number): number | null {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : null;
}

function oneOf<T extends string>(v: unknown, list: readonly T[]): T | null {
  return typeof v === 'string' && (list as readonly string[]).includes(v) ? v as T : null;
}

/** The browser and system families from a User-Agent header (coarse on purpose). */
export function family(ua: string | null): { browser: string; os: string } {
  const u = ua ?? '';
  const browser = /SamsungBrowser/.test(u) ? 'Samsung' : /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera'
    : /Firefox\//.test(u) || /FxiOS/.test(u) ? 'Firefox' : /Chrome\//.test(u) || /CriOS/.test(u) ? 'Chrome'
    : /Safari\//.test(u) ? 'Safari' : 'Other';
  const os = /iPhone|iPad|iPod/.test(u) ? 'iOS' : /Android/.test(u) ? 'Android' : /CrOS/.test(u) ? 'ChromeOS'
    : /Windows/.test(u) ? 'Windows' : /Mac OS X|Macintosh/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Other';
  return { browser, os };
}

/**
 * A pulse as received (the parsed JSON), with what the server knows about the request, as an
 * Analytics Engine data point; null if anything is missing or malformed.
 */
export function pulsePoint(body: unknown, req: { country?: string | null; ua?: string | null }): DataPoint | null {
  if (!body || typeof body !== 'object') return null;
  const p = body as Record<string, unknown>;
  const kind = oneOf(p.k, KINDS), scene = oneOf(p.sc, SCENES), mode = oneOf(p.m, MODES), controls = oneOf(p.c, CONTROLS);
  if (!kind || !scene || !mode || !controls) return null;
  if (typeof p.id !== 'string' || !/^[0-9a-f]{16}$/.test(p.id)) return null;
  if (typeof p.b !== 'string' || !/^(dev|[A-Za-z0-9_-]{4,16})$/.test(p.b)) return null;
  // (A tab opened in the background can have no size at all: 0x0.)
  if (typeof p.s !== 'string' || !/^\d{1,5}x\d{1,5}$/.test(p.s)) return null;
  const minutes = num(p.t, 0, 60 * 24 * 30), active = p.a === 1 ? 1 : p.a === 0 ? 0 : null;
  const sector = num(p.sec, 0, 999), pilots = num(p.n, 1, 64), fps = num(p.fps, 0, 1000);
  if (minutes === null || active === null || sector === null || pilots === null || fps === null) return null;
  const load = kind === 'start' ? num(p.load, 0, 3600) : 0;
  if (load === null) return null;
  const message = kind === 'error' ? clean(p.msg, 300) : '';
  const at = kind === 'error' ? clean(p.at, 600) : '';
  if (kind === 'error' && !message) return null;
  const country = typeof req.country === 'string' && /^[A-Z0-9]{2}$/.test(req.country) ? req.country : 'XX';
  const { browser, os } = family(req.ua ?? null);
  return {
    blobs: [kind, p.b, scene, mode, controls, country, browser, os, p.s, message, at],
    doubles: [Math.round(minutes * 10) / 10, active, Math.round(sector), Math.round(pilots), Math.round(fps), Math.round(load * 10) / 10],
    indexes: [p.id],
  };
}

/**
 * A report as one structured line for Workers Logs: each key becomes a field that the dashboard's
 * Query Builder and Custom Dashboards can filter, group and chart (docs/hosting.md, "Watching the live
 * game"). `pulse` is the kind (and marks the line as a report); `page` is the page's random id.
 */
export function pulseLog(pt: DataPoint): Record<string, string | number> {
  const [kind, build, scene, mode, controls, country, browser, os, screen, message, at] = pt.blobs;
  const [minutes, active, sector, pilots, fps, load] = pt.doubles;
  const log: Record<string, string | number> = {
    pulse: kind, page: pt.indexes[0], build, scene, mode, controls, country, browser, os, screen,
    minutes, active, sector, pilots, fps,
  };
  if (kind === 'start') log.load = load;
  if (kind === 'error') { log.error = message; log.where = at; }
  return log;
}

/** One line for a log: the dev server's console. */
export function pulseLine(pt: DataPoint): string {
  const [kind, build, scene, mode, controls, country, browser, os, screen, message, at] = pt.blobs;
  const [minutes, active, sector, pilots, fps, load] = pt.doubles;
  const head = `pulse ${kind} ${pt.indexes[0]} build=${build} ${scene}/${mode} ${controls} ${screen} ${browser}/${os} ${country}`
    + ` t=${minutes}m active=${active} sector=${sector} pilots=${pilots} fps=${fps}${kind === 'start' ? ` load=${load}s` : ''}`;
  return kind === 'error' ? `${head}\n  ${message}\n  ${at.replace(/\n/g, '\n  ')}` : head;
}

/**
 * What keeps saved progress safe beyond the save slots (save.ts):
 *
 * - A guest's own pilot. In a hosted session a friend's pilot lives in the host's save; the host
 *   also sends each guest their pilot as a save would keep it, and the guest's machine keeps that
 *   copy (razz.pilot.<NAME>). Joining a session that does not know the name (a new one, another
 *   host's), the guest offers it, and the host brings them in as they were (World.welcome).
 * - Which session this browser was hosting when the page closed (razz.hosting), with the code and
 *   the signaling service's token for it, so CONTINUE hosts it again under the same code.
 * - Backups: every save, session and kept pilot in one JSON file to download, and the same file
 *   read back in (the newer of each wins), for a phone that clears its storage or a new browser.
 *
 * Offered pilots and imported files come from another machine: they are checked and clamped before
 * the game trusts them. (A co-op among friends: this keeps a broken file from breaking the game,
 * it is not an anti-cheat.)
 */
import { validSector } from '../world/surface';
import { CLASSES, RACES } from './races';
import { GOODS, type Mission } from './economy';
import { WEAPONS } from './weapons';
import { ARMORY_MAX, MAX_TIER, cleanUpgrades, type Fit } from './outfit';
import { cleanGear } from './gear';
import { FIN_CHROME, FIN_GOLD } from '../render/metal';
import { SESSION_SLOTS, STORY_PAID_MAX, readSession, readable, type PilotSave, type SessionSave, type SessionSlot } from './save';

/**
 * A pilot as a host last sent it, and when (the host's clock, ms since 1970); and the keys hosts gave
 * the pilot, by session code (net/session.ts: a host gives a friend's pilot back only to the one who
 * offers its key). Each host's key goes back to that host alone.
 */
export interface StoredPilot { at: number; pilot: PilotSave; keys?: Record<string, string> }
/** Sessions whose keys a kept pilot holds (the newest are kept). */
const MAX_KEYS = 12;
const isCode = (k: string): boolean => /^[A-Z0-9]{1,12}$/.test(k);
const isKey = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{32}$/.test(v);

function cleanKeys(v: unknown): Record<string, string> | undefined {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return undefined;
  const out: Record<string, string> = {};
  for (const [code, key] of Object.entries(v as Record<string, unknown>).slice(-MAX_KEYS)) if (isCode(code) && isKey(key)) out[code] = key;
  return Object.keys(out).length ? out : undefined;
}

/** A pilot's name as a host takes it: upper case, letters, digits, space and dash, twelve at most. */
export function pilotName(typed: unknown): string {
  return String(typed ?? '').toUpperCase().replace(/[^A-Z0-9 -]/g, '').trim().slice(0, 12) || 'PILOT';
}

const PILOT = 'razz.pilot.';
const get = (k: string): string | null => { try { return localStorage.getItem(k); } catch { return null; } };
const set = (k: string, v: string): boolean => { try { localStorage.setItem(k, v); return true; } catch { return false; } };

/**
 * Keep a guest's pilot as the host sent it (only if it is newer than the copy kept). It is cleaned
 * before it is kept, and its time is held to now: a host could otherwise plant a copy that no later
 * one could ever replace, carrying whatever it liked into the guest's next session.
 */
export function writePilot(name: string, s: StoredPilot, code = '', key = ''): boolean {
  const clean = cleanStored(s);
  if (!clean) return false;
  const old = readPilot(name);
  // The keys already held stay beside whichever copy is kept, with this session's (newest last).
  const keys: Record<string, string> = { ...old?.keys, ...clean.keys };
  const fresh = isCode(code) && isKey(key) && keys[code] !== key;
  if (fresh) { delete keys[code]; keys[code] = key; }
  const held = cleanKeys(keys);
  if (old && old.at > clean.at) return fresh ? set(PILOT + pilotName(name), JSON.stringify({ ...old, keys: held })) : false;
  return set(PILOT + pilotName(name), JSON.stringify({ at: clean.at, pilot: clean.pilot, ...(held ? { keys: held } : {}) }));
}

/** The pilot kept under that name, checked, or null. */
export function readPilot(name: string): StoredPilot | null {
  try {
    const raw = get(PILOT + pilotName(name));
    return raw ? cleanStored(JSON.parse(raw)) : null;
  } catch { return null; }
}

export function cleanStored(raw: unknown): StoredPilot | null {
  const r = raw as { at?: unknown; pilot?: unknown } | null;
  if (!r || typeof r !== 'object' || typeof r.at !== 'number' || !Number.isFinite(r.at)) return null;
  const pilot = cleanPilot(r.pilot);
  if (!pilot) return null;
  const keys = cleanKeys((r as { keys?: unknown }).keys);
  // (No copy is newer than now: a time in the future would win over every honest copy after it.)
  return { at: Math.min(r.at, Date.now()), pilot, ...(keys ? { keys } : {}) };
}

const num = (v: unknown, lo: number, hi: number, d = lo): number => (typeof v === 'number' && Number.isFinite(v) ? Math.max(lo, Math.min(hi, v)) : d);
const int = (v: unknown, lo: number, hi: number, d = lo): number => Math.round(num(v, lo, hi, d));
const isInt = (v: unknown, lo: number, hi: number): v is number => typeof v === 'number' && Number.isInteger(v) && v >= lo && v <= hi;
const KINDS = ['deliver', 'bounty', 'escort', 'salvage', 'hunt', 'survey', 'recover', 'distress', 'patrol'];

function cleanFit(f: unknown): Fit | null {
  const g = f as Fit | null;
  return g && typeof g === 'object' && isInt(g.weapon, 0, WEAPONS.length - 1) && isInt(g.tier, 1, MAX_TIER) ? { weapon: g.weapon, tier: g.tier } : null;
}

/** A contract or side job as a save keeps it: the fields the game reads are there and in range. */
function okMission(m: unknown): boolean {
  const q = m as Record<string, unknown> | null;
  if (!q || typeof q !== 'object' || Array.isArray(q)) return false;
  if (typeof q.kind !== 'string' || !KINDS.includes(q.kind) || typeof q.title !== 'string' || q.title.length > 80) return false;
  if (!validSector(q.sector) || !isInt(q.giver, -1, 63) || !isInt(q.target, -1, 63) || !isInt(q.good, -1, GOODS.length - 1)) return false;
  for (const k of ['qty', 'count', 'progress', 'reward', 'standing']) if (typeof q[k] !== 'number' || !Number.isFinite(q[k] as number)) return false;
  for (const k of ['x', 'y', 'stage', 'race']) if (q[k] !== undefined && (typeof q[k] !== 'number' || !Number.isFinite(q[k] as number))) return false;
  return q.done === false && q.failed === false;
}

/** Printable text for a mission's words: upper case and plain punctuation, at most `n` long. */
const text = (v: unknown, n: number): string => String(v).toUpperCase().replace(/[^A-Z0-9 .,:;'"!?()&/+\-]/g, '').slice(0, n);

/**
 * A contract or side job from another machine, rebuilt field by field: only the fields a mission has,
 * each of its type and held to a sane range, and nothing else. (It used to be passed on as it came,
 * past a check of some fields: a guest could join with a survey whose `points` was a number, and the
 * host threw on it every frame and froze for everyone; or a recovery of a billion pods.) A mission
 * that lacks what its kind needs is dropped.
 */
function cleanMission(m: unknown): Mission | null {
  if (!okMission(m)) return null;
  const q = m as Record<string, unknown>;
  const kind = q.kind as Mission['kind'];
  const count = int(q.count, 0, 50);
  const out: Mission = {
    kind, title: text(q.title, 80), sector: q.sector as number,
    giver: q.giver as number, target: q.target as number, good: q.good as number,
    qty: int(q.qty, 0, 500), count, progress: int(q.progress, 0, count),
    reward: int(q.reward, 0, 1e6), standing: num(q.standing, -100, 100), done: false, failed: false,
  };
  if (q.race !== undefined) { if (!isInt(q.race, 0, RACES.length - 1)) return null; out.race = q.race; }
  if (q.side !== undefined) out.side = q.side === true;
  if (typeof q.brief === 'string') out.brief = text(q.brief, 400);
  if (q.x !== undefined) out.x = num(q.x, -1e6, 1e6);
  if (q.y !== undefined) out.y = num(q.y, -1e6, 1e6);
  if (q.stage !== undefined) out.stage = int(q.stage, 0, 3);
  if (typeof q.name === 'string') out.name = text(q.name, 40);
  if (typeof q.key === 'string') { if (!/^-?\d{1,4}:\d{1,4}$/.test(q.key)) return null; out.key = q.key; }
  if (q.hull !== undefined) {
    const h = q.hull as unknown[];
    if (!Array.isArray(h) || !isInt(h[0], 0, RACES.length - 1) || !isInt(h[1], 0, CLASSES.length - 1)) return null;
    out.hull = [h[0], h[1]];
  }
  if (q.points !== undefined) {
    const pts = q.points as unknown[];
    if (!Array.isArray(pts) || pts.length > 8) return null;
    const list: { x: number; y: number; done: boolean }[] = [];
    for (const pt of pts) {
      const r = pt as { x?: unknown; y?: unknown; done?: unknown } | null;
      if (!r || typeof r !== 'object' || typeof r.x !== 'number' || typeof r.y !== 'number' || !Number.isFinite(r.x) || !Number.isFinite(r.y)) return null;
      list.push({ x: num(r.x, -1e6, 1e6), y: num(r.y, -1e6, 1e6), done: r.done === true });
    }
    out.points = list;
  }
  if (q.scan !== undefined) out.scan = num(q.scan, 0, 1e4);
  if (q.timer !== undefined) out.timer = num(q.timer, 0, 1e5);
  // What each kind cannot do without (a save the game wrote always has them).
  if (kind === 'hunt' && !out.hull) return null;
  if ((kind === 'survey' || kind === 'patrol') && !out.points?.length) return null;
  if (kind === 'salvage' && !out.key) return null;
  if ((kind === 'recover' || kind === 'distress') && (out.x === undefined || out.y === undefined)) return null;
  return out;
}

/** A pilot from another machine, made safe to load: a known hull, numbers in range, known goods and guns; null if it cannot be one. */
export function cleanPilot(raw: unknown): PilotSave | null {
  const d = raw as Record<string, unknown> | null;
  if (!d || typeof d !== 'object') return null;
  if (!isInt(d.race, 0, RACES.length - 1) || !isInt(d.cls, 0, CLASSES.length - 1)) return null;
  const race = d.race, cls = d.cls;
  const list = (v: unknown, n: number, lo: number, hi: number, whole: boolean): number[] =>
    Array.from({ length: n }, (_, i) => (whole ? int : num)(Array.isArray(v) ? v[i] : 0, lo, hi, 0));
  const hold = CLASSES[cls].cargo;
  const upgrades = cleanUpgrades(d.upgrades);
  return {
    ...(typeof d.name === 'string' ? { name: pilotName(d.name) } : {}),
    race,
    cls,
    ...(upgrades.some(Boolean) ? { upgrades } : {}),
    // (The hull and fuel are held to the ship's own limits as the pilot is loaded.)
    hull: num(d.hull, 1, 1e6, 1),
    credits: int(d.credits, 0, 1e9),
    kills: int(d.kills, 0, 1e7),
    standing: list(d.standing, RACES.length, -1000, 1000, false),
    cargo: list(d.cargo, GOODS.length, 0, hold, true),
    cargoCost: list(d.cargoCost, GOODS.length, 0, 1e7, false),
    fuel: num(d.fuel, 0, 1e5),
    x: num(d.x, -1e6, 1e6, 0),
    y: num(d.y, -1e6, 1e6, 0),
    heading: num(d.heading, -1e4, 1e4, 0),
    dockedAt: int(d.dockedAt, -1, 63, -1),
    lastDock: int(d.lastDock, -1, 63, -1),
    lastDockSector: validSector(d.lastDockSector) ? d.lastDockSector : -1,
    missions: (Array.isArray(d.missions) ? d.missions.slice(0, 32).map(cleanMission).filter((m): m is Mission => m !== null) : []).slice(0, 16),
    ...(Array.isArray(d.fits) ? { fits: d.fits.slice(0, 16).map(cleanFit) } : {}),
    armory: (Array.isArray(d.armory) ? d.armory.map(cleanFit).filter((f): f is Fit => f !== null) : []).slice(0, ARMORY_MAX),
    ...(d.gear !== undefined ? { gear: cleanGear(d.gear) } : {}),
    // What the hull was out of (without it the hull is read against the hulls from before the balance pass),
    // the paint shop's finish (paid for), and Razz's look and skin tone.
    ...(typeof d.hullMax === 'number' && Number.isFinite(d.hullMax) && d.hullMax >= 1 ? { hullMax: Math.min(d.hullMax, 1e7) } : {}),
    ...(d.paint === FIN_GOLD || d.paint === FIN_CHROME ? { paint: d.paint } : {}),
    ...(d.razzLook === 'm' || d.razzLook === 'f' ? { razzLook: d.razzLook } : {}),
    ...(isInt(d.razzTone, 0, 63) ? { razzTone: d.razzTone } : {}),
    // The layout spread its positions were written at (none: from before the spread; save.ts spreadPilot).
    ...(typeof d.layout === 'number' && Number.isFinite(d.layout) && d.layout >= 0.1 && d.layout <= 100 ? { layout: d.layout } : {}),
    // The hosted campaigns' story payouts this purse has had (World.storyPayees).
    ...(Array.isArray(d.storyPaid) ? { storyPaid: d.storyPaid.filter((k): k is string => typeof k === 'string').slice(-STORY_PAID_MAX).map((k) => k.slice(0, 120)) } : {}),
  };
}

// ---- hosting, across a reload ----------------------------------------------------------------------

/** The session this browser hosts: its code and the signaling service's token for it, and when it was last written. */
export interface Hosting { code: string; token: string; at: number }
const HOSTING = 'razz.hosting';

export function writeHosting(h: Hosting): void { set(HOSTING, JSON.stringify(h)); }
/** The host left on purpose (closed the session, or went to single player): CONTINUE is the single player's again. */
export function clearHosting(): void { try { localStorage.removeItem(HOSTING); } catch { /* private window */ } }
export function readHosting(): Hosting | null {
  try {
    const h = JSON.parse(get(HOSTING) ?? 'null') as Hosting | null;
    return h && typeof h.code === 'string' && typeof h.token === 'string' ? h : null;
  } catch { return null; }
}

/** The newest saved session of all (for CONTINUE SESSION). */
export function latestSession(): { slot: SessionSlot; data: SessionSave } | null {
  let best: { slot: SessionSlot; data: SessionSave } | null = null;
  for (const s of SESSION_SLOTS) {
    const d = readSession(s);
    if (d && (!best || d.at > best.data.at)) best = { slot: s, data: d };
  }
  return best;
}

// ---- backups -------------------------------------------------------------------------------------

/** The keys a backup carries: single-player saves, sessions, and guests' kept pilots. */
const KEPT = /^razz\.(save\.(auto|1|2|3)|session\.(auto|prev|1|2|3)|pilot\.[A-Z0-9 -]{1,12})$/;

export interface Backup { razz: 'saves'; v: 1; at: number; saves: Record<string, unknown> }

/** Every save, session and kept pilot on this browser, as one object (written to a file by main.ts). */
export function exportSaves(): Backup {
  const saves: Record<string, unknown> = {};
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !KEPT.test(k)) continue;
      try { saves[k] = JSON.parse(localStorage.getItem(k) ?? 'null'); } catch { /* not ours to keep */ }
    }
  } catch { /* no storage */ }
  return { razz: 'saves', v: 1, at: Date.now(), saves };
}

/** When a kept thing was written (a save's or session's `at`, a pilot's), or null if it is not one this game would read. */
function stamp(k: string, v: unknown): number | null {
  if (k.startsWith('razz.pilot.')) return cleanStored(v)?.at ?? null;
  const d = v as { v?: unknown; at?: unknown; session?: unknown; pilots?: unknown } | null;
  if (!d || typeof d !== 'object' || !readable(d.v) || typeof d.at !== 'number' || !Number.isFinite(d.at)) return null;
  if (k.startsWith('razz.session.') && (d.session !== true || !Array.isArray(d.pilots))) return null;
  return d.at;
}

/** A slot's name for the line that says what was restored. */
function label(k: string): string {
  const [, kind, slot] = k.split('.');
  const s = slot === 'auto' ? 'AUTOSAVE' : slot === 'prev' ? 'EARLIER' : kind === 'pilot' ? slot : `SLOT ${slot}`;
  return `${kind === 'save' ? 'GAME' : kind === 'session' ? 'SESSION' : 'PILOT'} ${s}`;
}

/**
 * Read a backup back in: each save, session and pilot in it is restored where this browser has none
 * or an older one (what is newer here stays). Returns the line to show: what was restored, or why not.
 */
export function importSaves(text: string): { ok: boolean; line: string; restored: string[] } {
  let b: Backup;
  try { b = JSON.parse(text) as Backup; } catch { return { ok: false, line: 'THAT FILE IS NOT A RAZZMATAZZ BACKUP', restored: [] }; }
  if (!b || b.razz !== 'saves' || !b.saves || typeof b.saves !== 'object') return { ok: false, line: 'THAT FILE IS NOT A RAZZMATAZZ BACKUP', restored: [] };
  const restored: string[] = [];
  let kept = 0;
  for (const [k, v] of Object.entries(b.saves)) {
    if (!KEPT.test(k)) continue;
    const at = stamp(k, v);
    if (at === null) continue;
    let here: number | null = null;
    try { const raw = get(k); here = raw ? stamp(k, JSON.parse(raw)) : null; } catch { here = null; }
    if (here !== null && here >= at) { kept++; continue; }
    if (set(k, JSON.stringify(v))) restored.push(label(k));
  }
  const newer = kept ? ` (${kept} NEWER HERE KEPT)` : '';
  if (!restored.length) return { ok: true, line: kept ? 'NOTHING RESTORED: THE SAVES HERE ARE NEWER' : 'NO SAVES IN THAT FILE', restored };
  const shown = restored.length > 3 ? `${restored.slice(0, 3).join(', ')} +${restored.length - 3} MORE` : restored.join(', ');
  return { ok: true, line: `RESTORED ${shown}${newer}`, restored };
}

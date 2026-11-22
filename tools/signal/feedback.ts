/**
 * Player feedback: the FEEDBACK form in the game's menus (src/ui/feedback.ts) posts to /signal/feedback,
 * and the Worker emails it to Jason (docs/hosting.md, "Player feedback"). His address is never in the
 * game, the repository or a reply: it is a Worker secret (FEEDBACK_TO), and Cloudflare only sends to
 * addresses verified in the account's Email Routing.
 *
 * The request, JSON:
 *   { kind: 'BUG' | 'IDEA' | 'OTHER', text: 1-2000 characters, contact?: 0-120 characters,
 *     ctx?: { v: build, scene, mode: 'single' | 'host' | 'guest', sector, controls, screen: 'WxH', ua },
 *     shot?: 'data:image/jpeg;base64,...' (or image/png), BUG reports only, at most 600 KB of image }
 * Only `kind` and `text` decide whether it is taken (400 otherwise); a malformed `ctx` field is dropped,
 * and so is a screenshot that is not a real JPEG or PNG of that size, or comes with another kind. A
 * screenshot is attached to the email (screenshot.jpg); the log copy only says that one came.
 * Replies: 204 sent, 400 bad request, 413 too big, 429 too often (5 an hour from one address, 40 a day
 * in all), 503 email not set up, 502 the email could not be sent. Every report that is taken is also
 * written to Workers Logs first, so nothing is lost on a 503 or 502.
 *
 * Everything here is pure (no Workers APIs), so the dev server and `npm run test:signal` use it too.
 */
import { CONTROLS, MODES, SCENES } from './pulse';
import { addressKey } from './address';

export const FEEDBACK_KINDS = ['BUG', 'IDEA', 'OTHER'] as const;
export type FeedbackKind = typeof FEEDBACK_KINDS[number];

/** Largest screenshot, in bytes of image (a 1280-pixel-wide JPEG is 100-300 KB). */
export const SHOT_MAX = 600 * 1024;
/** Largest request body, in bytes: a screenshot (as base64, a third bigger) and 2,000 characters of any script. */
export const FEEDBACK_MAX = 1024 * 1024;
export const TEXT_MAX = 2000;
export const CONTACT_MAX = 120;

/** A screenshot as it is attached: its type, the image as base64, and its size in bytes. */
export interface Shot { type: 'image/jpeg' | 'image/png'; base64: string; bytes: number }

export interface Feedback {
  kind: FeedbackKind;
  text: string;
  contact: string;
  ctx: { v?: string; scene?: string; mode?: string; sector?: number; controls?: string; screen?: string; ua?: string };
  shot?: Shot;
}

/**
 * A screenshot data URL, checked without decoding the whole image (the Worker has little CPU time to
 * spare): base64 only, at most SHOT_MAX bytes, and starting the way a JPEG or a PNG starts.
 */
export function parseShot(v: unknown): Shot | null {
  if (typeof v !== 'string') return null;
  const m = /^data:(image\/jpeg|image\/png);base64,/.exec(v);
  if (!m) return null;
  const base64 = v.slice(m[0].length);
  if (base64.length < 16 || base64.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  const bytes = (base64.length / 4) * 3 - (base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0);
  if (bytes > SHOT_MAX) return null;
  const head = atob(base64.slice(0, 12));
  const jpeg = head.charCodeAt(0) === 0xff && head.charCodeAt(1) === 0xd8 && head.charCodeAt(2) === 0xff;
  const png = head.startsWith('\x89PNG\r\n\x1a\n');
  const type = m[1] as Shot['type'];
  if (type === 'image/jpeg' ? !jpeg : !png) return null;
  return { type, base64, bytes };
}

/** Text a person typed: any script, but no control characters except line breaks (and tabs as spaces). */
function cleanText(s: string, max: number, lines: boolean): string {
  let t = s.replace(/\r\n?/g, '\n').replace(/\t/g, ' ');
  t = t.replace(lines ? /[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g : /[\u0000-\u0009\u000a-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, '');
  if (lines) t = t.replace(/\n{3,}/g, '\n\n');
  t = t.trim();
  return Array.from(t).length > max ? '' : t;
}

function token(v: unknown, re: RegExp): string | undefined {
  return typeof v === 'string' && re.test(v) ? v : undefined;
}

function oneOf(v: unknown, list: readonly string[]): string | undefined {
  return typeof v === 'string' && list.includes(v) ? v : undefined;
}

/** A request body as feedback, or null when `kind` or `text` is missing or wrong. */
export function parseFeedback(body: unknown): Feedback | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  const b = body as Record<string, unknown>;
  const kind = oneOf(b.kind, FEEDBACK_KINDS) as FeedbackKind | undefined;
  if (!kind || typeof b.text !== 'string') return null;
  const text = cleanText(b.text, TEXT_MAX, true);
  if (!text) return null;
  const contact = typeof b.contact === 'string' ? cleanText(b.contact, CONTACT_MAX, false) : '';
  const c = b.ctx && typeof b.ctx === 'object' && !Array.isArray(b.ctx) ? b.ctx as Record<string, unknown> : {};
  const sector = typeof c.sector === 'number' && Number.isInteger(c.sector) && c.sector >= 0 && c.sector < 1000 ? c.sector : undefined;
  const ctx: Feedback['ctx'] = {
    v: token(c.v, /^(dev|[A-Za-z0-9_-]{1,16})$/),
    scene: oneOf(c.scene, SCENES) ?? token(c.scene, /^[a-z][a-z0-9-]{0,19}$/),
    mode: oneOf(c.mode, MODES),
    sector,
    controls: oneOf(c.controls, CONTROLS),
    screen: token(c.screen, /^\d{1,5}x\d{1,5}$/),
    ua: token(c.ua, /^[A-Za-z0-9 ./()_-]{1,40}$/),
  };
  for (const k of Object.keys(ctx) as (keyof Feedback['ctx'])[]) if (ctx[k] === undefined) delete ctx[k];
  // A screenshot only comes with a bug report.
  const shot = kind === 'BUG' ? parseShot(b.shot) : null;
  return { kind, text, contact, ctx, ...(shot ? { shot } : {}) };
}

/** Base64 as bytes (atob, which Workers and Node both have; a few milliseconds for the largest screenshot). */
export function base64Bytes(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

/** A size for people: "123 KB". */
function kb(bytes: number): string {
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** A plain email address (one, no display name), fit to be a Reply-To. */
export function isEmail(s: string): boolean {
  return s.length <= CONTACT_MAX && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(s);
}

/** The email for one piece of feedback. */
export function feedbackEmail(fb: Feedback, meta: { country?: string | null; browser?: string; os?: string; at: Date }): {
  subject: string; text: string; replyTo?: string;
  attachments?: { content: Uint8Array; filename: string; type: string; disposition: 'attachment' }[];
} {
  const first = fb.text.split('\n')[0].replace(/\s+/g, ' ').trim();
  const short = Array.from(first).length > 60 ? `${Array.from(first).slice(0, 57).join('')}...` : first;
  const c = fb.ctx;
  const line = (pairs: [string, unknown][]): string => pairs.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}: ${v}`).join('  |  ');
  // The message, then a footer of details (a detail line with nothing in it is left out).
  const footer = [
    `Contact: ${fb.contact || '(none given)'}${fb.contact && !isEmail(fb.contact) ? ' (not an email address, so replying will not reach them)' : ''}`,
    line([['Build', c.v], ['Scene', c.scene], ['Mode', c.mode], ['Sector', c.sector]]),
    line([['Controls', c.controls], ['Screen', c.screen], ['Browser', c.ua ?? meta.browser], ['System', meta.os], ['Country', meta.country]]),
    fb.shot ? `Screenshot attached (${kb(fb.shot.bytes)}): the game as it was when the menu opened.`
      : fb.kind === 'BUG' ? 'No screenshot (the player left it out).' : '',
    `Sent ${meta.at.toISOString().slice(0, 16).replace('T', ' ')} UTC from razzmatazzgame.com's feedback form.`,
  ].filter((l) => l !== '');
  const text = [`${fb.kind} from a Razzmatazz player`, '', fb.text, '', '--', ...footer].join('\n');
  const ext = fb.shot?.type === 'image/png' ? 'png' : 'jpg';
  return {
    subject: `[Razzmatazz] ${fb.kind}: ${short}`,
    text,
    ...(isEmail(fb.contact) ? { replyTo: fb.contact } : {}),
    // The image itself, as bytes: Cloudflare's send() takes a string attachment as text and base64-encodes
    // it again (a 22 November bug report arrived as base64 of base64), so the screenshot is decoded here.
    ...(fb.shot ? { attachments: [{ content: base64Bytes(fb.shot.base64), filename: `screenshot.${ext}`, type: fb.shot.type, disposition: 'attachment' as const }] } : {}),
  };
}

/** One structured line for Workers Logs (the fallback copy): a screenshot is only noted, never logged. */
export function feedbackLog(fb: Feedback, country?: string | null): Record<string, string | number> {
  return { feedback: fb.kind, text: fb.text, contact: fb.contact, country: country ?? 'XX', ...fb.ctx, ...(fb.shot ? { shot: `${kb(fb.shot.bytes)} ${fb.shot.type}` } : {}) };
}

/**
 * How often feedback may be sent: 5 an hour from one address, 40 a day (UTC) from everyone together,
 * so a flood never reaches the inbox. Kept in memory by the signaling rooms' Durable Object.
 */
export class FeedbackQuota {
  static readonly PER_IP = 5;
  static readonly PER_HOUR_MS = 3600_000;
  static readonly PER_DAY = 40;
  private byIp = new Map<string, number[]>();
  private day = '';
  private today = 0;

  /** Takes one send for this address, or says why not. */
  take(ip: string, now: number): 'ok' | 'address' | 'day' {
    const d = new Date(now).toISOString().slice(0, 10);
    if (d !== this.day) { this.day = d; this.today = 0; }
    // (An IPv6 sender is held by its /64 network: tools/signal/address.ts.)
    const key = addressKey(ip);
    const recent = (this.byIp.get(key) ?? []).filter((t) => now - t < FeedbackQuota.PER_HOUR_MS);
    if (recent.length >= FeedbackQuota.PER_IP) { this.byIp.set(key, recent); return 'address'; }
    if (this.today >= FeedbackQuota.PER_DAY) return 'day';
    recent.push(now);
    this.byIp.set(key, recent);
    this.today++;
    // (Forget addresses that have gone quiet, so the map stays small.)
    if (this.byIp.size > 5000) for (const [k, ts] of this.byIp) if (ts.every((t) => now - t >= FeedbackQuota.PER_HOUR_MS)) this.byIp.delete(k);
    return 'ok';
  }
}

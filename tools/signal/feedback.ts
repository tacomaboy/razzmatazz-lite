/**
 * Player feedback: the FEEDBACK form in the game's menus (src/ui/feedback.ts) posts to /signal/feedback,
 * and the Worker emails it to Jason (docs/hosting.md, "Player feedback"). His address is never in the
 * game, the repository or a reply: it is a Worker secret (FEEDBACK_TO), and Cloudflare only sends to
 * addresses verified in the account's Email Routing.
 *
 * The request, JSON:
 *   { kind: 'BUG' | 'IDEA' | 'OTHER', text: 1-2000 characters, contact?: 0-120 characters,
 *     ctx?: { v: build, scene, mode: 'single' | 'host' | 'guest', sector, controls, screen: 'WxH', ua } }
 * Only `kind` and `text` decide whether it is taken (400 otherwise); a malformed `ctx` field is dropped.
 * Replies: 204 sent, 400 bad request, 413 too big, 429 too often (5 an hour from one address, 40 a day
 * in all), 503 email not set up, 502 the email could not be sent. Every report that is taken is also
 * written to Workers Logs first, so nothing is lost on a 503 or 502.
 *
 * Everything here is pure (no Workers APIs), so the dev server and `npm run test:signal` use it too.
 */
import { CONTROLS, MODES, SCENES } from './pulse';

export const FEEDBACK_KINDS = ['BUG', 'IDEA', 'OTHER'] as const;
export type FeedbackKind = typeof FEEDBACK_KINDS[number];

/** Largest request body, in bytes (2,000 characters of any script fit). */
export const FEEDBACK_MAX = 16 * 1024;
export const TEXT_MAX = 2000;
export const CONTACT_MAX = 120;

export interface Feedback {
  kind: FeedbackKind;
  text: string;
  contact: string;
  ctx: { v?: string; scene?: string; mode?: string; sector?: number; controls?: string; screen?: string; ua?: string };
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
  return { kind, text, contact, ctx };
}

/** A plain email address (one, no display name), fit to be a Reply-To. */
export function isEmail(s: string): boolean {
  return s.length <= CONTACT_MAX && /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)+$/.test(s);
}

/** The email for one piece of feedback. */
export function feedbackEmail(fb: Feedback, meta: { country?: string | null; browser?: string; os?: string; at: Date }): { subject: string; text: string; replyTo?: string } {
  const first = fb.text.split('\n')[0].replace(/\s+/g, ' ').trim();
  const short = Array.from(first).length > 60 ? `${Array.from(first).slice(0, 57).join('')}...` : first;
  const c = fb.ctx;
  const line = (pairs: [string, unknown][]): string => pairs.filter(([, v]) => v !== undefined && v !== null && v !== '').map(([k, v]) => `${k}: ${v}`).join('  |  ');
  const text = [
    `${fb.kind} from a Razzmatazz player`,
    '',
    fb.text,
    '',
    '--',
    `Contact: ${fb.contact || '(none given)'}${fb.contact && !isEmail(fb.contact) ? ' (not an email address, so replying will not reach them)' : ''}`,
    line([['Build', c.v], ['Scene', c.scene], ['Mode', c.mode], ['Sector', c.sector]]),
    line([['Controls', c.controls], ['Screen', c.screen], ['Browser', c.ua ?? meta.browser], ['System', meta.os], ['Country', meta.country]]),
    `Sent ${meta.at.toISOString().slice(0, 16).replace('T', ' ')} UTC from razzmatazzgame.com's feedback form.`,
  ].filter((l, i, all) => l !== '' || all[i - 1] !== '').join('\n');
  return { subject: `[Razzmatazz] ${fb.kind}: ${short}`, text, ...(isEmail(fb.contact) ? { replyTo: fb.contact } : {}) };
}

/** One structured line for Workers Logs (the fallback copy). */
export function feedbackLog(fb: Feedback, country?: string | null): Record<string, string | number> {
  return { feedback: fb.kind, text: fb.text, contact: fb.contact, country: country ?? 'XX', ...fb.ctx };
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
    const recent = (this.byIp.get(ip) ?? []).filter((t) => now - t < FeedbackQuota.PER_HOUR_MS);
    if (recent.length >= FeedbackQuota.PER_IP) { this.byIp.set(ip, recent); return 'address'; }
    if (this.today >= FeedbackQuota.PER_DAY) return 'day';
    recent.push(now);
    this.byIp.set(ip, recent);
    this.today++;
    // (Forget addresses that have gone quiet, so the map stays small.)
    if (this.byIp.size > 5000) for (const [k, ts] of this.byIp) if (ts.every((t) => now - t >= FeedbackQuota.PER_HOUR_MS)) this.byIp.delete(k);
    return 'ok';
  }
}

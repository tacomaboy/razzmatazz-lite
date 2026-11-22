/**
 * Player feedback, headless (run by `npm run test:signal`): what is taken, what the email says (and
 * that nothing a player types can add a header to it), and how often it may be sent.
 */
import { FeedbackQuota, feedbackEmail, feedbackLog, isEmail, parseFeedback } from './feedback';

export function feedbackTests(check: (cond: boolean, what: string) => void): void {
  const good = { kind: 'BUG', text: '  The gate spins forever\nafter I dock twice.  ', contact: 'pilot@example.com',
    ctx: { v: 'BffLMOW-', scene: 'docked', mode: 'host', sector: 3, controls: 'touch', screen: '740x360', ua: 'Chrome 131' } };
  const fb = parseFeedback(good);
  check(!!fb && fb.kind === 'BUG' && fb.text === 'The gate spins forever\nafter I dock twice.' && fb.contact === 'pilot@example.com'
    && fb.ctx.scene === 'docked' && fb.ctx.sector === 3 && fb.ctx.screen === '740x360', 'feedback is taken: trimmed, line breaks kept, its context with it');
  const bad = (o: Record<string, unknown>): boolean => parseFeedback({ ...good, ...o }) === null;
  check(bad({ kind: 'bug' }) && bad({ kind: 'SPAM' }) && bad({ text: '' }) && bad({ text: '   \n ' }) && bad({ text: 42 }) && bad({ text: 'x'.repeat(2001) }),
    'a wrong kind, an empty text or one over 2,000 characters is refused');
  check(parseFeedback(null) === null && parseFeedback([]) === null && parseFeedback('BUG') === null, 'and so is anything but an object');
  check(parseFeedback({ ...good, text: 'ü'.repeat(2000) })?.text.length === 2000, 'any script counts by characters, 2,000 of them fit');
  const loose = parseFeedback({ kind: 'IDEA', text: 'More ships', ctx: { v: '../x', scene: 'DROP TABLE', mode: 'admin', sector: -1, controls: 'mind', screen: 'big', ua: '<script>' } });
  check(!!loose && Object.keys(loose.ctx).length === 0 && loose.contact === '', 'a malformed context is dropped, not refused');
  check(parseFeedback({ kind: 'OTHER', text: 'hi', ctx: 'nope' })?.kind === 'OTHER', 'the context is optional');
  const sneaky = parseFeedback({ ...good, text: 'ok\u0000\u202e\u0007 fine', contact: 'a@b.co\r\nBcc: victim@example.com' });
  check(sneaky?.text === 'ok fine' && sneaky?.contact === 'a@b.coBcc: victim@example.com', 'control characters are stripped from what a player types');

  const mail = feedbackEmail(fb!, { country: 'US', browser: 'Chrome', os: 'Android', at: new Date('2026-11-21T23:59:00Z') });
  check(mail.subject === '[Razzmatazz] BUG: The gate spins forever' && mail.replyTo === 'pilot@example.com', 'the subject is the kind and the first line; Reply-To is the player\'s email');
  check(mail.text.includes('The gate spins forever\nafter I dock twice.') && mail.text.includes('Scene: docked') && mail.text.includes('Country: US')
    && mail.text.includes('Sent 2026-11-21 23:59 UTC'), 'the email carries the text, the context and when it was sent');
  const long = feedbackEmail(parseFeedback({ kind: 'IDEA', text: 'w'.repeat(200) })!, { at: new Date() });
  check(long.subject.length <= 80 && long.subject.endsWith('...') && !('replyTo' in long) && long.text.includes('Contact: (none given)'),
    'a long first line is cut short in the subject; no contact, no Reply-To');
  check(!feedbackEmail(fb!, { country: null, at: new Date() }).text.includes('null'), 'nothing unknown is printed as "null"');
  const notMail = feedbackEmail(sneaky!, { at: new Date() });
  check(!('replyTo' in notMail) && !/[\r\n]/.test(notMail.subject) && notMail.text.includes('not an email address'),
    'a contact that is not one plain address is never a Reply-To, and no header can be smuggled in');
  check(isEmail('a.b+c@d-e.org') && !isEmail('a@b') && !isEmail('a b@c.de') && !isEmail('<a@b.de>') && !isEmail('a@b.de, c@d.de'), 'email addresses are told apart');
  check(feedbackLog(fb!, 'US').feedback === 'BUG' && feedbackLog(fb!, null).country === 'XX', 'and a copy logs as one structured line');

  const q = new FeedbackQuota();
  let t = Date.parse('2026-11-21T10:00:00Z');
  const five = [1, 2, 3, 4, 5].every(() => q.take('1.1.1.1', t) === 'ok');
  check(five && q.take('1.1.1.1', t) === 'address' && q.take('2.2.2.2', t) === 'ok', 'five an hour from one address; others are not held up');
  t += 3600_000;
  check(q.take('1.1.1.1', t) === 'ok', 'an hour on, that address may send again');
  let n = 7;
  for (let i = 0; n < 40; i++) if (q.take(`10.0.0.${i}`, t) === 'ok') n++;
  check(q.take('9.9.9.9', t) === 'day', 'forty a day from everyone together, then no more');
  check(q.take('9.9.9.9', Date.parse('2026-11-22T00:00:01Z')) === 'ok', 'and the next day it starts again');
  const q6 = new FeedbackQuota();
  const sent6 = [1, 2, 3, 4, 5].every((i) => q6.take(`2001:db8:7:8::${i}`, t) === 'ok');
  check(sent6 && q6.take('2001:db8:7:8:ffff:ffff:ffff:ffff', t) === 'address' && q6.take('2001:db8:7:9::1', t) === 'ok',
    'an IPv6 sender is held by its /64: five an hour, whichever addresses in it they use');

  // ---- Screenshots with bug reports.
  const image = (head: number[], size: number): string => Buffer.concat([Buffer.from(head), Buffer.alloc(size - head.length, 7)]).toString('base64');
  const JPEG = [0xff, 0xd8, 0xff, 0xe0], PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  const jpeg = `data:image/jpeg;base64,${image(JPEG, 150 * 1024)}`;
  const withShot = parseFeedback({ ...good, shot: jpeg });
  check(withShot?.shot?.type === 'image/jpeg' && withShot.shot.bytes === 150 * 1024, 'a bug report takes a screenshot (a JPEG, its size counted without decoding it)');
  const shotMail = feedbackEmail(withShot!, { at: new Date() });
  check(shotMail.attachments?.length === 1 && shotMail.attachments[0].filename === 'screenshot.jpg' && shotMail.attachments[0].type === 'image/jpeg'
    && Buffer.from(shotMail.attachments[0].content).equals(Buffer.from(jpeg.slice(23), 'base64')) && shotMail.text.includes('Screenshot attached (150 KB)'),
  'and the email carries it as screenshot.jpg: the image itself, in bytes, not its base64 text (which Cloudflare would encode again)');
  const shotLog = feedbackLog(withShot!, 'US');
  check(shotLog.shot === '150 KB image/jpeg' && !JSON.stringify(shotLog).includes(jpeg.slice(23, 60)), 'the log copy notes it but never holds the image');
  check(parseFeedback({ ...good, shot: `data:image/png;base64,${image(PNG, 2048)}` })?.shot?.type === 'image/png'
    && feedbackEmail(parseFeedback({ ...good, shot: `data:image/png;base64,${image(PNG, 2048)}` })!, { at: new Date() }).attachments?.[0].filename === 'screenshot.png', 'a PNG works too');
  const dropped = (shot: unknown, kind = 'BUG'): boolean => { const f = parseFeedback({ ...good, kind, shot }); return !!f && !f.shot; };
  check(dropped(`data:image/jpeg;base64,${image(PNG, 2048)}`) && dropped(`data:image/gif;base64,${image(JPEG, 2048)}`) && dropped('data:image/jpeg;base64,not base64!!')
    && dropped(`data:image/jpeg;base64,${image(JPEG, 601 * 1024)}`) && dropped(42) && dropped('https://example.com/x.jpg'),
  'a screenshot that is not a real JPEG or PNG, or is over 600 KB, is dropped and the report still taken');
  check(dropped(jpeg, 'IDEA') && dropped(jpeg, 'OTHER'), 'only bug reports carry one');
  check(feedbackEmail(fb!, { at: new Date() }).text.includes('No screenshot (the player left it out).') && !('attachments' in feedbackEmail(fb!, { at: new Date() })),
    'a bug report without one says so');
}

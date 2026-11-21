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
}

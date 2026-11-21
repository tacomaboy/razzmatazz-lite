/**
 * The signaling rooms' rules, headless, on a clock of the test's own (`npm run test:signal`): only the
 * host (with the token `open` gave it) may collect offers, answer them or close the room; a code in
 * use cannot be opened again; callers are held to their budgets; stale rooms go.
 */
import { Rooms, type Caller } from './rooms';
import { pulseTests } from './pulsetest';
import { feedbackTests } from './feedbacktest';

function check(cond: boolean, what: string): void {
  if (cond) console.log(`  ok  ${what}`);
  else { console.log(`FAIL: ${what}`); process.exitCode = 1; }
}

const rooms = new Rooms();
let now = 1_000_000;
const handle = (method: string, op: string, q: Record<string, string>, body?: unknown, caller: Caller = {}) =>
  rooms.handle(method, op, new URLSearchParams(q), body, now, caller);
const J = (r: { json?: unknown }): any => r.json ?? {};

/** Fresh session codes, from the code alphabet only. */
const ALPHA = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
let serial = 0;
const fresh = (): string => {
  let n = ++serial * 7919, s = '';
  for (let i = 0; i < 6; i++) { s += ALPHA[n % 32]; n = Math.floor(n / 32); }
  return s;
};
const GUEST = 'abcdef0123456789', OTHER = 'ffffffffffffffffffffffffffffffff';

// The host's calls need the host's token.
{
  const code = fresh();
  const o = handle('POST', 'open', { code });
  const token = J(o).token as string;
  check(o.status === 200 && /^[a-f0-9]{32}$/.test(token), 'opening a code gives the host a 32-character token');
  check(handle('POST', 'open', { code }).status === 409, 'a code in use cannot be opened again');
  const offersNo = handle('GET', 'offers', { code, after: '0' });
  const answerNo = handle('POST', 'answer', { code }, { id: GUEST, sdp: 'evil' });
  const closeNo = handle('POST', 'close', { code });
  check(offersNo.status === 403 && answerNo.status === 403 && closeNo.status === 403, 'without the token: no offers, no answering, no closing (403)');
  const wrong = { token: OTHER };
  check(handle('GET', 'offers', { code, after: '0' }, undefined, wrong).status === 403
    && handle('POST', 'answer', { code }, { id: GUEST, sdp: 'evil' }, wrong).status === 403
    && handle('POST', 'close', { code }, undefined, wrong).status === 403, 'nor with a wrong token');
  check(handle('POST', 'offer', { code }, { id: GUEST, sdp: 'v=0 offer' }).status === 200, 'a guest offers without any token');
  const got = handle('GET', 'offers', { code, after: '0' }, undefined, { token });
  check(got.status === 200 && J(got).offers?.[0]?.id === GUEST && J(got).offers?.[0]?.sdp === 'v=0 offer', 'the host collects the offer with its token');
  check(handle('POST', 'answer', { code }, { id: GUEST, sdp: 'v=0 answer' }, { token }).status === 200, 'and answers it');
  const ans = handle('GET', 'answer', { code, id: GUEST });
  check(ans.status === 200 && J(ans).sdp === 'v=0 answer', 'the guest collects the answer');
  check(handle('GET', 'answer', { code, id: GUEST }).status === 204, 'once');
  check(handle('POST', 'offer', { code }, { id: 'XYZ', sdp: 'x' }).status === 400 && handle('POST', 'offer', { code }, { id: GUEST, sdp: 'x'.repeat(64 * 1024 + 1) }).status === 400, 'a malformed or oversized offer is refused (400)');
  check(handle('POST', 'close', { code }, undefined, { token }).status === 200, 'the host closes the room');
  check(handle('POST', 'offer', { code }, { id: GUEST, sdp: 'x' }).status === 404, 'and the code finds nothing after');
}

// A host whose page reloaded takes its code back with its token; nobody else can.
{
  const code = fresh();
  const token = J(handle('POST', 'open', { code })).token as string;
  handle('POST', 'offer', { code }, { id: GUEST, sdp: 'stale' });
  check(handle('POST', 'open', { code }, undefined, { token: OTHER }).status === 409, 'a room in use is not opened again with a wrong token');
  const again = handle('POST', 'open', { code }, undefined, { token });
  check(again.status === 200 && J(again).token === token, 'its own host, reloaded, opens it again with the token it had');
  check((J(handle('GET', 'offers', { code, after: '0' }, undefined, { token })).offers ?? []).length === 0, 'with nothing left waiting for the page that went away');
  handle('POST', 'close', { code }, undefined, { token });
}

// Guessing codes: an address that keeps missing is stopped for a while; others are not.
{
  const ip = { ip: '9.9.9.9' };
  let misses = 0;
  for (let i = 0; i < 30; i++) if (handle('POST', 'offer', { code: fresh() }, { id: GUEST, sdp: 'x' }, ip).status === 404) misses++;
  check(misses === 30, 'thirty guesses at codes nobody opened: 404 each');
  check(handle('POST', 'open', { code: fresh() }, undefined, ip).status === 429, 'then that address is refused anything (429)');
  check(handle('POST', 'open', { code: fresh() }, undefined, { ip: '8.8.8.8' }).status === 200, 'while another address carries on');
  now += 10 * 60e3 + 1;
  check(handle('POST', 'open', { code: fresh() }, undefined, ip).status === 200, 'ten minutes on, the guesser may try again');
}

// Opening rooms: twenty in ten minutes per address.
{
  const ip = { ip: '7.7.7.7' };
  let ok = 0;
  for (let i = 0; i < 20; i++) if (handle('POST', 'open', { code: fresh() }, undefined, ip).status === 200) ok++;
  check(ok === 20, 'an address opens twenty sessions');
  check(handle('POST', 'open', { code: fresh() }, undefined, ip).status === 429, 'but not a twenty-first in the same ten minutes');
}

// Calls of any kind: 900 a minute per address.
{
  const code = fresh();
  handle('POST', 'open', { code });
  const ip = { ip: '6.6.6.6' };
  let ok = 0;
  for (let i = 0; i < 900; i++) if (handle('GET', 'answer', { code, id: GUEST }, undefined, ip).status === 204) ok++;
  check(ok === 900, '900 calls in a minute from one address are answered');
  check(handle('GET', 'answer', { code, id: GUEST }, undefined, ip).status === 429, 'the 901st is refused (429)');
  now += 60e3;
  check(handle('GET', 'answer', { code, id: GUEST }, undefined, ip).status === 204, 'a minute on, it is answered again');
}

// Stale rooms go.
{
  const code = fresh();
  handle('POST', 'open', { code });
  check(rooms.size > 1, `rooms are open (${rooms.size})`);
  now += 2 * 3600e3 + 2000;
  check(handle('POST', 'offer', { code }, { id: GUEST, sdp: 'x' }).status === 404, 'a room untouched for two hours is gone');
  check(rooms.size === 0, 'and so is every other room left open');
}

// The play reports and the stats page (tools/signal/pulse.ts, stats.ts).
await pulseTests(check);
// Player feedback (tools/signal/feedback.ts).
feedbackTests(check);

if (process.exitCode !== 1) console.log('OK: the signaling rooms, the play reports, the stats page and player feedback hold.');

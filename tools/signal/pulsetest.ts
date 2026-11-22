/**
 * The play reports and the stats page, headless (run by `npm run test:signal`, after the rooms):
 * a report is kept only when every field fits, the stats page escapes everything a report carries,
 * and only a genuine Cloudflare Access pass opens it.
 */
import { clean, family, pulseLine, pulseLog, pulsePoint } from './pulse';
import { QUERIES, accessAllows, renderStats } from './stats';

export async function pulseTests(check: (cond: boolean, what: string) => void): Promise<void> {
  // ---- Reports.
  const good = { k: 'beat', id: '0123456789abcdef', b: 'MNnUn0Pc', sc: 'space', m: 'host', c: 'touch', s: '740x360', t: 12.34, a: 1, sec: 3, n: 2, fps: 58.6 };
  const android = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36';
  const p = pulsePoint(good, { country: 'US', ua: android });
  check(!!p && p.indexes[0] === good.id && p.blobs[0] === 'beat' && p.blobs[5] === 'US' && p.blobs[6] === 'Chrome' && p.blobs[7] === 'Android'
    && p.doubles[0] === 12.3 && p.doubles[4] === 59, 'a beat becomes a data point: kind, country, browser, system, numbers rounded');
  check(p?.blobs.length === 11 && p?.doubles.length === 6, 'eleven blobs and six doubles, as POINT lays them out');
  const bad = (o: Record<string, unknown>): boolean => pulsePoint({ ...good, ...o }, {}) === null;
  check(bad({ k: 'hello' }) && bad({ sc: 'kitchen' }) && bad({ m: 'admin' }) && bad({ c: 'joystick' }), 'unknown kinds, scenes, modes and controls are refused');
  check(bad({ id: 'XYZ' }) && bad({ id: '0123456789ABCDEF' }) && bad({ b: '../../x' }) && bad({ s: '1e9x1' }) && bad({ a: 2 })
    && bad({ t: 'soon' }) && bad({ fps: NaN }) && bad({ sec: undefined }), 'malformed ids, builds, screens and numbers are refused');
  check(pulsePoint(null, {}) === null && pulsePoint('beat', {}) === null && pulsePoint([], {}) === null, 'and so is anything but a report');
  check(pulsePoint({ ...good, k: 'error' }, {}) === null, 'an error needs a message');
  const e = pulsePoint({ ...good, k: 'error', msg: `<img src=x onerror=alert(1)>\u0000‮${'x'.repeat(900)}`, at: 'assets/index-MNnUn0Pc.js:1:2345\nfoo' }, { country: 'evil<', ua: null });
  check(!!e && e.blobs[9].length <= 300 && !/[\u0000‮]/.test(e.blobs[9]) && e.blobs[10].includes('\n') && e.blobs[5] === 'XX' && e.blobs[6] === 'Other',
    'error text is cut to size and stripped of control characters (lines kept); a bad country reads XX');
  check(pulsePoint({ ...good, fps: 1e9, n: 0, t: -5 }, {})?.doubles.join(',') === '0,1,3,1,1000,0', 'numbers are held to sane ranges');
  check(pulsePoint({ ...good, s: '0x0' }, {}) !== null, 'a tab opened in the background (a 0x0 window) still reports');
  check(pulsePoint({ ...good, k: 'start', load: 3.27 }, {})?.doubles[5] === 3.3 && bad({ k: 'start' }), 'a start carries its load time (and must)');
  check(pulseLine(p!).startsWith('pulse beat 0123456789abcdef build=MNnUn0Pc space/host touch 740x360 Chrome/Android US'), 'a report prints as one line');
  const log = pulseLog(p!), errLog = pulseLog(e!);
  check(log.pulse === 'beat' && log.page === good.id && log.controls === 'touch' && log.country === 'US' && log.fps === 59 && log.active === 1
    && !('load' in log) && !('error' in log), 'and logs as one structured line, field by field');
  check(errLog.pulse === 'error' && typeof errLog.error === 'string' && String(errLog.where).startsWith('assets/index-MNnUn0Pc.js:1:2345'),
    'an error line carries its message and where it happened');
  const iphone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
  check(family(iphone).os === 'iOS' && family(iphone).browser === 'Safari' && family('Mozilla/5.0 (Windows NT 10.0) Chrome/131.0 Safari/537.36 Edg/131.0').browser === 'Edge',
    'browser and system families');
  check(clean(42, 10) === '' && clean('a\tb', 10) === 'a?b', 'clean() keeps strings only and marks tabs and the like');

  // ---- The stats page.
  const html = renderStats({
    now: [{ mode: 'single', players: '3' }, { mode: 'host', players: '1' }, { mode: 'guest', players: '1' }],
    days: [{ day: '2026-11-21', visits: '40', beats: '120', mpBeats: '24', errors: '2' }],
    mix: [{ kind: 'start', scene: 'title', mode: 'single', controls: 'touch', country: 'US', browser: 'Safari', os: 'iOS', n: '7' },
      { kind: 'beat', scene: 'space', mode: 'host', controls: 'keys', country: 'GB', browser: 'Chrome', os: 'Windows', n: '12' }],
    speed: [{ kind: 'beat', controls: 'keys', fps: '60', load: '0', n: '12' }, { kind: 'start', controls: 'keys', fps: '0', load: '2.4', n: '5' }],
    errors: [{ message: '<script>alert(1)</script>', place: 'x"><b>', build: 'MNnUn0Pc', n: '3', pages: '2', lastSeen: '2026-11-21 20:00', scene: 'space', browser: 'Chrome', os: 'Windows' }],
    builds: [{ build: 'MNnUn0Pc', pages: '9', firstSeen: '2026-11-21 19:00', lastSeen: '2026-11-21 20:04' }],
  }, '2026-11-21T20:05:00.000Z', '');
  check(!/<script/i.test(html) && html.includes('&#60;script&#62;') && !html.includes('x"><b>'), 'the stats page escapes what reports carry, and holds no script');
  check(html.includes('<div class="num">5</div>') && html.includes('2 in sessions') && html.includes('<div class="num">10.0</div>'),
    'it counts the players now (2 of them in sessions) and the hours played today (120 beats = 10 h)');
  check(Object.values(QUERIES).every((q) => q.includes('FROM razzmatazz_play') && !/undefined|\$\{/.test(q)), 'every query reads the play reports');
  // (Analytics Engine's formatDateTime is ClickHouse's: %M is the month's name, %i the minutes.)
  check(Object.values(QUERIES).every((q) => !q.includes('%M')), 'times are formatted with %i for minutes, never %M (a month name)');

  // ---- Access passes.
  const team = 'razz.cloudflareaccess.com', aud = 'AUD1';
  const rsa = { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' };
  const keys = await crypto.subtle.generateKey(rsa, true, ['sign', 'verify']) as CryptoKeyPair;
  const stranger = await crypto.subtle.generateKey(rsa, true, ['sign', 'verify']) as CryptoKeyPair;
  const jwk = { ...(await crypto.subtle.exportKey('jwk', keys.publicKey)), kid: 'k1' };
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (u: unknown) => new Response(JSON.stringify({ keys: [jwk] }),
    { status: u === `https://${team}/cdn-cgi/access/certs` ? 200 : 404 })) as typeof fetch;
  const b64 = (x: Uint8Array | string): string => Buffer.from(x).toString('base64url');
  const sign = async (claims: object, key = keys.privateKey): Promise<string> => {
    const h = b64(JSON.stringify({ alg: 'RS256', kid: 'k1' })), body = b64(JSON.stringify(claims));
    const s = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, new TextEncoder().encode(`${h}.${body}`)));
    return `${h}.${body}.${b64(s)}`;
  };
  const now = Date.now();
  const claims = { aud: [aud], iss: `https://${team}`, exp: now / 1000 + 600, email: 'jason@example.com' };
  const req = (jwt?: string): Request => new Request('https://razzmatazzgame.com/stats', { headers: jwt ? { 'cf-access-jwt-assertion': jwt } : {} });
  const allows = (jwt?: string, t = team): Promise<boolean> => accessAllows(req(jwt), t, aud, now);
  try {
    check(await allows(await sign(claims)), 'a genuine Access pass opens the stats page');
    check(!(await allows()), 'no pass, no page');
    check(!(await allows(await sign({ ...claims, aud: ['OTHER'] }))), 'nor with a pass for another application');
    check(!(await allows(await sign({ ...claims, exp: now / 1000 - 1 }))), 'nor with an expired one');
    check(!(await allows(await sign({ ...claims, iss: 'https://evil.cloudflareaccess.com' }))), 'nor with one from another team');
    check(!(await allows(await sign(claims, stranger.privateKey))), 'nor with one signed by another key');
    const [h, , s] = (await sign(claims)).split('.');
    check(!(await allows(`${h}.${b64(JSON.stringify({ ...claims, email: 'evil@example.com' }))}.${s}`)), 'nor with one altered after signing');
    check(!(await allows(await sign(claims), 'evil.example.com')), 'and the team must be a cloudflareaccess.com domain');
  } finally {
    globalThis.fetch = realFetch;
  }
}

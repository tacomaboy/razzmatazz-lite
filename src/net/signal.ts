/**
 * The signaling service's client: the few calls that turn a session code into a WebRTC connection.
 * The same small HTTP API is served at /signal by the dev server (vite.config.ts, in memory, for
 * testing on one machine or a home network) and by the deployed Worker (tools/signal/worker.ts).
 *
 *   POST {base}/open?code=C                    the host registers its code: {token} (409 if it is in use)
 *   POST {base}/close?code=C                   host: and lets it go
 *   POST {base}/offer?code=C   {id, sdp}       a guest offers (404 if no such session)
 *   GET  {base}/offers?code=C&after=N          host: collects offers numbered above N
 *   POST {base}/answer?code=C  {id, sdp}       host: answers one
 *   GET  {base}/answer?code=C&id=I             the guest collects its answer (204 until there is one)
 *
 * "host:" calls carry the token from `open` in an x-razz-host header; the service refuses them
 * without it (403), so knowing a code lets a guest knock and nothing more.
 */
export interface Offer { n: number; id: string; sdp: string }

/** The code asked for is someone else's session (the host picks another). */
export class CodeInUse extends Error {
  constructor() { super('THAT CODE IS IN USE'); }
}

export class Signal {
  constructor(readonly base: string) {}

  /** Served from this machine or this home network (no STUN needed to reach each other). */
  get isLocal(): boolean {
    let host = '';
    try { host = new URL(this.base, globalThis.location?.href ?? 'http://localhost/').hostname; } catch { return false; }
    return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.local')
      || /^(10|127)\./.test(host) || /^192\.168\./.test(host) || /^172\.(1[6-9]|2\d|3[01])\./.test(host);
  }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown, token?: string): Promise<Response> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (token) headers['x-razz-host'] = token;
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    if (res.status === 404) throw new Error('NO SESSION WITH THAT CODE');
    if (res.status === 409) throw new CodeInUse();
    if (res.status === 429) throw new Error('TOO MANY TRIES - WAIT A FEW MINUTES');
    if (res.status === 403) throw new Error('THE SESSION SERVICE REFUSED THAT');
    if (!res.ok && res.status !== 204) throw new Error(`SIGNALING FAILED (${res.status})`);
    return res;
  }

  /** Register a code; returns the host's token for the calls only the host may make. */
  async open(code: string): Promise<string> {
    const res = await this.call('POST', `/open?code=${encodeURIComponent(code)}`);
    const j = (await res.json()) as { token?: string };
    if (!j.token) throw new Error('SIGNALING FAILED (NO TOKEN)');
    return j.token;
  }
  async close(code: string, token: string): Promise<void> { await this.call('POST', `/close?code=${encodeURIComponent(code)}`, undefined, token); }
  async offer(code: string, id: string, sdp: string): Promise<void> { await this.call('POST', `/offer?code=${encodeURIComponent(code)}`, { id, sdp }); }
  async answer(code: string, id: string, sdp: string, token: string): Promise<void> { await this.call('POST', `/answer?code=${encodeURIComponent(code)}`, { id, sdp }, token); }

  async offers(code: string, after: number, token: string): Promise<Offer[]> {
    const res = await this.call('GET', `/offers?code=${encodeURIComponent(code)}&after=${after}`, undefined, token);
    const j = (await res.json()) as { offers?: Offer[] };
    return j.offers ?? [];
  }

  async answerFor(code: string, id: string): Promise<string | null> {
    const res = await this.call('GET', `/answer?code=${encodeURIComponent(code)}&id=${encodeURIComponent(id)}`);
    if (res.status === 204) return null;
    const j = (await res.json()) as { sdp?: string };
    return j.sdp ?? null;
  }
}

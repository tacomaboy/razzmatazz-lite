/**
 * The signaling service's client: the few calls that turn a session code into a WebRTC connection.
 * The same small HTTP API is served by the dev server (vite.config.ts, in memory, for testing on one
 * machine) and, for play over the internet, by a tiny deployed service (tools/signal-worker).
 *
 *   POST {base}/open?code=C                    the host registers its code
 *   POST {base}/close?code=C                   and lets it go
 *   POST {base}/offer?code=C   {id, sdp}       a guest offers (404 if no such session)
 *   GET  {base}/offers?code=C&after=N          the host collects offers numbered above N
 *   POST {base}/answer?code=C  {id, sdp}       the host answers one
 *   GET  {base}/answer?code=C&id=I             the guest collects its answer (204 until there is one)
 */
export interface Offer { n: number; id: string; sdp: string }

export class Signal {
  constructor(readonly base: string) {}

  /** Served by the dev server on this machine (no STUN needed between local tabs). */
  get isLocal(): boolean {
    return this.base.startsWith('/') || /^https?:\/\/(localhost|127\.0\.0\.1)/.test(this.base);
  }

  private async call(method: 'GET' | 'POST', path: string, body?: unknown): Promise<Response> {
    const res = await fetch(`${this.base}${path}`, {
      method,
      headers: body === undefined ? undefined : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 404) throw new Error('NO SESSION WITH THAT CODE');
    if (!res.ok && res.status !== 204) throw new Error(`SIGNALING FAILED (${res.status})`);
    return res;
  }

  async open(code: string): Promise<void> { await this.call('POST', `/open?code=${encodeURIComponent(code)}`); }
  async close(code: string): Promise<void> { await this.call('POST', `/close?code=${encodeURIComponent(code)}`); }
  async offer(code: string, id: string, sdp: string): Promise<void> { await this.call('POST', `/offer?code=${encodeURIComponent(code)}`, { id, sdp }); }
  async answer(code: string, id: string, sdp: string): Promise<void> { await this.call('POST', `/answer?code=${encodeURIComponent(code)}`, { id, sdp }); }

  async offers(code: string, after: number): Promise<Offer[]> {
    const res = await this.call('GET', `/offers?code=${encodeURIComponent(code)}&after=${after}`);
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

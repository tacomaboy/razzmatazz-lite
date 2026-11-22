/**
 * A request body, read no further than a limit. Cloudflare takes bodies of up to 100 MB on the free
 * plan, and a Worker or Durable Object that reads one whole (`await req.text()`) before it checks the
 * size can run out of memory (128 MB) on a single request. So the size a request states is checked
 * first, and the body is then read piece by piece and dropped the moment it passes the limit (a body
 * sent without a stated size, or one that lies about it, stops there too).
 *
 * Pure web APIs (Headers, ReadableStream, TextDecoder), so `npm run test:signal` runs it in Node.
 */
export async function readCapped(req: { headers: Headers; body: ReadableStream<Uint8Array> | null }, max: number): Promise<string | null> {
  const said = req.headers.get('content-length');
  if (said !== null && !(Number(said) <= max)) return null;
  if (!req.body) return '';
  const reader = req.body.getReader();
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => undefined);
      return null;
    }
    parts.push(value);
  }
  const all = new Uint8Array(size);
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.byteLength; }
  return new TextDecoder().decode(all);
}

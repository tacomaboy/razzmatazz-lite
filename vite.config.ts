import { defineConfig, type Plugin } from 'vite';
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { Rooms } from './tools/signal/rooms';
import { PULSE_MAX, pulseLine, pulsePoint } from './tools/signal/pulse';
import { FEEDBACK_MAX, FeedbackQuota, feedbackEmail, parseFeedback } from './tools/signal/feedback';

/**
 * Dev only: POST /__sink?set=music&name=flight with a body saves it as gallery/<set>/<name>.wav.
 * The music judge renders songs in the browser (the game's own Web Audio engine) and sends them
 * here, since a page cannot write files. Names are restricted to letters, digits, - and _.
 */
function sink(): Plugin {
  return {
    name: 'razz-dev-sink',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__sink', (req, res) => {
        const url = new URL(req.url ?? '', 'http://localhost');
        const set = url.searchParams.get('set') ?? '', name = url.searchParams.get('name') ?? '';
        if (req.method !== 'POST' || !/^[a-z0-9_-]{1,40}$/i.test(set) || !/^[a-z0-9_-]{1,60}$/i.test(name)) {
          res.statusCode = 400;
          res.end('bad request');
          return;
        }
        const parts: Buffer[] = [];
        req.on('data', (c: Buffer) => parts.push(c));
        req.on('end', () => {
          const dir = join(process.cwd(), 'gallery', set);
          mkdirSync(dir, { recursive: true });
          writeFileSync(join(dir, `${name}.wav`), Buffer.concat(parts));
          res.end('ok');
        });
      });
    },
  };
}

/**
 * The multiplayer signaling service (src/net/signal.ts) at /signal, in memory, for `npm run dev` and
 * `npm run preview`: sessions can be hosted and joined between tabs or machines on this network. The
 * deployed game has the same API at the same path (tools/signal/worker.ts); nothing of this goes into
 * the build.
 */
function signal(): Plugin {
  const rooms = new Rooms();
  const feedbackQuota = new FeedbackQuota();
  const serve = (server: { middlewares: { use(path: string, fn: (req: IncomingMessage, res: ServerResponse) => void): void } }): void => {
    server.middlewares.use('/signal', (req, res) => {
      const url = new URL(req.url ?? '', 'http://localhost');
      const op = url.pathname.replace(/^\/+/, '');
      const reply = (body: unknown): void => {
        const token = req.headers['x-razz-host'];
        const r = rooms.handle(req.method ?? 'GET', op, url.searchParams, body, Date.now(), {
          token: typeof token === 'string' ? token : null,
          ip: req.socket.remoteAddress ?? null,
        });
        res.statusCode = r.status;
        res.setHeader('cache-control', 'no-store');
        if (r.json === undefined) { res.end(); return; }
        res.setHeader('content-type', 'application/json');
        res.end(JSON.stringify(r.json));
      };
      if (req.method !== 'POST') { reply(undefined); return; }
      const parts: Buffer[] = [];
      let size = 0;
      req.on('data', (c: Buffer) => { size += c.length; if (size <= Math.max(256 * 1024, FEEDBACK_MAX)) parts.push(c); });
      req.on('end', () => {
        let body: unknown;
        try { body = parts.length ? JSON.parse(Buffer.concat(parts).toString('utf8')) : undefined; } catch { body = undefined; }
        // A play report (tools/signal/pulse.ts): checked as the hosted game checks it, and printed.
        // Player feedback (tools/signal/feedback.ts): checked and limited as the hosted game does, and the
        // email it would send is printed instead (nothing is sent from here).
        if (op === 'feedback') {
          const fb = size <= FEEDBACK_MAX ? parseFeedback(body) : null;
          const q = fb ? feedbackQuota.take(req.socket.remoteAddress ?? 'local', Date.now()) : 'ok';
          res.statusCode = size > FEEDBACK_MAX ? 413 : !fb ? 400 : q !== 'ok' ? 429 : 204;
          if (fb && q === 'ok') {
            const mail = feedbackEmail(fb, { country: null, at: new Date() });
            // (A screenshot is saved to .gallery/feedback/, which git ignores, to be looked at.)
            let saved = '';
            if (fb.shot) {
              const dir = join(process.cwd(), '.gallery', 'feedback');
              mkdirSync(dir, { recursive: true });
              saved = join(dir, `${new Date().toISOString().replace(/[:.]/g, '-')}.${fb.shot.type === 'image/png' ? 'png' : 'jpg'}`);
              writeFileSync(saved, Buffer.from(fb.shot.base64, 'base64'));
            }
            console.log(`feedback (dev server, not emailed)\n  Subject: ${mail.subject}${mail.replyTo ? `\n  Reply-To: ${mail.replyTo}` : ''}\n  ${mail.text.replace(/\n/g, '\n  ')}${saved ? `\n  (screenshot saved to ${saved})` : ''}`);
          }
          res.end();
          return;
        }
        if (op === 'pulse') {
          const ua = req.headers['user-agent'];
          const point = size <= PULSE_MAX ? pulsePoint(body, { country: null, ua: typeof ua === 'string' ? ua : null }) : null;
          if (point) console.log(pulseLine(point));
          res.statusCode = point ? 204 : 400;
          res.end();
          return;
        }
        reply(body);
      });
    });
  };
  return {
    name: 'razz-signal',
    configureServer: serve,
    configurePreviewServer: serve,
  };
}

/**
 * `npm run preview` only: the hosted game's response headers (public/_headers, which Cloudflare
 * applies in production), so the content security policy is tried out locally before it ships.
 * A small reading of the format: a path pattern (`*` matches anything) on its own line, then
 * indented `Name: value` lines; `#` starts a comment.
 */
function headers(): Plugin {
  return {
    name: 'razz-preview-headers',
    configurePreviewServer(server) {
      const rules: { re: RegExp; set: [string, string][] }[] = [];
      for (const line of readFileSync(join(process.cwd(), 'public', '_headers'), 'utf8').split(/\r?\n/)) {
        if (!line.trim() || line.trim().startsWith('#')) continue;
        if (!/^\s/.test(line)) {
          rules.push({ re: new RegExp(`^${line.trim().replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*')}$`), set: [] });
          continue;
        }
        const at = line.indexOf(':');
        if (at > 0 && rules.length) rules[rules.length - 1].set.push([line.slice(0, at).trim(), line.slice(at + 1).trim()]);
      }
      server.middlewares.use((req, res, next) => {
        const path = new URL(req.url ?? '/', 'http://localhost').pathname;
        for (const r of rules) if (r.re.test(path)) for (const [k, v] of r.set) res.setHeader(k, v);
        next();
      });
    },
  };
}

/**
 * Builds only: the source maps go to .sourcemaps/ (git ignores it) instead of dist/, so they are never
 * published, yet a crash the live game reports can be traced to its source line
 * (`node tools/signal/where.mjs "assets/index-<hash>.js:1:2345"`). Each build's map is named after its
 * script, so the maps of earlier builds stay beside it.
 */
function mapsOut(): Plugin {
  // (Whichever folder this build writes: dist/, or dist-itch/ for itch.io.)
  let outDir = 'dist';
  return {
    name: 'razz-sourcemaps-out',
    apply: 'build',
    configResolved(c) { outDir = c.build.outDir; },
    closeBundle() {
      const from = join(process.cwd(), outDir, 'assets'), to = join(process.cwd(), '.sourcemaps');
      if (!existsSync(from)) return;
      mkdirSync(to, { recursive: true });
      for (const f of readdirSync(from)) {
        if (!f.endsWith('.map')) continue;
        rmSync(join(to, f), { force: true });
        renameSync(join(from, f), join(to, f));
      }
    },
  };
}

export default defineConfig({
  base: './',
  server: { port: 5181, strictPort: true },
  preview: { port: 4181, strictPort: true },
  // 'hidden': maps are made but the scripts do not point to them (and mapsOut takes them out of dist).
  build: { target: 'es2022', outDir: 'dist', sourcemap: 'hidden' },
  plugins: [sink(), signal(), headers(), mapsOut()],
});

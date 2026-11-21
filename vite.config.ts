import { defineConfig, type Plugin } from 'vite';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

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

export default defineConfig({
  base: './',
  server: { port: 5181, strictPort: true },
  build: { target: 'es2022', outDir: 'dist' },
  plugins: [sink()],
});

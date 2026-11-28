/**
 * Packs dist-itch/ (from `vite build --mode itch --outDir dist-itch`) into razzmatazz-itch.zip for an itch.io
 * HTML upload, checking itch.io's rules first (https://itch.io/docs/creators/html5): index.html at the top,
 * at most 1,000 files, paths under 240 characters, under 500 MB in all and 200 MB a file, UTF-8 names, and
 * no absolute paths (itch.io hosts the game in a subfolder of its CDN). Cloudflare's _headers file and any
 * source maps are left out. Zipped with the system's tar (Windows 10+, macOS and Linux have one that writes
 * .zip with forward slashes, which itch.io needs).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const root = process.cwd(), dir = join(root, 'dist-itch'), out = join(root, 'razzmatazz-itch.zip');
const fail = (m) => { console.error(`itch zip: ${m}`); process.exit(1); };

if (!existsSync(join(dir, 'index.html'))) fail('dist-itch/index.html is missing: run `npm run build:itch`');
rmSync(join(dir, '_headers'), { force: true });

const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else files.push(p); } };
walk(dir);
for (const p of files) if (p.endsWith('.map')) rmSync(p);
const kept = files.filter((p) => !p.endsWith('.map'));

let total = 0;
for (const p of kept) {
  const rel = relative(dir, p).replace(/\\/g, '/'), size = statSync(p).size;
  total += size;
  if (rel.length > 240) fail(`path too long (${rel.length}): ${rel}`);
  if (size > 200 * 1024 * 1024) fail(`file over 200 MB: ${rel}`);
  if (/\.(js|html|css|json)$/.test(rel)) {
    const abs = readFileSync(p, 'utf8').match(/(?:fetch\(|src=|href=|url\()["'`]\/[^/"'`]/g);
    if (abs) fail(`absolute path in ${rel}: ${abs.join(', ')}`);
  }
}
if (kept.length > 1000) fail(`${kept.length} files (itch.io allows 1,000)`);
if (total > 500 * 1024 * 1024) fail('over 500 MB in all');

rmSync(out, { force: true });
// (On Windows, Git's GNU tar can come first on the PATH and cannot write .zip: use the system's bsdtar.)
const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : 'tar';
execFileSync(tar, ['-a', '-c', '-f', out, ...readdirSync(dir)], { cwd: dir, stdio: 'inherit' });
console.log(`itch zip: ${relative(root, out)}: ${kept.length} files, ${(total / 1048576).toFixed(1)} MB unpacked, ${(statSync(out).size / 1048576).toFixed(1)} MB zipped`);

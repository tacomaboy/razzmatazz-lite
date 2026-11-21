/**
 * Where a crash in the live game happened, in the source: the stats page (/stats) and Workers Logs
 * show locations in the minified build ("assets/index-<hash>.js:1:23456"); this reads the build's
 * source map, which `npm run build` keeps in .sourcemaps/ (vite.config.ts), and names the source line.
 *
 *   node tools/signal/where.mjs "assets/index-DoGZ-gWz.js:1:482113"
 *   node tools/signal/where.mjs < stack.txt            (any text: every file.js:line:col in it)
 *
 * A build's map is there only if that build was made on this machine (and, for a build made in a
 * temporary export, copied back into .sourcemaps/: docs/hosting.md).
 */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MAPS = join(resolve(dirname(fileURLToPath(import.meta.url)), '..', '..'), '.sourcemaps');
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const DIGIT = new Map([...B64].map((c, i) => [c, i]));

/** A segment's fields (base64 VLQ: five bits a digit, 32 = more digits follow, lowest bit = sign). */
function vlq(s) {
  const out = [];
  let value = 0, shift = 0;
  for (const c of s) {
    const d = DIGIT.get(c);
    if (d === undefined) throw new Error(`not base64: ${c}`);
    value += (d & 31) * 2 ** shift;
    if (d & 32) { shift += 5; continue; }
    out.push(value % 2 ? -Math.floor(value / 2) : value / 2);
    value = 0; shift = 0;
  }
  return out;
}

/** Each generated line's segments: [column, source, line, column, name?], all absolute, 0-based. */
function decode(map) {
  const lines = [];
  let src = 0, line = 0, col = 0, name = 0;
  for (const text of map.mappings.split(';')) {
    const segs = [];
    let gen = 0; // the generated column starts again on each line; the rest carry on
    for (const part of text.split(',')) {
      if (!part) continue;
      const f = vlq(part);
      gen += f[0];
      if (f.length < 4) { segs.push([gen]); continue; }
      src += f[1]; line += f[2]; col += f[3];
      if (f.length > 4) { name += f[4]; segs.push([gen, src, line, col, name]); } else segs.push([gen, src, line, col]);
    }
    lines.push(segs);
  }
  return lines;
}

const cache = new Map();
function load(file) {
  if (!cache.has(file)) {
    const path = join(MAPS, `${file}.map`);
    if (!existsSync(path)) { cache.set(file, null); return null; }
    const map = JSON.parse(readFileSync(path, 'utf8'));
    cache.set(file, { map, lines: decode(map) });
  }
  return cache.get(file);
}

/** Browsers report 1-based lines and columns. */
function where(file, line, col) {
  const m = load(file);
  if (!m) return `no source map (.sourcemaps/${file}.map)`;
  const segs = m.lines[line - 1] ?? [];
  let hit = null;
  for (const s of segs) { if (s[0] <= col - 1) hit = s; else break; }
  if (!hit || hit.length < 4) return 'no mapping';
  const source = (m.map.sourceRoot ? `${m.map.sourceRoot}/` : '') + m.map.sources[hit[1]];
  const clean = source.replace(/^(\.\.\/)+/, '').replace(/^\//, '');
  return `${clean}:${hit[2] + 1}:${hit[3] + 1}${hit.length > 4 ? `  (${m.map.names[hit[4]]})` : ''}`;
}

const input = process.argv.length > 2 ? process.argv.slice(2).join('\n') : readFileSync(0, 'utf8');
const found = [...input.matchAll(/([A-Za-z0-9_.-]+\.js):(\d+):(\d+)/g)];
if (!found.length) {
  console.error('Usage: node tools/signal/where.mjs "assets/index-<hash>.js:1:23456"   (or pipe a stack in)');
  process.exit(1);
}
for (const [all, file, line, col] of found) console.log(`${all}  ->  ${where(file, Number(line), Number(col))}`);

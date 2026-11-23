/**
 * Art judge: shows each picture of a gallery to a vision model and asks for scores
 * against a rubric, then writes the scores and a ranked report next to the pictures.
 * By default the model is local (Ollama) and nothing leaves the machine; with --gemini
 * the pictures go to Google's Gemini API (a sharper eye, paid from the user's credit).
 *
 *   node tools/judge.mjs --dir gallery/scenes                 # judge every picture in the manifest
 *   node tools/judge.mjs --dir gallery/scenes --pairs type    # also: how different do pictures that differ only in `type` look?
 *   node tools/judge.mjs --dir <folder of PNGs> --what "The inside of a boarded warship"   # no manifest: one description for all
 *   node tools/judge.mjs --dir gallery/stations --gemini      # judged by Gemini (gemini-flash-latest; --gemini <model> picks another)
 *   node tools/judge.mjs --dir gallery/ships/judge --rubric ships --pairs race --pairs-only -top   # ships: see SHIPS below
 *
 * Options: --model <name> (default qwen3.8:27b, which can see images), --limit <n>,
 * --only <text> (file names containing it; a comma list matches any part), --host <url> (default: the usage dashboard
 * on :4700 if it answers, else Ollama on :11434), --max-pairs <n> (default 40),
 * --parallel <n> (Gemini only: pictures in flight at once, default 4),
 * --rubric ships (score ship sprites instead of places; pairs are compared on their greyscale
 * copies, <name>-grey.png, where the gallery has them), --pairs-only <text> (compare only
 * pictures whose names contain it), --report <name> (the report's file name, default judge:
 * keeps a partial --only run from overwriting the full report).
 * Gemini reads its key from GEMINI_API_KEY (on Windows, the user's environment if this
 * process has not got it yet), and the report ends with the tokens spent.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : def;
};
const dir = opt('dir', '');
if (!dir) {
  console.error('usage: node tools/judge.mjs --dir <gallery folder> [--pairs <tag>] [--model <name>] [--limit <n>] [--only <text>]');
  process.exit(1);
}
/** --gemini [model]: judged by Google's Gemini API instead of the local model. */
const gi = args.indexOf('--gemini');
const gemini = gi >= 0;
const model = gemini ? (args[gi + 1] && !args[gi + 1].startsWith('--') ? args[gi + 1] : 'gemini-flash-latest') : opt('model', 'qwen3.8:27b');
const parallel = gemini ? Math.max(1, +opt('parallel', '4')) : 1;
/** Tokens the Gemini calls used (the API reports them per call). */
const spent = { in: 0, out: 0, calls: 0 };

/** The API key: this process's environment, else (Windows) the user's, set since this shell started. */
function geminiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('reg', ['query', 'HKCU' + String.fromCharCode(92) + 'Environment', '/v', 'GEMINI_API_KEY'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const m = out.match(/GEMINI_API_KEY +REG_[A-Z_]+ +([^ ]+)/);
      if (m) return m[1].trim();
    } catch {
      // not there
    }
  }
  throw new Error('GEMINI_API_KEY is not set');
}
const limit = +opt('limit', '0');
const only = opt('only', '');
const pairTag = opt('pairs', '');
const maxPairs = +opt('max-pairs', '40');
const rubric = opt('rubric', '');
if (rubric && rubric !== 'ships') { console.error(`unknown rubric ${rubric} (known: ships)`); process.exit(1); }
const pairsOnly = opt('pairs-only', '');
const report = opt('report', 'judge');

/** The pictures to judge: the gallery's manifest, or every PNG in the folder with one shared description. */
function loadShots() {
  const mf = join(dir, 'manifest.json');
  let shots;
  if (existsSync(mf)) shots = JSON.parse(readFileSync(mf, 'utf8'));
  else shots = readdirSync(dir).filter((f) => f.endsWith('.png')).map((f) => ({ name: f.slice(0, -4), what: opt('what', 'A screenshot from the game'), tags: {} }));
  // (A comma list matches any of its parts: --only fighter-,ossar_ judges both sets.)
  if (only) shots = shots.filter((s) => only.split(',').some((o) => s.name.includes(o)));
  if (limit > 0) shots = shots.slice(0, limit);
  return shots.filter((s) => existsSync(join(dir, `${s.name}.png`)));
}

/** The usage dashboard proxy if it is running (it logs the calls), else Ollama itself. */
async function pickHost() {
  const forced = opt('host', '');
  if (forced) return forced;
  for (const h of ['http://localhost:4700', 'http://localhost:11434']) {
    try {
      const r = await fetch(`${h}/api/tags`, { signal: AbortSignal.timeout(2500) });
      if (r.ok) return h;
    } catch {
      // try the next one
    }
  }
  throw new Error('Ollama is not reachable on :4700 or :11434');
}

const RUBRIC = `You are a strict art director reviewing screenshots from a retro pixel-art space game.
The low resolution and visible pixels are the intended style: never mark a picture down for being pixelated.
You are told what each picture is meant to show. Judge the picture against that.
Score each of these from 1 (poor) to 10 (excellent), using the whole range; 5 is merely acceptable:
- clarity: can you tell at a glance what the place is and what its main parts are?
- detail: richness of surfaces, props and small touches (flat empty areas score low)
- depth: sense of space, foreground / midground / background, lighting
- identity: does it look like it belongs to the culture or purpose named in the description, and unlike a generic sci-fi room?
- craft: pixel-art quality (clean shapes, deliberate palette, readable silhouettes, no visual noise)
- overall: your overall rating as game art
Then "best": the strongest thing in the picture (at most 12 words), and "worst": the weakest thing, the first thing you would fix (at most 14 words, concrete).
Answer with JSON only, exactly these keys: {"clarity":n,"detail":n,"depth":n,"identity":n,"craft":n,"overall":n,"best":"...","worst":"..."}`;

const PAIR_RUBRIC = `You are a strict art director reviewing two screenshots from a retro pixel-art space game (the pixelated look is intended).
The two pictures are meant to be two DIFFERENT places. Compare their composition: layout, large shapes, where things are, lighting. Ignore colour alone: the same room in different colours is NOT different.
"different" from 1 to 10: 1 = the same picture recoloured, 5 = same layout with different props, 10 = clearly two different places.
Then "same": what the two share that they should not (at most 14 words), or "nothing".
Answer with JSON only: {"different":n,"same":"..."}`;

// SHIPS (--rubric ships): the fleet's lineup pictures (tools/models/ships/lineup.ts). The fleet's
// redesign is about geometry (every race had become the same dart in different paint), so the
// scores ask about shape and the pairs are shown in greyscale.
const SHIP_RUBRIC = `You are a strict art director reviewing ship sprites from a retro pixel-art space game.
Each picture shows ONE spaceship on a dark background, enlarged. The low resolution and visible pixels are the intended style: never mark a picture down for being pixelated or small.
You are told the ship's class, its race and that race's design language. Judge the ship against that.
Score each of these from 1 (poor) to 10 (excellent), using the whole range; 5 is merely acceptable:
- silhouette: does the outline alone read as a distinct, deliberate shape at this size?
- bow: is it obvious at a glance which end is the front?
- identity: does the SHAPE match the race's design language as described, and look unlike a generic sci-fi dart or arrowhead? (the right colours on a generic hull score low)
- family: could you place it with that race from its shape alone?
- craft: clean, deliberate pixel shapes, layered and detailed for its size; no noise, no stray dots, not a plain brick
- overall: your overall rating as game art
Then "best": the strongest thing about the ship (at most 12 words), and "worst": the weakest thing, the first thing you would fix (at most 14 words, concrete).
Answer with JSON only, exactly these keys: {"silhouette":n,"bow":n,"identity":n,"family":n,"craft":n,"overall":n,"best":"...","worst":"..."}`;

const SHIP_PAIR_RUBRIC = `You are a strict art director reviewing two ship sprites from a retro pixel-art space game (the pixelated look is intended).
They are the same class of ship from two DIFFERENT races, shown in greyscale so that only SHAPE counts: plan outline, proportions, where the mass sits, what sticks out, symmetry.
"different" from 1 to 10: 1 = the same hull, 3 = the same hull with different fins, 5 = the same basic layout with different parts, 8 = clearly different designs, 10 = two unrelated designs nobody could confuse.
Then "same": what the two share that they should not (at most 14 words), or "nothing".
Answer with JSON only: {"different":n,"same":"..."}`;

/** One Gemini call: the rubric as the system instruction, the description and the pictures; JSON back. Retries when rate-limited. */
async function askGemini(system, user, images) {
  const body = {
    systemInstruction: { parts: [{ text: system }] },
    contents: [{ role: 'user', parts: [{ text: user }, ...images.map((data) => ({ inlineData: { mimeType: 'image/png', data } }))] }],
    generationConfig: { temperature: 0.15, responseMimeType: 'application/json' },
  };
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(body), signal: AbortSignal.timeout(180000),
    });
    if ((r.status === 429 || r.status >= 500) && attempt < 5) { await new Promise((ok) => setTimeout(ok, 2000 * 2 ** attempt)); continue; }
    if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
    const j = await r.json();
    spent.calls++;
    spent.in += j.usageMetadata?.promptTokenCount ?? 0;
    spent.out += (j.usageMetadata?.candidatesTokenCount ?? 0) + (j.usageMetadata?.thoughtsTokenCount ?? 0);
    const text = (j.candidates?.[0]?.content?.parts ?? []).map((q) => q.text ?? '').join('');
    const a = text.indexOf('{'), b = text.lastIndexOf('}');
    return JSON.parse(a >= 0 && b > a ? text.slice(a, b + 1) : text);
  }
}

async function ask(host, system, user, images) {
  if (gemini) return askGemini(system, user, images);
  const body = { model, stream: false, think: false, format: 'json', options: { temperature: 0.15 }, messages: [{ role: 'system', content: system }, { role: 'user', content: user, images }] };
  const r = await fetch(`${host}/api/chat`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(300000) });
  if (!r.ok) throw new Error(`${r.status} ${(await r.text()).slice(0, 200)}`);
  const j = await r.json();
  const text = j.message?.content ?? '';
  const a = text.indexOf('{'), b = text.lastIndexOf('}');
  return JSON.parse(a >= 0 && b > a ? text.slice(a, b + 1) : text);
}

const b64 = (name) => readFileSync(join(dir, `${name}.png`)).toString('base64');
const ships = rubric === 'ships';
const KEYS = ships ? ['silhouette', 'bow', 'identity', 'family', 'craft', 'overall'] : ['clarity', 'detail', 'depth', 'identity', 'craft', 'overall'];
/** The picture a pair is compared on: ships use the greyscale copy when the gallery has one. */
const pairB64 = (name) => b64(ships && existsSync(join(dir, `${name}-grey.png`)) ? `${name}-grey` : name);
const num = (v) => Math.max(1, Math.min(10, Number(v) || 0));

const KEY = gemini ? geminiKey() : '';
const host = gemini ? 'the Gemini API' : await pickHost();
const shots = loadShots();
console.log(`judging ${shots.length} pictures in ${dir} with ${model} via ${host}`);
const results = [];
const t0 = Date.now();
/** Run `job` over `items`, `parallel` at a time (Gemini answers in seconds; the local model one at a time). */
async function each(items, job) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(parallel, items.length) }, async () => {
    while (next < items.length) { const k = next++; await job(items[k], k); }
  }));
}
await each(shots, async (s, i) => {
  try {
    const j = await ask(host, ships ? SHIP_RUBRIC : RUBRIC, `This picture is meant to show: ${s.what}`, [b64(s.name)]);
    const row = { name: s.name, what: s.what, tags: s.tags ?? {}, best: String(j.best ?? ''), worst: String(j.worst ?? '') };
    for (const k of KEYS) row[k] = num(j[k]);
    results.push(row);
    console.log(`${String(i + 1).padStart(3)}/${shots.length} ${s.name.padEnd(34)} overall ${row.overall}  ${ships ? `silhouette ${row.silhouette}` : `detail ${row.detail}`}  identity ${row.identity}  | ${row.worst}`);
  } catch (e) {
    console.log(`${String(i + 1).padStart(3)}/${shots.length} ${s.name.padEnd(34)} FAILED: ${e.message}`);
  }
  writeFileSync(join(dir, `${report}.json`), JSON.stringify({ model, results }, null, 1));
});
// (In parallel they finish out of order: keep the manifest's.)
results.sort((a, b) => shots.findIndex((q) => q.name === a.name) - shots.findIndex((q) => q.name === b.name));

// Variety: pictures that share every tag except one should still be different places.
const pairs = [];
if (pairTag) {
  const groups = new Map();
  for (const s of shots) {
    if (pairsOnly && !s.name.includes(pairsOnly)) continue;
    const key = Object.entries(s.tags ?? {}).filter(([k]) => k !== pairTag).map(([k, v]) => `${k}=${v}`).join(',');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(s);
  }
  const todo = [];
  for (const g of groups.values()) for (let a = 0; a < g.length; a++) for (let b = a + 1; b < g.length; b++) todo.push([g[a], g[b]]);
  // A spread of pairs rather than the first group's.
  const step = Math.max(1, Math.floor(todo.length / maxPairs));
  const pick = todo.filter((_, i) => i % step === 0).slice(0, maxPairs);
  console.log(`comparing ${pick.length} pairs that differ in "${pairTag}"`);
  for (const [a, b] of pick) {
    try {
      const j = await ask(host, ships ? SHIP_PAIR_RUBRIC : PAIR_RUBRIC, `First picture: ${a.what}. Second picture: ${b.what}.`, [pairB64(a.name), pairB64(b.name)]);
      pairs.push({ a: a.name, b: b.name, different: num(j.different), same: String(j.same ?? '') });
      console.log(`  ${a.name} vs ${b.name}: ${num(j.different)}  | ${j.same}`);
    } catch (e) {
      console.log(`  ${a.name} vs ${b.name}: FAILED ${e.message}`);
    }
    writeFileSync(join(dir, `${report}.json`), JSON.stringify({ model, results, pairs }, null, 1));
  }
}

// The report: averages, by-tag averages, the weakest pictures first.
const avg = (rows, k) => (rows.length ? rows.reduce((n, r) => n + r[k], 0) / rows.length : 0);
const lines = [`# Art judge: ${dir}`, '', `Model: \`${model}\` (${gemini ? `Gemini API, ${spent.calls} calls, ${spent.in} tokens in, ${spent.out} out` : 'local'}). ${results.length} pictures, ${((Date.now() - t0) / 60000).toFixed(1)} minutes.`, ''];
lines.push('## Averages', '', `| ${KEYS.join(' | ')} |`, `|${KEYS.map(() => '---').join('|')}|`, `| ${KEYS.map((k) => avg(results, k).toFixed(1)).join(' | ')} |`, '');
const tagNames = [...new Set(results.flatMap((r) => Object.keys(r.tags)))];
for (const t of tagNames) {
  const vals = [...new Set(results.map((r) => r.tags[t]))];
  if (vals.length < 2 || vals.length > 16) continue;
  lines.push(`## By ${t}`, '', `| ${t} | pictures | ${KEYS.join(' | ')} |`, `|---|---|${KEYS.map(() => '---').join('|')}|`);
  for (const v of vals) {
    const rows = results.filter((r) => r.tags[t] === v);
    lines.push(`| ${v} | ${rows.length} | ${KEYS.map((k) => avg(rows, k).toFixed(1)).join(' | ')} |`);
  }
  lines.push('');
}
if (ships) {
  lines.push('## Weakest first', '', `| picture | ${KEYS.join(' | ')} | first thing to fix |`, `|---|${KEYS.map(() => '---').join('|')}|---|`);
  for (const r of [...results].sort((a, b) => a.overall - b.overall || a.identity - b.identity)) lines.push(`| ${r.name} | ${KEYS.map((k) => r[k]).join(' | ')} | ${r.worst} |`);
} else {
  lines.push('## Weakest first', '', '| picture | overall | detail | depth | identity | craft | first thing to fix |', '|---|---|---|---|---|---|---|');
  for (const r of [...results].sort((a, b) => a.overall - b.overall || a.detail - b.detail)) lines.push(`| ${r.name} | ${r.overall} | ${r.detail} | ${r.depth} | ${r.identity} | ${r.craft} | ${r.worst} |`);
}
if (pairs.length) {
  lines.push('', `## Variety (pairs that differ only in "${pairTag}")`, '', `Average difference: ${avg(pairs, 'different').toFixed(1)} / 10`, '', '| pair | different | shared |', '|---|---|---|');
  for (const p of [...pairs].sort((a, b) => a.different - b.different)) lines.push(`| ${p.a} vs ${p.b} | ${p.different} | ${p.same} |`);
}
writeFileSync(join(dir, `${report}.md`), lines.join('\n') + '\n');
console.log(`report: ${join(dir, `${report}.md`)}`);
if (gemini) console.log(`gemini: ${spent.calls} calls, ${spent.in} tokens in, ${spent.out} out`);

/**
 * A small coding agent on Google's Gemini API, for handing a well-briefed job to Gemini the way
 * jobs go to the Codex or Claude CLIs: it reads a brief, works inside one folder (a git worktree)
 * with a handful of tools (list, read, grep, write, edit, run a command, look at a picture), and
 * ends with a report. It keeps to a spending cap, since the API is paid per token.
 *
 *   node tools/agent/gemini.mjs --dir <worktree> --prompt <brief.md> [--model gemini-pro-latest]
 *        [--budget 8] [--max-turns 250] [--log <file>] [--out <report.md>]
 *
 * The key comes from GEMINI_API_KEY (on Windows, the user's environment if this process started
 * before it was set). Commands run in Git Bash inside --dir; a few are refused outright (git
 * commits, pushes and branch moves, package installs, downloads).
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : def; };
const DIR = resolve(opt('dir', '.'));
const BRIEF = readFileSync(opt('prompt', ''), 'utf8');
const MODEL = opt('model', 'gemini-pro-latest');
const BUDGET = +opt('budget', '8');
const MAX_TURNS = +opt('max-turns', '250');
const LOG = opt('log', '');
const OUT = opt('out', '');

/** US dollars per million tokens: fresh input, cached input, output (thinking counts as output). Conservative guesses. */
const PRICE = /flash-lite/.test(MODEL) ? [0.15, 0.04, 0.6] : /flash/.test(MODEL) ? [0.5, 0.125, 3] : [2.5, 0.625, 15];
const spent = { usd: 0, in: 0, cached: 0, out: 0, calls: 0 };

function key() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  if (process.platform === 'win32') {
    try {
      const out = execFileSync('reg', ['query', 'HKCU' + String.fromCharCode(92) + 'Environment', '/v', 'GEMINI_API_KEY'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
      const m = out.match(/GEMINI_API_KEY +REG_[A-Z_]+ +([^ ]+)/);
      if (m) return m[1].trim();
    } catch { /* not there */ }
  }
  throw new Error('GEMINI_API_KEY is not set');
}
const KEY = key();

const log = (line) => { console.log(line); if (LOG) appendFileSync(LOG, line + '\n'); };

// ---- the tools -----------------------------------------------------------------------------

const SKIP = new Set(['node_modules', '.git', 'dist', '.gallery']);
/** A path inside the folder, or an error: the agent works there and nowhere else. */
function inside(p) {
  const full = resolve(DIR, p ?? '.');
  if (full.toLowerCase() !== DIR.toLowerCase() && !full.toLowerCase().startsWith(DIR.toLowerCase() + sep)) throw new Error(`${p} is outside the work folder`);
  return full;
}
function walk(root, out, max) {
  for (const name of readdirSync(root)) {
    if (out.length >= max) return;
    if (SKIP.has(name)) continue;
    const full = join(root, name);
    let st;
    try { st = statSync(full); } catch { continue; }
    if (st.isDirectory()) walk(full, out, max);
    else out.push(full);
  }
}
const globRe = (g) => new RegExp('^' + g.split('**').map((part) => part.split('*').map((q) => q.replace(/[.+^${}()|[\]]/g, (c) => '[' + c + ']')).join('[^/]*')).join('.*') + '$', 'i');
const rel = (full) => relative(DIR, full).split(sep).join('/');
const clip = (s, n = 6000) => (s.length > n ? s.slice(0, n / 3) + `\n...[${s.length - n} chars cut]...\n` + s.slice(-(2 * n) / 3) : s);

const BLOCKED = [
  /\bgit\s+(commit|push|checkout|switch|reset|stash|rebase|merge|branch|tag|clean|worktree|restore)\b/,
  /\b(npm|pnpm|yarn)\s+(i|install|add|ci|uninstall|remove|update|publish)\b/, /\bnpx\s+-y\b/,
  /\b(pip|pip3|curl|wget|ssh|scp|Invoke-WebRequest|iwr)\b/, /\brm\s+-[a-z]*r[a-z]*f?\s+\/(\s|$)/,
];

const tools = {
  list_files({ path = '.', glob = '' }) {
    const out = [];
    walk(inside(path), out, 4000);
    const re = glob ? globRe(glob) : null;
    const hits = out.map(rel).filter((f) => !re || re.test(f));
    return hits.slice(0, 300).join('\n') + (hits.length > 300 ? `\n...and ${hits.length - 300} more` : '') || '(nothing)';
  },
  read_file({ path, offset = 1, limit = 400 }) {
    const lines = readFileSync(inside(path), 'utf8').split(/\r?\n/);
    const a = Math.max(1, offset), b = Math.min(lines.length, a + Math.min(limit, 800) - 1);
    return `${rel(inside(path))} lines ${a}-${b} of ${lines.length}\n` + lines.slice(a - 1, b).map((l, i) => `${a + i}\t${l}`).join('\n');
  },
  grep({ pattern, path = '.', glob = '' }) {
    const re = new RegExp(pattern), gre = glob ? globRe(glob) : null, out = [];
    const files = [];
    const p = inside(path);
    if (statSync(p).isDirectory()) walk(p, files, 20000); else files.push(p);
    for (const f of files) {
      if (gre && !gre.test(rel(f))) continue;
      if (/\.(png|jpg|glb|blend|ico|woff2?|mp3|ogg|wav)$/i.test(f) || statSync(f).size > 400000) continue;
      readFileSync(f, 'utf8').split(/\r?\n/).forEach((l, i) => { if (out.length < 120 && re.test(l)) out.push(`${rel(f)}:${i + 1}: ${l.slice(0, 220)}`); });
    }
    return out.join('\n') || '(no matches)';
  },
  write_file({ path, content }) {
    const full = inside(path);
    mkdirSync(dirname(full), { recursive: true });
    const crlf = existsSync(full) && readFileSync(full, 'utf8').includes('\r\n');
    writeFileSync(full, crlf ? content.replace(/\r?\n/g, '\r\n') : content);
    return `wrote ${rel(full)} (${content.split('\n').length} lines)`;
  },
  edit_file({ path, old_text, new_text, replace_all = false }) {
    // Matched with the file's line endings normalised, and written back with them.
    const full = inside(path);
    const raw = readFileSync(full, 'utf8'), crlf = raw.includes('\r\n');
    const s = raw.replace(/\r\n/g, '\n'), a = old_text.replace(/\r\n/g, '\n'), b = new_text.replace(/\r\n/g, '\n');
    const n = s.split(a).length - 1;
    if (n === 0) throw new Error('old_text not found (it must match exactly, whitespace included); read the file again');
    if (n > 1 && !replace_all) throw new Error(`old_text found ${n} times; add context to make it unique, or set replace_all`);
    const t = replace_all ? s.split(a).join(b) : s.replace(a, () => b);
    writeFileSync(full, crlf ? t.replace(/\n/g, '\r\n') : t);
    return `edited ${rel(full)} (${replace_all ? n : 1} place${n > 1 && replace_all ? 's' : ''})`;
  },
  run({ command, timeout_s = 600 }) {
    if (BLOCKED.some((re) => re.test(command))) throw new Error('that command is not allowed here (no git commits/branch moves, installs or downloads)');
    const r = spawnSync('bash', ['-c', command], { cwd: DIR, encoding: 'utf8', timeout: Math.min(timeout_s, 1200) * 1000, maxBuffer: 64 << 20, env: { ...process.env, GEMINI_API_KEY: '' } });
    const body = clip(((r.stdout ?? '') + (r.stderr ? `\n[stderr]\n${r.stderr}` : '')).trim(), 8000);
    return `exit ${r.status ?? (r.signal ? 'killed ' + r.signal : '?')}\n${body}`;
  },
  view_image({ path }) {
    const full = inside(path);
    if (!/\.png$/i.test(full)) throw new Error('only PNG pictures');
    return { image: readFileSync(full).toString('base64'), text: `picture ${rel(full)} attached` };
  },
};

const S = (description, properties, required) => ({ description, parameters: { type: 'object', properties, required } });
const str = (description) => ({ type: 'string', description });
const int = (description) => ({ type: 'integer', description });
const DECLS = [
  { name: 'list_files', ...S('List files under a folder of the project (node_modules, .git, dist skipped).', { path: str('folder, relative to the project'), glob: str('optional filter, e.g. src/**/*.ts') }, []) },
  { name: 'read_file', ...S('Read a text file with line numbers (up to 800 lines per call).', { path: str('file path'), offset: int('first line, 1-based'), limit: int('number of lines') }, ['path']) },
  { name: 'grep', ...S('Search files for a JavaScript regular expression; up to 120 matching lines.', { pattern: str('regex'), path: str('file or folder'), glob: str('optional file filter, e.g. src/**/*.ts') }, ['pattern']) },
  { name: 'write_file', ...S('Create or overwrite a whole file.', { path: str('file path'), content: str('the full content') }, ['path', 'content']) },
  { name: 'edit_file', ...S('Replace an exact piece of text in a file (must be unique unless replace_all).', { path: str('file path'), old_text: str('exact text now in the file'), new_text: str('replacement'), replace_all: { type: 'boolean', description: 'replace every occurrence' } }, ['path', 'old_text', 'new_text']) },
  { name: 'run', ...S('Run a shell command (Git Bash) in the project folder and get its exit code and output (long output is cut: pipe through tail/grep).', { command: str('the command'), timeout_s: int('seconds, default 600, max 1200') }, ['command']) },
  { name: 'view_image', ...S('Look at a PNG picture (a rendered gallery image).', { path: str('png path') }, ['path']) },
  { name: 'finish', ...S('End the job with the final report (after the work is done and the checks pass).', { report: str('the final report, as asked for in the brief') }, ['report']) },
];

const SYSTEM = `You are a senior software engineer working alone on a job in a git worktree at ${DIR}, through the tools you have.
Work like an expert: read the code you change before changing it, make focused edits that match the project's style, run the type-checker and the tests the brief names, render and LOOK at pictures when the job is visual (view_image), and fix what you find. Prefer edit_file for changes to existing files; use write_file for new files. Keep tool output short (pipe through tail or grep). Do not stop to ask questions: decide sensibly and note the decision in the report. Do not commit or push. When everything is done and the checks pass, call finish with the report the brief asks for.`;

// ---- the loop --------------------------------------------------------------------------------

async function call(contents) {
  const body = { systemInstruction: { parts: [{ text: SYSTEM }] }, contents, tools: [{ functionDeclarations: DECLS }], generationConfig: { maxOutputTokens: 32768 } };
  for (let attempt = 0; ; attempt++) {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': KEY }, body: JSON.stringify(body), signal: AbortSignal.timeout(600000),
    }).catch((e) => ({ ok: false, status: 0, text: async () => String(e) }));
    if (r.ok) {
      const j = await r.json();
      const u = j.usageMetadata ?? {};
      const cached = u.cachedContentTokenCount ?? 0, prompt = u.promptTokenCount ?? 0, out = (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0);
      spent.calls++; spent.in += prompt; spent.cached += cached; spent.out += out;
      spent.usd += ((prompt - cached) * PRICE[0] + cached * PRICE[1] + out * PRICE[2]) / 1e6;
      return j.candidates?.[0]?.content ?? { role: 'model', parts: [{ text: `(no answer: ${j.candidates?.[0]?.finishReason ?? 'blocked'})` }] };
    }
    const full = await r.text(), msg = full.slice(0, 300);
    // A daily quota (requests per model per day) does not come back by waiting a minute: stop now and say so.
    const quota = (full.match(/"quotaId":\s*"([^"]+)"/) ?? [])[1] ?? '';
    if (r.status === 429 && /PerDay/i.test(quota)) throw new Error(`Gemini daily quota for ${MODEL} is used up (${quota}); try another model or tomorrow`);
    if ((r.status === 429 || r.status >= 500 || r.status === 0) && attempt < 6) { log(`  api ${r.status}${quota ? ` (${quota})` : ''}, retrying`); await new Promise((ok) => setTimeout(ok, 5000 * 2 ** attempt)); continue; }
    throw new Error(`Gemini API ${r.status}: ${msg}`);
  }
}

/** Old tool output is cut down once the history grows (in one go, so the cached prefix stays stable between cuts). */
function trim(contents) {
  const keep = 12;
  for (let i = 0; i < contents.length - keep; i++) {
    for (const p of contents[i].parts) {
      const res = p.functionResponse?.response;
      if (res && typeof res.result === 'string' && res.result.length > 500) res.result = res.result.slice(0, 300) + '\n...[old output trimmed]';
      if (p.inlineData) { delete p.inlineData; p.text = '[old picture dropped]'; }
    }
  }
}

const contents = [{ role: 'user', parts: [{ text: BRIEF }] }];
let report = '', nudges = 0, warned = false, lastPrompt = 0;
const t0 = Date.now();
log(`gemini agent: ${MODEL} in ${DIR}, budget $${BUDGET}`);
for (let turn = 1; turn <= MAX_TURNS && !report; turn++) {
  const before = spent.in;
  let msg;
  try {
    msg = await call(contents);
  } catch (e) {
    // (The work so far stays in the folder; the report says why it stopped.)
    report = `(stopped early: ${e.message})`;
    break;
  }
  lastPrompt = spent.in - before;
  contents.push(msg);
  const callsHere = (msg.parts ?? []).filter((p) => p.functionCall);
  const said = (msg.parts ?? []).filter((p) => p.text && !p.thought).map((p) => p.text).join(' ').trim();
  if (said) log(`[${turn}] ${said.slice(0, 300).replace(/\s+/g, ' ')}`);
  if (!callsHere.length) {
    if (++nudges > 4) { report = said || '(the agent stopped without a report)'; break; }
    contents.push({ role: 'user', parts: [{ text: 'Carry on with the job using the tools. When everything is done and the checks pass, call finish with your report.' }] });
    continue;
  }
  const parts = [];
  for (const p of callsHere) {
    const { name, args: a = {}, id } = p.functionCall;
    let result, image = null;
    try {
      if (name === 'finish') { report = String(a.report ?? ''); result = 'ok'; }
      else if (!tools[name]) throw new Error(`no tool ${name}`);
      else {
        const r = tools[name](a);
        if (r && typeof r === 'object') { result = r.text; image = r.image; } else result = String(r);
      }
    } catch (e) {
      result = `ERROR: ${e.message}`;
    }
    const brief = name === 'run' ? a.command : name === 'edit_file' || name === 'write_file' || name === 'read_file' || name === 'view_image' ? a.path : name === 'grep' ? a.pattern : name === 'finish' ? 'report' : JSON.stringify(a).slice(0, 80);
    log(`[${turn}] ${name} ${String(brief).slice(0, 160)} -> ${String(result).split('\n')[0].slice(0, 100)}  ($${spent.usd.toFixed(2)})`);
    parts.push({ functionResponse: { ...(id ? { id } : {}), name, response: { result: clip(String(result), 12000) } } });
    if (image) parts.push({ inlineData: { mimeType: 'image/png', data: image } });
  }
  contents.push({ role: 'user', parts });
  // Spending: warn near the cap, stop at it.
  if (!warned && spent.usd > BUDGET * 0.85) {
    warned = true;
    parts.push({ text: `Budget note: about ${Math.round((spent.usd / BUDGET) * 100)}% of this job's budget is spent. Finish now: make sure the type-check passes, then call finish with your report (say what is left undone).` });
  }
  if (spent.usd > BUDGET) { report = report || `(stopped at the budget cap, $${BUDGET})`; break; }
  if (lastPrompt > 160000) trim(contents);
}
const summary = `\n---\nGemini agent: ${MODEL}, ${spent.calls} calls, ${spent.in} tokens in (${spent.cached} cached), ${spent.out} out, about $${spent.usd.toFixed(2)}, ${((Date.now() - t0) / 60000).toFixed(0)} min.`;
if (OUT) writeFileSync(OUT, report + summary + '\n');
log(report + summary);

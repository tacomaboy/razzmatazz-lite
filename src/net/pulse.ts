/**
 * Play reports: how the live game is doing, sent to its own server (/signal/pulse; the format and
 * what is kept are in tools/signal/pulse.ts, the stats page in tools/signal/stats.ts).
 *
 * - `watchErrors()`, first thing at boot: a crash in the page is reported (its message and where it
 *   happened; at most five different ones a page, none from browser extensions).
 * - `startPulse(state, loadSeconds)`, once the game is ready: a `start`, then a `beat` every five
 *   minutes while the game is in front (or runs a session in the background).
 *
 * No cookies and nothing stored: the page's id is random and lives only as long as the page. A
 * report that cannot be sent is dropped; the game never waits for one. The dev server (npm run dev)
 * sends nothing unless the address has ?pulse; `npm run preview` and the hosted game send.
 */
import type { Controls, Mode, PulseBody, Scene } from '../../tools/signal/pulse';

/** What the game is doing, asked for at each report. */
export interface PulseState {
  scene: Scene;
  mode: Mode;
  controls: Controls;
  sector: number;
  pilots: number;
  fps: number;
}

const BEAT_MS = 5 * 60_000;
const MAX_ERRORS = 5;

const on = !import.meta.env.DEV || new URLSearchParams(location.search).has('pulse');
const id = Array.from(crypto.getRandomValues(new Uint8Array(8)), (x) => x.toString(16).padStart(2, '0')).join('');
/** The build: the hash Vite puts in the game script's name. */
const build = /index-([A-Za-z0-9_-]{4,16})\.js/.exec(import.meta.url)?.[1] ?? 'dev';
const opened = performance.now();

let state: (() => PulseState) | null = null;
let lastInput = performance.now();
const sentErrors = new Set<string>();

function send(body: PulseBody): void {
  if (!on) return;
  try {
    // (/signal on the game's own address; the itch.io build names the full one: .env.itch.)
    void fetch(`${import.meta.env.VITE_SIGNAL_URL || '/signal'}/pulse`, {
      method: 'POST',
      body: JSON.stringify(body),
      keepalive: true,
      headers: { 'content-type': 'text/plain' },
    }).catch(() => undefined);
  } catch { /* offline, or blocked: the game goes on */ }
}

function body(k: PulseBody['k']): PulseBody {
  let s: PulseState = { scene: 'title', mode: 'single', controls: 'mouse', sector: 0, pilots: 1, fps: 0 };
  try { if (state) s = state(); } catch { /* a report must never throw */ }
  return {
    k, id, b: build, sc: s.scene, m: s.mode, c: s.controls,
    s: `${Math.round(innerWidth)}x${Math.round(innerHeight)}`,
    t: Math.round((performance.now() - opened) / 6000) / 10,
    a: !document.hidden && performance.now() - lastInput < BEAT_MS ? 1 : 0,
    sec: s.sector, n: s.pilots, fps: Math.round(s.fps),
  };
}

/** The top of a stack as "file:line:col" lines (the site's address cut off), or the error's own place. */
function where(err: unknown, file?: string, line?: number, col?: number): string {
  const site = `${location.origin}/`;
  const stack = err instanceof Error && typeof err.stack === 'string' ? err.stack : '';
  const frames = stack.split('\n').map((l) => l.trim()).filter((l) => /:\d+:\d+\)?$/.test(l))
    .slice(0, 5).map((l) => l.split(site).join('').replace(/^at /, ''));
  if (!frames.length && file) frames.push(`${file.split(site).join('')}:${line ?? 0}:${col ?? 0}`);
  return frames.join('\n');
}

function reportError(msg: string, at: string): void {
  if (!msg || msg === 'Script error.' || /ResizeObserver loop/.test(msg)) return;
  const key = `${msg}|${at}`;
  if (sentErrors.has(key) || sentErrors.size >= MAX_ERRORS) return;
  sentErrors.add(key);
  send({ ...body('error'), msg: msg.slice(0, 300), at: at.slice(0, 600) });
}

/** Reports crashes from now on. */
export function watchErrors(): void {
  window.addEventListener('error', (e) => {
    if (!(e instanceof ErrorEvent)) return;
    // Only the game's own scripts (a browser extension's errors land here too).
    if (e.filename && !e.filename.startsWith(location.origin)) return;
    reportError(e.message, where(e.error, e.filename, e.lineno, e.colno));
  });
  window.addEventListener('unhandledrejection', (e) => {
    const r: unknown = e.reason;
    const msg = r instanceof Error ? `${r.name}: ${r.message}` : `Unhandled rejection: ${String(r)}`;
    reportError(msg, where(r));
  });
}

/** The game is ready: says so, then keeps a beat. */
export function startPulse(get: () => PulseState, loadSeconds: number): void {
  state = get;
  const touched = (): void => { lastInput = performance.now(); };
  for (const ev of ['keydown', 'pointerdown', 'wheel', 'touchstart']) window.addEventListener(ev, touched, { capture: true, passive: true });
  send({ ...body('start'), load: Math.round(loadSeconds * 10) / 10 });
  // A pad is read, not heard: any change in its buttons or sticks since the last look counts.
  let padWas = '';
  let lastBeat = performance.now();
  window.setInterval(() => {
    try {
      const pads = navigator.getGamepads?.() ?? [];
      const now = pads.map((p) => (p ? p.buttons.map((b) => (b.pressed ? 1 : 0)).join('') + p.axes.map((a) => Math.round(a * 4)).join(',') : '')).join('|');
      if (now !== padWas && padWas !== '') touched();
      padWas = now;
    } catch { /* no pads */ }
    if (performance.now() - lastBeat < BEAT_MS) return;
    lastBeat = performance.now();
    const b = body('beat');
    // A tab in the background is not being played, unless it keeps a session going.
    if (document.hidden && b.m === 'single') return;
    send(b);
  }, 10_000);
}

/**
 * FEEDBACK (the title menu and OPTIONS): a small form laid over the game, in plain HTML rather than
 * drawn on the canvas, so a phone brings up its own keyboard (with autocorrect and paste) and a note
 * of a few paragraphs is easy to write. It goes to the game's own server (POST /signal/feedback),
 * which mails it on; no address is in the game. Sent with it: what kind of note, the text, a way to
 * reply if the player gives one, and a little context (the build, where in the game, the screen and
 * the browser) so a bug can be found. A BUG can take a screenshot of the game as it was when the menu
 * opened (`shot`, a JPEG data URL), shown small in the form and ticked to go, so the player can leave
 * it out (names and chat may be on it).
 */

export interface FeedbackCtx { scene: string; mode: string; sector: number; controls: string; shot?: string | null }

/** The build: the hash Vite puts in the game script's name. */
const build = /index-([A-Za-z0-9_-]{4,16})\.js/.exec(import.meta.url)?.[1] ?? 'dev';

/** A short browser name, enough to place a bug (not the whole user-agent string). */
function browser(): string {
  const ua = navigator.userAgent;
  const os = /Android/.test(ua) ? 'ANDROID' : /iPhone|iPad|iPod/.test(ua) ? 'IOS' : /Mac OS X/.test(ua) ? 'MAC' : /Windows/.test(ua) ? 'WINDOWS' : /Linux/.test(ua) ? 'LINUX' : 'OTHER';
  const br = /SamsungBrowser/.test(ua) ? 'SAMSUNG' : /Edg\//.test(ua) ? 'EDGE' : /Firefox\//.test(ua) ? 'FIREFOX' : /Chrome\//.test(ua) ? 'CHROME' : /Safari\//.test(ua) ? 'SAFARI' : 'OTHER';
  return `${br} ${os}`;
}

const CSS = `
.fb-veil{position:fixed;inset:0;z-index:50;display:flex;align-items:center;justify-content:center;background:rgba(5,7,18,.88);padding:12px;box-sizing:border-box}
.fb{width:min(560px,100%);max-height:100%;overflow:auto;box-sizing:border-box;background:#0b1024;border:2px solid #f2d36b;color:#eef2f6;
  font:14px/1.35 ui-monospace,Consolas,'Courier New',monospace;text-transform:uppercase;letter-spacing:.04em;padding:14px 16px}
.fb h2{margin:0 0 4px;font-size:18px;color:#f2d36b;letter-spacing:.12em}
.fb p{margin:0 0 10px;color:#9aa4c8;font-size:12px}
.fb .kinds{display:flex;gap:6px;margin:0 0 10px;flex-wrap:wrap}
.fb button{font:inherit;text-transform:inherit;letter-spacing:inherit;cursor:pointer;background:#161c38;color:#cfd6f0;border:1px solid #3a4470;padding:7px 12px;min-height:36px}
.fb button.on{background:#f2d36b;color:#0b1024;border-color:#f2d36b}
.fb textarea,.fb input{display:block;width:100%;box-sizing:border-box;font:16px/1.35 ui-monospace,Consolas,'Courier New',monospace;
  background:#05081a;color:#eef2f6;border:1px solid #3a4470;padding:8px;margin:0 0 8px;text-transform:none}
.fb textarea{min-height:120px;resize:vertical}
.fb textarea:focus,.fb input:focus{outline:none;border-color:#6ff3ff}
.fb .padfocus{outline:2px solid #f2c230;outline-offset:2px}
.fb .row{display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:4px;flex-wrap:wrap}
.fb .status{flex:1;min-width:140px;font-size:12px;color:#9aa4c8}
.fb .status.ok{color:#8fe08a}.fb .status.bad{color:#ff7a5a}
.fb button.send{background:#2a8a5a;border-color:#8fe08a;color:#eef2f6}
.fb button:disabled{opacity:.5;cursor:default}
.fb .count{font-size:11px;color:#6b7288;text-align:right;margin:-6px 0 6px}
.fb .shot{display:none;align-items:center;gap:10px;margin:0 0 8px;font-size:12px;color:#cfd6f0;cursor:pointer}
.fb .shot.on{display:flex}
.fb .shot input{width:18px;height:18px;margin:0;flex:none;accent-color:#f2d36b}
.fb .shot img{height:54px;border:1px solid #3a4470;image-rendering:pixelated}
.fb .shot small{display:block;margin-top:3px;font-size:11px;color:#9aa3c7}
@media (max-height:460px){.fb{padding:8px 12px}.fb h2{font-size:15px;margin:0 0 6px}.fb p{display:none}.fb .kinds{margin:0 0 6px}
  .fb button{min-height:30px;padding:4px 10px}.fb textarea{min-height:56px;height:64px}.fb .count{display:none}}
`;

let openNow = false;
/**
 * A pad works the form (docs/controllers.md): the d-pad or left stick moves between its parts, A presses
 * a button, ticks the box or starts typing in a field (main.ts brings up the on-screen keyboard, whose keys
 * come here), B leaves a field or cancels the form. Set while the form is up.
 */
let pad: { parts: () => HTMLElement[]; at: number; typing: boolean; close: () => void } | null = null;
const isField = (el: HTMLElement | undefined): el is HTMLTextAreaElement | HTMLInputElement =>
  !!el && (el.tagName === 'TEXTAREA' || (el.tagName === 'INPUT' && (el as HTMLInputElement).type === 'text'));
function padShow(): void {
  if (!pad) return;
  const parts = pad.parts();
  pad.at = Math.max(0, Math.min(parts.length - 1, pad.at));
  for (const [i, el] of parts.entries()) el.classList.toggle('padfocus', i === pad.at);
  parts[pad.at]?.focus();
}
/** One pad frame while the form is up: a step (0 up .. 3 left; -1 none) and the buttons pressed (standard layout). Returns whether a field is being typed. */
export function feedbackPad(nav: number, edges: readonly number[]): boolean {
  if (!pad) return false;
  if (pad.typing) return true;
  const parts = pad.parts();
  if (!parts.length) return false;
  if (nav >= 0) { pad.at = (pad.at + (nav === 0 || nav === 3 ? parts.length - 1 : 1)) % parts.length; padShow(); }
  const el = parts[pad.at];
  if (edges.includes(0) && el) {
    if (isField(el)) pad.typing = true;
    else el.click();
    padShow();
  } else if (edges.includes(1)) pad.close();
  return pad.typing;
}
/** The on-screen keyboard's typing into the field the pad is on: text, or 'Backspace', or 'Enter' / 'Escape' to leave the field. */
export function feedbackType(t: string, key = false): void {
  if (!pad) return;
  const el = pad.parts()[pad.at];
  if (!isField(el)) { pad.typing = false; return; }
  if (key) {
    if (t === 'Backspace') el.value = el.value.slice(0, -1);
    else if (t === 'Enter' || t === 'Escape') { pad.typing = false; return; }
    else return;
  } else el.value = (el.value + t).slice(0, el.maxLength > 0 ? el.maxLength : 2000);
  el.dispatchEvent(new Event('input'));
}
/** What the pad is typing into (the keyboard's label), or null. */
export function feedbackTyping(): string | null {
  if (!pad?.typing) return null;
  return pad.parts()[pad.at]?.tagName === 'TEXTAREA' ? 'FEEDBACK' : 'REPLY TO';
}

/** Whether the form is up (the game leaves the keyboard to it meanwhile). */
export function feedbackOpen(): boolean {
  return openNow;
}

/** Open the form. `ctx` says where in the game it was opened; `done` runs when it closes. */
export function openFeedback(ctx: FeedbackCtx, done: () => void = () => undefined): void {
  if (openNow) return;
  openNow = true;
  const style = document.createElement('style');
  style.textContent = CSS;
  const veil = document.createElement('div');
  veil.className = 'fb-veil';
  veil.innerHTML = `
    <form class="fb" novalidate>
      <h2>FEEDBACK</h2>
      <p>A BUG, AN IDEA, ANYTHING. IT GOES STRAIGHT TO THE MAKER OF RAZZMATAZZ.</p>
      <div class="kinds" role="radiogroup" aria-label="Kind">
        <button type="button" data-kind="BUG">BUG</button>
        <button type="button" data-kind="IDEA" class="on">IDEA</button>
        <button type="button" data-kind="OTHER">OTHER</button>
      </div>
      <textarea maxlength="2000" placeholder="What happened, or what would make the game better?" aria-label="Your feedback"></textarea>
      <div class="count">0 / 2000</div>
      <label class="shot"><input type="checkbox" checked><span>INCLUDE A SCREENSHOT OF THE GAME${ctx.mode === 'single' ? '' : '<small>IN A SESSION IT CAN SHOW THE OTHER PILOTS&#39; NAMES AND CHAT.</small>'}</span><img alt="The screenshot"></label>
      <input type="text" class="reply" maxlength="120" autocomplete="email" placeholder="Your email or name, if you'd like a reply (optional)" aria-label="Reply to (optional)">
      <p>SENT WITH IT: THE GAME VERSION, WHERE YOU ARE IN IT, YOUR SCREEN SIZE AND BROWSER.</p>
      <div class="row">
        <span class="status" role="status"></span>
        <button type="button" class="cancel">CANCEL</button>
        <button type="submit" class="send" disabled>SEND</button>
      </div>
    </form>`;
  document.body.append(style, veil);
  const form = veil.querySelector('form')!, text = veil.querySelector('textarea')!, contact = veil.querySelector<HTMLInputElement>('input.reply')!;
  const shotRow = veil.querySelector<HTMLElement>('.shot')!, shotOn = shotRow.querySelector('input')!;
  if (ctx.shot) shotRow.querySelector('img')!.src = ctx.shot;
  const send = veil.querySelector<HTMLButtonElement>('button.send')!, cancel = veil.querySelector<HTMLButtonElement>('button.cancel')!;
  const status = veil.querySelector<HTMLElement>('.status')!, count = veil.querySelector<HTMLElement>('.count')!;
  let kind = 'IDEA', busy = false, sent = false, closed = false;

  // (This form's own: the timer a sent note sets may run after it was closed by hand and another opened.)
  const close = (): void => {
    if (closed) return;
    closed = true;
    openNow = false;
    veil.remove();
    style.remove();
    window.removeEventListener('keydown', onKey, true);
    pad = null;
    done();
  };
  const say = (msg: string, tone: '' | 'ok' | 'bad' = ''): void => {
    status.textContent = msg;
    status.className = `status ${tone}`;
  };
  const ready = (): void => {
    count.textContent = `${text.value.length} / 2000`;
    send.disabled = busy || sent || text.value.trim().length === 0;
  };
  // Esc closes; every other key stays in the form (the game does not see them).
  const onKey = (e: KeyboardEvent): void => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
  };
  window.addEventListener('keydown', onKey, true);
  for (const b of veil.querySelectorAll<HTMLButtonElement>('[data-kind]'))
    b.addEventListener('click', () => {
      kind = b.dataset.kind ?? 'OTHER';
      for (const o of veil.querySelectorAll('[data-kind]')) o.classList.toggle('on', o === b);
      // (The screenshot is offered with a bug only, and only if there is one: not from the title.)
      shotRow.classList.toggle('on', kind === 'BUG' && !!ctx.shot);
    });
  text.addEventListener('input', ready);
  cancel.addEventListener('click', close);
  veil.addEventListener('click', (e) => { if (e.target === veil && !busy) close(); });
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (busy || sent || !text.value.trim()) return;
    busy = true;
    ready();
    say('SENDING...');
    const body = {
      kind, text: text.value.trim().slice(0, 2000), contact: contact.value.trim().slice(0, 120),
      ctx: { v: build, scene: ctx.scene, mode: ctx.mode, sector: ctx.sector, controls: ctx.controls, screen: `${Math.round(innerWidth)}x${Math.round(innerHeight)}`, ua: browser() },
      ...(kind === 'BUG' && ctx.shot && shotOn.checked ? { shot: ctx.shot } : {}),
    };
    fetch(`${import.meta.env.VITE_SIGNAL_URL || '/signal'}/feedback`, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(body) })
      .then((r) => {
        busy = false;
        // 503 (mail not set up yet) and 502 (the mail did not go): the server has the note on file
        // all the same, so it counts as received, just not delivered yet.
        if (r.ok || r.status === 503 || r.status === 502) {
          sent = true;
          say(r.ok ? 'THANK YOU! IT IS ON ITS WAY.' : 'THANK YOU! RECEIVED: IT WILL BE PASSED ON SOON.', 'ok');
          cancel.textContent = 'CLOSE';
          setTimeout(close, r.ok ? 1800 : 2600);
        } else say(r.status === 429 ? 'THAT IS A LOT OF NOTES FOR NOW: PLEASE TRY AGAIN IN AN HOUR OR SO.' : r.status === 413 ? 'A LITTLE TOO LONG: TRIM IT AND TRY AGAIN.' : 'IT DID NOT SEND. TRY AGAIN IN A MOMENT.', 'bad');
        ready();
      })
      .catch(() => {
        busy = false;
        say('NO CONNECTION: IT DID NOT SEND. TRY AGAIN WHEN ONLINE.', 'bad');
        ready();
      });
  });
  ready();
  // (On a phone the keyboard comes up with the field: focus only where a pointer is fine.)
  pad = {
    parts: () => [...veil.querySelectorAll<HTMLElement>('[data-kind], textarea, .shot.on input, input.reply, button.cancel, button.send:not([disabled])')],
    at: 3, typing: false, close,
  };
  if (!matchMedia('(pointer: coarse)').matches) text.focus();
}

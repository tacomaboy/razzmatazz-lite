/**
 * The phone's screen (docs/mobile-plan.md, phase 0): the safe area around notches and rounded
 * corners, fullscreen on the first tap where the browser allows it (Android Chrome, Samsung
 * Internet; iPhones get it by adding the game to the home screen), and a landscape lock where
 * supported. A near-square screen (a foldable opened out) is left free to turn: it plays either way up.
 */

export interface Insets { l: number; t: number; r: number; b: number }

let probe: HTMLDivElement | null = null;

/** The safe area's insets, in CSS pixels (all 0 on a desktop, or a browser that has none). */
export function safeInsets(): Insets {
  if (!probe) {
    probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;'
      + 'padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);';
    document.body.appendChild(probe);
  }
  const s = getComputedStyle(probe);
  const px = (v: string): number => Math.max(0, Math.round(parseFloat(v) || 0));
  return { l: px(s.paddingLeft), t: px(s.paddingTop), r: px(s.paddingRight), b: px(s.paddingBottom) };
}

/** The screen is clearly long one way (a phone, a foldable's cover screen): worth locking sideways. */
function elongated(): boolean {
  const w = window.screen?.width || window.innerWidth, h = window.screen?.height || window.innerHeight;
  return Math.max(w, h) > Math.min(w, h) * 1.3;
}

type Lockable = ScreenOrientation & { lock?: (o: string) => Promise<void> };
let locked = false;

/** Lock to landscape where the browser allows it (only in fullscreen, on Android). Tried again after a fold or unfold. */
export function lockLandscape(): void {
  const o = (window.screen?.orientation ?? null) as Lockable | null;
  if (!o || !o.lock || !document.fullscreenElement) return;
  if (!elongated()) {
    // Opened out to the near-square screen: let it turn freely again.
    if (locked) { try { o.unlock(); } catch { /* not supported */ } locked = false; }
    return;
  }
  if (locked) return;
  o.lock('landscape').then(() => { locked = true; }, () => { /* not allowed here: the turn prompt asks instead */ });
}

let asked = false;
/** Fullscreen, once, on the first tap (it must be asked for inside the tap). */
export function fullscreenOnce(): void {
  if (asked || typeof document === 'undefined') return;
  asked = true;
  const el = document.documentElement;
  if (document.fullscreenElement || !document.fullscreenEnabled || !el.requestFullscreen) return;
  el.requestFullscreen({ navigationUI: 'hide' }).then(lockLandscape, () => { /* refused: play in the page */ });
}

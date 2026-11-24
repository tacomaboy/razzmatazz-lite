/**
 * Button prompts that follow the device (docs/controllers.md): while the last input was a pad, every hint
 * line that names keys is rewritten with the pad's buttons as pictures (ui/glyphs.ts); the moment the
 * keyboard or mouse is used, the keys come back. Screens wrap their hint strings in `keys(text, ctx)`;
 * `ctx` says which map the pad is on there (a menu's, flight's, or on foot), since the same key is a
 * different button in each.
 */
import { DEFAULT_BINDS, type PadBinds, type PadKind } from '../core/gamepad';
import { G, glyph, setGlyphKind } from './glyphs';

export type PromptDevice = 'keys' | 'touch' | 'pad';
export type PromptCtx = 'menu' | 'flight' | 'deck';

let device: PromptDevice = 'keys';
let binds: PadBinds = { ...DEFAULT_BINDS };

/** Each frame (main.ts): the device last used, the pad's kind and its button map. */
export function setPromptDevice(d: PromptDevice, kind: PadKind = 'xbox', b: PadBinds = DEFAULT_BINDS): void {
  device = d;
  binds = b;
  setGlyphKind(kind);
}
/** Key code to the button that sends it, on this screen (core/gamepad.ts PadReader.extra, flipped). */
let extras: Record<string, number> = {};
/** The screen's own keys for pad buttons (main.ts, with the reader's `extra`): their letters in hints become those buttons. */
export function setMenuExtras(e: Record<number, string>): void {
  extras = {};
  for (const k in e) extras[e[k]] = +k;
}
export function promptDevice(): PromptDevice { return device; }
export function padPrompts(): boolean { return device === 'pad'; }

/** A button's picture by its flight action (the swapped map). */
export function act(a: keyof PadBinds): string { return glyph(binds[a]); }

type Rule = [RegExp, string | (() => string)];
const g = glyph;
// Mouse and keyboard alternatives a pad has no use for, dropped first.
const DROP: Rule[] = [
  [/\s*\bOR CLICK\b/g, ''], [/\bCLICK OR\s+/g, ''], [/\bCLICK\s*\/\s*/g, ''], [/\s*\/\s*CLICK\b/g, ''],
  [/\s*\bOR WHEEL\b/g, ''], [/\bCTRL\+V PASTES A CODE\s*/g, ''], [/\b1-\d,?\s+/g, ''], [/\s*\/\s*1-\d\b/g, ''],
  [/\bTYPE IN A FIELD\b/g, `${g(G.A)} TYPE`], [/\s*\(SHIFT\+TAB BACK\)/g, ''],
];
const COMMON: Rule[] = [
  [/\bW\/S\b|\bUP\/DOWN\b/g, () => g(G.DPAD_UD)], [/\bA\/D\b|\bLEFT\/RIGHT\b/g, () => g(G.DPAD_LR)],
  [/\bARROWS?(?: KEYS)?\b|\bTHE ARROW KEYS\b/g, () => g(G.DPAD)], [/\bWASD\b/g, () => g(G.LS)],
  [/\bMOUSE AIM\b|\bPOINT MOUSE\b/g, () => `${g(G.RS)} AIM`],
];
const MENU: Rule[] = [
  [/\bESC(\s+)SKIP\b/g, g(G.START) + '$1SKIP'],
  [/\[Y\/ENTER\]/g, () => `[${g(G.A)}]`], [/\[N\/ESC\]/g, () => `[${g(G.B)}]`],
  [/\bENTER\b/g, () => g(G.A)], [/\bESC\b/g, () => g(G.B)], [/\bTAB\b/g, () => g(G.Y)],
  [/\bQ\/E\b/g, () => `${g(G.LB)}${g(G.RB)}`], [/\bF\b/g, () => g(G.X)], [/\bM\b|\bH\b|\bJ\b/g, () => g(G.B)],
  [/\bE \/ /g, ''], [/\bSHIFT X10\b/g, () => `${g(G.RT)} X10`], [/\bD BUY \/ A SELL\b/g, () => `${g(G.RIGHT)} BUY ${g(G.LEFT)} SELL`],
  [/\bCLICK\b/g, () => g(G.A)],
];
const FLIGHT: Rule[] = [
  [/\bLMB\s*\/\s*SPACE\b|\bHOLD LEFT CLICK\b|\bLEFT CLICK\b|\bLMB\b|\bSPACE\b/g, () => act('fire')],
  [/\bHOLD W \+ SHIFT\b/g, () => `HOLD ${act('boost')}`], [/\bSHIFT\b/g, () => act('boost')],
  [/\bENTER\b/g, () => act('use')], [/\bESC\b/g, () => g(G.START)],
  [/\bF\b/g, () => act('missile')], [/\bZ\b/g, () => act('special')], [/\bC\b/g, () => act('view')],
  [/\bL\b/g, () => `HOLD ${act('view')}`], [/\bT\b/g, () => g(G.R3)], [/\bM\b/g, () => g(G.BACK)], [/\bJ\b/g, () => g(G.L3)],
  [/\bQ\/E\b/g, () => `${act('camL')}${act('camR')}`], [/\bY\b/g, () => `HOLD ${g(G.BACK)}`], [/\bH\b/g, () => `HOLD ${g(G.BACK)}`],
  [/\bA \/ D \/ S\b/g, () => g(G.LS)], [/\bCLICK\b/g, () => act('fire')],
];
const DECK: Rule[] = [
  [/\bPOINT AND CLICK TO FIRE\b/g, () => `${g(G.RS)} AIM ${act('fire')} FIRE`], [/\bLMB FIRE\b/g, () => `${act('fire')} FIRE`],
  [/\bHOLD SHIFT RUN\b/g, () => `${g(G.L3)} RUN`], [/\bE\b/g, () => g(G.X)], [/\bC\b/g, () => g(G.Y)],
  [/\bESC\b/g, () => g(G.START)], [/\bENTER\b/g, () => g(G.X)], [/\bCLICK\b/g, () => act('fire')],
];
const RULES: Record<PromptCtx, Rule[]> = { menu: [...DROP, ...COMMON, ...MENU], flight: [...DROP, ...COMMON, ...FLIGHT], deck: [...DROP, ...COMMON, ...DECK] };

/** Rewrite a hint's key names into the pad's buttons (only while the pad is the device). */
export function keys(text: string, ctx: PromptCtx = 'menu'): string {
  if (device !== 'pad') return text;
  return padText(text, ctx);
}
/** The rewrite itself, whatever the device (tests, stills). */
export function padText(text: string, ctx: PromptCtx = 'menu'): string {
  let s = text;
  if (ctx === 'menu')
    s = s.replace(/(^|\(|\s)(DEL|[A-Z])(?=\)|\s|:|\.|,|$)/g, (m, pre: string, l: string) => {
      const code = l === 'DEL' ? 'Delete' : `Key${l}`;
      return code in extras ? pre + glyph(extras[code]) : m;
    });
  for (const [re, to] of RULES[ctx]) s = typeof to === 'string' ? s.replace(re, to) : s.replace(re, () => to());
  return s.replace(/ {4,}/g, '   ');
}
/**
 * A line already in a pad's words (the tutorial's pad prompts: "HOLD RT", "PRESS B") with the pictures in
 * place of the names, the swapped buttons followed (game/tutorial.ts writes them for the default map).
 */
export function padWords(text: string): string {
  return text
    .replace(/\bLEFT STICK\b/g, () => g(G.LS)).replace(/\bRIGHT STICK\b/g, () => g(G.RS))
    .replace(/\bD-PAD UP\b/g, () => g(G.UP)).replace(/\bD-PAD DOWN\b/g, () => g(G.DOWN))
    .replace(/\bD-PAD LEFT OR RIGHT\b/g, () => g(G.DPAD_LR)).replace(/\bTAP BACK\b/g, () => `TAP ${g(G.BACK)}`)
    .replace(/\bL3\b/g, () => g(G.L3))
    .replace(/\b(?:THE )?D-PAD(?: ARROWS)?\b/g, () => g(G.DPAD))
    .replace(/\bLT\b/g, () => act('boost')).replace(/\bRT\b/g, () => act('fire'))
    .replace(/\bR3\b/g, () => g(G.R3)).replace(/\bSTART\b/g, () => g(G.START))
    .replace(/\bPRESS B\b/g, () => `PRESS ${act('missile')}`).replace(/\bB FOR\b/g, () => `${act('missile')} FOR`)
    .replace(/\b(PRESS|HOLD) X\b/g, (_m, v: string) => `${v} ${act('special')}`)
    .replace(/\bPRESS A\b/g, () => `PRESS ${act('use')}`)
    .replace(/(^|- )X AT\b/g, (_m, v: string) => `${v}${g(G.X)} AT`);
}

/** Pick by device: the touch, pad or key wording of a line. */
export function byDevice<T>(k: T, pad: T, touch?: T): T {
  return device === 'pad' ? pad : device === 'touch' && touch !== undefined ? touch : k;
}

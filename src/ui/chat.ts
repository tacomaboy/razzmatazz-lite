import type { World } from '../game/world';
import { hex, mix, PAL } from '../render/color';
import type { FrameBuffer } from '../render/framebuffer';
import { fillRect, shadeRect, textWidth } from './font';
import { text } from './menus';

const INK = hex(PAL.ink), WHITE = hex(PAL.white);
const LIFE = 15;

export function chatVisible(world: World, input: string | null): boolean {
  const last = world.chatLog.at(-1);
  return world.multiplayer && (input !== null || (last !== undefined && world.time - last.time < LIFE));
}

/** Prefer a space at the break. An unbroken coordinate can fill the whole input line. */
function wrapChat(line: string, cols: number): string[] {
  const out: string[] = [];
  while (line.length > cols) {
    const space = line.lastIndexOf(' ', cols);
    const end = space > 0 ? space : cols;
    out.push(line.slice(0, end));
    line = line.slice(end).trimStart();
  }
  out.push(line);
  return out;
}

/** Chat grows upward. Leave the ship instruments, context prompt and target panel their own space (`keep`: a column at the right, for the touch buttons on foot). */
export function drawChat(fb: FrameBuffer, world: World, input: string | null, top = 40, keep = 0): void {
  if (!chatVisible(world, input)) return;
  const me = world.local, typing = input !== null, aboard = me.boarding !== null;
  // The deck has a party list at the left and a prompt and four feed lines along the bottom.
  const x = aboard && fb.width >= 230 ? 110 : 2;
  const bottom = fb.height - (aboard ? 46 : me.docked ? 13 : 64);
  const right = keep > 0 ? keep : aboard || me.docked ? 3 : me.selected?.alive || me.lockOn?.alive ? 142 : 80;
  const width = Math.min(266, fb.width - x - 3, Math.max(74, fb.width - x - right));
  const cols = Math.floor((width - 6) / 4);
  if (cols < 8) return;
  const step = 6, inputH = typing ? 9 : 0;
  const room = Math.max(0, Math.floor((bottom - top - inputH - 4) / step));
  const rows: { name: string; body: string; color: number; ink: number }[] = [];
  let widest = 0;
  const log = world.chatLog, limit = typing ? 12 : 6;
  for (let i = log.length - 1; i >= Math.max(0, log.length - limit); i--) {
    const line = log[i], age = world.time - line.time;
    if (!typing && age >= LIFE) break;
    const name = line.name ? line.name + ': ' : '';
    const lines = wrapChat(name + line.text, cols);
    if (rows.length + lines.length > room) break;
    // A few shades keep the sharp font's glyph cache small during the fade.
    const fade = typing ? 0 : Math.min(1, Math.max(0, Math.floor((age - 12) * 4) / 12));
    const color = mix(hex(line.color), INK, fade);
    const ink = line.name ? mix(WHITE, INK, fade) : color;
    for (let k = lines.length - 1; k >= 0; k--) {
      const prefix = k === 0 ? name.trimEnd() : '';
      rows.push({ name: prefix, body: lines[k].slice(prefix.length), color, ink });
      widest = Math.max(widest, textWidth(lines[k]));
    }
  }
  if (!typing && !rows.length) return;
  const h = rows.length * step + inputH + 4, y = bottom - h;
  const w = typing ? width : Math.min(width, widest + 7);
  if (typing) fillRect(fb, x, y, w, h, INK);
  else shadeRect(fb, x, y, w, h, INK);
  let yy = y + 2;
  for (let i = rows.length - 1; i >= 0; i--) {
    const r = rows[i];
    if (r.name) text(fb, r.name, x + 3, yy, r.color);
    text(fb, r.body, x + 3 + r.name.length * 4, yy, r.ink);
    yy += step;
  }
  if (input !== null) {
    const color = hex(me.color);
    fillRect(fb, x + 2, yy, w - 4, 1, mix(color, INK, 0.65));
    const cursor = Math.floor(performance.now() / 500) % 2 ? ' ' : '_';
    const draft = input.length > cols - 6 ? '..' + input.slice(-(cols - 8)) : input;
    text(fb, 'SAY: ' + draft + cursor, x + 3, yy + 3, color);
  }
}

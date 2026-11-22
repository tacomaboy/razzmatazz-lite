/**
 * Razz as they stand now (look and skin tone), painted onto a plain canvas: the options page
 * that changes them uses this so the change can be seen where it is made.
 */
import { drawRazz } from './scenes/razz';
import type { Surf } from './scenes/kit';

const PW = 64, PH = 80;
const surf: Surf = { width: PW, height: PH, color: new Uint32Array(PW * PH) };
let cv: HTMLCanvasElement | null = null;
let img: ImageData | null = null;

/** Razz, `h` canvas pixels tall with feet at `top + h`, centred on `cx`, facing right. */
export function drawRazzPreview(ctx: CanvasRenderingContext2D, cx: number, top: number, h: number): void {
  if (!cv) { cv = document.createElement('canvas'); cv.width = PW; cv.height = PH; img = new ImageData(PW, PH); }
  surf.color.fill(0);
  drawRazz(surf, PW >> 1, PH - 6, 64, 1, 0);
  new Uint32Array(img!.data.buffer).set(surf.color);
  cv.getContext('2d')!.putImageData(img!, 0, 0);
  const k = h / PH;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(cv, cx - (PW * k) / 2, top, PW * k, h);
  ctx.restore();
}

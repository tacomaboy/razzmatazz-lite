/**
 * Material and surface work for the interiors: the plated base each race is built from,
 * detail scattered on the plates (vents, hatches, labels, stencils, gauges, wear), the
 * dithered light and shade that give big areas form, and the faint glass effects.
 */
import { BAYER4 } from '../../core/math';
import { hex, mix } from '../../render/color';
import { Ctx, Motif, bevel, dial, h32, hazard, solidRect, vent, wear } from './kit';

interface Plate {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Plate grid shape per motif: width, height, width and row jitter, row stagger. */
const GRID: Record<Motif, [number, number, number, number, number]> = {
  sun: [34, 18, 0.5, 0, 0.5],
  slit: [28, 20, 0.2, 0.15, 0.5],
  rivet: [32, 15, 0.6, 0, 0.5],
  patch: [26, 14, 0.9, 0.7, 0.3],
  deco: [20, 16, 0, 0, 0.5],
  chitin: [24, 18, 0.3, 0.3, 0.5],
  vine: [22, 18, 0.3, 0.3, 0.5],
  facet: [28, 24, 0, 0, 0],
  hex: [18, 16, 0, 0, 0.5],
};

interface Deco {
  vent: number;
  hatch: number;
  label: number;
  stencil: number;
  gauge: number;
  lamps: number;
  fast: 'bolt' | 'rivet' | 'gem' | 'none';
  wear: number;
  labels: string[];
}

/** What each race scatters over its plates (probabilities add up below 1). */
const DECO: Record<Motif, Deco> = {
  sun: { vent: 0.05, hatch: 0.04, label: 0.1, stencil: 0, gauge: 0.04, lamps: 0.05, fast: 'gem', wear: 0, labels: ['SOL', 'LUX', 'AURA', 'DAWN-3', 'RA', 'HELIOS'] },
  slit: { vent: 0.12, hatch: 0.1, label: 0.12, stencil: 0.08, gauge: 0.1, lamps: 0.05, fast: 'bolt', wear: 0.15, labels: ['CRYO', 'P-14', 'LOCK 3', 'NO ENTRY', 'COOLANT', 'VALVE 9'] },
  chitin: { vent: 0.06, hatch: 0.03, label: 0.03, stencil: 0, gauge: 0, lamps: 0.03, fast: 'none', wear: 0.04, labels: ['HIVE', 'BROOD', 'SAC 4'] },
  rivet: { vent: 0.1, hatch: 0.08, label: 0.1, stencil: 0.14, gauge: 0.12, lamps: 0.05, fast: 'rivet', wear: 0.22, labels: ['FORGE 2', 'STEAM', 'WARN!', 'PSI 40', 'BOILER', 'NO FLAME'] },
  vine: { vent: 0, hatch: 0, label: 0.03, stencil: 0, gauge: 0, lamps: 0, fast: 'none', wear: 0, labels: ['GROW', 'SAP', 'ROOT'] },
  facet: { vent: 0, hatch: 0, label: 0.05, stencil: 0, gauge: 0, lamps: 0.06, fast: 'none', wear: 0, labels: ['PRISM', 'RES 7', 'LATTICE'] },
  patch: { vent: 0.1, hatch: 0.1, label: 0.18, stencil: 0.1, gauge: 0.06, lamps: 0.06, fast: 'bolt', wear: 0.35, labels: ['MINE!', 'DONT TOUCH', 'FIX LATER', 'PUMP?', 'MY SEAT', 'OK-ISH'] },
  deco: { vent: 0.04, hatch: 0, label: 0.05, stencil: 0, gauge: 0.07, lamps: 0.04, fast: 'gem', wear: 0, labels: ['SALON', 'NO.1', 'ROYALE', 'DECO', 'SUITE'] },
  hex: { vent: 0, hatch: 0, label: 0.05, stencil: 0, gauge: 0, lamps: 0.08, fast: 'none', wear: 0, labels: ['CELL 12', 'NODE', 'SYNC', 'HIVE-X'] },
};

/** Chamfer distance transform in half pixels: distance from each pixel to the nearest `seed` pixel. */
export function chamfer(seed: Uint8Array, W: number, H: number): Uint8Array {
  const d = new Uint8Array(W * H);
  for (let i = 0; i < d.length; i++) d[i] = seed[i] ? 0 : 254;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let v = d[i];
      if (x > 0) v = Math.min(v, d[i - 1] + 2);
      if (y > 0) {
        v = Math.min(v, d[i - W] + 2);
        if (x > 0) v = Math.min(v, d[i - W - 1] + 3);
        if (x < W - 1) v = Math.min(v, d[i - W + 1] + 3);
      }
      d[i] = Math.min(254, v);
    }
  for (let y = H - 1; y >= 0; y--)
    for (let x = W - 1; x >= 0; x--) {
      const i = y * W + x;
      let v = d[i];
      if (x < W - 1) v = Math.min(v, d[i + 1] + 2);
      if (y < H - 1) {
        v = Math.min(v, d[i + W] + 2);
        if (x < W - 1) v = Math.min(v, d[i + W + 1] + 3);
        if (x > 0) v = Math.min(v, d[i + W - 1] + 3);
      }
      d[i] = Math.min(254, v);
    }
  return d;
}

/** Paints the plated base over the whole screen and returns the plate rectangles for detail. */
export function paintBase(ctx: Ctx): Plate[] {
  const { st, L, R, W, H, race } = ctx;
  const m = st.motif;
  if (m === 'chitin' || m === 'vine') return cells(ctx, m === 'vine');
  if (m === 'facet') return facets(ctx);
  if (m === 'hex') return hexModules(ctx);
  const [pw0, ph0, cj, rj, off] = GRID[m];
  const sc = W >= 300 ? 1 : 0.75;
  const plates: Plate[] = [];
  const TRIM = ctx.TRIM;
  const olive = hex(0x4a5a3c), rust = hex(0x7a4a2a);
  let y = 0, row = 0;
  while (y < H) {
    const ph = Math.max(8, Math.round(ph0 * sc * (1 + (h32(row, race + 5) - 0.5) * rj)));
    let x = -Math.round(((row & 1) * off * pw0 * sc) % (pw0 * sc)) - (m === 'rivet' ? 6 : 0);
    let col = 0;
    while (x < W) {
      const pw = Math.max(10, Math.round(pw0 * sc * (1 + (h32(col, row + race * 9) - 0.5) * cj)));
      plates.push({ x, y, w: pw, h: ph });
      const t = h32(col + race, row * 7 + 3);
      let base = t > 0.8 ? R[2] : t < 0.25 ? mix(R[1], R[0], 0.35) : R[1];
      if (m === 'slit') base = t > 0.8 ? mix(R[1], R[2], 0.5) : t < 0.3 ? mix(R[1], R[0], 0.5) : R[1];
      if (m === 'rivet') base = row % 4 === 3 ? mix(R[1], TRIM, 0.4) : t > 0.8 ? mix(R[2], R[3], 0.3) : t < 0.3 ? mix(R[1], R[0], 0.3) : R[1];
      if (m === 'patch') base = [R[2], mix(R[1], olive, 0.35), mix(R[2], TRIM, 0.25), R[1], mix(R[1], rust, 0.4)][Math.floor(t * 5)];
      if (m === 'sun') base = t > 0.7 ? R[3] : t < 0.15 ? R[1] : R[2];
      const lo = mix(base, R[0], 0.45), hi = mix(base, R[3], 0.4);
      const ribbed = m === 'patch' && h32(col, row + 77) > 0.7;
      for (let yy = Math.max(0, y); yy < Math.min(H, y + ph); yy++)
        for (let xx = Math.max(0, x); xx < Math.min(W, x + pw); xx++) {
          const lx = xx - x, ly = yy - y;
          let c: number;
          if (lx === 0 || ly === 0) c = R[0];
          else if (lx === 1 || ly === 1) c = hi;
          else if (lx === pw - 1 || ly === ph - 1) c = lo;
          else {
            const g = h32(xx * 3 + race, yy);
            c = g > 0.96 ? mix(base, R[3], 0.12) : g < 0.03 ? mix(base, R[0], 0.2) : base;
            if (ribbed && (xx & 3) === 0) c = mix(c, R[0], 0.25);
          }
          L.px[yy * W + xx] = c;
        }
      if (m === 'sun' && pw > 18) {
        // Gilt inlay line just inside the plate, with a fleuron at each corner.
        const inl = mix(base, TRIM, 0.55);
        for (let xx = x + 4; xx < x + pw - 4; xx++) { L.on(xx, y + 4, inl); L.on(xx, y + ph - 4, inl); }
        for (let yy = y + 4; yy < y + ph - 3; yy++) { L.on(x + 4, yy, inl); L.on(x + pw - 5, yy, inl); }
        for (const [fx, fy] of [[x + 4, y + 4], [x + pw - 5, y + 4], [x + 4, y + ph - 4], [x + pw - 5, y + ph - 4]]) L.on(fx, fy, TRIM);
      }
      if (m === 'rivet' && row % 4 === 3) hazard(L, x + 2, y + ph - 4, pw - 4, 2, mix(R[1], hex(0xf2c14e), 0.6), mix(R[0], R[1], 0.3), 3);
      x += pw;
      col++;
    }
    y += ph;
    row++;
  }
  if (m === 'deco') {
    // Quilted velvet: diamond tufting with a brass button at each crossing.
    const s = 12;
    L.rect(0, 0, W, H, (x, y) => {
      const a = (x + y) % s, b = (x - y + s * 100) % s;
      const base = h32(Math.floor((x + y) / s), Math.floor((x - y + 4000) / s)) > 0.5 ? R[1] : mix(R[1], R[2], 0.35);
      if (a === 0 || b === 0) return mix(R[0], R[1], 0.3);
      if (a === 1 || b === 1) return mix(base, R[3], 0.16);
      return (a === 2 && b === 2) || (a === 3 && b === 3) ? mix(base, R[0], 0.2) : base;
    });
    L.rect(0, 0, W, H, (x, y) => ((x + y) % s === 0 && (x - y + s * 100) % s === 0 ? TRIM : L.get(x, y)));
  }
  return plates;
}

/** Grown organic cells (Vex chitin plates, Thyren bulbs) with seams; Thyren seams carry glowing veins. */
function cells(ctx: Ctx, veins: boolean): Plate[] {
  const { L, R, W, H, race, TRIM } = ctx;
  const size = Math.round((veins ? 22 : 24) * (W >= 300 ? 1 : 0.8));
  const gw = Math.ceil(W / size) + 2, gh = Math.ceil(H / size) + 2;
  const pxs = new Float32Array(gw * gh), pys = new Float32Array(gw * gh);
  for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) {
    pxs[j * gw + i] = (i - 1 + 0.15 + h32(i, j + race * 13) * 0.7) * size;
    pys[j * gw + i] = (j - 1 + 0.15 + h32(i + 50, j + race * 13) * 0.7) * size;
  }
  const resin = mix(R[0], hex(0xffb030), 0.3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const gx = Math.floor(x / size) + 1, gy = Math.floor(y / size) + 1;
      let d1 = 1e9, d2 = 1e9, id = 0, cx = 0, cy = 0;
      for (let j = gy - 1; j <= gy + 1; j++) for (let i = gx - 1; i <= gx + 1; i++) {
        if (i < 0 || j < 0 || i >= gw || j >= gh) continue;
        const px = pxs[j * gw + i], py = pys[j * gw + i], d = Math.hypot(x - px, (y - py) * 1.1);
        if (d < d1) { d2 = d1; d1 = d; id = j * gw + i; cx = px; cy = py; } else if (d < d2) d2 = d;
      }
      const e = d2 - d1;
      let c: number;
      if (e < 1.2) {
        c = veins ? R[0] : (x + y) % 3 === 0 ? resin : R[0];
        L.px[y * W + x] = c;
        if (veins && (x * 3 + y * 5) % 13 === 0 && h32(x >> 2, y >> 2) > 0.3) ctx.glow(x, y, x * 0.07 + y * 0.05, 1.3, 0);
        continue;
      }
      const t = h32(id, race), base = t > 0.7 ? R[2] : t < 0.25 ? R[0] : R[1];
      const k = d1 / (size * 0.62);
      c = base;
      if (e < 3.2) c = mix(base, R[0], 0.45);
      else if (BAYER4[((y & 3) << 2) | (x & 3)] < (1 - k) * 0.5 && x - cx + (y - cy) < 0) c = mix(base, R[3], 0.3);
      else if (BAYER4[(((y + 1) & 3) << 2) | ((x + 2) & 3)] < k * 0.35 && x - cx + (y - cy) > 0) c = mix(base, R[0], 0.4);
      if (!veins && e > 3.2 && e < 4.4 && x - cx + (y - cy) < 0) c = mix(base, TRIM, 0.25);
      L.px[y * W + x] = c;
    }
  const out: Plate[] = [];
  for (let y = 0; y + 14 < H; y += 22) for (let x = 0; x + 18 < W; x += 26) out.push({ x: x + 4, y: y + 4, w: 18, h: 14 });
  return veins ? [] : out;
}

/** Kaelos: broken crystal. Triangular facets lit from the top left, with glowing travelling edges. */
function facets(ctx: Ctx): Plate[] {
  const { L, R, W, H, race } = ctx;
  const sw = Math.round(28 * (W >= 300 ? 1 : 0.8)), sh = 24;
  const edge = mix(R[3], hex(0xffffff), 0.35);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const gx = Math.floor(x / sw), gy = Math.floor(y / sh), fx = (x % sw) / sw, fy = (y % sh) / sh;
      const flip = (gx + gy) & 1;
      const upper = flip ? fx + fy < 1 : fx < fy;
      const t = h32(gx * 2 + (upper ? 1 : 0), gy + race * 5);
      const base = mix(R[1], R[3], (upper ? 0.1 : 0.0) + t * 0.55);
      const dd = flip ? Math.abs(fx + fy - 1) * Math.min(sw, sh) : Math.abs(fx - fy) * Math.min(sw, sh);
      const onGrid = x % sw === 0 || y % sh === 0 || dd < 0.8;
      let c = base;
      if (onGrid) {
        c = edge;
        L.px[y * W + x] = c;
        const lineId = x % sw === 0 ? gx * 3 : y % sh === 0 ? gy * 3 + 1 : (gx * 7 + gy * 5) * 3 + 2;
        if (h32(lineId, race) > 0.82 && x % 2 === 0) ctx.glow(x, y, (x + y) * 0.09, 2.4, 0);
        continue;
      } else if (BAYER4[((y & 3) << 2) | (x & 3)] < 0.18 * (1 - fy)) c = mix(base, R[3], 0.25);
      L.px[y * W + x] = c;
    }
  const out: Plate[] = [];
  for (let gy = 0; gy * sh + sh < H; gy++) for (let gx = 0; gx * sw + sw < W; gx++) out.push({ x: gx * sw + 3, y: gy * sh + 3, w: sw - 6, h: sh - 6 });
  return out.filter((p) => h32(p.x, p.y) > 0.7);
}

/** Ixara: identical hex modules, each with a teal cell that lights in travelling waves. */
function hexModules(ctx: Ctx): Plate[] {
  const { L, R, W, H, TRIM } = ctx;
  const size = W >= 300 ? 9 : 7, s3 = Math.sqrt(3);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const q = ((2 / 3) * x) / size, r = ((-1 / 3) * x + (s3 / 3) * y) / size;
      let rx = Math.round(q), rz = Math.round(r), ry = Math.round(-q - r);
      const dxq = Math.abs(rx - q), dyq = Math.abs(ry - (-q - r)), dzq = Math.abs(rz - r);
      if (dxq > dyq && dxq > dzq) rx = -ry - rz; else if (dyq > dzq) ry = -rx - rz; else rz = -rx - ry;
      const cx = size * 1.5 * rx, cy = size * ((s3 / 2) * rx + s3 * rz);
      const dx = x - cx, dy = y - cy;
      const hd = Math.max(Math.abs(dx) * 0.866 + Math.abs(dy) * 0.5, Math.abs(dy)) / (size * 0.866);
      let c: number;
      if (hd > 0.9) c = mix(R[1], R[0], 0.6);
      else if (hd > 0.74) c = dx + dy < 0 ? R[3] : R[1];
      else if (hd < 0.3) {
        c = mix(R[1], TRIM, 0.35);
        L.px[y * W + x] = c;
        if (Math.abs(dx) < 1.2 && Math.abs(dy) < 0.8 && h32(rx, rz) > 0.2) ctx.glow(x, y, cx * 0.05 + cy * 0.035, 1.7, 0);
        continue;
      } else c = h32(rx, rz) > 0.85 ? mix(R[2], R[3], 0.5) : dy < -size * 0.25 ? mix(R[2], R[3], 0.4) : R[2];
      L.px[y * W + x] = c;
    }
  const out: Plate[] = [];
  for (let y = 4; y + 14 < H; y += 24) for (let x = 6; x + 22 < W; x += 34) if (h32(x, y) > 0.55) out.push({ x, y, w: 22, h: 14 });
  return out;
}

/** Scatter vents, hatches, labels, stencils, gauges, lamps, fasteners and wear over the plates. */
export function scatterDetail(ctx: Ctx, plates: Plate[]): void {
  const { L, R, st, race, TRIM } = ctx;
  const D = DECO[st.motif];
  const ink = ctx.INK, lit = R[3];
  const cum = [D.vent, D.hatch, D.label, D.stencil, D.gauge, D.lamps];
  plates.forEach((p, n) => {
    const x0 = Math.max(0, p.x), y0 = Math.max(0, p.y), x1 = Math.min(ctx.W, p.x + p.w), y1 = Math.min(ctx.H, p.y + p.h);
    if (x1 - x0 < 12 || y1 - y0 < 9 || !solidRect(L, x0, y0, x1, y1)) return;
    const base = L.get((x0 + x1) >> 1, (y0 + y1) >> 1);
    const r = h32(n + race * 101, p.x * 7 + p.y);
    let k = -1, acc = 0;
    for (let i = 0; i < cum.length; i++) { acc += cum[i]; if (r < acc) { k = i; break; } }
    const w = x1 - x0, h = y1 - y0, cx = (x0 + x1) >> 1, cy = (y0 + y1) >> 1;
    if (D.fast !== 'none' && w > 14) {
      for (const [fx, fy] of [[x0 + 3, y0 + 3], [x1 - 4, y0 + 3], [x0 + 3, y1 - 4], [x1 - 4, y1 - 4]]) {
        if (D.fast === 'gem') L.on(fx, fy, TRIM);
        else if (D.fast === 'rivet') { L.on(fx, fy, lit); L.on(fx + 1, fy + 1, R[0]); }
        else if (h32(fx, fy) > 0.15) { L.rect(fx, fy, fx + 2, fy + 2, mix(base, R[0], 0.5), true); L.on(fx, fy, mix(base, lit, 0.5)); }
      }
    }
    if (D.wear > 0) wear(L, x0, y0, x1, y1, D.wear, n + race * 31, mix(base, lit, 0.5), mix(base, R[0], 0.7));
    switch (k) {
      case 0: {
        const vw = Math.min(w - 8, 20), vh = Math.min(h - 7, 10);
        vent(L, cx - (vw >> 1), cy - (vh >> 1), vw, vh, ink, mix(base, R[0], 0.4), st.motif === 'chitin');
        break;
      }
      case 1: {
        const hw = Math.min(w - 8, 16), hh = Math.min(h - 6, 11), hx = cx - (hw >> 1), hy = cy - (hh >> 1);
        bevel(L, hx, hy, hx + hw, hy + hh, mix(base, R[0], 0.15), mix(base, lit, 0.45), R[0], true, true);
        L.rect(hx + 1, hy + 2, hx + 2, hy + 4, R[0], true);
        L.rect(hx + 1, hy + hh - 4, hx + 2, hy + hh - 2, R[0], true);
        if (st.motif === 'rivet' || st.motif === 'slit') { L.disc(cx + 1, cy, 2.2, R[0], true); L.rect(cx - 1, cy, cx + 4, cy + 1, lit, true); L.rect(cx + 1, cy - 2, cx + 2, cy + 3, lit, true); }
        else L.rect(hx + hw - 5, cy - 1, hx + hw - 2, cy, lit, true);
        break;
      }
      case 2: {
        const word = D.labels[Math.floor(h32(n, race + 3) * D.labels.length)];
        const label = word.length * 4 - 1 > w - 4 ? word.slice(0, Math.max(2, Math.floor((w - 3) / 4))) : word;
        const tw = label.length * 4 - 1, tx = cx - (tw >> 1), ty = cy - 2;
        const brass = st.motif === 'deco' || st.motif === 'sun';
        const plaque = brass ? TRIM : st.motif === 'patch' ? mix(base, hex(0x20180e), 0.55) : mix(base, R[0], 0.55);
        L.rect(tx - 2, ty - 2, tx + tw + 2, ty + 7, plaque, true);
        ctx.text(label, tx, ty, brass ? R[0] : st.motif === 'patch' ? hex(0xf0e8c0) : st.motif === 'rivet' || st.motif === 'slit' ? mix(hex(0xe8d070), base, 0.1) : mix(ctx.GLOW, base, 0.3));
        if (st.motif === 'patch') for (let i = 0; i < tw; i += 3) L.on(tx + i, ty + 6, hex(0xf0e8c0));
        break;
      }
      case 3: {
        if (st.motif === 'rivet') hazard(L, x0 + 3, cy - 2, w - 6, 5, hex(0xf2c14e), hex(0x1a1a1a), 3);
        else if (st.motif === 'patch') hazard(L, x0 + 3, cy - 2, w - 6, 4, hex(0xe0743a), hex(0x20140a), 3);
        else {
          ctx.text(h32(n, 8) > 0.5 ? '>>>' : '!!!', cx - 5, cy - 2, mix(base, lit, 0.7));
          L.rect(x0 + 3, cy + 4, x1 - 3, cy + 5, mix(base, lit, 0.5), true);
        }
        break;
      }
      case 4:
        if (h >= 12) {
          const gr = Math.min(4, (h - 5) >> 1);
          dial(ctx, cx, cy, gr, st.motif === 'deco' ? hex(0xf0e2c0) : hex(0x10100c), st.motif === 'deco' ? TRIM : mix(base, lit, 0.5), st.motif === 'deco' ? ink : ctx.GLOW);
          ctx.widget('gauge', cx - gr, cy - gr, gr * 2, gr * 2, n % 5, st.motif === 'deco' ? 1 : 0);
        }
        break;
      case 5:
        for (let i = -1; i <= 1; i++) { ctx.rlamp(cx + i * 4, cy, i === 0 ? 3 : 1, n * 9 + i, 0, 2); }
        break;
      default:
        break;
    }
  });
}

/** Dithered light and shade: soft light from the glass, ambient falloff, and darker edges. */
export function shadeAll(ctx: Ctx, arr: Uint32Array, darken: number): void {
  const { L, W, H, R, dist, win } = ctx;
  let cyG = 0, nG = 0;
  for (let i = 0; i < L.px.length; i += 7) if (!L.px[i]) { cyG += (i / W) | 0; nG++; }
  cyG = nG ? cyG / nG : H * 0.4;
  const warm = mix(R[3], ctx.TRIM, 0.3);
  const cx = W / 2;
  for (let y = 0; y < H; y++) {
    const below = y > cyG ? 1 : y > win.roof ? 0.55 : 0.3;
    for (let x = 0; x < W; x++) {
      const i = y * W + x, c = arr[i];
      if (!c) continue;
      const d = dist[i] / 2;
      const b1 = BAYER4[((y & 3) << 2) | (x & 3)], b2 = BAYER4[(((y + 2) & 3) << 2) | ((x + 1) & 3)];
      const light = d < 14 ? (1 - d / 14) ** 2 * below : 0;
      const ex = Math.abs(x - cx) / cx;
      const dk = (Math.min(1, Math.max(0, (d - 9) / 60)) * 0.3 + ex * ex * ex * 0.35) * darken;
      if (b1 < light * 0.6) arr[i] = mix(c, warm, 0.26);
      else if (b2 < dk) arr[i] = mix(c, R[0], 0.32);
    }
  }
}

/** Faint see-through effects: tinted glass edge, a dithered glare streak, scratches and frost. */
export function glassTints(ctx: Ctx, tintCol: number, scratch: number, frost: boolean): void {
  const { L, W, H } = ctx;
  const glass = new Uint8Array(W * H);
  for (let i = 0; i < glass.length; i++) glass[i] = L.px[i] ? 0 : 1;
  const solid = new Uint8Array(W * H);
  for (let i = 0; i < solid.length; i++) solid[i] = glass[i] ? 0 : 1;
  const dEdge = chamfer(solid, W, H);
  const white = hex(0xdde8ff);
  const U = (x: number, y: number) => (x * 0.8 + y * 0.6) / (W * 0.8 + H * 0.6);
  const V = (x: number, y: number) => (-x * 0.6 + y * 0.8 + W * 0.6) / (W * 0.6 + H * 0.8);
  const u1 = 0.27, u2 = 0.43;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      if (!glass[i]) continue;
      const d = dEdge[i] / 2, b = BAYER4[((y & 3) << 2) | (x & 3)];
      if (d <= 1.2 && b < 0.18) ctx.tint(x, y, tintCol, frost ? 7 : 4);
      else if (frost && d <= 3.6 && h32(x, y) < 0.04) ctx.tint(x, y, white, 6);
      const v = V(x, y), fade = Math.max(0, 1 - Math.abs(v - 0.5) * 5);
      const w1 = 1 - Math.abs(U(x, y) - u1) / 0.02, w2 = 1 - Math.abs(U(x, y) - u2) / 0.004;
      if (w1 > 0 && b < w1 * 0.1 * fade) ctx.tint(x, y, white, 2);
      else if (w2 > 0 && fade > 0.3 && (x + y) % 6 < 2) ctx.tint(x, y, white, 2);
    }
  const nScratch = Math.round(scratch * 10);
  for (let k = 0; k < nScratch; k++) {
    let sx = 0.1 * W + h32(k, ctx.race) * 0.8 * W, sy = 0.08 * H + h32(k + 40, ctx.race) * 0.4 * H;
    const ang = h32(k + 80, ctx.race) * 6.28, len = 6 + h32(k + 120, ctx.race) * 14;
    for (let s = 0; s < len; s++) {
      sx += Math.cos(ang); sy += Math.sin(ang);
      const xi = sx | 0, yi = sy | 0;
      if (xi >= 0 && yi >= 0 && xi < W && yi < H && glass[yi * W + xi]) ctx.tint(xi, yi, white, 4);
    }
  }
}

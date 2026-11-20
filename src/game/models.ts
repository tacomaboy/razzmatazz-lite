/**
 * Sprite-stack art, painted slice by slice in code.
 *
 * Each model is a StackCanvas (layer 0 = bottom slice) painted with 2D/3D
 * helpers, then compiled into a StackModel. Colors are per-model palettes; the
 * listed `emissive` indices are drawn unlit (lights, glass, engine glow).
 */
import { StackCanvas, StackModel } from '../render/stack';
import { Noise2D, Noise3D, mulberry32 } from '../core/noise';

export const ROCK_ROCK = 0, ROCK_IRON = 1, ROCK_ICE = 2, ROCK_CRYSTAL = 3;

export interface RockModel {
  model: StackModel;
  kind: number;
  /** Collision radius in texels. */
  radius: number;
}

export interface Models {
  player: StackModel;
  corsair: StackModel;
  marauder: StackModel;
  missile: StackModel;
  crate: StackModel;
  ore: StackModel;
  station: StackModel;
  den: StackModel;
  /** Asteroids by size class (0 small, 1 medium, 2 large). */
  rocks: RockModel[][];
}

// --------------------------------------------------------------------------------------------
// Ships
// --------------------------------------------------------------------------------------------

/** Helios Lancer: white/gold solar-empire frigate (the player). Nose toward +y. */
function buildLancer(): StackModel {
  const W = 29, L = 46, Hh = 13;
  const c = new StackCanvas(W, L, Hh);
  const cx = (W - 1) / 2;
  const HULL = 0, SHADE = 1, GOLD = 2, GOLDD = 3, ORANGE = 4, DARK = 5, DARKER = 6, GLASS = 7, GLOW = 8, CORE = 9, RED = 10, GREEN = 11;

  // Main hull: elliptical cross-sections along the length.
  for (let y = 2; y < L; y++) {
    let hw = 6.2;
    if (y < 6) hw = 4.6 + (y - 2) * 0.4;
    if (y > 29) hw = 6.2 * Math.pow(1 - (y - 29) / (L - 28), 0.85);
    let hz = 3.4;
    if (y > 33) hz = 3.4 * (1 - (y - 33) / (L - 31)) + 0.6;
    const zc = 5;
    for (let z = 0; z < Hh; z++)
      for (let x = 0; x < W; x++) {
        const dx = (x - cx) / Math.max(0.6, hw), dz = (z - zc) / hz;
        if (dx * dx + dz * dz > 1) continue;
        let col = HULL;
        if (z <= 3) col = DARK;
        else if (z === 4) col = SHADE;
        if (z >= 7 && Math.abs(x - cx) < 0.6) col = GOLD; // dorsal stripe
        if ((y === 12 || y === 22) && z >= 5) col = SHADE; // panel lines
        c.set(x, y, z, col);
      }
  }
  // Swept wings (two layers), leading edge gold, tips orange.
  for (let side = -1; side <= 1; side += 2) {
    for (let s = 5; s <= 14; s++) {
      // Swept-back delta: leading edge slides aft toward the tip, trailing edge stays put.
      const yFront = Math.round(27 - (s - 5) * 1.5);
      const yBack = Math.round(7 + (s - 5) * 0.2);
      const x = cx + side * s;
      for (let y = yBack; y <= yFront; y++) {
        const col = s >= 13 ? ORANGE : y >= yFront - 1 ? GOLD : y === yBack ? GOLDD : SHADE;
        c.set(x, y, 3, DARK);
        c.set(x, y, 4, col);
      }
    }
    // Nav lights on the tips.
    c.set(cx + side * 14, 7, 4, side < 0 ? RED : GREEN);
    c.set(cx + side * 14, 8, 4, side < 0 ? RED : GREEN);
  }
  // Engine nacelles with glowing nozzles.
  for (let side = -1; side <= 1; side += 2) {
    const ex = cx + side * 7.5;
    for (let y = 0; y <= 15; y++) {
      for (let z = 1; z <= 8; z++)
        for (let x = Math.floor(ex - 3); x <= Math.ceil(ex + 3); x++) {
          const dx = x - ex, dz = z - 4.5;
          const r2 = dx * dx + dz * dz;
          if (r2 > 2.6 * 2.6) continue;
          let col = y % 5 === 0 ? GOLDD : z >= 5 ? HULL : SHADE;
          if (y <= 1) col = r2 < 1.2 ? CORE : GLOW;
          if (y === 15) col = GOLD;
          c.set(x, y, z, col);
        }
    }
  }
  // Bridge superstructure + canopy.
  c.box(cx - 3, 15, 8, cx + 3, 23, 9, HULL);
  c.box(cx - 2, 16, 10, cx + 2, 22, 10, SHADE);
  c.box(cx - 3, 22, 9, cx + 3, 22, 9, DARKER);
  for (let y = 24; y <= 32; y++) {
    const hw = y < 30 ? 2.5 : 2.5 - (y - 29) * 0.6;
    for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
      c.set(x, y, 8, GLASS);
      if (y < 30 && Math.abs(x - cx) < hw - 0.8) c.set(x, y, 9, GLASS);
    }
  }
  // Dorsal fin.
  for (let y = 3; y <= 12; y++) {
    const top = 9 + Math.floor((12 - y) / 3);
    for (let z = 8; z <= top; z++) c.set(cx, y, z, y < 5 ? ORANGE : GOLD);
  }
  return new StackModel('lancer', c, {
    colors: [0xeeeadf, 0xc4bca8, 0xf2c14e, 0xc0812a, 0xff7a2f, 0x3d3d4c, 0x262630, 0x8fe0ff, 0x8ff6ff, 0xffffff, 0xff4848, 0x48ff78],
    emissive: [GLASS, GLOW, CORE, RED, GREEN],
    pivot: [W / 2, L / 2, 5],
  });
}

/** Sunbreaker Corsair: small red pirate fighter with forward-swept wings. */
function buildCorsair(): StackModel {
  const W = 23, L = 28, Hh = 9;
  const c = new StackCanvas(W, L, Hh);
  const cx = (W - 1) / 2;
  const RED = 0, RED_D = 1, METAL = 2, METAL_D = 3, YELLOW = 4, GLOW = 5, CANOPY = 6;
  // Fuselage.
  for (let y = 1; y < L; y++) {
    const hw = y < 20 ? 3 : 3 - (y - 19) * 0.33;
    for (let z = 1; z <= 6; z++)
      for (let x = 0; x < W; x++) {
        const dx = (x - cx) / Math.max(0.6, hw), dz = (z - 3.5) / 2.6;
        if (dx * dx + dz * dz > 1) continue;
        let col = z <= 2 ? METAL_D : RED;
        if (z >= 5 && (y === 8 || y === 9)) col = YELLOW;
        if (y > 24) col = METAL;
        c.set(x, y, z, col);
      }
  }
  // Forward-swept wings.
  for (let side = -1; side <= 1; side += 2) {
    for (let s = 3; s <= 10; s++) {
      const yb = 5 + (s - 3) * 1.15, yf = 11 + (s - 3) * 1.1;
      for (let y = Math.round(yb); y <= Math.round(yf); y++) {
        const stripe = s === 7 || s === 8;
        c.set(cx + side * s, y, 2, METAL_D);
        c.set(cx + side * s, y, 3, stripe ? YELLOW : s > 9 ? RED_D : RED);
      }
    }
    // Wingtip cannons.
    for (let y = 12; y <= 22; y++) c.set(cx + side * 10, y, 4, y > 20 ? METAL_D : METAL);
    // Twin tail fins.
    for (let y = 1; y <= 6; y++) for (let z = 6; z <= 8 - Math.floor(y / 4); z++) c.set(cx + side * 2, y, z, RED_D);
    // Engine glow.
    c.set(cx + side * 1, 0, 3, GLOW);
    c.set(cx + side * 1, 0, 4, GLOW);
  }
  c.set(cx, 0, 3, GLOW);
  c.set(cx, 0, 4, GLOW);
  // Amber canopy.
  for (let y = 15; y <= 19; y++) {
    c.set(cx, y, 6, CANOPY);
    if (y < 19) { c.set(cx - 1, y, 6, CANOPY); c.set(cx + 1, y, 6, CANOPY); }
    if (y > 15 && y < 19) c.set(cx, y, 7, CANOPY);
  }
  return new StackModel('corsair', c, {
    colors: [0xd23c3c, 0x8e2630, 0x5b5f6c, 0x2e3038, 0xf6c945, 0xff7a3a, 0xffbf70],
    emissive: [GLOW, CANOPY],
    pivot: [W / 2, L / 2, 3.5],
  });
}

/** Marauder: bulky pirate gunship with side pods and a dorsal turret. */
function buildMarauder(): StackModel {
  const W = 33, L = 40, Hh = 13;
  const c = new StackCanvas(W, L, Hh);
  const cx = (W - 1) / 2;
  const METAL = 0, METAL_D = 1, RED = 2, RED_D = 3, YELLOW = 4, GLOW = 5, CANOPY = 6, RUST = 7;
  const n = new Noise2D(77);
  for (let y = 2; y < L; y++) {
    const hw = y > 30 ? 7 - (y - 30) * 0.55 : 7;
    for (let z = 1; z <= 9; z++)
      for (let x = 0; x < W; x++) {
        const dx = (x - cx) / hw, dz = (z - 5) / 4;
        if (Math.max(Math.abs(dx) ** 3, Math.abs(dz) ** 3) + 0.25 * dx * dx > 1) continue;
        let col = z <= 2 ? METAL_D : z >= 8 ? RED : METAL;
        if (n.perlin(x * 0.4, y * 0.4 + z) > 0.45) col = RUST;
        if (y % 7 === 0 && z > 3) col = METAL_D;
        if (z === 7 && y > 10 && y < 30 && (y >> 1) % 2 === 0) col = YELLOW;
        c.set(x, y, z, col);
      }
  }
  // Side pods.
  for (let side = -1; side <= 1; side += 2) {
    const px = cx + side * 11;
    for (let y = 4; y <= 30; y++)
      for (let z = 2; z <= 7; z++)
        for (let x = Math.floor(px - 4); x <= Math.ceil(px + 4); x++) {
          const dx = (x - px) / 3.6, dz = (z - 4.5) / 2.6;
          if (dx * dx + dz * dz > 1) continue;
          let col = z >= 6 ? RED_D : METAL;
          if (y <= 5) col = GLOW;
          else if (y >= 29) col = METAL_D;
          c.set(x, y, z, col);
        }
    // Pylons.
    c.box(cx + side * 6, 12, 4, cx + side * 8, 22, 5, METAL_D);
  }
  // Dorsal turret + barrels.
  c.cone(cx, 18, 10, 11, 3.5, 3, RED);
  c.box(cx - 1, 19, 11, cx - 1, 29, 11, METAL_D);
  c.box(cx + 1, 19, 11, cx + 1, 29, 11, METAL_D);
  // Bridge canopy.
  c.box(cx - 2, 31, 9, cx + 2, 34, 9, CANOPY);
  c.box(cx - 3, 2, 3, cx + 3, 2, 7, GLOW);
  return new StackModel('marauder', c, {
    colors: [0x5f6370, 0x363944, 0xc03a36, 0x7c2329, 0xf3c34a, 0xff6a3a, 0xffbf70, 0x8a5a3c],
    emissive: [GLOW, CANOPY],
    pivot: [W / 2, L / 2, 5],
  });
}

function buildMissile(): StackModel {
  const c = new StackCanvas(3, 9, 3);
  c.box(1, 1, 1, 1, 7, 1, 0);
  c.set(1, 8, 1, 1);
  c.set(0, 1, 1, 2); c.set(2, 1, 1, 2); c.set(1, 1, 0, 2); c.set(1, 1, 2, 2);
  c.set(1, 0, 1, 3);
  return new StackModel('missile', c, {
    colors: [0xeeeeee, 0xff4a3a, 0x9aa0aa, 0xffe08a],
    emissive: [3],
    pivot: [1.5, 4.5, 1.5],
  });
}

function buildCrate(): StackModel {
  const c = new StackCanvas(8, 8, 7);
  const METAL = 0, YELLOW = 1, BLACK = 2, CORE = 3;
  c.box(1, 1, 0, 6, 6, 4, METAL);
  for (let i = 1; i <= 6; i++)
    for (let z = 1; z <= 3; z++) {
      const col = ((i + z) >> 1) % 2 ? YELLOW : BLACK;
      c.set(i, 1, z, col); c.set(i, 6, z, col); c.set(1, i, z, col); c.set(6, i, z, col);
    }
  c.box(3, 3, 5, 4, 4, 5, CORE);
  c.set(3, 3, 6, CORE);
  return new StackModel('crate', c, {
    colors: [0x8d96a3, 0xf3c34a, 0x2a2a33, 0x6ff3ff],
    emissive: [CORE],
    pivot: [4, 4, 2.5],
  });
}

// --------------------------------------------------------------------------------------------
// Asteroids + ore
// --------------------------------------------------------------------------------------------

const ROCK_COLORS: number[][] = [
  [0x48443f, 0x67615a, 0x878074, 0xa69c8c, 0x2e2b29],
  [0x4a3026, 0x6e4430, 0x8e5a3c, 0xae7650, 0x2b201c],
  [0x5f7e9e, 0x88aac6, 0xb4d4e8, 0xe6f6fd, 0x41607e],
  [0x3c344e, 0x564c6a, 0x726686, 0x8c82a0, 0x28223a, 0x6ff3ff, 0xd4ffff],
];

/** Procedural asteroid: noise-deformed, squashed blob with carved craters (and crystals). */
function buildAsteroid(seed: number, radius: number, kind: number): RockModel {
  const n = new Noise3D(seed);
  const rnd = mulberry32(seed);
  const elong = 0.85 + rnd() * 0.4, squash = 0.7 + rnd() * 0.25;
  const S = Math.ceil(radius * 2 * Math.max(elong, 1) * 1.35) + 3;
  const Hh = Math.ceil(radius * 2 * squash * 1.35) + 3;
  const c = new StackCanvas(S, S, Hh);
  const mx = (S - 1) / 2, mz = (Hh - 1) / 2;
  const craters: number[] = [];
  const nc = 2 + Math.floor(rnd() * (radius > 10 ? 5 : 3));
  for (let i = 0; i < nc; i++) {
    let dx = rnd() * 2 - 1, dy = rnd() * 2 - 1, dz = (rnd() * 2 - 1) * 0.7 + 0.3;
    const l = Math.hypot(dx, dy, dz) || 1;
    dx /= l; dy /= l; dz /= l;
    const cr = radius * (0.22 + rnd() * 0.25);
    craters.push(mx + dx * radius * elong, mx + dy * radius, mz + dz * radius * squash, cr);
  }
  for (let z = 0; z < Hh; z++)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = (x - mx) / elong, dy = y - mx, dz = (z - mz) / squash;
        const dist = Math.hypot(dx, dy, dz);
        if (dist > radius * 1.45) continue;
        const inv = dist > 1e-6 ? 1 / dist : 0;
        const rr = radius * (1 + 0.3 * n.fbm(dx * inv * 1.6, dy * inv * 1.6, dz * inv * 1.6, 3));
        if (dist > rr) continue;
        let carved = false, rim = false;
        for (let i = 0; i < craters.length; i += 4) {
          const cd = Math.hypot(x - craters[i], y - craters[i + 1], z - craters[i + 2]);
          if (cd < craters[i + 3]) { carved = true; break; }
          if (cd < craters[i + 3] + 1.6) rim = true;
        }
        if (carved) continue;
        const v = n.fbm(x * 0.28 + 30, y * 0.28, z * 0.28, 2);
        let col = v < -0.25 ? 0 : v < 0.05 ? 1 : v < 0.3 ? 2 : 3;
        if (rim) col = 4;
        c.set(x, y, z, col);
      }
  if (kind === ROCK_CRYSTAL) {
    // Glowing crystal spikes growing out of the surface.
    for (let i = 0; i < 4 + radius * 0.3; i++) {
      let dx = rnd() * 2 - 1, dy = rnd() * 2 - 1, dz = rnd() * 1.4 - 0.2;
      const l = Math.hypot(dx, dy, dz) || 1;
      dx /= l; dy /= l; dz /= l;
      const len = 3 + rnd() * radius * 0.45;
      for (let s = radius * 0.7; s < radius * 0.7 + len; s += 0.5) {
        c.set(mx + dx * s * elong, mx + dy * s, mz + dz * s * squash, s > radius * 0.7 + len - 1.2 ? 6 : 5);
      }
    }
  }
  const model = new StackModel('asteroid', c, {
    colors: ROCK_COLORS[kind],
    emissive: kind === ROCK_CRYSTAL ? [5, 6] : [],
    pivot: [S / 2, S / 2, Hh / 2],
  });
  return { model, kind, radius: radius * (0.9 + 0.15 * elong) };
}

function buildOre(): StackModel {
  const c = new StackCanvas(9, 9, 10);
  const ROCK = 0, CRYS = 1, TIP = 2, DEEP = 3;
  c.ellipsoid(4, 4, 1, 3.4, 3, 1.6, ROCK);
  const spikes = [[4, 4, 0, 0, 8], [2.5, 4, -0.4, 0.1, 5], [5.5, 3, 0.45, -0.2, 6], [4, 6, 0.1, 0.45, 5]];
  for (const [x, y, sx, sy, h] of spikes)
    for (let z = 1; z <= h; z++) c.set(x + sx * z, y + sy * z, z, z >= h ? TIP : z < 3 ? DEEP : CRYS);
  return new StackModel('ore', c, {
    colors: [0x564c6a, 0x6ff3ff, 0xe8ffff, 0x2a8aa0],
    emissive: [CRYS, TIP, DEEP],
    pivot: [4.5, 4.5, 3],
  });
}

// --------------------------------------------------------------------------------------------
// Starbases
// --------------------------------------------------------------------------------------------

/** Brightline Station: Helios hub-and-ring starbase with solar arrays. Spins slowly. */
function buildStation(): StackModel {
  const S = 88, Hh = 26;
  const c = new StackCanvas(S, S, Hh);
  const m = (S - 1) / 2;
  const HULL = 0, HULL2 = 1, GRAY = 2, DARK = 3, GOLD = 4, SOLAR = 5, SOLAR2 = 6, WIN = 7, LIGHTY = 8, RED = 9, GREEN = 10;
  // Central hub.
  c.cone(m, m, 1, 20, 9.5, 9.5, (x, y, z) => (z % 6 === 0 ? GOLD : (x + y) % 5 === 0 ? HULL2 : HULL));
  c.cone(m, m, 0, 0, 7.5, 7.5, DARK);
  c.cone(m, m, 21, 22, 7.5, 5, GOLD);
  for (let z = 3; z <= 18; z += 5)
    for (let a = 0; a < 16; a++) {
      const ang = (a / 16) * Math.PI * 2;
      c.set(m + Math.cos(ang) * 9.6, m + Math.sin(ang) * 9.6, z, WIN);
    }
  // Habitat ring (torus).
  for (let z = 6; z <= 17; z++)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const rho = Math.hypot(x - m, y - m);
        const q = ((rho - 34) / 4.2) ** 2 + ((z - 11.5) / 3.4) ** 2;
        if (q > 1) continue;
        const ang = Math.atan2(y - m, x - m);
        let col = z >= 13 ? HULL : z <= 9 ? GRAY : HULL2;
        if (rho > 36.6 && (z === 11 || z === 12) && Math.floor(ang * 18) % 3 !== 0) col = WIN;
        if (Math.floor(((ang + Math.PI) * 6) / Math.PI) % 2 === 0 && z === 14) col = GOLD;
        c.set(x, y, z, col);
      }
  // Spokes.
  for (let t = 9; t <= 31; t++) {
    const col = t % 4 === 0 ? DARK : GRAY;
    c.box(m + t - 0.5, m - 1, 10, m + t + 0.5, m + 1, 13, col);
    c.box(m - t - 0.5, m - 1, 10, m - t + 0.5, m + 1, 13, col);
    c.box(m - 1, m + t - 0.5, 10, m + 1, m + t + 0.5, 13, col);
    c.box(m - 1, m - t - 0.5, 10, m + 1, m - t + 0.5, 13, col);
  }
  // Docking arms on the diagonals, ending in landing lights.
  for (let d = 0; d < 4; d++) {
    const ang = Math.PI / 4 + (d * Math.PI) / 2;
    const cx = Math.cos(ang), cy = Math.sin(ang);
    for (let r = 37; r <= 43; r += 0.5) {
      const x = m + cx * r, y = m + cy * r;
      c.set(x, y, 11, DARK);
      c.set(x, y, 12, GRAY);
      c.set(x + cy, y - cx, 11, DARK);
    }
    c.set(m + cx * 43.2, m + cy * 43.2, 13, d % 2 ? GREEN : RED);
  }
  // Solar arrays on masts above the ring plane.
  for (const side of [-1, 1]) {
    for (let t = 9; t <= 30; t++) c.set(m + side * t, m, 18, GRAY);
    for (let x = 12; x <= 30; x++)
      for (let y = -7; y <= 7; y++) {
        const edge = x === 12 || x === 30 || Math.abs(y) === 7;
        c.set(m + side * x, m + y, 19, edge ? GOLD : x % 3 === 0 || y % 3 === 0 ? SOLAR2 : SOLAR);
      }
  }
  // Antenna + beacon.
  c.box(m, m, 23, m, m, 25, GRAY);
  c.set(m, m, 25, LIGHTY);
  return new StackModel('station', c, {
    colors: [0xece8dc, 0xc6bea9, 0x8d919c, 0x4a4e5a, 0xf2c14e, 0x2f56a4, 0x1c3474, 0x8fe0ff, 0xffe08a, 0xff4a4a, 0x4aff7a],
    emissive: [WIN, LIGHTY, RED, GREEN],
    pivot: [S / 2, S / 2, 11.5],
  });
}

/** Sunbreaker Den: a pirate hideout bolted onto a hollowed asteroid. */
function buildDen(): StackModel {
  const S = 64, Hh = 40;
  const c = new StackCanvas(S, S, Hh);
  const n = new Noise3D(808);
  const m = (S - 1) / 2, mz = 16;
  const R0 = 0, R1 = 1, R2 = 2, R3 = 3, METAL = 4, METAL_D = 5, RUST = 6, RED = 7, YEL = 8, BLK = 9, GLOW = 10;
  for (let z = 0; z < 33; z++)
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const dx = x - m, dy = (y - m) * 1.15, dz = (z - mz) * 1.3;
        const d = Math.hypot(dx, dy, dz);
        const inv = d > 1e-6 ? 1 / d : 0;
        if (d > 19 * (1 + 0.3 * n.fbm(dx * inv * 1.5, dy * inv * 1.5, dz * inv * 1.5, 3))) continue;
        const v = n.fbm(x * 0.25, y * 0.25, z * 0.25, 2);
        c.set(x, y, z, v < -0.2 ? R0 : v < 0.1 ? R1 : v < 0.35 ? R2 : R3);
      }
  // Bolted-on habitat modules.
  c.box(m + 12, m - 6, 12, m + 22, m + 4, 19, METAL);
  c.box(m + 13, m - 5, 20, m + 21, m + 3, 20, RUST);
  c.box(m - 24, m - 3, 9, m - 14, m + 9, 15, METAL_D);
  c.box(m - 8, m + 14, 18, m + 6, m + 24, 24, METAL);
  for (let x = m - 7; x <= m + 5; x += 3) c.set(x, m + 24, 21, GLOW);
  for (let y = m - 5; y <= m + 3; y += 2) c.set(m + 22, y, 16, GLOW);
  // Hazard-striped landing pad.
  for (let y = m - 26; y <= m - 14; y++)
    for (let x = m - 8; x <= m + 8; x++) {
      const edge = Math.abs(x - m) > 7.5 || Math.abs(y - (m - 26)) < 0.5 || Math.abs(y - (m - 14)) < 0.5;
      c.set(x, y, 14, edge ? (Math.floor((x + y) / 2) % 2 ? YEL : BLK) : METAL_D);
    }
  // Spire + antennas with red lights.
  c.cone(m - 2, m - 2, 30, 38, 2.4, 0.6, METAL_D);
  c.set(m - 2, m - 2, 39, RED);
  for (const [ax, ay, h] of [[m + 10, m + 8, 9], [m - 12, m + 6, 7], [m + 4, m - 10, 6]]) {
    for (let z = 28; z < 28 + h; z++) c.set(ax, ay, z, METAL);
    c.set(ax, ay, 28 + h, RED);
  }
  return new StackModel('den', c, {
    colors: [0x3a2e2a, 0x564640, 0x6e5a50, 0x86705f, 0x5f6370, 0x363944, 0x8a4a2c, 0xff3a2a, 0xf3c34a, 0x23232b, 0xff8a3a],
    emissive: [RED, GLOW],
    pivot: [S / 2, S / 2, mz],
  });
}

export function buildModels(): Models {
  const rocks: RockModel[][] = [[], [], []];
  const radii = [6.5, 11, 17];
  const kinds = [ROCK_ROCK, ROCK_IRON, ROCK_ROCK, ROCK_ICE, ROCK_IRON, ROCK_CRYSTAL];
  let seed = 1000;
  for (let s = 0; s < 3; s++) {
    const count = s === 2 ? 4 : 6;
    for (let v = 0; v < count; v++) rocks[s].push(buildAsteroid(seed++, radii[s] * (0.9 + (v % 3) * 0.08), kinds[v % kinds.length]));
  }
  return {
    player: buildLancer(),
    corsair: buildCorsair(),
    marauder: buildMarauder(),
    missile: buildMissile(),
    crate: buildCrate(),
    ore: buildOre(),
    station: buildStation(),
    den: buildDen(),
    rocks,
  };
}


/**
 * Razzmatazz Lite: boot, input, fixed-step simulation and the frame pipeline.
 *
 * Frame pipeline (all software, into one low-res framebuffer, no 3D engine):
 *   sprite stacks (starbases, jump gate, asteroids, ships, pickups)
 *   -> ray-traced planets -> stacked nebula gas -> space dust
 *   -> ink outlines -> particles + laser beams
 *   -> nebula skybox + starfield + sun into whatever is still empty
 *   -> HUD, story comms, dock menu, jump FX -> putImageData, scaled up by an
 *   integer factor with nearest-neighbour CSS scaling so every pixel stays crisp.
 *
 * Each sector has its own sky, sun, planets, nebula gas and minimap; those render
 * resources are built the first time the sector is visited (during the jump's
 * white-out) and kept.
 */
import { FrameBuffer } from './render/framebuffer';
import { Camera, type Ray } from './render/camera';
import { StackRenderer, stackStats, type StackInstance } from './render/stack';
import { Backdrop, SpaceDust } from './render/backdrop';
import { PlanetRenderer } from './render/planets';
import { NebulaGas } from './render/nebula';
import { outlinePass } from './render/post';
import { drawBeam, projectPoint } from './render/particles';
import { drawWarp } from './render/warp';
import { Sector, SECTOR, SECTORS, NEBULA_PALETTES, NEB_W, type PlanetKind } from './world/sector';
import { buildModels } from './game/models';
import { ROLE_MERCHANT, ROLE_PATROL, World } from './game/world';
import { CameraRig, VIEW_NAMES, VIEW_THIRD } from './game/cameraRig';
import { CLASSES, RACES } from './game/races';
import { loadVoxelModels } from './game/shipModels';
import { Input } from './core/input';
import { drawHud, type HudState } from './ui/hud';
import {
  DockMenu, drawComms, drawJumpCharge, drawJumpMenu, drawObjective, drawPrompt, drawSectorTitle, drawTarget,
} from './ui/menus';
import { PAL, hex, mix } from './render/color';
import { lerp } from './core/math';

const canvas = document.getElementById('screen') as HTMLCanvasElement;
const ctx = canvas.getContext('2d', { alpha: false })!;
const fb = new FrameBuffer();
const cam = new Camera();
let pixelScale = 4;

let sizeKey = '';
function resize(): void {
  const dpr = window.devicePixelRatio || 1;
  const key = `${window.innerWidth}x${window.innerHeight}@${dpr}`;
  if (key === sizeKey && fb.width > 0) return;
  sizeKey = key;
  const devW = Math.max(64, Math.round(window.innerWidth * dpr)), devH = Math.max(64, Math.round(window.innerHeight * dpr));
  // Integer upscale targeting ~270 rows of game pixels.
  pixelScale = Math.max(2, Math.round(devH / 270));
  const W = Math.ceil(devW / pixelScale), H = Math.ceil(devH / pixelScale);
  canvas.width = W;
  canvas.height = H;
  canvas.style.width = `${(W * pixelScale) / dpr}px`;
  canvas.style.height = `${(H * pixelScale) / dpr}px`;
  fb.resize(W, H);
}

const PLANET_MAP_COLOR: Record<PlanetKind, number> = {
  gas: 0xc8925a, ocean: 0x3a8cc0, lava: 0xb03a24, ice: 0xd8eef6, rock: 0x8e877e,
  desert: 0xd8a860, toxic: 0x9ad040, crystal: 0xb0a0ff, industrial: 0x8a8a96, inhabited: 0x4aa070, blackhole: 0xff9a40,
};

function buildMinimap(sector: Sector, size: number): Uint32Array {
  const img = new Uint32Array(size * size);
  const voidC = hex(0x070914);
  const pal = NEBULA_PALETTES.map((p) => hex(p[2]));
  const step = NEB_W / size;
  for (let py = 0; py < size; py++)
    for (let px = 0; px < size; px++) {
      const u = Math.floor((px + 0.5) * step), v = Math.floor((size - 1 - py + 0.5) * step);
      const d = sector.nebDensity[v * NEB_W + u];
      img[py * size + px] = d > 20 ? mix(voidC, pal[sector.nebPal[v * NEB_W + u]], Math.min(1, d / 200)) : voidC;
    }
  const mm = size / SECTOR;
  for (const p of sector.planets) {
    const cx = p.x * mm, cy = size - p.y * mm, r = Math.max(1.5, p.r * mm);
    const c = hex(PLANET_MAP_COLOR[p.kind]);
    // A black hole is a dark disc inside its accretion glow; planets are dithered discs.
    const dark = p.kind === 'blackhole' ? hex(0x000000) : mix(c, voidC, 0.55);
    for (let y = Math.floor(cy - r); y <= cy + r; y++)
      for (let x = Math.floor(cx - r); x <= cx + r; x++) {
        if (x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r) img[y * size + x] = d > r - 1 || (p.kind !== 'blackhole' && (x + y) % 2) ? c : dark;
      }
  }
  return img;
}

/** Render resources that belong to one sector. */
interface SectorGfx {
  backdrop: Backdrop;
  planets: PlanetRenderer;
  nebula: NebulaGas;
  minimap: Uint32Array;
}

async function boot(): Promise<void> {
  resize();
  const bootEl = document.getElementById('boot');
  const t0 = performance.now();

  // The original game's ships, stations and jump gate, voxelized into sprite stacks (tools/voxelize.mjs).
  const ids = new Set<string>();
  for (const r of RACES) for (const c of CLASSES) ids.add(`${r.key}_${c.key}`);
  for (const def of SECTORS) for (const st of def.stations) if (st.model !== 'den') ids.add(st.model);
  ids.add('jump_gate');
  await loadVoxelModels([...ids], (done, total) => {
    if (bootEl) bootEl.textContent = `RAZZMATAZZ LITE\nLOADING FLEET ${done}/${total}`;
  });
  if (bootEl) bootEl.textContent = 'RAZZMATAZZ LITE\nGENERATING SECTOR...';
  await new Promise((r) => setTimeout(r, 30));

  const models = buildModels();
  const stacks = new StackRenderer(fb, cam);
  const world = new World(models, stacks);
  const MINI = 72;
  const gfxCache = new Map<number, SectorGfx>();
  function sectorGfx(i: number): SectorGfx {
    let g = gfxCache.get(i);
    if (!g) {
      const def = SECTORS[i];
      const sector = world.sectorAt(i);
      g = {
        backdrop: new Backdrop(def.sky.seed, def.sun, def.sky.hues),
        planets: new PlanetRenderer(def.planets, def.sun.travel),
        nebula: new NebulaGas(sector),
        minimap: buildMinimap(sector, MINI),
      };
      gfxCache.set(i, g);
    }
    return g;
  }
  sectorGfx(world.sectorIndex);
  const dust = new SpaceDust(77);
  const rig = new CameraRig(world.player);
  const input = new Input(canvas);
  const menu = new DockMenu();
  const bootMs = performance.now() - t0;

  bootEl?.remove();
  canvas.focus();
  window.addEventListener('resize', resize);

  let showHelp = false, outlines = true, debug = false, paused = false;
  let last = performance.now(), fpsSmooth = 60, msSmooth = 16;
  let shownSector = world.sectorIndex, titleLeft = 0;
  const ray: Ray = { ox: 0, oy: 0, oz: 0, dx: 0, dy: 0, dz: 0 };
  const proj = { sx: 0, sy: 0, zc: 0, scale: 0 };
  const instances: StackInstance[] = [];
  const blipColor = {
    merchant: hex(0xc8ccd8), patrol: hex(0x5aa0ff), pirate: hex(0xff4a4a), loot: hex(0x6ff3ff), rock: hex(0x4c4a52), objective: hex(0xf2d36b),
    gate: hex(0xe0a8ff), gateDim: hex(0x8a5ab0),
  };

  // Expose for debugging from the console.
  (window as unknown as Record<string, unknown>).razz = { world, rig, cam, fb, menu, gfx: gfxCache };

  function tick(now: number): void {
    const dtRaw = Math.min(0.05, (now - last) / 1000);
    last = now;
    const tFrame = performance.now();
    resize(); // cheap no-op unless the window (or its DPR) changed
    const p = world.player;
    const jump = world.jump;

    // ---- input ---------------------------------------------------------------------------
    if (world.docked) {
      if (menu.handle(input, world, world.docked)) world.undock();
    } else if (jump.menu) {
      // Route menu at a hub gate.
      const links = world.gate.links;
      if (input.pressed('KeyW') || input.pressed('ArrowUp')) jump.sel = (jump.sel + links.length - 1) % links.length;
      if (input.pressed('KeyS') || input.pressed('ArrowDown')) jump.sel = (jump.sel + 1) % links.length;
      for (let i = 0; i < links.length && i < 9; i++) if (input.pressed(`Digit${i + 1}`)) jump.sel = i;
      if (input.pressed('Enter') || input.pressed('Space')) world.startJump(links[jump.sel]);
      else if (input.pressed('Escape') || input.pressed('Backspace')) jump.menu = false;
    } else {
      if (input.pressed('Digit1')) rig.setMode(0);
      if (input.pressed('Digit2')) rig.setMode(1);
      if (input.pressed('Digit3')) rig.setMode(2);
      if (input.pressed('KeyC') || input.pressed('KeyV')) rig.cycle();
      if (input.pressed('KeyQ')) rig.rotate(-1);
      if (input.pressed('KeyE')) rig.rotate(1);
      if (input.pressed('Enter')) {
        if (world.story.talking) world.story.advance();
        else if (world.gatePrompt) world.requestJump();
        else if (world.dockPrompt && p.alive) {
          const st = world.dockPrompt;
          world.dock(st);
          menu.open(world, st);
        }
      }
      if (input.pressed('Escape')) paused = !paused;
    }
    if (input.pressed('KeyH')) showHelp = !showHelp;
    if (input.pressed('KeyO')) outlines = !outlines;
    if (input.pressed('F3')) debug = !debug;
    if (input.pressed('KeyP')) paused = !paused;
    if (input.wheel !== 0) rig.zoomBy(Math.exp(-input.wheel * 0.0012));

    const dpr = window.devicePixelRatio || 1;
    const mouseOn = input.mouseInside;
    const mx = mouseOn ? (input.mouseX * dpr) / pixelScale : -100;
    const my = mouseOn ? (input.mouseY * dpr) / pixelScale : -100;

    // Aim: cast the cursor ray onto the flight plane (one function for HUD + weapons).
    // Without a cursor over the game, guns fire straight ahead.
    cam.rayAt(mx, my, ray);
    let aimX = 0, aimY = 0, aimValid = false;
    if (mouseOn && Math.abs(ray.dz) > 1e-6) {
      const t = (p.z - ray.oz) / ray.dz;
      if (1 + cam.k * t > cam.nearW) {
        aimX = ray.ox + ray.dx * t;
        aimY = ray.oy + ray.dy * t;
        aimValid = Math.hypot(aimX - p.x, aimY - p.y) < 1400;
      }
    }

    const dt = paused ? 0 : dtRaw;
    if (!paused) {
      const flying = !world.docked && !jump.menu;
      const steer = flying ? (input.down('KeyD') || input.down('ArrowRight') ? 1 : 0) - (input.down('KeyA') || input.down('ArrowLeft') ? 1 : 0) : 0;
      const thrust = flying ? (input.down('KeyW') || input.down('ArrowUp') ? 1 : 0) - (input.down('KeyS') || input.down('ArrowDown') ? 0.6 : 0) : 0;
      const fire = flying && (input.mouseDown(0) || input.down('Space'));
      const missile = flying && (input.mousePressed(2) || input.pressed('KeyF'));
      world.control(steer, thrust, input.down('ShiftLeft') || input.down('ShiftRight'), fire, missile, aimX, aimY, aimValid);
      // Build the destination's sky and planets while the screen is white (one-off per sector).
      if (jump.phase === 2 && jump.t > 0.48) sectorGfx(jump.dest);
      const steps = Math.max(1, Math.ceil(dt / (1 / 120)));
      for (let i = 0; i < steps; i++) world.update(dt / steps);
    }
    const gfx = sectorGfx(world.sectorIndex);
    if (!paused) gfx.planets.update(dt);
    if (world.sectorIndex !== shownSector) {
      shownSector = world.sectorIndex;
      titleLeft = 3.2;
    }
    titleLeft = Math.max(0, titleLeft - dtRaw);

    // ---- camera --------------------------------------------------------------------------
    const params = rig.update(dtRaw, world.player);
    cam.set(params);
    cam.update(fb.width, fb.height);
    const thirdWeight = rig.weight[VIEW_THIRD];

    // ---- render --------------------------------------------------------------------------
    fb.beginFrame();
    stackStats.instances = 0;
    stackStats.splats = 0;
    gfx.backdrop.begin(cam);

    instances.length = 0;
    for (const st of world.stations) instances.push(st.inst);
    instances.push(world.gate.inst);
    for (const r of world.rocks) instances.push(r.inst);
    for (const s of world.ships) if (s.alive) instances.push(s.inst);
    for (const c of world.pickups) instances.push(c.inst);
    for (const b of world.bolts) if (b.missile) instances.push(b.missile);
    const maxDepth = lerp(4000, 1700, thirdWeight);
    for (const inst of instances) {
      const zc = (inst.x - cam.tx) * cam.fx + (inst.y - cam.ty) * cam.fy + (inst.z - cam.tz) * cam.fz;
      if (zc > maxDepth) continue;
      if (stacks.visible(inst)) stacks.draw(inst);
    }

    gfx.planets.draw(fb, cam);
    // Keep a clear window in the gas around the player's ship.
    const pl = world.player;
    let hx = fb.width / 2, hy = fb.height / 2;
    if (pl.alive && projectPoint(cam, pl.x, pl.y, pl.z, proj)) { hx = proj.sx; hy = proj.sy; }
    gfx.nebula.draw(fb, cam, lerp(0.62, 0.7, thirdWeight), lerp(50, 44, thirdWeight) * Math.max(1, pl.length / 46) ** 0.5, hx, hy);
    dust.draw(fb, cam);
    if (outlines) outlinePass(fb, cam);

    world.particles.draw(fb, cam);
    for (const b of world.bolts) {
      if (b.missile) continue;
      const l = 0.028;
      drawBeam(fb, cam, b.x, b.y, b.z, b.x - b.vx * l, b.y - b.vy * l, b.z - b.vz * l, b.core, b.glow, true);
    }

    gfx.backdrop.drawSky(fb, cam);
    gfx.backdrop.drawStars(fb, cam, performance.now() / 1000);
    const t = performance.now() / 1000;
    drawWarp(fb, jump.phase, jump.t, hx, hy, t);

    // ---- HUD -----------------------------------------------------------------------------
    let lockX = 0, lockY = 0, locked = false;
    if (world.lock && world.lock.alive && projectPoint(cam, world.lock.x, world.lock.y, world.lock.z, proj)) {
      lockX = proj.sx; lockY = proj.sy; locked = true;
    }
    const mm = MINI / SECTOR;
    const frustum: number[] = [];
    for (const [sx, sy] of [[0, 0], [fb.width, 0], [fb.width, fb.height], [0, fb.height]]) {
      cam.rayAt(sx, sy, ray);
      let tr = Math.abs(ray.dz) > 1e-9 ? -ray.oz / ray.dz : maxDepth;
      if (!(tr > (cam.k > 0 ? (cam.nearW - 1) / cam.k : -1e9)) || tr > 900) tr = 900;
      frustum.push((ray.ox + ray.dx * tr) * mm, MINI - (ray.oy + ray.dy * tr) * mm);
    }
    const blips: { x: number; y: number; color: number }[] = [];
    for (const r of world.rocks) if (r.size === 2) blips.push({ x: r.x * mm, y: MINI - r.y * mm, color: blipColor.rock });
    for (const st of world.stations) {
      const c = st.lawful ? hex(RACES[st.def.race].color) : blipColor.pirate;
      for (const [ox, oy] of [[-1, -1], [0, -1], [-1, 0], [0, 0]]) blips.push({ x: st.x * mm + ox, y: MINI - st.y * mm + oy, color: c });
    }
    // The gate: a small pulsing ring.
    const gx = Math.floor(world.gate.x * mm), gy = Math.floor(MINI - world.gate.y * mm);
    const gc = Math.floor(t * 2) % 2 ? blipColor.gate : blipColor.gateDim;
    for (const [ox, oy] of [[0, -1], [-1, 0], [1, 0], [0, 1]]) blips.push({ x: gx + ox, y: gy + oy, color: gc });
    for (const s of world.ships) {
      if (s === world.player || !s.alive) continue;
      const c = s.role === ROLE_MERCHANT ? blipColor.merchant : s.role === ROLE_PATROL ? blipColor.patrol : blipColor.pirate;
      blips.push({ x: s.x * mm, y: MINI - s.y * mm, color: c });
    }
    for (const c of world.pickups) blips.push({ x: c.x * mm, y: MINI - c.y * mm, color: blipColor.loot });
    const obj = world.objectivePos();
    if (obj && Math.floor(performance.now() / 300) % 2 === 0) blips.push({ x: obj.x * mm - 0.5, y: MINI - obj.y * mm - 0.5, color: blipColor.objective });

    const hud: HudState = {
      viewIndex: rig.mode,
      viewNames: VIEW_NAMES,
      transition: rig.progress,
      hull: Math.max(0, p.hull), hullMax: p.hullMax,
      shield: p.shield, shieldMax: p.shieldMax,
      boost: p.boost,
      credits: world.credits, kills: world.kills, wave: world.wave,
      speed: p.speed,
      shipLabel: p.label,
      hold: `${world.cargoUsed()}/${p.def.cargo}`,
      messages: world.messages,
      docked: false,
      jammed: world.jammed && p.alive,
      sector: world.sector.name,
      threat: world.sector.def.threat,
      dead: !p.alive, respawnIn: world.deadTimer,
      showHelp,
      time: t,
      mouseX: world.docked ? -100 : mx, mouseY: world.docked ? -100 : my,
      locked, lockX, lockY,
      minimap: { img: gfx.minimap, size: MINI, px: p.x * mm, py: MINI - p.y * mm, heading: p.heading, blips, frustum },
      debug: debug
        ? [
            `FPS ${fpsSmooth.toFixed(0)}  CPU ${msSmooth.toFixed(1)}MS  ${fb.width}X${fb.height} X${pixelScale}`,
            `STACKS ${stackStats.instances}  SPLATS ${stackStats.splats}  PLANET PX ${gfx.planets.stats}`,
            `SHIPS ${world.ships.length}  PARTICLES ${world.particles.count}  ROCKS ${world.rocks.length}  BOOT ${bootMs.toFixed(0)}MS`,
            `YAW ${(params.yaw * 57.3).toFixed(0)} PITCH ${(params.pitch * 57.3).toFixed(0)} FOV ${(params.fov * 57.3).toFixed(0)} ZOOM ${params.zoom.toFixed(2)}`,
            `SECTOR ${world.sectorIndex} ${world.sector.name}  JUMP ${jump.phase} ${jump.t.toFixed(2)}`,
          ]
        : null,
    };
    drawHud(fb, hud);
    drawTarget(fb, world);
    if (!world.docked) {
      drawObjective(fb, world, cam, t);
      drawComms(fb, world, t, dtRaw);
      drawJumpMenu(fb, world);
      drawJumpCharge(fb, world, t);
      drawSectorTitle(fb, world.sectorIndex, titleLeft);
      if (p.alive && !world.story.talking && !jump.menu && jump.phase === 0) {
        if (world.gatePrompt) {
          const links = world.gate.links;
          drawPrompt(fb, links.length > 1 ? 'ENTER - OPEN JUMP ROUTES' : `ENTER - JUMP TO ${SECTORS[links[0]].name}`, hex(0xc890ff));
        } else if (world.gateTooFast) drawPrompt(fb, 'SLOW DOWN TO JUMP', hex(0xc890ff));
        else if (world.dockPrompt) drawPrompt(fb, `ENTER - DOCK AT ${world.dockPrompt.def.name}`);
      }
    } else {
      menu.draw(fb, world, world.docked, stacks, dtRaw);
    }
    if (paused) {
      const W = fb.width, ink = hex(PAL.ink);
      for (let y = 0; y < fb.height; y += 2) for (let x = (y >> 1) & 1; x < W; x += 2) fb.color[y * W + x] = mix(fb.color[y * W + x], ink, 0.6);
    }

    ctx.putImageData(fb.image, 0, 0);
    input.endFrame();

    const ms = performance.now() - tFrame;
    msSmooth = msSmooth * 0.95 + ms * 0.05;
    if (dtRaw > 0) fpsSmooth = fpsSmooth * 0.95 + (1 / dtRaw) * 0.05;
  }

  let frozen = false;
  function loop(now: number): void {
    if (!frozen) tick(now);
    else last = now;
    requestAnimationFrame(loop);
  }
  // Debug hooks: freeze the live loop / advance n frames synchronously (works while the tab is throttled).
  (window as unknown as Record<string, unknown>).razzFreeze = (f: boolean) => { frozen = f; };
  (window as unknown as Record<string, unknown>).razzStep = (n = 1, dtMs = 16.7) => {
    for (let i = 0; i < n; i++) tick(last + dtMs);
  };
  requestAnimationFrame(loop);
}

void boot();

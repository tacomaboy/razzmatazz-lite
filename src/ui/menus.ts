/**
 * Station dock menu (quartermaster on the comms screen, market, shipyard with a
 * turntable preview, contracts, standing), the story comms channel with animated
 * portraits, the jump-gate route menu and sector title card, the objective
 * tracker with its waypoint, and small prompts. All drawn into the framebuffer
 * with the 3x5 pixel font and driven by the keyboard.
 */
import type { FrameBuffer } from '../render/framebuffer';
import { Camera } from '../render/camera';
import { StackRenderer, makeInstance } from '../render/stack';
import { hex, PAL } from '../render/color';
import { drawText, drawTextScaled, textWidth, fillRect, shadeRect } from './font';
import type { Input } from '../core/input';
import type { Station, World } from '../game/world';
import { GOODS, STATION_TYPE_NAMES } from '../game/economy';
import { CLASSES, RACES, modelId } from '../game/races';
import { voxelModel } from '../game/shipModels';
import { BEATS, CONTACTS } from '../game/story';
import { SECTORS } from '../world/sector';
import { CONTACT_LOOKS, Portrait, PH, PW, RACE_LOOKS } from './portraits';
import { TRADER_VOICES, pickLine } from './traderLines';

const INK = hex(PAL.ink), GOLD = hex(PAL.gold), WHITE = hex(PAL.white), CYAN = hex(PAL.cyan), ALERT = hex(PAL.alert), PANEL = hex(PAL.panel);
const DIM = hex(0x6b7288), SEL = hex(0x2a3150), GREEN = hex(0x8fe08a);
const TABS = ['MARKET', 'SHIPYARD', 'CONTRACTS', 'INFO'];
const THREAT_COLORS = [0x8fe08a, 0xc8e070, 0xf2d36b, 0xff9a4a, 0xff5d5d];
const GATE = hex(0xc890ff);

/** Story contacts' portraits, built on first use. */
const contactPortraits = new Map<string, Portrait>();
function contactPortrait(key: string): Portrait {
  let p = contactPortraits.get(key);
  if (!p) {
    p = new Portrait(CONTACT_LOOKS[key] ?? CONTACT_LOOKS.mara);
    contactPortraits.set(key, p);
  }
  return p;
}

function text(fb: FrameBuffer, t: string, x: number, y: number, c: number): void {
  drawText(fb, t, x, y, c, INK);
}

function border(fb: FrameBuffer, x: number, y: number, w: number, h: number, c: number): void {
  fillRect(fb, x, y, w, 1, c);
  fillRect(fb, x, y + h - 1, w, 1, c);
  fillRect(fb, x, y, 1, h, c);
  fillRect(fb, x + w - 1, y, 1, h, c);
}

/** Word-wrap to a pixel width (4 px per glyph). */
export function wrap(t: string, width: number): string[] {
  const max = Math.max(8, Math.floor((width + 1) / 4));
  const out: string[] = [];
  let line = '';
  for (const w of t.split(' ')) {
    if ((line ? line.length + 1 : 0) + w.length > max) {
      if (line) out.push(line);
      line = w;
    } else line = line ? `${line} ${w}` : w;
  }
  if (line) out.push(line);
  return out;
}

export function standingWord(v: number): string {
  return v <= -50 ? 'HOSTILE' : v < -15 ? 'UNFRIENDLY' : v < 15 ? 'NEUTRAL' : v < 50 ? 'FRIENDLY' : 'ALLIED';
}

export class DockMenu {
  tab = 0;
  sel = 0;
  yardRace = 0;
  msg = '';
  msgT = 0;
  private spin = 0;
  private clock = 0;
  private previewCam = new Camera();
  /** The station quartermaster (one portrait per race) and what they are saying. */
  private traders = new Map<number, Portrait>();
  private say = '';
  private sayChars = 0;
  private quip = 0;

  open(world: World, st: Station): void {
    this.tab = 0;
    this.sel = 0;
    this.yardRace = 0;
    this.msg = '';
    const v = TRADER_VOICES[st.def.race];
    const standing = world.standing[st.def.race];
    this.quip = Math.floor(world.time * 7) + st.index * 3;
    this.speak(pickLine(standing >= 15 ? v.friend : standing < -15 ? v.cold : v.greet, this.quip));
  }

  private speak(line: string): void {
    this.say = line;
    this.sayChars = 0;
  }

  /** The quartermaster reacts to a deal going through (or not). */
  private react(race: number, ok: boolean): void {
    const v = TRADER_VOICES[race];
    this.speak(pickLine(ok ? v.deal : v.refuse, ++this.quip));
  }

  private trader(race: number): Portrait {
    let p = this.traders.get(race);
    if (!p) {
      p = new Portrait(RACE_LOOKS[race]);
      this.traders.set(race, p);
    }
    return p;
  }

  private flash(m: string): void {
    if (!m) return;
    this.msg = m;
    this.msgT = 3;
  }

  /** Returns true when the player undocks. */
  handle(input: Input, world: World, st: Station): boolean {
    if (input.pressed('Escape') || input.pressed('Backspace')) return true;
    if (input.pressed('KeyQ')) { this.tab = (this.tab + TABS.length - 1) % TABS.length; this.sel = 0; }
    if (input.pressed('KeyE') || input.pressed('Tab')) { this.tab = (this.tab + 1) % TABS.length; this.sel = 0; }
    for (let i = 0; i < 4; i++) if (input.pressed(`Digit${i + 1}`)) { this.tab = i; this.sel = 0; }
    const up = input.pressed('KeyW') || input.pressed('ArrowUp');
    const down = input.pressed('KeyS') || input.pressed('ArrowDown');
    const left = input.pressed('KeyA') || input.pressed('ArrowLeft');
    const right = input.pressed('KeyD') || input.pressed('ArrowRight');
    const enter = input.pressed('Enter') || input.pressed('Space');
    const many = input.down('ShiftLeft') || input.down('ShiftRight') ? 10 : 1;
    const rows = this.tab === 0 ? GOODS.length : this.tab === 1 ? CLASSES.length : this.tab === 2 ? st.missions.length : 0;
    if (rows > 0) {
      if (up) this.sel = (this.sel + rows - 1) % rows;
      if (down) this.sel = (this.sel + 1) % rows;
      if (this.sel >= rows) this.sel = rows - 1;
    }
    const credits = world.credits, active = world.missions.length;
    let acted = false;
    if (this.tab === 0) {
      if (right || enter) { this.flash(world.buy(this.sel, many)); acted = true; }
      if (left) { this.flash(world.sell(this.sel, many)); acted = true; }
    } else if (this.tab === 1 && st.def.yard.length) {
      if (left) this.yardRace = (this.yardRace + st.def.yard.length - 1) % st.def.yard.length;
      if (right) this.yardRace = (this.yardRace + 1) % st.def.yard.length;
      if (enter) { this.flash(world.buyShip(st.def.yard[this.yardRace % st.def.yard.length], this.sel)); acted = true; }
    } else if (this.tab === 2 && enter) {
      this.flash(world.acceptMission(st, this.sel));
      acted = true;
    }
    if (acted) this.react(st.def.race, world.credits !== credits || world.missions.length !== active);
    return false;
  }

  draw(fb: FrameBuffer, world: World, st: Station, stacks: StackRenderer, dt: number): void {
    this.spin += dt * 0.7;
    this.clock += dt;
    this.msgT = Math.max(0, this.msgT - dt);
    this.sayChars = Math.min(this.say.length, this.sayChars + dt * 42);
    const W = fb.width, H = fb.height;
    const pw = Math.min(W - 12, 330), ph = Math.min(H - 34, 202);
    const px = Math.floor((W - pw) / 2), py = Math.floor((H - ph) / 2) + 6;
    fillRect(fb, px, py, pw, ph, hex(0x0f111c));
    shadeRect(fb, px + 2, py + 2, pw - 4, 35, PANEL);
    border(fb, px, py, pw, ph, GOLD);
    const race = RACES[st.def.race];
    const standing = Math.round(world.standing[st.def.race]);
    // The quartermaster, live on the station comms screen.
    this.trader(st.def.race).draw(fb, px + 4, py + 4, hex(race.color), dt, this.clock, this.say, this.sayChars);
    const lx = px + PW + 10;
    text(fb, st.def.name, lx, py + 5, GOLD);
    const sub = `${race.name} ${STATION_TYPE_NAMES[st.def.type]}`;
    text(fb, sub, px + pw - 6 - textWidth(sub), py + 5, hex(race.color));
    text(fb, `STANDING ${standing >= 0 ? '+' : ''}${standing} ${standingWord(standing)}`, lx, py + 13, DIM);
    const hold = `CR ${world.credits}  HOLD ${world.cargoUsed()}/${world.player.def.cargo}`;
    text(fb, hold, px + pw - 6 - textWidth(hold), py + 13, WHITE);
    const said = this.say.slice(0, Math.floor(this.sayChars));
    if (said) text(fb, `"${said}${said.length < this.say.length ? '' : '"'}`, lx, py + 21, hex(0xe8dcc0));
    // Tabs.
    let tx = lx + 2;
    for (let i = 0; i < TABS.length; i++) {
      const w = textWidth(TABS[i]) + 6;
      if (i === this.tab) fillRect(fb, tx - 2, py + 28, w, 9, SEL);
      drawText(fb, `${TABS[i]}`, tx + 1, py + 30, i === this.tab ? WHITE : DIM);
      tx += w + 4;
    }
    text(fb, 'Q/E', px + pw - 18, py + 30, DIM);
    fillRect(fb, px + 4, py + 38, pw - 8, 1, DIM);
    const cy = py + 42;
    if (this.tab === 0) this.drawMarket(fb, world, st, px, cy, pw);
    else if (this.tab === 1) this.drawYard(fb, world, st, px, cy, pw, ph, stacks);
    else if (this.tab === 2) this.drawContracts(fb, world, st, px, cy, pw);
    else this.drawInfo(fb, world, st, px, cy, pw);
    // Footer.
    const foot = this.tab === 0 ? 'W/S SELECT  D BUY  A SELL  SHIFT X10' : this.tab === 1 ? 'W/S HULL  A/D MAKER  ENTER BUY' : this.tab === 2 ? 'W/S SELECT  ENTER ACCEPT' : '';
    text(fb, foot, px + 6, py + ph - 9, DIM);
    text(fb, 'ESC UNDOCK', px + pw - 6 - textWidth('ESC UNDOCK'), py + ph - 9, CYAN);
    if (this.msgT > 0) text(fb, this.msg, Math.floor((W - textWidth(this.msg)) / 2), py + ph + 4, GOLD);
  }

  private drawMarket(fb: FrameBuffer, world: World, st: Station, px: number, y: number, pw: number): void {
    const s = world.standing[st.def.race];
    const cols = [px + 8, px + pw * 0.42, px + pw * 0.56, px + pw * 0.7, px + pw * 0.85];
    const head = ['GOOD', 'BUY', 'SELL', 'STOCK', 'HOLD'];
    head.forEach((h, i) => text(fb, h, Math.floor(cols[i]), y, DIM));
    for (let i = 0; i < GOODS.length; i++) {
      const ry = y + 9 + i * 9;
      if (i === this.sel) fillRect(fb, px + 5, ry - 2, pw - 10, 9, SEL);
      const c = i === this.sel ? WHITE : hex(0xb8c0d8);
      text(fb, GOODS[i], Math.floor(cols[0]), ry, i === 4 ? hex(0xff9a7a) : c);
      text(fb, `${st.market.buyPrice(i, s)}`, Math.floor(cols[1]), ry, c);
      text(fb, `${st.market.sellPrice(i, s)}`, Math.floor(cols[2]), ry, c);
      text(fb, `${st.market.stock[i]}`, Math.floor(cols[3]), ry, c);
      text(fb, `${world.cargo[i]}`, Math.floor(cols[4]), ry, world.cargo[i] ? GOLD : DIM);
    }
    text(fb, 'BUY LOW AT THE SOURCE, SELL WHERE IT IS SCARCE.', px + 8, y + 9 + GOODS.length * 9 + 4, DIM);
  }

  private drawYard(fb: FrameBuffer, world: World, st: Station, px: number, y: number, pw: number, ph: number, stacks: StackRenderer): void {
    if (!st.def.yard.length) {
      text(fb, 'NO SHIPYARD AT THIS STATION.', px + 8, y + 4, DIM);
      const yards = world.stations.filter((s) => s.def.yard.length).map((s) => s.def.name);
      const hint = yards.length ? `IN ${world.sector.name}, TRY ${yards.join(', ')}.` : `NO SHIPYARDS IN ${world.sector.name}.`;
      wrap(hint, pw - 16).forEach((l, i) => text(fb, l, px + 8, y + 14 + i * 8, DIM));
      return;
    }
    const race = st.def.yard[this.yardRace % st.def.yard.length];
    const rname = `< ${RACES[race].name} HULLS >`;
    text(fb, rname, px + 8, y, hex(RACES[race].color));
    const listW = Math.floor(pw * 0.52);
    for (let i = 0; i < CLASSES.length; i++) {
      const c = CLASSES[i];
      const ry = y + 9 + i * 8;
      if (i === this.sel) fillRect(fb, px + 5, ry - 2, listW, 8, SEL);
      const owned = world.player.race === race && world.player.cls === i;
      const cost = c.price - world.tradeIn();
      const col = owned ? GREEN : cost > world.credits ? DIM : i === this.sel ? WHITE : hex(0xb8c0d8);
      text(fb, c.name, px + 8, ry, col);
      const pr = owned ? 'OWNED' : `${c.price}`;
      text(fb, pr, px + listW - textWidth(pr), ry, col);
    }
    // Turntable preview + stats of the selected hull.
    const c = CLASSES[this.sel];
    const bx = px + listW + 10, bw = pw - listW - 16, by = y, bh = Math.min(ph - 70, 84);
    fillRect(fb, bx, by, bw, bh, hex(0x0b0d18));
    border(fb, bx, by, bw, bh, DIM);
    const model = voxelModel(modelId(race, this.sel));
    if (model) {
      const cam = this.previewCam;
      cam.set({ tx: 0, ty: 0, tz: 0, yaw: this.spin, pitch: 0.55, fov: 0, zoom: (Math.min(bw, bh) * 0.85) / Math.max(20, model.radius * 2) });
      cam.update(fb.width, fb.height);
      cam.cx = bx + bw / 2;
      cam.cy = by + bh / 2;
      // Clear depth inside the box so the hull draws on top of the menu.
      for (let yy = by + 1; yy < by + bh - 1; yy++) fb.depth.fill(Infinity, yy * fb.width + bx + 1, yy * fb.width + bx + bw - 1);
      const inst = makeInstance(model, 65000);
      inst.z = 0;
      const saved = stacks.camera;
      stacks.camera = cam;
      stacks.draw(inst);
      stacks.camera = saved;
    }
    let sy = by + bh + 4;
    const stat = (k: string, v: string) => { text(fb, k, bx, sy, DIM); text(fb, v, bx + bw - textWidth(v), sy, WHITE); sy += 7; };
    stat('HULL/SHLD', `${c.hull}/${c.shield}`);
    stat('GUNS/MSL', `${c.guns}/${c.missiles}`);
    stat('CARGO', `${c.cargo}`);
    stat('TRADE-IN', `${world.tradeIn()}`);
  }

  private drawContracts(fb: FrameBuffer, world: World, st: Station, px: number, y: number, pw: number): void {
    text(fb, 'OFFERS', px + 8, y, DIM);
    if (!st.missions.length) text(fb, 'NO OFFERS RIGHT NOW. CHECK BACK LATER.', px + 8, y + 9, DIM);
    for (let i = 0; i < st.missions.length; i++) {
      const m = st.missions[i];
      const ry = y + 9 + i * 9;
      if (i === this.sel) fillRect(fb, px + 5, ry - 2, pw - 10, 9, SEL);
      text(fb, m.title, px + 8, ry, i === this.sel ? WHITE : hex(0xb8c0d8));
      const r = `${m.reward} CR`;
      text(fb, r, px + pw - 8 - textWidth(r), ry, GOLD);
    }
    const ay = y + 9 + 3 * 9 + 6;
    text(fb, `ACTIVE ${world.missions.length}/3`, px + 8, ay, DIM);
    world.missions.forEach((m, i) => {
      const prog = m.kind === 'bounty' ? ` (${m.progress}/${m.count})` : '';
      text(fb, `${m.title}${prog}`, px + 8, ay + 9 + i * 8, CYAN);
    });
  }

  private drawInfo(fb: FrameBuffer, world: World, st: Station, px: number, y: number, pw: number): void {
    const race = RACES[st.def.race];
    let ly = y;
    for (const l of wrap(race.tagline.toUpperCase(), pw - 16)) { text(fb, l, px + 8, ly, hex(race.color)); ly += 7; }
    ly += 3;
    text(fb, `FACTIONS: ${race.factions.map((f) => f.name.toUpperCase()).join(', ')}`.slice(0, Math.floor((pw - 16) / 4)), px + 8, ly, DIM);
    ly += 10;
    text(fb, 'YOUR STANDING', px + 8, ly, WHITE);
    ly += 8;
    const colW = Math.floor((pw - 16) / 3);
    RACES.forEach((r, i) => {
      const cx = px + 8 + (i % 3) * colW, ry = ly + Math.floor(i / 3) * 14;
      const v = world.standing[i];
      text(fb, r.name, cx, ry, hex(r.color));
      fillRect(fb, cx, ry + 7, colW - 8, 3, INK);
      const mid = cx + Math.floor((colW - 8) / 2);
      const len = Math.round(((colW - 8) / 2) * (Math.abs(v) / 100));
      fillRect(fb, v >= 0 ? mid : mid - len, ry + 7, len, 3, v <= -50 ? ALERT : v < 0 ? hex(0xff9a5a) : GREEN);
    });
  }
}

// --------------------------------------------------------------------------------------------
// Story comms + objective
// --------------------------------------------------------------------------------------------

export function drawComms(fb: FrameBuffer, world: World, time: number, dt: number): void {
  const story = world.story;
  const b = story.current;
  if (!b || story.line < 0) return;
  const contact = CONTACTS[b.contact];
  const W = fb.width;
  const pw = Math.min(W - 24, 340);
  const full = b.lines[story.line];
  const shown = full.slice(0, Math.floor(story.chars));
  const tx = PW + 10;
  const lines = wrap(full, pw - tx - 6);
  const ph = Math.max(PH + 8, 23 + lines.length * 7); // last row reserved for the ENTER prompt
  const px = Math.floor((W - pw) / 2), py = 62;
  const col = hex(contact.color);
  shadeRect(fb, px, py, pw, ph, PANEL);
  border(fb, px, py, pw, ph, col);
  // The speaker, live: blinking, lip-synced to the typewriter, with comms static between lines.
  contactPortrait(b.contact).draw(fb, px + 4, py + 4, col, dt, time, full, story.chars);
  text(fb, contact.name, px + tx, py + 4, col);
  // Typewriter text, wrapped exactly like the full line so words don't jump.
  let left = shown.length;
  lines.forEach((l, i) => {
    const part = l.slice(0, Math.max(0, left));
    left -= l.length + 1;
    text(fb, part, px + tx, py + 12 + i * 7, WHITE);
  });
  if (story.chars >= full.length && Math.floor(time * 2.5) % 2 === 0) text(fb, 'ENTER >', px + pw - 32, py + ph - 9, GOLD);
}

/** Route menu at a hub gate: every linked sector with its threat and whether the route is open. */
export function drawJumpMenu(fb: FrameBuffer, world: World): void {
  const j = world.jump;
  if (!j.menu) return;
  const links = world.gate.links;
  const W = fb.width;
  const rowH = 16;
  const pw = Math.min(W - 16, 236), ph = 27 + links.length * rowH;
  const px = Math.floor((W - pw) / 2), py = 62;
  fillRect(fb, px, py, pw, ph, hex(0x0f111c));
  border(fb, px, py, pw, ph, GATE);
  text(fb, `JUMP GATE - ${world.sector.name}`, px + 6, py + 5, GATE);
  links.forEach((l, i) => {
    const def = SECTORS[l];
    const ry = py + 15 + i * rowH;
    const open = world.unlocked(l);
    if (i === j.sel) fillRect(fb, px + 3, ry - 2, pw - 6, rowH - 1, SEL);
    text(fb, `${i + 1}  ${def.name}`, px + 7, ry, !open ? DIM : i === j.sel ? WHITE : hex(0xb8c0d8));
    // Threat pips.
    for (let k = 0; k < 4; k++) {
      const c = k < def.threat ? hex(THREAT_COLORS[def.threat]) : hex(0x2a3150);
      fillRect(fb, px + pw - 26 + k * 5, ry + 1, 3, 3, c);
    }
    const sub = open ? def.blurb : `LOCKED - OPENS IN CHAPTER ${BEATS[Math.min(def.unlockBeat, BEATS.length - 1)].chapter}`;
    text(fb, sub, px + 15, ry + 7, open ? DIM : hex(0xa05a5a));
  });
  text(fb, 'W/S SELECT  ENTER JUMP  ESC CANCEL', px + 6, py + ph - 9, DIM);
}

/** Jump drive charge bar while the gate spins up. */
export function drawJumpCharge(fb: FrameBuffer, world: World, time: number): void {
  const j = world.jump;
  if (j.phase !== 1) return;
  const k = Math.min(1, j.t / 2.2);
  const t = `JUMP DRIVE - ${SECTORS[j.dest].name}`;
  const W = fb.width, y = 64; // where the route menu was
  text(fb, t, Math.floor((W - textWidth(t)) / 2), y, Math.floor(time * 8) % 2 ? GATE : WHITE);
  const bw = 90, bx = Math.floor((W - bw) / 2);
  fillRect(fb, bx - 1, y + 7, bw + 2, 4, INK);
  fillRect(fb, bx, y + 8, Math.round(bw * k), 2, GATE);
}

/** Big sector name card after arriving through a gate. `left` counts down from 3.2 s. */
export function drawSectorTitle(fb: FrameBuffer, index: number, left: number): void {
  if (left <= 0 || (left < 0.6 && Math.floor(left * 12) % 2 === 0)) return;
  const def = SECTORS[index];
  const W = fb.width;
  const name = def.name;
  const shown = name.slice(0, Math.min(name.length, Math.floor((3.2 - left) * 28) + 1));
  const s = 2, w = textWidth(name) * s;
  const x = Math.floor((W - w) / 2), y = Math.floor(fb.height * 0.27);
  const col = hex(THREAT_COLORS[def.threat]);
  drawTextScaled(fb, shown, x, y, WHITE, s, INK);
  fillRect(fb, x - 8, y + 13, w + 16, 1, col);
  const sub = `THREAT LEVEL ${def.threat}  -  ${def.blurb}`;
  text(fb, sub, Math.floor((W - textWidth(sub)) / 2), y + 17, col);
}

export function drawObjective(fb: FrameBuffer, world: World, cam: Camera, time: number): void {
  const story = world.story;
  const W = fb.width, H = fb.height;
  const b = story.current;
  if (!b) {
    const t = 'THE INHERITANCE - COMPLETE. THE SECTOR IS YOURS.';
    text(fb, t, Math.floor((W - textWidth(t)) / 2), 34, GOLD);
    return;
  }
  const head = `CH ${b.chapter} ${b.chapterTitle}`;
  text(fb, head, Math.floor((W - textWidth(head)) / 2), 30, GOLD);
  let obj = b.objective.toUpperCase();
  if (b.trigger === 'pirates') obj += ` (${story.kills}/${b.amount ?? 1})`;
  const lines = wrap(obj, W - 150);
  lines.forEach((l, i) => text(fb, l, Math.floor((W - textWidth(l)) / 2), 37 + i * 7, WHITE));
  if (story.flash > 0 && Math.floor(time * 4) % 2 === 0) {
    const t = 'OBJECTIVE COMPLETE';
    text(fb, t, Math.floor((W - textWidth(t)) / 2), 52, GREEN);
  }
  // Waypoint.
  const target = world.objectivePos();
  if (!target) return;
  const p = world.player;
  const dist = Math.round(Math.hypot(target.x - p.x, target.y - p.y));
  const dx = target.x - cam.tx, dy = target.y - cam.ty, dz = -cam.tz;
  const zc = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  const w = 1 + cam.k * zc;
  let sx = NaN, sy = NaN;
  if (w > cam.nearW) {
    sx = cam.cx + (cam.zoom * (dx * cam.rx + dy * cam.ry)) / w;
    sy = cam.cy - (cam.zoom * (dx * cam.ux + dy * cam.uy + dz * cam.uz)) / w;
  }
  const blink = Math.floor(time * 3) % 2 === 0;
  if (sx >= 8 && sx <= W - 8 && sy >= 8 && sy <= H - 8) {
    const x = Math.round(sx), y = Math.round(sy);
    for (let i = -4; i <= 4; i++) {
      const j = 4 - Math.abs(i);
      fillRect(fb, x + i, y - j, 1, 1, GOLD);
      fillRect(fb, x + i, y + j, 1, 1, GOLD);
    }
    if (blink) text(fb, `${target.label} ${dist}`, x + 7, y - 2, GOLD);
    return;
  }
  // Off screen: an arrow on the screen edge pointing at it (direction from the player on screen).
  let ax = dx * cam.rx + dy * cam.ry, ay = -(dx * cam.ux + dy * cam.uy);
  if (!(w > cam.nearW)) { ax = -ax; ay = -ay; }
  const l = Math.hypot(ax, ay) || 1;
  ax /= l; ay /= l;
  const cx = W / 2, cy = H / 2;
  const t = Math.min((W / 2 - 14) / Math.max(Math.abs(ax), 1e-3), (H / 2 - 14) / Math.max(Math.abs(ay), 1e-3));
  const ex = Math.round(cx + ax * t), ey = Math.round(cy + ay * t);
  for (let s = 0; s < 7; s++) {
    const w2 = Math.floor(s / 2);
    for (let q = -w2; q <= w2; q++) fillRect(fb, Math.round(ex + ax * (3 - s) - ay * q), Math.round(ey + ay * (3 - s) + ax * q), 1, 1, GOLD);
  }
  if (blink) {
    const lab = `${dist}`;
    text(fb, lab, Math.round(ex - ax * 12 - textWidth(lab) / 2), Math.round(ey - ay * 12 - 2), GOLD);
  }
}

export function drawPrompt(fb: FrameBuffer, t: string, color = CYAN): void {
  text(fb, t, Math.floor((fb.width - textWidth(t)) / 2), fb.height - 54, color);
}

/** Target readout under the top-right stats. */
export function drawTarget(fb: FrameBuffer, world: World): void {
  const s = world.lock;
  if (!s || !s.alive) return;
  const W = fb.width;
  const lab = s.label;
  text(fb, lab, W - 4 - textWidth(lab), 26, hex(RACES[s.race].color));
  const bw = 60;
  fillRect(fb, W - 4 - bw, 33, bw, 2, INK);
  fillRect(fb, W - 4 - bw, 33, Math.round(bw * Math.max(0, s.hull / s.hullMax)), 2, hex(0xff8a3a));
  fillRect(fb, W - 4 - bw, 36, bw, 2, INK);
  fillRect(fb, W - 4 - bw, 36, Math.round(bw * Math.max(0, s.shield / Math.max(1, s.shieldMax))), 2, CYAN);
}


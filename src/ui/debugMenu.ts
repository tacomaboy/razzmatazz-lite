import type { Input } from '../core/input';
import type { DebugEnemy } from '../game/debug';
import { MAX_TIER, TIER_NAMES, UPGRADE_NAMES, gunName } from '../game/outfit';
import { C_CARRIER, C_DREADNOUGHT, C_FIGHTER, C_FRIGATE, CLASSES, RACES } from '../game/races';
import { W_MISSILE, WEAPONS } from '../game/weapons';
import type { World } from '../game/world';
import { SECTORS } from '../world/sector';
import { SURFACES, SURFACE_BASE, sectorName } from '../world/surface';
import { hex } from '../render/color';
import type { FrameBuffer } from '../render/framebuffer';
import { fillRect, textWidth } from './font';
import { border, button, region, text } from './menus';
import { keys } from './prompts';

type Row = { label: string; go: () => void };
type Page = { title: string; rows: () => Row[]; sel: number };

const GOLD = hex(0xf2d36b), WHITE = hex(0xe5ebff), DIM = hex(0x96a4bf);
const ROW_H = 13;

export class DebugMenu {
  private pages: Page[] = [];
  private shown = 1;
  private note = '';
  private world: World | null = null;
  get open(): boolean { return this.pages.length > 0; }

  close(): void {
    this.pages.length = 0;
    if (this.world) this.world.debugPaused = false;
    this.world = null;
  }

  show(w: World): boolean {
    const p = w.local;
    if (!w.canDebug(p)) return false;
    this.close();
    this.world = w;
    w.debugPaused = true;
    this.push('DEBUG', () => [
      { label: 'SHIP', go: () => this.races('SHIP', (race) => this.hulls('SHIP', 0, (cls) => this.finish(w.debugShip(p, race, cls)))) },
      { label: 'SECTOR', go: () => this.push('SECTOR', () => [...SECTORS.map((_, i) => i), ...SURFACES.map((_, i) => SURFACE_BASE + i)].map((i) =>
        ({ label: sectorName(i), go: () => this.finish(w.debugSector(p, i)) }))) },
      { label: 'WEAPONS', go: () => this.weapons(w) },
      { label: 'SPAWN ENEMIES', go: () => this.enemies(w, false) },
      { label: 'BOARDING', go: () => this.enemies(w, true) },
      { label: `GOD MODE  ${p.debugGod ? 'ON' : 'OFF'}`, go: () => { w.debugToggle(p, 'debugGod'); } },
      { label: `INFINITE FUEL / BATTERY  ${p.debugInfinite ? 'ON' : 'OFF'}`, go: () => { w.debugToggle(p, 'debugInfinite'); } },
      { label: '+100K CREDITS', go: () => { if (w.debugCredits(p)) this.note = `${p.credits} CREDITS`; } },
    ]);
    return true;
  }

  private push(title: string, rows: () => Row[]): void {
    this.note = '';
    this.pages.push({ title, rows, sel: 0 });
  }

  private finish(ok: boolean): void {
    if (ok) this.close();
    else this.note = 'UNAVAILABLE';
  }

  private races(title: string, pick: (race: number) => void): void {
    this.push(title + ' / RACE', () => RACES.map((r, i) => ({ label: r.name, go: () => pick(i) })));
  }

  private hulls(title: string, start: number, pick: (cls: number) => void): void {
    this.push(title + ' / HULL', () => CLASSES.slice(start).map((c, i) => ({ label: c.name, go: () => pick(i + start) })));
  }

  private weapons(w: World): void {
    const p = w.local;
    const pick = (slot: number) => this.push('WEAPON', () => [
      ...WEAPONS.map((spec, weapon) => ({ label: spec.name, go: () => this.tiers(
        spec.name, 1, (tier) => { w.debugFit(p, slot, { weapon, tier }); this.pages.splice(-2); },
      ) })),
      { label: 'EMPTY', go: () => { w.debugFit(p, slot, null); this.pages.pop(); } },
    ]);
    this.push('WEAPONS', () => {
      const hp = p.hardpoints(), s = p.ship;
      const rows = hp.map(({ fit }, i) => ({
        label: `${i + 1} ${fit?.weapon === W_MISSILE ? 'LAUNCHER' : 'MOUNT'}  ${fit ? gunName(fit) : 'EMPTY'}`,
        go: () => pick(i),
      }));
      if (!s.mounts.length && s.def.missiles > 0) rows.push({
        label: `RACK  ${s.debugRack === undefined ? 'STOCK MISSILE' : s.debugRack ? gunName(s.debugRack) : 'EMPTY'}`,
        go: () => pick(hp.length),
      });
      UPGRADE_NAMES.forEach((name, i) => rows.push({
        label: `${name}  ${TIER_NAMES[s.upgrades[i]] || 'STOCK'}`,
        go: () => this.tiers(name, 0, (level) => { w.debugUpgrade(p, i, level); this.pages.pop(); }),
      }));
      return rows;
    });
  }

  private tiers(title: string, start: number, pick: (tier: number) => void): void {
    this.push(title, () => Array.from({ length: MAX_TIER + 1 - start }, (_, i) => ({
      label: TIER_NAMES[start + i] || 'STOCK', go: () => pick(start + i),
    })));
  }

  private enemies(w: World, boarding: boolean): void {
    const title = boarding ? 'BOARDING' : 'SPAWN ENEMIES', p = w.local;
    const choose = (kind: DebugEnemy) => {
      if (boarding) this.finish(w.debugBoard(p, kind));
      else this.push('COUNT', () => Array.from({ length: 8 }, (_, i) => ({
        label: String(i + 1), go: () => this.finish(w.debugSpawn(p, kind, i + 1).length > 0),
      })));
    };
    this.push(title, () => [
      ...(boarding ? [] : [{ label: 'PIRATE FIGHTER', go: () => choose({ type: 'pirate', cls: C_FIGHTER }) }]),
      { label: 'PIRATE GUNSHIP', go: () => choose({ type: 'pirate', cls: C_FRIGATE }) },
      { label: 'RACE WARSHIP', go: () => this.races(title, (race) => this.hulls(title, C_FRIGATE, (cls) => choose({ type: 'race', race, cls }))) },
      { label: 'TITAN CARRIER', go: () => choose({ type: 'titan', cls: C_CARRIER }) },
      { label: 'TITAN DREADNOUGHT', go: () => choose({ type: 'titan', cls: C_DREADNOUGHT }) },
      ...(boarding ? [] : [{ label: 'FIGHTER WING', go: () => choose({ type: 'wing' }) }]),
      { label: 'DERELICT', go: () => choose({ type: 'derelict' }) },
      ...(boarding ? w.wrecks.map((s) => ({ label: s.label, go: () => this.finish(w.debugBoard(p, s)) })) : []),
    ]);
  }

  handle(input: Pick<Input, 'pressed' | 'wheel'>, hit: string | null): boolean {
    const page = this.pages[this.pages.length - 1];
    if (!page) return false;
    if (input.pressed('Escape') || hit === 'debug:close') { this.close(); return true; }
    if (input.pressed('Backspace') || input.pressed('ArrowLeft') || hit === 'debug:back') {
      if (this.pages.length > 1) this.pages.pop();
      this.note = '';
      return true;
    }
    const rows = page.rows(), n = rows.length;
    let step = 0;
    if (input.pressed('ArrowUp') || input.pressed('KeyW')) step--;
    if (input.pressed('ArrowDown') || input.pressed('KeyS')) step++;
    const pageStart = Math.floor(page.sel / this.shown) * this.shown;
    if (input.pressed('PageUp') || hit === 'debug:up') step = Math.max(0, pageStart - this.shown) - page.sel;
    if (input.pressed('PageDown') || hit === 'debug:down') step = Math.min(n - 1, pageStart + this.shown) - page.sel;
    if (input.wheel) step += Math.sign(input.wheel);
    page.sel = (page.sel + step % n + n) % n;
    const clicked = hit?.startsWith('debug:row:') ? Number(hit.slice(10)) : -1;
    if (clicked >= 0 && clicked < n) page.sel = clicked;
    if ((clicked >= 0 && clicked < n) || input.pressed('Enter') || input.pressed('Space')) {
      rows[page.sel].go();
      return true;
    }
    return step !== 0;
  }

  draw(fb: FrameBuffer): void {
    const page = this.pages[this.pages.length - 1];
    if (!page) return;
    const rows = page.rows();
    const w = Math.min(fb.width - 14, 250);
    this.shown = Math.max(1, Math.min(rows.length, Math.floor((fb.height - 58) / ROW_H)));
    const h = 48 + this.shown * ROW_H;
    const x = Math.floor((fb.width - w) / 2), y = Math.floor((fb.height - h) / 2);
    fillRect(fb, 0, 0, fb.width, fb.height, hex(0x090b13));
    fillRect(fb, x, y, w, h, hex(0x0f111c));
    border(fb, x, y, w, h, GOLD);
    text(fb, page.title === 'DEBUG' ? 'DEBUG' : `DEBUG / ${page.title}`, x + 7, y + 7, GOLD);
    fillRect(fb, x + 4, y + 17, w - 8, 1, hex(0x30354c));
    const start = Math.floor(page.sel / this.shown) * this.shown;
    rows.slice(start, start + this.shown).forEach((row, k) => {
      const i = start + k, ry = y + 20 + k * ROW_H;
      const hot = region(x + 4, ry, w - 8, ROW_H - 1, `debug:row:${i}`);
      if (i === page.sel || hot) fillRect(fb, x + 4, ry, w - 8, ROW_H - 1, hex(i === page.sel ? 0x343652 : 0x242840));
      let label = row.label;
      if (textWidth(label) > w - 20) {
        while (textWidth(label + '...') > w - 20 && label.length) label = label.slice(0, -1);
        label += '...';
      }
      text(fb, label, x + 8, ry + 3, i === page.sel || hot ? WHITE : DIM);
    });
    const foot = y + h - 21;
    if (this.pages.length > 1) button(fb, 'BACK', x + 8, foot, 'debug:back', GOLD);
    button(fb, 'CLOSE', x + w - 9 - textWidth('CLOSE'), foot, 'debug:close', GOLD);
    if (rows.length > this.shown) {
      button(fb, 'PREV', x + w / 2 - 42, foot, 'debug:up', DIM, start > 0);
      button(fb, 'NEXT', x + w / 2 + 18, foot, 'debug:down', DIM, start + this.shown < rows.length);
    }
    const hint = this.note || keys('ARROWS / ENTER');
    text(fb, hint, x + Math.floor((w - textWidth(hint)) / 2), y + h - 8, DIM);
  }
}

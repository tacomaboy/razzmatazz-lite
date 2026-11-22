/**
 * Base screen: the static, Privateer-style scene shown when docked at a station
 * or landed on a planet. Each station type is its own set (src/ui/scenes/sets),
 * built from the owning race's architecture kit (src/ui/scenes/kit.ts) and
 * arranged by the seed; planet ports are landscapes of that world with the port
 * set into them. The backdrop, the glass layer (window mullions) and the
 * foreground layer (railings, counters in front of people) are painted once;
 * each frame replays them around the animated actors, effects and lamps.
 */
import type { FrameBuffer } from '../render/framebuffer';
import type { Rect } from './scenes/kit';
import { Replay, hoverBox } from './scenes/replay';
import { Stage, type Hotspot, type SceneContext, type ServiceId } from './scenes/stage';
import { buildTrading } from './scenes/sets/trading';
import { buildMilitary } from './scenes/sets/military';
import { buildResearch } from './scenes/sets/research';
import { buildShipyard } from './scenes/sets/shipyard';
import { buildRefinery } from './scenes/sets/refinery';
import { buildSensor } from './scenes/sets/sensor';
import { buildMining } from './scenes/sets/mining';
import { buildPirate } from './scenes/sets/pirate';
import { buildPlanet } from './scenes/sets/planet';
import { standRazz, type Floor } from './scenes/razz';
import { arcadeDoor } from './scenes/arcadeArt';

export type { ServiceId, SceneContext, Hotspot };

const SETS: ((st: Stage) => void)[] = [buildTrading, buildMilitary, buildResearch, buildShipyard, buildRefinery, buildSensor, buildMining, buildPirate];

export class BaseScene {
  /** One per offered service plus 'launch', in left-to-right reading order. */
  readonly hotspots: Hotspot[] = [];
  private ship: Rect | null = null;

  /** Where the caller draws the player's ship (about 2:1), or null when this set does not show it. */
  get shipSpot(): Rect | null {
    return this.ship;
  }

  private W = 0;
  private H = 0;
  private rep!: Replay;

  /** Where Razz stands (null if the set had no free walkway for Razz). */
  get razz(): Rect | null {
    return this.rep.st.razz;
  }

  constructor(private readonly ctx: SceneContext, W: number, H: number) {
    this.build(Math.max(64, W | 0), Math.max(64, H | 0));
  }

  private build(W: number, H: number): void {
    this.W = W;
    this.H = H;
    const st = new Stage(this.ctx, W, H);
    if (this.ctx.kind === 'planet') buildPlanet(st);
    else (SETS[this.ctx.type] ?? SETS[0])(st);
    arcadeDoor(st);
    placeRazz(st);
    this.rep = new Replay(st);
    this.hotspots.length = 0;
    const hs = st.hot.slice().sort((a, b) => (a.x + a.w / 2) - (b.x + b.w / 2) || a.y - b.y);
    for (const h of hs) this.hotspots.push(h);
    this.ship = st.ship ? { ...st.ship } : null;
  }

  draw(fb: FrameBuffer, time: number, _dt: number, hover: ServiceId | null): void {
    if (fb.width !== this.W || fb.height !== this.H) this.build(fb.width, fb.height);
    this.rep.st.focus = hover ? this.hotspots.find((q) => q.id === hover) ?? null : null;
    this.rep.frame(fb, time);
    if (hover) {
      const h = this.hotspots.find((q) => q.id === hover);
      if (h) hoverBox(fb, h, h.label, time);
    }
  }
}

/**
 * Razz on the concourse, at the crowd's size: just in from the gate to the ship (or the pad the
 * ship is parked on), on a walkway, looking out over the port.
 */
function placeRazz(st: Stage): void {
  const gate = st.hot.find((h) => h.id === 'launch') ?? st.ship;
  const want = gate ? { x: gate.x + gate.w / 2, y: gate.y + gate.h } : { x: st.W / 2, y: st.bot };
  const floors: Floor[] = st.lanes.map((l) => ({ y0: l.y, y1: l.y, x0: l.x0 + 3, x1: l.x1 - 3, h: l.t ? 9 : 7 }));
  standRazz(st, floors, want, st.W / 2, st.ship ? [st.ship] : [], 1);
}

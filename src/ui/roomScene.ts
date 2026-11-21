/**
 * Room scene: the inside of a place behind one of the port's doors (bar,
 * market, mission room, repair bay, shipyard office), in the same race
 * architecture and port character as the scene outside. The room's backdrop
 * is painted once (src/ui/scenes/rooms.ts); each frame replays it with the
 * keeper, the customers and the small animations.
 */
import type { FrameBuffer } from '../render/framebuffer';
import type { SceneContext } from './baseScene';
import type { Rect } from './scenes/kit';
import { Replay, hoverBox } from './scenes/replay';
import { Stage, type ShipView } from './scenes/stage';
import { buildRoom, type RoomId } from './scenes/rooms';

export type { RoomId };
export interface RoomSpot { id: 'use' | 'exit'; x: number; y: number; w: number; h: number; label: string }

export class RoomScene {
  /** 'use' is where business is done (the keeper or terminal); 'exit' leads back out. Exactly one of each. */
  readonly hotspots: RoomSpot[] = [];
  private ship: Rect | null = null;
  private view: ShipView | null = null;
  private W = 0;
  private H = 0;
  private rep!: Replay;

  /** Repair bay: where the caller draws the pilot's ship (up on the lift); null in the other rooms. */
  get shipSpot(): Rect | null {
    return this.ship;
  }

  /** Where Razz stands (null if the room had no free floor for Razz). */
  get razz(): Rect | null {
    return this.rep.st.razz;
  }

  /** Repair bay: how the pilot's ship is drawn (at the bay's scale, or through its window); null elsewhere. */
  get shipView(): ShipView | null {
    return this.view;
  }

  constructor(private readonly ctx: SceneContext, private readonly room: RoomId, W: number, H: number) {
    this.build(Math.max(64, W | 0), Math.max(64, H | 0));
  }

  private build(W: number, H: number): void {
    this.W = W;
    this.H = H;
    // Rooms get their own seed stream so a room is not a copy of the concourse layout.
    const st = new Stage({ ...this.ctx, seed: (this.ctx.seed * 31 + this.room.length * 977) | 0 }, W, H);
    const lay = buildRoom(st, this.room);
    this.rep = new Replay(st);
    this.hotspots.length = 0;
    const spots: RoomSpot[] = [{ id: 'use', ...lay.use, label: lay.useLabel }, { id: 'exit', ...lay.exit, label: 'EXIT' }];
    spots.sort((a, b) => a.x - b.x);
    for (const sp of spots) this.hotspots.push(sp);
    this.ship = st.ship ? { ...st.ship } : null;
    this.view = st.shipView;
  }

  /**
   * Paint the whole frame; `busy` (a panel is open over the room) suppresses the hover highlight.
   * `ship` draws the pilot's ship where shipView says, behind the people and the window glass.
   */
  draw(fb: FrameBuffer, time: number, _dt: number, hover: 'use' | 'exit' | null, busy: boolean, ship?: (fb: FrameBuffer) => void): void {
    if (fb.width !== this.W || fb.height !== this.H) this.build(fb.width, fb.height);
    // Razz turns to whatever the pointer is on.
    const on = hover && !busy ? this.hotspots.find((q) => q.id === hover) : undefined;
    this.rep.st.focus = on ?? null;
    this.rep.frame(fb, time, ship);
    if (hover && !busy) {
      const h = this.hotspots.find((q) => q.id === hover);
      if (h) hoverBox(fb, h, h.label, time);
    }
  }
}

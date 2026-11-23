/** The short walk between the concourse airlock and the pilot's own ship. Both directions use
 * the same set and ramp. Only the pilot and the running lights move while the ship is clamped. */
import { hex, mix, shade } from '../render/color';
import { Camera } from '../render/camera';
import { textWidth } from './font';
import { keys } from './prompts';
import { region, text } from './menus';
import type { FrameBuffer } from '../render/framebuffer';
import type { StackRenderer } from '../render/stack';
import { drawHull, hullExtent } from './scenes/hull';
import { bayer, box3, dgrad, ell, INK, line, poly, rect, WHITE } from './scenes/kit';
import { crates, hazard, pipeH, shadow, spaceView } from './scenes/props';
import { RazzPen } from './scenes/razz';
import { paintLand } from './scenes/sets/planetLand';
import { Stage, type SceneContext } from './scenes/stage';

export type WalkDirection = 'arrive' | 'depart' | 'starter';
const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
const clamp = (v: number): number => Math.max(0, Math.min(1, v));

export class WalkScene {
  private pen = new RazzPen();
  private backdrop = new Uint32Array(0);
  private W = 0;
  private H = 0;

  constructor(private ctx: SceneContext, private direction: WalkDirection) {}

  private build(fb: FrameBuffer, stacks: StackRenderer, cam: Camera): void {
    const W = this.W = fb.width, H = this.H = fb.height;
    const X = (v: number) => Math.round(v * W), Y = (v: number) => Math.round(v * H);
    const st = new Stage(this.ctx, W, H), { bg, kit, p } = st;
    const deck = Y(.63), foot = Y(.79), sill = Y(.605);
    if (this.ctx.kind === 'planet') {
      paintLand(st);
    } else {
      kit.wall(bg, 0, 0, W, deck, .4);
      kit.opening(bg, { x: X(.23), y: Y(.10), w: X(.84), h: Y(.46) }, spaceView(st), 4);
      kit.beam(bg, 0, W, 0, Y(.06));
      for (let x = X(.38); x < W; x += Math.max(20, X(.25))) kit.column(bg, x, Y(.06), deck, 5);
      pipeH(bg, X(.25), W, Y(.59), 4, p.metal);
    }
    kit.floor(bg, 0, W, deck, H, X(.58), deck - Y(.18), 1, .4);
    rect(bg, 0, deck - 2, W, 2, p.lo);
    // The wide lane gives the small orange figure a quiet silhouette in front of the busy bay.
    const lane = mix(p.floor, INK, .42);
    poly(bg, [0, foot - 7, W, foot - 7, W, foot + 8, 0, foot + 8], lane);
    rect(bg, 0, foot + 8, W, 1, p.hi);
    for (let x = 0; x < W; x += Math.max(12, X(.08))) rect(bg, x, foot + 11, 6, 2, shade(p.trim, .88));

    // A sheltered passage meets the open pad on a planet, or the station bulkhead indoors.
    const wallW = X(.25), doorW = X(.135), doorX = X(.075), doorY = Y(.49);
    kit.wall(bg, 0, Y(.34), wallW, foot - Y(.34), .38);
    kit.beam(bg, 0, wallW + 3, Y(.33), 5);
    kit.column(bg, wallW - 4, Y(.35), foot, 5);
    kit.opening(bg, { x: doorX, y: doorY, w: doorW, h: foot - doorY }, (s, r) => {
      dgrad(s, r.x, r.y, r.w, r.h, hex(0x101422), hex(0x284052), 4);
      for (let j = 0; j < 3; j++) {
        const dx = 5 + j * 5;
        line(s, r.x + dx, r.y + 5 + j * 3, r.x + dx, foot - 5 - j * 2, shade(p.metal, .6));
      }
      rect(s, r.x + 5, foot - 6, r.w - 10, 1, p.light);
    }, 3, true);
    kit.sign(bg, doorX + doorW / 2, doorY - 14, 'CONCOURSE', p.light);
    crates(bg, X(.30), deck + Y(.02), 3, mix(p.metal, p.trim, .5), st.rnd);

    fb.color.set(bg.color);
    fb.beginFrame();
    // Fit the selected model to the berth, keeping its keel level with the boarding collar.
    const hull = this.ctx.hull ?? { race: this.ctx.race, cls: 0 };
    const { across, tall } = hullExtent(hull.race, hull.cls);
    const zoom = Math.min(W * .62 / across, H * .46 / tall);
    shadow(fb, X(.735), Y(.64), X(.25), Y(.022));
    drawHull(fb, stacks, cam, hull.race, hull.cls, {
      spot: { x: X(.42), y: 0, w: X(.62), h: Y(.635) }, zoom, clip: null,
    });

    const start = X(.52), end = X(.71), hatchW = Math.max(12, Y(.093));
    box3(fb, end - hatchW / 2 - 2, sill - Y(.165), hatchW + 5, Y(.165) + 1, p.metal);
    rect(fb, end - hatchW / 2, sill - Y(.15), hatchW, Y(.15), INK);
    rect(fb, end - hatchW / 2 + 1, sill - Y(.15), hatchW - 2, 2, hex(0x96dac9));
    // The ramp has a lit far curb, a ribbed deck and short feet under its high end.
    const lip = Math.max(3, Y(.021));
    for (const t of [.36, .84]) {
      const x = lerp(start, end, t), y = lerp(foot, sill, t);
      box3(fb, x, y, 3, foot - y, shade(p.metal, .65));
    }
    poly(fb, [start, foot, end, sill, end + lip, sill + lip, start + lip, foot + lip], p.metal);
    line(fb, start, foot, end, sill, p.light);
    line(fb, start + lip, foot + lip, end + lip, sill + lip, INK);
    for (let t = .05; t < 1; t += .085) {
      const x = lerp(start, end, t), y = lerp(foot, sill, t);
      line(fb, x + 1, y + 1, x + lip - 1, y + lip - 1, shade(p.metal, .55));
    }
    box3(fb, end - hatchW / 2, sill, hatchW + 3, lip, p.trim);
    hazard(fb, end - hatchW / 2, sill + lip - 1, hatchW + 3, 2);
    this.backdrop = fb.color.slice();
  }

  draw(fb: FrameBuffer, stacks: StackRenderer, cam: Camera, progress: number): void {
    if (fb.width !== this.W || fb.height !== this.H) this.build(fb, stacks, cam);
    fb.color.set(this.backdrop);
    const W = fb.width, H = fb.height, arriving = this.direction === 'arrive';
    const t = clamp(progress), travel = arriving ? 1 - t : t;
    // Ease away from and into the doors. Walking distance drives the stride in either direction.
    const q = travel * travel * (3 - 2 * travel);
    const x = W * lerp(.075, .735, q);
    const climb = clamp((x / W - .52) / (.71 - .52));
    const by = H * lerp(.79, .605, climb);
    const u = Math.min(1.6, H / 330) * lerp(1, .78, climb);
    const stride = (arriving ? W * .735 - x : x - W * .075) / (21 * u) * Math.PI * 2;
    const bob = .8 * u * Math.cos(stride * 2);
    const pen = this.pen;
    ell(fb, Math.round(x), Math.round(by + 1), Math.round(7 * u), 1, INK);
    pen.begin(x, by, u);
    pen.legs(x, by, stride, 0);
    const swing = Math.sin(stride);
    pen.upper(x, by - Math.round(22 * u) + bob, 0, {
      eyes: 2, mouth: 0, look: 0, arm: this.direction === 'starter' ? 'carry' : 'swing',
      swing, jacket: true, breath: 0,
    });
    if (this.direction === 'starter') pen.carryCase(x - 4 * u, by - 4 * u, true);
    const left = Math.round(W * .089), right = Math.round(W * .71 + H * .0465);
    pen.end(fb, { flip: arriving, clip: { x: left, y: 0, w: right - left, h: H } });

    for (let i = 0; i < 5; i++) {
      const f = (i + .5) / 5;
      const light = Math.abs(q - f) < .18 ? WHITE : hex(0x68a19d);
      rect(fb, W * lerp(.24, .51, f), H * .79 + 6, 3, 1, light);
    }
  }
}

/** Seconds a walk takes: the first time at a port, again there, and out to the starter ship. */
export const WALK_FIRST = 2.6;
export const WALK_AGAIN = 1.4;
export const WALK_STARTER = 3.0;
/** The dissolve in over what was on screen, and the fade to dark at the hatch, in seconds. */
const DISSOLVE = 0.35;
const DARKEN = 0.4;

/**
 * One walk played over the game: it dissolves in over the last frame on screen, runs for `dur`
 * seconds (Enter, Space, Esc or a tap skips it) and, boarding, fades to dark at the hatch so the
 * flight view can dissolve in after it. Arriving it ends on the walk's last frame, and the port's
 * own dissolve takes over from there. Only the screen is held: the world keeps running.
 */
export class PortWalk {
  t = 0;
  done = false;
  private scene: WalkScene;
  private cam = new Camera();
  private under: Uint32Array | null = null;

  constructor(ctx: SceneContext, readonly direction: WalkDirection, readonly dur: number) {
    this.scene = new WalkScene(ctx, direction);
  }

  /** True when the walk ends on dark (boarding): what comes next should dissolve in from black. */
  get endsDark(): boolean { return this.direction !== 'arrive'; }

  handle(input: { pressed(code: string): boolean }, clicked: string | null): void {
    if (input.pressed('Enter') || input.pressed('Space') || input.pressed('Escape') || clicked === 'walk') this.done = true;
  }

  update(dt: number): void {
    this.t += dt;
    if (this.t >= this.dur) this.done = true;
  }

  draw(fb: FrameBuffer, stacks: StackRenderer, _dt = 0): void {
    const W = fb.width, H = fb.height, px = fb.color;
    if (!this.under || this.under.length !== px.length) this.under = px.slice();
    this.scene.draw(fb, stacks, this.cam, this.t / this.dur);
    // In: the walk dissolves over the view it follows. Out (boarding): dark, as the hatch shuts.
    const a = this.t / DISSOLVE, d = this.endsDark ? (this.t - (this.dur - DARKEN)) / DARKEN : 0;
    if (a < 1 || d > 0)
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x, b = bayer(x, y);
        if (b >= a) px[i] = this.under[i];
        else if (b < d) px[i] = INK;
      }
    region(0, 0, W, H, 'walk');
    const sk = keys('ENTER  SKIP');
    text(fb, sk, W - textWidth(sk) - 6, H - 11, hex(0x6b7288));
  }
}

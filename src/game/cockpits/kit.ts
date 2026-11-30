import type { Vec } from '../../render/mesh';
import type { Style } from '../../ui/cockpit/kit';
import type { Controls } from '../cockpitGloves';
import type { Instrument } from '../cockpitInstruments';
import type { Jewel } from '../cockpitJewels';
import type { Model } from '../cockpitMesh';

export * from '../cockpitMesh';
export * from '../cockpitInstruments';
export * from '../cockpitJewels';
export { buildControls } from '../cockpitGloves';

/** Default live picture sizes at the 480 x 270 rest eye. */
export const PIC_W = 88, PIC_H = 48, RADAR_D = 45;

export interface Placard {
  at: Vec;
  text: string;
  /** Packed framebuffer colours, as returned by hex(). */
  ink: number;
  bevel: number;
}

type LampColors = readonly [off: number, on: number];

export interface CockpitGeometry {
  /** Display faces are tagged with display indices 0, 1 (main screens), 2 (radar), and 3 + instrument index. */
  cabin: Model;
  instruments: readonly Instrument[];
  controls: Controls;
  /** Convex glass outline plus the anchor for the beat strip. */
  combiner: readonly Vec[];
  projector: Vec;
  placards: readonly Placard[];
  jewels: readonly (Jewel & { inkColor: number; bevel: number })[];
  screenLights: readonly Vec[];
  /** In order by face ink, starting at 1. Use up to four places for the radar status lamps. */
  lampLights: readonly Vec[];
  /** Shield, boost, target lock and comm status, indexed by face ink 1 through 4. */
  statusLamps: readonly [LampColors, LampColors, LampColors, LampColors];
  displayOff: number;
  radar: { diameter: number; ground: number; grid: number; mark: number; glass: number };
  light: { shade: (color: number, level: number) => number; spill: number; sunRim: number };
  bow: Model;
  /** Minimum recorded eye depth keeps the bow behind the cabin. */
  bowNear: number;
}

export interface CockpitDesign {
  style: Style;
  /** Main display dimensions at the 480 x 270 rest eye. */
  pictureSize: readonly [width: number, height: number];
  /** Head travel follows the near furniture even when the window is farther away. */
  headReach?: number;
  /** The box the fine bow replaces, in hull texels from its pivot. */
  bowCut: readonly [number, number, number, number, number, number];
  /** Called once per design when its geometry is first drawn. */
  build(): CockpitGeometry;
}

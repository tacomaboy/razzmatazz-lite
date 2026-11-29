import type { Vec } from '../render/mesh';
import { onPlane, type InstrumentMetal, type Plane } from './cockpitInstruments';
import { face, join, type Model } from './cockpitMesh';

export interface Jewel {
  label: string;
  ink: number;
  sig: number;
  at: Vec;
}

/** Set one signal lamp and its label on a plate, using rest-view offsets from screen center. */
export function jewelLamp(mesh: Model, P: Plane, lamp: Omit<Jewel, 'at'>,
  labelX: number, lampX: number, y: number, m: InstrumentMetal): Jewel {
  const at = onPlane(P, labelX, y, .004);
  const square = (half: number, lift: number): Vec[] => [
    onPlane(P, lampX - half, y - half, lift),
    onPlane(P, lampX + half, y - half, lift),
    onPlane(P, lampX + half, y + half, lift),
    onPlane(P, lampX - half, y + half, lift),
  ];
  const rim = square(2, .009);
  const lensSeat = square(1.5, .009);
  const lens = square(1.5, .013);
  join(mesh, square(2.5, 0), rim, [m.gilt, m.gold, m.bronze, m.gold]);
  join(mesh, rim, lensSeat, [m.gilt, m.gold, m.gold, m.gilt]);
  join(mesh, lensSeat, lens, [m.dark]);
  face(mesh, lens, m.dark, 0, lamp.ink);
  return { ...lamp, at };
}

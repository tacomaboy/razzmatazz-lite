import type { Vec } from '../render/mesh';
import { S_ENG, S_JAM, S_PWR } from '../ui/cockpit/sig';
import { lipPlate, onPlane } from './cockpitInstruments';
import { BRONZE, DARK, GILT, GOLD, face, join, type Model } from './cockpitMesh';

const jewels: { label: string; ink: number; sig: number; at: Vec }[] = [];
export const JEWELS: readonly { label: string; ink: number; sig: number; at: Vec }[] = jewels;

const lamps = [
  { label: 'PWR', ink: 5, sig: S_PWR },
  { label: 'ENG', ink: 6, sig: S_ENG },
  { label: 'JAM', ink: 7, sig: S_JAM },
];

export function buildJewels(mesh: Model): void {
  const P = lipPlate(mesh, -1, -.80, .12);
  jewels.length = 0;

  // The projected plate slopes down to the right in the 480 × 270 rest view.
  lamps.forEach((lamp, index) => {
    const labelX = 142.5 + 19 * index;
    const lampX = labelX + 10;
    const y = 174 + 2 * index;
    jewels.push({ ...lamp, at: onPlane(P, labelX - 240, y - 135, .004) });

    const square = (half: number, lift: number): Vec[] => [
      onPlane(P, lampX - 240 - half, y - 135 - half, lift),
      onPlane(P, lampX - 240 + half, y - 135 - half, lift),
      onPlane(P, lampX - 240 + half, y - 135 + half, lift),
      onPlane(P, lampX - 240 - half, y - 135 + half, lift),
    ];
    const rim = square(2, .009);
    const lensSeat = square(1.5, .009);
    const lens = square(1.5, .013);
    join(mesh, square(2.5, 0), rim, [GILT, GOLD, BRONZE, GOLD]);
    join(mesh, rim, lensSeat, [GILT, GOLD, GOLD, GILT]);
    join(mesh, lensSeat, lens, [DARK]);
    face(mesh, lens, DARK, 0, lamp.ink);
  });
}

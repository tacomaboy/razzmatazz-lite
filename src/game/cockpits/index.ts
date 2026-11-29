import { C_FIGHTER, R_HELIOS } from '../races';
import { heliosFighter } from './helios';
import type { CockpitDesign } from './kit';

export const cockpitSeats: readonly (readonly [race: number, cls: number, design: CockpitDesign])[] = [
  [R_HELIOS, C_FIGHTER, heliosFighter],
];

const designs = new Map<number, Map<number, CockpitDesign>>();
for (const [race, cls, design] of cockpitSeats) {
  let seats = designs.get(race);
  if (!seats) { seats = new Map(); designs.set(race, seats); }
  seats.set(cls, design);
}

export function cockpitDesign(race: number, cls: number): CockpitDesign | undefined {
  return designs.get(race)?.get(cls);
}

export function hasCockpitMesh(race: number, cls: number): boolean {
  return !!cockpitDesign(race, cls);
}

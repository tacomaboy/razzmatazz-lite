import { C_FIGHTER, C_SHUTTLE, C_TRANSPORT, R_HELIOS, R_THYREN } from '../races';
import { heliosFighter } from './helios';
import { thyrenFighter, thyrenShuttle, thyrenTransport } from './thyren';
import type { CockpitDesign } from './kit';

export const cockpitSeats: readonly (readonly [race: number, cls: number, design: CockpitDesign])[] = [
  [R_HELIOS, C_FIGHTER, heliosFighter],
  [R_THYREN, C_FIGHTER, thyrenFighter],
  [R_THYREN, C_SHUTTLE, thyrenShuttle],
  [R_THYREN, C_TRANSPORT, thyrenTransport],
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

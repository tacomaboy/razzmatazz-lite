import { C_FIGHTER, C_SHUTTLE, C_TRANSPORT, R_HELIOS, R_OSSAR } from '../races';
import { heliosFighter } from './helios';
import { ossarFighter, ossarShuttle, ossarTransport } from './ossar';
import type { CockpitDesign } from './kit';

export const cockpitSeats: readonly (readonly [race: number, cls: number, design: CockpitDesign])[] = [
  [R_HELIOS, C_FIGHTER, heliosFighter],
  [R_OSSAR, C_FIGHTER, ossarFighter],
  [R_OSSAR, C_SHUTTLE, ossarShuttle],
  [R_OSSAR, C_TRANSPORT, ossarTransport],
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

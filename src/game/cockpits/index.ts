import { C_FIGHTER, C_SHUTTLE, C_TRANSPORT, R_DREYNE, R_HELIOS } from '../races';
import { dreyneFighter, dreyneShuttle, dreyneTransport } from './dreyne';
import { heliosFighter } from './helios';
import type { CockpitDesign } from './kit';

export const cockpitSeats: readonly (readonly [race: number, cls: number, design: CockpitDesign])[] = [
  [R_HELIOS, C_FIGHTER, heliosFighter],
  [R_DREYNE, C_FIGHTER, dreyneFighter],
  [R_DREYNE, C_SHUTTLE, dreyneShuttle],
  [R_DREYNE, C_TRANSPORT, dreyneTransport],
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

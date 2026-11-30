import { C_DESTROYER, C_FIGHTER, C_SHUTTLE, C_TRANSPORT, R_DREYNE, R_HELIOS, R_IXARA, R_KAELOS, R_MORVAK, R_NADIR, R_OSSAR, R_THYREN, R_VEX } from '../races';
import { heliosFighter, heliosShuttle, heliosTransport } from './helios';
import { heliosDestroyer } from './heliosBridge';
import { nadirFighter, nadirShuttle, nadirTransport } from './nadir';
import { nadirDestroyer } from './nadirBridge';
import { vexFighter, vexShuttle, vexTransport } from './vex';
import { vexDestroyer } from './vexBridge';
import { thyrenFighter, thyrenShuttle, thyrenTransport } from './thyren';
import { thyrenDestroyer } from './thyrenBridge';
import { ossarFighter, ossarShuttle, ossarTransport } from './ossar';
import { ossarDestroyer } from './ossarBridge';
import { kaelosFighter, kaelosShuttle, kaelosTransport } from './kaelos';
import { kaelosDestroyer } from './kaelosBridge';
import { dreyneFighter, dreyneShuttle, dreyneTransport } from './dreyne';
import { dreyneDestroyer } from './dreyneBridge';
import { ixaraFighter, ixaraShuttle, ixaraTransport } from './ixara';
import { ixaraDestroyer } from './ixaraBridge';
import type { CockpitDesign } from './kit';
import { morvakFighter, morvakShuttle, morvakTransport } from './morvak';
import { morvakDestroyer } from './morvakBridge';

export const cockpitSeats: readonly (readonly [race: number, cls: number, design: CockpitDesign])[] = [
  [R_HELIOS, C_FIGHTER, heliosFighter],
  [R_HELIOS, C_SHUTTLE, heliosShuttle],
  [R_HELIOS, C_TRANSPORT, heliosTransport],
  [R_HELIOS, C_DESTROYER, heliosDestroyer],
  [R_NADIR, C_FIGHTER, nadirFighter],
  [R_NADIR, C_SHUTTLE, nadirShuttle],
  [R_NADIR, C_TRANSPORT, nadirTransport],
  [R_NADIR, C_DESTROYER, nadirDestroyer],
  [R_VEX, C_FIGHTER, vexFighter],
  [R_VEX, C_SHUTTLE, vexShuttle],
  [R_VEX, C_TRANSPORT, vexTransport],
  [R_VEX, C_DESTROYER, vexDestroyer],
  [R_THYREN, C_FIGHTER, thyrenFighter],
  [R_THYREN, C_SHUTTLE, thyrenShuttle],
  [R_THYREN, C_TRANSPORT, thyrenTransport],
  [R_THYREN, C_DESTROYER, thyrenDestroyer],
  [R_OSSAR, C_FIGHTER, ossarFighter],
  [R_OSSAR, C_SHUTTLE, ossarShuttle],
  [R_OSSAR, C_TRANSPORT, ossarTransport],
  [R_OSSAR, C_DESTROYER, ossarDestroyer],
  [R_KAELOS, C_FIGHTER, kaelosFighter],
  [R_KAELOS, C_SHUTTLE, kaelosShuttle],
  [R_KAELOS, C_TRANSPORT, kaelosTransport],
  [R_KAELOS, C_DESTROYER, kaelosDestroyer],
  [R_DREYNE, C_FIGHTER, dreyneFighter],
  [R_DREYNE, C_SHUTTLE, dreyneShuttle],
  [R_DREYNE, C_TRANSPORT, dreyneTransport],
  [R_DREYNE, C_DESTROYER, dreyneDestroyer],
  [R_IXARA, C_FIGHTER, ixaraFighter],
  [R_IXARA, C_SHUTTLE, ixaraShuttle],
  [R_IXARA, C_TRANSPORT, ixaraTransport],
  [R_IXARA, C_DESTROYER, ixaraDestroyer],
  [R_MORVAK, C_FIGHTER, morvakFighter],
  [R_MORVAK, C_SHUTTLE, morvakShuttle],
  [R_MORVAK, C_TRANSPORT, morvakTransport],
  [R_MORVAK, C_DESTROYER, morvakDestroyer],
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

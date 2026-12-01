import { C_BATTLECRUISER, C_CARRIER, C_CRUISER, C_DESTROYER, C_DREADNOUGHT, C_FIGHTER, C_SHUTTLE, C_TRANSPORT, R_DREYNE, R_HELIOS, R_IXARA, R_KAELOS, R_MORVAK, R_NADIR, R_OSSAR, R_THYREN, R_VEX } from '../races';
import { heliosFighter, heliosShuttle, heliosTransport } from './helios';
import { heliosBattlecruiser, heliosCarrier, heliosCruiser, heliosDestroyer, heliosDreadnought } from './heliosBridge';
import { nadirFighter, nadirShuttle, nadirTransport } from './nadir';
import { nadirBattlecruiser, nadirCarrier, nadirCruiser, nadirDestroyer, nadirDreadnought } from './nadirBridge';
import { vexFighter, vexShuttle, vexTransport } from './vex';
import { vexBattlecruiser, vexCarrier, vexCruiser, vexDestroyer, vexDreadnought } from './vexBridge';
import { thyrenFighter, thyrenShuttle, thyrenTransport } from './thyren';
import { thyrenBattlecruiser, thyrenCarrier, thyrenCruiser, thyrenDestroyer, thyrenDreadnought } from './thyrenBridge';
import { ossarFighter, ossarShuttle, ossarTransport } from './ossar';
import { ossarBattlecruiser, ossarCarrier, ossarCruiser, ossarDestroyer, ossarDreadnought } from './ossarBridge';
import { kaelosFighter, kaelosShuttle, kaelosTransport } from './kaelos';
import { kaelosBattlecruiser, kaelosCarrier, kaelosCruiser, kaelosDestroyer, kaelosDreadnought } from './kaelosBridge';
import { dreyneFighter, dreyneShuttle, dreyneTransport } from './dreyne';
import { dreyneBattlecruiser, dreyneCarrier, dreyneCruiser, dreyneDestroyer, dreyneDreadnought } from './dreyneBridge';
import { ixaraFighter, ixaraShuttle, ixaraTransport } from './ixara';
import { ixaraBattlecruiser, ixaraCarrier, ixaraCruiser, ixaraDestroyer, ixaraDreadnought } from './ixaraBridge';
import type { CockpitDesign } from './kit';
import { morvakFighter, morvakShuttle, morvakTransport } from './morvak';
import { morvakBattlecruiser, morvakCarrier, morvakCruiser, morvakDestroyer, morvakDreadnought } from './morvakBridge';

export const cockpitSeats: readonly (readonly [race: number, cls: number, design: CockpitDesign])[] = [
  [R_HELIOS, C_FIGHTER, heliosFighter],
  [R_HELIOS, C_SHUTTLE, heliosShuttle],
  [R_HELIOS, C_TRANSPORT, heliosTransport],
  [R_HELIOS, C_DESTROYER, heliosDestroyer],
  [R_HELIOS, C_CRUISER, heliosCruiser],
  [R_HELIOS, C_BATTLECRUISER, heliosBattlecruiser],
  [R_HELIOS, C_CARRIER, heliosCarrier],
  [R_HELIOS, C_DREADNOUGHT, heliosDreadnought],
  [R_NADIR, C_FIGHTER, nadirFighter],
  [R_NADIR, C_SHUTTLE, nadirShuttle],
  [R_NADIR, C_TRANSPORT, nadirTransport],
  [R_NADIR, C_DESTROYER, nadirDestroyer],
  [R_NADIR, C_CRUISER, nadirCruiser],
  [R_NADIR, C_BATTLECRUISER, nadirBattlecruiser],
  [R_NADIR, C_CARRIER, nadirCarrier],
  [R_NADIR, C_DREADNOUGHT, nadirDreadnought],
  [R_VEX, C_FIGHTER, vexFighter],
  [R_VEX, C_SHUTTLE, vexShuttle],
  [R_VEX, C_TRANSPORT, vexTransport],
  [R_VEX, C_DESTROYER, vexDestroyer],
  [R_VEX, C_CRUISER, vexCruiser],
  [R_VEX, C_BATTLECRUISER, vexBattlecruiser],
  [R_VEX, C_CARRIER, vexCarrier],
  [R_VEX, C_DREADNOUGHT, vexDreadnought],
  [R_THYREN, C_FIGHTER, thyrenFighter],
  [R_THYREN, C_SHUTTLE, thyrenShuttle],
  [R_THYREN, C_TRANSPORT, thyrenTransport],
  [R_THYREN, C_DESTROYER, thyrenDestroyer],
  [R_THYREN, C_CRUISER, thyrenCruiser],
  [R_THYREN, C_BATTLECRUISER, thyrenBattlecruiser],
  [R_THYREN, C_CARRIER, thyrenCarrier],
  [R_THYREN, C_DREADNOUGHT, thyrenDreadnought],
  [R_OSSAR, C_FIGHTER, ossarFighter],
  [R_OSSAR, C_SHUTTLE, ossarShuttle],
  [R_OSSAR, C_TRANSPORT, ossarTransport],
  [R_OSSAR, C_DESTROYER, ossarDestroyer],
  [R_OSSAR, C_CRUISER, ossarCruiser],
  [R_OSSAR, C_BATTLECRUISER, ossarBattlecruiser],
  [R_OSSAR, C_CARRIER, ossarCarrier],
  [R_OSSAR, C_DREADNOUGHT, ossarDreadnought],
  [R_KAELOS, C_FIGHTER, kaelosFighter],
  [R_KAELOS, C_SHUTTLE, kaelosShuttle],
  [R_KAELOS, C_TRANSPORT, kaelosTransport],
  [R_KAELOS, C_DESTROYER, kaelosDestroyer],
  [R_KAELOS, C_CRUISER, kaelosCruiser],
  [R_KAELOS, C_BATTLECRUISER, kaelosBattlecruiser],
  [R_KAELOS, C_CARRIER, kaelosCarrier],
  [R_KAELOS, C_DREADNOUGHT, kaelosDreadnought],
  [R_DREYNE, C_FIGHTER, dreyneFighter],
  [R_DREYNE, C_SHUTTLE, dreyneShuttle],
  [R_DREYNE, C_TRANSPORT, dreyneTransport],
  [R_DREYNE, C_DESTROYER, dreyneDestroyer],
  [R_DREYNE, C_CRUISER, dreyneCruiser],
  [R_DREYNE, C_BATTLECRUISER, dreyneBattlecruiser],
  [R_DREYNE, C_CARRIER, dreyneCarrier],
  [R_DREYNE, C_DREADNOUGHT, dreyneDreadnought],
  [R_IXARA, C_FIGHTER, ixaraFighter],
  [R_IXARA, C_SHUTTLE, ixaraShuttle],
  [R_IXARA, C_TRANSPORT, ixaraTransport],
  [R_IXARA, C_DESTROYER, ixaraDestroyer],
  [R_IXARA, C_CRUISER, ixaraCruiser],
  [R_IXARA, C_BATTLECRUISER, ixaraBattlecruiser],
  [R_IXARA, C_CARRIER, ixaraCarrier],
  [R_IXARA, C_DREADNOUGHT, ixaraDreadnought],
  [R_MORVAK, C_FIGHTER, morvakFighter],
  [R_MORVAK, C_SHUTTLE, morvakShuttle],
  [R_MORVAK, C_TRANSPORT, morvakTransport],
  [R_MORVAK, C_DESTROYER, morvakDestroyer],
  [R_MORVAK, C_CRUISER, morvakCruiser],
  [R_MORVAK, C_BATTLECRUISER, morvakBattlecruiser],
  [R_MORVAK, C_CARRIER, morvakCarrier],
  [R_MORVAK, C_DREADNOUGHT, morvakDreadnought],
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

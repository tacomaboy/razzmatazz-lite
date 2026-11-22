/**
 * Port actions: everything a pilot does at a base or in the journal that changes the world (buy,
 * sell, fit, accept, repair, launch, ...), as one small interface the menus go through.
 *
 * In single player and on a session's host the world carries an action out at once
 * (World.portDo) and the answer comes straight back. On a guest the mirror world decides nothing:
 * the action is a request to the host, who carries it out with the same World method for that
 * guest's pilot and replies with the line the menu flashes and whether it went through (the
 * pilot's own state follows in the same message). Either way the menu asks through `world.port`
 * and is called back with the result.
 *
 * Arguments are plain numbers so an action travels as it is: a good and a quantity, a hardpoint,
 * a gun's weapon and Mk, and for contracts and side jobs the number the host gave them
 * (World.missionId), since a board's list may have changed by the time the request lands.
 */

export type PortVerb =
  | 'buy' | 'sell'                     // good, quantity
  | 'buyShip'                          // race, class
  | 'paint'                            // finish (metal.ts: stock, gold, chrome)
  | 'upgradeHull'                      // system (outfit.ts), quoted next Mk and hull class
  | 'fitGun'                           // hardpoint, weapon, Mk
  | 'buySpare'                         // weapon, Mk
  | 'fitSpare'                         // hardpoint, spare
  | 'storeGun' | 'upgradeGun' | 'stripGun' // hardpoint
  | 'sellSpare'                        // spare
  | 'acceptMission' | 'takeJob'        // the contract's or the job's number
  | 'abandon' | 'track'                // one of the pilot's own (track 0: none)
  | 'repair' | 'refuel'
  | 'gear'                             // personal gear (gear.ts): kind (0 gun, 1 armour, 2 battery), item
  | 'recharge'                         // top the battery up
  | 'buyRound'                         // what the round costs
  | 'undock';

export const PORT_VERBS: readonly PortVerb[] = [
  'buy', 'sell', 'buyShip', 'paint', 'upgradeHull', 'fitGun', 'buySpare', 'fitSpare', 'storeGun', 'upgradeGun', 'stripGun', 'sellSpare',
  'acceptMission', 'takeJob', 'abandon', 'track', 'repair', 'refuel', 'buyRound', 'undock', 'gear', 'recharge',
];

/** What came of an action: the line for the menu to flash (may be empty), and whether it went through. */
export interface PortResult { text: string; ok: boolean }

export interface PortActions {
  /** Do something for the local pilot; `then` hears the result (at once, or when the host answers). */
  do(verb: PortVerb, args: number[], then?: (r: PortResult) => void): void;
}

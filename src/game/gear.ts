/**
 * Personal gear: what a pilot carries aboard a ship they board (boarding.ts). A gun, a suit of
 * armour and a battery, bought at a port's weapons shop (the ARMS room at military outposts and
 * shipyards) and kept with the pilot (World.pilotState).
 *
 * The battery is charge carried in the suit pack. It powers two things aboard: life support (the
 * SUIT layer that soaks up hits rebuilds itself from it) and energy weapons (each shot draws on
 * it). Slug guns and the pistol need none. Spent charge stays spent until a port tops it up.
 */

export interface GunDef {
  name: string;
  /** Three letters for the party list. */
  tag: string;
  price: number;
  /** Damage per bolt, seconds between shots, bolt speed, bolts per shot and their fan (radians). */
  dmg: number;
  cd: number;
  speed: number;
  pellets: number;
  spread: number;
  /** How long a bolt flies (s): the reach. */
  life: number;
  /** Charge drawn from the battery per shot (0: needs none). */
  draw: number;
  /** Damage dealt to a ship's machines, times dmg (energy bolts burn through casings). */
  wreck: number;
  /** How far the shot is heard (times the pistol's): loud guns bring the crew. */
  noise: number;
  /** The shop's line about it. */
  blurb: string;
}

export const GUNS: GunDef[] = [
  { name: 'PISTOL', tag: 'PST', price: 0, dmg: 10, cd: 0.25, speed: 210, pellets: 1, spread: 0, life: 1.2, draw: 0, wreck: 1, noise: 1, blurb: 'RELIABLE. NEEDS NO POWER' },
  { name: 'CARBINE', tag: 'CRB', price: 1200, dmg: 7, cd: 0.1, speed: 250, pellets: 1, spread: 0.05, life: 1.2, draw: 0, wreck: 1, noise: 1.2, blurb: 'FAST FIRE, LONG REACH' },
  { name: 'SHOTGUN', tag: 'SHG', price: 1600, dmg: 8, cd: 0.7, speed: 200, pellets: 6, spread: 0.32, life: 0.34, draw: 0, wreck: 1, noise: 1.4, blurb: 'SIX SLUGS. CLOSE IN ONLY' },
  { name: 'ARC RIFLE', tag: 'ARC', price: 3800, dmg: 30, cd: 0.5, speed: 330, pellets: 1, spread: 0, life: 1.3, draw: 5, wreck: 2, noise: 0.7, blurb: 'HEAVY ENERGY BOLT. DRAWS 5 CHARGE A SHOT' },
];

export interface ArmorDef {
  name: string;
  price: number;
  /** Damage taken, times. */
  take: number;
  /** Walking speed, times; heavy plate also tires a sprinter sooner (`tire`, times the drain). */
  speed: number;
  tire: number;
  blurb: string;
}

export const ARMORS: ArmorDef[] = [
  { name: 'NO ARMOUR', price: 0, take: 1, speed: 1, tire: 1, blurb: 'A FLIGHT SUIT' },
  { name: 'LIGHT VEST', price: 900, take: 0.85, speed: 1, tire: 1, blurb: '15% LESS DAMAGE' },
  { name: 'COMBAT PLATE', price: 2200, take: 0.7, speed: 0.95, tire: 1.15, blurb: '30% LESS DAMAGE, A LITTLE SLOWER' },
  { name: 'HEAVY ARMOUR', price: 4500, take: 0.55, speed: 0.88, tire: 1.35, blurb: '45% LESS DAMAGE, SLOWER, TIRES SOONER' },
];

export interface BattDef { name: string; price: number; cap: number; blurb: string }

export const BATTS: BattDef[] = [
  { name: 'STANDARD CELL', price: 0, cap: 100, blurb: '100 CHARGE' },
  { name: 'EXTENDED CELL', price: 1400, cap: 200, blurb: '200 CHARGE' },
  { name: 'MILITARY CELL', price: 3200, cap: 350, blurb: '350 CHARGE' },
];

/** Credits per unit of charge at a port. */
export const CHARGE_PRICE = 1;
/** Charge the suit spends rebuilding one point of its SUIT layer. */
export const SUIT_DRAW = 0.4;
/** A battery pack found in a locker aboard. */
export const CELL_PICKUP = 30;

/** A pilot's gear: what is equipped, what else they own (bit i: GUNS[i] / ARMORS[i]), the battery and its charge. */
export interface Gear {
  gun: number;
  armor: number;
  batt: number;
  charge: number;
  guns: number;
  armors: number;
}

export const defaultGear = (): Gear => ({ gun: 0, armor: 0, batt: 0, charge: BATTS[0].cap, guns: 1, armors: 1 });

export const battCap = (g: Gear): number => BATTS[g.batt]?.cap ?? BATTS[0].cap;

/** Equal to the default (an old save's gear): not written, so such a save saves unchanged. */
export function isDefault(g: Gear): boolean {
  const d = defaultGear();
  return g.gun === d.gun && g.armor === d.armor && g.batt === d.batt && Math.round(g.charge) === d.charge && g.guns === d.guns && g.armors === d.armors;
}

/** Gear from a save or the wire, held to what exists (anything missing or odd: the default's). */
export function cleanGear(v: unknown): Gear {
  const d = defaultGear();
  if (!v || typeof v !== 'object') return d;
  const o = v as Record<string, unknown>;
  const int = (x: unknown, lo: number, hi: number, def: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, Math.floor(x))) : def);
  const guns = int(o.guns, 0, (1 << GUNS.length) - 1, 1) | 1, armors = int(o.armors, 0, (1 << ARMORS.length) - 1, 1) | 1;
  const gun = int(o.gun, 0, GUNS.length - 1, 0), armor = int(o.armor, 0, ARMORS.length - 1, 0);
  const batt = int(o.batt, 0, BATTS.length - 1, 0);
  const charge = typeof o.charge === 'number' && Number.isFinite(o.charge) ? Math.max(0, Math.min(BATTS[batt].cap, o.charge)) : BATTS[batt].cap;
  return { gun: guns & (1 << gun) ? gun : 0, armor: armors & (1 << armor) ? armor : 0, batt, charge, guns, armors };
}

/**
 * Which ports have a weapons shop: military outposts and shipyards (station types 1 and 3), and pirate
 * dens (7: painted, for the day a den lets pilots dock). Not planets.
 */
export const sellsArms = (st: { planet?: unknown; def: { type: number } }): boolean => !st.planet && (st.def.type === 1 || st.def.type === 3 || st.def.type === 7);

/** What topping the battery up costs. */
export const chargeCost = (g: Gear): number => Math.ceil(Math.max(0, battCap(g) - g.charge) * CHARGE_PRICE);

/**
 * The shop: buy (or, if owned, equip) item `i` of kind `k` (0 a gun, 1 armour, 2 a battery: a new
 * cell comes charged, and the old one is traded in). Returns the shop's line and whether credits
 * moved or the gear changed.
 */
export function shopGear(p: { credits: number; gear: Gear }, k: number, i: number, shop = true): { text: string; ok: boolean } {
  const g = p.gear;
  const owns = (k === 0 && (g.guns & (1 << i)) !== 0) || (k === 1 && (g.armors & (1 << i)) !== 0);
  if (!shop && !owns) return { text: 'BUY IT AT A WEAPONS SHOP', ok: false };
  if (k === 0 || k === 1) {
    const list = k === 0 ? GUNS : ARMORS, def = list[i];
    if (!def) return { text: '', ok: false };
    const owned = k === 0 ? g.guns : g.armors, now = k === 0 ? g.gun : g.armor;
    if (now === i) return { text: `${def.name} IS ALREADY EQUIPPED`, ok: false };
    if (!(owned & (1 << i))) {
      if (p.credits < def.price) return { text: `NEED ${def.price - p.credits} MORE CR`, ok: false };
      p.credits -= def.price;
      if (k === 0) g.guns |= 1 << i; else g.armors |= 1 << i;
      if (k === 0) g.gun = i; else g.armor = i;
      return { text: `BOUGHT ${def.name}`, ok: true };
    }
    if (k === 0) g.gun = i; else g.armor = i;
    return { text: `${def.name} EQUIPPED`, ok: true };
  }
  if (k === 2) {
    const def = BATTS[i];
    if (!def) return { text: '', ok: false };
    if (i === g.batt) return { text: `YOU CARRY A ${def.name}`, ok: false };
    if (i < g.batt) return { text: 'YOUR CELL IS BETTER THAN THAT', ok: false };
    if (p.credits < def.price) return { text: `NEED ${def.price - p.credits} MORE CR`, ok: false };
    p.credits -= def.price;
    g.batt = i;
    g.charge = def.cap;
    return { text: `FITTED A ${def.name} - FULLY CHARGED`, ok: true };
  }
  return { text: '', ok: false };
}

/** Top the battery up, as far as the purse goes. */
export function rechargeGear(p: { credits: number; gear: Gear }): { text: string; ok: boolean } {
  const g = p.gear, cap = battCap(g), need = cap - g.charge;
  if (need < 0.5) return { text: 'BATTERY IS FULL', ok: false };
  const units = Math.min(need, Math.floor(p.credits / CHARGE_PRICE));
  if (units < 1) return { text: `NEED ${Math.ceil(CHARGE_PRICE)} CR`, ok: false };
  p.credits -= Math.ceil(units * CHARGE_PRICE);
  g.charge = Math.min(cap, g.charge + units);
  return { text: units >= need ? 'BATTERY CHARGED' : `CHARGED ${Math.round(units)} - ALL YOU COULD AFFORD`, ok: true };
}

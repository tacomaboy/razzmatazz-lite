/**
 * Bar talk: what the barkeep of each race says, and the gossip they pass on.
 * Trade tips and trouble reports are worked out from the live sector (prices,
 * raiders on the scopes, where the den is), so a drink is worth the detour.
 * Lines use only the glyphs the 3x5 font has.
 */
import type { Station, World } from '../game/world';
import { ROLE_PIRATE } from '../game/world';
import { GOODS } from '../game/economy';
import { RACES, factionName } from '../game/races';
import { RACE_LOOKS, type Look } from './portraits';

export interface BarVoice {
  /** Said as the pilot walks in. */
  greet: string[];
  /** Lead-in to a trade tip. */
  trade: string;
  /** Lead-in to the trouble report. */
  trouble: string;
  /** Thanks for a round bought for the house. */
  round: string;
  /** The pilot cannot pay for the round. */
  broke: string;
  /** Gossip about their own people. */
  lore: string[];
  /** Lead-in to a side job, and what they say when there is none. */
  work: string;
  noWork: string;
  bye: string;
}

/** Index = race id. */
export const BAR_VOICES: BarVoice[] = [
  { // HELIOS
    greet: ['SIT, PILOT. EVEN THE SUN RESTS AT DUSK.', 'A DRINK UNDER THE LIGHT? IT IS PERMITTED.'],
    trade: 'THE BRIGHTLINE FACTORS TALK TOO FREELY IN HERE.',
    trouble: 'THE GUARD KEEPS THE LANES. MOSTLY.',
    round: 'GENEROUS. THE LIGHT NOTES SUCH THINGS.',
    broke: 'YOUR PURSE IS IN SHADOW, PILOT.',
    lore: [
      'THE SOLARIS ORDER SAYS OUR STAR HAS TEN THOUSAND YEARS LEFT. THE GUARD PLANS FOR NINE.',
      'THE SUNBREAKER CORSAIRS WERE GUARD ONCE. THEY KEPT THE SHIPS AND LOST THE FAITH.',
    ],
    work: 'THERE IS HONEST WORK, FOR THE WILLING.',
    noWork: 'NO ONE HAS ASKED FOR A PILOT TONIGHT.',
    bye: 'WALK IN THE LIGHT.',
  },
  { // NADIR
    greet: ['DRINK IS RATIONED. TALK IS FREE. BARELY.', 'SIT. BREATHE. BOTH COST LESS IN HERE.'],
    trade: 'NUMBERS. LISTEN ONCE.',
    trouble: 'THE DARK IS NEVER EMPTY.',
    round: 'UNUSUAL. THE COMPACT WILL HEAR OF IT.',
    broke: 'NO CREDIT. NO ROUND.',
    lore: [
      'THE NULL CHURCH PRAYS TO NOTHING. NOTHING ANSWERS. THEY CALL THAT PROOF.',
      'UNDERTOW CUTS AIR LINES TO MAKE A POINT. WE REMEMBER WHO BREATHED LAST.',
    ],
    work: 'A JOB. LISTEN ONCE.',
    noWork: 'NOTHING. ASK LATER.',
    bye: 'KEEP YOUR SEALS TIGHT.',
  },
  { // VEX
    greet: ['KHT. SOFT-SHELL DRINKS? FAST, THEN.', 'TICK-TICK. SIT. FEED. TALK.'],
    trade: 'KHT-KHT. THE HEX BROKERS WHISPER. I LISTEN.',
    trouble: 'PREY AND HUNTERS. ALWAYS BOTH.',
    round: 'KHT! THE BROOD DRINKS! YOU HUNT WELL.',
    broke: 'HSSS. EMPTY CLAWS.',
    lore: [
      'THE ROGUE CLUTCH HATCHED IN THE WRONG NEST. NOW THEY RAID THEIR OWN.',
      'SWARM FLEET NEVER TURNS BROADSIDE. IF A VEX SHOWS YOU HER FLANK, YOU ARE ALREADY CAUGHT.',
    ],
    work: 'KHT. PREY FOR HIRE. LISTEN.',
    noWork: 'NO HUNTS TONIGHT. HSSS.',
    bye: 'HUNT FAST.',
  },
  { // OSSAR
    greet: ['PULL UP A BENCH. IT WILL HOLD YOU.', 'A DRINK. HEAVY POUR. SIT.'],
    trade: 'THE FORGE CARTEL MOVES TONNAGE. HERE IS WHERE.',
    trouble: 'CRACKS SHOW, IF YOU LOOK.',
    round: 'A SOLID GESTURE. STONE REMEMBERS.',
    broke: 'YOUR PURSE IS HOLLOW ROCK.',
    lore: [
      'WE HOLLOWED OUT A MOON FOR THE IRON COMPACT ONCE. IT STILL RINGS WHEN YOU HIT IT.',
      'THE RUST RAIDERS FLY HULLS WE CONDEMNED. THAT TELLS YOU ABOUT THEIR JUDGEMENT.',
    ],
    work: 'WORK. HEAVY WORK. IT PAYS.',
    noWork: 'THE BOARD IS BARE AS BEDROCK.',
    bye: 'STAND FIRM.',
  },
  { // THYREN
    greet: ['REST YOUR ROOTS A WHILE.', 'THE SAP IS SWEET THIS SEASON. SIT.'],
    trade: 'THE TENDRIL MARKETS MURMUR. LISTEN.',
    trouble: 'BLIGHT COMES ON QUIET WINDS.',
    round: 'A KIND SEEDING. IT WILL BE REMEMBERED.',
    broke: 'DRY SOIL, PILOT.',
    lore: [
      'OUR SHIPS ARE GROWN, NOT BUILT. A WOUNDED ONE REMEMBERS WHO CUT IT.',
      'THE BLIGHT SECT SAYS ROT IS HOLY. WE PRUNE THEM WHEN WE CAN.',
    ],
    work: 'A SEED OF WORK HAS DRIFTED IN.',
    noWork: 'NOTHING GROWS HERE TONIGHT.',
    bye: 'GROW WELL.',
  },
  { // KAELOS
    greet: ['YOUR ORDER WILL BE RECORDED. SIT.', 'CONVERSATION 9,204. BEGIN.'],
    trade: 'THE FACET LEDGERS ARE PUBLIC, IF YOU CAN READ THEM.',
    trouble: 'INCIDENT REPORTS, CURRENT CYCLE.',
    round: 'GENEROSITY: LOGGED. PERMANENTLY.',
    broke: 'INSUFFICIENT FUNDS. ALSO LOGGED.',
    lore: [
      'THE DEEP CANTORS SING EVERY NAME WE HAVE LOST. THE SONG TAKES ELEVEN DAYS NOW.',
      'THE FRACTURE CELL WANTS THE ARCHIVE ERASED. IMAGINE FEARING YOUR OWN MEMORY.',
    ],
    work: 'ONE OPEN REQUEST ON FILE.',
    noWork: 'NO REQUESTS ON FILE.',
    bye: 'YOU WILL BE REMEMBERED.',
  },
  { // MORVAK
    greet: ['SIT, SIT! THE STOOL ONLY WOBBLES A LITTLE!', 'DRINKS! SOME OF THEM EVEN LEGAL!'],
    trade: 'OH, I HEAR THINGS! PRICES, MOSTLY!',
    trouble: 'TROUBLE? TROUBLE IS JUST SALVAGE THAT STILL SHOOTS!',
    round: 'A ROUND! YOU, I LIKE! EVERYBODY LIKES YOU NOW!',
    broke: 'NO CREDITS? I TAKE SCRAP. NOT YOURS, THOUGH.',
    lore: [
      'THE WRECK BARONS BOUGHT A WHOLE BATTLE ONCE. BOTH SIDES. BEFORE IT HAPPENED.',
      'THE MENDED SAY EVERY SHIP HAS A SOUL. I SAY EVERY SHIP HAS A RESALE VALUE.',
    ],
    work: 'WORK? ALWAYS! SOME OF IT SURVIVABLE!',
    noWork: 'ALL OUT OF TROUBLE! COME BACK LATER!',
    bye: 'COME BACK WHEN SOMETHING BREAKS!',
  },
  { // DREYNE
    greet: ['DO SIT. THE GOOD VINTAGE IS FOR MEMBERS, BUT DO SIT.', 'A DRINK? HOW DELIGHTFULLY ORDINARY.'],
    trade: 'ONE HEARS THINGS AT THE BETTER TABLES.',
    trouble: 'UNPLEASANTNESS? WE PREFER THE WORD EXPOSURE.',
    round: 'HOW GENEROUS. WE SHALL PUT IT ABOUT THAT YOU HAVE TASTE.',
    broke: 'OH DEAR. PERHAPS WATER?',
    lore: [
      'THE VELVET SYNDICATE ROBS ONLY THOSE WHO BANK ELSEWHERE. ONE HARDLY CALLS THAT PIRACY.',
      'HALF THE WARSHIPS OUT THERE ARE MORTGAGED TO A DREYNE HOUSE. THE OTHER HALF ARE OVERDUE.',
    ],
    work: 'A DISCREET MATTER, FOR A DISCREET PILOT.',
    noWork: 'NOTHING SUITABLE, I AM AFRAID.',
    bye: 'DO MIND THE INTEREST.',
  },
  { // IXARA
    greet: ['UNIT MAY SIT. WE WILL PROVIDE FLUID.', 'WE POUR. YOU DRINK. THIS IS HARMONY.'],
    trade: 'WE HEAR ALL MARKETS AT ONCE.',
    trouble: 'DISCORD DETECTED IN THIS SECTOR.',
    round: 'UNIT SHARES. SHARING IS ALMOST COHERENCE.',
    broke: 'UNIT LACKS RESOURCES. WE NOTICED.',
    lore: [
      'THE DRIFT FRAGMENT WENT SILENT YEARS AGO. SOMETIMES WE STILL HEAR IT HUMMING, ALONE.',
      'A SINGLE IXARA IS A MALFUNCTION. THAT IS WHY WE NEVER SEND JUST ONE SHIP.',
    ],
    work: 'A TASK REQUIRES A SINGULAR UNIT.',
    noWork: 'NO TASKS. ALL IS COHERENT.',
    bye: 'REMAIN COHERENT.',
  },
];

/** Spacers' wisdom any barkeep will pass on: each one is a real rule of the game. */
const TIPS = [
  'A WARSHIP WITH HER SHIELDS DOWN CAN BE BOARDED. GET IN CLOSE AND SLOW. INSIDE, KILL HER ENGINES OR HER GUNS, OR TAKE THE BRIDGE.',
  'BLOW A REACTOR FROM THE INSIDE AND YOU HAVE HALF A MINUTE TO REACH YOUR AIRLOCK. PILOTS HAVE DIED COUNTING.',
  'SOME WORLDS HAVE PORTS ON THE SURFACE. FLY OVER SLOW AND SET HER DOWN. DIRTSIDE PRICES ARE NOT STATION PRICES.',
  'MISSILES WANT A LOCK, AND A LOCK WANTS TIME. BIG HULLS LOCK FAST. FIGHTERS MAKE YOU WAIT.',
  'INSIDE A NEBULA NOTHING LOCKS ON TO YOU. NOTHING OF YOURS LOCKS EITHER.',
  'THE NAV COMPUTER WILL WARP YOU ACROSS A SECTOR, BUT NOT WITH HOSTILES ON YOUR TAIL.',
  'CAPITAL SHIPS TURN LIKE MOONS. STAY IN THE ARCS THEIR TURRETS CANNOT REACH.',
  'MILITARY OUTPOSTS PATCH A HULL CHEAPER THAN ANYONE. THEY GET THE PRACTICE.',
  'CONTRABAND PAYS BEST WHERE THE PATROLS ARE THICKEST. FUNNY, THAT.',
  'A CARRIER IS ONLY AS DANGEROUS AS HER WING. KILL THE FIGHTERS FIRST, OR DO NOT START.',
];

const COMPASS = ['NORTH', 'NORTH-EAST', 'EAST', 'SOUTH-EAST', 'SOUTH', 'SOUTH-WEST', 'WEST', 'NORTH-WEST'];

function bearing(dx: number, dy: number): string {
  // Heading convention: 0 = north (+y), clockwise.
  const a = Math.atan2(dx, dy);
  return COMPASS[((Math.round(a / (Math.PI / 4)) % 8) + 8) % 8];
}

/** The barkeep's face: the race's look in an apron (so it is not the quartermaster again). */
export function barLook(race: number): Look {
  const base = RACE_LOOKS[race] ?? RACE_LOOKS[0];
  const look: Look = { ...base, coat: 0x4a3a2c, trim: 0xe8dcc0, extras: [...base.extras] };
  if (race === 0) { look.hairStyle = 'long'; look.extras = ['beard']; }
  if (race === 7) { look.hairStyle = 'bun'; look.extras = ['glasses']; }
  return look;
}

/**
 * The best run from here, or the best thing to bring here, inside this sector.
 * `n` alternates between the two so repeat questions get a second answer.
 */
export function tradeTip(world: World, st: Station, n: number): string {
  type Run = { good: number; other: Station; here: number; there: number; margin: number };
  let out = null as Run | null, inn = null as Run | null;
  const sHere = world.local.standing[st.def.race];
  for (const o of world.stations) {
    if (o === st || !o.lawful) continue;
    const sThere = world.local.standing[o.def.race];
    for (let g = 0; g < GOODS.length; g++) {
      if (st.market.stock[g] > 0) {
        const here = st.market.buyPrice(g, sHere), there = o.market.sellPrice(g, sThere);
        if (!out || there - here > out.margin) out = { good: g, other: o, here, there, margin: there - here };
      }
      if (o.market.stock[g] > 0) {
        const there = o.market.buyPrice(g, sThere), here = st.market.sellPrice(g, sHere);
        if (!inn || here - there > inn.margin) inn = { good: g, other: o, here, there, margin: here - there };
      }
    }
  }
  const sayOut = out && out.margin > 0 ? `BUY ${GOODS[out.good]} HERE AT ${out.here}. ${out.other.def.name} PAYS ${out.there}.` : '';
  const sayIn = inn && inn.margin > 0 ? `${inn.other.def.name} SELLS ${GOODS[inn.good]} AT ${inn.there}. WE PAY ${inn.here}.` : '';
  const pick = n % 2 === 0 ? sayOut || sayIn : sayIn || sayOut;
  return pick || 'NOTHING IN THIS SECTOR IS WORTH HAULING TODAY. TRY THE NEXT GATE.';
}

/** Who is raiding this sector, how many are out there right now, and where they nest. */
export function troubleReport(world: World, st: Station): string {
  const def = world.sector.def;
  const raiders = world.ships.filter((s) => s.alive && s.role >= ROLE_PIRATE).length;
  const gang = def.pirates.length ? factionName(def.pirates[0], 'pirate').toUpperCase() : '';
  const parts: string[] = [];
  parts.push(def.threat <= 0 ? 'THIS IS A SAFE SECTOR, AS SECTORS GO.' : `THREAT LEVEL ${def.threat} OUT THERE.`);
  if (raiders > 0) parts.push(`${raiders} ${raiders === 1 ? 'RAIDER' : 'RAIDERS'} ON THE SCOPES RIGHT NOW${gang ? `, ${RACES[def.pirates[0]].name} ${gang}` : ''}.`);
  else parts.push(gang ? `THE ${gang} WORK THESE LANES, BUT THE SCOPES ARE CLEAR.` : 'THE SCOPES ARE CLEAR.');
  const di = world.sector.denIndex;
  if (di >= 0 && world.stations[di]) {
    const den = world.stations[di];
    const k = (Math.hypot(den.x - st.x, den.y - st.y) / 1000).toFixed(1);
    parts.push(`THEIR DEN SITS ${k}K TO THE ${bearing(den.x - st.x, den.y - st.y)}.`);
  }
  return parts.join(' ');
}

/** A piece of gossip: the race's own lore and spacers' tips, in turn. */
export function rumour(race: number, n: number): string {
  const v = BAR_VOICES[race] ?? BAR_VOICES[0];
  return n % 3 === 1 ? v.lore[Math.floor(n / 3) % v.lore.length] : TIPS[(n * 7 + race * 3) % TIPS.length];
}

/** What a round for the house costs. */
export const ROUND_COST = 25;

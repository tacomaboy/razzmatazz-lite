/**
 * The storyline: "The Inheritance".
 *
 * Razz, a small-time courier who scrapes by hauling other people's cargo, is woken by a call
 * from an estate attorney (the opening scenes, src/ui/opening.ts): Razz's estranged uncle,
 * Corwin Vann, has died in a "docking accident" nobody believes, and has left Razz a modest sum
 * and a sealed personal case from his ship. Inside the case is an encrypted data shard, and the
 * story turns on it.
 *
 * The story is a graph of beats over five chapters, each driven by a contact on the comms
 * channel. A beat names what comes next, and where the story goes can depend on its flags (set
 * by Razz's replies, by the opening, and by how earlier beats turned out) and on whether the
 * beat's mission succeeded or failed. Missions can fail without ending the game: a tail gets
 * away, the Combine wins a race, someone Razz is escorting is shot down, Razz is shot down in a
 * story fight. Failure leads somewhere else, never to a retry. Every route ends in one of five
 * endings. Each outcome sets a flag of its own ('tail:fail', 'ashgrave:captured', ...) that later
 * lines can echo.
 *
 * After a contact has spoken, Razz can answer with one of a few replies. Each draws its own
 * response; some carry consequences (credits paid or received, standing, flags that later lines
 * remember) and some change the route.
 */
import { SPREAD } from '../world/sector';

/** ('hive': go down into a planet's hive on foot and carry out what is sealed in its heart; the world reports 'uncovered'.) */
/** ('trench': fly the Seam on the Spindle and hit the Bellows while it is open (game/trench.ts); the world reports 'vent' or 'woke'.) */
export type Trigger = 'talk' | 'station' | 'pirates' | 'planet' | 'boss' | 'escort' | 'hive' | 'trench';
/** Who a beat sends in once its contact has finished talking. */
/** ('swarm' and 'brood': bugs over a hive world, bugs.ts; they come only once Razz is down on its surface.) */
export type Spawn = 'tail' | 'enforcers' | 'boss' | 'hauler' | 'vip' | 'swarm' | 'brood';
/** A condition on the story's flags: 'flag', '!flag', terms joined with '&', alternatives with '|'. */
export type Cond = string;
/** A line on the channel, said only when its condition holds. */
export type Line = string | { if: Cond; say: string };
/** Where the story goes: a beat id, or the first branch whose condition holds (the last should have none). */
export type Route = string | { if?: Cond; to: string }[];
export type Outcome = 'ok' | 'fail' | 'captured';

export interface Contact {
  name: string;
  color: number;
}

export const CONTACTS: Record<string, Contact> = {
  mara: { name: 'MARA VANN', color: 0xf2d36b },
  deacon: { name: 'DEACON', color: 0x8fe08a },
  reyes: { name: 'CMDR REYES', color: 0x8ab4ff },
  locke: { name: 'DR SENA LOCKE', color: 0x6ff3ff },
  halvarn: { name: 'HALVARN', color: 0xff6a5a },
  tallow: { name: 'MOTHER TALLOW', color: 0xe0943a },
  // The opening's two speakers.
  telk: { name: 'AMBROSE TELK', color: 0xd8c890 },
  razz: { name: 'RAZZ', color: 0xffa860 },
};

/** Something Razz can say back, and how the contact answers. */
export interface Choice {
  text: string;
  reply: Line[];
  /** Offered only when this holds. */
  if?: Cond;
  /** Credits received, or (negative) paid: a payment is offered only when Razz can make it. */
  credits?: number;
  /** [race id, standing change]. */
  standing?: [number, number];
  /** Flags this answer sets. */
  set?: string[];
  /** On a 'talk' beat: where the story goes after this answer, instead of the beat's own `next`. */
  go?: string;
  /** What the journal's record keeps of it. */
  log?: string;
}

export interface Beat {
  id: string;
  chapter: number;
  chapterTitle: string;
  title: string;
  contact: string;
  objective: string;
  trigger: Trigger;
  /** Station or planet name for 'station' / 'planet' / 'hive' triggers (for 'escort', where the escorted ship waits). */
  target?: string;
  /** The sector the beat is played in, when it is not ORIGIN REACH (the waypoint leads there by the gates). */
  sector?: number;
  /** Kills needed for 'pirates' (of the ships the beat sends in). */
  amount?: number;
  spawn?: Spawn;
  /** How far along the story this is, on the original twelve-beat scale (jump routes open by it). */
  stage: number;
  lines: Line[];
  /** Replies offered once the contact has finished speaking. */
  choices?: Choice[];
  /** Where it goes on success (a 'talk' beat: once the conversation is over). */
  next?: Route;
  /** Where it goes on failure. */
  fail?: Route;
  /** Where it goes when the boss is captured rather than destroyed (default: `next`). */
  captured?: Route;
  /** Seconds of flight time to do it in, counted once the contact has finished. */
  limit?: number;
  /** Being shot down while the mission is under way fails it. */
  failOnDeath?: boolean;
  /** What the HUD says when it fails on its own terms (the clock ran out, the ship you guard was lost). */
  failText?: string;
  /** The journal's record of how it went. */
  log?: string;
  logFail?: string;
  logCaptured?: string;
  /** An ending: its title. The story is over once this beat is. */
  ending?: string;
  /** For an ending: the journal's summary of how things stand. */
  epilogue?: string;
  /** For an ending: what the summary adds when Corwin's recorder came out of the hive ('hive:proof'). */
  proof?: string;
}

const R_HELIOS = 0;

const CH1 = 'THE INHERITANCE', CH2 = 'OLD DEBTS', CH3 = 'THE OFFICER', CH3B = 'THE BROKER', CH4 = 'THE DISCOVERY', CH5 = 'THE RECKONING';

export const BEATS: Beat[] = [
  // ---- Chapter 1 --------------------------------------------------------------------------
  {
    id: 'call', chapter: 1, chapterTitle: CH1, title: 'A VOICE FROM THE ESTATE', contact: 'mara', stage: 0,
    objective: "Answer Mara Vann's transmission.", trigger: 'talk',
    lines: [
      "Razz? This is Mara Vann. You don't know me, but the attorney will have told you about Corwin.",
      { if: 'cold', say: "Telk says you two hadn't spoken in years. Corwin knew that. He named you anyway." },
      { if: 'warm', say: 'Telk says you took the news hard. Good. Somebody should have.' },
      { if: 'doubt', say: "Telk says you didn't buy the accident. Good instincts. Neither do I." },
      "That case of his isn't a keepsake. There's an encrypted shard inside, and people are already asking about it.",
      "His 'docking accident' was no accident. Keep your head down and hear me out.",
    ],
    choices: [
      { text: 'WHO ARE YOU TO CORWIN?', reply: ["His niece. Your cousin, technically. We'd have met at the funeral, if there'd been one.", 'He trusted me with his secrets. Now I am trusting you.'] },
      { text: "WHAT'S ON THE SHARD?", reply: ["I don't know, and that scares me. It's locked with an old smuggler's cipher.", 'Corwin flew cargo with a man called Deacon. If anyone can read it, he can.'] },
      { if: 'suspicious', text: 'TELK WAS HIDING SOMETHING.', reply: ['Ambrose Telk is a frightened little man with a very long client list.', "I'll find out who else is on it. You look after that case."] },
      { if: '!suspicious', text: "I'M JUST A COURIER. FIND SOMEONE ELSE.", reply: ["Whoever killed Corwin won't care what you are. The shard is on your ship.", "You're in this whether you like it or not. I'm sorry."] },
    ],
    next: 'deacon_meet',
  },
  {
    id: 'deacon_meet', chapter: 1, chapterTitle: CH1, title: "THE ONLY MAN WHO'LL TALK", contact: 'mara', stage: 1,
    objective: 'Fly to TradingPost Alpha to meet Deacon.', trigger: 'station', target: 'TRADINGPOST ALPHA',
    lines: [
      "Corwin's old smuggling partner, Deacon, is lying low at TradingPost Alpha.",
      "He's slippery, but he owes Corwin. He's the only one who knows what the shard unlocks.",
    ],
    choices: [
      { text: 'WHY WOULD DEACON HELP ME?', reply: ['He owes Corwin his life. Twice. Remind him of the Korrex run if he gets cagey.'], set: ['knows_korrex'] },
      { text: 'ANY ADVICE?', reply: ["Don't say the word 'shard' on an open channel. And don't let him sell you anything."] },
    ],
    next: 'deacon_price',
  },

  // ---- Chapter 2 --------------------------------------------------------------------------
  {
    id: 'deacon_price', chapter: 2, chapterTitle: CH2, title: "DEACON'S PRICE", contact: 'deacon', stage: 2,
    objective: 'Hear Deacon out over the channel.', trigger: 'talk',
    lines: [
      "Corwin's kin, asking questions. That's how people end up as debris.",
      'Fine. Corwin was hauling sealed cargo for someone dangerous. Your shard is the only key to the manifest.',
      "But I don't stick my neck out for strangers, Razz. Give me a reason.",
    ],
    choices: [
      { if: 'knows_korrex', text: 'REMEMBER THE KORREX RUN?', reply: ['...Low blow, kid. He hauled me out of that wreck with his own two hands.', 'Alright. For Corwin.'], set: ['deacon_trust'], log: 'REMINDED DEACON OF THE KORREX RUN.' },
      { if: '!knows_korrex', text: 'CORWIN WOULD HAVE HELPED YOU.', reply: ["He would have. He did, more than once. Don't make me feel it.", 'Alright. For Corwin.'], set: ['deacon_trust'], log: "APPEALED TO DEACON FOR CORWIN'S SAKE." },
      { text: 'TALK, OR THE COMBINE HEARS WHERE YOU ARE.', reply: ["...You're colder than he ever was.", "Fine. You'll get your help. And I'll remember how I got asked."], set: ['deacon_threat'], log: 'THREATENED TO SELL DEACON OUT.' },
      { text: "WHAT'S IN IT FOR ME?", reply: ["Ha. Corwin's kin after all. Here's an advance on the trouble. Don't drink it."], credits: 300, set: ['deacon_paid'], log: 'TOOK AN ADVANCE FROM DEACON.' },
    ],
    next: 'tail',
  },
  {
    id: 'tail', chapter: 2, chapterTitle: CH2, title: 'SHAKE THE TAIL', contact: 'deacon', stage: 3,
    objective: 'Destroy the ship shadowing you before it reports in.', trigger: 'pirates', amount: 1, spawn: 'tail',
    limit: 100, failOnDeath: true, failText: 'THE SHADOW GOT AWAY',
    lines: [
      "There's a ship shadowing the trade lane, and it didn't get there by accident.",
      "If it reports in, we're both finished. Burn it out of the sky. You've got about a minute and a half.",
      { if: 'ship_fighter', say: 'Good thing you fly something with teeth.' },
      { if: 'ship_transport', say: 'In that Ossar brick? Turn early and shoot straight.' },
      { if: 'ship_warship', say: 'In a warship? Then this will be short. Just catch it before it jumps.' },
    ],
    choices: [
      { text: "WHO'S FLYING IT?", reply: ['No transponder, no colors. That means money, not pirates.'] },
      { text: 'CONSIDER IT DONE.', reply: ["Good. Don't let it run. Once it jumps, my face is on a Combine desk."] },
    ],
    next: 'manifest_lead', fail: 'deacon_burned',
    log: 'BURNED THE TAIL BEFORE IT REPORTED IN.', logFail: 'THE TAIL GOT AWAY. DEACON WAS EXPOSED AND FLED.',
  },
  {
    id: 'manifest_lead', chapter: 2, chapterTitle: CH2, title: 'THE IMPOUNDED MANIFEST', contact: 'deacon', stage: 4,
    objective: 'Take the trail to Outpost Korrex.', trigger: 'station', target: 'OUTPOST KORREX',
    lines: [
      "Alright, you've earned it. The Navy impounded Corwin's last manifest before he died.",
      'Only Commander Reyes at Outpost Korrex can pull it. Fair warning: Reyes hates smugglers.',
      { if: 'deacon_threat', say: 'And kid? Next time you threaten me, do it to my face. Corwin always did.' },
      { if: 'deacon_trust', say: "Corwin would be glad it was you. Don't tell him I said so. ...You know what I mean." },
    ],
    choices: [
      { text: 'WILL REYES ARREST ME?', reply: ["Not if you're polite and your hold is clean. Dump anything you wouldn't want scanned."] },
      { text: 'YOU COMING WITH ME?', reply: ["To a Navy outpost? I'd rather kiss a reactor. You're on your own, kid."] },
    ],
    next: 'reyes',
  },
  {
    id: 'deacon_burned', chapter: 2, chapterTitle: CH2, title: 'BURNED', contact: 'deacon', stage: 4,
    objective: 'Find the data broker at Sunbreaker Den.', trigger: 'station', target: 'SUNBREAKER DEN',
    lines: [
      "That tail made it home. They've got my face, my ship and my berth. I'm gone, kid.",
      { if: 'deacon_threat', say: 'Funny. You threatened to sell me out, and somebody beat you to it.' },
      "Reyes won't touch you now you've been seen with me. The manifest will have to come in the back door.",
      'Mother Tallow, at Sunbreaker Den. She buys everything and sells it back worse. Watch your purse.',
    ],
    choices: [
      { text: "I'M SORRY, DEACON.", reply: ["Don't be. I've run before. I'm good at it.", "Stay alive. Corwin would want that, and I'd hate to agree with him."] },
      { text: 'WHERE WILL YOU GO?', reply: ["If I told you, it wouldn't be a hiding place."] },
    ],
    next: 'broker',
  },

  // ---- Chapter 3: Commander Reyes, or the back door ---------------------------------------
  {
    id: 'reyes', chapter: 3, chapterTitle: CH3, title: "REYES' TERMS", contact: 'reyes', stage: 5,
    objective: 'Convince Commander Reyes to release the file.', trigger: 'talk',
    lines: [
      "Corwin Vann's manifest. Classified over my head, and I resent that.",
      "So you're Corwin's kin. Razz, is it? Tell me why I should hand his file to a courier.",
    ],
    choices: [
      { text: 'I WANT JUSTICE FOR CORWIN.', reply: ["Justice is what I'm paid for. An honest answer. That's rare in this office.", "Here: a decrypted fragment. Coordinates near Graxis. You didn't get it from me."], standing: [R_HELIOS, 5], set: ['reyes_honest'], log: 'TOLD COMMANDER REYES THE TRUTH.' },
      { text: 'I CAN MAKE IT WORTH YOUR WHILE.', reply: ['Bribing a Hegemony officer is a crime, courier.', '...Leave it on the console. Your fragment: Graxis. We never spoke.'], credits: -500, standing: [R_HELIOS, -3], set: ['reyes_bribed'], log: 'BRIBED COMMANDER REYES (500 CR).' },
      { text: 'WHO CLASSIFIED IT?', reply: ['Combine liaisons. Brightline money, Navy seals. Make of that what you will.', "Take the fragment. Coordinates near Graxis. Somebody should look, and it can't be me."], set: ['reyes_asked'], log: 'LEARNED THE COMBINE BURIED THE FILE.' },
    ],
    next: 'archivist',
  },
  {
    id: 'broker', chapter: 3, chapterTitle: CH3B, title: 'MOTHER TALLOW', contact: 'tallow', stage: 5,
    objective: 'Deal with Mother Tallow for the manifest.', trigger: 'talk',
    lines: [
      "Corwin Vann's little courier. I wondered when you'd wash up at my door.",
      'I have his manifest, dear. Navy seals are only wax, and wax melts.',
      'The Hegemony watches who drinks at my den, mind. Doing business here will cost you with them.',
    ],
    choices: [
      { text: 'NAME YOUR PRICE.', reply: ["Six hundred, and a little of the Hegemony's goodwill. Pleasure doing business.", "The fragment points at Graxis. Don't tell anyone where you bought it."], credits: -600, standing: [R_HELIOS, -5], set: ['tallow_paid'], log: 'BOUGHT THE MANIFEST FROM MOTHER TALLOW.' },
      { text: "PUT IT ON CORWIN'S TAB.", reply: ["Corwin's tab died with him. You'll carry it, then.", "Graxis, dear. And one day soon, I'll call in what you owe me."], standing: [R_HELIOS, -10], set: ['tallow_debt'], log: 'OWE MOTHER TALLOW A FAVOUR.' },
    ],
    next: 'archivist',
  },

  // ---- Chapter 4 --------------------------------------------------------------------------
  {
    id: 'archivist', chapter: 4, chapterTitle: CH4, title: 'THE ARCHIVIST', contact: 'locke', stage: 6,
    objective: 'Bring the fragment to Research Station Helix.', trigger: 'station', target: 'RESEARCH STATION HELIX',
    lines: [
      'Forgive the intrusion. Dr. Sena Locke, Research Station Helix. I can read that fragment.',
      { if: 'tail:fail', say: "Even if it did come out of a pirate's drawer. Data doesn't care where it's been." },
      'Bring it to me before the Combine realizes it still exists. Please hurry.',
    ],
    choices: [
      { text: 'HOW DO YOU KNOW ABOUT THE FRAGMENT?', reply: ['I archive deep-space signals. Corwin pinged my array three weeks ago. Then he stopped.'] },
      { text: 'CAN I TRUST YOU?', reply: ['You can trust that the Combine wants this buried, and I want it understood. Those are not the same.'] },
    ],
    next: 'graxis_run',
  },
  {
    id: 'graxis_run', chapter: 4, chapterTitle: CH4, title: 'THE RACE TO GRAXIS', contact: 'locke', stage: 7,
    objective: 'Reach Graxis before the Combine survey ship does.', trigger: 'planet', target: 'GRAXIS',
    // (A race across the sector: its clock spreads with the layout, so the run is as tight as it was.)
    limit: 180 * SPREAD, failText: 'THE COMBINE REACHED GRAXIS FIRST',
    lines: [
      "It's decoded! A derelict cache in the cloud tops of the gas giant Graxis. Corwin found it.",
      "And the Combine just launched a survey ship. They're racing you there, Razz. Warp if you have to.",
    ],
    choices: [
      { text: 'WHAT KIND OF CACHE?', reply: ['Pre-collapse. Old enough that nobody owns it, valuable enough that someone will kill for it.'] },
      { text: 'ON MY WAY.', reply: ['Watch the cloud tops. The sensors there lie when the storms are up.'] },
    ],
    next: 'cache_found', fail: 'cache_lost',
    log: "REACHED CORWIN'S CACHE AT GRAXIS FIRST.", logFail: 'THE COMBINE REACHED GRAXIS FIRST.',
  },
  {
    id: 'cache_found', chapter: 4, chapterTitle: CH4, title: "CORWIN'S CACHE", contact: 'locke', stage: 7,
    objective: "Hear Dr. Locke's findings.", trigger: 'talk',
    lines: [
      "You beat them there! The cache is real, Razz. Pre-collapse, intact, and Corwin's beacon is still on it.",
      'The survey ship turned back. The shard is the only key, so the vault stays shut while you hold it.',
      "Which makes you the most valuable person in this sector. I'm sorry. I don't think that's a compliment.",
    ],
    choices: [
      { text: 'WHAT DID CORWIN WANT WITH IT?', reply: ['To give it away, I think. His last ping to my array was a public archive request.'] },
      { text: "WHAT'S IT WORTH?", reply: ['To science, everything. To the Combine, a monopoly on jump drives for a century.'] },
    ],
    next: 'hive_call',
  },
  {
    id: 'cache_lost', chapter: 4, chapterTitle: CH4, title: 'THE HAULER', contact: 'locke', stage: 7,
    objective: 'Stop the Combine hauler before it jumps out with the core.', trigger: 'pirates', amount: 1, spawn: 'hauler',
    limit: 120, failOnDeath: true, failText: 'THE HAULER JUMPED OUT',
    lines: [
      "Their survey ship beat you there. They've cut the cache's core loose and loaded it on a hauler.",
      "It's coming your way, and it means to jump out with the core. Stop it, Razz. Please.",
    ],
    choices: [
      { text: 'HOW BIG IS THIS HAULER?', reply: ['A Combine freighter. Armoured, armed and in a hurry. Aim for the engines. Or all of it.'] },
      { text: "I'LL GET IT BACK.", reply: ['Without the core the vault is a dead stone. Without the shard, the core is a paperweight. Keep both.'] },
    ],
    next: 'hive_call', fail: 'hive_call',
    log: 'TOOK THE CACHE CORE BACK FROM THE COMBINE HAULER.', logFail: 'THE COMBINE GOT THE CACHE CORE AWAY.',
  },

  // ---- Chapter 4, the detour: the hive under LUMEN SHARD (optional; docs/planet-plan.md 4.3) ------
  {
    id: 'hive_call', chapter: 4, chapterTitle: CH4, title: 'THE FIRST PING', contact: 'locke', stage: 7,
    objective: "Hear Dr. Locke out about Corwin's first ping.", trigger: 'talk',
    lines: [
      "Razz, before the Combine makes its next move. Corwin pinged my array twice, not once.",
      "The first came three days before Graxis, from LUMEN SHARD in the Azure Spur. From the ground.",
      "Nobody lives on the Shard. Something nests there now, and Corwin left something of his under it.",
      { if: 'recorder', say: "...You've already been down there? And you came back out with his recorder. Play it for me." },
    ],
    choices: [
      { if: 'recorder', text: "I ALREADY WENT DOWN. LISTEN.", reply: ["Patching it through to my array now."], go: 'hive_found' },
      { if: '!recorder', text: "I'LL GO DOWN.", reply: ["Thank you. LUMEN SHARD, in the Azure Spur. Ride the cloud down, and mind the sky."], go: 'hive_descent', log: "WENT DOWN TO LUMEN SHARD AFTER CORWIN'S FIRST PING." },
      { if: '!recorder', text: "WHAT'S DOWN THERE?", reply: ['Let me show you what the Kaelos survey saw.'], go: 'hive_wings' },
      { if: '!recorder', text: 'NOT NOW.', reply: ['Then it waits. It has waited this long already.'], set: ['hive:skipped'], go: 'offer', log: "LEFT CORWIN'S FIRST PING FOR ANOTHER DAY." },
    ],
    next: 'offer',
  },
  {
    id: 'hive_wings', chapter: 4, chapterTitle: CH4, title: 'SOMETHING WITH WINGS', contact: 'locke', stage: 7,
    objective: 'Decide whether to go down to LUMEN SHARD.', trigger: 'talk',
    lines: [
      'A Kaelos survey drone went down to the Shard last month. This is its last frame.',
      "Wings. Something with wings, under the cloud, the size of your ship. It took the drone in one pass.",
      "There's a cave under the violet flats, and a pre-collapse waystone in it. The hive has grown around both.",
      "Corwin landed there anyway. He was like that.",
    ],
    choices: [
      { text: "I'LL GO DOWN.", reply: ["Of course you will. You're his kin. LUMEN SHARD, Azure Spur. Ride the cloud down."], go: 'hive_descent', log: "WENT DOWN TO LUMEN SHARD AFTER CORWIN'S FIRST PING." },
      { text: 'NOT NOW.', reply: ["I don't blame you. The Shard isn't going anywhere. Neither, I think, is what's under it."], set: ['hive:skipped'], go: 'offer', log: "LEFT CORWIN'S FIRST PING FOR ANOTHER DAY." },
    ],
    next: 'offer',
  },
  {
    id: 'hive_descent', chapter: 4, chapterTitle: CH4, title: 'CLEAR THE SKY', contact: 'locke', stage: 7, sector: 2,
    objective: 'Fly down to LUMEN SHARD and bring down the broodmother over the hive.', trigger: 'pirates', amount: 1, spawn: 'brood',
    target: 'LUMEN SHARD', failOnDeath: true, failText: 'SHOT DOWN OVER LUMEN SHARD',
    lines: [
      "Corwin's ping came from a cave mouth on the Shard's violet flats. The sky over it belongs to the bugs.",
      "Something big nests above the cave. Until it's down, nobody lands there. Not you, not anyone.",
    ],
    choices: [
      { text: 'HOW DO I GET DOWN?', reply: ["Fly into the Shard's atmosphere and ride the cloud down. The cave mouth will be on your scope."] },
      { text: 'ANY ADVICE?', reply: ['Keep moving. Kaelos telemetry says the small ones bite through shields.'] },
    ],
    next: [{ if: 'recorder', to: 'hive_found' }, { to: 'hive_cave' }], fail: 'hive_lost',
    log: 'CLEARED THE SKY OVER THE HIVE ON LUMEN SHARD.', logFail: 'SHOT DOWN IN THE SKY OVER LUMEN SHARD.',
  },
  {
    id: 'hive_cave', chapter: 4, chapterTitle: CH4, title: 'WHAT CORWIN LEFT', contact: 'locke', stage: 7, sector: 2,
    objective: 'Land at the hive on LUMEN SHARD, go in on foot and find what Corwin left.', trigger: 'hive', target: 'LUMEN SHARD',
    failOnDeath: true, failText: 'SHOT DOWN OVER THE HIVE',
    lines: [
      "The sky's quiet. Set down at the cave mouth and go in on foot. Take a lamp. Take two.",
      "His ping came from deep inside. Whatever he left, the hive has grown over it.",
    ],
    choices: [
      { text: 'WHAT AM I LOOKING FOR?', reply: ["His flight recorder, if he was the man I think. Corwin never went anywhere without a record."] },
      { text: "WHAT IF I DON'T COME OUT?", reply: ["Then you come to in orbit with a headache, and you go back in. Corwin's things are patient."] },
    ],
    next: 'hive_found', fail: 'hive_lost',
    log: "CUT CORWIN'S RECORDER OUT OF THE HIVE ON LUMEN SHARD.", logFail: 'SHOT DOWN OVER THE HIVE BEFORE FINDING WHAT CORWIN LEFT.',
  },
  {
    id: 'hive_found', chapter: 4, chapterTitle: CH4, title: "CORWIN'S RECORDER", contact: 'locke', stage: 7,
    objective: "Hear what Corwin's recorder says.", trigger: 'talk',
    lines: [
      "It's his flight recorder. The resin kept it dry. Give me a moment with the audio... there.",
      "'Vann, logging. There's a waystone under the hive, pre-collapse. Its markings point at Graxis.'",
      "'Combine survey's been on my tail since Thalassa. If this gets found, somebody finish it for me.'",
      "And there's an order in the survey leader's kit. Brightline Combine, under one Halvarn's seal: 'Vann. No witnesses.'",
      "That is proof, Razz. The Combine killed Corwin, and a man called Halvarn signed for it.",
    ],
    choices: [
      { text: 'WHO IS HALVARN?', reply: ["Brightline's fixer. The one who signs what nobody else will. I expect you'll hear from him."], set: ['hive:proof'] },
      { text: 'SEND IT TO EVERY NEWS FEED.', reply: ["Not yet. Proof is worth most while they don't know you have it. I'll keep copies."], set: ['hive:proof'] },
      { text: 'PLAY HIS VOICE AGAIN.', reply: ["'...somebody finish it for me.' He sounds tired. And very sure. That was always Corwin."], set: ['hive:proof'] },
    ],
    next: 'hive_mara',
    log: "CORWIN'S RECORDER: THE COMBINE ORDERED HIS DEATH, UNDER HALVARN'S SEAL.",
  },
  {
    id: 'hive_mara', chapter: 4, chapterTitle: CH4, title: 'HIS VOICE', contact: 'mara', stage: 7,
    objective: 'Hear Mara out.', trigger: 'talk',
    lines: [
      "Razz, it's Mara. Locke patched me in. That was his voice. I'd stopped expecting to hear it.",
      { if: 'cold', say: "You never heard him like that, did you? Tired, and stubborn, and right. That was Corwin." },
      "Keep that recorder close. Whoever signed that order will know by now that you have it.",
    ],
    choices: [
      { text: "I'LL KEEP IT SAFE.", reply: ['I know you will. Corwin trusted you with the shard. I can trust you with his voice.'] },
      { text: 'HALVARN IS GOING TO PAY.', reply: ["Make it cost him, Razz. Just don't let it cost you what it cost Corwin."] },
    ],
    next: 'offer',
  },
  {
    id: 'hive_lost', chapter: 4, chapterTitle: CH4, title: 'THE HIVE KEEPS IT', contact: 'locke', stage: 7,
    objective: "Hear Dr. Locke out.", trigger: 'talk',
    lines: [
      { if: 'hive_descent:fail', say: "Razz? Your beacon's up. The Shard's sky took you down before you ever reached the cave." },
      { if: 'hive_cave:fail', say: "Razz? Your beacon's up. They brought you down right over the cave mouth." },
      "The hive keeps what Corwin left, for now. And something tells me the Combine won't wait for us to try again.",
    ],
    choices: [
      { text: 'I WAS CLOSE.', reply: ['Close counts for nothing with bugs. Or with the Combine. Patch your ship.'], set: ['hive:fail'] },
      { text: "IT'S STILL DOWN THERE.", reply: ["And it will keep. Corwin's things are patient. The Combine's people aren't."], set: ['hive:fail'] },
    ],
    next: 'offer',
  },

  // ---- Chapter 5 --------------------------------------------------------------------------
  {
    id: 'offer', chapter: 5, chapterTitle: CH5, title: "HALVARN'S OFFER", contact: 'halvarn', stage: 8,
    objective: "Hear Halvarn's offer.", trigger: 'talk',
    lines: [
      "You've been busy, Razz. I am Halvarn, of the Brightline Combine.",
      { if: 'trusting', say: 'Ambrose Telk sends his regards. He was so helpful about where to find you.' },
      { if: 'suspicious', say: 'Your attorney warned me you were the suspicious sort. Ambrose does fret.' },
      { if: 'cache_lost:fail', say: "My people hold Corwin's cache core. All it lacks is the key you carry." },
      { if: '!cache_lost:fail', say: "I'll buy the shard, and your silence, for a very generous number." },
      { if: 'hive:proof', say: "And you've been digging in places that bite. A recorder, I'm told. Corwin did love his logs." },
      'Corwin refused me too. Do consider how that went for him.',
    ],
    choices: [
      { text: 'NAME A NUMBER.', reply: ['Twenty thousand credits on delivery. Five thousand now, as a courtesy.'], go: 'offer_terms' },
      { text: 'YOU KILLED HIM.', reply: [{ if: '!hive:proof', say: 'I offered him a fortune. He chose a docking clamp instead. Choices have weight, Razz.' }, { if: 'hive:proof', say: "Signed and sealed, yes. You've heard the order. Then you know I don't leave witnesses." }], go: 'hunted', log: 'REFUSED HALVARN.' },
      { text: 'GO TO HELL, HALVARN.', reply: ["Then I'll meet you there. I've arranged transport for both of us."], go: 'hunted', log: 'TOLD HALVARN WHERE TO GO.' },
    ],
    next: 'hunted',
  },
  {
    id: 'offer_terms', chapter: 5, chapterTitle: CH5, title: 'THE PRICE OF A KEY', contact: 'halvarn', stage: 8,
    objective: 'Give Halvarn your answer.', trigger: 'talk',
    lines: [
      'Bring the shard to the Hex Exchange, alone. The five thousand is yours the moment you agree.',
      "Mara Vann will be disappointed in you, of course. She'll live. That's rather the point.",
    ],
    choices: [
      { text: 'DEAL.', reply: ['A sensible courier. How refreshing. The Hex Exchange, Razz. Alone.'], credits: 5000, set: ['sold_out'], go: 'mara_cuts', log: "TOOK HALVARN'S MONEY." },
      { text: 'NO DEAL.', reply: ['Pity. I did so want this to be civilised.'], go: 'hunted', log: "TURNED DOWN HALVARN'S MONEY." },
      { if: 'hive:proof', text: 'I HAVE YOUR KILL ORDER. ON RECORD.', reply: ['...Blackmail. How very Vann of you.', "Keep your recorder, then. Let's see how far a confession carries from a wreck."], set: ['hive:threat'], go: 'hunted', log: "THREW HALVARN'S KILL ORDER BACK AT HIM." },
    ],
    next: 'hunted',
  },
  {
    id: 'hunted', chapter: 5, chapterTitle: CH5, title: 'NO CLEAN EXIT', contact: 'halvarn', stage: 9,
    objective: "Destroy 3 of Halvarn's enforcers.", trigger: 'pirates', amount: 3, spawn: 'enforcers',
    failOnDeath: true, failText: "HALVARN'S ENFORCERS TOOK THE SHARD",
    lines: [
      "A pity. I've dispatched enforcers. This was always how it ended.",
      "They'll take the shard from whatever is left of your ship.",
      { if: 'hive:proof', say: "And Corwin's recorder with it. I'd hate for anyone else to hear him." },
    ],
    choices: [
      { text: 'SEND MORE.', reply: ['Oh, I intend to.'] },
      { text: 'CALL THEM OFF AND WALK AWAY.', reply: ['Generous. Foolish, but generous. No.'] },
    ],
    next: 'mara_run', fail: 'shard_taken',
    log: "FOUGHT OFF HALVARN'S ENFORCERS.", logFail: "HALVARN'S ENFORCERS TOOK THE SHARD FROM RAZZ'S WRECK.",
  },
  {
    id: 'mara_run', chapter: 5, chapterTitle: CH5, title: 'RUNNING LIGHTS', contact: 'mara', stage: 10,
    objective: "Escort Mara's ship from Kestrel Haven to Shipyard Delta.", trigger: 'escort', spawn: 'vip', target: 'KESTREL HAVEN',
    failOnDeath: true, failText: "MARA'S SHIP WAS SHOT DOWN",
    lines: [
      "Razz, it's Mara. Halvarn knows my face now too, so I'm done hiding at Kestrel Haven.",
      "The Ossar at Shipyard Delta owed Corwin a favour. They'll hide us both. Fly me over?",
      { if: 'cold', say: "I know he wasn't much of an uncle to you. Be a better cousin to me than he managed." },
      { if: 'warm', say: 'Corwin talked about you, you know. The kid who never once asked him for anything.' },
    ],
    choices: [
      { text: 'ON MY WAY.', reply: ["I'll hold off the station until you're on my wing."] },
      { text: 'WHY SHIPYARD DELTA?', reply: ['Armour, guns, and an Ossar foreman who once owed Corwin his whole yard.'] },
    ],
    next: 'trench_run', fail: 'trench_run',
    log: 'GOT MARA SAFELY TO SHIPYARD DELTA.', logFail: "MARA'S SHIP WAS SHOT OUT FROM UNDER HER. SHE MADE IT TO A POD.",
  },
  {
    id: 'shard_taken', chapter: 5, chapterTitle: CH5, title: 'PULLED FROM THE WRECK', contact: 'mara', stage: 10,
    objective: 'Regroup with Mara at Shipyard Delta.', trigger: 'station', target: 'SHIPYARD DELTA',
    lines: [
      { if: 'reyes_honest', say: 'Razz? Commander Reyes pulled you out of that wreck personally. Said it was owed to Corwin\'s kin.' },
      { if: '!reyes_honest', say: 'Razz? A Morvak salvage crew pulled you out of the wreck. They sent me the bill.' },
      "Halvarn's people took the shard. It's aboard the Ashgrave, and Halvarn is taking it to the cache.",
      "Meet me at Shipyard Delta. If we're taking it back, we'll need a plan. And probably a bigger ship.",
    ],
    choices: [
      { text: "I'M SORRY, MARA.", reply: ["Don't be sorry. Be ready."] },
      { text: "HE WON'T OPEN IT.", reply: ["He will. It'll take him hours, though, and hours are something."] },
    ],
    next: 'trench_run',
  },
  {
    id: 'mara_cuts', chapter: 5, chapterTitle: CH5, title: 'BAD COMPANY', contact: 'mara', stage: 9,
    objective: 'Deliver the shard to Halvarn at the Hex Exchange.', trigger: 'station', target: 'HEX EXCHANGE',
    lines: [
      "You took Halvarn's money. Locke heard it on the Combine's own channels before I heard it from you.",
      "Corwin died rather than sell that shard. I won't watch you sell it for five thousand credits.",
      "Don't call me again, Razz.",
    ],
    choices: [
      { text: 'MARA, WAIT.', reply: ['Goodbye, cousin.'] },
      { text: "IT'S JUST BUSINESS.", reply: ["That's what Halvarn told Corwin. Right before the docking clamp."] },
    ],
    next: 'double_cross',
    log: 'MARA CUT TIES WITH RAZZ.',
  },
  {
    id: 'double_cross', chapter: 5, chapterTitle: CH5, title: 'THE LOOSE END', contact: 'halvarn', stage: 9,
    objective: 'Survive the double-cross: destroy 3 enforcers.', trigger: 'pirates', amount: 3, spawn: 'enforcers',
    failOnDeath: true, failText: "HALVARN'S DOUBLE-CROSS",
    lines: [
      'The shard, as agreed. Thank you, Razz. Your transfer is... ah. It seems to have bounced.',
      "Did you really think I'd leave Corwin's kin alive to grow a conscience? Goodbye.",
    ],
    choices: [
      { text: 'YOU WERE ALWAYS GOING TO DO THIS.', reply: ['Of course. But you took the five thousand, so we were both being practical.'] },
      { text: 'BIG MISTAKE, HALVARN.', reply: ['Mine was hiring cheap enforcers. Yours was everything else.'] },
    ],
    next: 'last_call', fail: 'end_pawn',
    log: "SURVIVED HALVARN'S DOUBLE-CROSS.", logFail: "HALVARN'S DOUBLE-CROSS LEFT RAZZ FOR DEAD.",
  },
  {
    id: 'last_call', chapter: 5, chapterTitle: CH5, title: 'ONE LAST CALL', contact: 'locke', stage: 10,
    objective: 'Hear Dr. Locke out.', trigger: 'talk',
    lines: [
      "Razz. It's Sena Locke. I know what you did, and I'm calling anyway.",
      'Halvarn has the shard. The Ashgrave is on its way to the cache, and he will open it within the hour.',
      'Stop him, and I will make sure Mara hears who did it.',
    ],
    choices: [
      { text: "I'LL STOP HIM.", reply: ["Thank you. I'll tell her. Whatever happens."], set: ['redeemed'], log: 'TURNED ON HALVARN.' },
      { text: "WHAT'S IN IT FOR ME?", reply: ["Whatever is left of the Ashgrave, I suppose. And Halvarn's head, if that's your taste."], log: 'WENT AFTER THE ASHGRAVE FOR THE SALVAGE.' },
    ],
    next: 'trench_run',
  },
  {
    // The way in (docs/trench-plan.md): every road to the Ashgrave runs down the Seam first.
    id: 'trench_run', chapter: 5, chapterTitle: CH5, title: 'THE SEAM', contact: 'locke', stage: 10, sector: 0,
    objective: 'Fly the Seam on the Spindle at Graxis and hit the Bellows while it is open.', trigger: 'trench', target: 'THE SPINDLE',
    failOnDeath: true, failText: 'THE CACHE WOKE',
    lines: [
      "Razz, it's Sena Locke. Corwin's cache isn't a vault at Graxis. It's a door in something far older.",
      'A pre-collapse hull lies in the ring, longer than the ring is wide. We call it the Spindle.',
      { if: 'hunted:fail|sold_out', say: 'Halvarn has docked the Ashgrave inside it with the shard, and the Spindle has raised its ward round him.' },
      { if: '!hunted:fail&!sold_out', say: "Halvarn has docked the Ashgrave inside it. He's cutting in without the shard, and its ward is up round him." },
      'The ward breathes through one vent, the Bellows, at the end of the Seam: a cut down the hull. It opens once a bar.',
      'Fly the Seam, put a shot through the Bellows while it is open, and the ward falls. Then he has to come out.',
      { if: 'redeemed', say: "I told Mara you'd stop him. Don't make a liar of me." },
      { if: 'hive:proof', say: "Corwin flew the Seam once. His recorder kept every turn of it. It's in your nav now." },
      { if: 'mara_run:fail', say: 'Mara is watching from a borrowed pod. She says fly it the way Corwin would have.' },
    ],
    choices: [
      { text: 'HOW WIDE IS THE SEAM?', reply: ['Wide enough to have built the Ashgrave in. Not wide enough to turn round in.'] },
      { text: 'AND IF I MISS?', reply: ['Come round and try again. You have until the cache wakes: about fifty bars, by my count.'] },
      { text: 'ON MY WAY.', reply: ['Go down onto the hull over Graxis. The Seam starts where you land.'] },
    ],
    next: 'ashgrave', fail: 'end_escape',
    log: "PUT A SHOT THROUGH THE BELLOWS. THE SPINDLE'S WARD FELL.", logFail: "HALVARN OPENED THE CACHE BEHIND THE SPINDLE'S WARD.",
  },
  {
    id: 'ashgrave', chapter: 5, chapterTitle: CH5, title: 'ASHGRAVE', contact: 'halvarn', stage: 10,
    objective: "Destroy Halvarn's flagship, the Ashgrave, or board her and take her.", trigger: 'boss', spawn: 'boss',
    failOnDeath: true, failText: 'THE ASHGRAVE GOT AWAY',
    lines: [
      { if: 'trench_run:ok', say: 'You put out my ward, Razz. Fine. The Ashgrave was never built to hide.' },
      { if: '!sold_out', say: "Enough. I've run out of people to send, so I've come myself." },
      { if: 'sold_out', say: "Still alive? You are persistent. I'll grant Corwin's family that much." },
      'The Ashgrave will finish this. Personally.',
    ],
    choices: [
      { text: "YOU'RE OUT OF PEOPLE.", reply: ['I was never short of people, Razz. Only of patience.'] },
      { text: 'THIS ENDS NOW.', reply: ['Yes. It does.'] },
      { text: "I'LL TAKE THAT SHIP FROM YOU.", reply: ['Come aboard and try. My crew would enjoy the exercise.'] },
    ],
    next: [{ if: 'sold_out', to: 'end_ashes' }, { to: 'end_legacy' }], captured: 'end_captain', fail: 'end_escape',
    log: 'DESTROYED THE ASHGRAVE.', logCaptured: 'BOARDED AND CAPTURED THE ASHGRAVE.', logFail: 'HALVARN ESCAPED ABOARD THE ASHGRAVE.',
  },

  // ---- Endings ----------------------------------------------------------------------------
  {
    id: 'end_legacy', chapter: 5, chapterTitle: CH5, title: "CORWIN'S LEGACY", contact: 'mara', stage: 11,
    objective: 'Hear Mara out.', trigger: 'talk', ending: "CORWIN'S LEGACY",
    epilogue: "HALVARN IS DEAD AND THE ASHGRAVE IS SCRAP. CORWIN'S CACHE WILL BE OPENED IN THE OPEN, THE WAY HE WANTED.",
    proof: "CORWIN'S RECORDER AND HALVARN'S KILL ORDER WENT PUBLIC. THE COMBINE CALLS IT A FORGERY. NOBODY BELIEVES THEM.",
    lines: [
      "You did it. Halvarn's gone, and the cache is safe.",
      { if: 'hunted:fail', say: "Locke's drones found the shard in the Ashgrave's wreck. Of course it survived. It's the only thing that would." },
      { if: 'mara_run:fail', say: "I'm still picking pod foam out of my hair. Worth it." },
      { if: 'reyes_bribed', say: 'Commander Reyes is under inquiry, by the way. Five hundred credits nobody can explain.' },
      { if: 'deacon_trust&!tail:fail', say: "Deacon sent a bottle. No note. From him, that's practically a hug." },
      { if: 'tail:fail', say: "Deacon surfaced long enough to send one line: 'Told you the kid was good.'" },
      { if: 'hive:proof', say: "Locke sent Corwin's recorder and the kill order to every feed in the Reach. Brightline can't bury it." },
      "Corwin's discovery is yours now, Razz. What you do with it is your call.",
    ],
    choices: [
      { text: 'WHAT DO WE DO WITH THE CACHE?', reply: ['Study it, carefully. Dr. Locke has ideas. Corwin would have wanted it shared.'] },
      { text: 'I COULD SELL IT.', reply: ['You could. Halvarn would have. Think about who you want to be, Razz.'] },
      { text: "HE'D BE PROUD OF YOU TOO.", reply: ["...Thank you. Find me at Kestrel Haven sometime. I'm buying."], standing: [R_HELIOS, 3] },
    ],
  },
  {
    id: 'end_captain', chapter: 5, chapterTitle: CH5, title: 'THE NEW CAPTAIN', contact: 'reyes', stage: 11,
    objective: 'Hear Commander Reyes out.', trigger: 'talk', ending: 'CAPTAIN OF THE ASHGRAVE',
    epilogue: 'THE ASHGRAVE STRUCK HER COLOURS TO RAZZ. A COMBINE DREADNOUGHT, WAITING FOR A CAPTAIN.',
    proof: "HALVARN'S KILL ORDER IS NAVY EVIDENCE NOW. HE WILL ANSWER FOR CORWIN IN COURT.",
    lines: [
      { if: 'tail:fail', say: "We haven't met. Commander Reyes, Outpost Korrex. My scopes say the Ashgrave just struck her colours." },
      { if: '!tail:fail', say: 'Commander Reyes. My scopes say the Ashgrave just struck her colours. To you.' },
      { if: 'reyes_honest', say: "Corwin's kin, in command of a Combine dreadnought. I'll be honest: I'm not even surprised." },
      { if: 'reyes_bribed', say: "I'd ask how you managed it, but I've learned what your favours cost." },
      { if: 'sold_out', say: "Word is you sold Halvarn the key, then took his ship. I can't decide if that's justice or piracy." },
      { if: '!sold_out', say: "Halvarn's in my brig. The Combine is already pretending it never knew him." },
      { if: 'hive:proof', say: "And Dr. Locke sent me a recorder, with an order under his seal. He'll stand trial for Corwin." },
      'Pull alongside her and take the helm, if you want her. Salvage law says she is yours.',
    ],
    choices: [
      { text: "SHE'S MINE NOW.", reply: ['Then fly her well. And stay out of my courts.'] },
      { text: 'WHAT ABOUT THE CACHE?', reply: [{ if: 'sold_out', say: "Dr. Locke has the shard back. She asked me to tell you she'll tell Mara." }, { if: '!sold_out', say: 'Dr. Locke and Mara Vann are on their way to Graxis. They asked me to tell you to come too.' }] },
    ],
  },
  {
    id: 'end_ashes', chapter: 5, chapterTitle: CH5, title: 'A FORTUNE IN ASHES', contact: 'locke', stage: 11,
    objective: 'Hear Dr. Locke out.', trigger: 'talk', ending: 'A FORTUNE IN ASHES',
    epilogue: 'RAZZ SOLD THE SHARD, WAS BETRAYED, AND BURNED THE ASHGRAVE ANYWAY. THE CACHE GOES PUBLIC. MARA IS NOT ANSWERING.',
    proof: "CORWIN'S RECORDER IS ON THE PUBLIC ARCHIVE. HIS VOICE OUTLIVED THE MAN WHO HAD HIM KILLED.",
    lines: [
      { if: 'redeemed', say: "Razz? The Ashgrave is gone. I told Mara, as I promised. She hasn't answered. Give her time." },
      { if: '!redeemed', say: "The Ashgrave is gone, and Halvarn with it. You did it for the salvage, and I find I don't care why." },
      'My drones found the shard in the wreckage. The cache will be opened in public, the way Corwin wanted.',
      { if: 'hive:proof', say: "And his recorder goes on the public archive tonight. His voice outlived the man who had him killed." },
      "Keep the five thousand, Razz. It's the cheapest anyone has ever bought a conscience.",
    ],
    choices: [
      { text: "TELL MARA I'M SORRY.", reply: ["I will. Sorry is a start. It isn't a finish."] },
      { text: "I'LL TAKE THE SALVAGE RIGHTS.", reply: ["Of course you will. Corwin would have laughed. Then he'd have helped you haul it."] },
    ],
  },
  {
    id: 'end_escape', chapter: 5, chapterTitle: CH5, title: 'THE LONG GAME', contact: 'locke', stage: 11,
    objective: 'Hear Dr. Locke out.', trigger: 'talk', ending: 'THE LONG GAME',
    epilogue: 'HALVARN GOT AWAY WITH THE SHARD, AND THE COMBINE WILL OPEN THE CACHE. FOR NOW.',
    proof: 'BUT HIS KILL ORDER IS PUBLIC, AND THE WHOLE REACH KNOWS WHAT THE CACHE COST CORWIN VANN.',
    lines: [
      { if: '!trench:woke', say: 'Razz? Thank the stars. Your beacon came up on my array an hour ago.' },
      { if: 'trench:woke', say: "Razz? You're clear of the Spindle. Good. I watched its ward flare from here." },
      { if: '!trench_run:fail', say: 'The Ashgrave jumped out with the shard. Halvarn will open the cache, and the Combine will own what is in it.' },
      { if: 'trench_run:fail', say: 'Halvarn opened the cache inside the Spindle and took the Ashgrave out past its ward. The Combine owns it now.' },
      { if: '!sold_out', say: 'Mara is already planning. She says Corwin played a long game, and so can we.' },
      { if: 'sold_out', say: "Mara won't say your name. But she asked if you were alive. That's something." },
      { if: 'hive:proof', say: "But the kill order is on every feed. Halvarn is rich now, and hunted, and he knows it." },
      "This isn't over. It just isn't ours, for now.",
    ],
    choices: [
      { text: 'NEXT TIME.', reply: ["Next time. I'll keep the array listening."] },
      { text: 'IT WAS NEVER MY FIGHT.', reply: ['Then why are you still on this channel?'] },
    ],
  },
  {
    id: 'end_pawn', chapter: 5, chapterTitle: CH5, title: "THE COMBINE'S PAWN", contact: 'halvarn', stage: 11,
    objective: 'Hear Halvarn out.', trigger: 'talk', ending: "THE COMBINE'S PAWN",
    epilogue: 'RAZZ SOLD CORWIN\'S SHARD TO THE MAN WHO KILLED HIM AND WAS LEFT FOR DEAD. THE COMBINE OWNS THE CACHE.',
    proof: "CORWIN'S RECORDER, THE ONLY PROOF, WENT INTO HALVARN'S FURNACE.",
    lines: [
      'Still breathing? My enforcers are getting sloppy. Keep the five thousand, Razz. Call it severance.',
      'The cache is mine. The shard is mine. And you are nobody again, which is all you were for.',
      { if: 'suspicious', say: 'Ambrose was right about you. Suspicious. Just never suspicious enough.' },
      { if: 'hive:proof', say: "Oh, and my people pulled Corwin's recorder from your wreck. I listened to it once. Then I burned it." },
    ],
    choices: [
      { text: "THIS ISN'T OVER.", reply: ['It is for you. Do enjoy the rest of your life.'] },
      { text: 'ENJOY IT WHILE IT LASTS.', reply: ['I intend to. For a century or so.'] },
    ],
  },
];

/** Every beat by id. */
export const BEAT: Record<string, Beat> = Object.fromEntries(BEATS.map((b) => [b.id, b]));
export const START = 'call';
/** The original twelve-beat line, for saves made before the story branched. */
export const LEGACY = ['call', 'deacon_meet', 'deacon_price', 'tail', 'manifest_lead', 'reyes', 'archivist', 'graxis_run', 'offer', 'hunted', 'ashgrave', 'end_legacy'];
const STAGE_CHAPTER = [1, 1, 2, 2, 2, 3, 4, 4, 5, 5, 5, 5];

/** The chapter a story stage belongs to (the jump menu says which chapter opens a route). */
export function chapterOfStage(stage: number): number {
  return STAGE_CHAPTER[Math.max(0, Math.min(STAGE_CHAPTER.length - 1, Math.floor(stage)))];
}

/** The tag the world gives ships a beat sends in. */
export function spawnTag(s: Spawn): string {
  return s === 'enforcers' ? 'enforcer' : s;
}

/** Seconds as M:SS. */
export function clockText(s: number): string {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

/** What the world needs from the story, and what the story asks of the world. */
export interface StoryHost {
  /** Send in a beat's ships. False: not now (try again next frame), e.g. not in the sector they fly in. */
  spawnStoryShips(kind: Spawn): boolean | void;
  /** Distance from the player to a named station or planet (Infinity if unknown). */
  distanceTo(name: string, kind: 'station' | 'planet'): number;
  storyReward(credits: number, text: string): void;
  /** An objective failed: say so. */
  storyFailed?(text: string): void;
  /** A failed beat's ships leave (a tail that got away, a flagship that ran). */
  storyDismiss?(tag: string): void;
  /** Whether story clocks run now (in flight; not in port or aboard a boarded ship). */
  storyClock?(): boolean;
  /** Credits on hand: a reply that costs money is offered only when Razz can pay. */
  funds?(): number;
}

/** The story in a saved game. */
export interface StorySave {
  id: string;
  flags: string[];
  /** Seconds left on the beat's clock (-1: none). */
  timer: number;
  log: string[];
  complete: boolean;
  /** The ending reached (its beat id), or ''. */
  ending: string;
  /** Replies whose credits and standing have been paid out ('beat:reply'), so a replayed beat never pays twice. */
  paid?: string[];
}

export class Story {
  /** The current beat's id (once complete: the ending's). */
  id = START;
  /** Index of the comms line being shown; -1 when the channel is closed. */
  line = -1;
  /** What is being said: the beat's own lines, or the contact's answer to a reply. */
  private script: string[] = [];
  private mode: 'lines' | 'choice' | 'reply' = 'lines';
  /** Highlighted reply while choosing, and the reply Razz gave (shown above the answer). */
  choiceSel = 0;
  said = '';
  private offered: Choice[] = [];
  private pendingSpawn: Spawn | null = null;
  /** Typewriter progress (characters shown). */
  chars = 0;
  kills = 0;
  complete = false;
  /** The ending reached (its beat id), once complete. */
  ending = '';
  /** Seconds the objective flash stays up, and what it says. */
  flash = 0;
  flashOk = true;
  flashText = '';
  readonly flags = new Set<string>();
  /** The journal's record of key decisions and outcomes, oldest first. */
  readonly log: string[] = [];
  /** Seconds left on the beat's clock (-1: none). */
  timer = -1;
  /** Counts each new line on the channel (the world plays a transmission sound on each). */
  serial = 0;
  /** The mission is under way: the contact has finished (clocks run, being shot down counts). */
  private live = false;
  /** Where a reply on a 'talk' beat chose to go. */
  private go: string | null = null;
  /** The flags and the length of the record as the beat began: a save replays the beat from there. */
  private entryFlags: string[] = [];
  private entryLog = 0;
  /** Replies already paid out ('beat:reply'). */
  private readonly paid = new Set<string>();

  /** False in a world that has no story (a multiplayer sandbox): no beat, no contact, nothing to wait for. */
  active = true;

  constructor(private host: StoryHost) {}

  /** Switch the story off for good: this world plays without one. */
  off(): void {
    this.active = false;
    this.line = -1;
    this.mode = 'lines';
    this.timer = -1;
    this.pendingSpawn = null;
  }

  get current(): Beat | null {
    return this.complete || !this.active ? null : BEAT[this.id] ?? null;
  }

  get talking(): boolean {
    return this.line >= 0;
  }

  /** Razz is picking a reply. */
  get choosing(): boolean {
    return this.mode === 'choice';
  }

  get choices(): Choice[] {
    return this.mode === 'choice' ? this.offered : [];
  }

  /** The line on the channel right now ('' when closed). */
  get text(): string {
    return this.line >= 0 ? this.script[this.line] ?? '' : '';
  }

  /** True while the contact is answering one of Razz's replies. */
  get replying(): boolean {
    return this.mode === 'reply';
  }

  /** How far along the story is, on the original twelve-beat scale (11 once it is over). */
  get stage(): number {
    return this.complete ? 11 : BEAT[this.id]?.stage ?? 0;
  }

  /** The ending's title, once there is one. */
  get endingTitle(): string {
    return BEAT[this.ending]?.ending ?? '';
  }

  get epilogue(): string {
    const b = BEAT[this.ending];
    if (!b?.epilogue) return '';
    return b.proof && this.flags.has('hive:proof') ? `${b.epilogue} ${b.proof}` : b.epilogue;
  }

  /** For the save slot list: "CH 2 OLD DEBTS", or the ending. */
  get label(): string {
    const b = this.current;
    return b ? `CH ${b.chapter} ${b.chapterTitle}` : `THE INHERITANCE - ${this.endingTitle || 'COMPLETE'}`;
  }

  /** Whether a condition holds on the story's flags. */
  test(cond?: Cond): boolean {
    if (!cond) return true;
    return cond.split('|').some((alt) => alt.split('&').every((t) => {
      const k = t.trim();
      return k.startsWith('!') ? !this.flags.has(k.slice(1)) : this.flags.has(k);
    }));
  }

  /** A fresh story from its first beat. */
  start(): void {
    this.flags.clear();
    this.log.length = 0;
    this.paid.clear();
    this.complete = false;
    this.ending = '';
    this.flash = 0;
    this.enter(START);
  }

  /** A new game after its opening: what Razz said on the attorney's call (flags and the record), then the first beat. */
  begin(flags: string[], log: string[]): void {
    this.start();
    for (const f of flags) this.flags.add(f);
    this.log.push(...log);
    this.enter(START);
  }

  private resolveLines(ls: Line[]): string[] {
    const out: string[] = [];
    for (const l of ls) {
      if (typeof l === 'string') out.push(l);
      else if (this.test(l.if)) out.push(l.say);
    }
    return out;
  }

  private pick(r: Route | undefined): string | undefined {
    if (r === undefined) return undefined;
    if (typeof r === 'string') return r;
    for (const b of r) if (this.test(b.if)) return b.to;
    return undefined;
  }

  private enter(id: string): void {
    const b = BEAT[id];
    this.id = id;
    this.kills = 0;
    this.chars = 0;
    this.timer = b.limit ?? -1;
    this.live = false;
    this.go = null;
    this.script = this.resolveLines(b.lines);
    this.mode = 'lines';
    this.said = '';
    this.offered = [];
    this.line = this.script.length ? 0 : -1;
    this.serial++;
    // Whoever the beat sends in arrives once the contact has finished talking.
    this.pendingSpawn = b.spawn ?? null;
    this.entryFlags = [...this.flags];
    this.entryLog = this.log.length;
  }

  /** Player pressed the talk key: finish the typewriter, or move to the next line. */
  advance(): void {
    const b = this.current;
    if (!b || this.line < 0 || this.mode === 'choice') return;
    const text = this.script[this.line];
    if (this.chars < text.length) {
      this.chars = text.length;
      return;
    }
    if (this.line + 1 < this.script.length) {
      this.line++;
      this.chars = 0;
      this.serial++;
      return;
    }
    // The contact has finished: offer replies once, then close the channel.
    if (this.mode === 'lines' && b.choices?.length) {
      const funds = this.host.funds?.() ?? Infinity;
      this.offered = b.choices.filter((c) => this.test(c.if) && !(c.credits && c.credits < 0 && funds < -c.credits));
      if (this.offered.length) {
        this.mode = 'choice';
        this.choiceSel = 0;
        return;
      }
    }
    this.line = -1;
    this.mode = 'lines';
    if (b.trigger === 'talk') this.resolve('ok');
  }

  /** Razz answers; returns the choice so the world can apply its credits and standing. */
  choose(i: number): Choice | null {
    const b = this.current;
    const c = this.offered[i];
    if (!b || this.mode !== 'choice' || !c) return null;
    // A beat replayed from a save never pays the same reply twice.
    const key = `${b.id}:${c.text}`, again = this.paid.has(key);
    if (c.credits || c.standing) this.paid.add(key);
    for (const f of c.set ?? []) this.flags.add(f);
    if (c.log) this.log.push(c.log);
    if (c.go) this.go = c.go;
    this.mode = 'reply';
    this.said = c.text;
    this.script = this.resolveLines(c.reply);
    if (!this.script.length) this.script = ['...'];
    this.line = 0;
    this.chars = 0;
    this.serial++;
    return again ? { ...c, credits: undefined, standing: undefined } : c;
  }

  /** A hostile ship went: destroyed, or captured by boarders. `tag` is its story tag ('' for anyone else). */
  onKill(tag: string, how: 'destroyed' | 'captured'): void {
    const b = this.current;
    if (!b) return;
    if (b.trigger === 'pirates' && b.spawn && tag === spawnTag(b.spawn)) this.kills++;
    if (b.trigger === 'boss' && tag === 'boss') this.resolve(how === 'captured' ? 'captured' : 'ok');
  }

  /**
   * Something happened that a mission may hang on: the ship Razz escorts made port, was lost, or was
   * left behind in another sector; or Razz was shot down; or Corwin's recorder was carried out of the
   * hive on LUMEN SHARD ('uncovered'). Once out, it is aboard for good: the 'hive' beat resolves (now, or
   * on reaching it), and chapter 5 knows what it says. Dying in the hive is no event at all: a retry.
   */
  onEvent(e: 'arrived' | 'lost' | 'abandoned' | 'died' | 'uncovered' | 'vent' | 'woke'): void {
    const b = this.current;
    if (!b) return;
    // The Seam (game/trench.ts): the Bellows was hit while it was open, or the cache woke first.
    if (e === 'vent' || e === 'woke') {
      if (b.trigger !== 'trench') return;
      if (e === 'vent') this.resolve('ok');
      else { this.flags.add('trench:woke'); this.fail(b.failText ?? 'THE CACHE WOKE'); }
      return;
    }
    if (e === 'uncovered') {
      if (this.flags.has('recorder')) return;
      // The order with it is proof however it was found. (On the detour, update() settles its beat; off it,
      // before Locke asked or after it was skipped or lost, the journal records the find.)
      this.flags.add('recorder');
      this.flags.add('hive:proof');
      if (!['hive_call', 'hive_wings', 'hive_descent', 'hive_cave'].includes(b.id)) {
        this.log.push("CUT CORWIN'S RECORDER OUT OF THE HIVE ON LUMEN SHARD.");
      }
      return;
    }
    if (b.trigger === 'escort') {
      if (e === 'arrived') this.resolve('ok');
      else if (e === 'lost') this.fail(b.failText ?? 'THE SHIP WAS LOST');
      else if (e === 'abandoned') this.fail('YOU LEFT HER BEHIND');
    }
    if (e === 'died' && b.failOnDeath && this.live && !this.complete && this.current === b) this.fail('YOU WERE SHOT DOWN');
  }

  update(dt: number): void {
    if (!this.active) return;
    this.flash = Math.max(0, this.flash - dt);
    if (this.line < 0) {
      this.live = true;
      if (this.pendingSpawn && this.host.spawnStoryShips(this.pendingSpawn) !== false) this.pendingSpawn = null;
    }
    const b = this.current;
    if (!b) return;
    if (this.line >= 0) this.chars = Math.min(this.script[this.line].length, this.chars + dt * 55);
    if (this.live && this.timer > 0 && this.host.storyClock?.() !== false) {
      this.timer = Math.max(0, this.timer - dt);
      if (this.timer <= 0) { this.fail(b.failText ?? 'OUT OF TIME'); return; }
    }
    // Arrivals count once the contact has had their say.
    if (this.line < 0 && b.trigger === 'station' && this.host.distanceTo(b.target!, 'station') < 160) this.resolve('ok');
    else if (this.line < 0 && b.trigger === 'planet' && this.host.distanceTo(b.target!, 'planet') < 0) this.resolve('ok');
    else if (b.trigger === 'pirates' && this.kills >= (b.amount ?? 1)) this.resolve('ok');
    // The recorder is aboard: the hive's beat is done (and the sky's, if Razz slipped down past the broodmother).
    else if (this.line < 0 && this.flags.has('recorder') && (b.trigger === 'hive' || b.id === 'hive_descent')) this.resolve('ok');
  }

  /** Settle the current beat as if its mission had gone this way (the route tests and the debug console). */
  settle(o: Outcome): void {
    if (!this.current) return;
    this.line = -1;
    this.mode = 'lines';
    if (o === 'fail') this.fail(this.current.failText ?? 'FAILED');
    else this.resolve(o);
  }

  private fail(reason: string): void {
    this.failReason = reason;
    this.resolve('fail');
  }

  private failReason = '';

  private resolve(o: Outcome): void {
    const b = BEAT[this.id];
    if (!b || this.complete) return;
    this.flags.add(`${b.id}:${o}`);
    const rec = o === 'fail' ? b.logFail : o === 'captured' ? b.logCaptured ?? b.log : b.log;
    if (rec) this.log.push(rec);
    this.flash = 3.5;
    if (o === 'fail') {
      this.flashOk = false;
      this.flashText = this.failReason || b.title;
      if (b.spawn) this.host.storyDismiss?.(spawnTag(b.spawn));
      this.host.storyFailed?.(`OBJECTIVE FAILED: ${this.flashText}`);
    } else {
      this.flashOk = true;
      this.flashText = b.title;
      this.host.storyReward(250 * b.chapter, `OBJECTIVE COMPLETE: ${b.title}`);
    }
    this.failReason = '';
    const next = b.ending ? undefined : this.pick(o === 'fail' ? b.fail : o === 'captured' ? b.captured ?? b.next : this.go ?? b.next);
    if (!next || !BEAT[next]) {
      this.complete = true;
      this.ending = b.id;
      this.line = -1;
      this.mode = 'lines';
      this.timer = -1;
      this.pendingSpawn = null;
      return;
    }
    this.enter(next);
  }

  /** The story for a saved game: as the current beat began (loading replays it), with its clock as it is now. */
  snapshot(): StorySave {
    const done = this.complete;
    return {
      id: this.id, flags: done ? [...this.flags] : this.entryFlags.slice(), timer: this.timer,
      log: done ? [...this.log] : this.log.slice(0, this.entryLog), complete: done, ending: this.ending, paid: [...this.paid],
    };
  }

  /**
   * Pick the story up again from a saved game: the beat is entered afresh (its lines replay, its
   * ships come again), with what was left on its clock. A save from before the story branched has
   * only its place on the original twelve-beat line.
   */
  resume(save: StorySave | null, legacyBeat = 0, legacyComplete = false): void {
    this.flags.clear();
    this.log.length = 0;
    this.paid.clear();
    this.flash = 0;
    if (save && BEAT[save.id]) {
      for (const f of save.flags ?? []) this.flags.add(f);
      for (const k of save.paid ?? []) this.paid.add(k);
      this.log.push(...(save.log ?? []));
      if (save.complete) {
        this.complete = true;
        this.ending = BEAT[save.ending]?.ending ? save.ending : 'end_legacy';
        this.id = this.ending;
        this.line = -1;
        this.timer = -1;
        this.pendingSpawn = null;
        return;
      }
      this.complete = false;
      this.ending = '';
      this.enter(save.id);
      // Never less than half a minute: the beat's ships have to find you again.
      if (this.timer > 0 && save.timer > 0) this.timer = Math.min(this.timer, Math.max(30, save.timer));
      return;
    }
    if (legacyComplete) {
      this.complete = true;
      this.ending = 'end_legacy';
      this.id = this.ending;
      this.line = -1;
      this.timer = -1;
      this.pendingSpawn = null;
      return;
    }
    this.complete = false;
    this.ending = '';
    this.enter(LEGACY[Math.max(0, Math.min(LEGACY.length - 1, Math.floor(legacyBeat) || 0))]);
  }
}

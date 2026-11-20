/**
 * The storyline: "The Inheritance", ported from the original StoryCampaign.
 *
 * The pilot inherited a modest sum and a courier ship from their estranged
 * uncle, Corwin Vann, who died in a "docking accident" nobody believes. Hidden in
 * the inheritance is an encrypted data shard. Twelve beats over five chapters,
 * each driven by a contact on the comms channel. The original generated the
 * contacts' lines with a local LLM from each beat's brief; here they are scripted.
 */

export type Trigger = 'talk' | 'station' | 'pirates' | 'planet' | 'boss';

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
};

export interface Beat {
  chapter: number;
  chapterTitle: string;
  title: string;
  contact: string;
  objective: string;
  trigger: Trigger;
  /** Station or planet name for 'station' / 'planet' triggers. */
  target?: string;
  /** Kills needed for 'pirates'. */
  amount?: number;
  /** Who appears when the beat starts. */
  spawn?: 'tail' | 'enforcers' | 'boss';
  lines: string[];
}

export const BOSS_NAME = 'ASHGRAVE';

export const BEATS: Beat[] = [
  {
    chapter: 1, chapterTitle: 'THE INHERITANCE', title: 'A VOICE FROM THE ESTATE', contact: 'mara',
    objective: "Answer Mara Vann's transmission.", trigger: 'talk',
    lines: [
      "Pilot? This is Mara Vann. You don't know me, but you knew Corwin.",
      'The inheritance was never about the credits. He hid an encrypted shard aboard your ship.',
      "And his 'docking accident' was no accident. Keep your head down and hear me out.",
    ],
  },
  {
    chapter: 1, chapterTitle: 'THE INHERITANCE', title: "THE ONLY MAN WHO'LL TALK", contact: 'mara',
    objective: 'Fly to TradingPost Alpha to meet Deacon.', trigger: 'station', target: 'TRADINGPOST ALPHA',
    lines: [
      "Corwin's old smuggling partner, Deacon, is lying low at TradingPost Alpha.",
      "He's slippery, but he owes Corwin. He's the only one who knows what the shard unlocks.",
    ],
  },
  {
    chapter: 2, chapterTitle: 'OLD DEBTS', title: "DEACON'S PRICE", contact: 'deacon',
    objective: 'Hear Deacon out over the channel.', trigger: 'talk',
    lines: [
      "Corwin's kin, asking questions. That's how people end up as debris.",
      'Fine. Corwin was hauling a sealed cargo for someone dangerous. Your shard is the only key to the manifest.',
      "Somebody's watching me. Show me you can handle yourself and we'll talk more.",
    ],
  },
  {
    chapter: 2, chapterTitle: 'OLD DEBTS', title: 'SHAKE THE TAIL', contact: 'deacon',
    objective: 'Destroy the hostile ship shadowing the lane.', trigger: 'pirates', amount: 1, spawn: 'tail',
    lines: [
      "There's a ship shadowing the trade lane, and it didn't get there by accident.",
      "Burn that tail out of the sky. Then I'll believe you're serious.",
    ],
  },
  {
    chapter: 2, chapterTitle: 'OLD DEBTS', title: 'THE IMPOUNDED MANIFEST', contact: 'deacon',
    objective: 'Take the trail to Outpost Korrex.', trigger: 'station', target: 'OUTPOST KORREX',
    lines: [
      "Alright, you've earned it. The Navy impounded Corwin's last manifest before he died.",
      'Only Commander Reyes at Outpost Korrex can pull it. Fair warning: Reyes hates smugglers.',
    ],
  },
  {
    chapter: 3, chapterTitle: 'THE OFFICER', title: "REYES' TERMS", contact: 'reyes',
    objective: 'Convince Commander Reyes to release the file.', trigger: 'talk',
    lines: [
      "Corwin Vann's manifest. Classified over my head, and I resent that.",
      "Who are you, and why should I hand it over? ...His kin. And honest about it. That's rare.",
      "Here: a decrypted fragment. Coordinates near Graxis. You didn't get it from me.",
    ],
  },
  {
    chapter: 4, chapterTitle: 'THE DISCOVERY', title: 'THE ARCHIVIST', contact: 'locke',
    objective: 'Bring the fragment to Research Station Helix.', trigger: 'station', target: 'RESEARCH STATION HELIX',
    lines: [
      'Forgive the intrusion. Dr. Sena Locke, Research Station Helix. I can read that fragment.',
      'Bring it to me before the Combine realizes it still exists. Please hurry.',
    ],
  },
  {
    chapter: 4, chapterTitle: 'THE DISCOVERY', title: 'GHOST SIGNAL', contact: 'locke',
    objective: 'Survey Graxis where the shard points.', trigger: 'planet', target: 'GRAXIS',
    lines: [
      "It's decoded! A derelict cache in the cloud tops of the gas giant Graxis. Corwin found it.",
      "Fly out to Graxis and run a sensor sweep. I need to know it's really there.",
    ],
  },
  {
    chapter: 5, chapterTitle: 'THE RECKONING', title: 'THE BROKER', contact: 'halvarn',
    objective: "Hear Halvarn's offer.", trigger: 'talk',
    lines: [
      "You've been busy, pilot. I am Halvarn, of the Brightline Combine.",
      "I'll buy the shard, and your silence, for a very generous number.",
      'Corwin refused me too. Do consider how that went for him.',
    ],
  },
  {
    chapter: 5, chapterTitle: 'THE RECKONING', title: 'NO CLEAN EXIT', contact: 'halvarn',
    objective: "Destroy 3 of Halvarn's enforcers.", trigger: 'pirates', amount: 3, spawn: 'enforcers',
    lines: [
      "A pity. I've dispatched enforcers. This was always how it ended.",
      "You won't survive the next few minutes.",
    ],
  },
  {
    chapter: 5, chapterTitle: 'THE RECKONING', title: 'ASHGRAVE', contact: 'halvarn',
    objective: "Destroy Halvarn's flagship, the Ashgrave.", trigger: 'boss', spawn: 'boss',
    lines: [
      "Enough. I've run out of people to send, so I've come myself.",
      'The Ashgrave will finish this. Personally.',
    ],
  },
  {
    chapter: 5, chapterTitle: 'THE RECKONING', title: "CORWIN'S LEGACY", contact: 'mara',
    objective: 'Regroup at Shipyard Delta.', trigger: 'station', target: 'SHIPYARD DELTA',
    lines: [
      "You did it. Halvarn's gone, and the cache is safe.",
      "Dock at Shipyard Delta and regroup. Corwin's discovery is yours now.",
      "What you do with it is your call. He'd have been proud.",
    ],
  },
];

/** What the story needs from the world. */
export interface StoryHost {
  spawnStoryShips(kind: 'tail' | 'enforcers' | 'boss'): void;
  /** Distance from the player to a named station or planet (Infinity if unknown). */
  distanceTo(name: string, kind: 'station' | 'planet'): number;
  storyReward(credits: number, text: string): void;
}

export class Story {
  beat = 0;
  /** Index of the comms line being shown; -1 when the channel is closed. */
  line = -1;
  /** Typewriter progress (characters shown). */
  chars = 0;
  kills = 0;
  complete = false;
  /** Seconds the "objective complete" flash stays up. */
  flash = 0;

  constructor(private host: StoryHost) {}

  get current(): Beat | null {
    return this.complete ? null : BEATS[this.beat];
  }

  get talking(): boolean {
    return this.line >= 0;
  }

  start(): void {
    this.enter(0);
  }

  private enter(i: number): void {
    this.beat = i;
    this.kills = 0;
    this.chars = 0;
    const b = BEATS[i];
    this.line = b.lines.length ? 0 : -1;
    if (b.spawn) this.host.spawnStoryShips(b.spawn);
  }

  /** Player pressed the talk key: finish the typewriter, or move to the next line. */
  advance(): void {
    const b = this.current;
    if (!b || this.line < 0) return;
    const text = b.lines[this.line];
    if (this.chars < text.length) {
      this.chars = text.length;
      return;
    }
    this.line++;
    this.chars = 0;
    if (this.line >= b.lines.length) {
      this.line = -1;
      if (b.trigger === 'talk') this.finish();
    }
  }

  onKill(hostile: boolean, isBoss: boolean, isEnforcer: boolean): void {
    const b = this.current;
    if (!b) return;
    if (b.trigger === 'pirates' && hostile && (b.spawn !== 'enforcers' || isEnforcer)) this.kills++;
    if (b.trigger === 'boss' && isBoss) this.finish();
  }

  update(dt: number): void {
    this.flash = Math.max(0, this.flash - dt);
    const b = this.current;
    if (!b) return;
    if (this.line >= 0) this.chars = Math.min(b.lines[this.line].length, this.chars + dt * 55);
    if (b.trigger === 'station' && this.host.distanceTo(b.target!, 'station') < 160) this.finish();
    else if (b.trigger === 'planet' && this.host.distanceTo(b.target!, 'planet') < 0) this.finish();
    else if (b.trigger === 'pirates' && this.kills >= (b.amount ?? 1)) this.finish();
  }

  private finish(): void {
    const b = BEATS[this.beat];
    this.host.storyReward(250 * b.chapter, `OBJECTIVE COMPLETE: ${b.title}`);
    this.flash = 3;
    if (this.beat + 1 >= BEATS.length) {
      this.complete = true;
      this.line = -1;
      return;
    }
    this.enter(this.beat + 1);
  }
}

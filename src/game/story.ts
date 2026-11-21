/**
 * The storyline: "The Inheritance", ported from the original StoryCampaign.
 *
 * The pilot inherited a modest sum and a courier ship from their estranged
 * uncle, Corwin Vann, who died in a "docking accident" nobody believes. Hidden in
 * the inheritance is an encrypted data shard. Twelve beats over five chapters,
 * each driven by a contact on the comms channel. The original generated the
 * contacts' lines with a local LLM from each beat's brief; here they are scripted.
 *
 * After a contact has spoken, the pilot can answer with one of a few optional
 * replies. Each draws its own response, and a few carry small consequences
 * (an advance on credits, standing with the Hegemony); the story moves on
 * whichever is chosen.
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
  /** Optional replies offered once the contact has finished speaking. */
  choices?: Choice[];
}

/** Something the pilot can say back, and how the contact answers. */
export interface Choice {
  text: string;
  reply: string[];
  credits?: number;
  /** [race id, standing change]. */
  standing?: [number, number];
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

const R_HELIOS = 0;

const CHOICES: Record<string, Choice[]> = {
  'A VOICE FROM THE ESTATE': [
    { text: 'WHO ARE YOU TO CORWIN?', reply: ['His niece, and executor of an estate that was mostly debts and secrets.', 'He trusted me with the secrets. Now I am trusting you.'] },
    { text: "WHAT'S ON THE SHARD?", reply: ["I don't know, and that scares me. It's locked with an old smuggler's cipher.", 'Corwin flew cargo with a man called Deacon. If anyone can read it, he can.'] },
    { text: "I'M JUST A COURIER. FIND SOMEONE ELSE.", reply: ["Whoever killed Corwin won't care what you are. The shard is on your ship.", "You're in this whether you like it or not. I'm sorry."] },
  ],
  "THE ONLY MAN WHO'LL TALK": [
    { text: 'WHY WOULD DEACON HELP ME?', reply: ['He owes Corwin his life. Twice. Remind him of the Korrex run if he gets cagey.'] },
    { text: 'ANY ADVICE?', reply: ["Don't say the word 'shard' on an open channel. And don't let him sell you anything."] },
  ],
  "DEACON'S PRICE": [
    { text: 'I CAN HANDLE MYSELF.', reply: ["Words are cheap. Ships aren't. We'll see."] },
    { text: 'WHAT WAS CORWIN HAULING?', reply: ['Sealed crates under Combine seals. He never opened them and neither did I. Smart men don\'t.'] },
    { text: 'NAME YOUR PRICE.', reply: ["Ha. Corwin's kin after all. Here's an advance on the trouble. Don't drink it."], credits: 300 },
  ],
  'SHAKE THE TAIL': [
    { text: "WHO'S FLYING IT?", reply: ['No transponder, no colors. That means money, not pirates.'] },
    { text: 'CONSIDER IT DONE.', reply: ["Good. Don't let it reach a station. Burn it in open space."] },
  ],
  'THE IMPOUNDED MANIFEST': [
    { text: 'WILL REYES ARREST ME?', reply: ["Not if you're polite and your hold is clean. Dump anything you wouldn't want scanned."] },
    { text: 'YOU COMING WITH ME?', reply: ["To a Navy outpost? I'd rather kiss a reactor. You're on your own, kid."] },
  ],
  "REYES' TERMS": [
    { text: 'I WANT JUSTICE FOR CORWIN.', reply: ["Justice is what I'm paid for. Bring me proof and I'll see it done."], standing: [R_HELIOS, 5] },
    { text: 'I CAN PAY FOR THE FILE.', reply: ['Careful. Bribing a Hegemony officer is a crime. ...I will forget you said that.'], standing: [R_HELIOS, -3] },
    { text: 'WHO CLASSIFIED IT?', reply: ['The order came through Combine liaisons. Brightline money, Navy seals. Make of that what you will.'] },
  ],
  'THE ARCHIVIST': [
    { text: 'HOW DO YOU KNOW ABOUT THE FRAGMENT?', reply: ['I archive deep-space signals. Corwin pinged my array three weeks ago. Then he stopped.'] },
    { text: 'CAN I TRUST YOU?', reply: ['You can trust that the Combine wants this buried, and I want it understood. Those are not the same.'] },
  ],
  'GHOST SIGNAL': [
    { text: 'WHAT KIND OF CACHE?', reply: ['Pre-collapse. Old enough that nobody owns it, valuable enough that someone will kill for it.'] },
    { text: 'ON MY WAY.', reply: ['Watch the cloud tops. The sensors there lie when the storms are up.'] },
  ],
  'THE BROKER': [
    { text: 'NAME A NUMBER.', reply: ['Fifty thousand credits, a clean record, and you forget the name Corwin Vann.', "...You're stalling. I don't care for stalling."] },
    { text: 'YOU KILLED HIM.', reply: ['I offered him a fortune. He chose a docking clamp instead. Choices have weight, pilot.'] },
    { text: 'GO TO HELL, HALVARN.', reply: ["Then I'll meet you there. I've arranged transport for both of us."] },
  ],
  'NO CLEAN EXIT': [
    { text: 'SEND MORE.', reply: ['Oh, I intend to.'] },
    { text: 'CALL THEM OFF AND WALK AWAY.', reply: ['Generous. Foolish, but generous. No.'] },
  ],
  ASHGRAVE: [
    { text: "YOU'RE OUT OF PEOPLE.", reply: ['I was never short of people, pilot. Only of patience.'] },
    { text: 'THIS ENDS NOW.', reply: ['Yes. It does.'] },
  ],
  "CORWIN'S LEGACY": [
    { text: 'WHAT DO WE DO WITH THE CACHE?', reply: ['Study it, carefully. Dr. Locke has ideas. Corwin would have wanted it shared.'] },
    { text: 'I COULD SELL IT.', reply: ['You could. Halvarn would have. Think about who you want to be, pilot.'] },
    { text: "HE'D BE PROUD OF YOU TOO.", reply: ["...Thank you. Find me at Kestrel Haven sometime. I'm buying."], standing: [R_HELIOS, 3] },
  ],
};
for (const b of BEATS) b.choices = CHOICES[b.title];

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
  /** Who is speaking and what: the beat's own lines, or the contact's answer to a reply. */
  private script: string[] = [];
  private stage: 'lines' | 'choice' | 'reply' = 'lines';
  /** Highlighted reply while choosing, and the reply the pilot gave (shown above the answer). */
  choiceSel = 0;
  said = '';
  private pendingSpawn: 'tail' | 'enforcers' | 'boss' | null = null;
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

  /** The pilot is picking a reply. */
  get choosing(): boolean {
    return this.stage === 'choice';
  }

  get choices(): Choice[] {
    return this.current?.choices ?? [];
  }

  /** The line on the channel right now ('' when closed). */
  get text(): string {
    return this.line >= 0 ? this.script[this.line] ?? '' : '';
  }

  /** True while the contact is answering one of the pilot's replies. */
  get replying(): boolean {
    return this.stage === 'reply';
  }

  start(): void {
    this.enter(0);
  }

  private enter(i: number): void {
    this.beat = i;
    this.kills = 0;
    this.chars = 0;
    const b = BEATS[i];
    this.script = b.lines;
    this.stage = 'lines';
    this.said = '';
    this.line = b.lines.length ? 0 : -1;
    // Whoever the beat sends in arrives once the contact has finished talking.
    this.pendingSpawn = b.spawn ?? null;
  }

  /** Player pressed the talk key: finish the typewriter, or move to the next line. */
  advance(): void {
    const b = this.current;
    if (!b || this.line < 0 || this.stage === 'choice') return;
    const text = this.script[this.line];
    if (this.chars < text.length) {
      this.chars = text.length;
      return;
    }
    if (this.line + 1 < this.script.length) {
      this.line++;
      this.chars = 0;
      return;
    }
    // The contact has finished: offer replies once, then close the channel.
    if (this.stage === 'lines' && b.choices?.length) {
      this.stage = 'choice';
      this.choiceSel = 0;
      return;
    }
    this.line = -1;
    this.stage = 'lines';
    if (b.trigger === 'talk') this.finish();
  }

  /** The pilot answers; returns the choice so the world can apply its consequences. */
  choose(i: number): Choice | null {
    const b = this.current;
    if (!b || this.stage !== 'choice' || !b.choices?.[i]) return null;
    const c = b.choices[i];
    this.stage = 'reply';
    this.said = c.text;
    this.script = c.reply;
    this.line = 0;
    this.chars = 0;
    return c;
  }

  onKill(hostile: boolean, isBoss: boolean, isEnforcer: boolean): void {
    const b = this.current;
    if (!b) return;
    if (b.trigger === 'pirates' && hostile && (b.spawn !== 'enforcers' || isEnforcer)) this.kills++;
    if (b.trigger === 'boss' && isBoss) this.finish();
  }

  update(dt: number): void {
    this.flash = Math.max(0, this.flash - dt);
    if (this.pendingSpawn && this.line < 0) {
      this.host.spawnStoryShips(this.pendingSpawn);
      this.pendingSpawn = null;
    }
    const b = this.current;
    if (!b) return;
    if (this.line >= 0) this.chars = Math.min(this.script[this.line].length, this.chars + dt * 55);
    if (b.trigger === 'station' && this.host.distanceTo(b.target!, 'station') < 160) this.finish();
    else if (b.trigger === 'planet' && this.host.distanceTo(b.target!, 'planet') < 0) this.finish();
    else if (b.trigger === 'pirates' && this.kills >= (b.amount ?? 1)) this.finish();
  }

  /** Pick the story up again from a saved game: the beat is entered afresh (its lines replay). */
  resume(beat: number, complete: boolean): void {
    if (complete) {
      this.beat = BEATS.length - 1;
      this.complete = true;
      this.line = -1;
      return;
    }
    this.complete = false;
    this.enter(Math.max(0, Math.min(BEATS.length - 1, beat)));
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

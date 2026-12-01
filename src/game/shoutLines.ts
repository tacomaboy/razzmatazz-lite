/**
 * What the enemy pilots shout at Razz (game/juice.ts Shouts): one bank per race, in each race's own voice, and
 * one for raiders of any race. Upper-case, one short line each. By what is happening: engage (a hostile picks
 * Razz out), hurt (Razz has hurt them badly), dying (about to go: ejecting, or a curse), bighit (they landed a heavy hit).
 */
export type ShoutKind = 'engage' | 'hurt' | 'dying' | 'bighit';
export type ShoutBank = Record<ShoutKind, readonly string[]>;

export const RACE_SHOUTS: readonly ShoutBank[] = [
  // 0 HELIOS: solar empire, faith, light of dying star
  {
    engage: [
      'THE SUN JUDGES YOU, RAZZ.',
      'YOUR SHADOW DIES IN MY LIGHT.',
      'SURRENDER TO THE RADIANCE.',
      'I AM THE SUN\'S FIST, RAZZ.',
      'BURN IN THE TRUTH OF LIGHT.',
    ],
    hurt: [
      'MY CORE STILL BURNS, RAZZ.',
      'EVEN DAMAGED, I AM LIGHT.',
      'YOUR WEAKNESS BURNS BRIGHT.',
      'THE SUN DOES NOT BLEED.',
    ],
    dying: [
      'EJECTING! THE SUN WILL RISE!',
      'I RETURN TO THE CORE.',
      'MY LIGHT IS EXTINGUISHED.',
      'FADE... TO DARKNESS.',
    ],
    bighit: [
      'A SMALL FLARE IN YOUR SHIELD.',
      'YOU FEEL THE SUN\'S KISS?',
      'I BURN YOU DEEP, RAZZ.',
      'YOUR HULL SINGS IN PAIN.',
      'A SPARK AGAINST MY FLAME.',
    ]
  },
  // 1 NADIR: void pragmatists, survivalists
  {
    engage: [
      'YOU ARE A HEAT SIGNATURE, RAZZ.',
      'I SEE YOUR FLESH BURN.',
      'SURVIVAL REQUIRES PREEMPTION.',
      'YOU ARE ALREADY DEAD, RAZZ.',
      'I AM THE DARK. YOU ARE THE FLAME.',
    ],
    hurt: [
      'YOUR WEAPON IS INEFFICIENT.',
      'I STILL BREATHE IN THE VOID.',
      'DAMAGE IS DATA, NOT FEAR.',
      'YOU SPEND OXYGEN TO HURT ME.',
      'MY METABOLISM ABSORBS YOU.',
    ],
    dying: [
      'EJECTING. NOTHING PERSONAL.',
      'SYSTEMS FAILING. GOOD.',
      'I RETURN TO THE DARK.',
      'NO LIGHT. NO PAIN. NO FEAR.',
      'FINAL BREATH: SILENCE.',
    ],
    bighit: [
      'YOUR HIT WAS WASTED ENERGY.',
      'I FELT THAT. GOOD.',
      'YOU HURT ME. I STILL LIVE.',
      'A MINOR FLUCTUATION.',
      'YOUR CANNONS ARE BLUNT.',
    ]
  },
  // 2 VEX: fast, aggressive, cocky hunters
  {
    engage: [
      'I SEE YOUR FLANK, RAZZ.',
      'PREY IS BLIND IN THE STORM.',
      'I AM THE HUNT, RAZZ.',
      'YOUR SHIP IS SLOW, RAZZ.',
      'I AM THE CLAWS IN THE VOID.',
    ],
    hurt: [
      'YOU BITE BACK? GOOD.',
      'I FEEL THE CUT. I LIKE IT.',
      'HURT ME? I\'LL HURT YOU MORE.',
      'YOUR WEAPON IS A TICKLE.',
      'I AM STILL FASTER THAN YOU.',
    ],
    dying: [
      'EJECTING! NEXT TIME, RAZZ!',
      'I\'LL BE BACK IN THE SHADOWS.',
      'A CLEAN KILL... NOT FOR ME.',
      'THE VOID HUNGERS FOR MORE.',
      'I AM NOT DONE HUNTING.',
    ],
    bighit: [
      'I BIT DEEP, RAZZ.',
      'YOU BLED WELL.',
      'THAT ONE STUNG, DIDN\'T IT?',
      'I AM THE STING IN YOUR FLESH.',
      'YOU FELT THAT? GOOD.',
    ]
  },
  // 3 OSSAR: heavy-industry engineers, gruff
  {
    engage: [
      'I AM A FORGE, RAZZ.',
      'YOUR SHIP IS WASTE METAL.',
      'I AM THE PRESS THAT CRUSHES.',
      'I\'LL SMASH YOU INTO SCRAP.',
      'I AM THE ANVIL OF OSSAR.',
    ],
    hurt: [
      'A DENT. NOT A CRACK.',
      'I ABSORB IMPACT. LIKE STEEL.',
      'YOU HURT MY ARMOR? GOOD.',
      'MY METAL IS STRONGER THAN YOU.',
      'YOUR WEAPON IS BLUNT.',
    ],
    dying: [
      'EJECTING! SHE WAS A GOOD SHIP!',
      'MY CORE IS CRACKED. GOOD.',
      'I AM SCRAP... BUT I FELL WELL.',
      'THE FORGE COOLS. I AM GONE.',
    ],
    bighit: [
      'I CRUSHED YOUR SHIELD.',
      'THAT WAS A FULL-POWER BLAST.',
      'YOU FELT THE PRESSURE?',
      'I HAMMERED YOUR HULL.',
      'A CLEAN HIT. LIKE FORGING.',
    ]
  },
  // 4 THYREN: biomechanical explorers, organic, patient
  {
    engage: [
      'I AM THE FLESH THAT HUNTS.',
      'YOUR PULSE IS HEARD, RAZZ.',
      'I AM THE ROOT IN THE STARS.',
      'YOU ARE PREY IN MY GROWTH.',
      'I AM THE SILENT STALKER.',
    ],
    hurt: [
      'MY FLESH HEALS. YOU DO NOT.',
      'A MINOR SCAR IN MY BARK.',
      'YOU HURT ME? I FEEL YOU.',
      'MY METABOLISM CONVERTS PAIN.',
      'I AM STILL GROWING, RAZZ.',
    ],
    dying: [
      'THE SHIP IS DYING! EJECTING!',
      'I RETURN TO THE SOIL OF SPACE.',
      'MY GROWTH ENDS... FOR NOW.',
      'I AM NOT DEAD. I AM SLEEPING.',
    ],
    bighit: [
      'I FELT THAT IN MY BONE.',
      'YOUR HIT IS A WOUND IN ME.',
      'I AM STILL STANDING, RAZZ.',
      'A PAINFUL BUT INFORMATIVE HIT.',
      'YOU STUNG MY FLESH.',
    ]
  },
  // 5 KAELOS: crystalline archivists, formal, grudge-keepers
  {
    engage: [
      'YOUR DEBT IS RECORDED, RAZZ.',
      'I AM THE ARCHIVE OF YOUR FOLLY.',
      'YOUR DEATH IS LOGGED, RAZZ.',
      'I AM THE JUDGMENT OF KAELOS.',
      'YOUR FATE IS ENGRAVED IN STONE.',
    ],
    hurt: [
      'A MINOR ERROR IN MY STRUCTURE.',
      'YOU HURT ME. I REMEMBER.',
      'YOUR WEAPON IS IMPRECISE.',
      'I WILL RECALL THIS IN 300 CYCLES.',
      'A CRACK IN MY PRIDE.',
    ],
    dying: [
      'EJECTING. THIS IS RECORDED.',
      'I AM DELETED. BUT NOT ERASED.',
      'THE ARCHIVE IS INCOMPLETE.',
      'I AM GONE. BUT MY NAME REMAINS.',
      'MY FINAL ENTRY: RAZZ KILLED ME.',
    ],
    bighit: [
      'A PRECISE STRIKE. WELL DONE.',
      'I HAVE LOGGED YOUR VICTORY.',
      'YOU HIT ME. I ACKNOWLEDGE.',
      'YOUR HIT IS IN THE RECORDS.',
      'A VALID POINT AGAINST MY DEFENSE.',
    ]
  },
  // 6 MORVAK: scavengers, greedy, gleeful
  {
    engage: [
      'YOUR SHIP IS MINE, RAZZ.',
      'I SEE SCRAP IN YOUR FLESH.',
      'I AM THE SCYTHE, RAZZ.',
      'YOU ARE A BOUNTY WAITING.',
      'I AM THE HUNGER IN THE VOID.',
    ],
    hurt: [
      'YOU HURT MY SCRAP? GOOD.',
      'I STILL HAVE PARTS TO SPARE.',
      'MY SCRAP IS STILL VALUABLE.',
      'YOU HURT ME? I\'LL STEAL MORE.',
      'I AM STILL SALVAGEABLE.',
    ],
    dying: [
      'EJECTING! KEEP THE SCRAP, THIEF!',
      'I AM SCRAP NOW. GOOD.',
      'THE HUNGER IS FED... WITH ME.',
      'I RETURN TO THE DUST.',
      'MY VALUE IS EXPIRED.',
    ],
    bighit: [
      'I TOOK YOUR PARTS, RAZZ.',
      'THAT HIT WAS PURE SCRAP.',
      'YOU FELT THE PULL OF MY HOOK?',
      'I STOLE YOUR SHIELD.',
      'A CLEAN HARVEST.',
    ]
  },
  // 7 DREYNE: elegant aristocrat bankers, sneering
  {
    engage: [
      'YOUR DEBT IS DUE, RAZZ.',
      'I AM THE COLLECTION, RAZZ.',
      'YOUR SHIP IS COLLATERAL.',
      'YOU OWE ME YOUR LIFE, RAZZ.',
      'I AM THE INTEREST ON YOUR FOLLY.',
    ],
    hurt: [
      'A MINOR DEDUCTION FROM YOUR FLESH.',
      'YOU HURT ME? I\'LL CHARGE YOU.',
      'MY EQUITY IS STILL POSITIVE.',
      'YOU ARE IN THE RED, RAZZ.',
      'A SMALL LOSS IN MY LEDGER.',
    ],
    dying: [
      'EJECTING! MY LAWYERS WILL HEAR!',
      'I AM BANKRUPT... BUT NOT FORGOTTEN.',
      'THE FINAL BALANCE: YOU WIN.',
      'I AM DELETED FROM THE LEDGER.',
      'MY ESTATE IS YOURS. FOR A FEE.',
    ],
    bighit: [
      'I COLLECTED ON MY BET, RAZZ.',
      'THAT WAS A PROFITABLE HIT.',
      'YOU PAID IN FULL. GOOD.',
      'I DEBITED YOUR SHIELD.',
      'A CLEAN TRANSACTION.',
    ]
  },
  // 8 IXARA: hive mind, WE, flat and chilling
  {
    engage: [
      'WE SEE YOU, RAZZ.',
      'WE ARE THE STORM THAT SWALLOWS.',
      'YOU ARE A FLAW IN OUR DESIGN.',
      'WE ARE THE HIVE. YOU ARE THE ERROR.',
      'WE ARE COMING. WE ARE HERE.',
    ],
    hurt: [
      'A MINOR ERROR IN OUR FLESH.',
      'WE ABSORB YOUR WEAKNESS.',
      'YOU HURT US? WE STILL ARE.',
      'OUR SYSTEMS ADAPT TO YOU.',
      'A MINOR GLITCH IN OUR MIND.',
    ],
    dying: [
      'THIS CELL FAILS. EJECTING.',
      'WE ARE NOT DEAD. WE ARE REDISTRIBUTED.',
      'OUR SIGNAL FADES... BUT NOT GONE.',
      'YOU ARE A FLAW. WE ARE THE FIX.',
      'WE RETURN TO THE WHOLE.',
    ],
    bighit: [
      'WE FELT THAT IN OUR MIND.',
      'A STRIKE AGAINST OUR FLESH.',
      'YOU HURT US. GOOD.',
      'WE RECORD YOUR AGGRESSION.',
      'A MINOR ERROR IN OUR DEFENSE.',
    ]
  }
];

export const PIRATE_SHOUTS: ShoutBank = {
  engage: [
    'YOUR CARGO IS MINE, RAZZ.',
    'I AM THE PIRATE, YOU ARE THE PRIZE.',
    'I AM THE BLADE IN THE NIGHT.',
    'YOU ARE OUTLAWED, RAZZ.',
    'I AM THE THIEF IN YOUR SHADOW.',
  ],
  hurt: [
    'YOU HURT ME? I\'LL STEAL MORE.',
    'MY BLOOD IS SPILLED. GOOD.',
    'I STILL HAVE PARTS TO FIGHT.',
    'YOU HURT ME? I\'LL PAY YOU BACK.',
    'I AM STILL ALIVE. STILL PIRATE.',
  ],
  dying: [
    'EJECTING! CURSE YOU, RAZZ!',
    'MY SHIP IS GONE... BUT NOT MY NAME.',
    'I AM DEAD. MY SHIP IS SCRAP.',
    'I AM GONE. TAKE MY SHIP. BURN IT.',
  ],
  bighit: [
    'I TOOK YOUR CARGO, RAZZ.',
    'THAT HIT WAS PURE PIRACY.',
    'YOU FELT THE PAIN OF THE PIRATE?',
    'I STOLE YOUR SHIELD.',
    'A CLEAN RAID.',
  ]
};

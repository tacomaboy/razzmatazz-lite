"""
The catalogue of Razzmatazz Lite's sound effects: one entry per name the game asks for
(src/audio/sound.ts, SfxName), plus the loops it plays continuously.

Each entry:
  prompt   what ElevenLabs is asked for: the source, then the attack, body and tail, concrete
  caption  a short plain description the CLAP judge scores takes against
  seconds  length to ask for (and to trim to)
  takes    how many new takes to buy in the first round
  seeds    sounds from the original Razzmatazz that compete with the new takes
  variants how many of the best takes to keep, for sounds heard many times a second
  loop     a continuous loop (asked for as a seamless loop, scored for steadiness)
"""

S = {}


def add(name, prompt, caption, seconds=1.0, takes=3, seeds=(), variants=1, loop=False):
    S[name] = dict(prompt=prompt, caption=caption, seconds=seconds, takes=takes, seeds=list(seeds), variants=variants, loop=loop)


# ---- weapons and impacts in space ---------------------------------------------------------
add("laser", "Sci-fi spaceship laser cannon firing a single bolt: a bright crisp electric zap with a quick "
    "descending pew and a very short clean tail, punchy arcade space shooter sound", "a sci-fi laser gun shot, pew",
    0.6, takes=3, seeds=["FireLaserCannon"], variants=3)
add("cannon", "Heavy warship turret cannon firing one round in space: a deep punchy boom with a metallic "
    "mechanical kick and a short rumbling tail", "a heavy cannon firing, deep boom", 1.0, takes=3, seeds=["FireCannon", "FireFlak"], variants=2)
add("missile", "Missile launching from a starfighter: a sharp ignition pop and a roaring rocket hiss that "
    "quickly flies away", "a rocket missile launch whoosh", 1.2, takes=2, seeds=["FireMissile"])
add("shieldHit", "Energy shield absorbing a laser hit: a bright electric crackle and a resonant shimmering "
    "force-field ring", "an energy shield being hit, electric shimmer", 0.8, takes=2, seeds=["ShieldHit"], variants=2)
add("hullHit", "Laser bolt slamming into a spaceship's metal hull: a heavy metallic clang with a crunch and "
    "rattling debris", "a metal hull hit, clang and crunch", 0.8, takes=2, seeds=["HullHit"], variants=2)
add("explode", "A spaceship exploding: a powerful booming blast with a crackling roaring fireball and metal "
    "debris scattering away", "a large explosion, boom", 2.2, takes=3, seeds=["Explosion"], variants=2)
add("rockHit", "A laser hitting an asteroid: a sharp stony crack with a spray of gravel", "a rock being hit, stone crack",
    0.6, takes=3, variants=2)
add("rockBreak", "An asteroid shattering: a deep rocky crunch breaking apart into tumbling stone chunks and gravel",
    "rocks shattering and crumbling", 1.2, takes=3)
add("pickup", "Picking up a supply crate in a video game: a solid metal clunk and a short bright two-note "
    "confirmation beep", "picking up an item, clunk and blip", 0.8, takes=2, seeds=["SalvagePickup"])
add("mine", "A rock cracking and breaking apart, with small pebbles falling and clattering", "mining ore, crystal crack", 0.6, takes=3)

# ---- the pilot's own ship ----------------------------------------------------------------------
add("lockTick", "A single short soft targeting computer beep, clean electronic tone", "a short electronic beep", 0.5, takes=3)
add("lockOn", "Missile lock acquired in a fighter jet cockpit: a fast steady high-pitched electronic tone, "
    "urgent and clear", "a missile lock tone, high beeping", 0.8, takes=3)
add("lockLost", "Targeting lock lost: a short soft falling electronic tone", "a falling electronic tone", 0.5, takes=3)
add("boost", "Spaceship afterburner kicking in: a powerful rushing thrust roar that swells quickly", "a jet engine thrust boost roar",
    1.2, takes=3)
add("shieldDown", "Starship energy shield failing: a crackling power surge collapsing into a descending electronic whine",
    "a force field shutting down, power down whine", 1.4, takes=2, seeds=["ShieldDown"])
add("shieldUp", "Starship energy shield coming back online: a rising electronic hum and a bright shimmering "
    "force-field chime", "a force field powering up, rising hum", 1.2, takes=3)
add("hullAlarm", "Spaceship cockpit hull damage warning: two short urgent electronic alarm tones", "a warning alarm beeping",
    1.2, takes=2, seeds=["EventAlert"])
add("warpCharge", "Warp drive spooling up: a rising electric hum and whirring energy building steadily to a peak",
    "an engine powering up, rising whine", 2.8, takes=2, seeds=["WarpSpool"])
add("warpJump", "Spaceship jumping to faster than light: a sharp energy burst and a powerful whoosh receding into silence",
    "a sci-fi warp jump, energy burst and whoosh", 1.8, takes=2, seeds=["WarpJump"])
add("warpArrive", "Spaceship dropping out of hyperspace: a rushing reversed whoosh that lands in a settling boom",
    "a whoosh arriving with a boom", 1.6, takes=3, seeds=["WarpArrive"])
add("warpFail", "Starship drive failing to engage: a power-up that sputters and dies with an electric fizzle and a clunk",
    "a machine failing to start, power failure", 1.2, takes=3)
add("gateJump", "Huge jump gate engaging around a ship: a deep resonant power-up hum swelling with shimmering "
    "energy into a bright whoosh", "a portal activating, shimmering hum and whoosh", 2.2, takes=2, seeds=["GateEngage", "GateArrive"])
add("dockStart", "Space station docking computer accepting an approach: two calm clean chime tones", "a two-tone chime", 0.8, takes=3)
add("dockClamp", "Heavy docking clamps locking onto a spaceship: a deep mechanical clunk and a hydraulic hiss",
    "mechanical clamps locking, clunk and hiss", 1.4, takes=2, seeds=["DockClamp"])
add("launch", "A spaceship engine igniting and roaring away: a short hiss, then a powerful rising rocket roar", "a spaceship undocking and launching", 1.6, takes=2, seeds=["Undock"])
add("reentry", "A spacecraft diving into a planet's atmosphere: a building roaring rush of wind and fire with a "
    "deep rumble", "atmospheric re-entry roar, rushing wind and fire", 2.6, takes=3)
add("boardCut", "A boarding tube cutting into a spaceship hull: a loud cutting torch screech and sparks, ending in "
    "a heavy metal thud as the hatch falls in", "a cutting torch on metal then a thud", 2.0, takes=3)
add("castOff", "A boarding tube detaching from a ship: a hydraulic hiss of air and a metallic clunk", "an airlock release, hiss and clunk",
    1.2, takes=3)

# ---- story, contracts and money ----------------------------------------------------------------
add("comm", "Incoming radio transmission on a starship bridge: a short double chirp of static and a clean tone",
    "a radio transmission chirp", 0.8, takes=2, seeds=["CommsIncoming"])
add("objective", "Objective complete in a space game: a short bright triumphant synth chime flourish",
    "a success chime", 1.4, takes=2, seeds=["RankUp", "QuestComplete"])
add("missionAccept", "Mission accepted: a short positive rising electronic chime", "a positive chime", 1.0, takes=1, seeds=["QuestAccept"])
add("missionDone", "Mission complete: a triumphant bright electronic chime flourish with a coin sparkle",
    "a reward fanfare chime", 1.6, takes=1, seeds=["QuestComplete"])
add("missionFail", "Mission failed: a short low descending sad synth tone, three notes going down",
    "a failure sound, descending tones", 1.2, takes=3)
add("credits", "Credits paid into an account: a quick digital tick then a bright coin-like chime", "a coin chime",
    0.8, takes=1, seeds=["CreditsPaid"])
add("scan", "Sci-fi scanner sweep completing: a rising electronic scanning sweep ending in a clean confirmation beep",
    "an electronic scanner sweep", 1.0, takes=3)
add("distress", "Distress beacon picked up on the radio: a repeating urgent electronic SOS signal pulse with static",
    "an emergency beacon signal", 1.4, takes=3)

# ---- interface ---------------------------------------------------------------------------------
add("uiMove", "A very short soft computer menu click, like a quiet mouse click, clean and dry", "a soft click", 0.5, takes=3)
add("uiSelect", "Futuristic interface button press: a single short crisp digital click with a soft blip",
    "a button click", 0.5, takes=2, seeds=["UiSelect"])
add("uiBack", "A short soft computer interface click and blip falling in pitch, clean and dry", "a soft closing blip",
    0.6, takes=1, seeds=["UiClose"])
add("uiError", "Futuristic interface error: a short low double buzz, access denied", "an error buzz", 0.7, takes=2, seeds=["UiDenied"])
add("uiTab", "Futuristic interface tab switching: a short soft digital swipe and tick", "a soft digital swipe", 0.5, takes=3)
add("buy", "Buying goods at a market terminal: a crisp cash register ka-ching with coins", "a cash register, coins",
    0.8, takes=3, seeds=["CreditsPaid"])
add("sell", "Selling cargo at a market terminal: a stack of coins sliding and clinking, bright and quick",
    "coins clinking", 0.8, takes=3)
add("repair", "Repair tools working on a ship: a short burst of pneumatic wrench rattles and a welding hiss ending in "
    "a satisfying click", "power tools, pneumatic wrench", 1.2, takes=2, seeds=["RepairComplete"])
add("refuel", "Refueling a spaceship: a fuel hose clunking on, liquid gushing through a pipe, then a clank as it locks off",
    "fuel pumping through a hose", 1.4, takes=3)
add("door", "Sci-fi automatic sliding door opening: a quick pneumatic swoosh and a soft thud", "a sliding door swoosh",
    0.8, takes=3)
add("mapOpen", "Holographic star map opening: a soft rising digital shimmer and a gentle blip", "a hologram turning on",
    0.8, takes=2, seeds=["UiOpen"])
add("journalOpen", "A rugged datapad flipping open: a soft plastic click and a quick paper-like page swipe",
    "a book page turning", 0.6, takes=3)

# ---- aboard a boarded ship (on foot) -----------------------------------------------------------
add("bGun", "Sci-fi blaster pistol firing one shot indoors: a sharp punchy energy crack with a short metallic echo",
    "a blaster pistol shot", 0.6, takes=3, variants=2)
add("bGunEnemy", "Sci-fi rifle fired by an enemy guard down a metal corridor: a gritty heavier energy shot with "
    "a slightly distant echo", "a gunshot echoing in a corridor", 0.7, takes=3, variants=2)
add("bHurt", "A soldier in armour being hit by an energy bolt: a dull impact thump with an electric sizzle",
    "a body hit, thump", 0.5, takes=3)
add("bKill", "A guard in armour collapsing after being shot: a heavy body falling onto a metal deck with gear clattering",
    "a body falling onto a metal floor", 0.9, takes=3)
add("bDoor", "A heavy blast door on a warship sliding open: a hydraulic hiss and a deep grinding metal slide",
    "a heavy metal door sliding open", 1.0, takes=3)
add("hackKey", "Hacking a lock panel: a single short bright electronic key confirmation beep", "a short beep", 0.4, takes=3)
add("hackFail", "Hacking failed: a harsh electronic buzz and an alarm burst from a security panel", "a harsh error buzz",
    0.8, takes=3)
add("hackOk", "An electronic door lock unlocking: three quick rising beeps and a solid mechanical click",
    "an electronic lock unlocking", 0.8, takes=3)
add("bAlarm", "Warship intruder alarm: a loud wailing klaxon siren echoing through metal corridors",
    "an alarm siren klaxon", 2.0, takes=3)
add("bLoot", "Opening a metal supply locker and taking credits: a latch clack, a metal door creak and coins jingling",
    "opening a locker, coins jingling", 0.9, takes=3)
add("bMedkit", "Using a medical injector: a short pneumatic hiss and a soft healing chime", "a medical injector hiss",
    0.7, takes=3)
add("bBreak", "A starship's reactor machinery being shot to pieces: a violent electrical explosion with sparks, "
    "shattering glass and twisting metal", "machinery exploding with sparks", 1.6, takes=3)
add("bCountdown", "Self-destruct countdown beep: one loud clear urgent electronic beep", "a loud warning beep", 0.4, takes=3)

# ---- the talking heads ----------------------------------------------------------------------------
add("babble", "A chipmunk chattering fast in squeaky high-pitched cartoon gibberish, lots of short varied syllables, "
    "playful and expressive, no real words, dry and close", "a chipmunk chattering, squeaky cartoon gibberish", 3.0, takes=3, variants=2)

# ---- loops -------------------------------------------------------------------------------------
add("engineLoop", "Spaceship engine running steadily: a smooth powerful mid-range drone like a jet turbine idling, "
    "with a light airy thruster hiss", "a spaceship engine humming steadily", 4.0, takes=2, seeds=["EngineLoop"], loop=True)
add("ambPort", "Inside a busy space station concourse: distant crowd murmur, soft announcements, footsteps and a "
    "low ventilation hum, calm and steady", "an indoor crowd ambience, murmur and hum", 8.0, takes=2, loop=True)
add("ambBar", "A crowded sci-fi cantina: chatter and laughter, clinking glasses and soft background electronic music",
    "a busy bar ambience, chatter and glasses", 8.0, takes=2, loop=True)
add("ambShip", "Constant low machinery hum inside a large spaceship engine room: a steady drone with soft air "
    "ventilation, no beeps, no voices",
    "a spaceship interior hum", 8.0, takes=2, loop=True)

# Extra captions for sounds whose single caption the judge reads badly (it scores a take by
# its best caption). Plain, everyday wording works best with CLAP.
ALSO = {
    "pickup": ["a metal clunk followed by a beep", "an item collected in a video game"],
    "mine": ["a rock cracking", "stones breaking and pebbles falling"],
    "lockTick": ["a beep", "an electronic beep", "a short beep sound"],
    "lockOn": ["continuous beeping", "a high pitched electronic beeping alarm", "a radar lock tone"],
    "lockLost": ["a descending beep", "a short low electronic tone"],
    "boost": ["a rocket engine roaring", "a jet engine accelerating", "a loud whoosh of thrust"],
    "shieldUp": ["an electronic rising tone", "a sci-fi power up sound", "a humming power up"],
    "hullAlarm": ["an alarm beeping", "an electronic warning siren", "beeping alarm"],
    "dockClamp": ["a heavy metal clunk", "machinery clanking and hissing", "a loud mechanical thud"],
    "launch": ["a rocket taking off", "a hiss followed by an engine roar", "a spaceship engine starting"],
    "boardCut": ["metal grinding and sparks", "an angle grinder cutting metal", "a welding torch then a metal thud"],
    "missionAccept": ["a chime", "a pleasant electronic chime", "a notification sound"],
    "credits": ["a chime", "coins", "a cash register"],
    "scan": ["an electronic sweep", "a sci-fi scanning sound", "a rising beep"],
    "distress": ["an alarm signal beeping", "a morse code signal", "beeping with radio static"],
    "uiMove": ["a click", "a mouse click", "a tick"],
    "uiBack": ["a beep", "a soft electronic blip", "a click"],
    "uiTab": ["a click", "a whoosh", "a tick"],
    "buy": ["coins", "a cash register", "coins clinking"],
    "refuel": ["liquid flowing through a pipe", "a pump running", "water gushing"],
    "door": ["a door opening", "a sliding door", "a pneumatic hiss"],
    "bGunEnemy": ["a gunshot", "a laser gun shot", "a gunshot with echo"],
    "bDoor": ["a door opening", "a heavy door sliding", "a hydraulic hiss and metal scraping"],
    "hackKey": ["a beep", "a short electronic beep", "a button beep"],
    "hackOk": ["an electronic chime", "a lock clicking open", "rising beeps"],
    "bLoot": ["a locker opening", "coins jingling", "a metal door creaking open"],
    "ambPort": ["crowd murmur indoors", "people talking in a large hall", "a busy shopping mall"],
    "babble": ["a chipmunk chattering", "squeaky cartoon voice gibberish", "a small animal squeaking and chattering"],
    "ambShip": ["a low hum", "machinery humming", "an air conditioner hum", "an engine room drone"],
}

# Things the judge must not mistake for success.
NEGATIVES = ["white noise static", "silence", "a person talking", "music", "a dog barking", "wind blowing outdoors"]

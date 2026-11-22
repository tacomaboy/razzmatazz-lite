import re
p='tools/models/ships/lineup.ts'
t=open(p,encoding='utf8').read()
add={
 'helios':("a fat spear passing through a small round halo ring, a sun disc on the spine, a spear-point bow",
           "a spear inside a crescent wing whose horns sweep forward, a cargo drum under each wing, an orange tail fin, a spear-point bow"),
 'nadir':("a blunt docking collar, a pressure-sphere cabin, one fat passenger drum on a short spine, small square radiators, an engine block",
          "a blunt docking collar, a pressure-sphere cabin, a spine carrying a pair of cargo cylinders and a square radiator pair, an engine block"),
 'vex':("a claw, one broad curved blade on the port side curling forward past the nose of a stubby hull, a short stub with a pod to starboard",
        "a sickle, one long curved blade to port curling forward past the nose with a smaller hook inside it, a fat hull, a stub and drive pod to starboard"),
 'ossar':("a short U, two stubby pontoons either side of an open notch, a yellow crew cabin carried between them aft, a cab on the engine block",
          "a U-shaped lighter, two pontoons with hazard-banded bows either side of an open well, cargo containers in the well, a cab aft"),
 'thyren':("a small round skate, a nearly circular flat mantle with a humped back, glowing eyes on a rounded lip, two thin tails",
           "a small cuttlefish-like ray, an oval mantle with a scalloped fin down each side, glowing eyes on a rounded lip, two tails with a siphon between"),
 'kaelos':("a small faceted cross, a fat glowing core, a long bow shard, stubby side shards and two raked aft, a blunt drive prism astern",
           "a long hexagonal crystal bar with a glowing core at its middle, the bow end drawn to a long point, two pairs of side shards, a blunt drive prism astern"),
 'morvak':("a salvaged round cabin pod bolted off-centre onto a patched block, two mismatched jaws flaring open at the bow, a drum on one side, two engines of different sizes",
           "two patched hull blocks joined out of line, two mismatched jaws flaring open at the bow, a teal tank on one flank and a girder rack on the other, engines of different sizes"),
 'dreyne':("a rounded teardrop launch, full at the bow and fine at the tail, a glazed cabin band, twin burgundy tail fins in a V",
           "a small liner, a rounded teardrop hull with a glazed promenade deck, one tall burgundy tail fin, a small engine pod on a gold tailplane each side"),
 'ixara':("a ladybird-like beetle, a small head with mandibles, a thorax and a big round abdomen under domed wing covers split by a dark seam",
          "a scarab beetle, a head with mandibles, a broad shield of a thorax, long oval wing covers split by a seam, short legs"),
}
a=t.index('const SMALL: Record<string, string> = {'); b=t.index('};',a)+2
block=t[a:b]
out=['const SMALL: Record<string, string[]> = {']
for m in re.finditer(r"  (\w+): '([^']*)',", block):
    race, txt = m.group(1), m.group(2)
    head = txt.split(':')[0]   # "sun-cult craft in gold, ivory and orange"
    out.append(f"  {race}: ['{txt}',\n    '{head}: {add[race][0]}',\n    '{head}: {add[race][1]}'],")
assert len(out)==10
out.append('};')
t=t[:a]+'\n'.join(out)+t[b:]
a="(small ? SMALL : LANGUAGE)[race]"
assert a in t
t=t.replace(a,"small ? SMALL[race][i] : LANGUAGE[race]")
t=t.replace("(now `lineup.ts` SMALL, fighter forms only)","")
open(p,'w',encoding='utf8').write(t)

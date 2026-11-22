import re, io
p = 'tools/judge.mjs'
s = open(p, encoding='utf8').read()
def rep(a, b, count=1):
    global s
    assert s.count(a) >= 1, a[:50]
    s = s.replace(a, b, count)

rep(""" *   node tools/judge.mjs --dir gallery/stations --gemini      # judged by Gemini (gemini-flash-latest; --gemini <model> picks another)
""", """ *   node tools/judge.mjs --dir gallery/stations --gemini      # judged by Gemini (gemini-flash-latest; --gemini <model> picks another)
 *   node tools/judge.mjs --dir gallery/ships/judge --rubric ships --pairs race --pairs-only -top   # ships: see SHIPS below
""")
rep(""" * --parallel <n> (Gemini only: pictures in flight at once, default 4).
""", """ * --parallel <n> (Gemini only: pictures in flight at once, default 4),
 * --rubric ships (score ship sprites instead of places; pairs are compared on their greyscale
 * copies, <name>-grey.png, where the gallery has them), --pairs-only <text> (compare only
 * pictures whose names contain it), --report <name> (the report's file name, default judge:
 * keeps a partial --only run from overwriting the full report).
""")
rep("""const maxPairs = +opt('max-pairs', '40');
""", """const maxPairs = +opt('max-pairs', '40');
const rubric = opt('rubric', '');
if (rubric && rubric !== 'ships') { console.error(`unknown rubric ${rubric} (known: ships)`); process.exit(1); }
const pairsOnly = opt('pairs-only', '');
const report = opt('report', 'judge');
""")
rep("""/** One Gemini call""", """// SHIPS (--rubric ships): the fleet's lineup pictures (tools/models/ships/lineup.ts). The fleet's
// redesign is about geometry (every race had become the same dart in different paint), so the
// scores ask about shape and the pairs are shown in greyscale.
const SHIP_RUBRIC = `You are a strict art director reviewing ship sprites from a retro pixel-art space game.
Each picture shows ONE spaceship on a dark background, enlarged. The low resolution and visible pixels are the intended style: never mark a picture down for being pixelated or small.
You are told the ship's class, its race and that race's design language. Judge the ship against that.
Score each of these from 1 (poor) to 10 (excellent), using the whole range; 5 is merely acceptable:
- silhouette: does the outline alone read as a distinct, deliberate shape at this size?
- bow: is it obvious at a glance which end is the front?
- identity: does the SHAPE match the race's design language as described, and look unlike a generic sci-fi dart or arrowhead? (the right colours on a generic hull score low)
- family: could you place it with that race from its shape alone?
- craft: clean, deliberate pixel shapes, layered and detailed for its size; no noise, no stray dots, not a plain brick
- overall: your overall rating as game art
Then "best": the strongest thing about the ship (at most 12 words), and "worst": the weakest thing, the first thing you would fix (at most 14 words, concrete).
Answer with JSON only, exactly these keys: {"silhouette":n,"bow":n,"identity":n,"family":n,"craft":n,"overall":n,"best":"...","worst":"..."}`;

const SHIP_PAIR_RUBRIC = `You are a strict art director reviewing two ship sprites from a retro pixel-art space game (the pixelated look is intended).
They are the same class of ship from two DIFFERENT races, shown in greyscale so that only SHAPE counts: plan outline, proportions, where the mass sits, what sticks out, symmetry.
"different" from 1 to 10: 1 = the same hull, 3 = the same hull with different fins, 5 = the same basic layout with different parts, 8 = clearly different designs, 10 = two unrelated designs nobody could confuse.
Then "same": what the two share that they should not (at most 14 words), or "nothing".
Answer with JSON only: {"different":n,"same":"..."}`;

/** One Gemini call""")
rep("""const KEYS = ['clarity', 'detail', 'depth', 'identity', 'craft', 'overall'];""",
    """const ships = rubric === 'ships';
const KEYS = ships ? ['silhouette', 'bow', 'identity', 'family', 'craft', 'overall'] : ['clarity', 'detail', 'depth', 'identity', 'craft', 'overall'];
/** The picture a pair is compared on: ships use the greyscale copy when the gallery has one. */
const pairB64 = (name) => b64(ships && existsSync(join(dir, `${name}-grey.png`)) ? `${name}-grey` : name);""")
rep("""const j = await ask(host, RUBRIC, `This picture is meant to show: ${s.what}`, [b64(s.name)]);""",
    """const j = await ask(host, ships ? SHIP_RUBRIC : RUBRIC, `This picture is meant to show: ${s.what}`, [b64(s.name)]);""")
rep("""console.log(`${String(i + 1).padStart(3)}/${shots.length} ${s.name.padEnd(34)} overall ${row.overall}  detail ${row.detail}  identity ${row.identity}  | ${row.worst}`);""",
    """console.log(`${String(i + 1).padStart(3)}/${shots.length} ${s.name.padEnd(34)} overall ${row.overall}  ${ships ? `silhouette ${row.silhouette}` : `detail ${row.detail}`}  identity ${row.identity}  | ${row.worst}`);""")
s = s.replace("""writeFileSync(join(dir, 'judge.json'),""", """writeFileSync(join(dir, `${report}.json`),""")
rep("""  for (const s of shots) {
    const key""", """  for (const s of shots) {
    if (pairsOnly && !s.name.includes(pairsOnly)) continue;
    const key""")
rep("""const j = await ask(host, PAIR_RUBRIC, `First picture: ${a.what}. Second picture: ${b.what}.`, [b64(a.name), b64(b.name)]);""",
    """const j = await ask(host, ships ? SHIP_PAIR_RUBRIC : PAIR_RUBRIC, `First picture: ${a.what}. Second picture: ${b.what}.`, [pairB64(a.name), pairB64(b.name)]);""")
rep("""lines.push('## Weakest first', '', '| picture | overall | detail | depth | identity | craft | first thing to fix |', '|---|---|---|---|---|---|---|');
for (const r of [...results].sort((a, b) => a.overall - b.overall || a.detail - b.detail)) lines.push(`| ${r.name} | ${r.overall} | ${r.detail} | ${r.depth} | ${r.identity} | ${r.craft} | ${r.worst} |`);""",
"""if (ships) {
  lines.push('## Weakest first', '', `| picture | ${KEYS.join(' | ')} | first thing to fix |`, `|---|${KEYS.map(() => '---').join('|')}|---|`);
  for (const r of [...results].sort((a, b) => a.overall - b.overall || a.identity - b.identity)) lines.push(`| ${r.name} | ${KEYS.map((k) => r[k]).join(' | ')} | ${r.worst} |`);
} else {
  lines.push('## Weakest first', '', '| picture | overall | detail | depth | identity | craft | first thing to fix |', '|---|---|---|---|---|---|---|');
  for (const r of [...results].sort((a, b) => a.overall - b.overall || a.detail - b.detail)) lines.push(`| ${r.name} | ${r.overall} | ${r.detail} | ${r.depth} | ${r.identity} | ${r.craft} | ${r.worst} |`);
}""")
s = s.replace("join(dir, 'judge.md')", "join(dir, `${report}.md`)")
assert s.count("judge.md'") == 0
open(p, 'w', encoding='utf8', newline='').write(s)

p = 'tools/models/ships/lineup.ts'
s = open(p, encoding='utf8').read()
a = s.index("const manifest:")
s = s[:a] + '''// One sheet per class with the nine races in a row; or, with SHIP_RACE set (wip.mjs <race>), one
// sheet for that race with a column per class, twice the size, for a close look while building.
const one = process.env.SHIP_RACE;
const args = process.argv.slice(2);
const sheets = one ? [{ name: `race-${one}`, scale: 2, cells: args.map((cls) => ({ race: one, cls })) }]
  : args.map((cls) => ({ name: `lineup-${cls}`, scale: 1, cells: RACES.map((race) => ({ race, cls })) }));
const manifest: { name: string; what: string; tags: Record<string, string> }[] = [];
for (const { name: sheetName, scale, cells } of sheets) {
  const H = ROWS.top + ROWS.side + ROWS.quarter + ROWS.plan, W = TW * cells.length;
  const sheet = new Uint32Array(W * H).fill(BG);
  const blit = (px: Uint32Array, h: number, col: number, y0: number) => {
    for (let row = 0; row < h; row++) sheet.set(px.subarray(row * TW, (row + 1) * TW), (y0 + row) * W + col * TW);
  };
  for (const [col, { race, cls }] of cells.entries()) {
    const i = CLASSES.indexOf(cls);
    if (i < 0) throw new Error(`unknown class ${cls}`);
    const id = `${race}_${cls}`;
    if (!existsSync(`${MODELS}/${id}.json`)) continue;
    addVoxelFile(readFileSync(`${MODELS}/${id}.json`, 'utf8'));
    const top = draw(VIEWS.top, id, i, false).slice();
    blit(top, ROWS.top, col, 0);
    blit(draw(VIEWS.side, id, i, false), ROWS.side, col, ROWS.top);
    const quarter = draw(VIEWS.quarter, id, i, true).slice();
    blit(quarter, ROWS.quarter, col, ROWS.top + ROWS.side);
    blit(top.map((c) => (c === BG ? PAPER : INK)), ROWS.plan, col, ROWS.top + ROWS.side + ROWS.quarter);
    if (one) continue;
    // The judge's pictures, three screen pixels to a game pixel so a vision model can see them.
    const what = `a ${cls} of the ${race[0].toUpperCase() + race.slice(1)} (${LANGUAGE[race]}), enlarged three times`;
    for (const [name, px, h, seen] of [['quarter', quarter, ROWS.quarter, 'seen from behind and above'],
      ['top', top, ROWS.top, 'seen from directly above, bow at the top']] as const) {
      savePng(`${SHEETS}/judge`, `${id}-${name}`, px, TW, h, 3);
      savePng(`${SHEETS}/judge`, `${id}-${name}-grey`, grey(px), TW, h, 3);
      manifest.push({ name: `${id}-${name}`, what: `${what}, ${seen}`, tags: { race, cls, view: name } });
    }
  }
  savePng(SHEETS, sheetName, sheet, W, H, scale);
}
if (!one) {
  // Keep earlier classes' entries when only some classes are redrawn.
  const file = `gallery/${SHEETS}/judge/manifest.json`;
  mkdirSync(`gallery/${SHEETS}/judge`, { recursive: true });
  const old = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) as typeof manifest : [];
  const names = new Set(manifest.map((m) => m.name));
  writeFileSync(file, JSON.stringify([...old.filter((m) => !names.has(m.name)), ...manifest], null, 1));
}
'''
open(p, 'w', encoding='utf8', newline='\n').write(s)

p = 'tools/models/ships/wip.mjs'
s = open(p, encoding='utf8').read()
def rep(a, b):
    global s
    assert a in s, a[:40]
    s = s.replace(a, b)
rep("const classes = lineup ? (cls ? cls.split(',') : [...new Set(Object.values(redesign).flat())]) : cls ? [cls] : [];",
    "const classes = cls ? cls.split(',') : lineup ? [...new Set(Object.values(redesign).flat())] : [];")
rep("for (const only of lineup ? classes.map(c => `_${c}`) : [`${race}_${cls ?? ''}`]) {",
    "for (const only of lineup ? classes.map(c => `_${c}`) : classes.length ? classes.map(c => `${race}_${c}`) : [`${race}_`]) {")
rep("""    if (!cls) run('node', [bundle('views'), race], { SHIP_MODELS: vox, SHIP_SHEETS: 'ships/wip' });
""", """    if (!cls) run('node', [bundle('views'), race], { SHIP_MODELS: vox, SHIP_SHEETS: 'ships/wip' });
    // A close look at the race: gallery/ships/wip/race-<race>.png, a column per class.
    run('node', [bundle('lineup'), ...(classes.length ? classes : redesign[race] ?? [])], { SHIP_MODELS: vox, SHIP_SHEETS: 'ships/wip', SHIP_RACE: race });
""")
rep("//   node tools/models/ships/wip.mjs <race> [class]   Blender build", "//   node tools/models/ships/wip.mjs <race> [class,..] Blender build")
open(p, 'w', encoding='utf8', newline='\n').write(s)

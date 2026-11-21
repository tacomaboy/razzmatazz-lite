/**
 * The story inside a real (headless) World: the starter hull, the opening's flags, choices with
 * consequences, a mission that fails on its clock, ships sent in and dismissed, an escort that
 * makes port, the flagship captured, and saves (new and old) loading back onto the graph.
 *
 *   npm run test:story
 */
import { readdirSync, readFileSync } from 'node:fs';
import { FrameBuffer } from '../../src/render/framebuffer';
import { Camera } from '../../src/render/camera';
import { StackRenderer } from '../../src/render/stack';
import { addVoxelFile } from '../../src/game/shipModels';
import { buildModels } from '../../src/game/models';
import { World, type Pilot, type Ship } from '../../src/game/world';
import type { SaveData } from '../../src/game/save';

class NodeImageData { data: Uint8ClampedArray; constructor(public width: number, public height: number) { this.data = new Uint8ClampedArray(width * height * 4); } }
(globalThis as unknown as { ImageData: unknown }).ImageData = NodeImageData;
for (const f of readdirSync('public/models')) if (f.endsWith('.json')) addVoxelFile(readFileSync(`public/models/${f}`, 'utf8'));

let failures = 0;
const check = (ok: boolean, msg: string): void => { if (!ok) { failures++; console.error(`FAIL: ${msg}`); } else console.log(`  ok  ${msg}`); };

const fb = new FrameBuffer();
fb.resize(320, 180);
const models = buildModels();
const stacks = new StackRenderer(fb, new Camera());
type Hidden = { kill(s: Ship, by: Ship | null): void; capture(pilot: Pilot, s: Ship): void };

function tick(w: World, sec = 0.1): void { for (let i = 0; i < Math.max(1, Math.round(sec * 60)); i++) { w.local.ship.hull = w.local.ship.hullMax; w.update(1 / 60); } }
/** Hear the contact out and answer with the reply whose text starts with `pick` (or the first). */
function talk(w: World, pick = ''): void {
  const s = w.story;
  for (let i = 0; i < 100 && s.talking && !s.choosing; i++) s.advance();
  if (s.choosing) {
    const i = Math.max(0, s.choices.findIndex((c) => c.text.startsWith(pick)));
    w.chooseReply(i);
  }
  for (let i = 0; i < 100 && s.talking; i++) s.advance();
  tick(w);
}
function goTo(w: World, name: string): void {
  // The contact has their say first; arriving counts once the channel closes.
  if (w.story.talking) talk(w);
  const st = w.stations.find((q) => q.def.name === name)!;
  w.local.ship.x = st.x + st.dockRange + 60;
  w.local.ship.y = st.y;
  w.local.ship.vx = w.local.ship.vy = 0;
  tick(w, 0.2);
}
const tagged = (w: World, tag: string): Ship[] => w.ships.filter((s) => s.alive && s.tag === tag);

// ---- a new game: the starter hull and the opening's answers --------------------------------------
console.log('New game, the fighter, cold and suspicious; then the back-door route and the mercenary ending:');
let w = new World(models, stacks);
const credits0 = w.local.credits;
w.chooseStarter(w.local, 6, 0);
check(w.local.ship.race === 6 && w.local.ship.cls === 0, 'chooseStarter puts Razz in a Morvak fighter');
check(w.local.credits === credits0 && w.local.fuel === w.local.fuelMax && w.local.ship.hull === w.local.ship.hullMax, 'credits untouched, a full tank, a sound hull');
w.story.begin(['cold', 'suspicious', 'ship_fighter'], ["CORWIN AND RAZZ HADN'T SPOKEN IN YEARS."]);
check(w.story.id === 'call' && w.story.text.startsWith('Razz?'), "Mara's first call opens the story");
w.story.advance(); w.story.advance();
check(/hadn't spoken in years/.test(w.story.text), "Mara echoes the opening (Razz was cold about Corwin)");
talk(w, 'TELK');
check(w.story.id === 'deacon_meet', 'the call leads to the trip to Deacon');
goTo(w, 'TRADINGPOST ALPHA');
check(w.story.id === 'deacon_price', 'arriving at TradingPost Alpha moves on');
const c1 = w.local.credits;
talk(w, "WHAT'S IN IT");
check(w.local.credits === c1 + 300 + 500 && w.story.flags.has('deacon_paid'), "Deacon's advance is paid (+300, and +500 for the objective)");
check(w.story.id === 'tail', 'then the tail');
check(w.story.text.includes('teeth') || w.story.flags.has('ship_fighter'), 'the starter ship is a story flag');
talk(w);
check(tagged(w, 'tail').length === 1, 'the tail is sent in once Deacon has finished');
check(w.story.timer > 0 && w.objectivePos()?.label === 'SHADOW (UNKNOWN)', 'its clock runs and the waypoint is on it');
w.story.timer = 0.05;
tick(w, 0.2);
check(w.story.id === 'deacon_burned' && w.story.flags.has('tail:fail'), 'the clock runs out: the tail got away, Deacon is burned');
check(tagged(w, 'tail').length === 0, 'the tail leaves');
check(!w.story.flashOk && w.story.flashText === 'THE SHADOW GOT AWAY', 'the HUD says OBJECTIVE FAILED: THE SHADOW GOT AWAY');

// ---- save and load (and an old save) --------------------------------------------------------------
const saved = JSON.parse(JSON.stringify(w.saveState())) as SaveData;
let w2 = new World(models, stacks);
w2.loadState(saved);
check(w2.story.id === 'deacon_burned' && w2.story.flags.has('tail:fail') && w2.story.flags.has('cold') && w2.story.log.length === w.story.log.length, 'a save keeps the beat, the flags and the record');
check(w2.local.ship.race === 6 && w2.local.ship.cls === 0, 'and the starter hull');
const old = { ...saved, story: undefined, beat: 5, complete: false } as SaveData;
w2 = new World(models, stacks);
w2.loadState(old);
check(w2.story.id === 'reyes', 'an old save at beat 5 resumes at Commander Reyes');
w2 = new World(models, stacks);
w2.loadState({ ...old, beat: 11, complete: true });
check(w2.story.complete && w2.story.endingTitle === "CORWIN'S LEGACY", 'an old finished save loads as finished');

// ---- the back door, the race, the hauler, the money ---------------------------------------------
goTo(w, 'SUNBREAKER DEN');
check(w.story.id === 'broker', 'Sunbreaker Den: Mother Tallow');
const helios = w.local.standing[0];
talk(w, 'PUT IT');
check(w.local.standing[0] === helios - 10 && w.story.flags.has('tallow_debt'), "the back door costs Hegemony standing (-10)");
goTo(w, 'RESEARCH STATION HELIX');
check(w.story.id === 'graxis_run', 'Dr. Locke has decoded it: the race to Graxis');
talk(w);
check(w.story.timer > 170, 'a three-minute clock');
w.story.timer = 0.05;
tick(w, 0.2);
check(w.story.id === 'cache_lost', 'too slow: the Combine reached Graxis first');
talk(w);
const hauler = tagged(w, 'hauler')[0];
check(!!hauler, 'the Combine hauler is sent in');
(w as unknown as Hidden).kill(hauler, w.local.ship);
tick(w);
check(w.story.id === 'offer' && w.story.flags.has('cache_lost:ok'), 'the hauler destroyed: the core is back; Halvarn calls');
check(w.story.text.length > 0, 'Halvarn speaks');
for (let i = 0; i < 20 && w.story.talking && !w.story.choosing; i++) w.story.advance();
check(w.story.choices.length === 3, 'three answers for Halvarn');
talk(w, 'NAME');
const c2 = w.local.credits;
check(w.story.id === 'offer_terms', 'NAME A NUMBER goes to his terms');
for (let i = 0; i < 20 && w.story.talking && !w.story.choosing; i++) w.story.advance();
w.chooseReply(w.story.choices.findIndex((c) => c.text === 'DEAL.'));
{
  // A save taken in the middle of the answer replays the beat from its start, and pays nothing twice.
  const mid = JSON.parse(JSON.stringify(w.saveState())) as SaveData;
  const wr = new World(models, stacks);
  wr.loadState(mid);
  check(wr.story.id === 'offer_terms' && !wr.story.flags.has('sold_out'), 'a save taken mid-answer replays the beat from its start');
  const cm = wr.local.credits;
  talk(wr, 'DEAL');
  check(wr.local.credits === cm + 1250 && wr.story.id === 'mara_cuts', 'and does not pay the same reply twice');
}
for (let i = 0; i < 20 && w.story.talking; i++) w.story.advance();
tick(w);
check(w.local.credits === c2 + 5000 + 1250 && w.story.id === 'mara_cuts', 'DEAL: five thousand (and +1250 for the objective), and Mara cuts ties');
goTo(w, 'HEX EXCHANGE');
check(w.story.id === 'double_cross', 'the double-cross at the Hex Exchange');
talk(w);
const enf = tagged(w, 'enforcer');
check(enf.length === 3, 'three enforcers');
for (const s of enf) (w as unknown as Hidden).kill(s, w.local.ship);
tick(w);
check(w.story.id === 'last_call', 'survived: Dr. Locke calls');
talk(w, "I'LL STOP");
check(w.story.id === 'ashgrave', 'the Ashgrave');
talk(w);
const boss = tagged(w, 'boss')[0];
check(!!boss, 'the Ashgrave is sent in');
(w as unknown as Hidden).capture(w.local, boss);
tick(w);
check(w.story.id === 'end_captain', 'boarded and captured: the captain ending');
talk(w);
check(w.story.complete && w.story.endingTitle === 'CAPTAIN OF THE ASHGRAVE', 'the story is over: CAPTAIN OF THE ASHGRAVE');
check(w.saveState().chapter === 'THE INHERITANCE - CAPTAIN OF THE ASHGRAVE', 'the save slot names the ending');

// ---- the loyal route: shot down, Mara's run, the flagship destroyed ------------------------------
console.log('Loyal route from Halvarn\'s offer: shot down by the enforcers, then the escort, then the Ashgrave destroyed:');
w = new World(models, stacks);
w.loadState({ ...saved, story: { id: 'hunted', flags: ['warm', 'reyes_honest'], timer: -1, log: [], complete: false, ending: '' } });
talk(w);
check(tagged(w, 'enforcer').length === 3, 'enforcers sent in');
(w as unknown as Hidden).kill(w.local.ship, null);
tick(w);
check(w.story.id === 'shard_taken' && tagged(w, 'enforcer').length === 0, 'shot down in a story fight: the shard is taken, the enforcers leave');
check(/Reyes pulled you out/.test(w.story.text), 'Reyes (told the truth earlier) pulled Razz from the wreck');
tick(w, 4);
w = new World(models, stacks);
w.loadState({ ...saved, story: { id: 'mara_run', flags: ['warm'], timer: -1, log: [], complete: false, ending: '' } });
talk(w);
const vip = tagged(w, 'vip')[0];
check(!!vip && vip.holding, "Mara's ship waits off Kestrel Haven for her escort");
check(w.objectivePos()?.label === vip.label, 'the waypoint is on her');
// Bring her to the door of Shipyard Delta with Razz alongside.
const dest = w.stations.find((q) => q.def.name === 'SHIPYARD DELTA')!;
vip.x = dest.x + dest.dockRange + 30; vip.y = dest.y; vip.holding = false;
w.local.ship.x = vip.x + 80; w.local.ship.y = vip.y;
tick(w, 4);
check(w.story.id === 'ashgrave' && w.story.flags.has('mara_run:ok'), 'she made port: on to the Ashgrave');
talk(w);
const ash = tagged(w, 'boss')[0];
(w as unknown as Hidden).kill(ash, w.local.ship);
tick(w);
check(w.story.id === 'end_legacy', "the Ashgrave destroyed: Corwin's legacy");
talk(w);
check(w.story.complete && w.story.endingTitle === "CORWIN'S LEGACY", 'the story is over');

if (failures) { console.error(`${failures} check(s) failed.`); process.exit(1); }
console.log('OK: the story runs in the world.');

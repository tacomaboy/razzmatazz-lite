/**
 * Walks every route through "The Inheritance" (src/game/story.ts) with the game's own Story class:
 * from the first beat, under every combination of the opening's flags and starter ship, it takes
 * every reply Razz can give and every way each mission can turn out (done, failed, the flagship
 * captured), and checks that
 *   - every beat the routes name exists, and every beat is reached by some route;
 *   - every route ends in an ending, with no dead ends and no loops;
 *   - every conversation offers at least one reply Razz can afford, and never more than three;
 *   - lines fit the comms box;
 * then prints the graph, the endings and how many routes reach each.
 *
 *   npm run test:story
 */
import { BEAT, BEATS, START, LEGACY, Story, type Outcome, type StoryHost } from '../../src/game/story';

let failures = 0;
const fail = (msg: string): void => { failures++; console.error(`FAIL: ${msg}`); };

// ---- static checks ----------------------------------------------------------------------------
const ids = new Set(BEATS.map((b) => b.id));
if (ids.size !== BEATS.length) fail('duplicate beat ids');
const routeTargets = (r: unknown): string[] => (r === undefined ? [] : typeof r === 'string' ? [r] : (r as { to: string }[]).map((x) => x.to));
for (const b of BEATS) {
  for (const t of [...routeTargets(b.next), ...routeTargets(b.fail), ...routeTargets(b.captured), ...(b.choices ?? []).map((c) => c.go).filter((g): g is string => !!g)])
    if (!ids.has(t)) fail(`${b.id}: route to unknown beat '${t}'`);
  if (!b.ending && b.next === undefined && !(b.choices ?? []).every((c) => c.go)) fail(`${b.id}: no next beat and not an ending`);
  const canFail = !!b.limit || !!b.failOnDeath || b.trigger === 'escort';
  if (canFail && b.fail === undefined) fail(`${b.id}: can fail but has no failure route`);
  if (!canFail && b.fail !== undefined) fail(`${b.id}: has a failure route but nothing that can fail it`);
  if (b.trigger !== 'talk' && (b.choices ?? []).some((c) => c.go)) fail(`${b.id}: only talk beats may route by reply`);
  if (b.ending && (b.next !== undefined || b.fail !== undefined)) fail(`${b.id}: an ending with somewhere to go`);
  if ((b.trigger === 'station' || b.trigger === 'planet') && !b.target) fail(`${b.id}: no target`);
  if ((b.trigger === 'pirates' || b.trigger === 'boss' || b.trigger === 'escort') && !b.spawn) fail(`${b.id}: nothing spawned to fight or escort`);
  const all = [...b.lines, ...(b.choices ?? []).flatMap((c) => c.reply)].map((l) => (typeof l === 'string' ? l : l.say));
  for (const l of all) if (l.length > 116) fail(`${b.id}: line too long for the comms box (${l.length}): ${l}`);
  for (const c of b.choices ?? []) if (c.text.length > 44) fail(`${b.id}: reply too long (${c.text.length}): ${c.text}`);
}
for (const id of LEGACY) if (!ids.has(id)) fail(`legacy map names unknown beat '${id}'`);

// ---- every route --------------------------------------------------------------------------------
let funds = 1e9;
const host: StoryHost = {
  spawnStoryShips: () => true,
  distanceTo: () => Infinity,
  storyReward: () => {},
  storyFailed: () => {},
  storyDismiss: () => {},
  storyClock: () => true,
  funds: () => funds,
};

interface State { id: string; flags: string[] }
const key = (s: State): string => `${s.id}|${[...s.flags].sort().join(',')}`;

/** A story placed at the start of a beat with these flags. */
function at(s: State): Story {
  const st = new Story(host);
  st.resume({ id: s.id, flags: s.flags, timer: -1, log: [], complete: false, ending: '' });
  return st;
}

/** Play the contact's lines out; returns true if replies are on offer. */
function talkOut(st: Story): boolean {
  for (let i = 0; i < 200 && st.line >= 0 && !st.choosing; i++) st.advance();
  return st.choosing;
}

/** Where a beat can lead: one result per reply and outcome (the next beat's state, or an ending). */
function successors(s: State): { to: State | null; ending: string; how: string }[] {
  const b = BEAT[s.id];
  const out: { to: State | null; ending: string; how: string }[] = [];
  const probe = at(s);
  const offered = talkOut(probe) ? probe.choices.length : 0;
  if (b.choices?.length) {
    if (offered < 1) fail(`${s.id} with [${s.flags}]: no reply offered`);
    if (offered > 3) fail(`${s.id} with [${s.flags}]: ${offered} replies offered (the box takes three)`);
    // And when Razz is broke, something must still be sayable.
    funds = 0;
    const poor = at(s);
    if (talkOut(poor) && poor.choices.length < 1) fail(`${s.id}: nothing Razz can afford to say`);
    if (!poor.choosing && b.choices.length) fail(`${s.id}: no reply offered when broke`);
    funds = 1e9;
  }
  const outcomes: Outcome[] = b.trigger === 'talk' ? [] : ['ok'];
  if (b.trigger !== 'talk' && (b.limit || b.failOnDeath || b.trigger === 'escort')) outcomes.push('fail');
  if (b.trigger === 'boss') outcomes.push('captured');
  for (let c = 0; c < Math.max(1, offered); c++) {
    const runs: (Outcome | null)[] = b.trigger === 'talk' ? [null] : outcomes;
    for (const o of runs) {
      const st = at(s);
      if (talkOut(st)) {
        const said = st.choices[c]?.text ?? '';
        st.choose(c);
        for (let i = 0; i < 200 && st.line >= 0; i++) st.advance();
        if (o) st.settle(o);
        const how = `${said || '(no reply)'}${o ? ` / ${o}` : ''}`;
        out.push(st.complete ? { to: null, ending: st.ending, how } : { to: { id: st.id, flags: [...st.flags] }, ending: '', how });
      } else {
        for (let i = 0; i < 200 && st.line >= 0; i++) st.advance();
        if (o) st.settle(o);
        out.push(st.complete ? { to: null, ending: st.ending, how: o ?? '' } : { to: { id: st.id, flags: [...st.flags] }, ending: '', how: o ?? '' });
      }
    }
  }
  return out;
}

const reached = new Set<string>();
const endings = new Map<string, number>();
const edges = new Map<string, Set<string>>();
/** Routes from each state to an ending (memoised); a state on the current path is a loop. */
const memo = new Map<string, number>();
const onPath = new Set<string>();
let states = 0;

function walk(s: State, path: string[]): number {
  const k = key(s);
  if (onPath.has(k)) { fail(`loop: ${[...path, s.id].join(' -> ')}`); return 0; }
  const m = memo.get(k);
  if (m !== undefined) return m;
  onPath.add(k);
  states++;
  reached.add(s.id);
  let routes = 0;
  const next = successors(s);
  if (!next.length) fail(`dead end at ${s.id} with [${s.flags}]`);
  for (const n of next) {
    if (!edges.has(s.id)) edges.set(s.id, new Set());
    if (n.to) {
      edges.get(s.id)!.add(n.to.id);
      routes += walk(n.to, [...path, s.id]);
    } else {
      edges.get(s.id)!.add(`[${n.ending}]`);
      reached.add(n.ending);
      endings.set(n.ending, (endings.get(n.ending) ?? 0) + 1);
      routes += 1;
    }
  }
  onPath.delete(k);
  memo.set(k, routes);
  return routes;
}

// Every start a new game can have: the opening's two answers (or none, if skipped) and the starter ship.
let total = 0;
for (const a of ['', 'cold', 'warm', 'doubt'])
  for (const t of ['', 'suspicious', 'trusting'])
    for (const ship of ['ship_fighter', 'ship_shuttle', 'ship_transport']) {
      const flags = [a, t, ship].filter(Boolean);
      const st = new Story(host);
      st.begin(flags, []);
      if (st.id !== START) fail('begin() did not start at the first beat');
      total += walk({ id: st.id, flags: [...st.flags] }, []);
    }

for (const b of BEATS) if (!reached.has(b.id)) fail(`beat '${b.id}' is never reached`);
const endingIds = BEATS.filter((b) => b.ending).map((b) => b.id);
for (const e of endingIds) if (!endings.has(e)) fail(`ending '${e}' is never reached`);
if (endingIds.length < 3) fail('fewer than three endings');

// Old saves: every place on the original line resumes onto a beat of the graph.
for (let i = 0; i < LEGACY.length; i++) {
  const st = new Story(host);
  st.resume(null, i, false);
  if (st.id !== LEGACY[i] || st.complete) fail(`legacy beat ${i} resumed at ${st.id}`);
}
{
  const st = new Story(host);
  st.resume(null, 11, true);
  if (!st.complete || st.ending !== 'end_legacy') fail('a completed legacy save did not resume as complete');
}

// ---- the report -----------------------------------------------------------------------------
console.log(`${BEATS.length} beats, ${endingIds.length} endings, ${states} distinct story states, ${total} routes from the 36 possible starts.`);
for (const b of BEATS) console.log(`  ${b.id.padEnd(14)} ch${b.chapter} ${b.trigger.padEnd(7)} -> ${[...(edges.get(b.id) ?? [])].join(', ')}`);
console.log('Routes ending in each ending (counted once per distinct last state):');
for (const [e, n] of endings) console.log(`  ${e.padEnd(12)} ${BEAT[e].ending}: ${n}`);
if (failures) { console.error(`${failures} problem(s).`); process.exit(1); }
console.log('OK: every beat reachable, every route ends, no loops.');

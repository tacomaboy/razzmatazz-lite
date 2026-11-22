/**
 * The CHANGELOG's entries, headless (`npm run test:changelog`): dated newest first, every build with
 * something in it, lines short and plain (no commit hashes or file names), names and build ids well
 * formed; which entry is the running build's; the dates as players read them; and the screen's wrapping.
 */

import { CHANGELOG, currentEntry, showDate, type ChangelogEntry } from '../../src/data/changelog';
import { wrap } from '../../src/ui/changelog';

function check(cond: boolean, what: string): void {
  if (cond) console.log(`  ok  ${what}`);
  else { console.log(`FAIL: ${what}`); process.exitCode = 1; }
}

// 1. not empty
check(CHANGELOG.length > 0, 'the changelog is not empty');

// 2. every date is YYYY-MM-DD
let dateOk = true;
for (let i = 0; i < CHANGELOG.length; i++) {
  const d = CHANGELOG[i].date;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    check(false, `every date is YYYY-MM-DD (bad: [${i}] ${d})`);
    dateOk = false;
    break;
  }
  const [y, m, day] = d.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== day) {
    check(false, `every date is YYYY-MM-DD (bad: [${i}] ${d})`);
    dateOk = false;
    break;
  }
}
if (dateOk) check(true, 'every date is YYYY-MM-DD');

// 3. newest first
let newestOk = true;
for (let i = 0; i < CHANGELOG.length - 1; i++) {
  if (CHANGELOG[i].date < CHANGELOG[i + 1].date) {
    check(false, `newest first (bad: [${i}] ${CHANGELOG[i].date} < ${CHANGELOG[i + 1].date})`);
    newestOk = false;
    break;
  }
}
if (newestOk) check(true, 'newest first');

// 4. every entry has items
let itemsOk = true;
for (let i = 0; i < CHANGELOG.length; i++) {
  const e = CHANGELOG[i];
  const hasItems = (e.added?.length ?? 0) + (e.changed?.length ?? 0) + (e.fixed?.length ?? 0) > 0;
  // (A group that is there must have something in it: leave it out instead.)
  const noEmpty = [e.added, e.changed, e.fixed].every((a) => a === undefined || a.length > 0);
  if (!hasItems || !noEmpty) {
    check(false, `every entry has items (bad: [${i}] ${e.date})`);
    itemsOk = false;
    break;
  }
}
if (itemsOk) check(true, 'every entry has items');

// 5. every item is a trimmed line of 8 to 120 chars ending in a full stop
let itemOk = true;
outer: for (let i = 0; i < CHANGELOG.length; i++) {
  const e = CHANGELOG[i];
  for (const arr of [e.added, e.changed, e.fixed]) {
    if (!arr) continue;
    for (const item of arr) {
      if (typeof item !== 'string' || item !== item.trim() || item.length < 8 || item.length > 120 || !item.endsWith('.')) {
        check(false, `every item is a trimmed line of 8 to 120 characters ending in a full stop (bad: [${i}] "${item}")`);
        itemOk = false;
        break outer;
      }
    }
  }
}
if (itemOk) check(true, 'every item is a trimmed line of 8 to 120 characters ending in a full stop');

// 6. no item or name looks like a commit hash or file path
let pathOk = true;
const badRe = /\b[0-9a-f]{7,40}\b|\.((ts|js|mjs|json|md)\b)|\b(src|tools)\//;
for (let i = 0; i < CHANGELOG.length; i++) {
  const e = CHANGELOG[i];
  if (e.name && badRe.test(e.name)) {
    check(false, `no item or name looks like a commit hash or file path (bad: [${i}] name="${e.name}")`);
    pathOk = false;
    break;
  }
  for (const arr of [e.added, e.changed, e.fixed]) {
    if (!arr) continue;
    for (const item of arr) {
      if (badRe.test(item)) {
        check(false, `no item or name looks like a commit hash or file path (bad: [${i}] item="${item}")`);
        pathOk = false;
        break;
      }
    }
    if (!pathOk) break;
  }
  if (!pathOk) break;
}
if (pathOk) check(true, 'no item or name looks like a commit hash or file path');

// 7a. names are 1 to 20 characters, trimmed
let nameLenOk = true;
for (let i = 0; i < CHANGELOG.length; i++) {
  const e = CHANGELOG[i];
  if (e.name !== undefined) {
    if (typeof e.name !== 'string' || e.name.length < 1 || e.name.length > 20 || e.name !== e.name.trim()) {
      check(false, `names are 1 to 20 characters with no edge spaces (bad: [${i}] name="${e.name}")`);
      nameLenOk = false;
      break;
    }
  }
}
if (nameLenOk) check(true, 'names are 1 to 20 characters with no edge spaces');

// 7b. same-day entries each have a name, and no two share date and name
const dateMap = new Map<string, number[]>();
for (let i = 0; i < CHANGELOG.length; i++) {
  const d = CHANGELOG[i].date;
  if (!dateMap.has(d)) dateMap.set(d, []);
  dateMap.get(d)!.push(i);
}
let sameDayNameOk = true;
for (const [, indices] of dateMap) {
  if (indices.length < 2) continue;
  for (const idx of indices) {
    if (CHANGELOG[idx].name === undefined) {
      check(false, `same-day entries each have a name (bad: [${idx}] ${CHANGELOG[idx].date})`);
      sameDayNameOk = false;
      break;
    }
  }
  if (!sameDayNameOk) break;
  const names = new Set<string>();
  for (const idx of indices) {
    const n = CHANGELOG[idx].name!;
    if (names.has(n)) {
      check(false, `no two entries share both date and name (bad: [${idx}] ${CHANGELOG[idx].date} "${n}")`);
      sameDayNameOk = false;
      break;
    }
    names.add(n);
  }
  if (!sameDayNameOk) break;
}
if (sameDayNameOk) {
  check(true, 'same-day entries each have a name');
  check(true, 'no two entries share both date and name');
}

// 8a. builds are well formed
let buildFormOk = true;
const buildRe = /^[A-Za-z0-9_-]{4,16}$/;
for (let i = 0; i < CHANGELOG.length; i++) {
  const b = CHANGELOG[i].build;
  if (b !== undefined && !buildRe.test(b)) {
    check(false, `a build matches /^[A-Za-z0-9_-]{4,16}$/ (bad: [${i}] build="${b}")`);
    buildFormOk = false;
    break;
  }
}
if (buildFormOk) check(true, 'a build matches /^[A-Za-z0-9_-]{4,16}$/');

// 8b. builds are unique
let buildUniqueOk = true;
const builds = new Set<string>();
for (let i = 0; i < CHANGELOG.length; i++) {
  const b = CHANGELOG[i].build;
  if (b !== undefined) {
    if (builds.has(b)) {
      check(false, `builds are unique (bad: [${i}] build="${b}")`);
      buildUniqueOk = false;
      break;
    }
    builds.add(b);
  }
}
if (buildUniqueOk) check(true, 'builds are unique');

// 8c. the newest entry has no build
check(CHANGELOG[0].build === undefined, 'the newest entry (index 0) has no build');

// 9. currentEntry
check(currentEntry('dev') === 0, 'currentEntry("dev") is 0 (the newest entry)');

let buildTestEntry = -1;
for (let i = 0; i < CHANGELOG.length; i++) {
  if (CHANGELOG[i].build !== undefined) {
    buildTestEntry = i;
    break;
  }
}
if (buildTestEntry === -1) {
  check(false, 'currentEntry(build) finds that entry (no entry has a build to test)');
} else {
  const b = CHANGELOG[buildTestEntry].build!;
  check(currentEntry(b) === buildTestEntry, `currentEntry(build) finds that entry (build="${b}", index ${buildTestEntry})`);
}

const L: ChangelogEntry[] = [
  { date: '2026-01-02', build: 'AAAA', added: ['x.'] },
  { date: '2026-01-01', added: ['y.'] },
];
check(currentEntry('AAAA', L) === 0, 'currentEntry("AAAA", L) === 0');
check(currentEntry('BBBB', L) === -1, 'currentEntry("BBBB", L) === -1 when the top entry has a build');

const M: ChangelogEntry[] = [{ date: '2026-01-02', added: ['x.'] }];
check(currentEntry('BBBB', M) === 0, 'currentEntry("BBBB", M) === 0 when the top entry has no build');

check(currentEntry('dev', []) === -1, 'currentEntry("dev", []) === -1');

// 10. showDate
check(showDate('2026-11-21') === '21 NOV 2026', 'showDate("2026-11-21") === "21 NOV 2026"');
check(showDate('2026-01-05') === '5 JAN 2026', 'showDate("2026-01-05") === "5 JAN 2026"');
check(showDate('bad') === 'bad', 'showDate("bad") === "bad"');

// 11. The screen's line wrapping (src/ui/changelog.ts), with one unit a letter as in a monospace font.
{
  const width = (s: string): number => s.length;
  const text = 'Boarding by touch: a move stick, FIRE with aim assist, tap to fire, USE, MENU and finger-sized hack pads.';
  const lines = wrap(text, 30, width);
  check(lines.length > 1 && lines.every((l) => l.length <= 30), `wrap keeps every line to the width (${lines.map((l) => l.length).join(', ')})`);
  check(lines.join(' ') === text, 'wrap breaks between words and loses none');
  const long = wrap('A WORDTHATISFARTOOLONGFORTHELINE here', 10, width);
  check(long.every((l) => l.length <= 10) && long.join('').replace(/ /g, '') === 'AWORDTHATISFARTOOLONGFORTHELINEhere', `wrap cuts a word longer than a line (${long.join(' | ')})`);
  check(wrap('', 10, width).length === 0 && wrap('  short  ', 10, width).join() === 'short', 'wrap of nothing is no lines; spaces at the ends go');
  // Every entry, at a phone's width (about 80 letters), wraps within it.
  const all = CHANGELOG.flatMap((e) => [...(e.added ?? []), ...(e.changed ?? []), ...(e.fixed ?? [])]);
  check(all.every((t) => wrap(t.toUpperCase(), 80, width).every((l) => l.length <= 80)), 'every item wraps within 80 letters');
}

if (process.exitCode !== 1) console.log("OK: the changelog's entries hold.");

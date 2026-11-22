/**
 * The range of skin the game's humans (the Helios, race 0) have. A person's tone comes from a
 * number that is theirs alone (a figure's seed, a walker's index, a trader's slot), so a crowd
 * varies, and the same person has the same tone every frame and every visit. Other races keep
 * their own colours (kit.ts SKIN), and named characters theirs (portraits.ts).
 */

/** Light to deep, warm and natural; the first is the palest, the last the deepest. */
export const HUMAN_TONES = [0xf0d2b4, 0xe3b890, 0xd4a07a, 0xc08a62, 0xa8744c, 0x8a5a3c, 0x6e4630, 0x5a3a2a];

/** The tone for a person: a hash of their seed, so neighbouring seeds do not get neighbouring tones. */
export function humanTone(seed: number): number {
  let h = (seed | 0) + 0x9e3779b9;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h = (h ^ (h >>> 16)) >>> 0;
  return HUMAN_TONES[Math.floor((h / 4294967296) * HUMAN_TONES.length)];
}

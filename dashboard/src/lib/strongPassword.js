// Strong passwords made in the browser, for an admin to pass on.

const SETS = [
  'abcdefghijkmnpqrstuvwxyz',
  'ABCDEFGHJKLMNPQRSTUVWXYZ',
  '23456789',
  '!@#$%^&*-_=+?',
];
const ALL = SETS.join('');

/** A random whole number below `max`, without the bias of a plain modulo. */
const below = (max) => {
  const limit = Math.floor(256 / max) * max;
  const byte = new Uint8Array(1);
  do { crypto.getRandomValues(byte); } while (byte[0] >= limit);
  return byte[0] % max;
};

/**
 * A password of `length` characters with at least one small letter, capital,
 * number and symbol, leaving out letters that are easy to misread (l, 1, O, 0).
 */
export function strongPassword(length = 20) {
  const chars = SETS.map((set) => set[below(set.length)]);
  while (chars.length < length) chars.push(ALL[below(ALL.length)]);
  // Shuffle, so the guaranteed characters are not always first.
  for (let i = chars.length - 1; i > 0; i -= 1) {
    const j = below(i + 1);
    [chars[i], chars[j]] = [chars[j], chars[i]];
  }
  return chars.join('');
}

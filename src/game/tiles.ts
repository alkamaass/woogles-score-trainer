// Standard English tile values
export const LETTER_VALUES: Record<string, number> = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8,
  K: 5, L: 1, M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1,
  U: 1, V: 4, W: 4, X: 8, Y: 4, Z: 10, '?': 0,
};

// A simple letter frequency pool for random generation (approx English)
export const LETTER_POOL: string[] = (
  'AAAAAAAAA' +
  'BB' +
  'CC' +
  'DDDD' +
  'EEEEEEEEEEEE' +
  'FF' +
  'GGG' +
  'HH' +
  'IIIIIIII' +
  'J' +
  'K' +
  'LLLL' +
  'MM' +
  'NNNNNN' +
  'OOOOOOOO' +
  'PP' +
  'Q' +
  'RRRRRR' +
  'SSSS' +
  'TTTTTT' +
  'UUUU' +
  'VV' +
  'WW' +
  'X' +
  'YY' +
  'Z'
).split('');

export function letterValue(letter: string, isBlank?: boolean): number {
  if (isBlank) return 0;
  return LETTER_VALUES[letter.toUpperCase()] ?? 0;
}

export function randomLetter(): string {
  return LETTER_POOL[Math.floor(Math.random() * LETTER_POOL.length)];
}

export const SIZE = 15;
export const CENTER = 7;

export type Bonus = '' | 'DL' | 'TL' | 'DW' | 'TW';

const LAYOUT: string[] = [
  'TW .  .  DL .  .  .  TW .  .  .  DL .  .  TW',
  '.  DW .  .  .  TL .  .  .  TL .  .  .  DW . ',
  '.  .  DW .  .  .  DL .  DL .  .  .  DW .  . ',
  'DL .  .  DW .  .  .  DL .  .  .  DW .  .  DL',
  '.  .  .  .  DW .  .  .  .  .  DW .  .  .  . ',
  '.  TL .  .  .  TL .  .  .  TL .  .  .  TL . ',
  '.  .  DL .  .  .  DL .  DL .  .  .  DL .  . ',
  'TW .  .  DL .  .  .  ** .  .  .  DL .  .  TW',
  '.  .  DL .  .  .  DL .  DL .  .  .  DL .  . ',
  '.  TL .  .  .  TL .  .  .  TL .  .  .  TL . ',
  '.  .  .  .  DW .  .  .  .  .  DW .  .  .  . ',
  'DL .  .  DW .  .  .  DL .  .  .  DW .  .  DL',
  '.  .  DW .  .  .  DL .  DL .  .  .  DW .  . ',
  '.  DW .  .  .  TL .  .  .  TL .  .  .  DW . ',
  'TW .  .  DL .  .  .  TW .  .  .  DL .  .  TW',
];

export function getBonus(row: number, col: number): Bonus {
  const cell = LAYOUT[row].trim().split(/\s+/)[col];
  if (cell === 'DL') return 'DL';
  if (cell === 'TL') return 'TL';
  if (cell === 'DW' || cell === '**') return 'DW'; // center is DW
  if (cell === 'TW') return 'TW';
  return '';
}

export function isCenter(row: number, col: number): boolean {
  return row === CENTER && col === CENTER;
}

export function bonusLabel(b: Bonus): string {
  switch (b) {
    case 'DL': return 'DOUBLE\nLETTER\nSCORE';
    case 'TL': return 'TRIPLE\nLETTER\nSCORE';
    case 'DW': return 'DOUBLE\nWORD\nSCORE';
    case 'TW': return 'TRIPLE\nWORD\nSCORE';
    default: return '';
  }
}

export function bonusShort(b: Bonus): string {
  return b;
}

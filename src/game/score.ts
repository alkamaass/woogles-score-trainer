import { getBonus, SIZE } from './boardLayout';
import type { BoardTile, PlacedTile } from './types';

export type ScoreBreakdown = {
  total: number;
  words: { word: string; score: number }[];
  bingo: boolean;
};

function key(r: number, c: number) {
  return `${r},${c}`;
}

export function scorePlay(
  existing: Record<string, BoardTile>,
  placed: PlacedTile[],
): ScoreBreakdown {
  if (placed.length === 0) return { total: 0, words: [], bingo: false };

  // Build board map including existing + placed
  const board: Record<string, BoardTile & { isNew?: boolean }> = {};
  for (const [k, v] of Object.entries(existing)) board[k] = { ...v };
  for (const p of placed) {
    board[key(p.row, p.col)] = { letter: p.letter.toUpperCase(), value: p.isBlank ? 0 : p.value, isBlank: p.isBlank, isNew: true };
  }

  const placedKeys = new Set(placed.map(p => key(p.row, p.col)));
  const rows = placed.map(p => p.row);
  const cols = placed.map(p => p.col);
  const sameRow = rows.every(r => r === rows[0]);
  const sameCol = cols.every(c => c === cols[0]);

  // Determine main direction
  let isHorizontal = true;
  if (placed.length === 1) {
    // single tile: horizontal if it forms a horizontal word, else vertical
    const r = rows[0], c = cols[0];
    const formsHoriz = (c > 0 && board[key(r, c - 1)]) || (c < SIZE - 1 && board[key(r, c + 1)]);
    const formsVert = (r > 0 && board[key(r - 1, c)]) || (r < SIZE - 1 && board[key(r + 1, c)]);
    if (!formsHoriz && formsVert) isHorizontal = false;
    else isHorizontal = true;
  } else {
    isHorizontal = sameRow;
    if (!sameRow && !sameCol) {
      // invalid placement, but still try to score best-effort
      isHorizontal = true;
    }
  }

  const words: { word: string; score: number }[] = [];

  function scoreWord(startR: number, startC: number, dr: number, dc: number): { word: string; score: number } | null {
    // move to beginning
    let r = startR, c = startC;
    while (r - dr >= 0 && c - dc >= 0 && board[key(r - dr, c - dc)]) {
      r -= dr; c -= dc;
    }
    let word = '';
    let score = 0;
    let wordMult = 1;
    let length = 0;
    let rr = r, cc = c;
    while (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE && board[key(rr, cc)]) {
      const cell = board[key(rr, cc)]!;
      const letter = cell.isBlank ? cell.letter.toLowerCase() : cell.letter.toUpperCase();
      word += letter;
      let letterScore = cell.isBlank ? 0 : cell.value;
      if (cell.isNew) {
        const bonus = getBonus(rr, cc);
        if (bonus === 'DL') letterScore *= 2;
        if (bonus === 'TL') letterScore *= 3;
        if (bonus === 'DW') wordMult *= 2;
        if (bonus === 'TW') wordMult *= 3;
      }
      score += letterScore;
      length++;
      rr += dr; cc += dc;
    }
    if (length < 2) return null;
    return { word, score: score * wordMult };
  }

  // Main word
  if (placed.length === 1) {
    // could form either/both; score the one(s) that exist
    const r = rows[0], c = cols[0];
    const horiz = scoreWord(r, c, 0, 1);
    const vert = scoreWord(r, c, 1, 0);
    if (horiz) words.push(horiz);
    if (vert) words.push(vert);
    // if neither (isolated tile on empty board), score as single "word" = just the tile with its premium
    if (!horiz && !vert) {
      const p = placed[0];
      let s = p.isBlank ? 0 : p.value;
      let wm = 1;
      const b = getBonus(p.row, p.col);
      if (b === 'DL') s *= 2;
      if (b === 'TL') s *= 3;
      if (b === 'DW') wm *= 2;
      if (b === 'TW') wm *= 3;
      words.push({ word: p.letter.toUpperCase(), score: s * wm });
    }
  } else {
    const dr = isHorizontal ? 0 : 1;
    const dc = isHorizontal ? 1 : 0;
    const main = scoreWord(rows[0], cols[0], dr, dc);
    if (main) words.push(main);
    else {
      // fallback: just sum placed tiles (shouldn't happen for valid placements)
      let s = 0;
      for (const p of placed) s += p.isBlank ? 0 : p.value;
      words.push({ word: placed.map(p => p.letter).join(''), score: s });
    }

    // Cross words (perpendicular) for each newly placed tile
    const crossDr = isHorizontal ? 1 : 0;
    const crossDc = isHorizontal ? 0 : 1;
    for (const p of placed) {
      const cross = scoreWord(p.row, p.col, crossDr, crossDc);
      if (cross) words.push(cross);
    }
  }

  let total = words.reduce((a, w) => a + w.score, 0);
  const bingo = placed.length === 7;
  if (bingo) total += 50;

  return { total, words, bingo };
}

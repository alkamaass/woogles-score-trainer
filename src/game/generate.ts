import { SIZE, CENTER, getBonus } from './boardLayout';
import { letterValue, randomLetter } from './tiles';
import { scorePlay } from './score';
import type { BoardTile, Lexicon, PlacedTile, Position } from './types';

function key(r: number, c: number) { return `${r},${c}`; }
function inBounds(r: number, c: number) { return r >= 0 && r < SIZE && c >= 0 && c < SIZE; }
function pick<T>(arr: T[]): T { return arr[Math.floor(Math.random() * arr.length)]; }
function randInt(min: number, max: number) { return Math.floor(Math.random() * (max - min + 1)) + min; }

function placeWord(
  board: Record<string, BoardTile>,
  word: string,
  row: number,
  col: number,
  horizontal: boolean,
): boolean {
  const dr = horizontal ? 0 : 1;
  const dc = horizontal ? 1 : 0;
  // check fits and no conflicts
  for (let i = 0; i < word.length; i++) {
    const r = row + dr * i;
    const c = col + dc * i;
    if (!inBounds(r, c)) return false;
    const k = key(r, c);
    const existing = board[k];
    const letter = word[i].toUpperCase();
    if (existing && existing.letter.toUpperCase() !== letter) return false;
  }
  // place
  for (let i = 0; i < word.length; i++) {
    const r = row + dr * i;
    const c = col + dc * i;
    const k = key(r, c);
    const letter = word[i].toUpperCase();
    board[k] = { letter, value: letterValue(letter, false), isBlank: false };
  }
  return true;
}

function randomWord(minLen: number, maxLen: number): string {
  const len = randInt(minLen, maxLen);
  let s = '';
  for (let i = 0; i < len; i++) s += randomLetter();
  return s;
}

function boardHasTile(board: Record<string, BoardTile>, r: number, c: number) {
  return !!board[key(r, c)];
}

function neighborsOccupied(board: Record<string, BoardTile>, r: number, c: number): boolean {
  return (
    (r > 0 && boardHasTile(board, r - 1, c)) ||
    (r < SIZE - 1 && boardHasTile(board, r + 1, c)) ||
    (c > 0 && boardHasTile(board, r, c - 1)) ||
    (c < SIZE - 1 && boardHasTile(board, r, c + 1))
  );
}

function wouldCreateConflict(
  board: Record<string, BoardTile>,
  r: number, c: number,
  letter: string,
): boolean {
  const ex = board[key(r, c)];
  if (!ex) return false;
  return ex.letter.toUpperCase() !== letter.toUpperCase();
}

/**
 * Generate a random scoring position.
 * Strategy:
 * - Sometimes start from empty board (opening-style, must cover center) -> simple but includes DW.
 * - Usually seed board with 1-3 existing words, then place a play that connects.
 */
export function generatePosition(lexicon: Lexicon, opts?: { forceCross?: boolean }): Position {
  for (let attempt = 0; attempt < 80; attempt++) {
    const board: Record<string, BoardTile> = {};
    const withCross = opts?.forceCross ?? Math.random() < 0.75;

    if (withCross) {
      // seed 1-3 words
      const seedCount = randInt(1, 3);
      for (let i = 0; i < seedCount; i++) {
        const horiz = Math.random() < 0.5;
        const w = randomWord(3, 7);
        const row = randInt(2, 12);
        const col = randInt(2, 12);
        // nudge toward center-ish
        const r = Math.max(0, Math.min(SIZE - (horiz ? 1 : w.length), row));
        const c = Math.max(0, Math.min(SIZE - (horiz ? w.length : 1), col));
        placeWord(board, w, r, c, horiz);
      }
      // ensure center not required but okay
    } else {
      // empty board opening: place one existing word through center sometimes not needed;
      // we'll just make a play through center.
    }

    const placeLen = (() => {
      const roll = Math.random();
      if (roll < 0.10) return 7;
      if (roll < 0.25) return randInt(5, 6);
      if (roll < 0.60) return randInt(3, 4);
      return randInt(2, 3);
    })();

    const horizontal = Math.random() < 0.5;
    const dr = horizontal ? 0 : 1;
    const dc = horizontal ? 1 : 0;

    // collect candidate start positions
    const candidates: { r: number; c: number }[] = [];
    for (let r = 0; r < SIZE; r++) {
      for (let c = 0; c < SIZE; c++) {
        const endR = r + dr * (placeLen - 1);
        const endC = c + dc * (placeLen - 1);
        if (!inBounds(endR, endC)) continue;
        candidates.push({ r, c });
      }
    }

    // shuffle candidates lightly by sampling
    for (let i = 0; i < 120; i++) {
      const cand = pick(candidates);
      const { r, c } = cand;
      // build placement: fill empty squares along the line; if existing tile present at a slot,
      // we can either skip it (meaning the play goes "through" it) but that complicates "placed tiles count".
      // Simpler: only place on empty squares, but allow the word to span over existing squares by including them as anchors.
      const placed: PlacedTile[] = [];
      let ok = true;
      let touchesExisting = false;
      let coversCenter = false;
      let anyEmpty = false;

      for (let i = 0; i < placeLen; i++) {
        const rr = r + dr * i;
        const cc = c + dc * i;
        const k = key(rr, cc);
        if (board[k]) {
          // existing tile occupies this slot; the play passes through it (no new tile placed)
          touchesExisting = true;
          continue;
        }
        anyEmpty = true;
        const letter = randomLetter();
        if (wouldCreateConflict(board, rr, cc, letter)) { ok = false; break; }
        // avoid placing adjacent to nothing when board is empty except through center rule
        placed.push({ row: rr, col: cc, letter, value: letterValue(letter), isBlank: false });
        if (rr === CENTER && cc === CENTER) coversCenter = true;
        if (neighborsOccupied(board, rr, cc)) touchesExisting = true;
      }

      if (!ok || placed.length === 0 || !anyEmpty) continue;
      // need at least 1 placed tile. Also prefer some length variety.
      if (placed.length > 7) continue;

      // connectivity rule: if board has existing tiles, play must touch them. If board empty, must cover center.
      const boardEmpty = Object.keys(board).length === 0;
      if (boardEmpty) {
        if (!coversCenter) continue;
      } else {
        // must connect to at least one existing tile (including passing through)
        // also check adjacency
        if (!touchesExisting) {
          // check if any placed tile neighbors an existing tile
          let adj = false;
          for (const p of placed) {
            if (neighborsOccupied(board, p.row, p.col)) { adj = true; break; }
          }
          if (!adj) continue;
        }
      }

      // Also ensure the main line is contiguous when considering existing tiles (no gaps of empty)
      // Check from min to max along line
      const allRows = [...placed.map(p => p.row), ...placed.map(p => p.row)]; // not needed
      const minI = 0;
      const maxI = placeLen - 1;
      let contiguous = true;
      for (let i = minI; i <= maxI; i++) {
        const rr = r + dr * i;
        const cc = c + dc * i;
        const k = key(rr, cc);
        const has = !!board[k] || placed.some(p => p.row === rr && p.col === cc);
        if (!has) { contiguous = false; break; }
      }
      if (!contiguous) continue;

      // For realism, avoid plays that don't form at least a 2-letter main word (unless isolated single on empty board opening, which we disallow)
      const lineLen = placeLen;
      // but lineLen counts slots including existing; actual word length may be larger if extends beyond. That's fine.
      if (boardEmpty && placed.length === 1) continue;

      // Score it
      const breakdown = scorePlay(board, placed);
      if (breakdown.total <= 0) continue;
      // Avoid absurdly trivial? no, some are fine.
      // Avoid huge nonsense? also fine.

      const pos: Position = {
        id: `gen-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        lexicon,
        existing: { ...board },
        placed,
        answer: breakdown.total,
        words: breakdown.words.map(w => w.word.toUpperCase()),
      };
      return pos;
    }
  }

  // Fallback: simple center play
  const board: Record<string, BoardTile> = {};
  const word = randomWord(3, 5);
  const startCol = CENTER - Math.floor(word.length / 2);
  const placed: PlacedTile[] = [];
  for (let i = 0; i < word.length; i++) {
    const letter = word[i].toUpperCase();
    placed.push({ row: CENTER, col: startCol + i, letter, value: letterValue(letter), isBlank: false });
  }
  const breakdown = scorePlay(board, placed);
  return {
    id: `gen-fallback-${Math.random().toString(36).slice(2, 8)}`,
    lexicon,
    existing: {},
    placed,
    answer: breakdown.total,
    words: breakdown.words.map(w => w.word.toUpperCase()),
  };
}

export function generatePositions(count: number, lexicon: Lexicon): Position[] {
  const out: Position[] = [];
  for (let i = 0; i < count; i++) out.push(generatePosition(lexicon));
  return out;
}

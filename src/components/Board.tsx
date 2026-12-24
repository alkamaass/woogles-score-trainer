import React from 'react';
import { SIZE, getBonus, isCenter } from '../game/boardLayout';
import type { BoardTile, PlacedTile } from '../game/types';

type Props = {
  existing: Record<string, BoardTile>;
  placed: PlacedTile[];
  showBonusOverlay: boolean;
};

function key(r: number, c: number) {
  return `${r},${c}`;
}

const COLS = 'ABCDEFGHIJKLMNO'.split('');

function bonusClass(row: number, col: number): string {
  const b = getBonus(row, col);
  if (b === 'TW') return 'bonus-3WS';
  if (b === 'DW') return 'bonus-2WS';
  if (b === 'TL') return 'bonus-3LS';
  if (b === 'DL') return 'bonus-2LS';
  return '';
}

function premiumClass(row: number, col: number): string {
  const b = getBonus(row, col);
  if (b === 'TW') return '3WS';
  if (b === 'DW') return '2WS';
  if (b === 'TL') return '3LS';
  if (b === 'DL') return '2LS';
  return '';
}

function bonusLabel(row: number, col: number): string {
  const b = getBonus(row, col);
  if (b === 'TW') return '3x word';
  if (b === 'DW') return '2x word';
  if (b === 'TL') return '3x letter';
  if (b === 'DL') return '2x letter';
  return '';
}

export default function Board({ existing, placed, showBonusOverlay }: Props) {
  const placedMap = new Map<string, PlacedTile>();
  for (const p of placed) placedMap.set(key(p.row, p.col), p);

  return (
    <div className="board-area">
      <div className="board">
        <div className="coord-labels">
          {COLS.map((c) => (
            <span key={c}>{c}</span>
          ))}
        </div>
        <div className="board-row-wrap">
          <div className="coord-labels-vert">
            {Array.from({ length: SIZE }, (_, i) => (
              <span key={i}>{i + 1}</span>
            ))}
          </div>
          <div className={`board-spaces tiles${showBonusOverlay ? ' show-bonus-overlay' : ''}`}>
            {Array.from({ length: SIZE }, (_, r) =>
              Array.from({ length: SIZE }, (_, c) => {
                const k = key(r, c);
                const p = placedMap.get(k);
                const ex = !p ? existing[k] : undefined;
                const bClass = bonusClass(r, c);
                const pClass = premiumClass(r, c);
                const center = isCenter(r, c);
                const label = bonusLabel(r, c);

                return (
                  <div
                    key={k}
                    className={`board-space${bClass ? ` ${bClass}` : ''}${!bClass ? ' bonus-none' : ''}`}
                  >
                    {!p && !ex && center && <span className="star">★</span>}
                    {!p && !ex && !center && label && (
                      <p className="bonus-label">{label}</p>
                    )}
                    {ex && !p && (
                      <div className={`tile${ex.isBlank ? ' blank' : ''}${pClass ? ` on-${pClass}` : ''}`}>
                        <p className="rune">{ex.letter.toUpperCase()}</p>
                        {!ex.isBlank && ex.value > 0 && <p className="point-value">{ex.value}</p>}
                      </div>
                    )}
                    {p && (
                      <div className={`tile last-played${p.isBlank ? ' blank' : ''}${pClass ? ` on-${pClass}` : ''}`}>
                        <p className="rune">{p.letter.toUpperCase()}</p>
                        {!p.isBlank && <p className="point-value">{p.value}</p>}
                      </div>
                    )}
                  </div>
                );
              }),
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

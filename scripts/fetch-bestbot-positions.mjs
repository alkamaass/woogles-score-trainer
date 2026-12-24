#!/usr/bin/env node
/**
 * Fetch recent BestBot games from Woogles, extract scoring positions, and
 * merge new ones (deduped by id) into public/bestbot-positions.json.
 * Used by the scheduled GitHub Action so the pool grows automatically.
 *
 * Usage: node scripts/fetch-bestbot-positions.mjs
 * Output: public/bestbot-positions.json
 */
import fs from 'node:fs/promises';

const API = 'https://woogles.io/api';
const USERNAME = 'BestBot';
const NUM_GAMES = Number(process.env.NUM_GAMES || 15);
const MAX_POSITIONS = 2000;
const OUTPUT = new URL('../public/bestbot-positions.json', import.meta.url);

const LETTER_VALUES = {
  A:1,B:3,C:3,D:2,E:1,F:4,G:2,H:4,I:1,J:8,K:5,L:1,M:3,N:1,O:1,P:3,Q:10,R:1,S:1,T:1,U:1,V:4,W:4,X:8,Y:4,Z:10
};

function letterValue(letter, isBlank) {
  if (isBlank) return 0;
  const up = letter.toUpperCase();
  return LETTER_VALUES[up] ?? 0;
}

async function postJson(path, body) {
  const res = await fetch(`${API}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`${path} ${res.status}: ${text.slice(0, 200)}`);
  }
  return res.json();
}

function sleep(ms) { return new Promise(r => setTimeout(r, ms)); }

function parseThroughTiles(through) {
  // macondo through_tiles is a string like "D..E" or "ABC" where dots mean played-through existing tiles
  // But in GameHistory events, the played tiles are represented differently.
  // We'll handle via the event's `tiles`/`played_tiles` and `position`.
  return null;
}

function coordToRowCol(position) {
  // position like "8H" (row 8, col H) or "H8" (col H, row 8)
  // Woogles/macondo: if starts with letter => vertical, else horizontal.
  if (!position) return null;
  const m1 = position.match(/^([A-Oa-o])(\d{1,2})$/); // vertical: column letter then row number
  const m2 = position.match(/^(\d{1,2})([A-Oa-o])$/); // horizontal: row number then column letter
  if (m1) {
    const col = m1[1].toUpperCase().charCodeAt(0) - 65;
    const row = parseInt(m1[2], 10) - 1;
    return { row, col, horizontal: false };
  }
  if (m2) {
    const row = parseInt(m2[1], 10) - 1;
    const col = m2[2].toUpperCase().charCodeAt(0) - 65;
    return { row, col, horizontal: true };
  }
  return null;
}

function extractPositionsFromHistory(gameId, history) {
  const positions = [];
  const lexiconRaw = (history.lexicon || '').toUpperCase();
  let lexicon = null;
  if (lexiconRaw.includes('NWL') || lexiconRaw.includes('TWL') || lexiconRaw.includes('OWL') || lexiconRaw.includes('NSWL')) {
    lexicon = 'NWL';
  } else if (lexiconRaw.includes('CSW') || lexiconRaw.includes('ECWL') || lexiconRaw.includes('CEL')) {
    lexicon = 'CSW';
  } else {
    // Skip non-English / unsupported lexicons (RD, OSPS, DISC, etc.)
    return positions;
  }
  // We only want standard 15x15
  const boardSize = 15;
  // Build board state incrementally
  const board = {}; // key "r,c" -> {letter,value,isBlank}
  const events = history.events || [];

  for (let i = 0; i < events.length; i++) {
    const evt = events[i];
    const type = evt.type;
    // Tile placement event in macondo protojson is usually TILE_PLACEMENT_MOVE
    const isPlacement = type === 'TILE_PLACEMENT_MOVE' || type === 4 || type === 'TILE_PLACEMENT';
    if (isPlacement) {
      const posStr = evt.position || evt.move?.position || '';
      const coords = coordToRowCol(posStr);
      // tiles played: evt.played_tiles or evt.tiles. In macondo json, played_tiles is string like "DRAINER" or "D.E.N"
      const playedTiles = evt.played_tiles || evt.tiles || evt.move?.tiles || '';
      const score = Number(evt.score ?? evt.move?.score ?? 0);
      if (coords && playedTiles && score > 0) {
        const placed = [];
        let r = coords.row;
        let c = coords.col;
        const dr = coords.horizontal ? 0 : 1;
        const dc = coords.horizontal ? 1 : 0;
        for (const ch of playedTiles) {
          if (ch === '.') {
            // through tile already on board
            r += dr; c += dc;
            continue;
          }
          if (r < 0 || r >= boardSize || c < 0 || c >= boardSize) break;
          const isBlank = ch >= 'a' && ch <= 'z';
          const letter = ch.toUpperCase();
          placed.push({
            row: r, col: c,
            letter,
            isBlank,
            value: letterValue(letter, isBlank),
          });
          r += dr; c += dc;
        }

        if (placed.length > 0) {
          // snapshot existing board BEFORE this move
          const existing = { ...board };
          // Compute answer from the actual event score (trust Woogles)
          positions.push({
            id: `${gameId}-${i}`,
            lexicon,
            existing,
            placed,
            answer: score,
            gameId,
            ply: i,
          });
        }

        // apply move to board
        for (const p of placed) {
          board[`${p.row},${p.col}`] = { letter: p.letter, value: p.value, isBlank: p.isBlank };
        }
      } else {
        // maybe still a placement but missing info; try to parse rack/tiles differently
      }
    } else {
      // non-placement (exchange, pass, challenge) - board unchanged
      // but phony tiles returned would remove tiles; handle minimally
      const isPhony = type === 'PHONY_TILES_RETURNED' || type === 7;
      if (isPhony) {
        // remove last placed tiles if we can; safest to rebuild is hard, so skip
        // (rare in BestBot games; snapshot positions before this point remain valid)
      }
    }
  }

  return positions;
}

async function main() {
  console.log(`Fetching recent games for ${USERNAME}...`);
  const recent = await postJson('/game_service.GameMetadataService/GetRecentGames', {
    username: USERNAME,
    num_games: NUM_GAMES,
  });

  const games = recent.game_info || recent.gameInfo || [];
  console.log(`Found ${games.length} games`);

  const allPositions = [];
  let fetched = 0;
  for (const g of games) {
    const gameId = g.game_id || g.gameId;
    if (!gameId) continue;
    try {
      await sleep(250); // be polite
      const resp = await postJson('/game_service.GameMetadataService/GetGameHistory', { game_id: gameId });
      const history = resp.history || resp;
      const positions = extractPositionsFromHistory(gameId, history);
      // keep only a subset per game to avoid huge file; prefer interesting ones (score > 10)
      const interesting = positions.filter(p => p.answer >= 10 && p.placed.length >= 2);
      // sample up to 6 per game
      const sampled = interesting.sort(() => Math.random() - 0.5).slice(0, 6);
      allPositions.push(...sampled);
      fetched++;
      console.log(`  ${gameId}: ${positions.length} moves, kept ${sampled.length} (${history.lexicon || '?'})`);
    } catch (e) {
      console.warn(`  ${gameId}: failed - ${e.message}`);
    }
  }

  // Merge with existing positions, deduping by id (newest wins)
  let existing = [];
  try {
    existing = JSON.parse(await fs.readFile(OUTPUT, 'utf8'));
    if (!Array.isArray(existing)) existing = [];
  } catch {
    existing = [];
  }
  const seen = new Set();
  const merged = [];
  for (const p of allPositions) {
    if (!p?.id || seen.has(p.id)) continue;
    seen.add(p.id);
    merged.push(p);
  }
  let added = 0;
  for (const p of existing) {
    if (!p?.id || seen.has(p.id)) continue;
    seen.add(p.id);
    merged.push(p);
  }
  added = merged.length - existing.length;

  // Keep size bounded; drop oldest extras
  const finalPositions = merged.slice(0, MAX_POSITIONS);
  await fs.mkdir(new URL('../public/', import.meta.url), { recursive: true });
  await fs.writeFile(OUTPUT, JSON.stringify(finalPositions));
  console.log(`Total positions: ${finalPositions.length} (${added} new, from ${fetched} games)`);
  console.log('Wrote public/bestbot-positions.json');
}

main().catch(e => { console.error(e); process.exit(1); });

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Board from './components/Board';
import { generatePosition } from './game/generate';
import { scorePlay } from './game/score';
import type { Lexicon, Position } from './game/types';

type Status = 'playing' | 'correct' | 'wrong';
type Source = 'bestbot' | 'random';

const LS_LEX = 'sst_lexicon';
const LS_STREAK = 'sst_streak';
const LS_BEST = 'sst_best';
const LS_SOURCE = 'sst_source';
const LS_SHOW_TIMER = 'sst_show_timer';
const LS_SHOW_BONUS_LABELS = 'sst_show_bonus_labels';
const LS_SHOW_PEEK_OVERLAY = 'sst_show_peek_overlay';
const LS_SEEN_IDS = 'sst_seen_ids';

const DATA_URL = `${import.meta.env.BASE_URL}bestbot-positions.json`;

function loadLexicon(): Lexicon {
  const v = localStorage.getItem(LS_LEX);
  return v === 'CSW' ? 'CSW' : 'NWL';
}
function loadSource(): Source {
  const v = localStorage.getItem(LS_SOURCE);
  return v === 'random' ? 'random' : 'bestbot';
}
function loadBool(key: string, def: boolean): boolean {
  const v = localStorage.getItem(key);
  if (v === '1') return true;
  if (v === '0') return false;
  return def;
}
function loadSeen(): Set<string> {
  try {
    const raw = localStorage.getItem(LS_SEEN_IDS);
    const arr = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(arr) ? arr.filter((x): x is string => typeof x === 'string') : []);
  } catch {
    return new Set();
  }
}
function saveSeen(seen: Set<string>) {
  localStorage.setItem(LS_SEEN_IDS, JSON.stringify(Array.from(seen).slice(-10000)));
}

async function fetchPositions(bustCache = false): Promise<Position[]> {
  const url = bustCache ? `${DATA_URL}?t=${Date.now()}` : DATA_URL;
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const data = await res.json();
  return Array.isArray(data) ? (data as Position[]) : [];
}

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

function formatMs(ms: number): string {
  return (ms / 1000).toFixed(1) + 's';
}

export default function App() {
  const [lexicon, setLexicon] = useState<Lexicon>(loadLexicon);
  const [source, setSource] = useState<Source>(loadSource);
  const [showTimer, setShowTimer] = useState<boolean>(() => loadBool(LS_SHOW_TIMER, true));
  const [showBonusLabels, setShowBonusLabels] = useState<boolean>(() => loadBool(LS_SHOW_BONUS_LABELS, false));
  const [showPeekOverlay, setShowPeekOverlay] = useState<boolean>(() => loadBool(LS_SHOW_PEEK_OVERLAY, true));
  const [showSettings, setShowSettings] = useState(false);

  const [streak, setStreak] = useState<number>(() => Number(localStorage.getItem(LS_STREAK) || '0'));
  const [best, setBest] = useState<number>(() => Number(localStorage.getItem(LS_BEST) || '0'));

  const [allPositions, setAllPositions] = useState<Position[]>([]);
  const [seenIds, setSeenIds] = useState<Set<string>>(loadSeen);
  const [dataReady, setDataReady] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState('');

  const [position, setPosition] = useState<Position | null>(null);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<Status>('playing');
  const [feedback, setFeedback] = useState('');
  const [detail, setDetail] = useState('');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [lastTimeMs, setLastTimeMs] = useState<number | null>(null);

  const startTimeRef = useRef<number>(Date.now());
  const timerRef = useRef<number | null>(null);
  const advanceRef = useRef<number | null>(null);
  const bagRef = useRef<Position[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  const pool = useMemo(() => {
    return allPositions.filter(p => p.lexicon === lexicon && !seenIds.has(p.id));
  }, [allPositions, lexicon, seenIds]);

  const stopTimer = useCallback(() => {
    if (timerRef.current != null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const startTimer = useCallback(() => {
    stopTimer();
    startTimeRef.current = Date.now();
    setElapsedMs(0);
    timerRef.current = window.setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 100);
  }, [stopTimer]);

  const clearAdvance = useCallback(() => {
    if (advanceRef.current != null) {
      window.clearTimeout(advanceRef.current);
      advanceRef.current = null;
    }
  }, []);

  // Load the auto-refreshed BestBot position database
  useEffect(() => {
    let cancelled = false;
    fetchPositions()
      .then(list => { if (!cancelled) setAllPositions(list); })
      .catch(() => { /* fall back to generated puzzles */ })
      .finally(() => { if (!cancelled) setDataReady(true); });
    return () => { cancelled = true; };
  }, []);

  const pickNext = useCallback((lex: Lexicon, src: Source, available: Position[]): Position => {
    if (src === 'random' || available.length === 0) {
      return generatePosition(lex);
    }
    if (bagRef.current.length === 0 || bagRef.current[0].lexicon !== lex) {
      bagRef.current = shuffle(available);
    }
    const next = bagRef.current.pop();
    if (!next) return generatePosition(lex);
    // Never reuse a BestBot position
    setSeenIds(prev => {
      if (prev.has(next.id)) return prev;
      const copy = new Set(prev);
      copy.add(next.id);
      saveSeen(copy);
      return copy;
    });
    return next;
  }, []);

  const applyNext = useCallback((lex: Lexicon, src: Source, available: Position[]) => {
    clearAdvance();
    const next = pickNext(lex, src, available);
    setPosition(next);
    setInput('');
    setStatus('playing');
    setFeedback('');
    setDetail('');
    setLastTimeMs(null);
    startTimer();
    setTimeout(() => inputRef.current?.focus(), 0);
  }, [clearAdvance, pickNext, startTimer]);

  const loadNext = useCallback(() => {
    applyNext(lexicon, source, pool);
  }, [applyNext, lexicon, source, pool]);

  // initial load (after positions data is available)
  useEffect(() => {
    if (!dataReady) return;
    loadNext();
    return () => { stopTimer(); clearAdvance(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dataReady]);

  useEffect(() => { localStorage.setItem(LS_LEX, lexicon); }, [lexicon]);
  useEffect(() => { localStorage.setItem(LS_SOURCE, source); }, [source]);
  useEffect(() => { localStorage.setItem(LS_SHOW_TIMER, showTimer ? '1' : '0'); }, [showTimer]);

  useEffect(() => {
    localStorage.setItem(LS_SHOW_BONUS_LABELS, showBonusLabels ? '1' : '0');
    document.body.classList.toggle('show-bonus-labels', showBonusLabels);
  }, [showBonusLabels]);

  useEffect(() => {
    localStorage.setItem(LS_SHOW_PEEK_OVERLAY, showPeekOverlay ? '1' : '0');
  }, [showPeekOverlay]);

  const onChangeLexicon = (lex: Lexicon) => {
    if (lex === lexicon) return;
    setLexicon(lex);
    bagRef.current = [];
    const newPool = allPositions.filter(p => p.lexicon === lex && !seenIds.has(p.id));
    applyNext(lex, source, newPool);
  };

  const onChangeSource = (src: Source) => {
    if (src === source) return;
    setSource(src);
    bagRef.current = [];
    applyNext(lexicon, src, pool);
  };

  const checkForNewPositions = async () => {
    setRefreshMsg('Checking...');
    try {
      const list = await fetchPositions(true);
      const known = new Set(allPositions.map(p => p.id));
      const fresh = list.filter(p => p.id && !known.has(p.id));
      if (fresh.length > 0) {
        setAllPositions(list);
        bagRef.current = [];
        setRefreshMsg(`${fresh.length} new positions loaded`);
      } else {
        setRefreshMsg('Up to date');
      }
    } catch {
      setRefreshMsg('Could not check');
    }
  };

  const submit = useCallback(() => {
    if (!position) return;
    if (status === 'wrong') {
      loadNext();
      return;
    }
    if (status === 'correct') return;

    const raw = input.trim();
    if (!raw) return;
    const val = Number(raw);
    if (!Number.isFinite(val)) return;

    const answer = position.answer;
    const elapsed = Date.now() - startTimeRef.current;
    stopTimer();
    setElapsedMs(elapsed);

    if (val === answer) {
      const newStreak = streak + 1;
      const newBest = Math.max(best, newStreak);
      setStreak(newStreak);
      setBest(newBest);
      localStorage.setItem(LS_STREAK, String(newStreak));
      localStorage.setItem(LS_BEST, String(newBest));
      setStatus('correct');
      setLastTimeMs(elapsed);
      setFeedback(`Correct! ${answer}`);
      setDetail(`${formatMs(elapsed)}`);
      clearAdvance();
      advanceRef.current = window.setTimeout(() => {
        loadNext();
      }, 700);
    } else {
      setStreak(0);
      localStorage.setItem(LS_STREAK, '0');
      setStatus('wrong');
      setLastTimeMs(elapsed);
      setFeedback(`Wrong - it was ${answer}`);
      // breakdown
      const bd = scorePlay(position.existing, position.placed);
      // If our local scorer disagrees with stored answer, trust stored answer.
      const parts = bd.words.map(w => `${w.word} (${w.score})`);
      const bingoNote = bd.bingo ? ' + bingo 50' : '';
      const calc = bd.words.length > 0 ? parts.join(' + ') + bingoNote + ` = ${bd.total}` : '';
      setDetail((calc && bd.total === answer ? calc : (calc ? `${calc} (game score: ${answer})` : `Score: ${answer}`)) + ' — press Enter for next');
      clearAdvance();
    }
  }, [position, status, input, streak, best, stopTimer, clearAdvance, loadNext]);

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      submit();
    }
  };

  const resetStreak = () => {
    setStreak(0);
    localStorage.setItem(LS_STREAK, '0');
  };

  const resetSeen = () => {
    setSeenIds(new Set());
    localStorage.removeItem(LS_SEEN_IDS);
    bagRef.current = [];
    setRefreshMsg('Position history reset');
  };

  const totalNwl = useMemo(() => allPositions.filter(p => p.lexicon === 'NWL').length, [allPositions]);
  const totalCsw = useMemo(() => allPositions.filter(p => p.lexicon === 'CSW').length, [allPositions]);

  return (
    <div className="app">
      <div className="main">
        {position && <Board existing={position.existing} placed={position.placed} showBonusOverlay={showPeekOverlay} />}

        <div className="controls">
          <div className="stats-bar">
            <div className="counters">
              <div className="counter">
                <span className="label">Streak</span>
                <span className="num">{streak}</span>
              </div>
              <div className="counter best">
                <span className="label">Best</span>
                <span className="num">{best}</span>
              </div>
              {showTimer && (
                <div className="counter time">
                  <span className="label">Time</span>
                  <span className="num">{formatMs(elapsedMs)}</span>
                </div>
              )}
            </div>

            <div className="settings-area">
              <div className="lex-switch" aria-label="Lexicon">
                <button
                  className={lexicon === 'NWL' ? 'active' : ''}
                  onClick={() => onChangeLexicon('NWL')}
                  title={`NWL (North American) — ${totalNwl} positions`}
                >
                  NWL
                </button>
                <button
                  className={lexicon === 'CSW' ? 'active' : ''}
                  onClick={() => onChangeLexicon('CSW')}
                  title={`CSW (Collins) — ${totalCsw} positions`}
                >
                  CSW
                </button>
              </div>
              <button
                className={`icon-btn ${showSettings ? 'active' : ''}`}
                onClick={() => setShowSettings(s => !s)}
                title="Settings"
                aria-label="Settings"
              >
                ⚙
              </button>
            </div>
          </div>

          {showSettings && (
            <div className="settings-panel">
              <label>
                <input
                  type="checkbox"
                  checked={showTimer}
                  onChange={e => setShowTimer(e.target.checked)}
                />
                Show timer
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={showBonusLabels}
                  onChange={e => setShowBonusLabels(e.target.checked)}
                />
                Show bonus labels
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={showPeekOverlay}
                  onChange={e => setShowPeekOverlay(e.target.checked)}
                />
                Show bonus overlay
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={source === 'bestbot'}
                  onChange={e => onChangeSource(e.target.checked ? 'bestbot' : 'random')}
                />
                Use BestBot real-game positions
              </label>
              <button className="small-btn" onClick={checkForNewPositions} title="Check for newly fetched BestBot positions">
                Check for new positions
              </button>
              <button className="small-btn" onClick={resetStreak} title="Reset streak">
                Reset streak
              </button>
              <button className="small-btn" onClick={resetSeen} title="Allow already-seen BestBot positions again">
                Reset seen positions
              </button>
              <span className="settings-note">
                {refreshMsg
                  ? refreshMsg
                  : source === 'bestbot'
                    ? `${pool.length} unseen ${lexicon} BestBot positions (auto-refreshed every 6h; no repeats)`
                    : 'Randomly generated score puzzles'}
              </span>
            </div>
          )}

          <div className="answer-row">
            <input
              ref={inputRef}
              className={`answer-input ${status === 'correct' ? 'ok' : status === 'wrong' ? 'bad' : ''}`}
              type="text"
              inputMode="numeric"
              pattern="[0-9]*"
              placeholder="Total score"
              value={input}
              onChange={e => setInput(e.target.value.replace(/[^0-9]/g, ''))}
              onKeyDown={onKeyDown}
              autoFocus
            />
            <button className="submit-btn" onClick={submit}>
              {status === 'wrong' ? 'Next' : 'Check'}
            </button>
          </div>

          <div className={`feedback ${status === 'correct' ? 'ok' : status === 'wrong' ? 'bad' : ''}`}>
            {feedback}
            {detail && <span className="detail">{detail}</span>}
          </div>

          <div className="hint-row">
            Highlighted tiles are the play — add up the total score (including cross-words & bonuses). Press <kbd>Enter</kbd> to submit.
          </div>
        </div>
      </div>
    </div>
  );
}

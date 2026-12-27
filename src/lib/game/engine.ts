/**
 * Pure game rules: no network, no timers, no randomness except an injected rng.
 * Both the API route and the tests drive this module directly.
 */
import { chains, cleanWord, endKeys } from "../akshara";
import type { Dictionary, Difficulty, Entry } from "./dictionary";

export type Player = "player" | "opponent";
export type Verdict = "ok" | "repeat" | "wrong-start" | "not-in-dictionary" | "timeout";

export interface Move {
  by: Player;
  word: string | null; // display form; null on timeout / blank
  verdict: Verdict;
}

export interface GameState {
  turn: Player;
  lives: Record<Player, number>;
  used: string[]; // cleaned forms of accepted words
  lastWord: string | null; // last ACCEPTED word; sets the required key
  history: Move[];
  over: boolean;
  winner: Player | null;
}

export const TURN_SECONDS = 8;

export function newGame(lives = 3, first: Player = "player"): GameState {
  return {
    turn: first,
    lives: { player: lives, opponent: lives },
    used: [],
    lastWord: null,
    history: [],
    over: false,
    winner: null,
  };
}

/** Letters the next word may start with ([] = anything, first move). */
export const requiredKeys = (s: GameState): string[] => (s.lastWord ? endKeys(s.lastWord) : []);
/** Primary letter, for display. */
export const requiredKey = (s: GameState) => requiredKeys(s)[0] ?? null;

export function judge(s: GameState, word: string | null, dict: Dictionary): Verdict {
  if (word === null || !cleanWord(word)) return "timeout";
  const w = cleanWord(word);
  if (s.lastWord && !chains(s.lastWord, w)) return "wrong-start";
  if (s.used.includes(w)) return "repeat";
  if (!dict.has(w)) return "not-in-dictionary";
  return "ok";
}

const other = (p: Player): Player => (p === "player" ? "opponent" : "player");

/**
 * Apply a move by whoever's turn it is. An invalid move costs a life and passes
 * the turn; the required key stays the same, so the other side must answer it.
 */
export function applyMove(s: GameState, word: string | null, dict: Dictionary): { state: GameState; verdict: Verdict } {
  if (s.over) throw new Error("game is over");
  const by = s.turn;
  const verdict = judge(s, word, dict);
  const next: GameState = structuredClone(s);
  next.history.push({ by, word: word && word.trim() ? word.trim() : null, verdict });
  if (verdict === "ok") {
    next.used.push(cleanWord(word!));
    next.lastWord = dict.get(word!)?.display ?? word!.trim();
  } else {
    next.lives[by] -= 1;
    if (next.lives[by] <= 0) {
      next.over = true;
      next.winner = other(by);
    }
  }
  next.turn = other(by);
  return { state: next, verdict };
}

/** Adaptive difficulty: harder when the human leads on lives, easier when behind. */
export function targetDifficulty(s: GameState): Difficulty {
  const lead = s.lives.player - s.lives.opponent;
  return lead >= 1 ? 3 : lead <= -1 ? 1 : 2;
}

/** Legal, unused words for the current required key, closest to the target difficulty first. */
export function candidates(s: GameState, dict: Dictionary, limit = 8): Entry[] {
  const keys = requiredKeys(s);
  const pool = keys.length ? [...new Map(keys.flatMap((k) => dict.startingWith(k)).map((e) => [e.word, e])).values()] : allEntries(dict);
  const target = targetDifficulty(s);
  return pool
    .filter((e) => !s.used.includes(e.word))
    .toSorted((a, b) => Math.abs(a.difficulty - target) - Math.abs(b.difficulty - target))
    .slice(0, limit);
}

function allEntries(dict: Dictionary): Entry[] {
  // First move: any word. Dictionary keeps no flat list, so gather from vowels+consonants.
  const seen = new Map<string, Entry>();
  for (let cp = 0x0905; cp <= 0x0939; cp++) {
    for (const e of dict.startingWith(String.fromCodePoint(cp))) seen.set(e.word, e);
  }
  return [...seen.values()];
}

/** "Thinking" delay that scales with word difficulty; jitter comes from the injected rng. */
export function thinkingDelayMs(difficulty: Difficulty, rng: () => number = Math.random): number {
  const base = { 1: 700, 2: 1400, 3: 2300 }[difficulty];
  return Math.round(base + rng() * 900);
}

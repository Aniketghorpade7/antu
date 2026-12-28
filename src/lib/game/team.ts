/**
 * Team song-Antakshari rules. Pure: no audio, network or timers, so it runs in the
 * browser and is fully unit-tested. Antu (the host) never plays; she only applies these.
 */
import { cleanWord, endKeys, segmentAksharas, startKeys } from "../akshara";

export interface Team {
  name: string;
  score: number;
}

/** What the team sang, as heard by STT and confirmed (or fixed) by the room. */
export interface SungLine {
  firstWord: string;
  lastWord: string;
  title?: string; // song title if recognised/typed; best key for repeat detection
  opening?: string; // first few sung words; fallback key for repeat detection
  film?: string | null; // display only (song card, playlist)
  year?: number | null; // display only
}

export type SongVerdict = "ok" | "wrong-start" | "repeat" | "timeout" | "no-line";

export interface SongTurn {
  team: number;
  line: SungLine | null;
  verdict: SongVerdict;
  keysBefore: string[];
  overruled?: boolean;
}

export interface TeamGame {
  teams: Team[];
  turn: number; // index of the team whose turn it is
  startTeam: number;
  round: number; // 1-based
  rounds: number;
  keys: string[]; // letters the next song may start with; [] = any
  history: SongTurn[];
  over: boolean;
}

export const OPENING_LETTERS = ["म", "क", "स", "ज", "त", "प", "द", "ह", "ब", "र"];

export function newTeamGame(names: string[], rounds = 7, firstLetter?: string): TeamGame {
  const clean = names.map((n) => n.trim()).filter(Boolean);
  if (clean.length < 2 || clean.length > 4) throw new Error("need 2 to 4 teams");
  const letter = firstLetter ?? OPENING_LETTERS[Math.floor(Math.random() * OPENING_LETTERS.length)];
  return {
    teams: clean.map((name) => ({ name, score: 0 })),
    turn: 0,
    startTeam: 0,
    round: 1,
    rounds,
    keys: [letter],
    history: [],
    over: false,
  };
}

/** Endings almost no song starts with: fall back to the akshara before them. */
const HARD_ENDINGS = new Set(["ण", "ङ", "ञ", "ळ", "ऋ", "ॠ", "ऌ"]); // ळ: Marathi, starts no word

export function nextKeysFor(lastWord: string): string[] {
  let aksharas = segmentAksharas(lastWord);
  while (aksharas.length) {
    const keys = endKeys(aksharas.join(""));
    if (keys.length && !keys.every((k) => HARD_ENDINGS.has(k))) return keys;
    aksharas = aksharas.slice(0, -1);
  }
  return [];
}

/**
 * Identity used for repeat detection: the title if known, else the first three sung words.
 * A single first word is NOT enough (countless songs start with मेरे, तुम, ये), so with
 * neither we return null and skip the repeat check rather than shout "Dohraaya!" wrongly.
 */
export function lineKey(line: SungLine): string | null {
  if (line.title?.trim()) return "t:" + line.title.trim().toLowerCase().replace(/\s+/g, " ");
  const words = (line.opening ?? "").split(/\s+/).map(cleanWord).filter(Boolean);
  return words.length >= 3 ? "w:" + words.slice(0, 3).join(" ") : null;
}

export function judgeLine(g: TeamGame, line: SungLine | null): SongVerdict {
  if (line === null) return "timeout";
  if (!cleanWord(line.firstWord) || !cleanWord(line.lastWord)) return "no-line";
  if (g.keys.length && !startKeys(line.firstWord).some((k) => g.keys.includes(k))) return "wrong-start";
  const key = lineKey(line);
  if (key && g.history.some((t) => t.verdict === "ok" && t.line && lineKey(t.line) === key)) return "repeat";
  return "ok";
}

function advance(g: TeamGame) {
  g.turn = (g.turn + 1) % g.teams.length;
  if (g.turn === g.startTeam) {
    if (g.round >= g.rounds) g.over = true;
    else g.round += 1;
  }
}

export function playTurn(game: TeamGame, line: SungLine | null): { game: TeamGame; verdict: SongVerdict } {
  if (game.over) throw new Error("game is over");
  const g: TeamGame = structuredClone(game);
  const verdict = judgeLine(g, line);
  g.history.push({ team: g.turn, line, verdict, keysBefore: g.keys });
  if (verdict === "ok") {
    g.teams[g.turn].score += 1;
    const next = nextKeysFor(line!.lastWord);
    if (next.length) g.keys = next;
  }
  advance(g);
  return { game: g, verdict };
}

/** Host flips Antu's last verdict. Accepting needs a sung line, so a timeout can't be accepted. */
export function overrule(game: TeamGame): TeamGame {
  const last = game.history.at(-1);
  if (!last || !last.line) return game;
  const g: TeamGame = structuredClone(game);
  const t = g.history.at(-1)!;
  if (t.verdict === "ok") {
    g.teams[t.team].score -= 1;
    g.keys = t.keysBefore;
    t.verdict = "wrong-start";
  } else {
    g.teams[t.team].score += 1;
    const next = nextKeysFor(t.line!.lastWord);
    if (next.length) g.keys = next;
    t.verdict = "ok";
  }
  t.overruled = !t.overruled;
  return g;
}

export function winners(g: TeamGame): Team[] {
  const top = Math.max(...g.teams.map((t) => t.score));
  return g.teams.filter((t) => t.score === top);
}

/**
 * Opponent "brain". Design choice: the DICTIONARY decides what is legal; the LLM
 * only chooses among legal candidates and writes the banter. So the LLM can never
 * get the opponent to play an invented word. Deliberate blanks and rule breaks (Day 3+)
 * are decided here by rng, not by the LLM.
 */
import type { ChatModel } from "../providers/types";
import type { Dictionary, Entry } from "./dictionary";
import { candidates, requiredKey, targetDifficulty, thinkingDelayMs, type GameState, type Verdict } from "./engine";

export interface OpponentTurn {
  word: string | null; // null = blanked
  line: string; // what the opponent says aloud (Hindi)
  thinkMs: number;
  source: "llm" | "fallback";
}

const CANNED: Record<string, string[]> = {
  play: ["अच्छा... तो मेरा शब्द है {w}!", "हम्म... {w}!", "ये लो — {w}!"],
  blank: ["अरे! दिमाग़ ख़ाली हो गया... तुम जीते ये राउंड।"],
};
const pickOne = <T,>(xs: readonly T[], rng: () => number) => xs[Math.floor(rng() * xs.length)];

export function buildPrompt(s: GameState, playerVerdict: Verdict | null, options: readonly Entry[]): string {
  const lastPlayer = s.history.filter((m) => m.by === "player").at(-1);
  return [
    `Game state: required starting letter "${requiredKey(s) ?? "any"}".`,
    `Player's last word: ${lastPlayer?.word ?? "(none)"} → verdict: ${playerVerdict ?? "n/a"}.`,
    `Lives — player: ${s.lives.player}, you: ${s.lives.opponent}.`,
    `Words already used: ${s.used.join(", ") || "none"}.`,
    `Choose exactly ONE word from this list: ${options.map((o) => o.display).join(", ")}.`,
    `Reply ONLY with JSON: {"word": "<one word from the list>", "line": "<one short playful Hindi sentence reacting to the player and saying your word>"}`,
  ].join("\n");
}

const SYSTEM = `तुम "Antu" (अंतु) हो — एक मज़ेदार, ज़िंदादिल लड़की जो हिंदी अंताक्षरी की होस्ट है।
Antu is FEMALE: always use feminine first-person verb forms (मैं सोच रही हूँ, मैंने सुना, मैं तैयार हूँ), never masculine (रहा/गया).
Speak casual Hindi (Devanagari), max 20 words. Tease kindly on repeats or mistakes, cheer good words. Never explain rules at length. Output JSON only.`;

export function parseReply(raw: string, options: readonly Entry[]): { word: string; line: string } | null {
  const m = raw.match(/\{[\s\S]*\}/); // tolerate reasoning text / code fences around the JSON
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as { word?: unknown; line?: unknown };
    const hit = options.find((o) => o.display === j.word || o.word === j.word);
    if (!hit || typeof j.line !== "string") return null;
    return { word: hit.display, line: j.line.includes(hit.display) ? j.line : `${j.line} ${hit.display}!` };
  } catch {
    return null;
  }
}

export async function opponentMove(
  s: GameState,
  playerVerdict: Verdict | null,
  dict: Dictionary,
  chat: ChatModel,
  rng: () => number = Math.random,
  llmTimeoutMs = 4000,
): Promise<OpponentTurn> {
  const options = candidates(s, dict);
  if (options.length === 0) {
    // A real dead end (e.g. ण): the opponent genuinely cannot answer.
    return { word: null, line: pickOne(CANNED.blank, rng), thinkMs: thinkingDelayMs(3, rng), source: "fallback" };
  }

  let chosen: { word: string; line: string } | null = null;
  try {
    const raw = await chat.complete(
      [
        { role: "system", content: SYSTEM },
        { role: "user", content: buildPrompt(s, playerVerdict, options) },
      ],
      { signal: AbortSignal.timeout(llmTimeoutMs) },
    );
    chosen = parseReply(raw, options);
  } catch (e) {
    console.warn("[opponent] LLM failed, using fallback:", (e as Error).message);
  }

  const source = chosen ? "llm" : "fallback";
  if (!chosen) {
    const w = pickOne(options, rng).display;
    chosen = { word: w, line: pickOne(CANNED.play, rng).replace("{w}", w) };
  }
  const diff = dict.get(chosen.word)?.difficulty ?? targetDifficulty(s);
  return { ...chosen, thinkMs: thinkingDelayMs(diff, rng), source };
}

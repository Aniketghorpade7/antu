/**
 * Song recognition: Antu guesses which film song a team sang from the transcript.
 * Used for the song card (title · film · year) and for repeat detection by title.
 *
 * It is a best guess by the LLM, so: low-confidence or malformed answers become null
 * (the UI then shows no card rather than a wrong one), and the room can correct it.
 * Only metadata comes back. Lyrics are never returned or stored.
 */
import type { ChatModel } from "../providers/types";

export interface SongGuess {
  title: string; // romanised, as commonly written (e.g. "Mere Sapno Ki Rani")
  film: string | null;
  year: number | null;
  confidence: number; // 0..1, the model's own estimate
  source?: "single" | "panel";
}

export const MIN_CONFIDENCE = 0.6;

const SYSTEM = `You identify Indian film and popular songs (Hindi, Marathi and other Indian languages) from a short, possibly misheard transcript of someone singing (speech-to-text output, Devanagari, may have errors).
Reply with JSON only: {"title": "<song title in common romanised form>", "film": "<film or album, or null>", "year": <4-digit year or null>, "confidence": <0..1>}.
If you are not reasonably sure, reply {"title": null, "confidence": 0}. Never include lyrics in your reply.`;

export function parseSongGuess(raw: string): SongGuess | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  try {
    const j = JSON.parse(m[0]) as Record<string, unknown>;
    const title = typeof j.title === "string" ? j.title.trim() : "";
    const confidence = typeof j.confidence === "number" ? j.confidence : 0;
    if (!title || title.length > 80 || confidence < MIN_CONFIDENCE) return null;
    const film = typeof j.film === "string" && j.film.trim() && j.film.trim().toLowerCase() !== "null" ? j.film.trim().slice(0, 80) : null;
    const year = typeof j.year === "number" && j.year >= 1930 && j.year <= 2030 ? Math.round(j.year) : null;
    return { title, film, year, confidence: Math.min(1, confidence) };
  } catch {
    return null;
  }
}

async function ask(chat: ChatModel, text: string, timeoutMs: number): Promise<SongGuess | null> {
  try {
    const raw = await chat.complete(
      [
        { role: "system", content: SYSTEM },
        { role: "user", content: `Transcript: ${text}` },
      ],
      { temperature: 0.1, maxTokens: 200, signal: AbortSignal.timeout(timeoutMs) },
    );
    return parseSongGuess(raw);
  } catch {
    return null;
  }
}

/** One model, used as is (kept for benchmarks and single-model setups). */
export async function recognizeSong(chat: ChatModel, heard: string, timeoutMs = 3500): Promise<SongGuess | null> {
  const text = heard.trim().slice(0, 400);
  if (text.split(/\s+/).length < 3) return null; // too little to go on
  const g = await ask(chat, text, timeoutMs);
  return g ? { ...g, source: "single" } : null;
}

/** Romanised titles vary ("Chaar"/"Char", "Hawai"/"Hawaii", "Sajanji"/"Sajan Ji"): compare loosely. */
export const sameTitle = (a: string, b: string) => {
  const n = (s: string) =>
    s.toLowerCase().replace(/[^a-z]/g, "").replace(/ee/g, "i").replace(/oo/g, "u").replace(/w/g, "v").replace(/(.)\1+/g, "$1");
  return n(a) === n(b);
};

/**
 * Ask several careful models in parallel (same wait as one). They tend to say "don't know"
 * rather than guess, so a title from any of them is used, preferring one they agree on.
 * The film/year are shown only when two models agree on the film: films were the unstable part
 * (the same model named different films for the same song on different runs).
 */
export async function recognizeSongPanel(models: ChatModel[], heard: string, timeoutMs = 4500): Promise<SongGuess | null> {
  const text = heard.trim().slice(0, 400);
  if (text.split(/\s+/).length < 3) return null;
  const guesses = (await Promise.all(models.map((m) => ask(m, text, timeoutMs)))).filter((g): g is SongGuess => !!g);
  if (!guesses.length) return null;
  const agreed = guesses.find((g) => guesses.some((o) => o !== g && sameTitle(o.title, g.title)));
  const pick = agreed ?? guesses[0];
  const filmAgreed = guesses.some((o) => o !== pick && sameTitle(o.title, pick.title) && o.film && pick.film && o.film.toLowerCase() === pick.film.toLowerCase());
  return { ...pick, film: filmAgreed ? pick.film : null, year: filmAgreed ? pick.year : null, source: "panel" };
}

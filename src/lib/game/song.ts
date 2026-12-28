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
}

export const MIN_CONFIDENCE = 0.6;

const SYSTEM = `You identify Indian film and popular songs from a short, possibly misheard transcript of someone singing (speech-to-text output, Devanagari, may have errors).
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

export async function recognizeSong(chat: ChatModel, heard: string, timeoutMs = 3500): Promise<SongGuess | null> {
  const text = heard.trim().slice(0, 400);
  if (text.split(/\s+/).length < 3) return null; // too little to go on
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

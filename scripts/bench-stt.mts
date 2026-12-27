/**
 * STT benchmark: does Sarvam STT get the LAST word of a sung (or spoken) line right?
 * What the game actually needs is the ending akshara, so we score that separately.
 *
 * Usage:  SARVAM_API_KEY=... npm run bench:stt -- bench/sung
 * Folder needs manifest.csv:  file,last_word[,note]
 *   e.g.  01.m4a,दीवाना,male slow
 * Audio files sit next to the manifest. Results print as a table and save to results.json.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { basename, extname, join } from "node:path";
import { cleanWord, endKey, endKeys } from "../src/lib/akshara";
import { SarvamSTT } from "../src/lib/providers/sarvam/stt";

const dir = process.argv[2] ?? "bench/sung";
const key = process.env.SARVAM_API_KEY;
if (!key) throw new Error("Set SARVAM_API_KEY (e.g. via .env.local: `node --env-file=.env.local ...`)");

const MIME: Record<string, string> = { ".wav": "audio/wav", ".mp3": "audio/mpeg", ".m4a": "audio/mp4", ".webm": "audio/webm", ".ogg": "audio/ogg", ".opus": "audio/ogg", ".flac": "audio/flac", ".aac": "audio/aac" };
const stt = new SarvamSTT({ apiKey: key, baseUrl: process.env.SARVAM_BASE_URL ?? "https://api.sarvam.ai", model: process.env.STT_MODEL ?? "saaras:v4" });

const rows = readFileSync(join(dir, "manifest.csv"), "utf8").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("file,"));
if (rows.length === 0) {
  console.log(`No clips listed in ${join(dir, "manifest.csv")}. See bench/README.md.`);
  process.exit(0);
}
const results = [];
for (const row of rows) {
  const [file, expected, note = ""] = row.split(",").map((s) => s.trim());
  const bytes = readFileSync(join(dir, file));
  const t0 = Date.now();
  let transcript = "", error = "";
  try {
    ({ text: transcript } = await stt.transcribe(new Blob([bytes], { type: MIME[extname(file).toLowerCase()] ?? "application/octet-stream" }), { languageCode: process.env.GAME_LANGUAGE_CODE ?? "hi-IN" }));
  } catch (e) {
    error = (e as Error).message;
  }
  const ms = Date.now() - t0;
  const words = transcript.split(/\s+/).map(cleanWord).filter(Boolean);
  const heardLast = words.at(-1) ?? "";
  // Only single words and scores are kept: full transcripts of songs are lyrics and must not be saved or committed.
  results.push({
    file: basename(file), note, expected, heardLast, heardWords: words.length, ms, error,
    wordOk: !!expected && heardLast === cleanWord(expected),
    // expected may be a word or just its ending letter; a heard word passes if any accepted key matches.
    aksharaOk: !!expected && !!heardLast && endKeys(heardLast).includes(endKey(expected) ?? ""),
  });
}

if (results.every((r) => !r.expected)) {
  // Suggest mode: manifest has no ground truth yet. Print what was heard so a human can fill in the real last words.
  console.table(results.map(({ file, note, heardLast, heardWords, ms, error }) => ({ file, note, heardLast, heardWords, ms, error })));
  console.log("\nNo last_word values in the manifest yet: fill in what was actually sung, then re-run to score.");
  process.exit(0);
}

const pct = (n: number) => `${((100 * n) / results.length).toFixed(0)}%`;
console.table(results);
const ms = results.map((r) => r.ms).sort((a, b) => a - b);
console.log(`\nN=${results.length}  last-word exact: ${pct(results.filter((r) => r.wordOk).length)}  ending-akshara correct: ${pct(results.filter((r) => r.aksharaOk).length)}  median latency: ${ms[Math.floor(ms.length / 2)]} ms`);
console.log("Decision rule (docs/CONCEPT.md): ending-akshara ≥ 70% → judge sung lines; else fall back to the spoken last word.");
writeFileSync(join(dir, "results.json"), JSON.stringify(results, null, 2));

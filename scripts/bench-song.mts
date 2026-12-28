/**
 * Song-recognition benchmark: which song did the team sing?
 * Uses the same sung clips as bench-stt (bench/sung/manifest.csv); the song name is taken from the
 * `note` column (text before "("). Clips whose note is a file name (song1, WhatsApp…) are unscored.
 * Prints titles and scores only; transcripts (lyrics) are never printed or saved.
 *
 *   npm run bench:song -- bench/sung
 */
import { readFileSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { OpenAICompatChat } from "../src/lib/providers/openai-compat/chat";
import { SarvamSTT } from "../src/lib/providers/sarvam/stt";
import { recognizeSong, recognizeSongPanel } from "../src/lib/game/song";

const dir = process.argv[2] ?? "bench/sung";
const key = process.env.SARVAM_API_KEY;
if (!key) throw new Error("Set SARVAM_API_KEY");
const base = "https://api.sarvam.ai";
const stt = new SarvamSTT({ apiKey: key, baseUrl: base, model: "saaras:v4" });
const chat = (model: string) =>
  new OpenAICompatChat({ name: model, baseUrl: `${base}/v2`, apiKey: key, model, authHeader: "api-subscription-key", reasoningEffort: model.startsWith("sarvam") ? undefined : "low" });

const norm = (s: string) => s.toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim()
  .replace(/aa/g, "a").replace(/ee/g, "i").replace(/oo/g, "u").replace(/w/g, "v").replace(/z/g, "j");
/** Same song if ≥60% of the expected title's words appear in the guess (romanised, loosely normalised). */
const sameSong = (expected: string, guess: string) => {
  const e = norm(expected).split(" ").filter((w) => w.length > 1);
  const g = new Set(norm(guess).split(" "));
  return e.length > 0 && e.filter((w) => g.has(w)).length / e.length >= 0.6;
};

const rows = readFileSync(join(dir, "manifest.csv"), "utf8").split(/\r?\n/).filter((l) => l.trim() && !l.startsWith("file,"));
const clips: { file: string; expected: string | null; heard: string }[] = [];
for (const row of rows) {
  const [file, , note = ""] = row.split(",").map((s) => s.trim());
  const name = note.split("(")[0].trim();
  const expected = /^(song\d|whatsapp)/i.test(name) || !name ? null : name;
  const bytes = readFileSync(join(dir, file));
  const { text } = await stt.transcribe(new Blob([bytes], { type: extname(file) === ".ogg" ? "audio/ogg" : "application/octet-stream" }), { languageCode: "hi-IN" });
  clips.push({ file, expected, heard: text });
}

const strategies: Record<string, () => Promise<(heard: string) => ReturnType<typeof recognizeSong>>> = {
  "glm5.3 only": async () => (h) => recognizeSong(chat("glm5.3"), h, 8000),
  "glm5.3 ∥ deepseek (live setup)": async () => (h) => recognizeSongPanel([chat("glm5.3"), chat("deepseekv4.1-flash-1214")], h, 8000),
};

const summary: Record<string, unknown> = {};
for (const [name, make] of Object.entries(strategies)) {
  const run = await make();
  let right = 0, wrong = 0, unknown = 0;
  const lines: string[] = [];
  for (const c of clips) {
    const t0 = Date.now();
    const g = await run(c.heard);
    const ms = Date.now() - t0;
    const verdict = !c.expected ? "unscored" : !g ? "unknown" : sameSong(c.expected, g.title) ? "RIGHT" : "WRONG";
    if (verdict === "RIGHT") right++;
    else if (verdict === "WRONG") wrong++;
    else if (verdict === "unknown") unknown++;
    lines.push(`  ${c.file}  ${(c.expected ?? "(unlabelled)").padEnd(30)} → ${g ? `${g.title}${g.film ? ` · ${g.film}` : ""} [${g.source}]` : "—"}  ${verdict}  ${ms}ms`);
  }
  console.log(`\n## ${name}: right ${right} · wrong ${wrong} · unknown ${unknown} (of ${clips.filter((c) => c.expected).length} labelled)\n${lines.join("\n")}`);
  summary[name] = { right, wrong, unknown };
}
writeFileSync(join(dir, "song-results.json"), JSON.stringify(summary, null, 2));

/**
 * Live smoke test against Sarvam with your real key, plus Antu's voice audition.
 * Costs a few paise: 4 short TTS lines, 1 STT call, 1 chat call.
 *
 *   npm run smoke
 *
 * Writes bench/voices/<voice>.mp3 (git-ignored). Listen and pick Antu's voice.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { OpenAICompatChat } from "../src/lib/providers/openai-compat/chat";
import { SarvamSTT } from "../src/lib/providers/sarvam/stt";
import { SarvamTTS } from "../src/lib/providers/sarvam/tts";

const key = process.env.SARVAM_API_KEY;
if (!key) {
  console.error("SARVAM_API_KEY is empty. Paste your key into .env.local, then re-run `npm run smoke`.");
  process.exit(1);
}
const base = process.env.SARVAM_BASE_URL ?? "https://api.sarvam.ai";
const lang = process.env.GAME_LANGUAGE_CODE ?? "hi-IN";
const VOICES = ["simran_hi_social_energetic", "ritu_hi_social_lively", "ishita_hi_ads", "aparna_hi_customer"];
const LINE = "नमस्ते दोस्तों! मैं हूँ Antu, आपकी अंताक्षरी होस्ट। तैयार हो? पहला अक्षर है म!";
const MASCULINE = /(रहा|गया|सकता|चुका) हूँ|मैं .{0,12}था\b/;

const results: { step: string; ok: boolean; ms: number; detail: string }[] = [];
async function step(name: string, fn: () => Promise<string>) {
  const t0 = Date.now();
  try {
    results.push({ step: name, ok: true, ms: Date.now() - t0, detail: await fn() });
  } catch (e) {
    results.push({ step: name, ok: false, ms: Date.now() - t0, detail: (e as Error).message.slice(0, 200) });
  }
  results.at(-1)!.ms = Date.now() - t0;
}

mkdirSync("bench/voices", { recursive: true });
let firstAudio: Uint8Array | null = null;

for (const speaker of VOICES) {
  await step(`TTS ${speaker}`, async () => {
    const tts = new SarvamTTS({ apiKey: key, baseUrl: base, model: process.env.TTS_MODEL ?? "bulbul:v4-flash", speaker });
    const { audio } = await tts.synthesize(LINE, { languageCode: lang });
    writeFileSync(`bench/voices/${speaker}.mp3`, audio);
    firstAudio ??= audio;
    return `bench/voices/${speaker}.mp3 (${(audio.length / 1024).toFixed(0)} KB)`;
  });
}

await step("STT round-trip (TTS audio → text)", async () => {
  if (!firstAudio) throw new Error("no TTS audio to transcribe");
  const stt = new SarvamSTT({ apiKey: key, baseUrl: base, model: process.env.STT_MODEL ?? "saaras:v4" });
  const { text } = await stt.transcribe(new Blob([firstAudio], { type: "audio/mpeg" }), { languageCode: lang });
  return `"${text}"`;
});

await step("Chat (Antu persona, feminine Hindi)", async () => {
  const chat = new OpenAICompatChat({
    name: "chat",
    baseUrl: process.env.CHAT_BASE_URL ?? `${base}/v2`,
    apiKey: process.env.CHAT_API_KEY ?? key,
    model: process.env.CHAT_MODEL ?? "sarvam-105b-conversations",
    authHeader: process.env.CHAT_AUTH_HEADER ?? "api-subscription-key",
    reasoningEffort: process.env.CHAT_REASONING_EFFORT || undefined,
  });
  const reply = await chat.complete(
    [
      {
        role: "system",
        content:
          'तुम "Antu" हो, अंताक्षरी की ज़िंदादिल महिला होस्ट। Always use feminine first-person Hindi (मैं सुन रही हूँ), never masculine. Max 20 words, Devanagari, no explanations.',
      },
      { role: "user", content: "Team Jhankaar just sang a song ending with the word 'दीवाना'. The game engine says the next letter is 'न' (use exactly this letter). React and announce it for Team Filmy." },
    ],
    { maxTokens: 600 },
  );
  if (!reply.trim()) throw new Error("empty reply (reasoning may have used all max_tokens; try CHAT_REASONING_EFFORT=low)");
  const warn = [MASCULINE.test(reply) && "⚠ masculine form!", !reply.includes("न") && "⚠ letter न missing!"].filter(Boolean).join(" ");
  return `${warn ? warn + " " : ""}"${reply.trim()}"`;
});

console.log();
for (const r of results) console.log(`${r.ok ? "✅" : "❌"} ${r.step.padEnd(38)} ${String(r.ms).padStart(5)} ms  ${r.detail}`);
console.log("\nListen to bench/voices/*.mp3 and set TTS_SPEAKER in .env.local to your favourite (default: ritu_hi_social_lively).");
process.exit(results.every((r) => r.ok) ? 0 : 1);

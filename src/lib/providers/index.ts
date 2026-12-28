import "server-only";
import { MockChat, MockSTT, MockTTS } from "./mock";
import { OpenAICompatChat } from "./openai-compat/chat";
import { SarvamSTT } from "./sarvam/stt";
import { SarvamTTS } from "./sarvam/tts";
import type { Providers } from "./types";

/**
 * Antu's voice: female Hindi, lively style. Chosen by ear on 2026-12-25 from a
 * 4-voice audition (scripts/smoke.mts). "ritu" is listed in Sarvam's female voice
 * recommendations; the ID is from the bulbul:v4-flash speaker enum. Speaker IDs
 * are model-specific, so this default applies only to bulbul:v4-flash.
 * Runners-up: simran_hi_social_energetic, ishita_hi_ads, aparna_hi_customer.
 */
export const ANTU_VOICE = "ritu_hi_social_lively";

/**
 * Single place that reads env and picks vendors. "auto" = Sarvam if SARVAM_API_KEY
 * is set, else mock. Change keys/vendors in .env only; game code never changes.
 */
export function getProviders(env: NodeJS.ProcessEnv = process.env): Providers {
  const key = env.SARVAM_API_KEY ?? "";
  const base = env.SARVAM_BASE_URL ?? "https://api.sarvam.ai";
  const pick = (v: string | undefined) => (v && v !== "auto" ? v : key ? "sarvam" : "mock");

  const sttName = pick(env.STT_PROVIDER);
  const ttsName = pick(env.TTS_PROVIDER);
  const chatName = env.CHAT_PROVIDER && env.CHAT_PROVIDER !== "auto" ? env.CHAT_PROVIDER : key || env.CHAT_API_KEY ? "openai-compat" : "mock";

  const stt = sttName === "sarvam" ? new SarvamSTT({ apiKey: key, baseUrl: base, model: env.STT_MODEL ?? "saaras:v4" }) : new MockSTT();
  const tts =
    ttsName === "sarvam"
      ? new SarvamTTS({
          apiKey: key,
          baseUrl: base,
          model: env.TTS_MODEL ?? "bulbul:v4-flash",
          speaker: env.TTS_SPEAKER || (env.TTS_MODEL && env.TTS_MODEL !== "bulbul:v4-flash" ? undefined : ANTU_VOICE),
          pace: env.TTS_PACE ? Number(env.TTS_PACE) : undefined,
        })
      : new MockTTS();
  const chat =
    chatName === "openai-compat"
      ? new OpenAICompatChat({
          name: "chat",
          baseUrl: env.CHAT_BASE_URL ?? `${base}/v2`,
          apiKey: env.CHAT_API_KEY ?? key,
          // sarvam-105b reasons by default and can spend all max_tokens thinking (empty reply, ~11 s).
          // The -conversations variant is built for voice agents: no reasoning, ~1-3 s. Measured 2026-12-25.
          model: env.CHAT_MODEL ?? "sarvam-105b-conversations",
          authHeader: env.CHAT_AUTH_HEADER ?? "api-subscription-key",
          reasoningEffort: env.CHAT_REASONING_EFFORT || undefined,
        })
      : new MockChat();

  // Song recognition: a panel of careful models asked in parallel (Sarvam Token Factory).
  // Measured 2026-12-28 on 8 labelled sung clips (scripts/bench-song.mts): glm5.3 + deepseek
  // got 3/8 right with 0 wrong on two runs; glm5.3 alone varied 2-3/8; sarvam-105b (alone or as a
  // checked fallback) named wrong songs/films 5 times. A wrong song card is worse than none.
  const songModels = (env.SONG_MODELS ?? "glm5.3,deepseekv4.1-flash-1214").split(",").map((m) => m.trim()).filter(Boolean);
  const song =
    chatName === "openai-compat"
      ? songModels.map(
          (model) =>
            new OpenAICompatChat({
              name: `song:${model}`,
              baseUrl: env.CHAT_BASE_URL ?? `${base}/v2`,
              apiKey: env.CHAT_API_KEY ?? key,
              model,
              authHeader: env.CHAT_AUTH_HEADER ?? "api-subscription-key",
              reasoningEffort: env.SONG_REASONING_EFFORT ?? "low",
            }),
        )
      : [new MockChat()];

  return { stt, tts, chat, song, names: { stt: sttName, tts: ttsName, chat: chatName, song: chatName === "openai-compat" ? songModels.join("+") : "mock" } };
}

export const LANGUAGE_CODE = process.env.GAME_LANGUAGE_CODE ?? "hi-IN";

import "server-only";
import { MockChat, MockSTT, MockTTS } from "./mock";
import { OpenAICompatChat } from "./openai-compat/chat";
import { SarvamSTT } from "./sarvam/stt";
import { SarvamTTS } from "./sarvam/tts";
import type { Providers } from "./types";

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
          speaker: env.TTS_SPEAKER || undefined,
          pace: env.TTS_PACE ? Number(env.TTS_PACE) : undefined,
        })
      : new MockTTS();
  const chat =
    chatName === "openai-compat"
      ? new OpenAICompatChat({
          name: "chat",
          baseUrl: env.CHAT_BASE_URL ?? `${base}/v2`,
          apiKey: env.CHAT_API_KEY ?? key,
          model: env.CHAT_MODEL ?? "sarvam-105b",
          authHeader: env.CHAT_AUTH_HEADER ?? "api-subscription-key",
          reasoningEffort: env.CHAT_REASONING_EFFORT || undefined,
        })
      : new MockChat();

  return { stt, tts, chat, names: { stt: sttName, tts: ttsName, chat: chatName } };
}

export const LANGUAGE_CODE = process.env.GAME_LANGUAGE_CODE ?? "hi-IN";

/**
 * Provider seam. Game code depends ONLY on these interfaces, never on a vendor.
 * Swapping vendor = new file implementing an interface + an env var. See index.ts.
 */
export interface SpeechToText {
  transcribe(audio: Blob, opts: { languageCode: string }): Promise<{ text: string }>;
}

export interface TextToSpeech {
  synthesize(text: string, opts: { languageCode: string }): Promise<{ audio: Uint8Array; mime: string }>;
}

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}
export interface ChatModel {
  complete(messages: ChatMessage[], opts?: { temperature?: number; maxTokens?: number; signal?: AbortSignal }): Promise<string>;
}

export interface Providers {
  stt: SpeechToText;
  tts: TextToSpeech;
  chat: ChatModel; // Antu's voice: reactions, banter (fast, Hindi-first)
  song: ChatModel[]; // song recognition panel, asked in parallel (accuracy over speed)
  names: { stt: string; tts: string; chat: string; song: string };
}

export class ProviderError extends Error {
  constructor(public provider: string, public status: number, body: string) {
    super(`${provider} failed (${status}): ${body.slice(0, 300)}`);
  }
}

import { ProviderError, type SpeechToText } from "../types";

/**
 * Sarvam's STT rejects MIME parameters: "audio/webm;codecs=opus" → 400, "audio/webm" → 200
 * (same for "audio/mp4;codecs=…"). Browsers' MediaRecorder always adds codecs, so strip them.
 * Measured against the live API on 2026-12-27.
 */
export function cleanAudioType(type: string): string {
  return type.split(";")[0].trim().toLowerCase() || "application/octet-stream";
}

// Verified against docs.sarvam.ai/api-reference/speech-to-text/transcribe (2026-12-25).
export class SarvamSTT implements SpeechToText {
  constructor(private cfg: { apiKey: string; baseUrl: string; model: string }) {}

  async transcribe(audio: Blob, { languageCode }: { languageCode: string }) {
    const name = audio instanceof File && audio.name ? audio.name : "turn.webm";
    const clean = new Blob([audio], { type: cleanAudioType(audio.type) });
    const form = new FormData();
    form.append("file", clean, name);
    form.append("model", this.cfg.model);
    form.append("language_code", languageCode);
    const res = await fetch(`${this.cfg.baseUrl}/speech-to-text`, {
      method: "POST",
      headers: { "api-subscription-key": this.cfg.apiKey },
      body: form,
    });
    if (!res.ok) throw new ProviderError("sarvam-stt", res.status, await res.text());
    const json = (await res.json()) as { transcript?: string };
    return { text: json.transcript ?? "" };
  }
}

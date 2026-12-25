import { ProviderError, type SpeechToText } from "../types";

// Verified against docs.sarvam.ai/api-reference/speech-to-text/transcribe (2026-12-25).
export class SarvamSTT implements SpeechToText {
  constructor(private cfg: { apiKey: string; baseUrl: string; model: string }) {}

  async transcribe(audio: Blob, { languageCode }: { languageCode: string }) {
    const form = new FormData();
    form.append("file", audio, "turn.webm");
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

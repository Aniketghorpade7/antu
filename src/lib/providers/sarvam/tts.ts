import { ProviderError, type TextToSpeech } from "../types";

// Verified against docs.sarvam.ai/api-reference/text-to-speech/convert (2026-12-25).
export class SarvamTTS implements TextToSpeech {
  constructor(private cfg: { apiKey: string; baseUrl: string; model: string; speaker?: string; pace?: number }) {}

  async synthesize(text: string, { languageCode }: { languageCode: string }) {
    const res = await fetch(`${this.cfg.baseUrl}/text-to-speech`, {
      method: "POST",
      headers: { "api-subscription-key": this.cfg.apiKey, "content-type": "application/json" },
      body: JSON.stringify({
        text,
        language_code: languageCode,
        model: this.cfg.model,
        // Speaker IDs are model-specific; omit to use the model default rather than guess.
        ...(this.cfg.speaker ? { speaker: this.cfg.speaker } : {}),
        ...(this.cfg.pace ? { pace: this.cfg.pace } : {}),
        output_audio_codec: "mp3", // smaller than default wav, plays everywhere
      }),
    });
    if (!res.ok) throw new ProviderError("sarvam-tts", res.status, await res.text());
    const json = (await res.json()) as { audios?: string[] };
    if (!json.audios?.[0]) throw new ProviderError("sarvam-tts", 502, "no audio in response");
    return { audio: Uint8Array.from(Buffer.from(json.audios[0], "base64")), mime: "audio/mpeg" };
  }
}

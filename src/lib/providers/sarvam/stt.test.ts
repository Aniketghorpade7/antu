import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanAudioType, SarvamSTT } from "./stt";

describe("cleanAudioType", () => {
  it("strips codec parameters that Sarvam rejects", () => {
    expect(cleanAudioType("audio/webm;codecs=opus")).toBe("audio/webm"); // Chrome, Brave, Firefox
    expect(cleanAudioType("audio/mp4;codecs=mp4a.40.2")).toBe("audio/mp4"); // iPhone Safari
    expect(cleanAudioType("Audio/OGG; codecs=opus")).toBe("audio/ogg");
  });
  it("keeps plain types and falls back for empty ones", () => {
    expect(cleanAudioType("audio/wav")).toBe("audio/wav");
    expect(cleanAudioType("")).toBe("application/octet-stream");
  });
});

describe("SarvamSTT.transcribe", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("sends the cleaned type and keeps the original file name", async () => {
    let sent: File | null = null;
    vi.stubGlobal("fetch", async (_url: string, init: RequestInit) => {
      sent = (init.body as FormData).get("file") as File;
      return new Response(JSON.stringify({ transcript: "जाने कहाँ दीवाना" }), { status: 200 });
    });
    const stt = new SarvamSTT({ apiKey: "k", baseUrl: "https://example.test", model: "saaras:v4" });
    const audio = new File([new Uint8Array([1, 2, 3])], "line.webm", { type: "audio/webm;codecs=opus" });
    const { text } = await stt.transcribe(audio, { languageCode: "hi-IN" });
    expect(text).toBe("जाने कहाँ दीवाना");
    expect(sent!.type).toBe("audio/webm");
    expect(sent!.name).toBe("line.webm");
  });
});

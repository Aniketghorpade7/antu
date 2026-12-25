import type { ChatModel, SpeechToText, TextToSpeech } from "../types";

/** Offline stand-ins: let the whole loop run (and be tested) with zero credits. */
export class MockSTT implements SpeechToText {
  async transcribe() {
    return { text: "" }; // UI falls back to the editable "heard" box
  }
}

export class MockTTS implements TextToSpeech {
  async synthesize() {
    // 0.1 s of silence as WAV so the client audio path is still exercised.
    const sr = 8000, n = 800, buf = new ArrayBuffer(44 + n * 2), v = new DataView(buf);
    const w = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
    w(0, "RIFF"); v.setUint32(4, 36 + n * 2, true); w(8, "WAVE"); w(12, "fmt ");
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
    v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
    w(36, "data"); v.setUint32(40, n * 2, true);
    return { audio: new Uint8Array(buf), mime: "audio/wav" };
  }
}

export class MockChat implements ChatModel {
  async complete() {
    return ""; // opponent falls back to a random legal candidate + canned line
  }
}

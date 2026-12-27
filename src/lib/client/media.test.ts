import { describe, expect, it } from "vitest";
import { micErrorMessage, recordingName } from "./media";

describe("micErrorMessage", () => {
  it("explains a blocked permission with how to fix it", () => {
    expect(micErrorMessage({ name: "NotAllowedError" })).toMatch(/blocked.*Allow/);
  });
  it("covers missing and busy microphones", () => {
    expect(micErrorMessage({ name: "NotFoundError" })).toMatch(/No microphone/);
    expect(micErrorMessage({ name: "NotReadableError" })).toMatch(/busy/);
  });
  it("falls back to the raw name", () => {
    expect(micErrorMessage({ name: "WeirdError" })).toContain("WeirdError");
  });
});

describe("recordingName", () => {
  it("matches the extension to what the browser recorded", () => {
    expect(recordingName("audio/mp4")).toBe("line.m4a"); // iPhone Safari
    expect(recordingName("audio/webm;codecs=opus")).toBe("line.webm"); // Chrome, Firefox
    expect(recordingName("audio/ogg;codecs=opus")).toBe("line.ogg");
  });
});

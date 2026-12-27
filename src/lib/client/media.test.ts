import { describe, expect, it } from "vitest";
import { isInAppBrowser, micErrorMessage, recordingName } from "./media";

describe("micErrorMessage", () => {
  it("site blocked earlier → site settings", () => {
    expect(micErrorMessage({ name: "NotAllowedError" }, { permission: "denied" })).toMatch(/blocked for this site earlier/);
  });
  it("refused without a prompt → Android app permission", () => {
    expect(micErrorMessage({ name: "NotAllowedError" }, { permission: "prompt" })).toMatch(/Settings → Apps → Chrome/);
  });
  it("in-app browser → open in Chrome/Safari, whatever the error", () => {
    expect(micErrorMessage({ name: "NotAllowedError" }, { inApp: true })).toMatch(/Open in Chrome/);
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

describe("isInAppBrowser", () => {
  it("spots Android WebViews and social apps", () => {
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/AP2A; wv) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (iPhone) Mobile/15E148 Instagram 300.0")).toBe(true);
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14) [LinkedInApp]/9.30")).toBe(true);
  });
  it("leaves real Chrome and Safari alone", () => {
    expect(isInAppBrowser("Mozilla/5.0 (Linux; Android 14; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36")).toBe(false);
    expect(isInAppBrowser("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1")).toBe(false);
  });
});

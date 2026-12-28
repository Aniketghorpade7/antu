import { describe, expect, it } from "vitest";
import { CUES, tickDue } from "./sounds";

describe("sound cues", () => {
  it("every cue is short and quiet enough not to drown Antu or the singers", () => {
    for (const [name, notes] of Object.entries(CUES)) {
      const end = Math.max(...notes.map((n) => n.at + n.dur));
      expect(end, name).toBeLessThanOrEqual(1.6);
      for (const n of notes) expect(n.gain, name).toBeLessThanOrEqual(0.25);
    }
  });
  it("ticks once per second in the last 3 seconds before a team starts", () => {
    expect(tickDue(4.0, 3.9)).toBe(false);
    expect(tickDue(3.05, 2.95)).toBe(true);
    expect(tickDue(2.95, 2.85)).toBe(false);
    expect(tickDue(2.05, 1.95)).toBe(true);
    expect(tickDue(1.05, 0.95)).toBe(true);
    expect(tickDue(0.05, 0)).toBe(false); // time's up: the miss cue follows instead
  });
});

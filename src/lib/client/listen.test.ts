import { describe, expect, it } from "vitest";
import { DEFAULT_VAD, VadState, type VadEvent } from "./listen";

/** Drive the VAD with a level profile: [durationMs, level] segments at 50 ms steps. */
function run(profile: Array<[number, number]>, cfg = DEFAULT_VAD) {
  const vad = new VadState(cfg);
  const events: Array<[number, VadEvent]> = [];
  let t = 0;
  for (const [dur, level] of profile)
    for (let e = 0; e < dur; e += 50, t += 50) {
      const ev = vad.push(t, level);
      if (ev !== "none") events.push([t, ev]);
      if (ev.startsWith("stop")) return events;
    }
  return events;
}

describe("VadState", () => {
  it("detects singing and stops ~1.6 s after it ends", () => {
    const ev = run([[400, 0.005], [3000, 0.12], [3000, 0.005]]);
    expect(ev[0][1]).toBe("started");
    expect(ev[1][1]).toBe("stop-silence");
    expect(ev[1][0]).toBeGreaterThanOrEqual(3400 + 1600);
    expect(ev[1][0]).toBeLessThan(3400 + 1600 + 200);
  });

  it("tolerates a short breath mid-song", () => {
    const ev = run([[400, 0.005], [2000, 0.12], [800, 0.005], [2000, 0.12], [3000, 0.005]]);
    expect(ev.map((e) => e[1])).toEqual(["started", "stop-silence"]);
    expect(ev[1][0]).toBeGreaterThan(5200); // did not stop during the 800 ms breath
  });

  it("ignores a short click or cough", () => {
    const ev = run([[400, 0.005], [100, 0.2], [11000, 0.005]]);
    expect(ev.map((e) => e[1])).toEqual(["stop-no-start"]);
  });

  it("gives up if nobody sings within 10 s", () => {
    const ev = run([[12000, 0.005]]);
    expect(ev).toEqual([[10000, "stop-no-start"]]);
  });

  it("caps singing at 20 s", () => {
    const ev = run([[400, 0.005], [25000, 0.12]]);
    expect(ev[1][1]).toBe("stop-max");
  });

  it("raises the gate in a noisy room so background noise is not 'singing'", () => {
    const ev = run([[400, 0.05], [3000, 0.06], [9000, 0.05]]); // noisy floor, no real singing
    expect(ev.map((e) => e[1])).toEqual(["stop-no-start"]);
  });
});

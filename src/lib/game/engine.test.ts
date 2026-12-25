import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { Dictionary } from "./dictionary";
import { applyMove, candidates, judge, newGame, requiredKey, targetDifficulty, thinkingDelayMs } from "./engine";

const dict = Dictionary.fromText(readFileSync(join(__dirname, "../../../data/hi/seed-words.txt"), "utf8"));

describe("seed dictionary", () => {
  it("loads and indexes the seed list", () => {
    expect(dict.size).toBeGreaterThan(80);
    expect(dict.has("कमल")).toBe(true);
    expect(dict.has("ज़मीन")).toBe(true);
    expect(dict.has("जमीन")).toBe(true); // nukta-insensitive
  });
});

describe("judge / applyMove", () => {
  it("accepts any dictionary word first, then enforces the akshara chain", () => {
    let s = newGame();
    ({ state: s } = applyMove(s, "कमला", Dictionary.fromText("कमला\t1\nलड्डू\t1\nमटर\t1")));
    expect(requiredKey(s)).toBe("ल");
    expect(s.turn).toBe("opponent");
  });

  it("flags wrong start, repeat, unknown word and timeout", () => {
    let s = newGame();
    ({ state: s } = applyMove(s, "कमल", dict)); // player
    ({ state: s } = applyMove(s, "लड्डू", dict)); // opponent
    expect(judge(s, "मटर", dict)).toBe("wrong-start");
    expect(judge(s, "डमरू", dict)).toBe("not-in-dictionary"); // chains (ड) but not in seed list
    expect(judge(s, null, dict)).toBe("timeout");
    expect(judge(s, "   ", dict)).toBe("timeout");
    ({ state: s } = applyMove(s, "डमरू", dict)); // invalid → player loses a life, key stays ड
    expect(s.lives.player).toBe(2);
    expect(requiredKey(s)).toBe("ड");
  });

  it("detects repeats", () => {
    const d = Dictionary.fromText("कमल\t1\nलहर\t1\nरस\t1\nसपना\t1\nनाक\t1");
    let s = newGame();
    for (const w of ["कमल", "लहर", "रस", "सपना", "नाक"]) {
      const r = applyMove(s, w, d);
      expect(r.verdict).toBe("ok");
      s = r.state;
    }
    expect(judge(s, "कमल", d)).toBe("repeat");
  });

  it("ends the game when lives run out", () => {
    let s = newGame(1);
    const r = applyMove(s, null, dict);
    expect(r.state.over).toBe(true);
    expect(r.state.winner).toBe("opponent");
    expect(() => applyMove(r.state, "कमल", dict)).toThrow();
  });

  it("does not mutate the input state", () => {
    const s = newGame();
    applyMove(s, "कमल", dict);
    expect(s.history).toHaveLength(0);
  });
});

describe("opponent helpers", () => {
  it("candidates are legal, unused and follow the key", () => {
    let s = newGame();
    ({ state: s } = applyMove(s, "कमल", dict));
    const c = candidates(s, dict);
    expect(c.length).toBeGreaterThan(0);
    for (const e of c) expect(judge(s, e.word, dict)).toBe("ok");
  });

  it("candidates for the first move are non-empty", () => {
    expect(candidates(newGame(), dict).length).toBeGreaterThan(0);
  });

  it("adaptive difficulty follows the life lead", () => {
    const s = newGame();
    expect(targetDifficulty(s)).toBe(2);
    expect(targetDifficulty({ ...s, lives: { player: 3, opponent: 1 } })).toBe(3);
    expect(targetDifficulty({ ...s, lives: { player: 1, opponent: 3 } })).toBe(1);
  });

  it("thinking delay grows with difficulty", () => {
    expect(thinkingDelayMs(1, () => 0)).toBeLessThan(thinkingDelayMs(3, () => 0));
  });
});

import { describe, expect, it } from "vitest";
import { announceTurn, finale, letterText, overruleLine, unsureLine, verdictLine, welcome } from "./antuLines";
import type { SongVerdict } from "./team";

const teams = [{ name: "Jhankaar", score: 2 }, { name: "Filmy", score: 1 }];
// Note: JS \b does not work on Devanagari, so word edges are explicit (letters/matras, but not the danda ।).
const MASCULINE_FIRST_PERSON = /(मैं|मैंने)[^।!?]*(?<![\u0900-\u0963\u0966-\u097F])(रहा|गया|सकता|चुका|पाया)(?![\u0900-\u0963\u0966-\u097F])/;

function allLines(): string[] {
  const verdicts: SongVerdict[] = ["ok", "wrong-start", "repeat", "timeout", "no-line"];
  const lines = [welcome(teams), finale([teams[0]]), finale(teams), overruleLine(true), overruleLine(false)];
  for (let i = 0; i < 3; i++) {
    const rng = () => i / 3;
    lines.push(announceTurn("Filmy", ["म"], rng));
    for (const v of verdicts) lines.push(verdictLine(v, "Filmy", ["ए", "य"], rng));
    lines.push(verdictLine("ok", "Filmy", ["न"], rng, "Mere Sapno Ki Rani"));
    lines.push(unsureLine("Filmy"));
  }
  return lines;
}

describe("Antu's lines", () => {
  it("never use masculine first-person verbs", () => {
    for (const l of allLines()) expect(l, l).not.toMatch(MASCULINE_FIRST_PERSON);
  });
  it("the guard itself catches masculine forms (it once silently matched nothing)", () => {
    expect("मैं सोच रहा हूँ").toMatch(MASCULINE_FIRST_PERSON);
    expect("मैं ठीक से सुन नहीं पाया।").toMatch(MASCULINE_FIRST_PERSON);
    expect("मैं ठीक से सुन नहीं पाई।").not.toMatch(MASCULINE_FIRST_PERSON);
  });
  it("use feminine forms where Antu speaks of herself", () => {
    expect(verdictLine("no-line", "A", ["म"])).toContain("पाई");
  });
  it("announce every allowed letter", () => {
    expect(letterText(["ए", "य"])).toBe("'ए' या 'य'");
    expect(announceTurn("Filmy", ["ए", "य"], () => 0)).toContain("'ए' या 'य'");
  });
  it("stay short enough for snappy TTS (< 160 chars)", () => {
    for (const l of allLines()) expect(l.length, l).toBeLessThan(160);
  });
});

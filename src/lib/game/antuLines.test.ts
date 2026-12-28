import { describe, expect, it } from "vitest";
import { announceTurn, finale, letterText, overruleLine, unsureLine, verdictFacts, verdictLine, welcome } from "./antuLines";
import type { SongVerdict } from "./team";
import { MASCULINE_FIRST_PERSON } from "./voice";

const teams = [{ name: "Jhankaar", score: 2 }, { name: "Filmy", score: 1 }];

function allLines(): string[] {
  const verdicts: SongVerdict[] = ["ok", "wrong-start", "repeat", "timeout", "no-line"];
  const lines = [welcome(teams), finale([teams[0]]), finale(teams), overruleLine(true), overruleLine(false)];
  for (let i = 0; i < 3; i++) {
    const rng = () => i / 3;
    lines.push(announceTurn("Filmy", ["म"], rng));
    for (const v of verdicts) lines.push(verdictLine(v, "Filmy", ["ए", "य"], rng), verdictFacts(v, "Filmy", ["ए", "य"]));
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
  it("verdict facts state the outcome plainly (used after an LLM reaction)", () => {
    expect(verdictFacts("ok", "Filmy", ["न"])).toBe("पॉइंट Filmy का। अगला अक्षर 'न'।");
    expect(verdictFacts("wrong-start", "Filmy", ["म"])).toContain("'म' से शुरू नहीं");
    expect(verdictFacts("repeat", "Filmy", [])).toContain("दोहराया");
    for (const v of ["timeout", "no-line", "wrong-start", "repeat"] as const) expect(verdictFacts(v, "A", ["म"])).toContain("पॉइंट नहीं");
  });
  it("announce every allowed letter", () => {
    expect(letterText(["ए", "य"])).toBe("'ए' या 'य'");
    expect(announceTurn("Filmy", ["ए", "य"], () => 0)).toContain("'ए' या 'य'");
  });
  it("stay short enough for snappy TTS (< 160 chars)", () => {
    for (const l of allLines()) expect(l.length, l).toBeLessThan(160);
  });
});

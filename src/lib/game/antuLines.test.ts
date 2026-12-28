import { describe, expect, it } from "vitest";
import { announceTurn, finale, letterText, overruleLine, unsureLine, verdictFacts, verdictLine, welcome } from "./antuLines";
import type { SongVerdict } from "./team";
import { MASCULINE_FIRST_PERSON, MASCULINE_FIRST_PERSON_MR, wrongLanguage } from "./voice";
import { linesFor } from "./antuLines";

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

describe("Antu's Marathi lines", () => {
  const mr = linesFor("mr");
  const all = () => {
    const verdicts: SongVerdict[] = ["ok", "wrong-start", "repeat", "timeout", "no-line"];
    const out = [mr.welcome(teams), mr.finale([teams[0]]), mr.finale(teams), mr.overruleLine(true), mr.overruleLine(false), mr.nextLetter(["म"])];
    for (let i = 0; i < 3; i++) {
      const rng = () => i / 3;
      out.push(mr.announceTurn("Filmy", ["म"], rng), mr.unsureLine("Filmy"), mr.verdictLine("ok", "Filmy", ["न"], rng, "Zingaat"));
      for (const v of verdicts) out.push(mr.verdictLine(v, "Filmy", ["ए", "य"], rng), mr.verdictFacts(v, "Filmy", ["ए", "य"]));
    }
    return out;
  };
  it("are feminine where Antu speaks of herself", () => {
    for (const l of all()) expect(l, l).not.toMatch(MASCULINE_FIRST_PERSON_MR);
    expect(mr.verdictLine("no-line", "A", ["म"])).toContain("शकले");
  });
  it("are Marathi, not Hindi (and the Hindi lines are not Marathi)", () => {
    for (const l of all()) expect(wrongLanguage(l, "mr"), l).toBe(false);
    for (const l of allLines()) expect(wrongLanguage(l, "hi"), l).toBe(false);
  });
  it("announce every allowed letter, and the facts are plain", () => {
    expect(mr.letterText(["ए", "य"])).toBe("'ए' किंवा 'य'");
    expect(mr.verdictFacts("ok", "Filmy", ["न"])).toBe("गुण Filmy यांना. पुढचं अक्षर 'न'.");
    for (const v of ["timeout", "no-line", "wrong-start", "repeat"] as const) expect(mr.verdictFacts(v, "A", ["म"])).toContain("गुण नाही");
  });
  it("stay short enough for snappy TTS", () => {
    for (const l of all()) expect(l.length, l).toBeLessThan(160);
  });
  it("Hindi is still the default set", () => {
    expect(linesFor("hi").verdictFacts("ok", "Filmy", ["न"])).toBe(verdictFacts("ok", "Filmy", ["न"]));
  });
});

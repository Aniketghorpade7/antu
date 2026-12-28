import { describe, expect, it } from "vitest";
import { LANGS, parseLang } from "./language";
import { MASCULINE_FIRST_PERSON_MR, wrongLanguage } from "./voice";

describe("language", () => {
  it("parses only known languages, defaulting to Hindi", () => {
    expect(parseLang("mr")).toBe("mr");
    expect(parseLang("hi")).toBe("hi");
    expect(parseLang("xx")).toBe("hi");
    expect(parseLang(undefined)).toBe("hi");
    expect(LANGS.mr.code).toBe("mr-IN");
  });
  it("spots a line in the wrong language (Hindi in a Marathi game and vice versa)", () => {
    expect(wrongLanguage("वाह, क्या गाना है!", "mr")).toBe(true);
    expect(wrongLanguage("वा, काय गाणं आहे!", "mr")).toBe(false);
    expect(wrongLanguage("वा, काय गाणं आहे!", "hi")).toBe(true);
    expect(wrongLanguage("वाह, क्या गाना है!", "hi")).toBe(false);
  });
  it("Marathi masculine first person is caught (Antu says शकले, not शकलो)", () => {
    expect("मी नीट ऐकू शकलो नाही.").toMatch(MASCULINE_FIRST_PERSON_MR);
    expect("मी नीट ऐकू शकले नाही.").not.toMatch(MASCULINE_FIRST_PERSON_MR);
    expect("मी खूप खूश झालो!").toMatch(MASCULINE_FIRST_PERSON_MR);
  });
});

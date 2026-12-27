import { describe, expect, it } from "vitest";
import { chains, cleanWord, endKey, endKeys, segmentAksharas, startKeys } from "./akshara";

describe("cleanWord", () => {
  it("strips punctuation, spaces, Latin and danda that STT may add", () => {
    expect(cleanWord(" कमल। ")).toBe("कमल");
    expect(cleanWord("कमल.")).toBe("कमल");
  });
  it("removes nukta so STT spelling variants match (ज़ → ज, ड़ → ड)", () => {
    expect(cleanWord("ज़मीन")).toBe("जमीन");
    expect(cleanWord("ज़" + "मीन")).toBe("जमीन"); // precomposed ज़
    expect(cleanWord("पेड़")).toBe("पेड");
  });
  it("strips zero-width joiners", () => {
    expect(cleanWord("क‍्ष")).toBe("क्ष");
  });
});

describe("segmentAksharas", () => {
  const cases: Array<[string, string[]]> = [
    ["कमल", ["क", "म", "ल"]],
    ["कमला", ["क", "म", "ला"]],
    ["क्षत्रिय", ["क्ष", "त्रि", "य"]],
    ["विद्या", ["वि", "द्या"]],
    ["धर्म", ["ध", "र्म"]],
    ["आम", ["आ", "म"]],
    ["सिंह", ["सिं", "ह"]],
    ["आँख", ["आँ", "ख"]],
    ["जगत्", ["ज", "ग", "त्"]], // word-final halant
    ["दुःख", ["दुः", "ख"]],
    ["स्त्री", ["स्त्री"]], // triple conjunct
    ["नाई", ["ना", "ई"]],
  ];
  it.each(cases)("%s → %j", (word, expected) => {
    expect(segmentAksharas(word)).toEqual(expected);
  });
  it("returns [] for empty / non-Devanagari input", () => {
    expect(segmentAksharas("")).toEqual([]);
    expect(segmentAksharas("hello")).toEqual([]);
  });
});

describe("endKey: what the next word must start with", () => {
  const cases: Array<[string, string]> = [
    ["कमल", "ल"],
    ["कमला", "ल"], // vowel sign ignored: the classic bug
    ["रोटी", "ट"],
    ["सिंह", "ह"],
    ["विद्या", "य"], // ordinary conjunct → last consonant (vid|yaa)
    ["धर्म", "म"],
    ["जगत्", "त"],
    ["पत्र", "त्र"], // alphabet conjuncts are letters in their own right
    ["रक्षा", "क्ष"],
    ["विज्ञ", "ज्ञ"],
    ["नाई", "इ"], // independent vowel, long/short normalised
    ["बालू", "ल"],
    ["जमीं", "म"],
  ];
  it.each(cases)("%s → %s", (word, key) => {
    expect(endKey(word)).toBe(key);
  });
  it("returns null for junk", () => {
    expect(endKey("")).toBeNull();
    expect(endKey("abc")).toBeNull();
  });
});

describe("startKeys: which end-keys a word can satisfy", () => {
  it("plain consonant start", () => {
    expect(startKeys("लड्डू")).toEqual(["ल"]);
  });
  it("conjunct start offers the conjunct letter and its first consonant", () => {
    expect(startKeys("त्रिशूल")).toEqual(["त्र", "त"]);
    expect(startKeys("स्कूल")).toEqual(["स"]);
    expect(startKeys("क्षमा")).toEqual(["क्ष", "क"]);
  });
  it("vowel start is normalised", () => {
    expect(startKeys("ईमान")).toEqual(["इ"]);
    expect(startKeys("इमली")).toEqual(["इ"]);
  });
});

describe("endKeys: sung vowel endings also accept य (2026-12-26 benchmark finding)", () => {
  it.each([
    ["जाए", ["ए", "य"]], // sung "jaa-ye"
    ["आए", ["ए", "य"]],
    ["हवाई", ["इ", "य"]], // sung "hawaa-yi"
    ["नाई", ["इ", "य"]],
    ["गए", ["ए", "य"]],
  ] as const)("%s → %j", (word, keys) => {
    expect(endKeys(word)).toEqual(keys);
  });
  it("leaves every other ending as a single key", () => {
    expect(endKeys("कमला")).toEqual(["ल"]);
    expect(endKeys("पत्र")).toEqual(["त्र"]);
    expect(endKeys("जाओ")).toEqual(["ओ"]); // no glide rule for ओ (no evidence yet)
    expect(endKeys("ए")).toEqual(["ए"]); // a lone vowel has nothing to glide from
    expect(endKeys("")).toEqual([]);
  });
  it("endKey stays the primary (spelled) key", () => {
    expect(endKey("जाए")).toBe("ए");
  });
});

describe("chains(prev, next)", () => {
  it.each([
    ["जाए", "याद", true], // य accepted
    ["जाए", "एक", true], // vowel still accepted
    ["हवाई", "यमुना", true],
    ["हवाई", "इमली", true],
    ["कमला", "यमुना", false], // no glide after a consonant ending
  ] as const)("glide: %s → %s = %s", (a, b, ok) => {
    expect(chains(a, b)).toBe(ok);
  });

  it.each([
    ["कमला", "लड्डू", true],
    ["कमल", "लोटा", true],
    ["कमल", "मटर", false],
    ["पत्र", "त्रिशूल", true],
    ["पत्र", "रथ", false],
    ["पत्र", "तारा", false],
    ["रक्षा", "क्षमा", true],
    ["नाई", "ईमान", true],
    ["नाई", "इमली", true],
    ["ज़मीन", "नमक", true],
    ["पेड़", "डमरू", true],
  ] as const)("%s → %s = %s", (a, b, ok) => {
    expect(chains(a, b)).toBe(ok);
  });
});

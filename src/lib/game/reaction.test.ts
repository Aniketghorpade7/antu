import { describe, expect, it } from "vitest";
import type { ChatModel } from "../providers/types";
import { cleanReaction, generateReaction, reactionPrompt, type ReactionContext } from "./reaction";

const ctx: ReactionContext = { verdict: "ok", team: "Filmy", songTitle: "Hawa Hawai", scores: [{ name: "Filmy", score: 2 }, { name: "Jhankaar", score: 1 }], round: 2, rounds: 5, recent: [] };

describe("cleanReaction (an LLM line must pass every check, or the fixed line is used)", () => {
  it("keeps a short Hindi reaction, trimming quotes and extra lines", () => {
    expect(cleanReaction('"वाह, क्या सुर लगाया!"\nExplanation: ...')).toBe("वाह, क्या सुर लगाया!");
  });
  it("rejects masculine first person (Antu is a woman)", () => {
    expect(cleanReaction("मैं तो झूम गया!")).toBeNull();
    expect(cleanReaction("मैं तो झूम गई!")).toBe("मैं तो झूम गई!");
  });
  it("rejects lines that state facts the rules own (letters, points, numbers)", () => {
    expect(cleanReaction("अगला अक्षर म है!")).toBeNull();
    expect(cleanReaction("आपको 2 पॉइंट!")).toBeNull();
    expect(cleanReaction("एक पॉइंट और!")).toBeNull();
    expect(cleanReaction("अब 'म' से गाइए")).toBeNull();
  });
  it("rejects claims that Antu plays, and any talk of whose turn it is", () => {
    expect(cleanReaction("अब मेरी बारी!")).toBeNull();
    expect(cleanReaction("अगली बार तुम्हारी बारी है!")).toBeNull();
    expect(cleanReaction("अब मैं गाऊँगी!")).toBeNull();
  });
  it("rejects lines that assume who is in a team (gender, age, relation)", () => {
    expect(cleanReaction("अरे प्यारी बहनें, कोई बात नहीं!")).toBeNull();
    expect(cleanReaction("वाह भैया, क्या गाया!")).toBeNull();
  });
  it("never lets Antu claim she sang, and never addresses a team as women", () => {
    expect(cleanReaction("ये गाना तो पहले ही गा चुकी हूँ!")).toBeNull();
    expect(cleanReaction("कोई बात नहीं, आप फिर से कोशिश करेंगी!")).toBeNull();
    expect(cleanReaction("आप बस ऐसे ही मुस्कुराती रहिए!")).toBeNull();
    expect(cleanReaction("कोई बात नहीं, आप लोग फिर से कोशिश करेंगे!")).toBe("कोई बात नहीं, आप लोग फिर से कोशिश करेंगे!");
    expect(cleanReaction("आपका गाना सुनकर मैं बहुत खुश हुई!")).toBe("आपका गाना सुनकर मैं बहुत खुश हुई!");
  });
  it("allows the team name and song title in Latin letters", () => {
    const l = "वाह Team Jhankaar, Mere Sapno Ki Rani कमाल!";
    expect(cleanReaction(l)).toBeNull();
    expect(cleanReaction(l, ["Jhankaar", "Mere Sapno Ki Rani"])).toBe(l);
  });
  it("rejects English, empty and over-long replies", () => {
    expect(cleanReaction("Great job team, amazing singing!")).toBeNull();
    expect(cleanReaction("")).toBeNull();
    expect(cleanReaction("वाह ".repeat(40))).toBeNull();
  });
});

describe("reactionPrompt", () => {
  it("never includes what was sung (no lyrics go to or come from the model)", () => {
    const p = JSON.stringify(reactionPrompt(ctx));
    expect(p).toContain("Hawa Hawai");
    expect(p).toContain("Filmy");
    expect(p).not.toMatch(/transcript/i);
  });
  it("asks to avoid recently used lines", () => {
    expect(JSON.stringify(reactionPrompt({ ...ctx, recent: ["वाह वाह!"] }))).toContain("वाह वाह!");
  });
});

describe("generateReaction", () => {
  const fixed = (reply: string): ChatModel => ({ complete: async () => reply });
  it("returns a clean line", async () => {
    expect(await generateReaction(fixed("क्या धमाकेदार गाना चुना!"), ctx)).toBe("क्या धमाकेदार गाना चुना!");
  });
  it("returns null on a bad line, an error or a timeout", async () => {
    expect(await generateReaction(fixed("मेरी बारी!"), ctx)).toBeNull();
    expect(await generateReaction({ complete: async () => { throw new Error("x"); } }, ctx)).toBeNull();
    const slow: ChatModel = { complete: (_m, o) => new Promise((_, rej) => o?.signal?.addEventListener("abort", () => rej(new Error("aborted")))) };
    expect(await generateReaction(slow, ctx, 50)).toBeNull();
  });
});

describe("Marathi reactions", () => {
  const mrCtx: ReactionContext = { ...ctx, lang: "mr", songTitle: "Zingaat" };
  it("the prompt asks for Marathi", () => {
    expect(JSON.stringify(reactionPrompt(mrCtx))).toContain("मराठी");
  });
  it("keeps a Marathi line, drops a Hindi one", () => {
    expect(cleanReaction("वा, टीम Filmy, काय जबरदस्त गाणं गायलंत!", ["Filmy"], "mr")).toBe("वा, टीम Filmy, काय जबरदस्त गाणं गायलंत!");
    expect(cleanReaction("वाह टीम Filmy, क्या गज़ब गाया है!", ["Filmy"], "mr")).toBeNull();
  });
  it("applies the same rules in Marathi: feminine, no points, no turns, no assumptions", () => {
    expect(cleanReaction("मी तर खूप खूश झालो!", [], "mr")).toBeNull();
    expect(cleanReaction("मी तर खूप खूश झाले!", [], "mr")).toBe("मी तर खूप खूश झाले!");
    expect(cleanReaction("तुम्हाला एक गुण मिळाला!", [], "mr")).toBeNull();
    expect(cleanReaction("आता पुढची पाळी तुमची!", [], "mr")).toBeNull();
    expect(cleanReaction("वा ताई, काय गायलंत!", [], "mr")).toBeNull();
    expect(cleanReaction("हे गाणं मी पण गायलं आहे!", [], "mr")).toBeNull();
  });
});

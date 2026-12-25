import { describe, expect, it } from "vitest";
import type { ChatModel } from "../providers/types";
import { Dictionary } from "./dictionary";
import { applyMove, newGame } from "./engine";
import { opponentMove, parseReply } from "./opponent";

const dict = Dictionary.fromText("कमल\t1\nलड्डू\t1\nलोटा\t2\nलहर\t3\nदर्पण\t2");
const fixed = (reply: string): ChatModel => ({ complete: async () => reply });
const failing: ChatModel = { complete: async () => { throw new Error("boom"); } };

describe("parseReply", () => {
  const opts = dict.startingWith("ल");
  it("accepts JSON wrapped in prose / fences", () => {
    expect(parseReply('sure!\n```json\n{"word":"लोटा","line":"ये लो लोटा!"}\n```', opts)).toEqual({ word: "लोटा", line: "ये लो लोटा!" });
  });
  it("rejects a word not in the candidate list (LLM hallucination guard)", () => {
    expect(parseReply('{"word":"लालटेनवाला","line":"x"}', opts)).toBeNull();
  });
  it("appends the word if the line forgot to say it", () => {
    expect(parseReply('{"word":"लहर","line":"बढ़िया!"}', opts)?.line).toBe("बढ़िया! लहर!");
  });
});

describe("opponentMove", () => {
  const afterKamal = applyMove(newGame(), "कमल", dict).state;

  it("uses the LLM's legal pick", async () => {
    const t = await opponentMove(afterKamal, "ok", dict, fixed('{"word":"लोटा","line":"लोटा!"}'));
    expect(t).toMatchObject({ word: "लोटा", source: "llm" });
  });

  it("falls back to a legal word when the LLM errors or returns junk", async () => {
    for (const chat of [failing, fixed("no json here")]) {
      const t = await opponentMove(afterKamal, "ok", dict, chat, () => 0);
      expect(t.source).toBe("fallback");
      expect(["लड्डू", "लोटा", "लहर"]).toContain(t.word);
    }
  });

  it("blanks on a genuine dead end (no word starts with ण)", async () => {
    const s = applyMove(newGame(), "दर्पण", dict).state;
    const t = await opponentMove(s, "ok", dict, fixed("{}"));
    expect(t.word).toBeNull();
  });
});

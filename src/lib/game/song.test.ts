import { describe, expect, it } from "vitest";
import type { ChatModel } from "../providers/types";
import { parseSongGuess, recognizeSong } from "./song";

describe("parseSongGuess", () => {
  it("reads a confident guess, tolerating text around the JSON", () => {
    expect(parseSongGuess('Sure!\n{"title":"Mere Sapno Ki Rani","film":"Aradhana","year":1969,"confidence":0.9}')).toEqual({
      title: "Mere Sapno Ki Rani",
      film: "Aradhana",
      year: 1969,
      confidence: 0.9,
    });
  });
  it("drops low-confidence and 'unknown' answers", () => {
    expect(parseSongGuess('{"title":"Something","confidence":0.3}')).toBeNull();
    expect(parseSongGuess('{"title":null,"confidence":0}')).toBeNull();
    expect(parseSongGuess("no idea")).toBeNull();
  });
  it("cleans up odd fields", () => {
    expect(parseSongGuess('{"title":"X Y","film":"null","year":3021,"confidence":0.8}')).toEqual({ title: "X Y", film: null, year: null, confidence: 0.8 });
  });
});

describe("recognizeSong", () => {
  const fixed = (reply: string): ChatModel => ({ complete: async () => reply });
  it("skips the LLM call for very short transcripts", async () => {
    let called = false;
    const chat: ChatModel = { complete: async () => ((called = true), "{}") };
    expect(await recognizeSong(chat, "मेरे")).toBeNull();
    expect(called).toBe(false);
  });
  it("returns null instead of throwing when the LLM fails", async () => {
    const failing: ChatModel = { complete: async () => { throw new Error("boom"); } };
    expect(await recognizeSong(failing, "एक दो तीन चार")).toBeNull();
  });
  it("passes a confident guess through", async () => {
    const g = await recognizeSong(fixed('{"title":"Lag Ja Gale","film":"Woh Kaun Thi","year":1964,"confidence":0.95}'), "एक दो तीन चार");
    expect(g?.title).toBe("Lag Ja Gale");
  });
});

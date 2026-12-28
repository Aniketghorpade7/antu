import { describe, expect, it } from "vitest";
import type { ChatModel } from "../providers/types";
import { parseSongGuess, recognizeSong, recognizeSongPanel } from "./song";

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

describe("recognizeSongPanel", () => {
  const fixed = (reply: string): ChatModel => ({ complete: async () => reply });
  const unsure = fixed('{"title":null,"confidence":0}');
  const heard = "एक दो तीन चार पाँच";
  it("uses a title from either model when the other doesn't know", async () => {
    const g = await recognizeSongPanel([unsure, fixed('{"title":"Tere Sang Yaara","film":"Rustom","year":2016,"confidence":0.8}')], heard);
    expect(g).toMatchObject({ title: "Tere Sang Yaara", source: "panel" });
  });
  it("shows the film only when both models name the same film", async () => {
    const a = fixed('{"title":"Hawa Hawai","film":"Mr. India","year":1987,"confidence":0.9}');
    const b = fixed('{"title":"Hawa Hawaii","film":"Mr. India","year":1987,"confidence":0.8}');
    const c = fixed('{"title":"Hawa Hawai","film":"Judaai","year":1997,"confidence":0.9}');
    expect(await recognizeSongPanel([a, b], heard)).toMatchObject({ film: "Mr. India", year: 1987 });
    expect(await recognizeSongPanel([a, c], heard)).toMatchObject({ title: "Hawa Hawai", film: null, year: null });
    expect(await recognizeSongPanel([unsure, c], heard)).toMatchObject({ title: "Hawa Hawai", film: null }); // single voice: no film
  });
  it("prefers the title the models agree on", async () => {
    const x = fixed('{"title":"Wrong One","film":null,"confidence":0.9}');
    const y = fixed('{"title":"Chaar Kadam","film":"PK","confidence":0.9}');
    const z = fixed('{"title":"Char Kadam","film":"PK","confidence":0.9}');
    expect((await recognizeSongPanel([x, y, z], heard))?.title).toBe("Chaar Kadam");
  });
  it("returns null when nobody knows, or a model fails", async () => {
    const failing: ChatModel = { complete: async () => { throw new Error("boom"); } };
    expect(await recognizeSongPanel([unsure, failing], heard)).toBeNull();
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

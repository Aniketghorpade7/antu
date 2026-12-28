import { describe, expect, it } from "vitest";
import { judgeLine, lineKey, newTeamGame, nextKeysFor, overrule, playTurn, winners, type SungLine } from "./team";

const line = (firstWord: string, lastWord: string, title?: string, opening?: string): SungLine => ({ firstWord, lastWord, title, opening });

describe("newTeamGame", () => {
  it("sets up teams, rounds and the opening letter", () => {
    const g = newTeamGame(["Jhankaar", "Filmy", "Dhoom"], 7, "म");
    expect(g.teams.map((t) => t.score)).toEqual([0, 0, 0]);
    expect(g.turn).toBe(0);
    expect(g.round).toBe(1);
    expect(g.keys).toEqual(["म"]);
    expect(g.over).toBe(false);
  });
  it("needs 2 to 4 teams", () => {
    expect(() => newTeamGame(["Solo"])).toThrow();
    expect(() => newTeamGame(["a", "b", "c", "d", "e"])).toThrow();
  });
});

describe("judgeLine", () => {
  const g = newTeamGame(["A", "B"], 3, "म");
  it("accepts a line starting with the required letter", () => {
    expect(judgeLine(g, line("मेरे", "दीवाना"))).toBe("ok");
  });
  it("rejects a wrong start", () => {
    expect(judgeLine(g, line("तुम", "हो"))).toBe("wrong-start");
  });
  it("treats no line as a timeout and an empty heard line as no-line", () => {
    expect(judgeLine(g, null)).toBe("timeout");
    expect(judgeLine(g, line("", ""))).toBe("no-line");
  });
  it("accepts anything when no letter is required", () => {
    expect(judgeLine({ ...g, keys: [] }, line("तुम", "हो"))).toBe("ok");
  });
});

describe("playTurn", () => {
  it("scores, passes the turn and sets the next letter from the last sung word", () => {
    let g = newTeamGame(["A", "B"], 3, "म");
    const r = playTurn(g, line("मेरे", "दीवाना"));
    g = r.game;
    expect(r.verdict).toBe("ok");
    expect(g.teams[0].score).toBe(1);
    expect(g.turn).toBe(1);
    expect(g.keys).toEqual(["न"]);
  });

  it("uses the sung-vowel rule: जाए also allows य", () => {
    const g = playTurn(newTeamGame(["A", "B"], 3, "म"), line("मुझे", "जाए")).game;
    expect(g.keys).toEqual(["ए", "य"]);
    expect(judgeLine(g, line("याद", "है"))).toBe("ok");
  });

  it("a miss scores nothing and keeps the same letter for the next team", () => {
    const g = playTurn(newTeamGame(["A", "B"], 3, "म"), line("तुम", "हो")).game;
    expect(g.teams[0].score).toBe(0);
    expect(g.turn).toBe(1);
    expect(g.keys).toEqual(["म"]);
  });

  it("catches a repeated song by title (case/space-insensitive)", () => {
    let g = newTeamGame(["A", "B"], 3, "म");
    g = playTurn(g, line("मेरे", "दीवाना", "Mere Sapno Ki Rani")).game; // B now needs न
    g = playTurn(g, line("ना", "मेरा")).game; // A now needs र
    expect(judgeLine(g, line("रूप", "रानी", "mere  sapno ki rani"))).toBe("repeat");
  });

  it("without a title, matches on the first three sung words, never on one word", () => {
    expect(lineKey(line("मेरे", "x", undefined, "मेरे सपनों की रानी"))).toBe(lineKey(line("मेरे", "y", undefined, "मेरे सपनों की")));
    expect(lineKey(line("मेरे", "x", undefined, "मेरे सपनों की"))).not.toBe(lineKey(line("मेरे", "y", undefined, "मेरे दिल में")));
    expect(lineKey(line("मेरे", "x"))).toBeNull(); // one word only: no repeat check
    let g = newTeamGame(["A", "B"], 3, "म");
    g = playTurn(g, line("मेरे", "दीवाना")).game;
    g = playTurn(g, line("ना", "मेरा")).game;
    g = { ...g, keys: ["म"] };
    expect(judgeLine(g, line("मेरे", "सपना"))).toBe("ok"); // same first word, different song: fine
  });

  it("advances rounds and ends the game", () => {
    let g = newTeamGame(["A", "B"], 2, "म");
    for (let i = 0; i < 4; i++) g = playTurn(g, null).game;
    expect(g.over).toBe(true);
    expect(g.round).toBe(2);
    expect(() => playTurn(g, null)).toThrow();
  });

  it("does not mutate the input game", () => {
    const g = newTeamGame(["A", "B"], 3, "म");
    playTurn(g, line("मेरे", "दीवाना"));
    expect(g.history).toHaveLength(0);
    expect(g.teams[0].score).toBe(0);
  });
});

describe("overrule (host has the final say)", () => {
  it("turns Antu's accept into a miss: point back, letter restored", () => {
    let g = playTurn(newTeamGame(["A", "B"], 3, "म"), line("मेरे", "दीवाना")).game;
    g = overrule(g);
    expect(g.teams[0].score).toBe(0);
    expect(g.keys).toEqual(["म"]);
    expect(g.history.at(-1)!.overruled).toBe(true);
  });
  it("turns Antu's reject into an accept: point given, letter moves on", () => {
    let g = playTurn(newTeamGame(["A", "B"], 3, "म"), line("तुम", "हो")).game;
    g = overrule(g);
    expect(g.teams[0].score).toBe(1);
    expect(g.keys).toEqual(["ह"]);
  });
  it("cannot accept a timeout (nothing was sung)", () => {
    const g = playTurn(newTeamGame(["A", "B"], 3, "म"), null).game;
    expect(overrule(g)).toEqual(g);
  });
});

describe("nextKeysFor: hard endings fall back to the previous akshara", () => {
  it("ळ (Marathi) starts no word either: वेळ → व, and गाणं → ग", () => {
    expect(nextKeysFor("वेळ")).toEqual(["व"]);
    expect(nextKeysFor("गाणं")).toEqual(["ग"]);
  });
  it("ण has almost no songs, so use the akshara before it", () => {
    expect(nextKeysFor("दर्पण")).toEqual(["प"]);
  });
  it("normal endings are unchanged", () => {
    expect(nextKeysFor("दीवाना")).toEqual(["न"]);
  });
});

describe("winners", () => {
  it("returns every team tied on the top score", () => {
    const g = { ...newTeamGame(["A", "B", "C"]), teams: [{ name: "A", score: 3 }, { name: "B", score: 3 }, { name: "C", score: 1 }] };
    expect(winners(g).map((t) => t.name)).toEqual(["A", "B"]);
  });
});

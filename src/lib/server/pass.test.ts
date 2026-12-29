import { describe, expect, it } from "vitest";
import { checkPlay, readPassCookie, startGame, PASS_COOKIE } from "./pass";

const SECRET = "test-secret";
const H = 60 * 60_000;
const opts = (now: number, max = 2) => ({ secret: SECRET, now, maxGames: max });

describe("game pass (limits play to protect API credits)", () => {
  it("allows 2 games in 24 hours, then refuses with a wait time", () => {
    const t0 = 1_000_000_000_000;
    const a = startGame(undefined, opts(t0));
    expect(a.ok).toBe(true);
    const b = startGame(a.token, opts(t0 + H));
    expect(b).toMatchObject({ ok: true, gamesLeft: 0 });
    const c = startGame(b.token, opts(t0 + 2 * H));
    expect(c.ok).toBe(false);
    expect(c.retryAfterSec).toBe(22 * 3600); // the first game frees up 24 h after it started
    expect(startGame(b.token, opts(t0 + 24 * H + 1)).ok).toBe(true);
  });
  it("lets the current game's turns through for 3 hours, not before Start or after", () => {
    const t0 = 2_000_000_000_000;
    const { token } = startGame(undefined, opts(t0));
    expect(checkPlay(token, opts(t0 + 30 * 60_000))).toBe(true);
    expect(checkPlay(token, opts(t0 + 3 * H + 1))).toBe(false);
    expect(checkPlay(undefined, opts(t0))).toBe(false);
  });
  it("rejects a tampered or foreign token (it is signed)", () => {
    const t0 = 3_000_000_000_000;
    const { token } = startGame(undefined, opts(t0));
    const [body, sig] = token!.split(".");
    const forged = Buffer.from(JSON.stringify({ g: [], c: t0 })).toString("base64url") + "." + sig;
    expect(checkPlay(forged, opts(t0))).toBe(false);
    expect(checkPlay(body + ".x" + sig.slice(2), opts(t0))).toBe(false);
    expect(checkPlay(token, { ...opts(t0), secret: "other" })).toBe(false);
    // a forged/garbage token is treated as no history, not as a crash
    expect(startGame("garbage", opts(t0)).ok).toBe(true);
  });
  it("reads the pass from a Cookie header", () => {
    expect(readPassCookie(`a=1; ${PASS_COOKIE}=abc.def; b=2`)).toBe("abc.def");
    expect(readPassCookie("a=1")).toBeUndefined();
    expect(readPassCookie(null)).toBeUndefined();
  });
});

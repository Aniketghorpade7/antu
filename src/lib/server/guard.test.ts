import { describe, expect, it } from "vitest";
import { clientIp, FixedWindowLimiter, guardRequest, isSameSite } from "./guard";

const req = (headers: Record<string, string>, url = "https://antu-six.vercel.app/api/tts") => new Request(url, { method: "POST", headers });

describe("FixedWindowLimiter", () => {
  it("allows up to the limit per key, then blocks until the window resets", () => {
    let now = 0;
    const lim = new FixedWindowLimiter(3, 60_000, () => now);
    expect([lim.hit("a"), lim.hit("a"), lim.hit("a")].every((r) => r.ok)).toBe(true);
    const blocked = lim.hit("a");
    expect(blocked.ok).toBe(false);
    expect(blocked.retryAfterSec).toBe(60);
    expect(lim.hit("b").ok).toBe(true); // other keys are independent
    now = 60_001;
    expect(lim.hit("a").ok).toBe(true); // new window
  });
});

describe("isSameSite", () => {
  it("accepts requests from Antu's own page", () => {
    expect(isSameSite(req({ origin: "https://antu-six.vercel.app", host: "antu-six.vercel.app" }))).toBe(true);
    expect(isSameSite(req({ origin: "http://localhost:3124", host: "localhost:3124" }, "http://localhost:3124/api/tts"))).toBe(true);
  });
  it("rejects scripts (no Origin) and other websites", () => {
    expect(isSameSite(req({ host: "antu-six.vercel.app" }))).toBe(false);
    expect(isSameSite(req({ origin: "https://evil.example", host: "antu-six.vercel.app" }))).toBe(false);
  });
  it("trusts the proxy's forwarded host when present", () => {
    expect(isSameSite(req({ origin: "https://antu-six.vercel.app", host: "internal:3000", "x-forwarded-host": "antu-six.vercel.app" }))).toBe(true);
  });
});

describe("clientIp", () => {
  it("uses the first x-forwarded-for address", () => {
    expect(clientIp(req({ "x-forwarded-for": "1.2.3.4, 10.0.0.1" }))).toBe("1.2.3.4");
    expect(clientIp(req({ "x-real-ip": "5.6.7.8" }))).toBe("5.6.7.8");
    expect(clientIp(req({}))).toBe("unknown");
  });
});

describe("guardRequest", () => {
  it("blocks cross-site with 403, then per-IP and global limits with 429", () => {
    const ok = { origin: "https://antu-six.vercel.app", host: "antu-six.vercel.app" };
    const limits = { perIp: new FixedWindowLimiter(2, 60_000), global: new FixedWindowLimiter(3, 60_000) };
    expect(guardRequest(req({ host: "antu-six.vercel.app" }), limits)?.status).toBe(403);
    expect(guardRequest(req({ ...ok, "x-forwarded-for": "1.1.1.1" }), limits)).toBeNull();
    expect(guardRequest(req({ ...ok, "x-forwarded-for": "1.1.1.1" }), limits)).toBeNull();
    const perIp = guardRequest(req({ ...ok, "x-forwarded-for": "1.1.1.1" }), limits);
    expect(perIp?.status).toBe(429);
    expect(perIp?.headers.get("retry-after")).toBe("60");
    expect(guardRequest(req({ ...ok, "x-forwarded-for": "2.2.2.2" }), limits)).toBeNull(); // global: 3rd allowed hit
    expect(guardRequest(req({ ...ok, "x-forwarded-for": "3.3.3.3" }), limits)?.status).toBe(429); // global cap reached
  });
});

describe("guardPlay (credit routes need a game pass)", () => {
  it("refuses without a pass, accepts a fresh pass, refuses a stale one", async () => {
    const { guardPlay } = await import("./guard");
    const { startGame, passSecret, PASS_COOKIE } = await import("./pass");
    const now = Date.now();
    const { token } = startGame(undefined, { secret: passSecret(), now, maxGames: 2 });
    const withCookie = (c?: string) => new Request("https://antu.test/api/tts", { method: "POST", headers: c ? { cookie: `${PASS_COOKIE}=${c}` } : {} });
    expect(guardPlay(withCookie())?.status).toBe(403);
    expect(guardPlay(withCookie(token), now + 60_000)).toBeNull();
    expect(guardPlay(withCookie(token), now + 4 * 60 * 60_000)?.status).toBe(403);
  });
});

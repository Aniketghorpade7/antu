import { NextResponse } from "next/server";
import { maxGamesPerDay, PASS_COOKIE, passSecret, readPassCookie, startGame } from "@/lib/server/pass";
import { guardRequest, LIMITS } from "@/lib/server/guard";

/** Start a game: issues the signed game pass (max games per browser per 24 h, default 2). */
export async function POST(req: Request) {
  const refused = guardRequest(req, LIMITS.game);
  if (refused) return refused;
  const max = maxGamesPerDay();
  const r = startGame(readPassCookie(req.headers.get("cookie")), { secret: passSecret(), now: Date.now(), maxGames: max });
  if (!r.ok) {
    const hours = Math.max(1, Math.ceil(r.retryAfterSec / 3600));
    return NextResponse.json(
      { error: `You've played your ${max} games for today. Antu will be back for you in about ${hours} hour${hours > 1 ? "s" : ""}.`, code: "limit" },
      { status: 429, headers: { "retry-after": String(r.retryAfterSec) } },
    );
  }
  const res = NextResponse.json({ gamesLeft: r.gamesLeft });
  res.cookies.set(PASS_COOKIE, r.token!, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production", path: "/", maxAge: 24 * 60 * 60 });
  return res;
}

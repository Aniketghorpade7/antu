/**
 * Game pass: a signed, httpOnly cookie that limits how many games one browser can start
 * (default 2 per rolling 24 h) and gates the credit-spending routes to an active game.
 *
 * No database: the cookie carries its own history and an HMAC signature, so it can't be
 * forged or edited. Clearing cookies resets it; the per-IP limits in guard.ts still apply.
 * Pure functions (clock and secret injected) so the rules are unit-tested.
 */
import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export const PASS_COOKIE = "antu_pass";
const DAY = 24 * 60 * 60_000;
export const GAME_TTL_MS = 3 * 60 * 60_000; // a game's turns are allowed for 3 h after Start

interface Pass {
  g: number[]; // start times of games in the last 24 h
  c: number; // start time of the current game
}
export interface PassOptions {
  secret: string;
  now: number;
  maxGames: number;
}

const sign = (body: string, secret: string) => createHmac("sha256", secret).update(body).digest("base64url");

function verify(token: string | undefined, secret: string): Pass | null {
  if (!token) return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  const want = Buffer.from(sign(body, secret));
  const got = Buffer.from(sig);
  if (want.length !== got.length || !timingSafeEqual(want, got)) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Pass;
    return Array.isArray(p.g) && typeof p.c === "number" ? p : null;
  } catch {
    return null;
  }
}

function encode(p: Pass, secret: string): string {
  const body = Buffer.from(JSON.stringify(p)).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export function startGame(token: string | undefined, o: PassOptions): { ok: boolean; token?: string; gamesLeft: number; retryAfterSec: number } {
  const recent = (verify(token, o.secret)?.g ?? []).filter((t) => o.now - t < DAY).sort((a, b) => a - b);
  if (recent.length >= o.maxGames) {
    return { ok: false, gamesLeft: 0, retryAfterSec: Math.ceil((recent[0] + DAY - o.now) / 1000) };
  }
  const g = [...recent, o.now];
  return { ok: true, token: encode({ g, c: o.now }, o.secret), gamesLeft: o.maxGames - g.length, retryAfterSec: 0 };
}

/** True while the browser has a genuine pass for a game started in the last 3 hours. */
export function checkPlay(token: string | undefined, o: Pick<PassOptions, "secret" | "now">): boolean {
  const p = verify(token, o.secret);
  return !!p && o.now >= p.c && o.now - p.c < GAME_TTL_MS;
}

export function readPassCookie(header: string | null): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === PASS_COOKIE) return v.join("=");
  }
  return undefined;
}

/** Secret: GAME_PASS_SECRET if set, else derived from the server's API key (never sent to clients). */
export function passSecret(env: Record<string, string | undefined> = process.env): string {
  if (env.GAME_PASS_SECRET) return env.GAME_PASS_SECRET;
  return createHash("sha256").update(`antu-pass|${env.SARVAM_API_KEY ?? "dev-only"}`).digest("base64url");
}

export const maxGamesPerDay = (env: Record<string, string | undefined> = process.env) => {
  const n = Number(env.GAMES_PER_DAY);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : 2;
};

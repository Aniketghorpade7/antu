import "server-only";
import { NextResponse } from "next/server";
import { checkPlay, passSecret, readPassCookie } from "./pass";

/**
 * Credit protection for the routes that spend Sarvam credits (TTS, STT, chat).
 *
 * Layers, cheapest first:
 *  1. Same-site check: only Antu's own page may call these routes (browsers always send
 *     Origin on POST). Stops other websites and casual scripts; a determined attacker can
 *     forge Origin, which is why the limits below exist too.
 *  2. Per-IP fixed-window limit: generous for real play (a 4-team, 7-round game makes
 *     ~60 TTS and ~30 STT calls over ~20 min), far below what a script wants.
 *  3. Global per-instance hourly cap: a safety net if someone rotates IPs.
 *
 * Limits live in serverless instance memory, so they reset on cold starts and each
 * instance counts separately. Good enough for a hackathon demo; for stronger protection
 * use a shared store (e.g. Upstash) or Vercel Firewall rate-limit rules.
 */

export class FixedWindowLimiter {
  private hits = new Map<string, { count: number; resetAt: number }>();
  constructor(
    private limit: number,
    private windowMs: number,
    private now: () => number = Date.now,
  ) {}

  hit(key: string): { ok: boolean; retryAfterSec: number } {
    const t = this.now();
    let w = this.hits.get(key);
    if (!w || t >= w.resetAt) {
      w = { count: 0, resetAt: t + this.windowMs };
      this.hits.set(key, w);
      if (this.hits.size > 5000) for (const [k, v] of this.hits) if (t >= v.resetAt) this.hits.delete(k);
    }
    w.count += 1;
    return { ok: w.count <= this.limit, retryAfterSec: Math.ceil((w.resetAt - t) / 1000) };
  }
}

export function clientIp(req: Request): string {
  const fwd = req.headers.get("x-forwarded-for");
  if (fwd) return fwd.split(",")[0].trim();
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

export function isSameSite(req: Request): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  const host = req.headers.get("x-forwarded-host") ?? req.headers.get("host");
  try {
    return !!host && new URL(origin).host === host;
  } catch {
    return false;
  }
}

export interface Limits {
  perIp: FixedWindowLimiter;
  global: FixedWindowLimiter;
}

/** Returns a response to send back if the request must be refused, else null. */
export function guardRequest(req: Request, limits: Limits): NextResponse | null {
  if (!isSameSite(req)) return NextResponse.json({ error: "Requests must come from Antu's own page." }, { status: 403 });
  for (const [lim, key, msg] of [
    [limits.perIp, clientIp(req), "Too many requests from this device. Wait a minute and try again."],
    [limits.global, "all", "Antu is very busy right now. Try again in a little while."],
  ] as const) {
    const r = lim.hit(key);
    if (!r.ok) return NextResponse.json({ error: msg }, { status: 429, headers: { "retry-after": String(r.retryAfterSec) } });
  }
  return null;
}

/**
 * Layer 4: the browser must hold a signed game pass from /api/game for a game started in the
 * last 3 hours. Start is limited to 2 games per browser per day (see pass.ts).
 */
export function guardPlay(req: Request, now = Date.now()): NextResponse | null {
  if (checkPlay(readPassCookie(req.headers.get("cookie")), { secret: passSecret(), now })) return null;
  return NextResponse.json({ error: "Start a game first: tap Start Antakshari.", code: "no-pass" }, { status: 403 });
}

const num = (v: string | undefined, d: number) => (v && Number(v) > 0 ? Number(v) : d);
const TEN_MIN = 10 * 60_000;
const HOUR = 60 * 60_000;

/** One limiter set per route, per serverless instance. Override via env if needed. */
export const LIMITS = {
  tts: { perIp: new FixedWindowLimiter(num(process.env.LIMIT_TTS_PER_IP, 60), TEN_MIN), global: new FixedWindowLimiter(num(process.env.LIMIT_TTS_GLOBAL, 600), HOUR) },
  stt: { perIp: new FixedWindowLimiter(num(process.env.LIMIT_STT_PER_IP, 30), TEN_MIN), global: new FixedWindowLimiter(num(process.env.LIMIT_STT_GLOBAL, 300), HOUR) },
  game: { perIp: new FixedWindowLimiter(num(process.env.LIMIT_GAME_PER_IP, 10), TEN_MIN), global: new FixedWindowLimiter(num(process.env.LIMIT_GAME_GLOBAL, 300), HOUR) },
  chat: { perIp: new FixedWindowLimiter(num(process.env.LIMIT_CHAT_PER_IP, 40), TEN_MIN), global: new FixedWindowLimiter(num(process.env.LIMIT_CHAT_GLOBAL, 400), HOUR) },
} satisfies Record<string, Limits>;

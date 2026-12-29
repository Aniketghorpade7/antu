import { NextResponse } from "next/server";
import { parseLang } from "@/lib/game/language";
import { generateReaction, type ReactionContext } from "@/lib/game/reaction";
import type { SongVerdict } from "@/lib/game/team";
import { getProviders } from "@/lib/providers";
import { guardPlay, guardRequest, LIMITS } from "@/lib/server/guard";

const VERDICTS: SongVerdict[] = ["ok", "wrong-start", "repeat", "timeout", "no-line"];
const str = (v: unknown, max: number) => (typeof v === "string" ? v.trim().slice(0, max) : "");

/** One short, checked Hindi or Marathi reaction from Antu, or null (the client then uses her fixed line). */
export async function POST(req: Request) {
  const refused = guardRequest(req, LIMITS.chat) ?? guardPlay(req);
  if (refused) return refused;
  const b = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const verdict = b.verdict as SongVerdict;
  const team = str(b.team, 40);
  if (!VERDICTS.includes(verdict) || !team) return NextResponse.json({ error: "verdict and team required" }, { status: 400 });
  const scores = Array.isArray(b.scores)
    ? b.scores.slice(0, 4).map((s: { name?: unknown; score?: unknown }) => ({ name: str(s?.name, 40), score: Number(s?.score) || 0 }))
    : [];
  const ctx: ReactionContext = {
    verdict,
    team,
    songTitle: str(b.songTitle, 80) || undefined,
    scores: scores.length ? scores : [{ name: team, score: 0 }],
    round: Math.max(1, Number(b.round) || 1),
    rounds: Math.max(1, Number(b.rounds) || 1),
    lang: parseLang(b.lang),
    recent: Array.isArray(b.recent) ? b.recent.slice(-3).map((r) => str(r, 100)).filter(Boolean) : [],
  };
  return NextResponse.json({ reaction: await generateReaction(getProviders().chat, ctx, 2500) });
}

import { NextResponse } from "next/server";
import { applyMove, newGame, type GameState } from "@/lib/game/engine";
import { getDictionary } from "@/lib/game/load";
import { opponentMove } from "@/lib/game/opponent";
import { getProviders } from "@/lib/providers";
import { guardPlay, guardRequest, LIMITS } from "@/lib/server/guard";

/**
 * Stateless (Vercel-friendly): client sends the state, server applies the player's
 * word and the opponent's reply, returns the new state. Single-player, so trusting
 * client state is acceptable; the server still re-judges every word.
 */
export async function POST(req: Request) {
  const refused = guardRequest(req, LIMITS.chat) ?? guardPlay(req);
  if (refused) return refused;
  const body = (await req.json()) as { state?: GameState; word?: string | null };
  const dict = getDictionary();
  let state = body.state ?? newGame();
  if (state.over) return NextResponse.json({ error: "game over" }, { status: 409 });
  if (state.turn !== "player") return NextResponse.json({ error: "not your turn" }, { status: 409 });

  const player = applyMove(state, body.word ?? null, dict);
  state = player.state;
  if (state.over) return NextResponse.json({ state, playerVerdict: player.verdict, opponent: null });

  const { chat, names } = getProviders();
  const turn = await opponentMove(state, player.verdict, dict, chat);
  const opp = applyMove(state, turn.word, dict);
  return NextResponse.json({
    state: opp.state,
    playerVerdict: player.verdict,
    opponent: { ...turn, verdict: opp.verdict, provider: names.chat },
  });
}

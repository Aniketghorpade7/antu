import { NextResponse } from "next/server";
import { recognizeSongPanel } from "@/lib/game/song";
import { getProviders } from "@/lib/providers";
import { guardPlay, guardRequest, LIMITS } from "@/lib/server/guard";

/** Best-guess song metadata (title, film, year) from what Antu heard. Never returns lyrics. */
export async function POST(req: Request) {
  const refused = guardRequest(req, LIMITS.chat) ?? guardPlay(req);
  if (refused) return refused;
  const { heard } = (await req.json().catch(() => ({}))) as { heard?: string };
  if (!heard || typeof heard !== "string" || heard.length > 600) return NextResponse.json({ error: "heard text required" }, { status: 400 });
  const song = await recognizeSongPanel(getProviders().song, heard, 4500);
  return NextResponse.json({ song });
}

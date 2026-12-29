import { NextResponse } from "next/server";
import { LANGS, parseLang } from "@/lib/game/language";
import { getProviders } from "@/lib/providers";
import { guardPlay, guardRequest, LIMITS } from "@/lib/server/guard";

const MAX_CHARS = 300; // Antu's lines are < 160 chars (tested); leaves room for LLM reactions

export async function POST(req: Request) {
  const refused = guardRequest(req, LIMITS.tts) ?? guardPlay(req);
  if (refused) return refused;
  const { text, lang } = (await req.json().catch(() => ({}))) as { text?: string; lang?: string };
  if (!text || typeof text !== "string" || text.length > MAX_CHARS)
    return NextResponse.json({ error: `text required (≤${MAX_CHARS} chars)` }, { status: 400 });
  try {
    const { audio, mime } = await getProviders().tts.synthesize(text, { languageCode: LANGS[parseLang(lang)].code });
    return new Response(Buffer.from(audio), { headers: { "content-type": mime, "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { cleanWord } from "@/lib/akshara";
import { LANGS, parseLang } from "@/lib/game/language";
import { getProviders } from "@/lib/providers";
import { guardPlay, guardRequest, LIMITS } from "@/lib/server/guard";

/**
 * Transcribe one sung (or spoken) line. Returns the words the game needs: the first word
 * (start letter), the last word (next letter) and the first three words (repeat check).
 * The full text is returned only so the room can see "what we heard"; it is never stored.
 */
const MAX_BYTES = 1_500_000; // 20 s of phone audio is a few hundred KB

export async function POST(req: Request) {
  const refused = guardRequest(req, LIMITS.stt) ?? guardPlay(req);
  if (refused) return refused;
  const form = await req.formData();
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return NextResponse.json({ error: "no audio" }, { status: 400 });
  if (audio.size > MAX_BYTES) return NextResponse.json({ error: "audio too large" }, { status: 413 });
  const { stt, names } = getProviders();
  try {
    const t0 = Date.now();
    const { text } = await stt.transcribe(audio, { languageCode: LANGS[parseLang(form.get("lang"))].code });
    const words = text.split(/\s+/).map(cleanWord).filter(Boolean);
    return NextResponse.json({
      heard: text,
      word: words[0] ?? "", // kept for the /duel page
      firstWord: words[0] ?? "",
      lastWord: words.at(-1) ?? "",
      opening: words.slice(0, 3).join(" "),
      provider: names.stt,
      ms: Date.now() - t0,
    });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

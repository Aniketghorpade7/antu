import { NextResponse } from "next/server";
import { cleanWord } from "@/lib/akshara";
import { getProviders, LANGUAGE_CODE } from "@/lib/providers";

export async function POST(req: Request) {
  const form = await req.formData();
  const audio = form.get("audio");
  if (!(audio instanceof Blob) || audio.size === 0) return NextResponse.json({ error: "no audio" }, { status: 400 });
  if (audio.size > 2_000_000) return NextResponse.json({ error: "audio too large" }, { status: 413 });
  const { stt, names } = getProviders();
  try {
    const t0 = Date.now();
    const { text } = await stt.transcribe(audio, { languageCode: LANGUAGE_CODE });
    // Single-word game: keep the first Devanagari token as the guess, but return the raw text too.
    const firstWord = text.split(/\s+/).map(cleanWord).find(Boolean) ?? "";
    return NextResponse.json({ heard: text, word: firstWord, provider: names.stt, ms: Date.now() - t0 });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

import { NextResponse } from "next/server";
import { getProviders, LANGUAGE_CODE } from "@/lib/providers";

export async function POST(req: Request) {
  const { text } = (await req.json()) as { text?: string };
  if (!text || text.length > 500) return NextResponse.json({ error: "text required (≤500 chars)" }, { status: 400 });
  try {
    const { audio, mime } = await getProviders().tts.synthesize(text, { languageCode: LANGUAGE_CODE });
    return new Response(Buffer.from(audio), { headers: { "content-type": mime, "cache-control": "no-store" } });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 502 });
  }
}

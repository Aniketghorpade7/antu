/**
 * Antu's live reactions: one short Hindi or Marathi line written by the chat model, said before the
 * plain verdict facts (antuLines.verdictFacts). Flavour only, so it is checked hard:
 * feminine, Hindi, short, no letters/points/numbers (the rules own those), never "my turn".
 * Anything that fails a check, errors or is slow returns null and the fixed line is used.
 * Only metadata goes to the model (team, verdict, song title, scores); never what was sung.
 */
import type { ChatMessage, ChatModel } from "../providers/types";
import type { SongVerdict } from "./team";
import type { Lang } from "./language";
import { masculineFirstPerson, wrongLanguage } from "./voice";

export interface ReactionContext {
  verdict: SongVerdict;
  team: string;
  songTitle?: string;
  scores: { name: string; score: number }[];
  round: number;
  rounds: number;
  recent: string[]; // Antu's last few reactions, to keep her from repeating herself
  lang?: Lang; // default Hindi
}

export const MAX_REACTION_CHARS = 90;

const SYSTEM = `तुम Antu हो: एक हँसमुख, गर्मजोशी भरी महिला होस्ट जो परिवार की अंताक्षरी चला रही है।
तुम खुद नहीं गाती और कभी किसी टीम का पक्ष नहीं लेती। अपने लिए हमेशा स्त्रीलिंग क्रियाएँ (गई, रही, सकती)।
सिर्फ़ एक छोटी, जोशीली हिंदी प्रतिक्रिया लिखो (5 से 12 शब्द), जैसे कोई असली एंकर स्टेज पर कहे।
नियम: अक्षर, पॉइंट, अंक, स्कोर या अगली बारी की बात मत करो (वो अलग से बोले जाएँगे)। गलती की वजह मत गढ़ो। गाने के बोल कभी मत लिखो। अंग्रेज़ी वाक्य नहीं। उद्धरण-चिह्न नहीं।
टीम और गाने का नाम बिल्कुल वैसे ही लिखो जैसे दिया है (अंग्रेज़ी अक्षरों में)। टीम के लोगों का लिंग, उम्र या रिश्ता (भाई, बहन, दीदी…) मत मानो; टीम को "टीम <नाम>" या "आप लोग" कहो, और उनके लिए पुल्लिंग बहुवचन क्रियाएँ (करेंगे, गा रहे हैं)।
सिर्फ़ वो एक पंक्ति लिखो।`;

const SITUATION: Record<SongVerdict, string> = {
  ok: "टीम ने सही गाना गाया। गाने या गायकी की तारीफ़ करो; गाने का नाम दिया हो तो उसका ज़िक्र करो।",
  "wrong-start": "टीम का गाना सही अक्षर से शुरू नहीं हुआ। हल्के, प्यार भरे अंदाज़ में हौसला दो।",
  repeat: "टीम ने वो गाना दोहराया जो आज पहले गाया जा चुका है। मज़ाकिया अंदाज़ में टोको।",
  timeout: "टीम समय पर गा नहीं पाई। हौसला बढ़ाओ।",
  "no-line": "तुम टीम को ठीक से सुन नहीं पाई। विनम्रता से कहो।",
};

const SYSTEM_MR = `तू Antu आहेस: कुटुंबाची अंताक्षरी चालवणारी एक हसरी, उत्साही स्त्री होस्ट.
तू स्वतः गात नाहीस आणि कधीही कोणत्याही टीमची बाजू घेत नाहीस. स्वतःबद्दल नेहमी स्त्रीलिंगी क्रियापदं (गेले, झाले, शकले).
फक्त एक छोटी, जोशपूर्ण मराठी प्रतिक्रिया लिही (5 ते 12 शब्द), जशी खरी अँकर स्टेजवर बोलते. हिंदी नाही, फक्त मराठी.
नियम: अक्षर, गुण, अंक, स्कोर किंवा पुढच्या पाळीबद्दल बोलू नकोस (ते वेगळं सांगितलं जाईल). चुकीचं कारण रचू नकोस. गाण्याचे बोल कधीही लिहू नकोस. इंग्रजी वाक्य नाही. अवतरण-चिन्हं नाहीत.
टीमचं आणि गाण्याचं नाव जसं दिलं आहे तसंच लिही (इंग्रजी अक्षरांत). टीममधल्या लोकांचं लिंग, वय किंवा नातं (ताई, दादा, भाऊ, बहीण…) गृहीत धरू नकोस; टीमला "टीम <नाव>" किंवा "तुम्ही" म्हण.
फक्त ती एक ओळ लिही.`;

const SITUATION_MR: Record<SongVerdict, string> = {
  ok: "टीमने बरोबर गाणं गायलं. गाण्याचं किंवा गायकीचं कौतुक कर; गाण्याचं नाव दिलं असेल तर त्याचा उल्लेख कर.",
  "wrong-start": "टीमचं गाणं बरोबर अक्षरापासून सुरू झालं नाही. हलक्या, प्रेमळ शब्दांत धीर दे.",
  repeat: "टीमने आज आधीच गायलेलं गाणं पुन्हा गायलं. गमतीशीरपणे टोक.",
  timeout: "टीम वेळेत गाऊ शकली नाही. उत्साह वाढव.",
  "no-line": "तुला टीमचं गाणं नीट ऐकू आलं नाही. नम्रपणे सांग.",
};

export function reactionPrompt(c: ReactionContext): ChatMessage[] {
  if (c.lang === "mr") return reactionPromptMr(c);
  const lead = Math.max(...c.scores.map((s) => s.score));
  const close = c.scores.filter((s) => s.score >= lead - 1).length > 1;
  const facts = [
    `टीम: ${c.team}`,
    SITUATION[c.verdict],
    c.songTitle ? `गाना: ${c.songTitle}` : "",
    `राउंड ${c.round} / ${c.rounds}${c.round >= c.rounds ? " (आख़िरी राउंड)" : ""}${close ? ", मुक़ाबला कांटे का है" : ""}`,
    c.recent.length ? `ये पंक्तियाँ पहले कह चुकी हो, दोहराना मत: ${c.recent.join(" | ")}` : "",
  ].filter(Boolean);
  return [
    { role: "system", content: SYSTEM },
    { role: "user", content: facts.join("\n") },
  ];
}

function reactionPromptMr(c: ReactionContext): ChatMessage[] {
  const lead = Math.max(...c.scores.map((s) => s.score));
  const close = c.scores.filter((s) => s.score >= lead - 1).length > 1;
  const facts = [
    `टीम: ${c.team}`,
    SITUATION_MR[c.verdict],
    c.songTitle ? `गाणं: ${c.songTitle}` : "",
    `फेरी ${c.round} / ${c.rounds}${c.round >= c.rounds ? " (शेवटची फेरी)" : ""}${close ? ", सामना अटीतटीचा आहे" : ""}`,
    c.recent.length ? `या ओळी आधी बोलून झाल्या आहेत, पुन्हा बोलू नकोस: ${c.recent.join(" | ")}` : "",
  ].filter(Boolean);
  return [
    { role: "system", content: SYSTEM_MR },
    { role: "user", content: facts.join("\n") },
  ];
}

const DEVANAGARI = /[ऀ-ॿ]/g;
const LATIN = /[A-Za-z]/g;
const FACT_WORDS = /अक्षर|पॉइंट|पॉइन्ट|अंक|स्कोर|गुण|[0-9०-९]|['‘’"“”]/;
const ASSUMES_WHO = /बहन|भाई|भैया|दीदी|लड़कियों|लड़कों|लड़के|लड़कियाँ|देवियों|सज्जनों|आंटी|अंकल|बच्चों|बहीण|बहिणी|भाऊ|ताई|दादा|मुलींनो|मुलांनो|काका|काकू|मावशी|आजी|आजोबा/; // never assume who is in a team
// Antu never plays (no "my turn", no "I sang"); turn order is announced by the rules.
const PLAYS_OR_TURNS = /बारी|पाळी|मैं\s*गा(ऊँ|ऊं|ती|ऊंगी|ऊँगी)|गा\S*\s+(चुकी|रही)\s+हूँ|मैंने\s+(भी\s+)?गा|मी\s+(पण\s+|सुद्धा\s+)?गा/;
// Antu's own verbs are feminine, but a team must not be addressed as women: आप … करेंगी / मुस्कुराती / रही.
const EDGE = "(?![\u0900-\u0963\u0966-\u097F])";
const TEAM_AS_FEMININE = new RegExp(`आप[^।!?]*(?<![\u0900-\u0963\u0966-\u097F])(\\S*(ती|ेंगी)|रही|चुकी|गईं)${EDGE}`);

/** `names`: team name and song title, which may be in Latin letters without making the line English. */
export function cleanReaction(raw: string, names: string[] = [], lang: Lang = "hi"): string | null {
  const line = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .find(Boolean)
    ?.replace(/^["'“”‘’]+|["'“”‘’]+$/g, "")
    .trim();
  if (!line || line.length > MAX_REACTION_CHARS) return null;
  const hindi = line.match(DEVANAGARI)?.length ?? 0;
  const unnamed = names.filter(Boolean).reduce((l, n) => l.split(n).join(" "), line).replace(/\bteam\b/gi, " ");
  const latin = unnamed.match(LATIN)?.length ?? 0;
  if (hindi < 6 || latin > hindi / 2) return null; // team names/titles in Latin are fine, English sentences are not
  if (masculineFirstPerson(line, lang) || wrongLanguage(line, lang) || FACT_WORDS.test(line) || PLAYS_OR_TURNS.test(line) || ASSUMES_WHO.test(line) || (lang === "hi" && TEAM_AS_FEMININE.test(line))) return null;
  return line;
}

export async function generateReaction(chat: ChatModel, c: ReactionContext, timeoutMs = 2500): Promise<string | null> {
  try {
    const raw = await chat.complete(reactionPrompt(c), { temperature: 0.9, maxTokens: 60, signal: AbortSignal.timeout(timeoutMs) });
    return cleanReaction(raw, [c.team, c.songTitle ?? ""], c.lang ?? "hi");
  } catch {
    return null;
  }
}

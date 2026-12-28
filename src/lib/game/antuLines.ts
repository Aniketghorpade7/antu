/**
 * Antu's fixed lines (templated, no LLM): announcements and verdicts.
 * Antu is a woman: first-person verbs are always feminine (रही, गई, सकती). Tested.
 * Neutral host: lines name the team and the fact, never favour a side.
 * Hindi is the default set; linesFor("mr") gives the Marathi set (same rules, feminine मी … शकले).
 * LLM reactions (reaction.ts) may replace the opening of a verdict; these stay as the fallback.
 */
import type { Lang } from "./language";
import type { SongVerdict, Team } from "./team";

const pick = <T,>(xs: readonly T[], rng: () => number) => xs[Math.floor(rng() * xs.length)];
export const letterText = (keys: string[]) => (keys.length ? keys.map((k) => `'${k}'`).join(" या ") : "किसी भी अक्षर");

export function welcome(teams: Team[]): string {
  return `नमस्ते दोस्तों! मैं हूँ Antu, आज की अंताक्षरी की होस्ट। आज मुक़ाबला है ${teams.map((t) => t.name).join(", ")} के बीच। तैयार हो जाइए!`;
}

export function announceTurn(team: string, keys: string[], rng: () => number = Math.random): string {
  return pick(
    [
      `${team}, अब ${letterText(keys)} से गाना!`,
      `${team} की बारी! ${letterText(keys)} से गाइए।`,
      `चलो ${team}, ${letterText(keys)} से शुरू कीजिए!`,
    ],
    rng,
  );
}

export function verdictLine(verdict: SongVerdict, team: string, nextKeys: string[], rng: () => number = Math.random, songTitle?: string): string {
  switch (verdict) {
    case "ok":
      if (songTitle) return pick([`वाह ${team}! ${songTitle}, क्या गाना चुना!`, `अरे वाह, ${songTitle}! पॉइंट ${team} का।`], rng) + ` अगला अक्षर ${letterText(nextKeys)}।`;
      return pick([`वाह ${team}! मैंने सुना, एकदम सही।`, `बहुत बढ़िया, ${team}! पॉइंट आपका।`, `क्या बात है ${team}! सही गाना।`], rng) + ` अगला अक्षर ${letterText(nextKeys)}।`;
    case "wrong-start":
      return `अरे ${team}, ये गाना ${letterText(nextKeys)} से शुरू नहीं हुआ! इस बार पॉइंट नहीं।`;
    case "repeat":
      return `दोहराया! ${team}, ये गाना आज पहले गाया जा चुका है।`;
    case "timeout":
      return `समय ख़त्म, ${team}! कोई बात नहीं, अगली बार।`;
    case "no-line":
      return `${team}, मैं ठीक से सुन नहीं पाई। इस बार पॉइंट नहीं।`;
  }
}

/**
 * The plain outcome, spoken after an LLM reaction. The LLM adds flavour only; points,
 * letters and verdicts always come from here, so Antu can never announce a wrong fact.
 */
export function verdictFacts(verdict: SongVerdict, team: string, keys: string[]): string {
  switch (verdict) {
    case "ok":
      return `पॉइंट ${team} का। अगला अक्षर ${letterText(keys)}।`;
    case "wrong-start":
      return `ये गाना ${letterText(keys)} से शुरू नहीं हुआ, इस बार पॉइंट नहीं।`;
    case "repeat":
      return "दोहराया! ये गाना आज पहले गाया जा चुका है, इस बार पॉइंट नहीं।";
    case "timeout":
      return "समय ख़त्म, इस बार पॉइंट नहीं।";
    case "no-line":
      return "मैं ठीक से सुन नहीं पाई, इस बार पॉइंट नहीं।";
  }
}

export function unsureLine(team: string): string {
  return `${team}, मुझे पक्का नहीं लगा… आप देख लीजिए।`;
}

export function overruleLine(nowAccepted: boolean): string {
  return nowAccepted ? "ठीक है, होस्ट का फ़ैसला: पॉइंट मिलता है!" : "ठीक है, होस्ट का फ़ैसला: ये पॉइंट वापस।";
}

export function finale(winners: Team[]): string {
  if (winners.length > 1) return `वाह, मुक़ाबला बराबरी पर! ${winners.map((w) => w.name).join(" और ")} ${winners.length === 2 ? "दोनों" : "सभी"} विजेता हैं। आज बहुत मज़ा आया!`;
  return `और आज की अंताक्षरी की विजेता टीम है... ${winners[0].name}! आप सबने कमाल गाया, मुझे बहुत मज़ा आया!`;
}

// ---------- per-language sets ----------

export interface AntuLines {
  letterText(keys: string[]): string;
  nextLetter(keys: string[]): string;
  welcome(teams: Team[]): string;
  announceTurn(team: string, keys: string[], rng?: () => number): string;
  verdictLine(verdict: SongVerdict, team: string, nextKeys: string[], rng?: () => number, songTitle?: string): string;
  verdictFacts(verdict: SongVerdict, team: string, keys: string[]): string;
  unsureLine(team: string): string;
  overruleLine(nowAccepted: boolean): string;
  finale(winners: Team[]): string;
}

const HINDI: AntuLines = {
  letterText,
  nextLetter: (keys) => `अगला अक्षर ${letterText(keys)}।`,
  welcome,
  announceTurn,
  verdictLine,
  verdictFacts,
  unsureLine,
  overruleLine,
  finale,
};

// Marathi. Written to the same rules; to be checked by a fluent speaker (see docs/CONCEPT.md).
const mrLetters = (keys: string[]) => (keys.length ? keys.map((k) => `'${k}'`).join(" किंवा ") : "कोणत्याही अक्षरा");
const MARATHI: AntuLines = {
  letterText: mrLetters,
  nextLetter: (keys) => `पुढचं अक्षर ${mrLetters(keys)}.`,
  welcome: (teams) => `नमस्कार मंडळी! मी Antu, आजच्या अंताक्षरीची होस्ट. आज सामना रंगणार ${teams.map((t) => t.name).join(", ")} यांच्यात. तयार व्हा!`,
  announceTurn: (team, keys, rng = Math.random) =>
    pick([`${team}, आता ${mrLetters(keys)} पासून गाणं!`, `${team} यांची वेळ! ${mrLetters(keys)} पासून गा.`, `चला ${team}, ${mrLetters(keys)} पासून सुरू करा!`], rng),
  verdictLine(verdict, team, nextKeys, rng = Math.random, songTitle) {
    const next = ` पुढचं अक्षर ${mrLetters(nextKeys)}.`;
    switch (verdict) {
      case "ok":
        if (songTitle) return pick([`वा ${team}! ${songTitle}, काय गाणं निवडलं!`, `अरे वा, ${songTitle}! गुण ${team} यांना.`], rng) + next;
        return pick([`वा ${team}! मी ऐकलं, अगदी बरोबर.`, `खूप छान, ${team}! गुण तुमचा.`, `काय मस्त, ${team}! बरोबर गाणं.`], rng) + next;
      case "wrong-start":
        return `अरे ${team}, हे गाणं ${mrLetters(nextKeys)} पासून सुरू झालं नाही! या वेळी गुण नाही.`;
      case "repeat":
        return `पुन्हा तेच! ${team}, हे गाणं आज आधीच गायलं गेलंय.`;
      case "timeout":
        return `वेळ संपली, ${team}! काही हरकत नाही, पुढच्या वेळी.`;
      case "no-line":
        return `${team}, मी नीट ऐकू शकले नाही. या वेळी गुण नाही.`;
    }
  },
  verdictFacts(verdict, team, keys) {
    switch (verdict) {
      case "ok":
        return `गुण ${team} यांना. पुढचं अक्षर ${mrLetters(keys)}.`;
      case "wrong-start":
        return `हे गाणं ${mrLetters(keys)} पासून सुरू झालं नाही, या वेळी गुण नाही.`;
      case "repeat":
        return "पुन्हा तेच! हे गाणं आज आधीच गायलं गेलंय, या वेळी गुण नाही.";
      case "timeout":
        return "वेळ संपली, या वेळी गुण नाही.";
      case "no-line":
        return "मी नीट ऐकू शकले नाही, या वेळी गुण नाही.";
    }
  },
  unsureLine: (team) => `${team}, मला खात्री वाटली नाही… तुम्हीच बघा.`,
  overruleLine: (ok) => (ok ? "ठीक आहे, होस्टचा निर्णय: गुण मिळतो!" : "ठीक आहे, होस्टचा निर्णय: हा गुण परत."),
  finale: (w) =>
    w.length > 1
      ? `वा, सामना बरोबरीत! ${w.map((x) => x.name).join(" आणि ")} ${w.length === 2 ? "दोघेही" : "सगळेच"} विजेते. आज खूप मजा आली!`
      : `आणि आजच्या अंताक्षरीची विजेती टीम आहे... ${w[0].name}! सगळ्यांनी कमाल गायलंत, मला खूप मजा आली!`,
};

export const linesFor = (lang: Lang): AntuLines => (lang === "mr" ? MARATHI : HINDI);

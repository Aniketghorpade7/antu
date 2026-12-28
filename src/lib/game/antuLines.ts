/**
 * Antu's fixed lines (templated, no LLM): announcements and verdicts.
 * Antu is a woman: first-person verbs are always feminine (रही, गई, सकती). Tested.
 * Neutral host: lines name the team and the fact, never favour a side.
 * LLM reactions (reaction.ts) may replace the opening of a verdict; these stay as the fallback.
 */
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
  if (winners.length > 1) return `वाह, मुक़ाबला बराबरी पर! ${winners.map((w) => w.name).join(" और ")} दोनों विजेता हैं। आज बहुत मज़ा आया!`;
  return `और आज की अंताक्षरी की विजेता टीम है... ${winners[0].name}! आप सबने कमाल गाया, मुझे बहुत मज़ा आया!`;
}

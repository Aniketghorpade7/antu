/**
 * Devanagari akshara (syllable-cluster) segmentation and the Antakshari chain rule.
 *
 * We deliberately do NOT use Intl.Segmenter: whether a conjunct like क्ष is one
 * grapheme depends on the ICU/Unicode version (GB9c arrived in Unicode 15.1), so
 * browser and server could disagree. This hand-rolled parser is deterministic.
 *
 * Rule (documented game design, see README):
 *  - endKey(word): the last consonant of the final akshara, ignoring vowel signs,
 *    anusvara, chandrabindu, visarga, halant. Exception: the four "alphabet
 *    conjuncts" क्ष त्र ज्ञ श्र are taught as letters, so they are the key whole.
 *    A word ending in an independent vowel uses that vowel (long/short merged).
 *  - startKeys(word): keys this word can satisfy. A conjunct start offers the
 *    alphabet conjunct (if any) AND its first consonant, so त्रिशूल follows पत्र.
 */

const HALANT = "्";
const NUKTA = "़";

const isConsonant = (c: string) => {
  const cp = c.codePointAt(0)!;
  return (cp >= 0x0915 && cp <= 0x0939) || (cp >= 0x0958 && cp <= 0x095f) || (cp >= 0x0978 && cp <= 0x097f);
};
const isIndependentVowel = (c: string) => {
  const cp = c.codePointAt(0)!;
  return (cp >= 0x0904 && cp <= 0x0914) || cp === 0x0960 || cp === 0x0961 || (cp >= 0x0972 && cp <= 0x0977);
};
/** Matras, anusvara, chandrabindu, visarga, halant, nukta, vedic marks: attach to current akshara. */
const isCombining = (c: string) => {
  const cp = c.codePointAt(0)!;
  return (
    (cp >= 0x0900 && cp <= 0x0903) ||
    (cp >= 0x093a && cp <= 0x094f) ||
    (cp >= 0x0951 && cp <= 0x0957) ||
    cp === 0x0962 ||
    cp === 0x0963
  );
};

const ALPHABET_CONJUNCTS = ["क्ष", "त्र", "ज्ञ", "श्र"] as const;

/** Merge long/short vowel pairs so ई-ending words can be followed by इ-starting ones. */
const VOWEL_FAMILY: Record<string, string> = { "ई": "इ", "ऊ": "उ", "ॠ": "ऋ", "ऐ": "ए", "औ": "ओ" };

/** Normalise STT/user output to bare Devanagari letters. */
export function cleanWord(raw: string): string {
  return raw
    .normalize("NFD") // splits precomposed nukta letters (U+0958..) into base + nukta
    .replaceAll(NUKTA, "")
    .replace(/[^ऀ-ॿ]/g, "") // drops ZWJ/ZWNJ, Latin, spaces, punctuation
    .replace(/[।॥०-९॰]/g, "") // danda, double danda, digits, abbreviation sign
    .normalize("NFC");
}

export function segmentAksharas(raw: string): string[] {
  const word = cleanWord(raw);
  const out: string[] = [];
  let cur = "";
  for (const ch of word) {
    const startsNew = (isConsonant(ch) && !cur.endsWith(HALANT)) || isIndependentVowel(ch);
    if (startsNew && cur) {
      out.push(cur);
      cur = "";
    }
    if (isConsonant(ch) || isIndependentVowel(ch) || (isCombining(ch) && cur)) cur += ch;
  }
  if (cur) out.push(cur);
  return out;
}

const consonantsOf = (akshara: string) => [...akshara].filter(isConsonant);
const alphabetConjunctAt = (akshara: string, where: "start" | "end") => {
  const bare = consonantsOf(akshara).join(HALANT);
  return ALPHABET_CONJUNCTS.find((c) => (where === "start" ? bare.startsWith(c) : bare.endsWith(c))) ?? null;
};
const vowelKey = (akshara: string) => {
  const v = [...akshara].find(isIndependentVowel);
  return v ? (VOWEL_FAMILY[v] ?? v) : null;
};

export function endKey(word: string): string | null {
  const last = segmentAksharas(word).at(-1);
  if (!last) return null;
  const cons = consonantsOf(last);
  if (cons.length === 0) return vowelKey(last);
  return alphabetConjunctAt(last, "end") ?? cons.at(-1)!;
}

export function startKeys(word: string): string[] {
  const first = segmentAksharas(word)[0];
  if (!first) return [];
  const cons = consonantsOf(first);
  if (cons.length === 0) {
    const v = vowelKey(first);
    return v ? [v] : [];
  }
  const conj = alphabetConjunctAt(first, "start");
  return conj ? [conj, cons[0]] : [cons[0]];
}

/** Vowels that, after another syllable, are sung with a य glide: जाए = "jaa-ye", हवाई = "hawaa-yi". */
const GLIDE_VOWELS = new Set(["इ", "ए", "ऐ"]); // keys after VOWEL_FAMILY merging (ई→इ, ऐ stays)

/**
 * Every key the next word may start with. Usually just endKey(); for a word ending in
 * an independent इ/ई/ए/ऐ after another syllable, य is accepted too, because that is how
 * players hear it when sung (singing benchmark, 2026-12-26: 3 of 4 "misses" were this).
 */
export function endKeys(word: string): string[] {
  const key = endKey(word);
  if (!key) return [];
  const aksharas = segmentAksharas(word);
  const lastIsVowel = consonantsOf(aksharas.at(-1)!).length === 0;
  return lastIsVowel && aksharas.length > 1 && GLIDE_VOWELS.has(key) ? [key, "य"] : [key];
}

/** Can `next` legally follow `prev`? */
export function chains(prev: string, next: string): boolean {
  const starts = startKeys(next);
  return endKeys(prev).some((k) => starts.includes(k));
}

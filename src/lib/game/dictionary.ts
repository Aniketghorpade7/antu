import { cleanWord, startKeys } from "../akshara";

export type Difficulty = 1 | 2 | 3;
export interface Entry {
  word: string; // cleaned form (used for matching)
  display: string; // original spelling (shown and spoken)
  difficulty: Difficulty;
}

/** In-memory word list indexed by every start key a word can satisfy. Pure: no I/O. */
export class Dictionary {
  private byWord = new Map<string, Entry>();
  private byKey = new Map<string, Entry[]>();

  static fromText(text: string): Dictionary {
    const d = new Dictionary();
    for (const line of text.split(/\r?\n/)) {
      if (!line.trim() || line.startsWith("#")) continue;
      const [display, diff] = line.split("\t");
      d.add(display.trim(), (Number(diff) || 2) as Difficulty);
    }
    return d;
  }

  add(display: string, difficulty: Difficulty) {
    const word = cleanWord(display);
    if (!word || this.byWord.has(word)) return;
    const e: Entry = { word, display, difficulty };
    this.byWord.set(word, e);
    for (const k of startKeys(word)) {
      if (!this.byKey.has(k)) this.byKey.set(k, []);
      this.byKey.get(k)!.push(e);
    }
  }

  has(word: string) {
    return this.byWord.has(cleanWord(word));
  }
  get(word: string) {
    return this.byWord.get(cleanWord(word));
  }
  startingWith(key: string): readonly Entry[] {
    return this.byKey.get(key) ?? [];
  }
  get size() {
    return this.byWord.size;
  }
}

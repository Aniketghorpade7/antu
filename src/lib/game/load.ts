import "server-only";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Dictionary } from "./dictionary";

let cached: Dictionary | null = null;
/** Loaded once per server instance. File is traced into the Vercel bundle via next.config.ts. */
export function getDictionary(): Dictionary {
  cached ??= Dictionary.fromText(readFileSync(join(process.cwd(), "data", process.env.WORDLIST_FILE ?? "hi/seed-words.txt"), "utf8"));
  return cached;
}

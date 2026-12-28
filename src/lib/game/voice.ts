/** Rules for how Antu speaks, shared by fixed lines and LLM reactions. */
import type { Lang } from "./language";

// JS \b does not work on Devanagari, so word edges are explicit (letters/matras, but not the danda ।).
const L = "\\u0900-\\u0963\\u0966-\\u097F";
const before = `(?<![${L}])`;
const after = `(?![${L}])`;
const words = (ws: string[]) => new RegExp(`${before}(${ws.join("|")})${after}`);

/** Hindi: मैं … रहा/गया/सकता (Antu says रही/गई/सकती). */
export const MASCULINE_FIRST_PERSON = /(मैं|मैंने)[^।!?]*(?<![ऀ-ॣ०-ॿ])(रहा|गया|सकता|चुका|पाया)(?![ऀ-ॣ०-ॿ])/;

/** Marathi: मी … शकलो/झालो/आलो/जातो (Antu says शकले/झाले/आले/जाते). */
export const MASCULINE_FIRST_PERSON_MR = new RegExp(`मी[^.!?।]*${before}[${L}]*(लो|तो)${after}`);

export const masculineFirstPerson = (line: string, lang: Lang) => (lang === "mr" ? MASCULINE_FIRST_PERSON_MR : MASCULINE_FIRST_PERSON).test(line);

/** Everyday words that give the language away. */
const HINDI_ONLY = words(["है", "हैं", "था", "थी", "क्या", "बहुत", "आप", "मैं", "मैंने", "नहीं", "अगला", "कितना", "बढ़िया"]);
const MARATHI_ONLY = words(["आहे", "आहेत", "खूप", "तुम्ही", "तुमचा", "मी", "नाही", "काय", "झालं", "पुढचं", "आणि", "गाणं"]);

/** True when a line is clearly in the other language. */
export const wrongLanguage = (line: string, lang: Lang) => (lang === "mr" ? HINDI_ONLY : MARATHI_ONLY).test(line);

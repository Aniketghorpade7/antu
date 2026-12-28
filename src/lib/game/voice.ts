/** Rules for how Antu speaks, shared by fixed lines and LLM reactions. */

// JS \b does not work on Devanagari, so word edges are explicit (letters/matras, but not the danda ।).
export const MASCULINE_FIRST_PERSON = /(मैं|मैंने)[^।!?]*(?<![ऀ-ॣ०-ॿ])(रहा|गया|सकता|चुका|पाया)(?![ऀ-ॣ०-ॿ])/;

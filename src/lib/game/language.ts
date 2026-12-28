/** Game languages. Antu keeps one voice (Ritu); only her words and the STT/TTS language change. */
export type Lang = "hi" | "mr";

export const LANGS: Record<Lang, { code: string; native: string; english: string }> = {
  hi: { code: "hi-IN", native: "हिंदी", english: "Hindi" },
  mr: { code: "mr-IN", native: "मराठी", english: "Marathi" },
};

export const parseLang = (v: unknown): Lang => (v === "mr" ? "mr" : "hi");

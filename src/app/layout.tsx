import type { ReactNode } from "react";
import { Fraunces, Noto_Sans_Devanagari, Tiro_Devanagari_Hindi } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

// Self-hosted by next/font at build time (no request to Google from players' browsers).
const display = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-display", display: "swap" });
const displayHi = Tiro_Devanagari_Hindi({ subsets: ["devanagari"], weight: "400", style: ["normal", "italic"], variable: "--font-display-hi", display: "swap" });
const body = Noto_Sans_Devanagari({ subsets: ["devanagari", "latin"], weight: ["400", "600", "700"], variable: "--font-body", display: "swap" });

// Floating music notes behind the play area (decorative; CSS-only animation; still under reduced motion).
const NOTE_COLORS = ["#C24B6F", "#BA7517", "#1D9E75", "#D85A30", "#7F77DD", "#D4537E", "#5DCAA5", "#EF9F27"];
const NOTES = Array.from({ length: 18 }, (_, i) => ({
  ch: ["\u266A", "\u266B", "\u266C", "\u2669"][i % 4] + "\uFE0E", // text style, so CSS colour applies
  left: `${(i * 37 + 5) % 100}%`,
  top: `${(i * 53 + 11) % 90}%`,
  size: `${22 + ((i * 7) % 4) * 8}px`,
  color: NOTE_COLORS[i % NOTE_COLORS.length],
  dur: `${16 + ((i * 5) % 7) * 2}s`,
  delay: `${-((i * 3.7) % 20).toFixed(1)}s`,
  sway: `${((i % 2 ? 1 : -1) * (20 + ((i * 11) % 30)))}px`,
}));

export const metadata = { title: "Antu: your AI Antakshari anchor", description: "Antu listens, judges and hosts your Antakshari night, in Hindi" };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#FDF5EC" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="hi" className={`${display.variable} ${displayHi.variable} ${body.variable}`}>
      <body>
        <div className="notes" aria-hidden="true">
          {NOTES.map((n, i) => (
            <span key={i} style={{ left: n.left, ["--top" as string]: n.top, ["--s" as string]: n.size, ["--c" as string]: n.color, ["--d" as string]: n.dur, ["--delay" as string]: n.delay, ["--sway" as string]: n.sway }}>
              {n.ch}
            </span>
          ))}
        </div>
        {children}
        {/* Private visitor counts in the Vercel dashboard; no cookies, nothing shown on the page. */}
        <Analytics />
      </body>
    </html>
  );
}

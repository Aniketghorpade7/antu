import type { ReactNode } from "react";
import { Fraunces, Noto_Sans_Devanagari, Tiro_Devanagari_Hindi } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import "./globals.css";

// Self-hosted by next/font at build time (no request to Google from players' browsers).
const display = Fraunces({ subsets: ["latin"], style: ["normal", "italic"], variable: "--font-display", display: "swap" });
const displayHi = Tiro_Devanagari_Hindi({ subsets: ["devanagari"], weight: "400", style: ["normal", "italic"], variable: "--font-display-hi", display: "swap" });
const body = Noto_Sans_Devanagari({ subsets: ["devanagari", "latin"], weight: ["400", "600", "700"], variable: "--font-body", display: "swap" });

export const metadata = { title: "Antu: your AI Antakshari anchor", description: "Antu listens, judges and hosts your Antakshari night, in Hindi" };
export const viewport = { width: "device-width", initialScale: 1, themeColor: "#FDF5EC" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="hi" className={`${display.variable} ${displayHi.variable} ${body.variable}`}>
      <body>
        {children}
        {/* Private visitor counts in the Vercel dashboard; no cookies, nothing shown on the page. */}
        <Analytics />
      </body>
    </html>
  );
}

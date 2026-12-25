import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Antakshari Duel", description: "Voice-first Hindi word Antakshari against an AI friend" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="hi">
      <body>{children}</body>
    </html>
  );
}

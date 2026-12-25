import type { ReactNode } from "react";
import "./globals.css";

export const metadata = { title: "Antu: your AI Antakshari anchor", description: "Antu listens, judges and hosts your Antakshari night, in Hindi" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="hi">
      <body>{children}</body>
    </html>
  );
}

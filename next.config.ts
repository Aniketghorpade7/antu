import type { NextConfig } from "next";

const config: NextConfig = {
  // Ship the word list with the serverless function that reads it (Vercel file tracing).
  outputFileTracingIncludes: { "/api/turn": ["./data/**/*"] },
};
export default config;

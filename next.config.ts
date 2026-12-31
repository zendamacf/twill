import type { NextConfig } from "next";

const config: NextConfig = {
  output: "standalone",
  outputFileTracingRoot: import.meta.dirname,
  poweredByHeader: false,
  // Stops `next dev` from writing AGENTS.md. Project instructions live in CLAUDE.md.
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;

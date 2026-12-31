import type { NextConfig } from "next";

// The Content-Security-Policy changes with each request, so proxy.ts sets it.
const securityHeaders = [
  // Browsers ignore this over plain HTTP.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
];

const config: NextConfig = {
  headers: async () => [{ source: "/:path*", headers: securityHeaders }],
  output: "standalone",
  outputFileTracingRoot: import.meta.dirname,
  poweredByHeader: false,
  // Stops `next dev` from writing AGENTS.md. Project instructions live in CLAUDE.md.
  agentRules: false,
  experimental: {
    agentUpgrade: false,
    // Saving an item sends its new photos.
    serverActions: { bodySizeLimit: "10mb" },
  },
};

export default config;

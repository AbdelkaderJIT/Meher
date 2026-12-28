import type { NextConfig } from "next";

const config: NextConfig = {
  poweredByHeader: false,
  // No generated AGENTS.md: CLAUDE.md is the reference.
  agentRules: false,
  experimental: { agentUpgrade: false },
  devIndicators: { position: "bottom-right" }, // bottom-left hides "Se déconnecter"
  turbopack: { root: import.meta.dirname },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; form-action 'self'" },
          { key: "Strict-Transport-Security", value: "max-age=31536000" },
        ],
      },
    ];
  },
};

export default config;

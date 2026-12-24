import type { NextConfig } from "next";

const config: NextConfig = {
  // A folder with everything the server needs, for the Dockerfile. `npm start` works without it.
  output: process.env.STANDALONE ? "standalone" : undefined,
  poweredByHeader: false,
  agentRules: false,
  // This folder sits inside another repository. Without this, Next looks for a lockfile further up.
  turbopack: { root: import.meta.dirname },
  outputFileTracingRoot: import.meta.dirname,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
        ],
      },
    ];
  },
};

export default config;

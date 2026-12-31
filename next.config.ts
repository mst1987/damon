import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Schlankes Laufzeit-Image: nur was gebraucht wird (siehe Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  serverExternalPackages: ["web-push"],
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
        ],
      },
    ];
  },
};

export default nextConfig;

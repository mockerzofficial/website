import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Seed/dev mockups and placeholder art are generated locally by us
    // (src/lib/placeholder-art.ts) as trusted, escaped SVG — safe to allow.
    // Real product photography in production should be raster (webp/jpg).
    dangerouslyAllowSVG: true,
    contentDispositionType: "inline",
    contentSecurityPolicy: "default-src 'self'; script-src 'none'; sandbox;",
  },
};

export default nextConfig;

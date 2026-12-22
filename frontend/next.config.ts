import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Nonce-based CSP requires dynamic per-request HTML rendering, which is incompatible with
  // Cache Components / Partial Prerendering static shells.
};

export default nextConfig;

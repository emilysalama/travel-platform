import type { NextConfig } from "next";

// Browser calls go to /api on the frontend origin and are forwarded to the
// NestJS backend, so cookies stay same-origin and the backend needs no CORS.
const BACKEND_URL = process.env.BACKEND_URL ?? "http://localhost:3000";

const nextConfig: NextConfig = {
  // Turbopack's saved dev cache (.next/dev/cache) kept getting corrupted on Windows,
  // which made next dev recompile on every request. Off: only the first load after a restart is slower.
  experimental: { turbopackFileSystemCacheForDev: false },
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
};

export default nextConfig;

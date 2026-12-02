
const api = process.env.API_BASE_URL || "http://127.0.0.1:8010";
/** @type {import("next").NextConfig} */
const config = {
  poweredByHeader: false,
  output: process.env.LEXSHIELD_DESKTOP_BUILD === "1" ? "standalone" : undefined,
  devIndicators: false,
  distDir: process.env.NEXT_DIST_DIR || ".next",
  experimental: { cpus: 2, proxyClientMaxBodySize: "32mb" },
  async rewrites() {
    return [{ source: "/api/v1/:path*", destination: `${api}/api/v1/:path*` }];
  },
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "X-Frame-Options", value: "DENY" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "no-referrer" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
    ] }];
  },
};
export default config;

/** Python backend address. The browser only talks to Next.js; Next forwards /api/* to Python,
 *  so the backend can stay on 127.0.0.1 and no CORS setup is needed. */
const BACKEND_URL = process.env.BACKEND_URL || "http://127.0.0.1:8770";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // let teammates open the dev server by this PC's network address (otherwise dev scripts are blocked and the page stays empty)
  allowedDevOrigins: ["10.199.*.*", "192.168.*.*", "172.*.*.*"],
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${BACKEND_URL}/api/:path*` }];
  },
  // START on a large date range can take a while on the Python side
  experimental: { proxyTimeout: 180000 },
};

export default nextConfig;

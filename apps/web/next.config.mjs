// The browser only talks to this origin; /api/* is forwarded to the NestJS server, so auth cookies stay same-origin.
const API_URL = process.env.API_URL ?? "http://localhost:4000";
export default {
  // The wardrobe preview imports the character generator from apps/display.
  experimental: { externalDir: true },
  async rewrites() {
    return [
      { source: "/api/:path*", destination: `${API_URL}/api/:path*` },
      // The entrance screen is served by the API; these let it open from the same address as the website.
      { source: "/display/:token", destination: `${API_URL}/display/:token` },
      { source: "/display-static/:path*", destination: `${API_URL}/display-static/:path*` },
    ];
  },
};

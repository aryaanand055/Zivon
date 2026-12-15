// The browser only talks to this origin; /api/* is forwarded to the NestJS server, so auth cookies stay same-origin.
const API_URL = process.env.API_URL ?? "http://localhost:4000";
export default {
  async rewrites() { return [{ source: "/api/:path*", destination: `${API_URL}/api/:path*` }]; },
};

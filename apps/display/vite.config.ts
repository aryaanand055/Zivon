import { defineConfig } from "vite";
// Built files are served by the API under /display-static; the page itself is /display/<token>.
export default defineConfig({
  base: "/display-static/",
  server: { proxy: { "/api": "http://localhost:4000" } },
  build: { rollupOptions: { input: { main: "index.html", gym: "gym.html" } } },
});

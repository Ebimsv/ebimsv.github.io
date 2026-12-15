import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://ebimsv.github.io",
  output: "static",
  trailingSlash: "always",
  devToolbar: { enabled: false },
  server: { host: "127.0.0.1" },
});

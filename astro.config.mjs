import { realpathSync } from "node:fs";
import process from "node:process";
import { resolve } from "node:path";
import { previewWritingSlug } from "./src/data/preview-writing.ts";
import { defineConfig } from "astro/config";
import { getSiteOrigin } from "./src/data/site-origin.ts";
import { unified } from "@astrojs/markdown-remark";
import remarkMath from "remark-math";
import rehypeKatex from "rehype-katex";
import {
  articleMarkup,
  restrictedMarkdown,
} from "./src/lib/writing/markdown.ts";

const studioOrigin = process.env.STUDIO_PREVIEW_ORIGIN;
const studioPreview = /^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(
  studioOrigin ?? "",
);

export default defineConfig({
  site: getSiteOrigin(),
  output: "static",
  cacheDir: "./.astro/cache",
  vite: {
    cacheDir: ".astro/vite",
    plugins: studioPreview
      ? [
          {
            name: "studio-loopback-preview",
            configureServer(server) {
              server.middlewares.use((request, response, next) => {
                const address = server.httpServer?.address();
                if (
                  (address &&
                    typeof address === "object" &&
                    request.headers.host !== `127.0.0.1:${address.port}`) ||
                  request.headers["sec-fetch-site"] === "cross-site"
                ) {
                  response.statusCode = 403;
                  response.end("Use the loopback preview URL.");
                  return;
                }
                response.setHeader("Cache-Control", "no-store");
                response.setHeader(
                  "Content-Security-Policy",
                  `frame-ancestors ${studioOrigin}`,
                );
                response.setHeader("Referrer-Policy", "no-referrer");
                response.setHeader("X-Content-Type-Options", "nosniff");
                next();
              });
            },
          },
        ]
      : [],
    // The private preview symlinks dependencies. Allow only its checkout and
    // the static KaTeX assets Vite resolves through that symlink.
    server: {
      ...(previewWritingSlug && {
        cors: false,
        fs: {
          allow: [
            process.cwd(),
            realpathSync(resolve("node_modules/katex/dist")),
          ],
        },
      }),
      ...(studioPreview && { strictPort: true, cors: false }),
    },
  },
  image: { layout: "constrained" },
  trailingSlash: "always",
  devToolbar: { enabled: false },
  server: { host: "127.0.0.1" },
  markdown: {
    processor: unified({
      remarkPlugins: [remarkMath, restrictedMarkdown],
      rehypePlugins: [
        [
          rehypeKatex,
          { trust: false, strict: "error", maxExpand: 100, maxSize: 20 },
        ],
        articleMarkup,
      ],
    }),
    shikiConfig: {
      themes: {
        light: "github-light-high-contrast",
        dark: "github-dark-high-contrast",
      },
      defaultColor: false,
      wrap: false,
      transformers: [
        {
          line(node, number) {
            const marks =
              this.options.meta?.__raw?.match(/\{([0-9, -]+)\}/)?.[1];
            if (
              marks?.split(",").some((range) => {
                const [from, to = from] = range.trim().split("-").map(Number);
                return number >= from && number <= to;
              })
            )
              this.addClassToHast(node, "line-highlight");
          },
          pre(node) {
            node.properties.dataLanguage = this.options.lang;
          },
        },
      ],
    },
  },
});

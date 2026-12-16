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

export default defineConfig({
  site: getSiteOrigin(),
  output: "static",
  cacheDir: "./.astro/cache",
  vite: {
    cacheDir: ".astro/vite",
    // The private preview symlinks dependencies. Allow only its checkout and
    // the static KaTeX assets Vite resolves through that symlink.
    ...(previewWritingSlug && {
      server: {
        fs: {
          allow: [
            process.cwd(),
            realpathSync(resolve("node_modules/katex/dist")),
          ],
        },
      },
    }),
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

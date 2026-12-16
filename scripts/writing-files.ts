import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
} from "node:fs";
import { basename, dirname, join, resolve } from "node:path";
import { parse, stringify } from "yaml";
import {
  articleSchema,
  seriesSchema,
  taxonomySchema,
} from "../src/data/writing-schema.ts";
import type { Taxonomy } from "../src/data/writing-schema.ts";
import { analyzeMarkdown } from "../src/lib/writing/markdown.ts";
import type {
  ArticleSource,
  SeriesSource,
} from "../src/lib/writing/catalog.ts";
import { checkedMedia, isWithin } from "../src/lib/writing/media.ts";

export function parseDocument(file: string) {
  if (!lstatSync(file).isFile())
    throw new Error(`${file}: expected a regular Markdown file.`);
  const source = readFileSync(file, "utf8");
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(source);
  if (!match) throw new Error(`${file}: missing YAML frontmatter.`);
  try {
    return {
      meta: parse(match[1], { maxAliasCount: 0 }),
      body: source.slice(match[0].length),
      source,
    };
  } catch {
    throw new Error(`${file}: invalid YAML frontmatter.`);
  }
}

export function document(meta: object, body: string) {
  return `---\n${stringify(meta, { defaultStringType: "QUOTE_DOUBLE", defaultKeyType: "PLAIN" })}---\n${body}`;
}

function list(root: string, kind: "writing" | "series") {
  const parent = join(root, kind);
  if (!existsSync(parent)) return [];
  if (lstatSync(parent).isSymbolicLink())
    throw new Error(`${parent}: symlinked collections are unsupported.`);
  return readdirSync(parent, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((entry) => {
      if (!entry.isDirectory())
        throw new Error(
          `${join(parent, entry.name)}: use a slug/index.md bundle.`,
        );
      const folder = join(parent, entry.name);
      const extras = readdirSync(folder).filter(
        (name) => !["index.md", "media"].includes(name),
      );
      if (extras.length)
        throw new Error(
          `${folder}: entry bundles accept only index.md and a media directory.`,
        );
      const media = join(folder, "media");
      if (existsSync(media) && !lstatSync(media).isDirectory())
        throw new Error(`${media}: expected a regular directory.`);
      return join(folder, "index.md");
    });
}

export function readWriting(root: string): {
  articles: ArticleSource[];
  series: SeriesSource[];
} {
  return {
    articles: list(root, "writing").map((file) => {
      const { meta, body } = parseDocument(file);
      const parsed = articleSchema.safeParse(meta);
      if (!parsed.success)
        throw new Error(
          `${file}: ${parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ")}`,
        );
      return { file, data: parsed.data, body };
    }),
    series: list(root, "series").map((file) => {
      const { meta } = parseDocument(file);
      const parsed = seriesSchema.safeParse(meta);
      if (!parsed.success)
        throw new Error(
          `${file}: ${parsed.error.issues.map((issue) => `${issue.path.join(".")} ${issue.message}`).join("; ")}`,
        );
      return { file, data: parsed.data };
    }),
  };
}

export function readTaxonomy(repo: string): Taxonomy {
  return taxonomySchema.parse(
    JSON.parse(readFileSync(join(repo, "src/data/taxonomy.json"), "utf8")),
  );
}

export function projectRoutes(repo: string) {
  const routes = new Set<string>();
  const root = join(repo, "src/content/projects");
  if (!existsSync(root)) return routes;
  for (const file of readdirSync(root).filter((file) => file.endsWith(".md"))) {
    const { meta } = parseDocument(join(root, file));
    if (meta.caseStudy) routes.add(`/projects/${meta.slug}/`);
  }
  return routes;
}

export function getPrivateRoot(repo: string, location: string) {
  const root = resolve(location);
  let ancestor = root;
  while (!existsSync(ancestor)) ancestor = dirname(ancestor);
  const physical = resolve(
    realpathSync(ancestor),
    root.slice(ancestor.length).replace(/^[/\\]/, ""),
  );
  if (isWithin(repo, physical) || isWithin(physical, repo)) {
    throw new Error("Choose a private workspace outside the website checkout.");
  }
  for (let dir = physical; ; dir = dirname(dir)) {
    const git = join(dir, ".git");
    if (
      existsSync(git) &&
      (!lstatSync(git).isDirectory() || existsSync(join(git, "HEAD")))
    ) {
      throw new Error(
        "The private workspace must be outside Git repositories.",
      );
    }
    if (dir === dirname(dir)) break;
  }
  return physical;
}

export function referencedMedia(entry: ArticleSource | SeriesSource) {
  const refs = new Set<string>();
  if (entry.data.coverImage) refs.add(entry.data.coverImage.src);
  if ("body" in entry && "language" in entry.data) {
    for (const node of analyzeMarkdown(entry.body, entry.data.language).nodes) {
      if (node.url?.startsWith("./media/")) refs.add(node.url);
    }
  }
  return [...refs].map((src) => ({
    file: checkedMedia(entry.file, src),
    name: basename(src),
  }));
}

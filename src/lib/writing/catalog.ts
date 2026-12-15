import { basename, dirname } from "node:path";
import { getSiteOrigin, productionOrigin } from "../../data/site-origin.ts";
import {
  assertUnique,
  requireReference,
} from "../../data/portfolio-validation.ts";
import type {
  ArticleData,
  SeriesData,
  Taxonomy,
} from "../../data/writing-schema.ts";
import { analyzeMarkdown, safeLink } from "./markdown.ts";
import { checkedMedia, checkPublicMedia } from "./media.ts";

export type ArticleSource = { file: string; body: string; data: ArticleData };
export type SeriesSource = { file: string; data: SeriesData };
export const archivePageSize = 40;
export const articlePath = (slug: string) => `/writing/${slug}/`;
export const seriesPath = (slug: string) => `/writing/series/${slug}/`;
export const categoryPath = (id: string) => `/writing/categories/${id}/`;
export const tagPath = (id: string) => `/writing/tags/${id}/`;

export function validateWriting(
  articles: ArticleSource[],
  series: SeriesSource[],
  taxonomy: Taxonomy,
  options: {
    publicContent?: boolean;
    mediaStaging?: boolean;
    previewSlug?: string | null;
    routes?: Set<string>;
  } = {},
) {
  for (const [label, records] of [
    ["series", series],
    ["article", articles],
  ] as const) {
    assertUnique(
      records.map(({ data }) => data.id),
      `${label} ID`,
    );
    assertUnique(
      records.map(({ data }) => data.slug),
      `${label} slug`,
    );
  }
  const normalized = (label: string) =>
    label
      .normalize("NFKC")
      .toLowerCase()
      .replace(/[\p{P}\p{Z}\s]+/gu, "");
  assertUnique(
    series.map(({ data }) => normalized(data.title)),
    "series title",
  );
  for (const [label, records] of [
    ["category", taxonomy.categories],
    ["tag", taxonomy.tags],
  ] as const) {
    assertUnique(
      records.map(({ id }) => id),
      `${label} ID`,
    );
    assertUnique(
      records.map(({ label }) => normalized(label)),
      `${label} label`,
    );
  }
  assertUnique(
    articles.flatMap(({ data }) =>
      data.seriesId ? [`${data.seriesId}:${data.seriesOrder}`] : [],
    ),
    "series order",
  );

  for (const { file, data } of [...articles, ...series]) {
    if (
      basename(dirname(file)) !== data.slug ||
      basename(file) !== "index.md"
    ) {
      throw new Error(`${file}: entry must use ${data.slug}/index.md.`);
    }
    if (
      options.publicContent &&
      data.status === "draft" &&
      data.slug !== options.previewSlug
    ) {
      throw new Error(`${file}: keep drafts outside the public checkout.`);
    }
    if (data.coverImage) {
      try {
        checkedMedia(file, data.coverImage.src);
      } catch (error) {
        throw new Error(`${file}: ${data.coverImage.src}: ${String(error)}`, {
          cause: error,
        });
      }
    }
  }

  const parsed = articles.map((entry) => ({
    ...entry,
    ...analyzeMarkdown(entry.body, entry.data.language),
  }));
  const publicArticles = parsed.filter(({ data }) => data.status !== "draft");
  const routes = new Set([
    "/",
    "/about/",
    "/projects/",
    "/research/",
    "/teaching/",
    "/cv/",
    "/contact/",
    "/writing/",
    "/writing/archive/",
    "/writing/series/",
    "/rss.xml",
    "/index.html",
    "/files/Ebrahim_Mousavi_Academic_CV.pdf",
    "/files/Ebrahim_Mousavi_Industry_CV.pdf",
    ...Array.from(
      {
        length: Math.max(
          0,
          Math.ceil(
            publicArticles.filter(({ data }) => data.status === "published")
              .length / archivePageSize,
          ) - 1,
        ),
      },
      (_, index) => `/writing/archive/page/${index + 2}/`,
    ),
    ...(options.routes ?? []),
    ...publicArticles.map(({ data }) => articlePath(data.slug)),
    ...publicArticles
      .filter(({ data }) => data.status === "published")
      .flatMap(({ data }) => [
        ...(data.category ? [categoryPath(data.category)] : []),
        ...data.tags.map(tagPath),
      ]),
    ...series
      .filter(
        ({ data }) =>
          data.status === "published" &&
          publicArticles.some(
            (entry) =>
              entry.data.status === "published" &&
              entry.data.seriesId === data.id,
          ),
      )
      .map(({ data }) => seriesPath(data.slug)),
  ]);
  const origin = getSiteOrigin();

  if (options.publicContent && !options.mediaStaging)
    for (const { file, data } of series) {
      checkPublicMedia(
        file,
        new Set(data.coverImage ? [data.coverImage.src] : []),
      );
    }
  for (const { file, body, data, nodes, headings } of parsed) {
    try {
      if (data.status !== "draft" && !body.trim())
        throw new Error("Article content is empty.");
      if (data.category)
        requireReference(taxonomy.categories, data.category, "category");
      for (const tag of data.tags) requireReference(taxonomy.tags, tag, "tag");
      if (data.seriesId) {
        const group = requireReference(
          series.map(({ data }) => data),
          data.seriesId,
          "series",
        );
        if (data.status === "published" && group.status !== "published") {
          throw new Error("A published article requires a published series.");
        }
      }
      const definitions = new Map(
        nodes
          .filter((node) => node.type === "definition")
          .map((node) => [node.identifier, node.url]),
      );
      const requestedMedia = new Set(
        data.coverImage ? [data.coverImage.src] : [],
      );
      for (const node of nodes) {
        if (node.type === "html") throw new Error("Raw HTML is disabled.");
        if (node.type === "heading" && node.depth === 1)
          throw new Error("Start body headings at level two.");
        if (node.type === "code" && node.lang === "mermaid") {
          throw new Error(
            "Export Mermaid to a reviewed static SVG and include it as an image.",
          );
        }
        const target = node.url ?? definitions.get(node.identifier);
        if (node.type === "image" || node.type === "imageReference") {
          if (!node.alt?.trim())
            throw new Error("Images require alternative text.");
          if (!target) throw new Error("Missing image reference.");
          requestedMedia.add(target);
          checkedMedia(file, target);
        }
        if (
          node.type !== "link" &&
          node.type !== "linkReference" &&
          node.type !== "definition"
        )
          continue;
        if (!target || !safeLink(target))
          throw new Error(`Unsupported or missing link: ${target ?? ""}`);
        if (/^\.\/media\//.test(target)) {
          if (
            node.type !== "definition" ||
            nodes.some(
              (item) =>
                item.type === "linkReference" &&
                item.identifier === node.identifier,
            )
          )
            throw new Error("Use an embedded Markdown image for local media.");
          continue;
        }
        if (
          node.type === "definition" &&
          !nodes.some(
            (item) =>
              item.type === "linkReference" &&
              item.identifier === node.identifier,
          )
        )
          continue;
        const from = articlePath(data.slug);
        const url = new URL(target, origin + from);
        if (url.origin !== origin && url.origin !== productionOrigin) continue;
        if (
          !routes.has(url.pathname) &&
          !(data.status === "draft" && url.pathname === from)
        )
          throw new Error(`Unknown internal link: ${url.pathname}`);
        if (!url.hash) continue;
        const linked =
          url.pathname === from
            ? { headings }
            : publicArticles.find(
                (entry) => articlePath(entry.data.slug) === url.pathname,
              );
        const hash = decodeURIComponent(url.hash.slice(1));
        if (
          linked &&
          hash !== "main" &&
          !linked.headings.some(({ slug }) => slug === hash)
        ) {
          throw new Error(`Unknown article fragment: ${url.pathname}#${hash}`);
        }
      }
      if (
        options.publicContent &&
        !options.mediaStaging &&
        data.slug !== options.previewSlug
      )
        checkPublicMedia(file, requestedMedia);
    } catch (error) {
      throw new Error(
        `${file}: ${error instanceof Error ? error.message : String(error)}`,
        { cause: error },
      );
    }
  }
  return parsed;
}

export function publicationOrder(a: ArticleData, b: ArticleData) {
  return (
    (b.publishedAt ?? "").localeCompare(a.publishedAt ?? "") ||
    a.slug.localeCompare(b.slug)
  );
}

export function adjacent<T>(items: readonly T[], current: T) {
  const index = items.indexOf(current);
  return index < 0
    ? {}
    : { previous: items[index - 1], next: items[index + 1] };
}

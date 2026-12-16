import { getCollection } from "astro:content";
import { resolve } from "node:path";
import { taxonomySchema } from "../../data/writing-schema";
import taxonomyData from "../../data/taxonomy.json";
import { previewWritingSlug } from "../../data/preview-writing";
import { articlePath, publicationOrder, validateWriting } from "./catalog";

export const taxonomy = taxonomySchema.parse(taxonomyData);
export const searchMinimum = 10;
export { archivePageSize } from "./catalog";

let cachedWriting: ReturnType<typeof loadWriting> | undefined;
export function getWriting() {
  if (import.meta.env.DEV) return loadWriting();
  return (cachedWriting ??= loadWriting());
}
async function loadWriting() {
  const [articles, series, projects] = await Promise.all([
    getCollection("writing"),
    getCollection("series"),
    getCollection("projects"),
  ]);
  const preview = import.meta.env.DEV ? previewWritingSlug : null;
  const checked = validateWriting(
    articles.map((entry) => ({
      file: resolve(entry.filePath ?? ""),
      body: entry.body ?? "",
      data: entry.data,
    })),
    series.map((entry) => ({
      file: resolve(entry.filePath ?? ""),
      data: entry.data,
    })),
    taxonomy,
    {
      publicContent: true,
      previewSlug: preview,
      routes: new Set(
        projects
          .filter(({ data }) => data.caseStudy)
          .map(({ data }) => `/projects/${data.slug}/`),
      ),
    },
  );
  const summaries = new Map(
    checked.map(({ data, readingMinutes }) => [data.id, readingMinutes]),
  );
  const all = articles.map((entry) => ({
    entry,
    data: entry.data,
    href: articlePath(entry.data.slug),
    readingMinutes: summaries.get(entry.data.id) ?? 1,
    series: series.find(
      ({ data }) =>
        data.id === entry.data.seriesId && data.status === "published",
    )?.data,
  }));
  const published = all
    .filter(({ data }) => data.status === "published")
    .sort((a, b) => publicationOrder(a.data, b.data));
  const collections = series
    .filter(({ data }) => data.status === "published")
    .map(({ data, filePath }) => ({
      data,
      filePath,
      articles: published
        .filter(({ data: article }) => article.seriesId === data.id)
        .sort((a, b) => (a.data.seriesOrder ?? 0) - (b.data.seriesOrder ?? 0)),
    }))
    .filter(({ articles }) => articles.length > 0)
    .sort((a, b) => a.data.title.localeCompare(b.data.title));
  return {
    published,
    pages: all.filter(
      ({ data }) => data.status !== "draft" || data.slug === preview,
    ),
    featured: published.filter(({ data }) => data.featured),
    collections,
    categories: taxonomy.categories.filter(({ id }) =>
      published.some(({ data }) => data.category === id),
    ),
    tags: taxonomy.tags.filter(({ id }) =>
      published.some(({ data }) => data.tags.includes(id)),
    ),
  };
}

export type NativeArticle = Awaited<
  ReturnType<typeof getWriting>
>["published"][number];

export function articleDate(date: string, language: "en" | "fa" = "en") {
  return new Intl.DateTimeFormat(
    language === "fa" ? "fa-IR-u-ca-gregory" : "en",
    {
      year: "numeric",
      month: "short",
      day: "numeric",
      timeZone: "UTC",
    },
  ).format(new Date(`${date}T00:00:00Z`));
}

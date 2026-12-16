import { z } from "astro/zod";

export const writingSlug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
export const reservedArticleSlugs = new Set([
  "series",
  "categories",
  "tags",
  "archive",
  "search",
]);
const calendarDate = z.preprocess((value) => {
  if (!(value instanceof Date) || !Number.isFinite(value.getTime()))
    return value;
  const iso = value.toISOString();
  return iso.endsWith("T00:00:00.000Z") ? iso.slice(0, 10) : value;
}, z.iso.date());
const text = z.string().trim().min(1);
const https = z.url({ protocol: /^https$/ }).refine((value) => {
  const url = new URL(value);
  return !url.username && !url.password;
}, "URLs must not contain credentials.");
export const mediaPath =
  /^\.\/media\/[a-zA-Z0-9][\w.-]*\.(?:webp|avif|png|jpe?g|svg)$/i;
const coverImage = z
  .object({
    src: z.string().regex(mediaPath, "Use a local ./media/ image."),
    alt: text,
    caption: text.optional(),
    credit: text.optional(),
  })
  .strict();
const identity = {
  id: writingSlug,
  slug: writingSlug,
  title: text,
  description: text,
  featured: z.boolean().default(false),
};

export const articleSchema = z
  .object({
    ...identity,
    slug: writingSlug.refine(
      (slug) => !reservedArticleSlugs.has(slug),
      "Reserved article slug.",
    ),
    subtitle: text.optional(),
    excerpt: text.optional(),
    author: z.literal("ebrahim-mousavi").default("ebrahim-mousavi"),
    language: z.enum(["en", "fa"]).default("en"),
    status: z.enum(["draft", "published", "archived"]).default("draft"),
    publishedAt: calendarDate.optional(),
    updatedAt: calendarDate.optional(),
    coverImage: coverImage.optional(),
    category: writingSlug.optional(),
    tags: z.array(writingSlug).default([]),
    seriesId: writingSlug.optional(),
    seriesOrder: z.number().int().positive().optional(),
    canonicalUrl: https
      .refine((url) => {
        const value = new URL(url);
        return !value.hash && !value.search;
      }, "Canonical URLs cannot include a query or fragment.")
      .optional(),
    mediumUrl: https.optional(),
    seoTitle: text.optional(),
    seoDescription: text.optional(),
    sourcePlatform: text.optional(),
    sourceId: text.optional(),
    originalPublishedAt: calendarDate.optional(),
    originalUpdatedAt: calendarDate.optional(),
  })
  .strict()
  .refine(
    (entry) =>
      entry.status === "draft" || (entry.publishedAt && entry.category),
    "Published and archived articles require publishedAt and category.",
  )
  .refine(
    (entry) =>
      (entry.seriesId === undefined) === (entry.seriesOrder === undefined),
    "Supply seriesId and seriesOrder together.",
  )
  .refine(
    (entry) =>
      !entry.updatedAt ||
      (entry.publishedAt && entry.updatedAt >= entry.publishedAt),
    "updatedAt requires a publishedAt date no later than updatedAt.",
  )
  .refine(
    (entry) => new Set(entry.tags).size === entry.tags.length,
    "Article tags must be unique.",
  );

export const seriesSchema = z
  .object({
    ...identity,
    status: z.enum(["draft", "published", "archived"]).default("draft"),
    coverImage: coverImage.optional(),
  })
  .strict();

export const taxonomySchema = z
  .object({
    categories: z.array(z.object({ id: writingSlug, label: text }).strict()),
    tags: z.array(z.object({ id: writingSlug, label: text }).strict()),
  })
  .strict();

export type ArticleData = z.infer<typeof articleSchema>;
export type SeriesData = z.infer<typeof seriesSchema>;
export type Taxonomy = z.infer<typeof taxonomySchema>;

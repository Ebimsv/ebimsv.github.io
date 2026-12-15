import { z } from "astro/zod";

const slug = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const identity = {
  id: slug,
  slug,
  title: z.string().trim().min(1),
  description: z.string().trim().min(1),
  featured: z.boolean().default(false),
};

export const articleSchema = z
  .object({
    ...identity,
    subtitle: z.string().optional(),
    excerpt: z.string().optional(),
    author: slug.default("ebrahim-mousavi"),
    language: z.enum(["en", "fa"]).default("en"),
    status: z.enum(["draft", "published", "archived"]).default("draft"),
    publishedAt: z.iso.date().optional(),
    updatedAt: z.iso.date().optional(),
    coverImage: z
      .object({
        src: z.string().min(1),
        alt: z.string().min(1),
        caption: z.string().optional(),
      })
      .optional(),
    category: slug.optional(),
    tags: z.array(slug).default([]),
    seriesId: slug.optional(),
    seriesOrder: z.number().int().positive().optional(),
    canonicalUrl: z.url({ protocol: /^https?$/ }).optional(),
    mediumUrl: z.url({ protocol: /^https?$/ }).optional(),
    seoTitle: z.string().optional(),
    seoDescription: z.string().optional(),
  })
  .refine(
    (entry) =>
      entry.status !== "published" || (entry.publishedAt && entry.category),
    {
      message: "Published articles require publishedAt and category.",
    },
  )
  .refine(
    (entry) =>
      (entry.seriesId === undefined) === (entry.seriesOrder === undefined),
    {
      message: "Supply seriesId and seriesOrder together.",
    },
  )
  .refine(
    (entry) =>
      !entry.updatedAt ||
      (entry.publishedAt && entry.updatedAt >= entry.publishedAt),
    {
      message: "updatedAt requires a publishedAt date no later than updatedAt.",
    },
  );

export const seriesSchema = z.object(identity);

export const projectSchema = z.object({
  ...identity,
  technologies: z.array(z.string()).default([]),
  links: z
    .array(
      z.object({ label: z.string(), href: z.url({ protocol: /^https?$/ }) }),
    )
    .default([]),
});

export const publicationSchema = z.object({
  ...identity,
  authors: z.array(z.string().min(1)).min(1),
  status: z.enum(["published", "preprint", "in-preparation"]),
  year: z.number().int().optional(),
  venue: z.string().optional(),
  doi: z.string().optional(),
  url: z.url({ protocol: /^https?$/ }).optional(),
});

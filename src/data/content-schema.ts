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

export const projectSchema = z
  .object({
    ...identity,
    category: z.string().min(1),
    status: z.enum(["public-repository", "summary"]),
    problem: z.string().min(1),
    contribution: z.string().min(1),
    caseStudy: z.boolean().default(false),
    order: z.number().int().nonnegative().default(100),
    technologies: z.array(z.string()).default([]),
    links: z
      .array(
        z.object({ label: z.string(), href: z.url({ protocol: /^https?$/ }) }),
      )
      .default([]),
  })
  .refine(
    (entry) => entry.status !== "public-repository" || entry.links.length > 0,
    { message: "A public repository project requires a source link." },
  );

export const publicationSchema = z.object({
  ...identity,
  authors: z.array(z.string().min(1)).min(1),
  status: z.enum(["published", "preprint", "in-preparation"]),
  year: z.number().int().min(1900).max(2100),
  onlineYear: z.number().int().min(1900).max(2100).optional(),
  details: z.string().optional(),
  arxiv: z
    .string()
    .regex(/^\d{4}\.\d{4,5}$/)
    .optional(),
  venue: z.string().optional(),
  doi: z.string().optional(),
  url: z.url({ protocol: /^https?$/ }).optional(),
});

const externalLink = z.object({
  label: z.string().min(1),
  href: z.url({ protocol: /^https?$/ }),
});
const month = z.string().regex(/^\d{4}-(?:0[1-9]|1[0-2])$/);
const startEnd = { start: month, end: month.optional() };
const validPeriod = (entry: { start: string; end?: string }) =>
  !entry.end || entry.start <= entry.end;
const periodError = {
  message: "An end month must be no earlier than the start month.",
};

export const profileSchema = z.object({
  name: z.string().min(1),
  role: z.string().min(1),
  summary: z.string().min(1),
  biography: z.string().min(1),
  location: z.string().min(1),
  email: z.email(),
  collaboration: z.string().min(1),
  focus: z
    .array(
      z.object({
        title: z.string().min(1),
        description: z.string().min(1),
        reference: z.object({
          kind: z.enum(["project", "experience", "publication"]),
          id: slug,
        }),
      }),
    )
    .min(1),
  researchInterests: z
    .array(
      z.object({ title: z.string().min(1), description: z.string().min(1) }),
    )
    .min(1),
  socials: z.record(
    z.enum(["github", "scholar", "orcid", "linkedin", "medium"]),
    externalLink,
  ),
  resumes: z
    .array(
      z.object({
        id: z.enum(["academic", "industry"]),
        label: z.string().min(1),
        href: z.string().regex(/^\/files\/[\w-]+\.pdf$/),
        bytes: z.number().int().positive(),
        description: z.string().min(1),
        audience: z.string().min(1),
      }),
    )
    .length(2),
});

export const careerSchema = z.object({
  experience: z.array(
    z
      .object({
        id: slug,
        organization: z.string().min(1),
        role: z.string().min(1),
        ...startEnd,
        description: z.string().min(1),
        technologies: z.array(z.string()).default([]),
      })
      .refine(validPeriod, periodError),
  ),
  education: z.array(
    z
      .object({
        id: slug,
        degree: z.string().min(1),
        institution: z.string().min(1),
        ...startEnd,
        focus: z.string().optional(),
        thesis: z.string().min(1),
        description: z.string().optional(),
        advisor: z.string().optional(),
      })
      .refine(validPeriod, periodError),
  ),
});

export const teachingSchema = z.object({
  experience: z.array(
    z.object({
      id: slug,
      title: z.string().min(1),
      organization: z.string().min(1),
      description: z.string().min(1),
      courseId: slug,
    }),
  ),
  courses: z.array(
    z.object({
      id: slug,
      title: z.string().min(1),
      description: z.string().min(1),
      audience: z.string().min(1),
      topics: z.array(z.string()).min(1),
      prerequisites: z.string().optional(),
      outcome: z.string().min(1),
      repository: z.url({ protocol: /^https?$/ }),
    }),
  ),
  mentoring: z.object({ description: z.string().min(1) }),
});

export const featuredWritingSchema = z.object({
  description: z.string().min(1),
  entries: z.array(
    z.object({
      id: slug,
      title: z.string().min(1),
      description: z.string().min(1),
      provider: z.string().min(1),
      href: z.url({ protocol: /^https?$/ }),
    }),
  ),
});

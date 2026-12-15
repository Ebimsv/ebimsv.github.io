import { defineCollection } from "astro:content";
import { glob } from "astro/loaders";
import {
  articleSchema,
  projectSchema,
  publicationSchema,
  seriesSchema,
} from "./data/content-schema";

export const collections = {
  writing: defineCollection({
    loader: glob({ base: "./src/content", pattern: "writing/**/*.md" }),
    schema: articleSchema,
  }),
  series: defineCollection({
    loader: glob({ base: "./src/content", pattern: "series/**/*.md" }),
    schema: seriesSchema,
  }),
  projects: defineCollection({
    loader: glob({
      base: "./src/content",
      pattern: "projects/**/*.md",
      generateId: ({ entry }) => entry,
    }),
    schema: projectSchema,
  }),
  research: defineCollection({
    loader: glob({
      base: "./src/content",
      pattern: "research/**/*.md",
      generateId: ({ entry }) => entry,
    }),
    schema: publicationSchema,
  }),
};

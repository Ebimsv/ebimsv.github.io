import assert from "node:assert/strict";
import test from "node:test";
import { articleSchema } from "../../src/data/content-schema.ts";

const sample = {
  id: "example",
  slug: "example",
  title: "Example",
  description: "A short description used by the schema test.",
};

test("articles default to an English draft and explicitly support Persian", () => {
  const draft = articleSchema.parse(sample);
  assert.equal(draft.status, "draft");
  assert.equal(draft.language, "en");
  assert.equal(
    articleSchema.parse({ ...sample, language: "fa" }).language,
    "fa",
  );
});

test("published articles require a category and valid publication date", () => {
  assert.equal(
    articleSchema.safeParse({ ...sample, status: "published" }).success,
    false,
  );
  assert.equal(
    articleSchema.safeParse({
      ...sample,
      status: "published",
      category: "engineering",
      publishedAt: "2026-02-31",
    }).success,
    false,
  );
  assert.equal(
    articleSchema.safeParse({
      ...sample,
      status: "published",
      category: "engineering",
      publishedAt: "2026-12-15",
    }).success,
    true,
  );
});

test("series references are paired and update dates cannot precede publication", () => {
  assert.equal(
    articleSchema.safeParse({ ...sample, seriesOrder: 1 }).success,
    false,
  );
  assert.equal(
    articleSchema.safeParse({
      ...sample,
      seriesId: "example-series",
      seriesOrder: 1,
    }).success,
    true,
  );
  assert.equal(
    articleSchema.safeParse({
      ...sample,
      publishedAt: "2026-12-15",
      updatedAt: "2026-12-14",
    }).success,
    false,
  );
});

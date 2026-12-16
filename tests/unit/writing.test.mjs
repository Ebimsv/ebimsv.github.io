import assert from "node:assert/strict";
import test from "node:test";
import { articleSchema, seriesSchema } from "../../src/data/writing-schema.ts";
import {
  adjacent,
  publicationOrder,
  validateWriting,
} from "../../src/lib/writing/catalog.ts";
import { analyzeMarkdown, safeLink } from "../../src/lib/writing/markdown.ts";
import { validateSvg } from "../../src/lib/writing/media.ts";

const item = {
  id: "one",
  slug: "one",
  title: "One",
  description: "A title",
  category: "engineering",
};
const taxonomy = {
  categories: [{ id: "engineering", label: "Engineering" }],
  tags: [{ id: "python", label: "Python" }],
};
const source = (value = {}) => {
  const data = articleSchema.parse({ ...item, ...value });
  return {
    file: `/tmp/example/${data.slug}/index.md`,
    body: "## Intro\n\nThis is an article.",
    data,
  };
};
const series = (value = {}) => ({
  file: "/tmp/example/sequence/index.md",
  data: seriesSchema.parse({
    id: "sequence",
    slug: "sequence",
    title: "Sequence",
    description: "A sequence",
    ...value,
  }),
});

test("schemas reserve route slugs, require valid lifecycle fields and restrict provenance URLs", () => {
  for (const slug of ["series", "archive", "tags", "categories", "search"]) {
    assert.equal(articleSchema.safeParse({ ...item, slug }).success, false);
  }
  assert.equal(
    articleSchema.safeParse({ ...item, status: "archived" }).success,
    false,
  );
  assert.equal(
    articleSchema.safeParse({
      ...item,
      status: "published",
      publishedAt: "2026-02-29",
    }).success,
    false,
  );
  assert.equal(
    articleSchema.safeParse({
      ...item,
      canonicalUrl: "https://example.org/?tracking=x",
    }).success,
    false,
  );
  assert.equal(
    articleSchema.safeParse({ ...item, tags: ["python", "python"] }).success,
    false,
  );
  assert.equal(
    articleSchema.safeParse({ ...item, language: "ar" }).success,
    false,
  );
  assert.equal(series().data.status, "draft");
});

test("catalog validates uniqueness, references, series order and rejects repo drafts", () => {
  assert.throws(
    () => validateWriting([source(), source({ id: "two" })], [], taxonomy),
    /Duplicate article slug/,
  );
  assert.throws(
    () => validateWriting([source({ category: "missing" })], [], taxonomy),
    /Unknown category/,
  );
  assert.throws(
    () => validateWriting([source({ tags: ["missing"] })], [], taxonomy),
    /Unknown tag/,
  );
  assert.throws(
    () =>
      validateWriting(
        [source({ seriesId: "sequence", seriesOrder: 1 })],
        [],
        taxonomy,
      ),
    /Unknown series/,
  );
  assert.throws(
    () =>
      validateWriting(
        [
          source({ seriesId: "sequence", seriesOrder: 1 }),
          source({
            id: "two",
            slug: "two",
            seriesId: "sequence",
            seriesOrder: 1,
          }),
        ],
        [series()],
        taxonomy,
      ),
    /Duplicate series order/,
  );
  assert.throws(
    () => validateWriting([source()], [], taxonomy, { publicContent: true }),
    /outside the public checkout/,
  );
  assert.throws(
    () =>
      validateWriting(
        [
          source({
            status: "published",
            publishedAt: "2026-02-02",
            seriesId: "sequence",
            seriesOrder: 1,
          }),
        ],
        [series()],
        taxonomy,
      ),
    /requires a published series/,
  );
});

test("reading outline, time, date order, and adjacent items are deterministic", () => {
  const analyzed = analyzeMarkdown(
    "## Intro\n\nسلام دنیا\n\n### Intro\n\n" + "word ".repeat(221),
    "fa",
  );
  assert.deepEqual(
    analyzed.headings.map(({ slug }) => slug),
    ["intro", "intro-1"],
  );
  assert.equal(analyzed.readingMinutes, 2);
  const older = source({ publishedAt: "2026-02-02" }).data,
    newer = source({ id: "two", slug: "two", publishedAt: "2026-03-02" }).data;
  assert.deepEqual([older, newer].sort(publicationOrder), [newer, older]);
  assert.deepEqual(adjacent([newer, older], older), {
    previous: newer,
    next: undefined,
  });
  assert.deepEqual(adjacent([newer, older], source().data), {});
});

test("raw HTML, unsafe links, and active diagrams are rejected", () => {
  assert.equal(safeLink("javascript:alert(1)"), false);
  assert.equal(safeLink("//example.com/a"), false);
  assert.equal(safeLink("https://example.com/a"), true);
  const header =
    '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100">';
  assert.throws(
    () => validateSvg(header + "<script/></svg>"),
    /static diagram/,
  );
  assert.throws(
    () => validateSvg(header + '<path onclick="bad"/></svg>'),
    /static diagram/,
  );
  assert.doesNotThrow(() =>
    validateSvg(header + '<path d="M1 1L10 10"/></svg>'),
  );
  const entry = source();
  assert.throws(
    () =>
      validateWriting(
        [{ ...entry, body: "<div>Raw block</div>" }],
        [],
        taxonomy,
      ),
    /Raw HTML/,
  );
});

import assert from "node:assert/strict";
import test from "node:test";
import {
  careerSchema,
  projectSchema,
  publicationSchema,
} from "../../src/data/content-schema.ts";
import {
  assertUnique,
  requireReference,
} from "../../src/data/portfolio-validation.ts";

test("portfolio validation rejects repeated IDs and case-study slugs before routing", () => {
  assert.throws(
    () => assertUnique(["llm-lab", "llm-lab"], "project slug"),
    /Duplicate project slug: llm-lab/,
  );
  assert.throws(
    () => assertUnique(["msc", "msc"], "education ID"),
    /Duplicate education ID: msc/,
  );
  assert.doesNotThrow(() =>
    assertUnique(["llm-lab", "age-estimation"], "project slug"),
  );
});

test("missing references fail explicitly", () => {
  assert.throws(
    () => requireReference([{ id: "known" }], "missing", "course reference"),
    /Unknown course reference: missing/,
  );
  assert.deepEqual(
    requireReference([{ id: "known", label: "Found" }], "known", "course"),
    { id: "known", label: "Found" },
  );
});

test("invalid dates, missing provenance and malformed publication data fail validation", () => {
  const role = {
    id: "role",
    role: "Engineer",
    organization: "Example",
    description: "A role.",
  };
  assert.equal(
    careerSchema.safeParse({
      experience: [{ ...role, start: "2024-13" }],
      education: [],
    }).success,
    false,
  );
  assert.equal(
    careerSchema.safeParse({
      experience: [{ ...role, start: "2024-08", end: "2024-06" }],
      education: [],
    }).success,
    false,
  );
  const entry = {
    id: "sample",
    slug: "sample",
    title: "Sample",
    description: "A sample.",
  };
  assert.equal(
    projectSchema.safeParse({
      ...entry,
      category: "AI",
      status: "public-repository",
      problem: "The problem.",
      contribution: "The work.",
    }).success,
    false,
  );
  assert.equal(
    publicationSchema.safeParse({
      ...entry,
      authors: ["Author"],
      status: "preprint",
      year: 2026,
      arxiv: "bad",
    }).success,
    false,
  );
});

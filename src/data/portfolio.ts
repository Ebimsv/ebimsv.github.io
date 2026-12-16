import { getCollection } from "astro:content";
import careerData from "./career.json";
import teachingData from "./teaching.json";
import writingData from "./featured-writing.json";
import {
  careerSchema,
  featuredWritingSchema,
  teachingSchema,
} from "./content-schema";
import { profile } from "./profile";
import { assertUnique, requireReference } from "./portfolio-validation";

export const career = careerSchema.parse(careerData);
export const teaching = teachingSchema.parse(teachingData);
export const featuredWriting = featuredWritingSchema.parse(writingData);

export function monthLabel(date: string) {
  return new Intl.DateTimeFormat("en", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(`${date}-01T00:00:00Z`));
}

export async function getPortfolio() {
  const [projects, publications] = await Promise.all([
    getCollection("projects"),
    getCollection("research"),
  ]);
  for (const [label, entries] of [
    ["project", projects],
    ["publication", publications],
  ] as const) {
    assertUnique(
      entries.map(({ data }) => data.id),
      `${label} ID`,
    );
    assertUnique(
      entries.map(({ data }) => data.slug),
      `${label} slug`,
    );
  }
  for (const [label, records] of [
    ["experience", career.experience],
    ["education", career.education],
    ["course", teaching.courses],
    ["teaching experience", teaching.experience],
    ["writing", featuredWriting.entries],
    ["resume", profile.resumes],
  ] as const)
    assertUnique(
      records.map((record) => record.id),
      `${label} ID`,
    );
  assertUnique(
    profile.resumes.map((record) => record.href),
    "resume URL",
  );
  assertUnique(
    featuredWriting.entries.map((record) => record.href),
    "writing URL",
  );

  const targets = {
    project: projects.map(({ data }) => ({
      id: data.id,
      href: data.caseStudy
        ? `/projects/${data.slug}/`
        : `/projects/#${data.id}`,
      label: data.title,
    })),
    experience: career.experience.map(({ id, organization }) => ({
      id,
      href: `/about/#${id}`,
      label: `Work at ${organization}`,
    })),
    publication: publications.map(({ data }) => ({
      id: data.id,
      href: `/research/#${data.id}`,
      label: "Related publication",
    })),
  };
  const focus = profile.focus.map(({ reference, ...entry }) => ({
    ...entry,
    link: requireReference(
      targets[reference.kind],
      reference.id,
      reference.kind,
    ),
  }));
  const instruction = teaching.experience.map((entry) => ({
    ...entry,
    course: requireReference(
      teaching.courses,
      entry.courseId,
      "course reference",
    ),
  }));

  return {
    projects: projects.sort(
      (a, b) =>
        a.data.order - b.data.order || a.data.title.localeCompare(b.data.title),
    ),
    publications: publications.sort(
      (a, b) =>
        b.data.year - a.data.year || a.data.title.localeCompare(b.data.title),
    ),
    focus,
    instruction,
  };
}

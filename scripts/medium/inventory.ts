import { createHash } from "node:crypto";
import { lstatSync, readFileSync } from "node:fs";
import { basename, extname } from "node:path";
import {
  articleSchema,
  mediaPath,
  type ArticleData,
  type Taxonomy,
} from "../../src/data/writing-schema.ts";
import { analyzeMarkdown, safeLink } from "../../src/lib/writing/markdown.ts";
import { checkedMedia } from "../../src/lib/writing/media.ts";
import { parseDocument } from "../writing-files.ts";
import { cleanUrl, convertHtml, mediumId, mediumUrl } from "./html.ts";

export type State =
  | "Discovered"
  | "Imported"
  | "Needs Review"
  | "Ready for Publication"
  | "Published"
  | "External Only"
  | "Skipped"
  | "Failed";

type Media = Map<string, Buffer>;

function readImage(article: string, source: string, media: Media) {
  const known = source.startsWith("media/") ? "./" + source : source;
  if (!mediaPath.test(known)) return;
  try {
    const file = checkedMedia(article, known);
    if (lstatSync(file).size > 16 * 1024 * 1024) return;
    const bytes = readFileSync(file);
    const signature = (start: number, end: number) =>
      bytes.subarray(start, end).toString("ascii");
    const ext = extname(file).toLowerCase();
    const valid = {
      ".png": bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a",
      ".jpg": bytes.subarray(0, 3).toString("hex") === "ffd8ff",
      ".jpeg": bytes.subarray(0, 3).toString("hex") === "ffd8ff",
      ".webp": signature(0, 4) === "RIFF" && signature(8, 12) === "WEBP",
      ".avif": signature(4, 8) === "ftyp" && /avi[fs]/.test(signature(8, 40)),
      ".svg": ext === ".svg", // checkedMedia applies the existing static SVG allowlist.
    }[ext];
    if (!valid) return;
    const name = hash(bytes).slice(0, 24) + (ext === ".jpeg" ? ".jpg" : ext);
    media.set(name, bytes);
    return "./media/" + name;
  } catch {
    return;
  }
}
const hash = (value: string | Buffer) =>
  createHash("sha256").update(value).digest("hex");
const realDate = (value?: string) => {
  if (!value || !/^\d{4}-\d\d-\d\d(?:$|T\d\d:\d\d)/.test(value)) return;
  const day = value.slice(0, 10);
  const date = new Date(day + "T00:00:00Z");
  if (
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === day
  )
    return day;
};
const normalize = (value: string) =>
  value
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

function markdown(file: string, source: string, media: Media) {
  const hasMetadata = /^---\r?\n/.test(source);
  const front = hasMetadata ? parseDocument(file) : undefined;
  const value = front?.meta;
  if (front && (!value || typeof value !== "object" || Array.isArray(value)))
    throw new Error("Expected Markdown frontmatter mapping");
  const meta = (value ?? {}) as Record<string, unknown>;
  const field = (key: string) =>
    typeof meta[key] === "string" ? (meta[key] as string) : undefined;
  let body = front?.body ?? source;
  const h1 = body.match(/^\s*# ([^\n]+)\r?\n/);
  const title = field("title") || h1?.[1].trim();
  if (!title) throw new Error("Markdown requires a title or leading H1");
  if (h1 && title === h1[1].trim()) body = body.slice(h1[0].length);
  const parsed = analyzeMarkdown(body, "en").nodes;
  if (parsed.some((node) => node.type === "html"))
    throw new Error("Raw HTML in Markdown requires manual cleanup");
  if (parsed.some((node) => node.url && !safeLink(node.url)))
    throw new Error("Markdown links contain an unsupported destination.");
  const imageNodes = parsed.filter((node) => node.type === "image");
  const references = parsed.filter((node) => node.type === "imageReference");
  if (references.length)
    throw new Error(
      "Convert Markdown reference-style images to inline images before importing",
    );
  const assets = new Map<string, string>();
  for (const node of imageNodes) {
    const destination =
      node.alt?.trim() && readImage(file, node.url ?? "", media);
    if (!destination || !node.url)
      throw new Error(
        "Markdown images require local supported files and alternative text",
      );
    assets.set(node.url, destination);
  }
  // Only rewrite parsed inline image URL spans, leaving literal source and code untouched.
  for (const node of [...imageNodes].reverse()) {
    const { position } = node as typeof node & {
      position: { start: { offset: number }; end: { offset: number } };
    };
    const { start, end } = position;
    const fragment = body.slice(start.offset, end.offset);
    const at = fragment.lastIndexOf("](");
    const tail = fragment.slice(at + 2);
    const match = tail.match(/^\s*(?:<[^>]+>|[^\s)]+)/);
    if (at < 0 || !match)
      throw new Error("Unsupported Markdown image expression");
    body =
      body.slice(0, start.offset) +
      fragment.slice(0, at + 2) +
      assets.get(node.url!) +
      tail.slice(match[0].length) +
      body.slice(end.offset);
  }
  return {
    title,
    body,
    description: field("description"),
    subtitle: field("subtitle"),
    permalink: mediumUrl(field("mediumUrl")),
    sourceUrl: cleanUrl(field("mediumUrl")),
    sourceCanonical: cleanUrl(field("canonicalUrl")),
    originalPublished: field("originalPublishedAt"),
    originalUpdated: field("originalUpdatedAt"),
    language: field("language"),
    tags: Array.isArray(meta.tags)
      ? meta.tags.filter((tag): tag is string => typeof tag === "string")
      : [],
    originalCategory: field("category"),
    originalSeries: field("seriesId"),
    codeBlocks: parsed.filter((node) => node.type === "code").length,
    paragraphs: parsed.filter((node) => node.type === "paragraph").length,
    externalEmbeds: [],
    warnings: [],
    media: imageNodes.map((node) => ({
      url: node.url ?? "",
      alt: node.alt ?? undefined,
      local: assets.get(node.url!),
    })),
  };
}

export function scanArticle(file: string, taxonomy: Taxonomy) {
  if (!lstatSync(file).isFile() || lstatSync(file).size > 4 * 1024 * 1024)
    throw new Error("Post must be a regular file of at most 4 MiB");
  const source = readFileSync(file, "utf8");
  if (source.includes("\u0000"))
    throw new Error("Article contains invalid text bytes");
  const assets: Media = new Map();
  const html = /\.html?$/i.test(file);
  const record = html
    ? convertHtml(source, (url) => readImage(file, url, assets))
    : markdown(file, source, assets);
  const { originalCategory, originalSeries } = record;
  const name = basename(file, extname(file));
  const draft = /^draft[_-]/i.test(name);
  const originId =
    (record.permalink && mediumId(record.permalink)) ??
    name.match(/(?:[-_])([0-9a-f]{8,32})$/i)?.[1].toLowerCase();
  const explicitDate = realDate(record.originalPublished);
  const filenameDate =
    html && !draft
      ? realDate(name.match(/^(\d{4}-\d\d-\d\d)_/)?.[1])
      : undefined;
  const originalPublishedAt = explicitDate ?? filenameDate ?? undefined;
  const originalUpdatedAt = realDate(record.originalUpdated);
  const language = record.language?.toLowerCase().split("-")[0];
  const languageKnown = language === "fa" || language === "en";
  // Preserve a language explicitly present in the source. The schema needs a draft value for unknown languages.
  const fallback = /[\u0600-\u06ff]/.test(record.title) ? "fa" : "en";
  const cache = analyzeMarkdown(
    record.body,
    languageKnown ? language : fallback,
  );
  const key =
    originId ??
    hash(
      normalize(record.title) + "\n" + record.body.replace(/\s+/g, " ").trim(),
    ).slice(0, 24);
  const slug = "medium-" + key;
  const sourceTags = new Set(record.tags.map(normalize));
  const suggestedTags = taxonomy.tags
    .filter(
      ({ id, label }) =>
        sourceTags.has(normalize(id)) || sourceTags.has(normalize(label)),
    )
    .map(({ id }) => id);
  const words = [
    ...new Intl.Segmenter(languageKnown ? language : fallback, {
      granularity: "word",
    }).segment(
      cache.nodes
        .filter((node) => node.type === "text")
        .map((node) => node.value ?? "")
        .join(" "),
    ),
  ].filter((segment) => segment.isWordLike).length;
  const part =
    record.title.match(
      /^(.*?)\s*[:–—-]\s*(?:part|day|episode)\s+(\d{1,4})\b/i,
    ) ?? record.title.match(/^(.*?)\s+(?:part|day|episode)\s+(\d{1,4})\b/i);
  const warnings = [...record.warnings];
  const completeness = cache.nodes.filter(
    (node) => node.type === "paragraph",
  ).length;
  if (!record.description)
    warnings.push(
      "Description missing; replace the temporary draft description",
    );
  if (!languageKnown)
    warnings.push(
      "Source language is missing or unsupported; confirm the draft language",
    );
  if (!originalPublishedAt)
    warnings.push("Original publication date missing or unsupported");
  if (explicitDate && filenameDate && explicitDate !== filenameDate)
    warnings.push("Filename and HTML publication dates differ");
  if (!record.permalink)
    warnings.push("Original Medium permalink is not verified");
  if (record.sourceCanonical && record.sourceCanonical !== record.permalink)
    warnings.push(
      "Inspect the original canonical separately from the Medium story URL",
    );
  if (!originId)
    warnings.push(
      "No stable Medium ID; content fingerprint is the local identity",
    );
  if (record.paragraphs !== completeness)
    warnings.push(
      "Paragraph counts differ; review captions, lists, footnotes and original sections",
    );
  if (
    /\b(?:katex|mathjax|latex)\b/i.test(source) &&
    !cache.nodes.some((node) => ["math", "inlineMath"].includes(node.type))
  )
    warnings.push(
      "Math-related source markup found without a converted equation",
    );
  const data = articleSchema.parse({
    id: slug,
    slug,
    title: record.title,
    subtitle: record.subtitle,
    description: record.description || "Description pending editorial review.",
    language: languageKnown ? language : fallback,
    status: "draft",
    sourcePlatform: "medium",
    sourceId: originId ?? "fingerprint-" + key,
    originalPublishedAt,
    originalUpdatedAt,
    mediumUrl: record.permalink,
  });
  const suggestionText = normalize(
    [record.title, record.description, ...record.tags]
      .filter(Boolean)
      .join(" "),
  );
  const hints: Record<string, RegExp> = {
    "machine-learning":
      /\b(?:ml|ai|model|models|pytorch|llm|rag|neural|machine learning)\b/,
    engineering:
      /\b(?:software|deploy|deployment|architecture|typescript|python)\b/,
    research: /\b(?:paper|research|benchmark|evaluation)\b/,
  };
  const suggestedCategories = taxonomy.categories
    .filter(
      ({ id, label }) =>
        normalize(originalCategory ?? "") === normalize(id) ||
        sourceTags.has(normalize(label)) ||
        hints[id]?.test(suggestionText),
    )
    .map(({ id }) => id);
  return {
    data,
    assets,
    body: record.body,
    inventory: {
      id: slug,
      sourceId: data.sourceId,
      mediumId: originId,
      title: record.title,
      subtitle: record.subtitle,
      description: record.description,
      mediumUrl: record.permalink,
      sourceUrl: record.sourceUrl,
      sourceCanonical: record.sourceCanonical,
      originalPublishedAt,
      originalUpdatedAt,
      sourceLanguage: record.language,
      draftLanguage: data.language,
      tags: record.tags,
      originalCategory,
      originalSeries,
      suggestedCategories,
      suggestedTags,
      seriesSuggestion: part
        ? {
            title: part[1].trim(),
            order: Number(part[2]),
            evidence: "Numbered title; owner confirmation required",
          }
        : undefined,
      words,
      readingMinutes: cache.readingMinutes,
      images: record.media.length,
      media: record.media,
      codeBlocks: record.codeBlocks,
      sourceParagraphs: record.paragraphs,
      convertedParagraphs: completeness,
      externalEmbeds: record.externalEmbeds,
      sourceStatus: draft
        ? "draft"
        : html && record.originalPublished && explicitDate
          ? "published"
          : "unknown",
      warnings,
      input: basename(file),
      inputType: html ? "html" : "markdown",
      sourceDigest: hash(source),
    },
  };
}

export type Candidate = ReturnType<typeof scanArticle>;
export type RecordEntry = Partial<Candidate["inventory"]> & {
  id: string;
  input: string;
  warnings: string[];
  state: State;
  validation?: string;
};

export function matchSource(data: ArticleData, source: ArticleData) {
  return (
    data.id === source.id ||
    (data.sourcePlatform?.toLowerCase() === "medium" &&
      data.sourceId?.toLowerCase() === source.sourceId) ||
    Boolean(
      data.mediumUrl &&
      source.mediumUrl &&
      (mediumUrl(data.mediumUrl) === source.mediumUrl ||
        mediumId(mediumUrl(data.mediumUrl) ?? "") ===
          mediumId(source.mediumUrl)),
    )
  );
}

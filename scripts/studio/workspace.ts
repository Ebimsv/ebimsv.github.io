import { createHash, randomUUID } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import {
  articleSchema,
  seriesSchema,
  taxonomySchema,
  writingSlug,
  mediaPath,
} from "../../src/data/writing-schema.ts";
import { validateSvg } from "../../src/lib/writing/media.ts";
import { validateWriting } from "../../src/lib/writing/catalog.ts";
import {
  document,
  parseDocument,
  projectRoutes,
  readWriting,
} from "../writing-files.ts";

export const maxImageBytes = 8 * 1024 * 1024;
const maxDocumentBytes = 1024 * 1024;
const collectionKinds = ["writing", "series"] as const;

export class StudioError extends Error {
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new StudioError("Expected a JSON object.");
  return value as Record<string, unknown>;
}

export function field(value: unknown, label: string, max: number) {
  if (typeof value !== "string" || value.length > max || value.includes("\0"))
    throw new StudioError(`Invalid ${label}.`);
  return value;
}

export function kind(value: unknown) {
  if (value !== "writing" && value !== "series")
    throw new StudioError("Choose an article or series.");
  return value;
}

export function slug(value: unknown) {
  return writingSlug.parse(field(value, "slug or ID", 200));
}

function regular(path: string, directory = false) {
  const info = lstatSync(path, { throwIfNoEntry: false });
  if (
    !info ||
    (directory ? !info.isDirectory() : !info.isFile() || info.nlink !== 1) ||
    realpathSync(path) !== path
  )
    throw new StudioError(
      "Expected a regular file or directory at the approved path.",
      404,
    );
  return info;
}

function boundedFile(path: string, limit = maxDocumentBytes) {
  if (regular(path).size > limit)
    throw new StudioError("File exceeds the size limit.", 413);
  return path;
}

function digest(source: string) {
  return createHash("sha256").update(source).digest("hex");
}

function replaceFile(
  path: string,
  stagingRoot: string,
  contents: string,
  revision: unknown,
) {
  const temp = join(stagingRoot, `.studio-${randomUUID()}.tmp`);
  writeFileSync(temp, contents, {
    flag: "wx",
    mode: lstatSync(path).mode & 0o777,
  });
  try {
    if (digest(readFileSync(boundedFile(path), "utf8")) !== revision)
      throw new StudioError(
        "The file changed on disk. Reopen it before saving.",
        409,
      );
    renameSync(temp, path);
  } finally {
    rmSync(temp, { force: true });
  }
}

const portfolioData = ["profile", "career", "teaching"] as const;
const portfolioCollections = ["projects", "research"] as const;

export function createWorkspace(repo: string, root: string) {
  const publicRoot = join(repo, "src/content");
  const taxonomyFile = join(repo, "src/data/taxonomy.json");
  const inbox = join(root, "medium-inbox");

  function bundle(collection: unknown, key: unknown) {
    const parent = join(root, kind(collection));
    regular(parent, true);
    const folder = join(parent, slug(key));
    regular(folder, true);
    return boundedFile(join(folder, "index.md"));
  }

  function draft(collection: unknown, key: unknown) {
    const file = bundle(collection, key);
    const entry = parseDocument(file);
    const schema = collection === "series" ? seriesSchema : articleSchema;
    const meta = schema.parse(entry.meta);
    if (meta.slug !== key || meta.status !== "draft")
      throw new StudioError(
        "Only matching private draft bundles may be edited.",
      );
    const media = join(dirname(file), "media");
    const images = lstatSync(media, { throwIfNoEntry: false })
      ? (regular(media, true), readdirSync(media, { withFileTypes: true }))
          .filter(
            (item) => item.isFile() && mediaPath.test(`./media/${item.name}`),
          )
          .map(({ name }) => name)
          .sort()
      : [];
    return { meta, body: entry.body, revision: digest(entry.source), images };
  }

  function saveDraft(input: Record<string, unknown>) {
    const file = bundle(input.kind, input.slug);
    const previous = draft(input.kind, input.slug);
    const series = input.kind === "series";
    const provenance = series ? undefined : articleSchema.parse(previous.meta);
    const schema = series ? seriesSchema : articleSchema;
    const meta = schema.parse({
      ...object(input.meta),
      id: previous.meta.id,
      slug: previous.meta.slug,
      status: "draft",
      ...(!series && {
        sourcePlatform: provenance?.sourcePlatform,
        sourceId: provenance?.sourceId,
      }),
    });
    const body = series
      ? previous.body
      : field(input.body, "Markdown", maxDocumentBytes);
    const contents = document(meta, body);
    if (Buffer.byteLength(contents) > maxDocumentBytes)
      throw new StudioError("Draft exceeds the 1 MiB limit.", 413);
    replaceFile(file, root, contents, input.revision);
    return draft(input.kind, input.slug);
  }

  function uploadImage(input: Record<string, unknown>) {
    const file = bundle(input.kind, input.slug);
    draft(input.kind, input.slug);
    const name = field(input.name, "image filename", 160);
    if (!mediaPath.test(`./media/${name}`))
      throw new StudioError(
        "Use a simple PNG, JPEG, WebP, AVIF or SVG filename.",
      );
    const encoded = field(
      input.base64,
      "image data",
      Math.ceil(maxImageBytes / 3) * 4,
    );
    const bytes = Buffer.from(encoded, "base64");
    if (
      !bytes.length ||
      bytes.length > maxImageBytes ||
      bytes.toString("base64") !== encoded
    )
      throw new StudioError("Invalid image data or image exceeds 8 MiB.");
    if (/\.svg$/i.test(name)) validateSvg(bytes.toString("utf8"));
    else {
      const formatMatches =
        (/\.png$/i.test(name) &&
          bytes.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") ||
        (/\.jpe?g$/i.test(name) &&
          bytes.subarray(0, 3).toString("hex") === "ffd8ff") ||
        (/\.webp$/i.test(name) &&
          bytes.toString("ascii", 0, 4) === "RIFF" &&
          bytes.toString("ascii", 8, 12) === "WEBP") ||
        (/\.avif$/i.test(name) &&
          ["ftypavif", "ftypavis"].includes(bytes.toString("ascii", 4, 12)));
      if (!formatMatches)
        throw new StudioError("Image contents do not match the filename.");
    }
    const folder = join(dirname(file), "media");
    if (!lstatSync(folder, { throwIfNoEntry: false }))
      mkdirSync(folder, { mode: 0o700 });
    regular(folder, true);
    writeFileSync(join(folder, name), bytes, { flag: "wx", mode: 0o600 });
    return { path: `./media/${name}` };
  }

  function taxonomy() {
    const source = readFileSync(boundedFile(taxonomyFile), "utf8");
    return {
      data: taxonomySchema.parse(JSON.parse(source)),
      revision: digest(source),
    };
  }

  function saveTaxonomy(input: Record<string, unknown>) {
    const data = taxonomySchema.parse(input.data);
    for (const items of [data.categories, data.tags])
      if (new Set(items.map(({ id }) => id)).size !== items.length)
        throw new StudioError("Taxonomy IDs must be unique within each list.");
    const published = readWriting(publicRoot);
    const privateSet = readWriting(root);
    const routes = projectRoutes(repo);
    validateWriting(published.articles, published.series, data, {
      routes,
      publicContent: true,
    });
    const pending = <T extends { data: { id: string; slug: string } }>(
      local: T[],
      current: T[],
    ) =>
      local.filter(
        ({ data: entry }) =>
          !current.some(
            ({ data: pub }) => pub.id === entry.id && pub.slug === entry.slug,
          ),
      );
    validateWriting(
      [
        ...published.articles,
        ...pending(privateSet.articles, published.articles),
      ],
      [...published.series, ...pending(privateSet.series, published.series)],
      data,
      { routes },
    );
    replaceFile(
      taxonomyFile,
      dirname(taxonomyFile),
      JSON.stringify(data, null, 2) + "\n",
      input.revision,
    );
    return taxonomy();
  }

  function listInbox() {
    regular(inbox, true);
    return readdirSync(inbox, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isDirectory() ||
          (entry.isFile() && /\.(?:zip|html?|md)$/i.test(entry.name)),
      )
      .map(({ name }) => name)
      .sort();
  }

  function mediumInput(value: unknown) {
    const name = field(value, "Medium input", 255);
    if (basename(name) !== name || !listInbox().includes(name))
      throw new StudioError("Choose an input from the private Medium inbox.");
    const path = join(inbox, name);
    const info = lstatSync(path);
    regular(path, info.isDirectory());
    return path;
  }

  function dashboard() {
    const problems: string[] = [];
    const entries = [root, publicRoot].flatMap((base) =>
      collectionKinds.flatMap((collection) => {
        const parent = join(base, collection);
        if (!lstatSync(parent, { throwIfNoEntry: false })) return [];
        try {
          regular(parent, true);
          return readdirSync(parent, { withFileTypes: true }).flatMap(
            (item) => {
              try {
                if (!item.isDirectory())
                  throw new Error("Expected a bundle directory.");
                slug(item.name);
                const file = boundedFile(join(parent, item.name, "index.md"));
                const schema =
                  collection === "series" ? seriesSchema : articleSchema;
                const { meta } = parseDocument(file);
                const data = schema.parse(meta);
                if (data.slug !== item.name)
                  throw new Error("Slug must match the directory.");
                return [{ kind: collection, private: base === root, ...data }];
              } catch (error) {
                problems.push(
                  `${collection}/${item.name}: ${error instanceof Error ? error.message : error}`,
                );
                return [];
              }
            },
          );
        } catch (error) {
          problems.push(
            `${collection}: ${error instanceof Error ? error.message : error}`,
          );
          return [];
        }
      }),
    );
    return {
      entries,
      problems,
      taxonomy: taxonomy(),
      inbox: listInbox(),
      workspace: root,
    };
  }

  function portfolio() {
    const json = portfolioData.map((name) => ({
      name,
      path: `src/data/${name}.json`,
      source: readFileSync(
        boundedFile(join(repo, "src/data", `${name}.json`)),
        "utf8",
      ),
    }));
    return [
      ...json,
      ...portfolioCollections.flatMap((collection) => {
        const path = `src/content/${collection}`;
        const folder = join(repo, path);
        regular(folder, true);
        return readdirSync(folder, { withFileTypes: true })
          .filter((item) => item.isFile() && item.name.endsWith(".md"))
          .map(({ name }) => ({
            name,
            path: `${path}/${name}`,
            source: readFileSync(boundedFile(join(folder, name)), "utf8"),
          }));
      }),
    ];
  }

  mkdirSync(root, { recursive: true, mode: 0o700 });
  regular(root, true);
  if (!lstatSync(inbox, { throwIfNoEntry: false }))
    mkdirSync(inbox, { mode: 0o700 });
  regular(inbox, true);
  return {
    dashboard,
    draft,
    saveDraft,
    uploadImage,
    saveTaxonomy,
    mediumInput,
    portfolio,
  };
}

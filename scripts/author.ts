import {
  constants,
  copyFileSync,
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { randomUUID } from "node:crypto";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import { parseArgs } from "node:util";
import { createInterface } from "node:readline/promises";
import {
  articleSchema,
  seriesSchema,
  writingSlug,
} from "../src/data/writing-schema.ts";
import {
  articlePath,
  seriesPath,
  validateWriting,
} from "../src/lib/writing/catalog.ts";
import type {
  ArticleSource,
  SeriesSource,
} from "../src/lib/writing/catalog.ts";
import {
  document,
  getPrivateRoot,
  projectRoutes,
  readTaxonomy,
  readWriting,
  referencedMedia,
} from "./writing-files.ts";

const repo = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const collectionRoot = join(repo, "src/content");
const [command, ...args] = process.argv.slice(2);
const { values, positionals } = parseArgs({
  args,
  allowPositionals: true,
  strict: true,
  options: {
    title: { type: "string" },
    description: { type: "string" },
    slug: { type: "string" },
    language: { type: "string" },
    category: { type: "string" },
    tags: { type: "string" },
    series: { type: "string" },
    order: { type: "string" },
    date: { type: "string" },
    status: { type: "string" },
    template: { type: "string" },
    port: { type: "string" },
    confirm: { type: "boolean" },
    "dry-run": { type: "boolean" },
  },
});
const dryRun = values["dry-run"] ?? false;
const slug = positionals[0] ?? values.slug;
const taxonomy = readTaxonomy(repo);
const routes = projectRoutes(repo);
const publicSet = readWriting(collectionRoot);
const validate = (
  set: typeof publicSet,
  publicContent = false,
  mediaStaging = false,
) =>
  validateWriting(set.articles, set.series, taxonomy, {
    routes,
    publicContent,
    mediaStaging,
  });
const together = (privateSet: typeof publicSet) => ({
  articles: [...publicSet.articles, ...privateSet.articles],
  series: [...publicSet.series, ...privateSet.series],
});
// Publication keeps the original editable draft. Matching public IDs take precedence in validation.
const pendingEntries = <T extends ArticleSource | SeriesSource>(
  local: T[],
  approved: readonly (ArticleSource | SeriesSource)[],
) =>
  local.filter(
    ({ data }) =>
      !approved.some(
        ({ data: published }) =>
          published.id === data.id && published.slug === data.slug,
      ),
  );
const unpublished = (privateSet: typeof publicSet) =>
  together({
    articles: pendingEntries(privateSet.articles, publicSet.articles),
    series: pendingEntries(privateSet.series, publicSet.series),
  });
const today = () => new Date().toISOString().slice(0, 10);

function lookup<T extends ArticleSource | SeriesSource>(
  list: T[],
  status?: string,
): T {
  if (!slug) throw new Error("Supply an article or series slug after --.");
  const entry = list.find(({ data }) => data.slug === slug);
  if (!entry || (status && entry.data.status !== status))
    throw new Error(`No ${status ?? "matching"} entry: ${slug}`);
  return entry;
}

function makeIdentity() {
  if (!values.title || !values.description)
    throw new Error("Provide --title and --description.");
  const fallback = values.title
    .normalize("NFKD")
    .toLowerCase()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  const id = randomUUID();
  return {
    id,
    slug: writingSlug.parse(
      values.slug ?? (fallback || `article-${id.slice(0, 8)}`),
    ),
    title: values.title,
    description: values.description,
  };
}

async function approved(message: string) {
  console.log(message);
  if (dryRun) {
    console.log("Dry run: no files changed.");
    return false;
  }
  if (values.confirm) return true;
  if (!process.stdin.isTTY)
    throw new Error(
      "Confirmation required. Repeat with --confirm after reviewing the plan.",
    );
  const prompt = createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  try {
    if (
      (await prompt.question("Proceed locally? Type yes: ")).trim() !== "yes"
    ) {
      console.log("Cancelled.");
      return false;
    }
    return true;
  } finally {
    prompt.close();
  }
}

function createBundle(
  file: string,
  content: string,
  media: { file: string; name: string }[] = [],
) {
  const folder = dirname(file);
  mkdirSync(dirname(folder), { recursive: true });
  mkdirSync(folder); // An existing bundle is a conflict, even if it has no index.md.
  try {
    mkdirSync(join(folder, "media"));
    for (const item of media)
      copyFileSync(
        item.file,
        join(folder, "media", item.name),
        constants.COPYFILE_EXCL,
      );
    writeFileSync(file, content, { flag: "wx" });
  } catch (error) {
    rmSync(folder, { recursive: true, force: true });
    throw error;
  }
}

async function preview(
  entry: ArticleSource,
  privateSet: typeof publicSet,
  privateRoot: string,
) {
  const port = Number(values.port ?? 4321);
  if (!Number.isInteger(port) || port < 1024 || port > 65535)
    throw new Error("Specify a local port from 1024 to 65535.");
  const media = referencedMedia(entry);
  if (dryRun) {
    console.log(
      `Would preview ${entry.file} on localhost:${port} with ${media.length} image(s).`,
    );
    return;
  }
  const scratch = mkdtempSync(join(privateRoot, ".preview-"));
  try {
    for (const name of [
      "src",
      "public",
      "astro.config.mjs",
      "tsconfig.json",
      "package.json",
    ]) {
      cpSync(join(repo, name), join(scratch, name), { recursive: true });
    }
    symlinkSync(
      join(repo, "node_modules"),
      join(scratch, "node_modules"),
      "dir",
    );
    const group = privateSet.series.find(
      ({ data }) => data.id === entry.data.seriesId,
    );
    if (
      group &&
      !publicSet.series.some(({ data }) => data.id === group.data.id)
    ) {
      const file = join(
        scratch,
        "src/content/series",
        group.data.slug,
        "index.md",
      );
      createBundle(
        file,
        document({ ...group.data, status: "published", featured: false }, ""),
        referencedMedia(group),
      );
    }
    createBundle(
      join(scratch, "src/content/writing", entry.data.slug, "index.md"),
      document(entry.data, entry.body),
      media,
    );
    writeFileSync(
      join(scratch, "src/data/preview-writing.ts"),
      `export const previewWritingSlug: string | null = ${JSON.stringify(entry.data.slug)};\n`,
    );
    console.log(
      `Private preview: http://127.0.0.1:${port}${articlePath(entry.data.slug)}\nStop with Ctrl+C.`,
    );
    const previewEnv: NodeJS.ProcessEnv = {
      ...process.env,
      ASTRO_TELEMETRY_DISABLED: "1",
      SITE_INDEXING: "preview",
    };
    delete previewEnv.CONTACT_FORMSPREE_ID;
    const child = spawn(
      process.execPath,
      [
        join(repo, "node_modules/astro/bin/astro.mjs"),
        "dev",
        "--ignore-lock",
        "--host",
        "127.0.0.1",
        "--port",
        String(port),
      ],
      {
        cwd: scratch,
        stdio: "inherit",
        env: previewEnv,
      },
    );
    const stop = () => child.kill("SIGTERM");
    process.once("SIGINT", stop);
    process.once("SIGTERM", stop);
    try {
      await new Promise<void>((resolve, reject) => {
        child.once("error", reject);
        child.once("exit", (code) =>
          code && code !== 143
            ? reject(new Error(`Preview exited with code ${code}.`))
            : resolve(),
        );
      });
    } finally {
      process.removeListener("SIGINT", stop);
      process.removeListener("SIGTERM", stop);
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
}

async function main() {
  validate(publicSet, true);
  if (command === "content:check") {
    console.log(
      `Public content validated: ${publicSet.articles.length} article(s), ${publicSet.series.length} series.`,
    );
    return;
  }
  if (command === "post:archive") {
    const entry = lookup(publicSet.articles, "published");
    const previous = readFileSync(entry.file, "utf8");
    const data = articleSchema.parse({ ...entry.data, status: "archived" });
    validate(
      {
        ...publicSet,
        articles: publicSet.articles.map((item) =>
          item === entry ? { ...entry, data } : item,
        ),
      },
      true,
    );
    if (
      await approved(
        `Archive ${entry.file}; keep ${articlePath(data.slug)} and remove discovery and feed entries.`,
      )
    ) {
      const temp = join(dirname(entry.file), `.${randomUUID()}.tmp`);
      writeFileSync(temp, document(data, entry.body), { flag: "wx" });
      try {
        if (readFileSync(entry.file, "utf8") !== previous)
          throw new Error("Article changed while awaiting confirmation.");
        renameSync(temp, entry.file);
      } finally {
        rmSync(temp, { force: true });
      }
      console.log("Archived locally.");
    }
    return;
  }

  const privateRoot = getPrivateRoot(
    repo,
    process.env.WRITING_WORKSPACE ||
      join(homedir(), ".local", "share", "ebimsv-writing"),
  );
  const privateSet = readWriting(privateRoot);
  if (command === "post:new" || command === "series:new") {
    const isSeries = command === "series:new";
    const identity = makeIdentity();
    const file = join(
      privateRoot,
      isSeries ? "series" : "writing",
      identity.slug,
      "index.md",
    );
    if (existsSync(dirname(file)))
      throw new Error(`Entry already exists: ${file}`);
    const set = unpublished(privateSet);
    const template = values.template ?? "technical";
    if (!["technical", "research", "tutorial"].includes(template))
      throw new Error("Choose technical, research, or tutorial.");
    const body = isSeries
      ? ""
      : readFileSync(join(repo, "scripts/templates", `${template}.md`), "utf8");
    const data = isSeries
      ? seriesSchema.parse(identity)
      : articleSchema.parse({
          ...identity,
          language: values.language,
          category: values.category,
          tags: values.tags
            ?.split(",")
            .map((tag) => tag.trim())
            .filter(Boolean),
          seriesId: values.series,
          seriesOrder:
            values.order === undefined ? undefined : Number(values.order),
        });
    if (isSeries) set.series.push({ file, data: seriesSchema.parse(data) });
    else set.articles.push({ file, data: articleSchema.parse(data), body });
    validate(set);
    if (!dryRun) {
      mkdirSync(privateRoot, { recursive: true, mode: 0o700 });
      createBundle(file, document(data, body));
    }
    console.log(
      `${dryRun ? "Would create" : "Created"} private draft: ${file}`,
    );
    return;
  }

  if (command === "post:list") {
    const set = together(privateSet);
    const shown = set.articles.filter(
      ({ data }) =>
        (!values.status || data.status === values.status) &&
        (!values.series || data.seriesId === values.series),
    );
    if (!shown.length) console.log("No matching articles.");
    else
      console.table(
        shown.map(({ data, file }) => ({
          title: data.title,
          slug: data.slug,
          status: data.status,
          category: data.category ?? "",
          series: data.seriesId ?? "",
          published: data.publishedAt ?? "",
          file,
        })),
      );
    return;
  }
  if (command === "post:validate") {
    const set = unpublished(privateSet);
    if (slug) lookup(set.articles);
    validate(set);
    console.log(
      slug
        ? `Validated ${slug}; cross-entry constraints also checked.`
        : "All articles and series validated.",
    );
    return;
  }
  if (command === "post:preview") {
    const entry = lookup(privateSet.articles, "draft");
    validate({
      ...publicSet,
      articles: [...publicSet.articles, entry],
      series: [
        ...publicSet.series,
        ...pendingEntries(privateSet.series, publicSet.series),
      ],
    });
    await preview(entry, privateSet, privateRoot);
    return;
  }
  if (command === "post:publish" || command === "series:publish") {
    const isSeries = command === "series:publish";
    const kind = isSeries ? "series" : "writing";
    const entry = isSeries
      ? lookup(privateSet.series, "draft")
      : lookup(privateSet.articles, "draft");
    const file = join(collectionRoot, kind, entry.data.slug, "index.md");
    if (existsSync(dirname(file)))
      throw new Error(`Entry already exists: ${file}`);
    const set = {
      articles: [...publicSet.articles],
      series: [...publicSet.series],
    };
    // Verify the draft’s real assets before copying into the proposed bundle.
    const media = referencedMedia(entry);
    const body =
      "body" in entry && typeof entry.body === "string" ? entry.body : "";
    const data = isSeries
      ? seriesSchema.parse({ ...entry.data, status: "published" })
      : articleSchema.parse({
          ...entry.data,
          status: "published",
          publishedAt: values.date || today(),
        });
    if (isSeries)
      set.series.push({ file: entry.file, data: seriesSchema.parse(data) });
    else
      set.articles.push({
        file: entry.file,
        body,
        data: articleSchema.parse(data),
      });
    validate(set, true, true);

    const path = isSeries ? seriesPath(data.slug) : articlePath(data.slug);
    if (
      await approved(
        `Prepare ${path} locally from ${entry.file}\nDestination: ${file}\nMedia: ${media.map(({ name }) => name).join(", ") || "none"}`,
      )
    ) {
      createBundle(file, document(data, body), media);
      try {
        validate(readWriting(collectionRoot), true);
      } catch (error) {
        rmSync(dirname(file), { recursive: true, force: true });
        throw error;
      }
      console.log(
        "Prepared locally. Your private draft and its images remain in the private workspace.",
      );
    }
    return;
  }

  throw new Error(
    "Use post:new, post:list, post:validate, post:preview, post:publish, post:archive, series:new, series:publish or content:check.",
  );
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
});

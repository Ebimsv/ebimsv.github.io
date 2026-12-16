import { spawnSync } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { basename, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { validateWriting } from "../src/lib/writing/catalog.ts";
import { mediumId, mediumUrl } from "./medium/html.ts";
import {
  matchSource,
  scanArticle,
  type Candidate,
  type RecordEntry,
} from "./medium/inventory.ts";
import {
  document,
  getPrivateRoot,
  projectRoutes,
  readTaxonomy,
  readWriting,
  referencedMedia,
} from "./writing-files.ts";

const repo = realpathSync(fileURLToPath(new URL("../", import.meta.url)));
const taxonomy = readTaxonomy(repo);
const root = getPrivateRoot(
  repo,
  process.env.WRITING_WORKSPACE ||
    join(homedir(), ".local/share/ebimsv-writing"),
);
const privateData = join(root, "medium");
const inventoryFile = join(privateData, "inventory.json");

function stat(path: string) {
  return lstatSync(path, { throwIfNoEntry: false });
}

function directory(path: string, create = false) {
  if (create) mkdirSync(path, { recursive: true, mode: 0o700 });
  if (!stat(path)?.isDirectory() || realpathSync(path) !== path)
    throw new Error(
      "Expected a real, non-symlink directory in the private workspace or input.",
    );
  return path;
}

// eslint-disable-next-line no-unused-vars -- callback signature
function scanFiles(input: string, consumer: (names: string[]) => void) {
  const path = resolve(input);
  const info = stat(path);
  if (!info || info.isSymbolicLink() || realpathSync(path) !== path)
    throw new Error("Use a regular input file or directory without symlinks.");
  getPrivateRoot(
    repo,
    info.isDirectory() && basename(path) !== "posts"
      ? join(path, "posts")
      : path,
  );
  if (info.isFile() && /\.(html?|md)$/i.test(path)) return consumer([path]);
  let scratch: string | undefined;
  try {
    let posts: string;
    if (info.isDirectory()) {
      posts = directory(
        basename(path) === "posts" ? path : join(path, "posts"),
      );
    } else if (info.isFile() && /\.zip$/i.test(path)) {
      directory(root, true);
      scratch = mkdtempSync(join(root, ".medium-extract-"));
      const result = spawnSync(
        "python3",
        [join(repo, "scripts/medium/archive.py"), path, scratch],
        { encoding: "utf8", timeout: 60000 },
      );
      if (result.error || result.status !== 0)
        throw new Error(
          result.stderr?.trim() ||
            "ZIP processing failed; Python 3 and a readable Medium export are required.",
        );
      posts = scratch;
    } else {
      throw new Error(
        "Choose a Medium ZIP, export folder, posts directory, or local HTML/Markdown file.",
      );
    }
    const entries = readdirSync(posts, { withFileTypes: true });
    if (entries.length > 20000)
      throw new Error("Post directory contains too many entries.");
    const names = entries
      .filter((entry) => /\.(html?|md)$/i.test(entry.name))
      .map((entry) => join(posts, entry.name))
      .sort();
    if (!names.length) throw new Error("No story files found.");
    let bytes = 0;
    for (const file of names) bytes += stat(file)?.size ?? 0;
    if (bytes > 160 * 1024 * 1024)
      throw new Error("Post folder exceeds the input size limit.");
    consumer(names);
  } finally {
    if (scratch) rmSync(scratch, { recursive: true, force: true });
  }
}

function loadInventory(): RecordEntry[] {
  if (!stat(privateData)) return [];
  directory(privateData);
  const info = stat(inventoryFile);
  if (!info) return [];
  if (!info.isFile() || info.size > 32 * 1024 * 1024)
    throw new Error(
      "Private inventory must be a regular JSON file of at most 32 MiB.",
    );
  const data = JSON.parse(readFileSync(inventoryFile, "utf8"));
  if (data.version !== 1 || !Array.isArray(data.articles))
    throw new Error("Unsupported inventory format.");
  return data.articles;
}

function writePrivate(name: string, contents: string) {
  directory(privateData, true);
  const file = join(privateData, name);
  const temp = join(privateData, ".report-" + randomUUID());
  try {
    writeFileSync(temp, contents, { flag: "wx", mode: 0o600 });
    renameSync(temp, file);
  } finally {
    rmSync(temp, { force: true });
  }
}

function save(records: RecordEntry[]) {
  writePrivate(
    "inventory.json",
    JSON.stringify({ version: 1, articles: records }, null, 2) + "\n",
  );
}

const writeBundle = (candidate: Candidate) => {
  directory(root, true);
  const collection = directory(join(root, "writing"), true);
  const destination = join(collection, candidate.data.slug);
  if (stat(destination))
    throw new Error("A draft directory already exists for the selected slug.");
  const temp = mkdtempSync(join(root, ".medium-bundle-"));
  try {
    const media = join(temp, "media");
    mkdirSync(media, { mode: 0o700 });
    for (const [name, bytes] of candidate.assets)
      writeFileSync(join(media, name), bytes, { flag: "wx", mode: 0o600 });
    writeFileSync(
      join(temp, "index.md"),
      document(candidate.data, candidate.body),
      { flag: "wx", mode: 0o600 },
    );
    renameSync(temp, destination);
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
};

const seriesReport = (records: RecordEntry[]) => {
  const groups = new Map<
    string,
    { title: string; parts: Map<number, string[]> }
  >();
  for (const { id, seriesSuggestion, state } of records) {
    if (
      state === "Skipped" ||
      !seriesSuggestion?.title ||
      seriesSuggestion.order < 1
    )
      continue;
    const { title, order } = seriesSuggestion;
    const key = title.toLowerCase().replace(/\s+/g, " ").trim();
    const group = groups.get(key) ?? { title, parts: new Map() };
    const ids = group.parts.get(order) ?? [];
    if (!ids.includes(id)) ids.push(id);
    group.parts.set(order, ids);
    groups.set(key, group);
  }
  return [...groups.values()].map(({ title, parts }) => {
    const orders = [...parts.keys()].sort((a, b) => a - b);
    return {
      title,
      parts: Object.fromEntries(parts),
      duplicates: orders.filter((part) => parts.get(part)!.length > 1),
      missingThroughLastObserved: Array.from(
        { length: orders.at(-1) ?? 0 },
        (_, i) => i + 1,
      ).filter((i) => !parts.has(i)),
      state: "Proposed, pending owner review",
    };
  });
};

function csvCell(value: unknown) {
  const string = Array.isArray(value) ? value.join(" | ") : String(value ?? "");
  const safe =
    /^[\s\uFEFF]*[=+@-]/.test(string) || /^[\t\r\n]/.test(string)
      ? "'" + string
      : string;
  return '"' + safe.replaceAll('"', '""') + '"';
}

function externalRecords() {
  const registry = JSON.parse(
    readFileSync(join(repo, "src/data/featured-writing.json"), "utf8"),
  );
  return registry.entries.flatMap(
    (entry: { href: string; title: string; description?: string }) => {
      const url = mediumUrl(entry.href);
      const id = url && mediumId(url);
      return url && id
        ? [
            {
              id: "medium-" + id,
              input: "Existing external registry",
              title: entry.title,
              mediumUrl: url,
              mediumId: id,
              description: entry.description,
              state: "External Only" as const,
              warnings: [],
            },
          ]
        : [];
    },
  ) as RecordEntry[];
}

function run() {
  const [command, ...args] = process.argv.slice(2);
  const { positionals, values } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      id: { type: "string", multiple: true },
      all: { type: "boolean" },
      confirm: { type: "boolean" },
      "dry-run": { type: "boolean" },
      save: { type: "boolean" },
      ready: { type: "boolean" },
    },
  });
  if (
    !["scan", "import", "review", "validate", "status", "report"].includes(
      command,
    )
  )
    throw new Error(
      "Use medium:scan, medium:import, medium:review, medium:validate, medium:status or medium:report.",
    );
  const supported: Record<string, string[]> = {
    scan: ["save"],
    import: ["confirm", "dry-run", "id", "all"],
    review: [],
    validate: ["ready", "confirm"],
    status: [],
    report: [],
  };
  if (
    Object.keys(values).some((flag) => !supported[command].includes(flag)) ||
    positionals.length !==
      (["scan", "import", "review", "validate"].includes(command) ? 1 : 0)
  )
    throw new Error(
      "Unexpected flags or arguments. See docs/medium-migration.md.",
    );
  const [input] = positionals;
  const records = new Map(externalRecords().map((entry) => [entry.id, entry]));
  for (const entry of loadInventory()) records.set(entry.id, entry);
  const publicSet = readWriting(join(repo, "src/content"));
  const privateSet = readWriting(root);
  const selectedIds = new Set(values.id ?? []);
  const finish = (items: RecordEntry[]) => {
    for (const item of items) records.set(item.id, item);
    return [...records.values()];
  };
  const bundleHash = (entry: (typeof privateSet.articles)[number]) => {
    const hash = createHash("sha256").update(readFileSync(entry.file));
    for (const { file, name } of referencedMedia(entry).sort((a, b) =>
      a.name.localeCompare(b.name),
    ))
      hash.update(name).update(readFileSync(file));
    return hash.digest("hex");
  };
  const approvedDigests = new Map<string, string>();
  for (const entry of records.values()) {
    const pub = publicSet.articles.find(
      ({ data }) =>
        data.id === entry.id ||
        (entry.sourceId &&
          data.sourcePlatform === "medium" &&
          data.sourceId === entry.sourceId),
    );
    const draft = privateSet.articles.find(({ data }) => data.id === entry.id);
    if (pub) entry.state = "Published";
    else if (draft) {
      if (entry.state === "Ready for Publication" && entry.validation) {
        try {
          if (bundleHash(draft) === entry.validation)
            approvedDigests.set(entry.id, entry.validation);
        } catch {
          // Missing or changed media invalidate the previous review.
        }
      }
      if (!approvedDigests.has(entry.id))
        entry.state = entry.warnings.length ? "Needs Review" : "Imported";
    } else if (
      [
        "Published",
        "Imported",
        "Needs Review",
        "Ready for Publication",
      ].includes(entry.state)
    )
      entry.state = "Discovered";
  }

  if (command === "review" || command === "validate") {
    const record = records.get(input);
    const entry = privateSet.articles.find(({ data }) =>
      [data.slug, data.id, data.sourceId].includes(input),
    );
    if (command === "review" && record && !entry) {
      console.log(JSON.stringify(record, null, 2));
      return;
    }
    if (!entry || entry.data.sourcePlatform !== "medium")
      throw new Error("No matching imported Medium draft.");
    if (command === "review") {
      console.log(
        JSON.stringify(
          {
            record,
            draft: entry.data,
            path: entry.file,
            originalInput: record?.input,
          },
          null,
          2,
        ),
      );
      return;
    }
    const remaining = privateSet.articles.filter(
      ({ data }) =>
        !publicSet.articles.some(
          (pub) => pub.data.id === data.id || pub.data.slug === data.slug,
        ),
    );
    const series = [
      ...publicSet.series,
      ...privateSet.series.filter(
        ({ data }) =>
          !publicSet.series.some(
            (pub) => pub.data.id === data.id || pub.data.slug === data.slug,
          ),
      ),
    ];
    const articles = [...publicSet.articles, ...remaining];
    // Validate the privately retained source even when an approved copy already exists.
    const eligible =
      entry.data.category &&
      entry.data.description !== "Description pending editorial review.";
    if (values.ready && (!eligible || !values.confirm))
      throw new Error(
        "Readiness requires a reviewed category and description plus --ready --confirm.",
      );
    validateWriting(
      articles.some((source) => source === entry)
        ? articles
        : [...articles.filter(({ data }) => data.id !== entry.data.id), entry],
      series,
      taxonomy,
      { routes: projectRoutes(repo) },
    );
    const digest = bundleHash(entry);
    if (values.ready) {
      if (!record)
        throw new Error(
          "Scan or import the original to establish its inventory record.",
        );
      if (
        entry.data.seriesId &&
        !publicSet.series.some(
          ({ data }) =>
            data.id === entry.data.seriesId && data.status === "published",
        )
      )
        throw new Error(
          "Prepare the referenced series before marking the article ready.",
        );
      record.state = "Ready for Publication";
      record.validation = digest;
      save([...records.values()]);
    }
    console.log(
      `${entry.data.slug}: validated${values.ready ? " and marked ready" : ""}. Content remains private.`,
    );
    return;
  }

  if (command === "status" || command === "report") {
    const articles = [...records.values()];
    const summary: Partial<Record<RecordEntry["state"], number>> = {};
    for (const article of articles)
      summary[article.state] = (summary[article.state] ?? 0) + 1;
    const report = { summary, series: seriesReport(articles), articles };
    if (command === "report") {
      const columns = [
        "id",
        "title",
        "state",
        "sourceId",
        "mediumUrl",
        "sourceUrl",
        "sourceCanonical",
        "originalPublishedAt",
        "originalUpdatedAt",
        "sourceLanguage",
        "tags",
        "originalCategory",
        "originalSeries",
        "words",
        "readingMinutes",
        "images",
        "codeBlocks",
        "externalEmbeds",
        "warnings",
      ] as const;
      const rows = articles.map((article) =>
        columns.map((column) => csvCell(article[column])).join(","),
      );
      writePrivate("report.json", JSON.stringify(report, null, 2) + "\n");
      writePrivate(
        "report.csv",
        columns.join(",") + "\r\n" + rows.join("\r\n") + "\r\n",
      );
      console.log(JSON.stringify({ summary, path: privateData }, null, 2));
    } else console.log(JSON.stringify(report, null, 2));
    return;
  }

  const importing = command === "import";
  const writing = importing && !values["dry-run"];
  if (importing && Boolean(values.all) === Boolean(selectedIds.size))
    throw new Error("Select --all or one or more --id values.");
  if (writing && !values.confirm)
    throw new Error("Import requires --confirm, or use --dry-run.");

  const results: RecordEntry[] = [];
  const discovered = new Set<string>();
  const bundles = [...publicSet.articles, ...privateSet.articles];
  const canonicalOwners = new Map<string, string>();
  // Process one post at a time so archive size does not set the memory footprint.
  scanFiles(input, (files) => {
    for (const file of files) {
      let id =
        "failed-" +
        createHash("sha256").update(basename(file)).digest("hex").slice(0, 12);
      try {
        if (stat(file)?.isSymbolicLink())
          throw new Error("Symbolic link inputs are unsupported.");
        const candidate = scanArticle(file, taxonomy);
        id = candidate.inventory.id;
        const { data, inventory } = candidate;
        const keys = [id, data.sourceId].filter((key): key is string =>
          Boolean(key),
        );
        const selected =
          !importing || values.all || keys.some((key) => selectedIds.has(key));
        if (!selected) continue;
        keys.forEach((key) => discovered.add(key));
        const previous = records.get(id);
        if (canonicalOwners.has(id)) {
          const first = results.find(
            (record) =>
              record.id === id && record.input === canonicalOwners.get(id),
          );
          first?.warnings.push(
            "Duplicate source identity in input; later copy skipped",
          );
          results.push({
            ...inventory,
            id:
              id +
              "-duplicate-" +
              createHash("sha256")
                .update(basename(file))
                .digest("hex")
                .slice(0, 12),
            state: "Skipped",
            warnings: ["Duplicate source identity in input"],
          });
          continue;
        }
        canonicalOwners.set(id, inventory.input);
        const existing = bundles.find(({ data: current }) =>
          matchSource(current, data),
        );
        let state: RecordEntry["state"] = "Discovered";
        const warnings = [...inventory.warnings];
        if (existing) {
          state =
            existing.data.status === "draft"
              ? warnings.length
                ? "Needs Review"
                : "Imported"
              : "Published";
          if (state !== "Published" && approvedDigests.has(id))
            state = "Ready for Publication";
          if (
            previous?.sourceDigest &&
            previous.sourceDigest !== inventory.sourceDigest
          )
            warnings.push(
              "Source changed since the prior scan; existing draft was preserved",
            );
        } else if (
          bundles.some(({ data: current }) => current.slug === data.slug)
        ) {
          throw new Error("Slug is already in use by a different entry.");
        } else if (writing) {
          writeBundle(candidate);
          bundles.push({
            data,
            body: candidate.body,
            file: join(root, "writing", data.slug, "index.md"),
          });
          state = warnings.length ? "Needs Review" : "Imported";
        }
        results.push({
          ...inventory,
          state,
          warnings,
          validation: approvedDigests.get(id),
        });
      } catch (error) {
        if (importing && !values.all && !selectedIds.has(id)) continue;
        results.push({
          id,
          input: basename(file),
          state: "Failed",
          warnings: [error instanceof Error ? error.message : "Import failed."],
        });
      }
    }
  });
  if (writing || values.save) save(finish(results));
  console.log(
    JSON.stringify(
      {
        dryRun: Boolean(values["dry-run"]),
        series: seriesReport(results),
        articles: results,
      },
      null,
      2,
    ),
  );
  const missing = [...selectedIds].filter((id) => !discovered.has(id));
  if (missing.length || results.some((entry) => entry.state === "Failed")) {
    if (missing.length)
      console.error(
        "Selected IDs missing or unreadable: " + missing.join(", "),
      );
    process.exitCode = 1;
  }
}

let lock: string | undefined;
try {
  if (
    process.argv.includes("--save") ||
    process.argv[2] === "report" ||
    (process.argv.includes("--confirm") && !process.argv.includes("--dry-run"))
  ) {
    directory(root, true);
    const path = join(root, ".medium-operation");
    try {
      mkdirSync(path, { mode: 0o700 });
    } catch (error) {
      if (stat(path))
        throw new Error(
          "Another migration operation holds the private workspace lock.",
          { cause: error },
        );
      throw error;
    }
    lock = path;
  }
  run();
} catch (error) {
  console.error(error instanceof Error ? error.message : "Migration failed.");
  process.exitCode = 1;
} finally {
  if (lock) rmSync(lock, { recursive: true });
}

import console from "node:console";
import { readdir, readFile, rm } from "node:fs/promises";
import process from "node:process";
import { join, resolve } from "node:path";
import { createIndex } from "pagefind";

const output = resolve(process.argv[2] ?? "dist");
const writing = join(output, "writing");
const entries = await readdir(writing, { withFileTypes: true });
const indexPath = join(output, "pagefind");
// Rebuild from the approved HTML set so old index shards cannot survive archiving.
await rm(indexPath, { recursive: true, force: true });
const pages = [];
for (const entry of entries) {
  if (
    !entry.isDirectory() ||
    ["archive", "categories", "series", "tags"].includes(entry.name)
  )
    continue;
  const content = await readFile(
    join(writing, entry.name, "index.html"),
    "utf8",
  );
  if (/<article\b[^>]*\bdata-writing-published(?:=|[\s>])/.test(content)) {
    pages.push({ url: `/writing/${entry.name}/`, content });
  }
}
if (pages.length > 0) {
  const created = await createIndex({ forceLanguage: "en" });
  if (!created.index || created.errors.length)
    throw new Error(created.errors.join("; "));
  const index = created.index;
  try {
    for (const page of pages) {
      const result = await index.addHTMLFile(page);
      if (result.errors.length) throw new Error(result.errors.join("; "));
    }
    const written = await index.writeFiles({ outputPath: indexPath });
    if (written.errors.length) throw new Error(written.errors.join("; "));
  } finally {
    await index.deleteIndex();
  }
}
console.log(`Pagefind: ${pages.length} published article(s).`);

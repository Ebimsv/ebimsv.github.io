import { createHash } from "node:crypto";
import console from "node:console";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import process from "node:process";
import { URL } from "node:url";
import { parse } from "parse5";

const root = process.argv[2] ?? "dist-release";
const nginx = await readFile(new URL("./site.conf", import.meta.url), "utf8");
const directive = nginx.match(/\bscript-src ([^;"]+)/)?.[1];
if (!directive?.includes("'self'"))
  throw new Error("Missing script-src policy");

function* traverse(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* traverse(child);
}

let count = 0;
for (const entry of await readdir(root, { recursive: true })) {
  if (!entry.endsWith(".html")) continue;
  const page = parse(await readFile(join(root, entry), "utf8"));
  count++;
  for (const node of traverse(page)) {
    if (node.attrs?.some(({ name }) => /^on[a-z]/i.test(name)))
      throw new Error(`Inline event handlers are not allowed: ${entry}`);
    if (node.tagName !== "script") continue;
    const attrs = Object.fromEntries(
      node.attrs.map(({ name, value }) => [name, value]),
    );
    if (attrs.type === "application/ld+json") continue;

    if (attrs.src !== undefined) {
      const reader = "https://ebimsv.com";
      if (new URL(attrs.src, reader).origin !== reader)
        throw new Error(`Non-local script URL: ${entry}`);
      continue;
    }
    const value = node.childNodes.map(({ value }) => value).join("");
    const hash = createHash("sha256").update(value).digest("base64");
    if (!directive.split(/\s+/).includes(`'sha256-${hash}'`))
      throw new Error(`Missing CSP hash for ${entry}: sha256-${hash}`);
  }
}

if (!count) throw new Error("No HTML files in release");
console.log(
  `Executable scripts checked against site.conf in ${count} HTML files.`,
);

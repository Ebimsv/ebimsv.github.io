import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import test from "node:test";
import { URL } from "node:url";
import { parse } from "parse5";

const output = new URL("../../dist/", import.meta.url);
const registry = JSON.parse(
  await readFile(
    new URL("../../src/data/legacy-urls.json", import.meta.url),
    "utf8",
  ),
);
const origin = new URL("https://ebimsv.github.io");
const home = parse(await readFile(new URL("index.html", output), "utf8"));

function* descendants(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* descendants(child);
}

function attribute(node, name) {
  return node.attrs?.find((item) => item.name === name)?.value;
}

function staticFile(pathname) {
  const path = pathname.slice(1);
  return new URL(pathname.endsWith("/") ? `${path}index.html` : path, output);
}

const elements = [...descendants(home)].filter((node) => node.tagName);
const ids = elements.map((node) => attribute(node, "id")).filter(Boolean);

test("the sample is static, not indexable, and uses the production canonical", async () => {
  assert.equal(new Set(ids).size, ids.length, "IDs must be unique");
  assert.equal(
    elements
      .find((node) => node.tagName === "main")
      ?.attrs.find((attr) => attr.name === "id")?.value,
    "main",
  );
  assert.match(
    attribute(
      elements.find((node) => attribute(node, "name") === "robots"),
      "content",
    ),
    /\bnoindex\b/,
  );
  assert.equal(
    attribute(
      elements.find((node) => attribute(node, "rel") === "canonical"),
      "href",
    ),
    origin.href,
  );
  assert.ok(
    elements.some((node) => node.tagName === "details"),
    "mobile navigation must have a native disclosure",
  );

  const files = await readdir(output, { recursive: true, withFileTypes: true });
  const html = files.filter(
    (file) => file.isFile() && file.name.endsWith(".html"),
  );
  assert.deepEqual(
    html.map(({ name }) => name),
    ["index.html"],
  );
  assert.equal(
    files.some((file) =>
      /^(?:\.env(?:\.|$)|private-drafts$|drafts?$|\.git$)|\.(?:mdx|map)$/.test(
        file.name,
      ),
    ),
    false,
  );
  assert.equal(
    files.some(
      (file) => file.isDirectory() && ["server", "src"].includes(file.name),
    ),
    false,
  );
});

test("public compatibility assets are byte-for-byte unchanged and live fragments exist", async () => {
  for (const { current, kind, status, sha256 } of registry) {
    if (status !== "phase-2") continue;
    if (kind === "fragment") {
      assert.ok(ids.includes(new URL(current, origin).hash.slice(1)), current);
      continue;
    }
    const bytes = await readFile(staticFile(current));
    if (sha256)
      assert.equal(
        createHash("sha256").update(bytes).digest("hex"),
        sha256,
        current,
      );
    if (kind === "cv")
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", current);
  }
});

test("in-site links and the supported image, font, and script assets resolve", async () => {
  const assets = new Set();
  for (const node of elements) {
    for (const name of ["href", "src", "srcset"]) {
      const attr = attribute(node, name);
      if (!attr) continue;
      const urls =
        name === "srcset"
          ? attr.split(",").map((item) => item.trim().split(/\s+/)[0])
          : [attr];
      for (const link of urls) {
        const url = new URL(link, origin);
        if (url.origin !== origin.origin) continue;
        if (url.hash) assert.ok(ids.includes(url.hash.slice(1)), link);
        assets.add(url.pathname);
      }
    }
  }

  for (const asset of assets) {
    const file = staticFile(asset);
    assert.ok((await stat(file)).isFile(), asset);
    if (!asset.endsWith(".css")) continue;
    const css = await readFile(file, "utf8");
    for (const [, resource] of css.matchAll(/url\(["']?(\/_astro\/[^)'"]+)/g)) {
      assert.ok((await stat(staticFile(resource))).isFile(), resource);
    }
  }

  const responsive = [...assets].filter((asset) =>
    /\.(?:avif|webp)$/.test(asset),
  );
  assert.ok(responsive.some((asset) => asset.endsWith(".avif")));
  assert.ok(responsive.some((asset) => asset.endsWith(".webp")));
  const sizes = await Promise.all(
    responsive.map(async (asset) => (await stat(staticFile(asset))).size),
  );
  assert.ok(
    Math.max(...sizes) <= 150_000,
    "generated portrait variants should stay below 150 KB",
  );
});

import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readdir, readFile, stat } from "node:fs/promises";
import { relative } from "node:path";
import process from "node:process";
import test from "node:test";
import { fileURLToPath, URL } from "node:url";
import { gzipSync } from "node:zlib";
import { parse } from "parse5";
import { getSiteOrigin } from "../../src/data/site-origin.ts";
import { readWriting } from "../../scripts/writing-files.ts";
import {
  archivePageSize,
  articlePath,
  categoryPath,
  seriesPath,
  tagPath,
} from "../../src/lib/writing/catalog.ts";

const output = new URL("../../dist/", import.meta.url);
const registry = JSON.parse(
  await readFile(
    new URL("../../src/data/legacy-urls.json", import.meta.url),
    "utf8",
  ),
);
const profile = JSON.parse(
  await readFile(
    new URL("../../src/data/profile.json", import.meta.url),
    "utf8",
  ),
);
const origin = new URL(getSiteOrigin());
const expectedPages = [
  "/",
  "/about/",
  "/projects/",
  "/projects/llm-lab/",
  "/projects/facial-age-estimation/",
  "/research/",
  "/teaching/",
  "/cv/",
  "/contact/",
  "/404.html",
  "/writing/",
  "/writing/series/",
  "/writing/archive/",
];

const contentRoot = fileURLToPath(
  new URL("../../src/content/", import.meta.url),
);
const { articles, series } = readWriting(contentRoot);
const approved = articles
  .map(({ data }) => data)
  .filter(({ status }) => status !== "draft");
const published = approved.filter(({ status }) => status === "published");
const articleByPath = new Map(
  approved.map((entry) => [articlePath(entry.slug), entry]),
);
expectedPages.push(...articleByPath.keys());
expectedPages.push(
  ...new Set(
    published.flatMap(({ category, tags }) => [
      categoryPath(category),
      ...tags.map(tagPath),
    ]),
  ),
);
expectedPages.push(
  ...series
    .filter(
      ({ data }) =>
        data.status === "published" &&
        published.some(({ seriesId }) => seriesId === data.id),
    )
    .map(({ data }) => seriesPath(data.slug)),
);
for (
  let page = 2;
  page <= Math.ceil(published.length / archivePageSize);
  page++
) {
  expectedPages.push(`/writing/archive/page/${page}/`);
}

function* descendants(node) {
  yield node;
  for (const child of node.childNodes ?? []) yield* descendants(child);
}

function attribute(node, name) {
  return node?.attrs?.find((item) => item.name === name)?.value;
}

function text(node) {
  return [...descendants(node)]
    .filter((child) => child.nodeName === "#text")
    .map((child) => child.value)
    .join("")
    .trim();
}

function staticFile(pathname) {
  const path = pathname.slice(1);
  return new URL(pathname.endsWith("/") ? `${path}index.html` : path, output);
}

const pages = new Map(
  await Promise.all(
    expectedPages.map(async (path) => {
      const document = parse(await readFile(staticFile(path), "utf8"));
      const elements = [...descendants(document)].filter(
        (node) => node.tagName,
      );
      const ids = elements.map((node) => attribute(node, "id")).filter(Boolean);
      return [path, { elements, ids }];
    }),
  ),
);
const files = await readdir(output, { recursive: true, withFileTypes: true });

test("all expected pages are static and unindexable, with unique metadata and semantic headings", () => {
  const titles = new Set();
  const descriptions = new Set();
  for (const [path, { elements, ids }] of pages) {
    assert.equal(new Set(ids).size, ids.length, `${path}: IDs must be unique`);
    assert.equal(
      elements.filter((node) => node.tagName === "main").length,
      1,
      path,
    );
    assert.equal(
      attribute(
        elements.find((node) => node.tagName === "main"),
        "id",
      ),
      "main",
      path,
    );
    assert.equal(
      elements.filter((node) => node.tagName === "h1").length,
      1,
      path,
    );
    assert.equal(
      attribute(
        elements.find((node) => node.tagName === "html"),
        "lang",
      ),
      articleByPath.get(path)?.language ?? "en",
      path,
    );
    assert.ok(
      elements.some((node) => node.tagName === "details"),
      `${path}: native mobile menu`,
    );
    const metadata = (key) =>
      attribute(
        elements.find(
          (node) =>
            attribute(node, "name") === key ||
            attribute(node, "property") === key,
        ),
        "content",
      );
    assert.match(metadata("robots"), /\bnoindex\b/, path);
    const canonical =
      path === "/404.html"
        ? undefined
        : new URL(articleByPath.get(path)?.canonicalUrl ?? path, origin).href;
    assert.equal(
      attribute(
        elements.find((node) => attribute(node, "rel") === "canonical"),
        "href",
      ),
      canonical,
      path,
    );
    assert.equal(metadata("og:url"), canonical, path);
    assert.ok(
      !elements.some(
        (node) => attribute(node, "type") === "application/ld+json",
      ),
    );
    const title = text(elements.find((node) => node.tagName === "title"));
    const description = metadata("description");
    assert.ok(title && description, path);
    assert.equal(metadata("og:title"), title, path);
    assert.equal(metadata("twitter:title"), title, path);
    assert.equal(metadata("og:description"), description, path);
    assert.equal(metadata("twitter:description"), description, path);
    assert.ok(
      metadata("og:image") &&
        metadata("og:image:alt") &&
        metadata("twitter:image") &&
        metadata("twitter:image:alt") &&
        metadata("twitter:card"),
      path,
    );
    assert.ok(!titles.has(title), `Duplicate title: ${title}`);
    assert.ok(
      !descriptions.has(description),
      `Duplicate description: ${description}`,
    );
    titles.add(title);
    descriptions.add(description);
  }
  const html = files
    .filter((file) => file.isFile() && file.name.endsWith(".html"))
    .map(({ parentPath, name }) =>
      relative(fileURLToPath(output), `${parentPath}/${name}`),
    )
    .sort();
  assert.deepEqual(
    html,
    expectedPages
      .map((path) =>
        path.endsWith("/") ? `${path.slice(1)}index.html` : path.slice(1),
      )
      .sort(),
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

test("all 15 legacy fragments point to real Home content and compatibility assets are unchanged", async () => {
  const { elements, ids } = pages.get("/");
  const fragments = registry.filter(({ kind }) => kind === "fragment");
  assert.equal(fragments.length, 15);
  assert.equal(new Set(fragments.map(({ current }) => current)).size, 15);
  for (const { current, kind, status, sha256 } of registry) {
    if (kind === "fragment") {
      assert.equal(status, "phase-3", current);
      const id = new URL(current, origin).hash.slice(1);
      assert.ok(ids.includes(id), current);
      const target = elements.find((node) => attribute(node, "id") === id);
      assert.ok(text(target), current);
      assert.equal(attribute(target, "hidden"), undefined, current);
      continue;
    }
    if (kind === "historical") {
      await assert.rejects(stat(staticFile(current)), { code: "ENOENT" });
      continue;
    }
    const bytes = await readFile(staticFile(current));
    if (sha256)
      assert.equal(
        createHash("sha256").update(bytes).digest("hex"),
        sha256,
        current,
      );
    if (kind === "cv") {
      assert.equal(bytes.subarray(0, 5).toString(), "%PDF-", current);
      assert.equal(
        bytes.length,
        profile.resumes.find(({ href }) => href === current)?.bytes,
        current,
      );
    }
  }
});

test("in-site links, deep fragments, image and font assets resolve from every page", async () => {
  const assets = new Set();
  for (const [path, { elements }] of pages) {
    for (const node of elements) {
      for (const name of ["href", "src", "srcset", "content"]) {
        if (
          name === "content" &&
          !["og:image", "twitter:image"].includes(
            attribute(node, "property") ?? attribute(node, "name"),
          )
        )
          continue;
        const attr = attribute(node, name);
        if (!attr) continue;
        for (const link of name === "srcset"
          ? attr.split(",").map((item) => item.trim().split(/\s+/)[0])
          : [attr]) {
          const url = new URL(link, new URL(path, origin));
          if (url.origin !== origin.origin) continue;
          if (url.hash) {
            const dest = url.pathname.replace(/index\.html$/, "");
            assert.ok(
              pages
                .get(dest)
                ?.ids.includes(decodeURIComponent(url.hash.slice(1))),
              `${path} → ${link}`,
            );
          }
          assets.add(url.pathname);
        }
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
    /\/portrait\.[^/]+\.(?:avif|webp)$/.test(asset),
  );
  assert.ok(responsive.some((asset) => asset.endsWith(".avif")));
  assert.ok(responsive.some((asset) => asset.endsWith(".webp")));
  for (const image of responsive)
    assert.ok((await stat(staticFile(image))).size <= 150_000, image);
});

test("initial JavaScript stays within the 30 KB gzip budget on every page", async () => {
  for (const [path, { elements }] of pages) {
    let bytes = 0;
    for (const script of elements.filter((node) => node.tagName === "script")) {
      const source = attribute(script, "src");
      const code = source
        ? await readFile(
            staticFile(new URL(source, new URL(path, origin)).pathname),
          )
        : text(script);
      bytes += gzipSync(code).length;
    }
    assert.ok(bytes <= 30_000, `${path}: ${bytes} bytes`);
  }
});

test("contact provides public profile fallback and safe default form markup", async () => {
  const { elements } = pages.get("/contact/");
  const form = elements.find((node) => node.tagName === "form");
  const fallback = elements.find(
    (node) => attribute(node, "href") === `mailto:${profile.email}`,
  );
  assert.ok(form && fallback);
  assert.ok(
    elements.some(
      (node) =>
        node.tagName === "h2" && text(node) === "Consulting & collaboration",
    ),
  );

  assert.equal(attribute(form, "method"), "post");
  assert.equal(attribute(form, "data-recipient"), profile.email);
  if (!process.env.CONTACT_FORMSPREE_ID)
    assert.equal(attribute(form, "data-endpoint"), "");
  const controls = [...descendants(form)];
  const fieldset = controls.find((node) => node.tagName === "fieldset");
  assert.equal(attribute(fieldset, "disabled"), "");
  assert.ok(controls.some((node) => attribute(node, "name") === "_gotcha"));
  const rss = await readFile(staticFile("/rss.xml"), "utf8");
  assert.ok(rss.includes(`href="${origin.origin}/rss.xml"`));
  assert.ok(
    elements.some(
      (node) => attribute(node, "href") === profile.socials.linkedin.href,
    ),
  );
});

test("preview omits the sitemap, exposes the robots directive and includes a custom 404", async () => {
  const robots = await readFile(staticFile("/robots.txt"), "utf8");
  assert.equal(robots, "User-agent: *\nAllow: /\n");
  await assert.rejects(stat(staticFile("/sitemap.xml")), { code: "ENOENT" });
  const { elements } = pages.get("/404.html");
  for (const href of ["/", "/writing/", "/projects/", "/contact/"])
    assert.ok(
      elements.some((node) => attribute(node, "href") === href),
      href,
    );
  assert.match(
    text(elements.find((node) => node.tagName === "h1")),
    /Page not found/,
  );
});

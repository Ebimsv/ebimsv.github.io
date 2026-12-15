import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import { URL } from "node:url";
import { gzipSync } from "node:zlib";
import { parse } from "parse5";
import { SaxesParser } from "saxes";
import {
  populatedFixtures,
  temporaryCheckout,
  privateSentinel,
} from "../fixtures/writing.mjs";

const profile = JSON.parse(
  readFileSync(new URL("../../src/data/profile.json", import.meta.url), "utf8"),
);
const legacy = JSON.parse(
  readFileSync(
    new URL("../../src/data/legacy-urls.json", import.meta.url),
    "utf8",
  ),
);
const originA = "https://ebimsv.github.io";
const originB = "https://ebimsv.com";

function* walk(root) {
  yield root;
  for (const node of root.childNodes ?? []) yield* walk(node);
}

const attr = (node, key) =>
  node?.attrs?.find(({ name }) => name === key)?.value;
const pageMeta = (html) => {
  const elements = [...walk(parse(html))].filter(({ tagName }) => tagName);
  return {
    elements,
    canonical: attr(
      elements.find((node) => attr(node, "rel") === "canonical"),
      "href",
    ),
    meta: (key) =>
      attr(
        elements.find(
          (node) =>
            attr(node, "name") === key || attr(node, "property") === key,
        ),
        "content",
      ),
    graph: elements
      .filter((node) => attr(node, "type") === "application/ld+json")
      .flatMap((node) => {
        const json = JSON.parse(node.childNodes[0].value);
        assert.equal(json["@context"], "https://schema.org");
        return json["@graph"];
      }),
  };
};

function build({ repo, workspace }, origin) {
  const env = {
    ...process.env,
    ASTRO_TELEMETRY_DISABLED: "1",
    SITE_URL: origin,
    WRITING_WORKSPACE: workspace,
  };
  delete env.NODE_TEST_CONTEXT;
  delete env.CONTACT_FORMSPREE_ID;
  const result = spawnSync(
    process.execPath,
    ["scripts/build.mjs", "--release"],
    {
      cwd: repo,
      env,
      encoding: "utf8",
      timeout: 90000,
    },
  );
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stdout + result.stderr);
  return join(repo, "dist-release");
}

function validateRelease(output, origin, populated) {
  const read = (file) => readFileSync(join(output, file), "utf8");
  const xml = read("sitemap.xml");
  new SaxesParser().write(xml).close();
  const locations = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(
    (match) => match[1],
  );
  assert.equal(new Set(locations).size, locations.length);
  assert.ok(locations.length >= 10);
  assert.equal(
    read("robots.txt"),
    `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`,
  );
  const parsed = new Map();
  for (const path of readdirSync(output, { recursive: true }).filter((path) =>
    path.endsWith(".html"),
  )) {
    const urlPath = "/" + path.replace(/index\.html$/, "");
    const html = read(path);
    const page = pageMeta(html);
    assert.ok(!html.includes(privateSentinel), path);
    assert.ok(!html.includes("/tmp/") && !html.includes("/home/"), path);
    if (page.meta("robots") === "index, follow") {
      assert.equal(page.canonical, origin + urlPath, path);
      assert.ok(locations.includes(page.canonical), path);
    } else {
      assert.equal(page.meta("robots"), "noindex, nofollow", path);
      assert.ok(!locations.includes(origin + urlPath), path);
      assert.equal(page.graph.length, 0, path);
    }
    const scripts = page.elements.filter(
      (node) =>
        node.tagName === "script" &&
        attr(node, "type") !== "application/ld+json",
    );
    const bytes = scripts.reduce((sum, node) => {
      const href = attr(node, "src");
      const script = href
        ? read(new URL(href, origin).pathname.slice(1))
        : (node.childNodes[0]?.value ?? "");
      return sum + gzipSync(script).length;
    }, 0);
    assert.ok(bytes <= 30000, `${path}: ${bytes} gzip bytes`);
    if (page.canonical) assert.equal(page.meta("og:url"), page.canonical, path);
    for (const key of ["og:image", "twitter:image"]) {
      const image = new URL(page.meta(key));
      assert.equal(image.origin, origin, path);
      assert.ok(
        existsSync(join(output, image.pathname.slice(1))),
        image.pathname,
      );
    }
    parsed.set(urlPath, page);
  }
  for (const location of locations)
    assert.equal(
      parsed.get(new URL(location).pathname).meta("robots"),
      "index, follow",
    );
  for (const { current, kind, sha256 } of legacy) {
    if (kind === "fragment") {
      const fragment = new URL(current, origin).hash.slice(1);
      assert.ok(
        parsed.get("/").elements.some((node) => attr(node, "id") === fragment),
        current,
      );
    }
    if (kind === "cv") {
      const binary = readFileSync(join(output, current.slice(1)));
      assert.equal(createHash("sha256").update(binary).digest("hex"), sha256);
    }
  }
  const types = (path) => parsed.get(path).graph.map((node) => node["@type"]);
  assert.deepEqual(types("/"), ["Person", "WebSite"]);
  assert.deepEqual(types("/about/"), ["Person", "ProfilePage"]);
  assert.deepEqual(types("/research/"), Array(4).fill("ScholarlyArticle"));
  assert.deepEqual(types("/projects/llm-lab/"), [
    "BreadcrumbList",
    "SoftwareSourceCode",
  ]);
  assert.deepEqual(types("/teaching/"), ["Course", "Course"]);
  assert.deepEqual(types("/contact/"), ["ContactPage"]);
  assert.deepEqual(types("/writing/"), ["Blog"]);
  assert.deepEqual(
    parsed.get("/").graph[0].sameAs,
    Object.values(profile.socials).map(({ href }) => href),
  );
  assert.ok(
    parsed
      .get("/contact/")
      .elements.some(
        (node) => attr(node, "href") === `mailto:${profile.email}`,
      ),
  );
  assert.equal(parsed.get("/").canonical, origin + "/");
  const missing = parsed.get("/404.html");
  assert.equal(missing.canonical, undefined);
  assert.ok(
    missing.elements.some((node) => attr(node, "href") === "/writing/"),
  );
  assert.equal(
    missing.elements.some(
      (node) => attr(node, "data-writing-search") !== undefined,
    ),
    populated,
  );
  assert.equal(locations.includes(origin + "/writing/archive/"), populated);
  assert.equal(locations.includes(origin + "/writing/series/"), populated);
  assert.ok(
    !locations.some((url) =>
      /fixture-archived|fixture-independent|categories\/research|medium\.com|404\.html/.test(
        url,
      ),
    ),
  );
  assert.equal(xml.includes("<lastmod>2026-06-20</lastmod>"), populated);
  const rss = read("rss.xml");
  new SaxesParser().write(rss).close();
  assert.ok(rss.includes(`href="${origin}/rss.xml"`));
  if (populated) {
    const fa = parsed.get("/writing/fixture-persian/");
    const node = fa.graph.find(({ "@type": type }) => type === "BlogPosting");
    assert.equal(node.inLanguage, "fa");
    assert.equal(node.datePublished, "2026-06-10");
    assert.equal(node.dateModified, undefined);
    assert.equal(node.author.name, profile.name);
    assert.equal(node.image, origin + "/images/social-card.jpg");
    const technical = parsed.get("/writing/fixture-evaluation-one/");
    assert.match(technical.meta("og:image"), /\/_astro\/.*\.jpeg?$/);
    assert.equal(technical.meta("og:image:alt"), "Synthetic reference chart");
    assert.ok(existsSync(join(output, "pagefind/pagefind-entry.json")));
    assert.ok(rss.includes(`${origin}/writing/fixture-persian/`));
    assert.ok(rss.includes("https://example.org/fixture-reference/"));
    assert.ok(
      !rss.includes("fixture-archived") && !rss.includes(privateSentinel),
    );
    assert.equal(
      parsed.get("/writing/fixture-independent/").canonical,
      "https://example.org/fixture-reference/",
    );
  }
  return [...rss.matchAll(/<guid isPermaLink="false">([^<]+)<\/guid>/g)].map(
    (match) => match[1],
  );
}

test(
  "release artifacts use both origins, exclude noindex and preserve source IDs",
  { timeout: 160000 },
  () => {
    const checkouts = [temporaryCheckout(), temporaryCheckout()];
    try {
      const empty = temporaryCheckout();
      try {
        assert.deepEqual(
          validateRelease(build(empty, originA), originA, false),
          [],
        );
      } finally {
        rmSync(empty.root, { recursive: true, force: true });
      }
      const identifiers = checkouts.map((checkout, i) => {
        const origin = [originA, originB][i];
        populatedFixtures(checkout);
        return validateRelease(build(checkout, origin), origin, true);
      });
      assert.equal(identifiers[0].length, 10);
      assert.deepEqual(identifiers[0], identifiers[1]);
    } finally {
      for (const { root } of checkouts)
        rmSync(root, { recursive: true, force: true });
    }
  },
);

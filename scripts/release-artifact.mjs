import { readdir, readFile, writeFile, rm } from "node:fs/promises";
import { join, relative, sep } from "node:path";
import { URL } from "node:url";
import { parse } from "parse5";
import { escapeXml } from "../src/lib/seo/policy.ts";

const forbiddenPath =
  /(^|\/)\.(?!well-known(?:\/|$))|^(?:CNAME|node_modules|private-drafts|tests?|fixtures|scripts|docs|src|server|studio(?:\.(?:js|css|html))?|medium-inbox)(?:\/|$)|\.(?:map|log|tmp|ts|astro)$/i;
const privateMaterial =
  /-----BEGIN (?:[A-Z]+ )*PRIVATE KEY-----|(?:github_pat_|gh[pousr]_)[a-z\d_]{30,}|(?:AKIA|ASIA)[A-Z\d]{16}|(?:\/home\/[^/\s]+|\/tmp)\/[^\s"'<>]*\/(?:\.preview-|\.local\/share\/ebimsv-writing)/;

function pageHead(html) {
  return (
    parse(html)
      .childNodes.find((node) => node.tagName === "html")
      ?.childNodes.find((node) => node.tagName === "head")?.childNodes ?? []
  );
}

function attr(node, key) {
  return node?.attrs?.find((entry) => entry.name === key)?.value;
}

export async function inspectArtifact(output, origin, release) {
  const entries = await readdir(output, {
    recursive: true,
    withFileTypes: true,
  });
  const urls = new Map();
  const sitemapFile = join(output, "sitemap.xml");
  await rm(sitemapFile, { force: true });
  for (const entry of entries) {
    const file = join(entry.parentPath, entry.name);
    const path = relative(output, file).split(sep).join("/");
    if (entry.isSymbolicLink() || forbiddenPath.test(path))
      throw new Error(`Unexpected artifact path: ${path}`);
    if (!entry.isFile() || path === "sitemap.xml") continue;

    if (!/\.(?:html|xml|css|js|json|txt|svg|md)$/i.test(path)) continue;
    const body = await readFile(file, "utf8");
    if (privateMaterial.test(body))
      throw new Error(`Sensitive material in artifact: ${path}`);
    if (!path.endsWith(".html")) continue;

    const head = pageHead(body);
    const robots = head.filter((node) => attr(node, "name") === "robots");
    const canonical = head.filter((node) => attr(node, "rel") === "canonical");
    const metadata = (name) =>
      attr(
        head.find((node) => attr(node, "property") === name),
        "content",
      );
    const schema = head.filter(
      (node) => attr(node, "type") === "application/ld+json",
    );
    if (robots.length !== 1)
      throw new Error(`Missing or repeated robots directive: ${path}`);
    const directive = attr(robots[0], "content");
    if (directive === "noindex, nofollow") {
      if (schema.length)
        throw new Error(`Structured data on a non-indexable page: ${path}`);
      continue;
    }
    const pageUrl = new URL("/" + path.replace(/index\.html$/, ""), origin)
      .href;
    if (
      !release ||
      directive !== "index, follow" ||
      path === "404.html" ||
      !path.endsWith("index.html") ||
      canonical.length !== 1 ||
      attr(canonical[0], "href") !== pageUrl ||
      metadata("og:url") !== pageUrl ||
      urls.has(pageUrl)
    ) {
      throw new Error(`Unexpected indexable page or canonical: ${path}`);
    }
    for (const script of schema) JSON.parse(script.childNodes[0]?.value ?? "");

    const modified =
      metadata("article:modified_time") ?? metadata("article:published_time");
    urls.set(pageUrl, modified?.slice(0, 10));
  }

  const robots = await readFile(join(output, "robots.txt"), "utf8");
  if (
    robots !==
    `User-agent: *\nAllow: /\n${release ? `Sitemap: ${origin}/sitemap.xml\n` : ""}`
  )
    throw new Error("Unexpected robots.txt policy.");
  if (release) {
    if (!urls.size)
      throw new Error("Release build contains no indexable pages.");
    const xml = [...urls.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(
        ([url, date]) =>
          `<url><loc>${escapeXml(url)}</loc>${date ? `<lastmod>${date}</lastmod>` : ""}</url>`,
      );
    await writeFile(
      sitemapFile,
      `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${xml.join("\n")}\n</urlset>\n`,
    );
  }
  return urls.size;
}

import type { APIRoute } from "astro";
import { featuredWriting } from "../data/portfolio";
import { profile } from "../data/profile";
import { getWriting, taxonomy } from "../lib/writing/writing";

function xml(value: string) {
  return [...value]
    .filter((char) => char.charCodeAt(0) >= 32 || "\t\n\r".includes(char))
    .join("")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export const GET: APIRoute = async ({ site }) => {
  const { published } = await getWriting();
  const link = (path: string) => xml(new URL(path, site).href);
  const items = published.map(({ data, href }) => {
    const category = taxonomy.categories.find(({ id }) => id === data.category);
    return `<item><title>${xml(data.title)}</title><link>${link(data.canonicalUrl ?? href)}</link>
<guid isPermaLink="false">${link(`/writing/#entry-${data.id}`)}</guid>
<dc:creator>${xml(profile.name)}</dc:creator><dc:language>${data.language}</dc:language>
<pubDate>${new Date(data.publishedAt + "T00:00:00Z").toUTCString()}</pubDate>
<description>${xml(data.description)}</description>${category ? `<category>${xml(category.label)}</category>` : ""}</item>`;
  });
  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/elements/1.1/">
<channel><title>${xml(profile.name)} — Writing</title><link>${link("/writing/")}</link>
<description>${xml(featuredWriting.description)}</description><dc:creator>${xml(profile.name)}</dc:creator>
<atom:link href="${link("/rss.xml")}" rel="self" type="application/rss+xml"/>
${items.join("\n")}</channel></rss>`,
    { headers: { "Content-Type": "application/rss+xml; charset=utf-8" } },
  );
};

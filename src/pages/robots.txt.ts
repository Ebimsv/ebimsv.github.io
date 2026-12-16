import type { APIRoute } from "astro";
import { releaseIndexing } from "../lib/seo/environment";

export const GET: APIRoute = ({ site }) => {
  // Crawlers need access to the preview HTML to read its noindex directive.
  const sitemap = releaseIndexing
    ? `Sitemap: ${new URL("/sitemap.xml", site).href}\n`
    : "";
  return new Response(`User-agent: *\nAllow: /\n${sitemap}`, {
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
};

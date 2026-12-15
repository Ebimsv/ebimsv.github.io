export function canIndexPage(
  release: boolean,
  eligible: boolean,
  page: URL,
  canonical: URL | null,
) {
  return release && eligible && canonical?.href === page.href;
}

export function escapeXml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

export function jsonLd(nodes: readonly Record<string, unknown>[]) {
  return JSON.stringify({
    "@context": "https://schema.org",
    "@graph": nodes,
  }).replaceAll("<", "\\u003c");
}

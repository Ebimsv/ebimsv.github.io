import { parse } from "parse5";

type Element = {
  tagName?: string;
  nodeName: string;
  value?: string;
  attrs?: { name: string; value: string }[];
  childNodes?: Element[];
};

export function* walk(node: Element): Generator<Element> {
  yield node;
  for (const child of node.childNodes ?? []) yield* walk(child);
}
const attr = (node: Element, name: string) =>
  node.attrs?.find((item) => item.name === name)?.value;
const klass = (node: Element, name: string) =>
  attr(node, "class")?.split(/\s+/).includes(name);
const words = (value: string) => value.replace(/\s+/g, " ").trim();
function plain(node: Element): string {
  if (node.nodeName === "#text") return node.value ?? "";
  if (node.tagName === "br") return "\n";
  return (node.childNodes ?? []).map(plain).join("");
}

export function cleanUrl(value: string | undefined, base?: string) {
  if (
    !value ||
    [...value].some(
      (char) =>
        char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127 || char === "\\",
    ) ||
    value.startsWith("//")
  )
    return;
  if (value.startsWith("#")) return value;
  try {
    const url = new URL(value, base);
    if (
      !["https:", "http:", "mailto:"].includes(url.protocol) ||
      url.username ||
      url.password
    )
      return;
    if (url.protocol !== "mailto:")
      for (const key of [...url.searchParams.keys()]) {
        if (
          /^(?:utm_.+|fbclid|gclid|mkt_tok)$/i.test(key) ||
          (/(^|\.)medium\.com$/.test(url.hostname) &&
            /^(?:source|sk|gi)$/i.test(key))
        )
          url.searchParams.delete(key);
      }
    return url.href;
  } catch {
    return;
  }
}

export function mediumUrl(value?: string) {
  const clean = cleanUrl(value);
  if (!clean?.startsWith("https://")) return;
  const url = new URL(clean);
  if (!/(^|\.)medium\.com$/.test(url.hostname) || url.port || !mediumId(clean))
    return;
  return url.origin + url.pathname.replace(/\/$/, "");
}

export function mediumId(value: string) {
  return value.match(/(?:[-/])([0-9a-f]{8,32})\/?$/i)?.[1].toLowerCase();
}

const escape = (value: string) =>
  value
    .replace(/[\\`*_{}[\]<>&$#~!|+\-=]/g, "\\$&")
    .replace(/(^|\n)(\d+)([.)])(?=\s)/g, "$1$2\\$3");
const linkTarget = (url: string) =>
  "<" + url.replaceAll("<", "%3C").replaceAll(">", "%3E") + ">";
function ticks(value: string, minimum: number) {
  let length = minimum;
  for (const [run] of value.matchAll(/`+/g))
    length = Math.max(length, run.length + 1);
  return "`".repeat(length);
}
const ignored = new Set([
  "script",
  "style",
  "template",
  "noscript",
  "form",
  "button",
  "nav",
  "input",
  "meta",
  "link",
]);
const embeds = new Set([
  "iframe",
  "object",
  "embed",
  "video",
  "audio",
  "canvas",
  "svg",
]);
const blocks = new Set([
  "article",
  "main",
  "section",
  "div",
  "header",
  "footer",
  "aside",
  "address",
  "details",
  "summary",
  "dl",
  "dt",
  "dd",
]);
const inline = new Set([
  "span",
  "small",
  "sup",
  "sub",
  "cite",
  "abbr",
  "bdi",
  "bdo",
  "kbd",
  "time",
  "s",
  "del",
]);

export function convertHtml(
  source: string,
  // eslint-disable-next-line no-unused-vars -- callback signature
  copyImage: (src: string) => string | undefined,
) {
  // HTML error recovery is intentional; completed documents without a story are rejected.
  const doc = parse(source, { scriptingEnabled: false }) as Element;
  const all = [...walk(doc)];
  // eslint-disable-next-line no-unused-vars -- callback signature
  const first = (test: (node: Element) => unknown) => all.find(test);
  const meta = (key: string) => {
    const node = first(
      (n) =>
        n.tagName === "meta" &&
        (attr(n, "name") === key || attr(n, "property") === key),
    );
    return node && attr(node, "content")?.trim();
  };
  const classText = (name: string) => {
    const node = first((n) => klass(n, name));
    return node && words(plain(node));
  };
  const story =
    first((n) => klass(n, "e-content")) ??
    first((n) => n.tagName === "article") ??
    first((n) => n.tagName === "main");
  if (!story) throw new Error("No recognizable article body");
  const content = [...walk(story)];
  const titleNode =
    first((n) => klass(n, "p-name")) ??
    content.find((n) => n.tagName === "h1" || klass(n, "graf--title"));
  const documentTitle = first((node) => node.tagName === "title");
  const title = (
    (titleNode && words(plain(titleNode))) ||
    meta("og:title") ||
    (documentTitle && words(plain(documentTitle))) ||
    ""
  ).trim();
  if (!title) throw new Error("No identifiable article title");
  const time = (kind: string) => {
    const node = first((n) => klass(n, kind));
    return node && (attr(node, "datetime") ?? plain(node));
  };
  const sourceUrl = cleanUrl(meta("og:url"));
  const linkCanonical = first(
    (n) => n.tagName === "link" && attr(n, "rel") === "canonical",
  );
  const microformat = first((n) => klass(n, "p-canonical"));
  const permalink = [
    sourceUrl,
    microformat && attr(microformat, "href"),
    linkCanonical && attr(linkCanonical, "href"),
  ]
    .map(mediumUrl)
    .find(Boolean);
  const sourceCanonical =
    cleanUrl(linkCanonical && attr(linkCanonical, "href")) ??
    cleanUrl(microformat && attr(microformat, "href"));
  const langNode =
    content.find((n) => attr(n, "lang")) ?? first((n) => n.tagName === "html");
  const subtitle = classText("p-subtitle") || classText("graf--subtitle");
  const warnings = new Set<string>();
  const media: {
    url: string;
    caption?: string;
    alt?: string;
    local?: string;
  }[] = [];
  const externalEmbeds: string[] = [];
  let codeBlocks = 0;
  let headings = 0;
  const footnoteLabels = new Map<string, string>();
  for (const node of content) {
    const id = attr(node, "id");
    if (
      node.tagName === "li" &&
      id &&
      /^(?:user-content-)?(?:fn-|fn:|footnote-)/i.test(id)
    )
      footnoteLabels.set(id, String(footnoteLabels.size + 1));
  }
  let level = 2;
  const definitions: string[] = [];
  const children = (node: Element) =>
    (node.childNodes ?? []).map(render).join("");
  function render(node: Element): string {
    const tag = node.tagName ?? "";
    if (
      node === titleNode ||
      (headings === 0 &&
        (tag === "h1" || klass(node, "graf--title")) &&
        words(plain(node)) === title) ||
      klass(node, "p-subtitle") ||
      klass(node, "graf--subtitle") ||
      klass(node, "graf--trailingUi")
    )
      return "";
    if (node.nodeName === "#text")
      return escape(node.value?.replace(/\s+/g, " ") ?? "");
    if (!tag) return children(node);
    if (ignored.has(tag)) {
      warnings.add("Removed active markup or interface elements");
      return "";
    }
    if (tag === "br") return "  \n";
    if (tag === "hr") return "\n\n---\n\n";
    if (tag === "strong" || tag === "b")
      return "**" + children(node).trim() + "**";
    if (tag === "em" || tag === "i") return "*" + children(node).trim() + "*";
    if (tag === "code") {
      const body = plain(node);
      const fence = ticks(body, 1);
      return fence + (/`|^ | $/.test(body) ? " " + body + " " : body) + fence;
    }
    if (tag === "pre") {
      codeBlocks++;
      const body = plain(node);
      const lang = [
        attr(node, "class"),
        ...(node.childNodes ?? []).map((child) => attr(child, "class")),
      ]
        .join(" ")
        .match(/\blanguage-([a-z0-9+#-]+)\b/i)?.[1];
      const fence = ticks(body, 3);
      return (
        "\n\n" +
        fence +
        (lang?.toLowerCase() === "mermaid" ? "" : (lang ?? "")) +
        "\n" +
        body.replace(/\n$/, "") +
        "\n" +
        fence +
        "\n\n"
      );
    }
    if (tag === "math" || klass(node, "katex") || attr(node, "data-tex")) {
      const tex =
        attr(node, "data-tex") ??
        [...walk(node)].find(
          (n) =>
            n.tagName === "annotation" &&
            attr(n, "encoding") === "application/x-tex",
        );
      const math = typeof tex === "string" ? tex : tex && plain(tex);
      if (math && !math.includes("$")) {
        const display =
          attr(node, "display") === "block" || klass(node, "katex-display");
        return display ? "\n\n$$\n" + math + "\n$$\n\n" : "$" + math + "$";
      }
      warnings.add(
        "Equation has no usable TeX annotation; compare the original",
      );
      return escape(words(plain(node)));
    }
    if (klass(node, "katex-display")) {
      const tex = [...walk(node)].find(
        (n) =>
          n.tagName === "annotation" &&
          attr(n, "encoding") === "application/x-tex",
      );
      const math = tex && plain(tex);
      if (math && !math.includes("$")) return "\n\n$$\n" + math + "\n$$\n\n";
    }
    if (tag === "a") {
      const href = attr(node, "href");
      if (href?.startsWith("#") && /(?:fnref|footnote-ref)/i.test(href))
        return "";
      const label = href?.startsWith("#") && footnoteLabels.get(href.slice(1));
      if (label) return "[^" + label + "]";
      const url = cleanUrl(href, permalink);
      const text = children(node).trim();
      if (!url) {
        warnings.add(
          "Link with a missing or unsupported destination needs review",
        );
        return text;
      }
      if (url.startsWith("#"))
        warnings.add("Verify fragment targets after heading normalization");
      return "[" + (text || escape(url)) + "](" + linkTarget(url) + ")";
    }
    if (embeds.has(tag)) {
      const url = cleanUrl(attr(node, "src") ?? attr(node, "data"), permalink);
      const safe =
        url?.startsWith("https://") || url?.startsWith("http://")
          ? url
          : undefined;
      externalEmbeds.push(safe ?? tag);
      warnings.add("External embed requires manual review");
      return safe
        ? "\n\n[Embedded source](" + linkTarget(safe) + ")\n\n"
        : "\n\n[Embedded content requires review]\n\n";
    }
    if (tag === "img") return image(node);
    if (tag === "figure") {
      const inside = [...walk(node)];
      const imageNode = inside.find((n) => n.tagName === "img");
      const caption = inside.find((n) => n.tagName === "figcaption");
      if (
        imageNode &&
        (node.childNodes ?? []).every(
          (child) =>
            (child.nodeName === "#text" && !plain(child).trim()) ||
            ["img", "picture", "figcaption"].includes(child.tagName ?? ""),
        )
      )
        return (
          "\n\n" + image(imageNode, caption && words(plain(caption))) + "\n\n"
        );
      return "\n\n" + children(node).trim() + "\n\n";
    }
    if (tag === "p" || tag === "figcaption" || blocks.has(tag))
      return "\n\n" + children(node).trim() + "\n\n";
    if (/^h[1-6]$/.test(tag)) {
      const raw = Number(tag[1]);
      const next = headings++ === 0 ? 2 : Math.min(Math.max(2, raw), level + 1);
      if (raw !== next)
        warnings.add("Heading levels normalized for the article layout");
      level = next;
      return "\n\n" + "#".repeat(level) + " " + children(node).trim() + "\n\n";
    }
    if (tag === "blockquote")
      return (
        "\n\n" +
        children(node)
          .trim()
          .split("\n")
          .map((line) => (line ? "> " + line : ">"))
          .join("\n") +
        "\n\n"
      );
    if (tag === "ul" || tag === "ol") {
      let number = Number(attr(node, "start")) || 1;
      const result = [];
      for (const li of node.childNodes ?? []) {
        if (li.tagName !== "li") continue;
        const body = children(li).trim();
        const ref = footnoteLabels.get(attr(li, "id") ?? "");
        if (ref) {
          definitions.push(
            "[^" + ref + "]: " + body.replaceAll("\n", "\n    "),
          );
        } else {
          const marker = tag === "ol" ? number++ + ". " : "- ";
          result.push(
            marker + body.replaceAll("\n", "\n" + " ".repeat(marker.length)),
          );
        }
      }
      return "\n\n" + result.join("\n") + "\n\n";
    }
    if (tag === "table") {
      // Include only the rows of this table, preserving nested table text via the fallback.
      const rows = [...walk(node)].filter((item) => item.tagName === "tr");
      const cells = rows.map((row) =>
        (row.childNodes ?? []).filter(
          (item) => item.tagName === "td" || item.tagName === "th",
        ),
      );
      const structured =
        cells.length &&
        cells[0].length &&
        cells.every(
          (row) =>
            row.length === cells[0].length &&
            row.every(
              (item) =>
                !attr(item, "rowspan") &&
                !attr(item, "colspan") &&
                ![...walk(item)].some((child) => child.tagName === "table"),
            ),
        );
      if (structured) {
        const toLine = (row: Element[]) =>
          "| " +
          row
            .map((cell) => words(children(cell)).replace(/(?<!\\)\|/g, "\\|"))
            .join(" | ") +
          " |";
        if (!cells[0].every((cell) => cell.tagName === "th"))
          warnings.add(
            "First table row rendered as a header; compare original",
          );
        const before = (node.childNodes ?? [])
          .filter((item) => item.tagName === "caption")
          .map((item) => children(item).trim())
          .join("\n\n");
        return (
          "\n\n" +
          (before ? before + "\n\n" : "") +
          [
            toLine(cells[0]),
            "| " + cells[0].map(() => "---").join(" | ") + " |",
            ...cells.slice(1).map(toLine),
          ].join("\n") +
          "\n\n"
        );
      }
      warnings.add("Complex table flattened to text; compare original cells");
      return "\n\n" + escape(words(plain(node))) + "\n\n";
    }
    if (!inline.has(tag))
      warnings.add(`Markup retained as text or inline content: ${tag}`);
    return children(node);
  }

  function image(node: Element, caption?: string) {
    const src = attr(node, "src") ?? attr(node, "data-src") ?? "";
    const alt = attr(node, "alt")?.trim() || undefined;
    const url = cleanUrl(src, permalink);
    const local = alt ? copyImage(src) : undefined;
    media.push({
      url: local ? src : url?.startsWith("http") ? url : "",
      caption,
      alt,
      local,
    });
    if (!alt) warnings.add("Image alternative text needs owner review");
    if (local && alt)
      return (
        "![" +
        escape(alt) +
        "](" +
        local +
        (caption
          ? ' "' +
            caption
              .replaceAll("\\", "\\\\")
              .replaceAll('"', '\\"')
              .replace(/[<&]/g, (c) => (c === "&" ? "&amp;" : "&lt;")) +
            '"'
          : "") +
        ")"
      );
    if (!local)
      warnings.add(
        "Image missing or not eligible for local copy; source retained when available",
      );
    const label = alt || caption || "Image requires review";
    const href =
      local ||
      (url?.startsWith("https://") || url?.startsWith("http://")
        ? url
        : undefined);
    // Missing alt remains a review item. No unlabelled local image enters the bundle.
    return (
      (href && !local
        ? "[" + escape(label) + "](" + linkTarget(href) + ")"
        : escape(label)) +
      (caption && caption !== label ? "\n\n" + escape(caption) : "")
    );
  }

  const hidden = (node: Element) =>
    klass(node, "graf--trailingUi") || attr(node, "aria-hidden") === "true";
  const { body, paragraphs } = {
    body: children(story).trim(),
    paragraphs: content.filter((n) => n.tagName === "p" && !hidden(n)).length,
  };
  if (!body || !/[\p{L}\p{N}]/u.test(body))
    throw new Error("Article body contains no usable content");
  return {
    title,
    subtitle: subtitle || undefined,
    description: meta("description") || meta("og:description") || undefined,
    permalink,
    sourceCanonical,
    sourceUrl,
    body:
      body +
      (definitions.length ? "\n\n" + definitions.join("\n\n") : "") +
      "\n",
    originalPublished: meta("article:published_time") ?? time("dt-published"),
    originalUpdated: meta("article:modified_time") ?? time("dt-updated"),
    language: langNode && attr(langNode, "lang"),
    tags: all
      .filter(
        (n) => n.tagName === "meta" && attr(n, "property") === "article:tag",
      )
      .map((n) => attr(n, "content"))
      .filter((item): item is string => Boolean(item)),
    originalCategory: meta("article:section"),
    originalSeries: undefined,
    media,
    codeBlocks,
    externalEmbeds,
    warnings: [...warnings],
    paragraphs,
  };
}

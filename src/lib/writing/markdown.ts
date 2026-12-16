import { unified } from "unified";
import remarkParse from "remark-parse";
import remarkGfm from "remark-gfm";
import remarkMath from "remark-math";
import GithubSlugger from "github-slugger";
import { productionOrigin } from "../../data/site-origin.ts";

const parser = unified().use(remarkParse).use(remarkGfm).use(remarkMath);
type Node = {
  type: string;
  depth?: number;
  identifier?: string;
  lang?: string | null;
  value?: string;
  url?: string;
  alt?: string | null;
  children?: Node[];
};

function* walk(node: Node): Generator<Node> {
  yield node;
  for (const child of node.children ?? []) yield* walk(child);
}

function text(node: Node): string {
  return node.value ?? node.alt ?? node.children?.map(text).join("") ?? "";
}

export function analyzeMarkdown(body: string, language: "en" | "fa") {
  const tree = parser.parse(body);
  const nodes = [...walk(tree)];
  const slugger = new GithubSlugger();
  const headings = nodes
    .filter((node) => node.type === "heading")
    .map((node) => {
      const label = text(node);
      return { label, slug: slugger.slug(label), depth: node.depth ?? 2 };
    });
  const words = new Intl.Segmenter(language, { granularity: "word" }).segment(
    nodes
      .filter(({ type }) => type === "text")
      .map(text)
      .join(" "),
  );
  const readingMinutes = Math.max(
    1,
    Math.ceil([...words].filter(({ isWordLike }) => isWordLike).length / 220),
  );
  return { nodes, tree, headings, readingMinutes };
}

export function safeLink(value: string) {
  const disallowed = [...value].some(
    (char) =>
      char.charCodeAt(0) <= 32 || char.charCodeAt(0) === 127 || char === "\\",
  );
  if (!value || disallowed || value.startsWith("//")) return false;
  try {
    const url = new URL(value, productionOrigin);
    return (
      ["https:", "http:", "mailto:"].includes(url.protocol) &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}

// Enforced in the Markdown pipeline as well as the authoring validator.
export function restrictedMarkdown() {
  return (tree: Node) => {
    for (const node of walk(tree)) {
      if (node.type === "html")
        throw new Error(
          "Raw HTML is disabled in Markdown. Use Markdown syntax.",
        );
      if (node.url && !safeLink(node.url))
        throw new Error("Markdown contains an unsupported URL.");
    }
  };
}

type HtmlNode = {
  type: string;
  tagName?: string;
  value?: string;
  properties?: Record<string, unknown>;
  children?: HtmlNode[];
};

const callouts: Record<string, string> = {
  NOTE: "Note",
  TIP: "Tip",
  IMPORTANT: "Important",
  WARNING: "Warning",
  EXAMPLE: "Example",
  INSIGHT: "Technical insight",
};

export function articleMarkup() {
  return (tree: HtmlNode) => {
    function transform(node: HtmlNode) {
      node.children = node.children?.map((child) => {
        transform(child);
        const classes = child.properties?.className;
        const displayMath =
          Array.isArray(classes) && classes.includes("katex-display");
        if (
          child.tagName === "table" ||
          child.tagName === "pre" ||
          displayMath
        ) {
          const [name, label] = displayMath
            ? ["equation-scroll", "Scrollable equation"]
            : child.tagName === "pre"
              ? ["code-scroll", "Scrollable code"]
              : ["table-scroll", "Scrollable table"];
          return {
            type: "element",
            tagName: displayMath ? "span" : "div",
            properties: {
              className: [name],
              tabIndex: 0,
              role: "region",
              ariaLabel: label,
            },
            children: [child],
          };
        }
        if (child.tagName === "th") {
          child.properties = { ...child.properties, scope: "col" };
        }
        if (
          child.tagName === "a" &&
          child.properties &&
          "dataFootnoteBackref" in child.properties
        ) {
          const english = String(
            child.properties.ariaLabel ?? "Back to reference",
          );
          const number = english.match(/\d+(?:-\d+)?/)?.[0];
          delete child.properties.ariaLabel;
          child.children = [
            {
              type: "element",
              tagName: "span",
              properties: { className: ["footnote-return-en"] },
              children: [{ type: "text", value: english }],
            },
            {
              type: "element",
              tagName: "span",
              properties: { className: ["footnote-return-fa"], lang: "fa" },
              children: [
                {
                  type: "text",
                  value: `بازگشت به ارجاع${number ? ` ${number}` : ""}`,
                },
              ],
            },
          ];
        }
        if (child.tagName === "blockquote") {
          const paragraph = child.children?.find(
            (entry) => entry.tagName === "p",
          );
          const first = paragraph?.children?.[0];
          const label =
            first?.type === "text" && first.value?.match(/^\[!([A-Z]+)\]\s*/);
          if (label && first && callouts[label[1]]) {
            first.value = first.value?.slice(label[0].length);
            child.tagName = "aside";
            child.properties = {
              className: ["callout"],
              dataCallout: label[1].toLowerCase(),
            };
            child.children?.unshift({
              type: "element",
              tagName: "p",
              properties: { className: ["callout-title"] },
              children: [{ type: "text", value: callouts[label[1]] }],
            });
          }
        }
        if (child.tagName === "p") {
          const image =
            child.children?.length === 1 ? child.children[0] : undefined;
          const caption =
            image?.tagName === "img" ? image.properties?.title : undefined;
          if (image && typeof caption === "string") {
            delete image.properties?.title;
            return {
              type: "element",
              tagName: "figure",
              children: [
                image,
                {
                  type: "element",
                  tagName: "figcaption",
                  children: [{ type: "text", value: caption }],
                },
              ],
            };
          }
        }
        return child;
      });
    }
    transform(tree);
  };
}

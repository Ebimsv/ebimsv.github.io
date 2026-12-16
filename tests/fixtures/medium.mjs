import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { temporaryCheckout } from "./writing.mjs";

export const exampleId = "medium-a0b1c2d3e4f5";
export const persianId = "medium-b0b1c2d3e4f5";
export const marker = "SYNTHETIC_MEDIUM_DRAFT_ONLY_8";
const svg =
  '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="160" viewBox="0 0 320 160"><rect width="320" height="160" fill="#f8f6f1"/><path d="M20 140 L110 105 L210 70 L300 15" fill="none" stroke="#8d3d12" stroke-width="4"/></svg>';

export function mediumExample(
  id,
  title = "Experimental LLM notes: Part 1",
  body = "",
  lang = "en",
) {
  return `<!doctype html><html lang="${lang}"><head>
<meta property="og:url" content="https://medium.com/@synthetic/isolated-${id}?utm_source=test">
<link rel="canonical" href="https://example.invalid/independent-canonical/">
<meta name="description" content="A synthetic description to review the migration.">
<meta property="article:modified_time" content="2021-03-05T08:00:00Z">
<meta property="article:tag" content="Language models">
</head><body><article class="h-entry"><header><h1 class="p-name">${title}</h1><p class="p-subtitle">Synthetic fixture</p></header>
<section class="e-content">
<h3>Method and controls</h3>
<p>${marker}. First <strong>bold</strong> and <em>emphasized</em> paragraph about residualization. <a href="https://example.invalid/paper?utm_source=test&amp;v=2">Reference</a>.</p>
<p>Second paragraph. <code>a &lt; b</code> <math><semantics><mi>x</mi><annotation encoding="application/x-tex">x^2</annotation></semantics></math></p>
<pre><code class="language-python">def example():
    return "literal &lt;tag&gt;"</code></pre>
<ol start="3"><li>Control<ul><li>Nested control</li></ul></li><li>Analysis</li></ol>
<blockquote><p>Preserve the quoted words.</p></blockquote><hr>
<figure><img src="media/chart.svg" alt="Line plot of synthetic observations"><figcaption>Example chart. Credit: fixture author.</figcaption></figure>
<p><img src="https://example.invalid/unavailable.gif" alt="Remote figure"></p>
<table><thead><tr><th>Metric</th><th>Value</th></tr></thead><tbody><tr><td>Signal</td><td>3</td></tr></tbody></table>
<p>Claim<a href="#fn-note">1</a>.</p><ol><li id="fn-note">Footnote text. <a href="#fnref-note">Back</a></li></ol>
<iframe src="https://www.youtube.com/embed/synthetic" title="Synthetic video"></iframe>
<p><a href="javascript:alert(1)">Safe label</a></p><script>badScript()</script>
${body}
</section><footer><time class="dt-published" datetime="2021-03-04T23:30:00-05:00">Date</time></footer>
</article></body></html>`;
}

export function mediumSetup() {
  const setup = temporaryCheckout();
  const input = join(setup.root, "medium-export");
  const posts = join(input, "posts");
  mkdirSync(join(posts, "media"), { recursive: true });
  writeFileSync(join(posts, "media", "chart.svg"), svg);
  writeFileSync(join(input, "account.html"), "PRIVATE_NON_POST_DATA_8");
  writeFileSync(
    join(posts, "2021-03-04_story-a0b1c2d3e4f5.html"),
    mediumExample("a0b1c2d3e4f5"),
  );
  writeFileSync(
    join(posts, "2021-03-04_story-b0b1c2d3e4f5.html"),
    mediumExample(
      "b0b1c2d3e4f5",
      "نمونهٔ مصنوعی بررسی مهاجرت",
      "<p>این نمونه برای بررسی بازشناسی و جست‌وجوی فارسی نوشته شده است.</p>",
      "fa",
    ),
  );
  return { ...setup, input, posts };
}

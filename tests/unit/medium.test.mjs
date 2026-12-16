import assert from "node:assert/strict";
import test from "node:test";
import { cleanUrl, convertHtml, mediumUrl } from "../../scripts/medium/html.ts";
import { mediumExample } from "../fixtures/medium.mjs";

test("Medium microformats preserve article blocks, art, citation text, TeX and footnote mapping", () => {
  const result = convertHtml(mediumExample("a0b1c2d3e4f5"), (source) =>
    source === "media/chart.svg" ? "./media/chart.svg" : undefined,
  );
  assert.equal(result.title, "Experimental LLM notes: Part 1");
  assert.equal(result.subtitle, "Synthetic fixture");
  assert.equal(result.originalPublished, "2021-03-04T23:30:00-05:00");
  assert.equal(result.originalUpdated, "2021-03-05T08:00:00Z");
  assert.deepEqual(result.tags, ["Language models"]);
  assert.equal(
    result.permalink,
    "https://medium.com/@synthetic/isolated-a0b1c2d3e4f5",
  );
  assert.equal(
    result.sourceCanonical,
    "https://example.invalid/independent-canonical/",
  );
  for (const part of [
    "## Method and controls",
    "**bold**",
    "*emphasized*",
    "`a < b`",
    "$x^2$",
    '    return "literal <tag>"',
    "3. Control",
    "Nested control",
    "Preserve the quoted words.",
    "Credit: fixture author",
    "/paper?v=2",
    "unavailable.gif",
    "| Metric | Value |",
    "[^1]: Footnote text.",
    "youtube.com/embed/synthetic",
  ])
    assert.ok(result.body.includes(part), part);
  assert.doesNotMatch(result.body, /<script|badScript|javascript:|<iframe/);
  assert.match(result.body, /First[\s\S]+Second paragraph/);
  assert.equal(result.codeBlocks, 1);
  assert.equal(result.media.length, 2);
  assert.ok(
    result.warnings.some((message) => message.startsWith("Image missing")),
  );
});

test("unsafe destinations and non-article HTML are refused; malformed story tags are repaired", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,test",
    "//example.invalid/story",
    "https://u:p@medium.com/story-abcd1234",
    " https://example.invalid",
  ])
    assert.equal(cleanUrl(url), undefined);
  assert.equal(
    mediumUrl("https://medium.com.evil.invalid/story-abcd1234"),
    undefined,
  );
  assert.throws(
    () => convertHtml("<html><p>Account settings</p></html>", () => undefined),
    /article body/,
  );
  assert.match(
    convertHtml("<article><h1>Title</h1><p>First<p>Second", () => undefined)
      .body,
    /First[\s\S]+Second/,
  );
  assert.doesNotMatch(
    convertHtml(
      "<article><h1>Title</h1><p>&lt;img src=x onerror=go()&gt;</p>",
      () => undefined,
    ).body,
    /<img src=x onerror=go\(\)>/,
  );
});

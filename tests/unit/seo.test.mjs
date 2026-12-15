import assert from "node:assert/strict";
import test from "node:test";
import { URL } from "node:url";
import { canIndexPage, jsonLd } from "../../src/lib/seo/policy.ts";

test("indexing requires an explicit release and the exact self-canonical URL", () => {
  const home = new URL("https://ebimsv.github.io/");
  assert.equal(canIndexPage(true, true, home, home), true);
  assert.equal(canIndexPage(false, true, home, home), false);
  assert.equal(canIndexPage(true, false, home, home), false);
  assert.equal(canIndexPage(true, true, home, null), false);
  for (const canonical of [
    "https://example.org/",
    "/other/",
    "/?ref=tag",
    "/index.html",
  ])
    assert.equal(
      canIndexPage(true, true, home, new URL(canonical, home)),
      false,
    );
});

test("inline structured data round-trips plain text without escaping its script element", () => {
  const source = [{ name: "</script><span>نمونه & sample</span>" }];
  const escaped = jsonLd(source);
  assert.doesNotMatch(escaped, /</);
  assert.deepEqual(JSON.parse(escaped)["@graph"], source);
});

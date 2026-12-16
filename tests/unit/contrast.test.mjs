import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { URL } from "node:url";

const stylesheet = await readFile(
  new URL("../../src/styles/tokens.css", import.meta.url),
  "utf8",
);
const palette = new Map(
  [
    ...stylesheet.matchAll(
      /--([a-z-]+): light-dark\((#[\da-f]{6}), (#[\da-f]{6})\)/g,
    ),
  ].map(([, token, light, dark]) => [token, { light, dark }]),
);

function luminance(color) {
  const channels = color
    .slice(1)
    .match(/../g)
    .map((value) => Number.parseInt(value, 16) / 255);
  const linear = channels.map((value) =>
    value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * linear[0] + 0.7152 * linear[1] + 0.0722 * linear[2];
}

function contrast(first, second) {
  const [darkest, brightest] = [luminance(first), luminance(second)].sort(
    (a, b) => a - b,
  );
  return (brightest + 0.05) / (darkest + 0.05);
}

for (const theme of ["light", "dark"]) {
  test(`${theme} theme: text, states, and control colors meet AA thresholds`, () => {
    const comparisons = ["background", "surface"].flatMap((background) => [
      ...[
        "text",
        "muted",
        "accent",
        "hover",
        "success",
        "error",
        "warning",
      ].map((color) => [color, background, 4.5]),
      ["focus", background, 3],
      ["control-border", background, 3],
    ]);
    comparisons.push(
      ["button-text", "button-background", 4.5],
      ["button-text", "button-hover", 4.5],
    );

    for (const [first, second, threshold] of comparisons) {
      const ratio = contrast(
        palette.get(first)[theme],
        palette.get(second)[theme],
      );
      assert.ok(
        ratio >= threshold,
        `${theme} ${first} / ${second}: ${ratio.toFixed(2)} < ${threshold}`,
      );
    }
  });
}

import { Buffer } from "node:buffer";
import { URL } from "node:url";
import {
  cpSync,
  mkdirSync,
  mkdtempSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { crc32, deflateSync } from "node:zlib";
import { document } from "../../scripts/writing-files.ts";

export const privateSentinel = "PRIVATE_ONLY_ZEBRA_DRAFT_8182";
export const archivedSentinel = "ARCHIVED_ONLY_COPPER_7281";
const source = fileURLToPath(new URL("../../", import.meta.url));

export function temporaryCheckout() {
  const root = mkdtempSync(join(tmpdir(), "writing-qa-"));
  const repo = join(root, "site");
  mkdirSync(repo);
  for (const name of [
    "src",
    "public",
    "scripts",
    "astro.config.mjs",
    "tsconfig.json",
    "package.json",
  ]) {
    cpSync(join(source, name), join(repo, name), { recursive: true });
  }
  symlinkSync(join(source, "node_modules"), join(repo, "node_modules"), "dir");
  const workspace = join(root, "private");
  mkdirSync(workspace);
  return { root, repo, workspace, publicRoot: join(repo, "src/content") };
}

export function bundle(root, kind, data, body, media = {}) {
  const folder = join(root, kind, data.slug);
  mkdirSync(join(folder, "media"), { recursive: true });
  writeFileSync(join(folder, "index.md"), document(data, body));
  for (const [name, contents] of Object.entries(media))
    writeFileSync(join(folder, "media", name), contents);
  return folder;
}

const diagram = `<svg xmlns="http://www.w3.org/2000/svg" width="720" height="245" viewBox="0 0 720 245">
<title>Example residual comparison</title>
<rect width="720" height="245" fill="#f4eee3"/>
<line x1="92" x2="630" y1="178" y2="178" stroke="#504538" stroke-width="2"/>
<rect x="180" y="86" width="95" height="92" rx="4" fill="#a54c27"/>
<rect x="316" y="113" width="95" height="65" rx="4" fill="#8e4f33"/>
<rect x="452" y="140" width="95" height="38" rx="4" fill="#633621"/>
<text x="96" y="52" font-size="20" fill="#34261d">Example residuals</text>
<text x="180" y="210" font-size="15" fill="#34261d">Split A</text>
<text x="316" y="210" font-size="15" fill="#34261d">Split B</text>
<text x="452" y="210" font-size="15" fill="#34261d">Split C</text>
</svg>`;

function figurePng() {
  const width = 640,
    height = 336;
  const raw = Buffer.alloc((width * 3 + 1) * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const line =
        x > 60 && x < 570 && Math.abs(y - (165 - Math.sin(x / 140) * 65)) < 2;
      const grid = x % 64 === 0 || y % 48 === 0;
      raw.set(
        line ? [122, 59, 33] : grid ? [217, 207, 192] : [248, 242, 231],
        y * (width * 3 + 1) + x * 3 + 1,
      );
    }
  function chunk(type, data) {
    const body = Buffer.concat([Buffer.from(type), data]);
    const crc = Buffer.alloc(4);
    const length = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    length.writeUInt32BE(data.length);
    return Buffer.concat([length, body, crc]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width, 0);
  header.writeUInt32BE(height, 4);
  header.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(raw)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const english = `> [!NOTE]
> Synthetic publishing fixture. The observations, examples, and values on this page are test data.

## Residuals and aggregation

The residual (r_i) is the difference between a prediction and its target. We summarize it with ordinary mean squared error $\\mathrm{MSE}$.

$$
\\operatorname{MSE} = \\frac{1}{n} \\sum_{i=1}^{n} (\\hat{y}_i-y_i)^2
$$

### Check the implementation

\`\`\`python {2}
def mean_squared_error(predictions, targets):
    residuals = [pred - actual for pred, actual in zip(predictions, targets)]
    return sum(error ** 2 for error in residuals) / len(residuals)
\`\`\`

Decode the signs using \`residuals\` before aggregating.[^scope]

> [!TIP]
> Record split boundaries alongside the result.

## Compare three splits

![Three bars showing decreasing example residuals](./media/residual.svg "Figure 1. Synthetic split results used to exercise the publishing pipeline.")

![A line on a coordinate grid](./media/reference.png "Figure 2. Responsive raster example generated for this fixture.")

| Split | Observations | Mean residual | Interpretation | Repetition strategy | Notes for reproducibility |
| :--- | ---: | ---: | :--- | :--- | :--- |
| Train | 96 | 0.02 | Fitting diagnostic | Seeded repeat | Report the start boundary |
| Validation | 32 | 0.03 | Model selection | Frozen subset | Preserve the transformation |
| Test | 32 | 0.05 | Assessment | Held-out subset | Record the commit |

> [!INSIGHT]
> An aggregate does not describe the spread within a split.

## References

- [Project index](/projects/)
- [Writing archive](/writing/archive/)
- [Skip to the code example](#check-the-implementation)

[^scope]: This example is part of the isolated acceptance fixtures.
`;

const persian = `> [!NOTE]
> این صفحه نمونهٔ آزمایشی است و هیچ نتیجهٔ واقعی را گزارش نمی‌کند.

## خطای پیش‌بینی

برای ارزیابی یک مدل، خطای پیش بینی را در هر بخش از داده محاسبه می‌کنیم. دادهٔ آزمایشی در این مثال فقط برای بررسی نمایش راست‌به‌چپ استفاده شده است.

$$
E = \\frac{1}{n} \\sum_{i=1}^{n} (y_i - \\hat{y}_i)^2
$$

### محاسبه با پایتون

\`\`\`python
scores = [0.12, 0.18, 0.24]
average = sum(scores) / len(scores)
print(average)
\`\`\`

| بخش | تعداد | خطای نمونه |
| --- | ---: | ---: |
| آموزش | ۹۶ | ۰٫۱۲ |
| آزمون | ۳۲ | ۰٫۲۴ |

> [!EXAMPLE]
> کاربر می‌تواند متن فارسی و شناسهٔ انگلیسی \`average\` را در کنار هم بخواند.
`;

export function populatedFixtures({ publicRoot }) {
  bundle(
    publicRoot,
    "series",
    {
      id: "fixture-series",
      slug: "fixture-series",
      title: "Fixture series: model evaluation",
      description:
        "A synthetic three-part sequence for testing the reading order.",
      status: "published",
      featured: true,
    },
    "",
  );
  const base = {
    publishedAt: "2026-06-10",
    status: "published",
    category: "machine-learning",
    tags: ["evaluation", "python"],
  };
  const make = (slug, title, description) => ({
    ...base,
    id: slug,
    slug,
    title,
    description,
  });
  bundle(
    publicRoot,
    "writing",
    {
      ...make(
        "fixture-evaluation-one",
        "Fixture: measuring model error",
        "An isolated technical fixture for code, math, figures, tables, and footnotes.",
      ),
      seriesId: "fixture-series",
      seriesOrder: 1,
      featured: true,
      updatedAt: "2026-06-20",
      coverImage: {
        src: "./media/reference.png",
        alt: "Synthetic reference chart",
      },
    },
    english,
    { "residual.svg": diagram, "reference.png": figurePng() },
  );
  bundle(
    publicRoot,
    "writing",
    {
      ...make(
        "fixture-evaluation-two",
        "Fixture: validation splits",
        "A synthetic note for verifying the second installment.",
      ),
      seriesId: "fixture-series",
      seriesOrder: 2,
    },
    "## Validation boundaries\n\nKeep validation records separate from training records.\n",
  );
  bundle(
    publicRoot,
    "writing",
    {
      ...make(
        "fixture-evaluation-three",
        "Fixture: compare error distributions",
        "A synthetic note for verifying the third installment.",
      ),
      seriesId: "fixture-series",
      seriesOrder: 3,
      publishedAt: "2026-06-08",
    },
    "## Error distribution\n\nUse percentiles to summarize the error spread.\n",
  );
  bundle(
    publicRoot,
    "writing",
    {
      ...make(
        "fixture-persian",
        "نمونهٔ آزمایشی: ارزیابی خطای مدل",
        "یک نمونهٔ فارسی برای آزمایش کد، فرمول و جدول راست‌به‌چپ.",
      ),
      language: "fa",
      featured: true,
    },
    persian,
  );
  bundle(
    publicRoot,
    "writing",
    {
      ...make(
        "fixture-independent",
        "Fixture: an independent research note",
        "A standalone note for testing cover images and canonical metadata.",
      ),
      coverImage: {
        src: "./media/cover.png",
        alt: "Synthetic chart line",
        caption: "Generated only in a temporary test checkout.",
      },
      canonicalUrl: "https://example.org/fixture-reference/",
      mediumUrl: "https://example.org/fixture-medium/",
      tags: ["evaluation"],
    },
    "## Scope\n\nStandalone synthetic content for metadata checks.\n",
    { "cover.png": figurePng() },
  );
  for (let i = 1; i <= 5; i++) {
    bundle(
      publicRoot,
      "writing",
      make(
        `fixture-short-${i}`,
        `Fixture: workflow note ${i}`,
        `A synthetic search threshold note ${i}.`,
      ),
      `## Workflow example\n\nThis independent sample exercises native writing discovery.\n`,
    );
  }
  bundle(
    publicRoot,
    "writing",
    {
      ...make(
        "fixture-archived",
        "Fixture: archived note",
        "An archived fixture that should retain its URL.",
      ),
      status: "archived",
      featured: true,
    },
    `## Historical material\n\n${archivedSentinel}\n`,
  );
}

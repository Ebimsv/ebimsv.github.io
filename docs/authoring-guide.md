# Local authoring guide

## Quick start

From the website checkout:

```sh
nvm use
npm ci
npm run post:new -- --title "My first article" --description "A short description." --category engineering
npm run post:preview -- my-first-article
```

The create command prints the Markdown filename. Open that file in VS Code, replace the template questions with your article, and put images in the adjacent `media/` folder. Open the localhost link printed by the preview command. Preview is a snapshot. Stop it with Ctrl+C and rerun it after edits. Use `--port 4322` if the default port is in use.

Set `WRITING_WORKSPACE` to a private directory outside all Git checkouts. The default is `~/.local/share/ebimsv-writing`. The tool checks resolved paths, including symlinked ancestors. Normal builds and CI ignore this setting and refuse draft entries copied into public collections. The preview command copies the website code, approved public files, and the selected draft with its referenced images into a temporary directory inside the private workspace. Astro runs on loopback, without telemetry, and the directory is removed on normal exit or interruption. If the process is terminated forcibly, remove any leftover `.preview-*` directory from the private workspace after checking that the server stopped. Private preview is separate from release; the development renderer allows only the selected draft at its own route.

## Markdown example

Start at heading level two; the article title supplies the page’s H1. Use regular Markdown for lists, task lists, headings, tables, horizontal rules, inline code, and footnotes.

````markdown
## Why this matters

A small example with inline math $x_i^2$ and a display equation:

$$
E = \frac{1}{n}\sum_{i=1}^n (\hat{y}_i - y_i)^2
$$

```python
errors = [abs(pred - target) for pred, target in zip(predictions, targets)]
```

| Split      | Purpose         |
| ---------- | --------------- |
| Validation | Model selection |

![A flowchart from input text to tokenizer and model](./media/pipeline.svg "Figure 1. Tokenization and inference. Diagram by the author.")

> [!TIP]
> Document which data split produced the reported metric.

Use a separate test split.[^split]

[^split]: See the experiment’s data protocol.

## References

- [Relevant documentation](https://docs.astro.build/)
````

Code fences use Shiki syntax highlighting at build time. Copy code and copy article link are optional browser enhancements with accessible feedback. Code, math, and wide tables scroll in their own containers. Shiki uses the selected site theme. KaTeX generates HTML and MathML during the build with trust disabled.

Raster images use the local Astro asset pipeline. Use alternative text, and add a Markdown image title for a caption and optional credit. For cover images use the structured metadata shown in the schema reference. Keep alt text descriptive and independent of the caption.

Draw flowcharts, architecture or sequence diagrams with Mermaid in a local editor, export a reviewed SVG, and reference it as a normal image. Use SVG with a viewBox, numeric width/height, and simple drawing elements. Convert styled Mermaid output to basic static shapes and inline presentation attributes with a trusted local editor, discarding links, stylesheets and foreign objects. The validator rejects executable, externally referenced and other unapproved SVG constructs. PNG/WebP exports are accepted when diagram export cannot be simplified. The site does not run a Mermaid engine.

## Commands

| Command          | Example or purpose                                                                                                              |
| ---------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| `post:new`       | `npm run post:new -- --title "..." --description "..." --category engineering --tags python --language en --template technical` |
| `post:list`      | `npm run post:list -- --status draft` or `npm run post:list -- --series example-series`                                         |
| `post:validate`  | `npm run post:validate -- my-first-article` or no argument for all entries                                                      |
| `post:preview`   | `npm run post:preview -- my-first-article --port 4322`                                                                          |
| `post:publish`   | `npm run post:publish -- my-first-article --dry-run` then repeat with confirmation                                              |
| `post:archive`   | `npm run post:archive -- my-first-article --dry-run` then repeat with confirmation                                              |
| `series:new`     | `npm run series:new -- --title "..." --description "..." --slug example-series`                                                 |
| `series:publish` | `npm run series:publish -- example-series --dry-run` then repeat with confirmation                                              |
| `content:check`  | Validate the public checkout including status, references, metadata and media; suitable for CI                                  |

Available article templates are `technical`, `research`, and `tutorial`. These provide prompts, not publishable prose. Give a lowercase ASCII `--slug` for a predictable URL when using a Persian title. IDs are independent and generated on creation. Omit `--tags` to leave the list empty. For a numbered series entry, supply the actual series ID using `--series <id> --order 1`; the ID printed in its Markdown is distinct from the series slug used to publish it. Create and approve the series definition before approving any of its articles. Series order is metadata, not chronology.

For publishing, review the dry run, then run interactively and type `yes`, or pass `--confirm` explicitly after review. Set `--date YYYY-MM-DD` when the date matters across time zones; otherwise publishing uses the current UTC date. The CLI places an approved copy and only referenced media in `src/content/writing/<slug>/`. It refuses to replace an existing bundle and preserves the original draft. Review `git status` and the staged paths before committing. Commit, push, and deployment are separate actions.

Update an approved article by editing the public Markdown and setting `updatedAt` for an actual content revision. Preserve its ID, slug, and original `publishedAt`. Run `content:check`, `build`, and `preview` before committing. Archive through the confirmation command; the article stays readable by URL. Deleting a file permanently is a separate repository operation. Git history may retain previously published text.

The default build is a noindex preview. Run `npm run build:release` to check an eligible public article in `dist-release/`. When deployment is separately approved, follow the [release runbook](release-checklist.md).

## Troubleshooting

- Unknown category/tag: use an ID from `src/data/taxonomy.json`, or edit that registry with a stable new ID and label.
- Empty preview: verify the preview link, close an older preview holding the port, and restart after edits.
- Image rejection: put it in `./media/`, add alt text, and use a supported extension. Simplify SVGs or export a raster.
- Missing or wrong links: use root-relative internal site paths and check the final output. Article heading fragments are checked before publication; build artifact checks cover linked site routes.
- Raw HTML and MDX: author articles in plain Markdown. Script tags, embeds, and raw HTML are rejected. A future trusted MDX integration may provide components without widening the default Markdown policy.

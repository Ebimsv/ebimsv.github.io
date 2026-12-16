# Ebrahim Mousavi · Website

An Astro website with static HTML, native browser controls, and file-based content. The [production site](https://ebimsv.github.io/) includes Home, About, Projects, Research, Teaching, CV, Contact, case studies, and the technical writing platform.

## Local development

Use Node 24.18.0 from `.nvmrc` and npm 11.16.0. No environment variables or external accounts are required.

```sh
nvm use
npm ci
npm run dev
```

Open the localhost URL printed by Astro, typically `http://127.0.0.1:4321/`. To inspect a preview artifact, run `npm run build` followed by `npm run preview`. To produce an indexable release candidate, explicitly run `npm run build:release` and serve `dist-release/` on loopback.

| Command                 | Purpose                                                                              |
| ----------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`           | Local Astro development server                                                       |
| `npm run build`         | Non-indexable static preview in `dist/`                                              |
| `npm run build:release` | Validate and write the indexable release candidate to `dist-release/`                |
| `npm run studio`        | Run EBIMSV Studio on loopback for private authoring and Medium migration             |
| `npm run preview`       | Serve the built artifact locally                                                     |
| `npm run check`         | Astro and TypeScript diagnostics                                                     |
| `npm run lint`          | ESLint on source and tests                                                           |
| `npm run format`        | Apply Prettier                                                                       |
| `npm run format:check`  | Check formatting without writing                                                     |
| `npm test`              | Unit tests for content and token contrast                                            |
| `npm run test:build`    | Validate internal links, static output, media, and file compatibility after building |

## Structure

- `src/pages/` maps URL paths to static pages, including generated project case-study routes.
- `src/layouts/` provides document metadata, the shared shell, text direction, and page width.
- `src/components/common/` contains semantic UI and CV links. `src/components/layout/` owns document, navigation, and theme controls. `src/components/portfolio/` renders the editorial sections and summaries.
- `src/styles/` contains the semantic CSS tokens and shared styles. `src/assets/` contains source assets transformed in the build.
- `src/data/` owns profile, career, education, teaching, and featured writing data, plus validation and the legacy URL registry. `src/content/` holds project case studies and publication records.
- `public/` contains stable legacy URL assets and public licenses. Existing CSS, JS, and the former README remain accessible at their original paths.
- `tests/` covers contracts on source and static output. `.github/workflows/` contains pull-request checks, GitHub Pages deployment, and the disabled VPS template.

## Branch and deployment

`main` is the primary development and production branch. Start changes from its latest commit. `feature/astro-redesign` is retained as a backup of the redesign. GitHub Pages uses GitHub Actions. A push to `main` runs the quality gate and deploys only the validated `dist-release/` artifact if all checks pass. Manual dispatch is available for an authorized redeploy. The standard build in `dist/` is a non-indexable local preview.

See the [foundation guide](docs/foundation.md) for design tokens, publishing contracts, compatibility, and the release gate. See the [portfolio guide](docs/portfolio.md) for content editing and relationship checks.

See the [release runbook](docs/release-checklist.md) and [SEO guide](docs/seo.md) for the local and deployment checks.

## Publishing

Run `npm run studio` and open [http://127.0.0.1:4310/](http://127.0.0.1:4310/) to edit private Markdown drafts, manage article metadata and media, preview with Astro, or review a Medium export. The panel shares the existing CLI workspace and stays outside the public build. See the [daily Studio guide in Persian](docs/studio-fa.md).

Start with the [local authoring guide](docs/authoring-guide.md). It shows private drafting, Astro preview, validation, local publication and archiving. See the [publishing architecture](docs/writing.md) and [metadata reference](docs/article-schema.md) for route, search, series and schema details.

## Contact and custom domain

The Contact page uses the shared profile. By default it opens an email draft and retains direct email as a fallback. See [contact and domain operations](docs/contact-and-domain.md) for provider configuration, DNS planning, and the release checklist.

## VPS release preparation

See the [VPS deployment guide](docs/vps-deployment.md), [custom domain setup](docs/vps-domain-setup.md), and [private repository migration order](docs/private-repository-migration.md). Phase 7A templates remain disabled pending the approved cutover.

For importing an authorized Medium export into the private writing workspace, see the [Medium migration guide](docs/medium-migration.md).

See [project status](PROJECT_STATUS.md), [handoff](HANDOFF.md) and the [final development audit](docs/phase-9-audit.md) for the production workflow and future VPS migration.

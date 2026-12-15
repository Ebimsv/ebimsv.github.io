# Ebrahim Mousavi · Website

An Astro website with static HTML, native browser controls, and file-based content. This branch contains the Phase 2 design sample at `/`. The GitHub Pages site continues to use the approved baseline on `main`.

## Local development

Use Node 24.18.0 from `.nvmrc` and npm 11.16.0. No environment variables or external accounts are required.

```sh
nvm use
npm ci
npm run dev
```

Open the localhost URL printed by Astro, typically `http://127.0.0.1:4321/`. To inspect a production artifact locally, stop the development server and run `npm run build` followed by `npm run preview`.

| Command                | Purpose                                                                              |
| ---------------------- | ------------------------------------------------------------------------------------ |
| `npm run dev`          | Local Astro development server                                                       |
| `npm run build`        | Static production artifact in `dist/`                                                |
| `npm run preview`      | Serve the built artifact locally                                                     |
| `npm run check`        | Astro and TypeScript diagnostics                                                     |
| `npm run lint`         | ESLint on source and tests                                                           |
| `npm run format`       | Apply Prettier                                                                       |
| `npm run format:check` | Check formatting without writing                                                     |
| `npm test`             | Unit tests for content and token contrast                                            |
| `npm run test:build`   | Validate internal links, static output, media, and file compatibility after building |

## Structure

- `src/pages/` maps URL paths to static pages. Phase 2 exposes only the design sample.
- `src/layouts/` provides document metadata, the shared shell, text direction, and page width.
- `src/components/common/` contains semantic UI and CV links. `src/components/layout/` owns document, navigation, and theme controls.
- `src/styles/` contains the semantic CSS tokens and shared styles. `src/assets/` contains source assets transformed in the build.
- `src/data/` owns profile and navigation data, content schemas, and the legacy URL registry. `src/content/` is the source of future Markdown collections.
- `public/` contains stable legacy URL assets and public licenses. Existing CSS, JS, and the former README remain accessible at their original paths.
- `tests/` covers contracts on source and static output. `.github/workflows/` contains checks and the disabled deployment template.

## Branch and deployment

Develop on `feature/astro-redesign`. Pull requests and pushes to that branch run checks with read-only repository permissions. `deploy-pages.yml.disabled` is a future manual workflow restricted to `main` and has no effect in its current filename. Do not enable it or change Pages settings until deployment is approved. The sample emits `noindex, nofollow` even in the production build.

See [the foundation guide](docs/foundation.md) for design tokens, content and publishing contracts, compatibility, and future cutover steps.

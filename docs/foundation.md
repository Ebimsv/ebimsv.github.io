# Astro foundation

## Architecture decisions

Astro builds a static document and optimizes the existing portrait at build time. Native HTML handles navigation and disclosure. A small TypeScript enhancement adds Escape, focus restoration, and state synchronization. The sample does not depend on a UI framework or a server runtime. TypeScript checks, typed collection schemas, and Node’s native test runner cover the foundation contracts.

The build includes a WOFF2 Latin subset of Source Sans 3 Variable and one 400-weight Latin WOFF2 of IBM Plex Mono. Vite emits those files locally. The respective OFL licenses are in `public/licenses/`. Persian or non-Latin text uses system font fallback until the pages that need a corresponding web font are added. Source Serif 4 is deferred until a real article layout can be evaluated.

The source photo is retained unchanged at `/images/profile.png`. `src/assets/portrait.webp` is a high-quality, same-dimension derivative used by Astro’s image pipeline. The generated HTML supplies AVIF and WebP, four widths, aspect-ratio-preserving dimensions, and a single high-priority eager portrait. Offscreen figures on future pages use the native lazy default when rendered through Astro’s image component.

The dependency lock pins Astro 7.5.1. The scoped `css-what` 8.1.0 override patches an advisory in the SVG optimizer dependency chain. Recheck the override when upstream updates its supported dependency range.

## Design tokens and components

`src/styles/tokens.css` supplies the approved paper and ink palettes, semantic hover and feedback states, borders, visible focus rings, a 4/8/12/16/24/32/48/64/96 px scale, and a 44 px target token. Subtle dividers are decorative. The control border is a separate token with a tested minimum 3:1 contrast. Text, link states, and feedback tokens are tested to at least 4.5:1 in both palettes. The site container is 70rem and the reading measure is 68ch. Navigation and the hero become two-column or horizontal at 48rem. Grid columns adapt to available space. Menu and skip link use separate layers. Reduced motion removes the button transition.

`BaseLayout` owns `html`, shared metadata, Header, Footer, and the `main` landmark. `PageLayout` applies a site or reading container. `SEOHead` accepts title, description, canonical path, language, image and alt text, and a per-page indexing decision. `Navigation` is shared by desktop and mobile. Add real destinations to `src/data/site.ts` when the relevant page is implemented. Hash links remain in-page navigation and the active page link carries `aria-current=page`. `ThemeToggle` is a labeled native select. `Button` renders an anchor for navigation or a button for actions. CV and professional profile links come from `profile.json`.

Theme choices are System, Light, and Dark. An early inline script restores an explicit choice, the theme follows CSS `color-scheme` in System, and the picker is displayed after initialization. If storage is unavailable, the picker still changes the current page. Without scripting, system colors and the native `details` menu are available. The foundation uses CSS `light-dark()` and targets modern browsers that support it.

## Content model

`src/content.config.ts` maps Writing, Series, Projects, and Research to Markdown loaders with schemas in `src/data/content-schema.ts`. The collections are intentionally empty in Phase 2. Writing supports English and Persian language, explicit publication state, dates, Series order, cover, taxonomy, SEO overrides and provenance URLs. `BaseLayout` selects RTL for Persian documents. Article indexes and navigation will query the collection only in the publishing phase.

Store shared profile, social links, and CV metadata once in `src/data/profile.json`. Add Experience, Education, and Teaching/Course records as separately typed data when their pages are built and reference shared entities by stable IDs. Keep project narratives and publication details in their collections. Slug uniqueness across entries, Series referential integrity and order uniqueness, tag validation, reading metrics, RSS, Pagefind, KaTeX and Mermaid are Phase 4 work. Install MDX only when an interactive article component needs it, and treat it as trusted source code.

## Local authoring roadmap for Phase 4

| Proposed command        | Contract                                                                                                                                                                                |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run post:new`      | Scaffold one Markdown article and its media directory in a private authoring workspace. Require a unique stable ID and slug.                                                            |
| `npm run post:list`     | List local entries and statuses and show blockers for release.                                                                                                                          |
| `npm run post:validate` | Check schema, language, media, dates, taxonomy, and Series references.                                                                                                                  |
| `npm run post:publish`  | After explicit local confirmation, stage reviewed publication content into a working copy as ordinary uncommitted files. Git commit, push, and deploy remain separate explicit actions. |
| `npm run series:new`    | Scaffold a series definition with stable slug.                                                                                                                                          |
| `npm run content:check` | Check duplicate IDs/slugs, Series integrity, public output and absence of draft content.                                                                                                |

Maintain private drafts and original media outside this checkout, such as an unshared local directory or a private repository with restricted access and backups. Excluding drafts from the Astro artifact does not protect their Git history. Preview private work on loopback inside the private workspace. Keep Medium export ZIPs away from the public source checkout. Copy only reviewed publication-ready Markdown and assets into public Git. Published → Archived can preserve the permalink with an archive notice. Published → Draft requires removing the entry from a future artifact and evaluating the already-public Git history and caches.

## Legacy compatibility and deployment gates

`src/data/legacy-urls.json` records the Phase 1 baseline from `f6cdf66735af8fe48fe8604f4314191ff05a65e9`. Entries marked `phase-2` are enforced in the artifact tests. `planned` entries must be restored before a public cutover. Fragment IDs never reach the server, so the final Home should provide each documented anchor or an HTML fallback path. `historical` entries were found in Git history. Check incoming traffic and current responses before creating redirects, and use an approved replacement CV instead of resurfacing old PDFs by default.

Build the release from a reviewed commit and validate the complete artifact, the production canonical, Section/PDF URLs, and a sitemap covering only indexable routes. Keep the sample unindexable and retain the current release until a future deployment phase authorizes switching Pages to Actions. Then update the environment gate and activate the dispatch-only workflow through review. Redeploy the previous known-good artifact or revert the release if smoke checks fail.

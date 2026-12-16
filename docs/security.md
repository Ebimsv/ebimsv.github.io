# Security, privacy and maintenance

## Output and content

The site generates static HTML and has no application server or database. Native Markdown disables raw HTML, validates protocols and bundle paths, and runs KaTeX with trust disabled and expansion limits. Public images must be regular files in the article's media directory. SVG diagrams use an element and attribute allowlist. Node tests cover invalid input, unsupported media and local workspace isolation. The release build checks output symlinks, development paths, credential indicators, indexing consistency and generated structured data. Pattern matching is a targeted check, so review staged paths and values before each push.

The content toolkit requires the private workspace outside Git checkouts and resolves path boundaries before using it. New and published bundles use exclusive file creation and collision checks. Publish and archive require confirmation and support dry run. Private preview copies only the selected draft into a disposable checkout, binds to `127.0.0.1`, clears online contact configuration and cleans up when stopped normally. If forcibly stopped, check the server and remove only its leftover private preview directory. Noindex is a crawler instruction. The private content boundary is the filesystem and build pipeline. See the [authoring guide](authoring-guide.md).

## Contact and data inventory

| Activity                  | Current handling                                                                                                                                                                                              |
| ------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contact form              | The release uses an explicitly opened mail draft. The site does not store a draft or transmit it over HTTP. Email providers process messages when a visitor sends them.                                       |
| Theme                     | The browser stores the chosen theme under `ebimsv.theme`. System colors work without storing visitor identity.                                                                                                |
| Fonts, scripts and search | Fonts and scripts are served locally. Pagefind loads search modules and shards from the same origin only when used.                                                                                           |
| Hosting and links         | The current site is served by GitHub Pages. The planned VPS serves the same static artifact. External repositories, academic profiles and Medium have their own processing and privacy policies when visited. |
| Cookies and analytics     | No first-party tracking cookie, analytics snippet, third-party form account or tracking ID is included in the release.                                                                                        |
| Retention                 | Direct contact correspondence is subject to the sender's and receiver's mailbox policies. A deletion schedule for a future managed service must be approved separately.                                       |

The contact UI publishes a short, linked privacy notice for this behavior. An independent policy page can be reconsidered if the site adds a processor, tracking or more data collection. The notice is an explanation of current behavior. GitHub describes its own handling in its [privacy statement](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement).

The contact adapter validates allowed fields and control characters, encodes mailto arguments and never inserts provider response HTML. It prevents concurrent browser sends and handles rate-limit and uncertain delivery responses. Formspree is exercised only through simulated acceptance and failures. The explicit release build rejects the environment variable for an online provider in this phase. If a later approved release enables a service, review rate limiting, bot prevention, provider-side validation, destination, deliverability, retention and privacy notice against the real configuration. [Contact operations](contact-and-domain.md)

## Dependency and workflow reviews

Use the Node version in `.nvmrc`, install with `npm ci`, and run `npm audit --audit-level=low` during release review. If the audit finds an issue, check affected versions and reachability, update only the necessary dependency or override, review the lockfile and rerun regression and artifact tests. Keep action references pinned to commit SHAs, check workflow permissions and avoid credentials in source, build output, logs and history. The release workflow is currently a disabled template. CI has read-only contents permission and no deploy job. Deploy permissions belong only to the separate deployment job. [GitHub Actions security guidance](https://docs.github.com/en/actions/security-for-github-actions/security-guides/security-hardening-for-github-actions)

A stricter response-header policy depends on hosting support. Validate CSP with the page theme initializer, asset paths and code rendering before enabling enforcement on a host you control. Meta tags cannot substitute for every response header. [CSP reference](https://developer.mozilla.org/en-US/docs/Web/HTTP/Guides/CSP)

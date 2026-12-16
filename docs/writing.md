# Technical publishing

The site builds native Markdown to static HTML using Astro Content Collections. Content and UI stay independent: an article’s permanent URL is `/writing/<slug>/`. Category, tag, series, and publication date changes leave that URL intact. Keep a published slug and ID stable. Page titles, breadcrumbs, canonical URLs, Open Graph, Twitter metadata, and article publication/change times are generated from the entry.

| URL                                                       | Content                                                                                                                 |
| --------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `/writing/`                                               | Featured and latest native articles, available topics, series, and a separate list of external Medium links             |
| `/writing/<slug>/`                                        | A published or archived article. Archived articles retain the URL and display an archive notice.                        |
| `/writing/series/` and `/writing/series/<slug>/`          | Published series with at least one published article                                                                    |
| `/writing/categories/<slug>/` and `/writing/tags/<slug>/` | Only terms with at least one published article                                                                          |
| `/writing/archive/`                                       | Newest-first by year, with static older pages under `archive/page/<number>/` after 40 articles                          |
| `/rss.xml`                                                | Published native entries only, with absolute links, stable IDs, descriptions, publication dates, author, and categories |

Published entries are eligible for discovery. Archived entries are absent from feeds, search, featured and latest lists, recommendations, archive listings, and series counts. Development pages emit `noindex, nofollow`. Only the explicit release build generates a sitemap, and it excludes archive entries, non-self-canonical pages and empty discovery lists. RSS uses the canonical URL for an item’s link and a domain-independent URN from the stable ID for its GUID. For site-first cross-posting, retain the site canonical and record the Medium address in `mediumUrl` after it exists. Set `canonicalUrl` explicitly only for a deliberate canonical decision.

Pagefind runs after Astro and receives only HTML marked as a published article. A new index replaces old shards, including when the last article is archived. Search UI becomes available at ten native published entries. The first query dynamically downloads the local index client and its fragments. The shared index supports exact Persian words and English stemming. Persian morphology and alternate spellings are outside its current search contract. Tags, series, category, and description are included in searchable content.

For VS Code, open the private workspace as its own folder and edit Markdown. Use the built-in Markdown preview for fast proofreading and [Astro](https://marketplace.visualstudio.com/items?itemName=astro-build.astro-vscode) for work on the site. [Markdown All in One](https://marketplace.visualstudio.com/items?itemName=yzhang.markdown-all-in-one) and [Code Spell Checker](https://marketplace.visualstudio.com/items?itemName=streetsidesoftware.code-spell-checker) are optional. The authoritative typography, RTL behavior, figures, headings, Shiki, and KaTeX preview is the local Astro command.

See [the authoring guide](authoring-guide.md) and [metadata reference](article-schema.md).

// Node sets this only for the explicit release build. The dev server always stays noindex.
export const releaseIndexing =
  import.meta.env.PROD && process.env.SITE_INDEXING === "release";

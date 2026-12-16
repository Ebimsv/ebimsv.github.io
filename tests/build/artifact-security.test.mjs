import assert from "node:assert/strict";
import { mkdtemp, mkdir, symlink, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { inspectArtifact } from "../../scripts/release-artifact.mjs";
import { productionOrigin } from "../../src/data/site-origin.ts";

test("artifact checks reject symlinks, hidden source paths and private-key markers", async () => {
  const folder = await mkdtemp(join(tmpdir(), "artifact-check-"));
  try {
    const hidden = join(folder, ".git");
    await mkdir(hidden);
    await assert.rejects(
      inspectArtifact(folder, productionOrigin, false),
      /Unexpected artifact path/,
    );
    await rm(hidden, { recursive: true });
    const link = join(folder, "reference.txt");
    await symlink("/path-not-present", link);
    await assert.rejects(
      inspectArtifact(folder, productionOrigin, false),
      /Unexpected artifact path/,
    );
    await rm(link);
    const studio = join(folder, "studio.js");
    await writeFile(studio, "export {};");
    await assert.rejects(
      inspectArtifact(folder, productionOrigin, false),
      /Unexpected artifact path: studio.js/,
    );
    await rm(studio);
    await writeFile(link, ["-----BEGIN ", "PRIVATE KEY-----"].join(""));
    await assert.rejects(
      inspectArtifact(folder, productionOrigin, false),
      /Sensitive material/,
    );
  } finally {
    await rm(folder, { recursive: true, force: true });
  }
});

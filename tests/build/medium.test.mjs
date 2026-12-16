import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import { document, parseDocument } from "../../scripts/writing-files.ts";
import {
  mediumSetup,
  mediumExample,
  marker,
  exampleId,
  persianId,
} from "../fixtures/medium.mjs";

const zipProgram = `from pathlib import Path
import sys, zipfile
root, output, case = sys.argv[1:]
with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as dest:
    if case == "traversal":
        dest.writestr("posts/../account.html", "never")
    if case == "oversize":
        dest.writestr("posts/oversize.html", b"x" * (4 * 1024 * 1024 + 1))
    for path in Path(root).rglob("*"):
        if path.is_file():
            dest.write(path, path.relative_to(root))
`;

test(
  "Medium ZIP, selection, repeated and interrupted imports, evidence, editorial review and private build isolation",
  { timeout: 90000 },
  () => {
    const setup = mediumSetup();
    const { root, workspace, repo, input, posts, publicRoot } = setup;
    const env = {
      ...process.env,
      WRITING_WORKSPACE: workspace,
      ASTRO_TELEMETRY_DISABLED: "1",
    };
    delete env.NODE_TEST_CONTEXT;
    function call(file, args, override = env) {
      const result = spawnSync(process.execPath, [file, ...args], {
        cwd: repo,
        env: override,
        encoding: "utf8",
        timeout: 25000,
      });
      assert.ifError(result.error);
      return result;
    }
    const migrate = (...args) => call("scripts/medium.ts", args);
    const ok = (result) => {
      assert.equal(result.status, 0, result.stderr + result.stdout);
      return result.stdout;
    };
    const article = (result, id) =>
      JSON.parse(ok(result)).articles.find((entry) => entry.id === id);
    const source = join(posts, "2021-03-04_story-a0b1c2d3e4f5.html");
    const zip = (name, type) => {
      const file = join(root, name);
      const result = spawnSync(
        "python3",
        ["-c", zipProgram, input, file, type],
        { encoding: "utf8", timeout: 10000 },
      );
      ok(result);
      return file;
    };
    try {
      const archive = zip("archive.zip", "good");
      const scanned = article(migrate("scan", archive, "--save"), exampleId);
      assert.equal(scanned.originalPublishedAt, "2021-03-04");
      assert.equal(scanned.originalUpdatedAt, "2021-03-05");
      assert.equal(scanned.sourceStatus, "published");
      assert.deepEqual(scanned.suggestedTags, ["llms"]);
      assert.equal(scanned.seriesSuggestion.order, 1);
      assert.ok(!existsSync(join(workspace, "writing")));
      assert.equal(
        article(
          migrate("import", archive, "--id", "a0b1c2d3e4f5", "--dry-run"),
          exampleId,
        ).state,
        "Discovered",
      );
      assert.notEqual(migrate("import", archive, "--all").status, 0);
      assert.equal(
        article(
          migrate("import", archive, "--id", exampleId, "--confirm"),
          exampleId,
        ).state,
        "Needs Review",
      );
      const draft = join(workspace, "writing", exampleId, "index.md");
      const original = readFileSync(draft, "utf8");
      const { meta, body } = parseDocument(draft);
      assert.equal(meta.status, "draft");
      assert.equal(meta.publishedAt, undefined);
      assert.equal(meta.originalPublishedAt, "2021-03-04");
      assert.equal(meta.originalUpdatedAt, "2021-03-05");
      assert.equal(meta.canonicalUrl, undefined);
      assert.ok(meta.mediumUrl.endsWith("a0b1c2d3e4f5"));
      assert.equal(
        readdirSync(join(workspace, "writing", exampleId, "media")).length,
        1,
      );
      assert.doesNotMatch(body, /PRIVATE_NON_POST_DATA_8|<iframe|javascript:/);
      const again = article(
        migrate("import", archive, "--id", exampleId, "--confirm"),
        exampleId,
      );
      assert.equal(again.state, "Needs Review");
      assert.equal(readFileSync(draft, "utf8"), original);
      assert.ok(!existsSync(join(publicRoot, "writing", exampleId)));

      writeFileSync(
        join(posts, "2021-03-04_two-c0b1c2d3e4f5.html"),
        mediumExample("c0b1c2d3e4f5", "Experimental LLM notes: Part 3"),
      );
      writeFileSync(
        join(posts, "2021-03-04_three-d0b1c2d3e4f5.html"),
        mediumExample("d0b1c2d3e4f5", "Experimental LLM notes: Part 3"),
      );
      writeFileSync(
        join(posts, "2021-03-04_duplicate-a0b1c2d3e4f5.html"),
        readFileSync(source),
      );
      const corrupt = join(posts, "broken.html");
      writeFileSync(corrupt, "<html>account page, no article</html>");
      const partial = migrate("import", posts, "--all", "--confirm");
      assert.equal(partial.status, 1);
      assert.ok(existsSync(join(workspace, "writing", persianId, "index.md")));
      assert.ok(
        JSON.parse(partial.stdout).articles.some(
          (entry) =>
            entry.state === "Skipped" &&
            entry.warnings[0].includes("Duplicate"),
        ),
      );
      const group = JSON.parse(partial.stdout).series[0];
      assert.deepEqual(group.duplicates, [3]);
      assert.deepEqual(group.missingThroughLastObserved, [2]);
      rmSync(corrupt);
      ok(migrate("import", posts, "--all", "--confirm"));
      assert.equal(readFileSync(draft, "utf8"), original);

      ok(migrate("validate", exampleId));
      assert.notEqual(
        migrate("validate", exampleId, "--ready", "--confirm").status,
        0,
      );
      writeFileSync(
        draft,
        document({ ...meta, category: "machine-learning" }, body),
      );
      ok(migrate("validate", exampleId, "--ready", "--confirm"));
      assert.equal(
        article(migrate("status"), exampleId).state,
        "Ready for Publication",
      );
      writeFileSync(
        draft,
        document(
          { ...meta, category: "machine-learning" },
          body + "\nEditorial note.\n",
        ),
      );
      assert.equal(article(migrate("status"), exampleId).state, "Needs Review");
      ok(migrate("report"));
      const report = readFileSync(
        join(workspace, "medium", "report.json"),
        "utf8",
      );
      assert.doesNotMatch(
        report,
        /PRIVATE_NON_POST_DATA_8|SYNTHETIC_MEDIUM_DRAFT_ONLY_8/,
      );
      assert.match(
        readFileSync(join(workspace, "medium", "report.csv"), "utf8"),
        /originalPublishedAt/,
      );
      assert.notEqual(
        migrate("scan", zip("bad-path.zip", "traversal")).status,
        0,
      );
      assert.notEqual(
        migrate("scan", zip("too-large.zip", "oversize")).status,
        0,
      );
      assert.ok(
        !readdirSync(workspace).some((name) => name.startsWith(".medium-")),
      );

      const local = join(repo, "copy.html");
      writeFileSync(local, readFileSync(source));
      assert.notEqual(migrate("scan", local).status, 0);
      assert.notEqual(
        call("scripts/medium.ts", ["import", archive, "--all", "--confirm"], {
          ...env,
          WRITING_WORKSPACE: join(repo, "private"),
        }).status,
        0,
      );
      const clone = join(root, "standalone.md");
      writeFileSync(
        clone,
        "# Manual stand-alone\n\nManual body with **emphasis**.\n",
      );
      const manual = JSON.parse(ok(migrate("scan", clone))).articles[0];
      assert.equal(manual.title, "Manual stand-alone");
      assert.equal(manual.originalPublishedAt, undefined);
      writeFileSync(clone, "# Invalid\n\n[unsafe](javascript:alert(1))\n");
      assert.notEqual(migrate("scan", clone).status, 0);
      const symlink = join(posts, "shortcut.html");
      symlinkSync(source, symlink);
      assert.notEqual(migrate("scan", symlink).status, 0);
      const misleading = join(root, "invalid-media");
      mkdirSync(join(misleading, "media"), { recursive: true });
      const path = join(misleading, "bad.html");
      writeFileSync(
        path,
        mediumExample("e0b1c2d3e4f5").replace(
          "media/chart.svg",
          "media/paint.png",
        ),
      );
      writeFileSync(
        join(misleading, "media", "paint.png"),
        "<script>unsafe()</script>",
      );
      const badMedia = article(migrate("scan", path), "medium-e0b1c2d3e4f5");
      assert.equal(badMedia.media[0].local, undefined);

      const build = call("scripts/build.mjs", ["--release"]);
      ok(build);
      const release = join(repo, "dist-release");
      for (const path of [
        "index.html",
        "rss.xml",
        "sitemap.xml",
        "writing/index.html",
      ]) {
        assert.doesNotMatch(
          readFileSync(join(release, path), "utf8"),
          new RegExp(marker + "|" + exampleId),
        );
      }
      assert.ok(!existsSync(join(release, "pagefind")));
      assert.ok(!existsSync(join(release, "scripts", "medium.ts")));
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);

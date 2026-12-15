import assert from "node:assert/strict";
import test from "node:test";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { SaxesParser } from "saxes";
import {
  bundle,
  populatedFixtures,
  privateSentinel,
  archivedSentinel,
  temporaryCheckout,
} from "../fixtures/writing.mjs";

test(
  "isolated authoring, math, media, RSS, search and draft exclusion",
  { timeout: 120000 },
  () => {
    const setup = temporaryCheckout();
    const { repo, root, workspace, publicRoot } = setup;
    const customOrigin = "https://ebimsv.com";
    const env = {
      ...process.env,
      ASTRO_TELEMETRY_DISABLED: "1",
      WRITING_WORKSPACE: workspace,
      SITE_URL: customOrigin,
    };
    delete env.NODE_TEST_CONTEXT;
    const cli = (args, override = env) =>
      spawnSync(process.execPath, ["scripts/author.ts", ...args], {
        cwd: repo,
        env: override,
        encoding: "utf8",
        timeout: 15000,
      });
    const pass = (args) => {
      const r = cli(args);
      assert.ifError(r.error);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      return r.stdout;
    };
    const build = () => {
      const r = spawnSync("npm", ["run", "build"], {
        cwd: repo,
        env,
        encoding: "utf8",
        timeout: 75000,
      });
      assert.ifError(r.error);
      assert.equal(r.status, 0, r.stdout + r.stderr);
      return r.stdout;
    };

    try {
      const args = [
        "post:new",
        "--title",
        "Acceptance draft",
        "--description",
        "Temporary authoring test.",
        "--category",
        "engineering",
      ];
      pass([...args, "--dry-run"]);
      assert.ok(!existsSync(join(workspace, "writing")));
      pass(args);
      const draft = join(workspace, "writing", "acceptance-draft", "index.md");
      const original = readFileSync(draft, "utf8");
      assert.notEqual(cli(args).status, 0);
      assert.equal(readFileSync(draft, "utf8"), original);
      assert.notEqual(
        cli(args, { ...env, WRITING_WORKSPACE: join(repo, "private") }).status,
        0,
      );
      assert.match(
        pass(["post:list", "--status", "draft"]),
        /acceptance-draft/,
      );
      pass(["post:validate", "acceptance-draft"]);
      assert.notEqual(cli(["post:publish", "acceptance-draft"]).status, 0);
      pass(["post:publish", "acceptance-draft", "--dry-run"]);
      assert.ok(!existsSync(join(publicRoot, "writing", "acceptance-draft")));
      pass([
        "series:new",
        "--title",
        "Acceptance series",
        "--description",
        "Temporary series.",
      ]);
      pass(["series:publish", "acceptance-series", "--confirm"]);
      pass([
        "post:publish",
        "acceptance-draft",
        "--date",
        "2026-06-12",
        "--confirm",
      ]);
      pass(["post:archive", "acceptance-draft", "--dry-run"]);
      pass(["post:archive", "acceptance-draft", "--confirm"]);
      assert.match(
        readFileSync(
          join(publicRoot, "writing", "acceptance-draft", "index.md"),
          "utf8",
        ),
        /status: "archived"/,
      );
      assert.equal(readFileSync(draft, "utf8"), original);
      pass(["post:validate"]);

      bundle(
        workspace,
        "writing",
        {
          id: "hidden",
          slug: "hidden",
          title: "Private draft",
          description: "This stays outside the site checkout.",
          status: "draft",
        },
        `## Private\n\n${privateSentinel}\n`,
      );
      const misplaced = bundle(
        publicRoot,
        "writing",
        {
          id: "misplaced",
          slug: "misplaced",
          title: "Misplaced test draft",
          description: "Writing validation must reject this public path.",
          status: "draft",
        },
        `## Private\n\n${privateSentinel}\n`,
      );
      const rejected = cli(["content:check"]);
      assert.ifError(rejected.error);
      assert.equal(rejected.status, 1);
      assert.match(rejected.stderr, /outside the public checkout/);
      assert.doesNotMatch(rejected.stderr, new RegExp(privateSentinel));
      rmSync(misplaced, { recursive: true, force: true });
      populatedFixtures(setup);
      assert.doesNotMatch(build(), new RegExp(privateSentinel));

      const output = join(repo, "dist");
      const read = (path) => readFileSync(join(output, path), "utf8");
      const html = read("writing/fixture-evaluation-one/index.html");
      for (const required of [
        'class="astro-code',
        "<math",
        "<figure",
        "table-scroll",
        "line-highlight",
        "srcset=",
        "check-the-implementation",
        "data-callout",
        "footnote",
        "data-writing-published",
        "<figcaption",
      ])
        assert.ok(html.includes(required), required);
      const fa = read("writing/fixture-persian/index.html");
      assert.match(fa, /<html lang="fa" dir="rtl">/);
      assert.match(html, /<html lang="en" dir="ltr">/);
      const contact = read("contact/index.html");
      assert.ok(
        contact.includes(`rel="canonical" href="${customOrigin}/contact/"`),
      );
      assert.ok(
        contact.includes(
          `property="og:url" content="${customOrigin}/contact/"`,
        ),
      );
      assert.ok(
        contact.includes(
          `name="twitter:image" content="${customOrigin}/images/social-card.jpg"`,
        ),
      );
      assert.ok(contact.includes('href="https://github.com/Ebimsv"'));
      assert.ok(contact.includes('href="https://www.linkedin.com/in/ebimsv/"'));
      assert.ok(
        html.includes(
          `rel="canonical" href="${customOrigin}/writing/fixture-evaluation-one/"`,
        ),
      );
      assert.match(
        read("cv/index.html"),
        /href="\/files\/Ebrahim_Mousavi_Academic_CV\.pdf"/,
      );
      assert.match(read("writing/index.html"), /href="https:\/\/medium\.com\//);

      assert.match(
        read("writing/fixture-independent/index.html"),
        /rel="canonical" href="https:\/\/example.org\/fixture-reference\//,
      );
      const sequence = read("writing/series/fixture-series/index.html");
      assert.ok(
        sequence.indexOf("fixture-evaluation-one/") <
          sequence.indexOf("fixture-evaluation-two/"),
      );
      assert.ok(
        sequence.indexOf("fixture-evaluation-two/") <
          sequence.indexOf("fixture-evaluation-three/"),
      );
      assert.match(html, /Series navigation/);
      assert.match(
        read("writing/fixture-archived/index.html"),
        new RegExp(archivedSentinel),
      );
      assert.doesNotMatch(
        read("writing/fixture-archived/index.html"),
        /data-writing-published/,
      );
      assert.doesNotMatch(
        read("writing/archive/index.html"),
        /fixture-archived\/|acceptance-draft\//,
      );
      assert.ok(
        existsSync(
          join(output, "writing/categories/machine-learning/index.html"),
        ),
      );
      assert.ok(existsSync(join(output, "writing/tags/python/index.html")));
      assert.ok(
        !existsSync(join(output, "writing/categories/research/index.html")),
      );
      assert.ok(
        !existsSync(
          join(output, "writing/series/acceptance-series/index.html"),
        ),
      );

      const rss = read("rss.xml");
      const parser = new SaxesParser();
      parser.write(rss).close();
      assert.equal([...rss.matchAll(/<item>/g)].length, 10);
      assert.ok(
        rss.includes(`<link>${customOrigin}/writing/fixture-persian/</link>`),
      );
      assert.ok(rss.includes(`href="${customOrigin}/rss.xml"`));
      assert.match(rss, /<guid isPermaLink="false">urn:ebimsv:writing:/);
      assert.doesNotMatch(rss, /ebimsv\.github\.io/);
      assert.doesNotMatch(
        rss,
        /medium\.com|fixture-archived\/|acceptance-draft\/|PRIVATE_ONLY/,
      );
      const search = JSON.parse(read("pagefind/pagefind-entry.json"));
      assert.equal(
        Object.values(search.languages).reduce((n, l) => n + l.page_count, 0),
        10,
      );
      for (const file of readdirSync(output, {
        recursive: true,
        withFileTypes: true,
      }).filter((f) => f.isFile())) {
        assert.ok(
          !readFileSync(join(file.parentPath, file.name)).includes(
            privateSentinel,
          ),
          file.name,
        );
      }
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  },
);

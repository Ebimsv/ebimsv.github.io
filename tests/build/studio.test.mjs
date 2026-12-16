import { Buffer } from "node:buffer";
import { URL } from "node:url";
import assert from "node:assert/strict";
import { once } from "node:events";
import { execFileSync, spawn } from "node:child_process";
import {
  existsSync,
  readFileSync,
  readdirSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { request, createServer } from "node:http";
import { join } from "node:path";
import process from "node:process";
import test from "node:test";
import { setTimeout } from "node:timers/promises";
import { mediumExample, exampleId, marker } from "../fixtures/medium.mjs";
import { temporaryCheckout } from "../fixtures/writing.mjs";

const { fetch } = globalThis;
const draftMarker = "STUDIO_PRIVATE_SENTINEL_9048";
const image = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="48" viewBox="0 0 64 48"><rect width="64" height="48" fill="green"/></svg>',
).toString("base64");

async function freePort() {
  const reservation = createServer();
  reservation.listen(0, "127.0.0.1");
  await once(reservation, "listening");
  const { port } = reservation.address();
  await new Promise((resolve) => reservation.close(resolve));
  return port;
}

async function studio(t) {
  const setup = temporaryCheckout();
  const port = await freePort();
  const previewPort = await freePort();
  const origin = `http://127.0.0.1:${port}`;
  const env = {
    ...process.env,
    ASTRO_TELEMETRY_DISABLED: "1",
    CONTACT_FORMSPREE_ID: "",
    WRITING_WORKSPACE: setup.workspace,
    STUDIO_PORT: String(port),
    STUDIO_PREVIEW_PORT: String(previewPort),
  };
  delete env.NODE_TEST_CONTEXT;
  const child = spawn(process.execPath, ["scripts/studio/server.ts"], {
    cwd: setup.repo,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (chunk) => {
    output += chunk;
  });
  child.stderr.on("data", (chunk) => {
    output += chunk;
  });
  const closed = once(child, "close");
  t.after(async () => {
    child.kill("SIGTERM");
    try {
      await closed;
    } finally {
      rmSync(setup.root, { recursive: true, force: true });
    }
  });
  let session;
  for (let tries = 0; tries < 80; tries++) {
    if (child.exitCode !== null) break;
    try {
      const response = await fetch(`${origin}/api/session`);
      if (response.ok) {
        session = await response.json();
        break;
      }
    } catch {
      // The server has not bound its socket yet.
    }
    await setTimeout(75);
  }
  assert.ok(session?.token, output);
  const headers = {
    Origin: origin,
    "Content-Type": "application/json",
    "X-Studio-Token": session.token,
  };
  const call = (action, value = {}, override = {}) =>
    fetch(`${origin}/api/${action}`, {
      method: "POST",
      headers: { ...headers, ...override },
      body: JSON.stringify(value),
    });
  async function ok(action, value) {
    const response = await call(action, value);
    const data = await response.json();
    assert.equal(response.status, 200, `${action}: ${data.error}`);
    return data.result;
  }
  return { ...setup, env, origin, port, previewPort, call, ok };
}

test(
  "Studio gates loopback operations, request origin, token and file boundaries",
  { timeout: 45000 },
  async (t) => {
    const app = await studio(t);
    const home = await fetch(app.origin);
    assert.equal(home.status, 200);
    assert.match(
      home.headers.get("content-security-policy"),
      /script-src 'self'.*frame-ancestors 'none'/,
    );
    assert.equal(home.headers.get("cache-control"), "no-store");
    assert.equal(home.headers.get("x-content-type-options"), "nosniff");
    assert.match(await home.text(), /EBIMSV Studio/);
    const rebinding = await new Promise((resolve, reject) => {
      const req = request(
        {
          hostname: "127.0.0.1",
          port: app.port,
          path: "/api/session",
          headers: { Host: "rebinding.invalid" },
        },
        (res) => {
          res.resume();
          resolve(res.statusCode);
        },
      );
      req.on("error", reject);
      req.end();
    });
    assert.equal(rebinding, 403);
    assert.equal(
      (
        await fetch(`${app.origin}/api/session`, {
          headers: { "Sec-Fetch-Site": "cross-site" },
        })
      ).status,
      403,
    );
    assert.equal(
      (await app.call("dashboard", {}, { Origin: "http://127.0.0.1:4300" }))
        .status,
      403,
    );
    assert.equal(
      (await app.call("dashboard", {}, { "X-Studio-Token": "0".repeat(64) }))
        .status,
      403,
    );
    assert.equal(
      (await app.call("dashboard", {}, { "Content-Type": "text/plain" }))
        .status,
      415,
    );
    assert.equal(
      (await app.call("dashboard", { data: "a".repeat(2 * 1024 * 1024) }))
        .status,
      413,
    );
    assert.equal((await app.call("execute", { command: "pwd" })).status, 404);
    assert.equal((await app.call("publish", { slug: "example" })).status, 404);
    assert.equal(
      (await app.call("draft", { kind: "writing", slug: "../profile" })).status,
      404,
    );
    assert.equal(
      (await fetch(`${app.origin}/%2e%2e%2fpackage.json`)).status,
      404,
    );

    const key = { kind: "writing", slug: "studio-test" };
    await app.ok("create", {
      ...key,
      title: "<img src=x onerror=alert(1)>",
      description: "--confirm",
      language: "en",
      template: "technical",
    });
    const { meta, revision } = await app.ok("draft", key);
    assert.equal(meta.title, "<img src=x onerror=alert(1)>");
    assert.equal(meta.description, "--confirm");
    assert.equal(
      (await app.call("draft", { kind: "writing", slug: "../studio-test" }))
        .status,
      422,
    );
    assert.equal(
      (await app.call("image", { ...key, name: "../index.md", base64: image }))
        .status,
      400,
    );
    assert.equal(
      (
        await app.call("image", {
          ...key,
          name: "active.svg",
          base64: Buffer.from("<svg><script>bad()</script></svg>").toString(
            "base64",
          ),
        })
      ).status,
      422,
    );
    const target = join(app.workspace, "writing", key.slug, "index.md");
    const original = readFileSync(target, "utf8");
    await app.ok("save", { ...key, meta, revision, body: "Updated draft." });
    assert.equal(
      (await app.call("save", { ...key, meta, revision, body: "Stale edit" }))
        .status,
      409,
    );
    const outside = join(app.root, "outside.md");
    writeFileSync(outside, original);
    rmSync(target);
    symlinkSync(outside, target);
    assert.equal((await app.call("draft", key)).status, 404);
    assert.equal(
      (await app.call("save", { ...key, meta, revision, body: "Do not write" }))
        .status,
      404,
    );
    assert.equal(readFileSync(outside, "utf8"), original);
    symlinkSync(outside, join(app.workspace, "medium-inbox", "outside.md"));
    assert.equal(
      (await app.call("medium-scan", { file: "outside.md" })).status,
      400,
    );
  },
);

test(
  "Studio authors Persian content, previews Astro and imports Medium privately",
  { timeout: 95000 },
  async (t) => {
    const app = await studio(t);
    const series = {
      kind: "series",
      slug: "test-series",
      title: "Test series",
      description: "Private synthetic series",
    };
    await app.ok("create", series);
    const group = await app.ok("draft", series);
    const key = { kind: "writing", slug: "studio-persian" };
    await app.ok("create", {
      ...key,
      title: "یادداشت آزمایشی",
      description: "نمونهٔ مصنوعی",
      language: "fa",
      template: "technical",
    });
    const { meta, revision } = await app.ok("draft", key);
    const { path } = await app.ok("image", {
      ...key,
      name: "figure.svg",
      base64: image,
    });
    assert.equal(
      (await app.call("image", { ...key, name: "figure.svg", base64: image }))
        .status,
      422,
    );
    await app.ok("save", {
      ...key,
      revision,
      meta: {
        ...meta,
        category: "engineering",
        seriesId: group.meta.id,
        seriesOrder: 1,
      },
      body: `## نمونه\n\n${draftMarker} $x^2$\n\n![نمودار آزمایشی](${path})\n`,
    });
    assert.match(await app.ok("validate"), /All articles and series validated/);
    const taxonomy = (await app.ok("dashboard")).taxonomy;
    const categories = taxonomy.data.categories.filter(
      ({ id }) => id !== "engineering",
    );
    assert.equal(
      (
        await app.call("taxonomy", {
          revision: taxonomy.revision,
          data: { ...taxonomy.data, categories },
        })
      ).status,
      422,
    );
    const { url } = await app.ok("preview-article", key);
    const page = await fetch(url);
    assert.equal(page.status, 200);
    assert.match(
      page.headers.get("content-security-policy"),
      /frame-ancestors http:\/\/127\.0\.0\.1/,
    );
    assert.equal(page.headers.get("access-control-allow-origin"), null);
    assert.equal(
      (await fetch(url, { headers: { "Sec-Fetch-Site": "cross-site" } }))
        .status,
      403,
    );
    const html = await page.text();
    assert.match(html, /lang="fa" dir="rtl"/);
    assert.match(html, /noindex, nofollow/);
    assert.match(html, /<math/);
    assert.match(html, new RegExp(draftMarker));
    const previewOrigin = new URL(url).origin;
    assert.doesNotMatch(
      await (await fetch(`${previewOrigin}/rss.xml`)).text(),
      new RegExp(draftMarker),
    );
    assert.equal((await app.ok("preview-site")).url, `${previewOrigin}/`);
    assert.equal((await fetch(url)).status, 404);
    await app.ok("preview-stop");
    await assert.rejects(fetch(previewOrigin));
    assert.equal(
      readdirSync(app.workspace).filter((name) => name.startsWith(".preview-"))
        .length,
      0,
    );
    assert.ok(
      (await app.ok("portfolio")).some(
        ({ path }) => path === "src/data/profile.json",
      ),
    );

    const file = "example.html";
    writeFileSync(
      join(app.workspace, "medium-inbox", file),
      mediumExample("a0b1c2d3e4f5"),
    );
    assert.match(await app.ok("medium-scan", { file }), new RegExp(exampleId));
    const choice = { file, ids: [exampleId], all: false };
    await app.ok("medium-import", { ...choice, dryRun: true });
    const importedDraft = { kind: "writing", slug: exampleId };
    assert.equal((await app.call("draft", importedDraft)).status, 404);
    await app.ok("medium-import", { ...choice, dryRun: false });
    assert.match(
      (await app.ok("draft", importedDraft)).body.replaceAll("\\_", "_"),
      new RegExp(marker),
    );
    assert.match(
      await app.ok("medium-review", { id: exampleId }),
      /Needs Review/,
    );
    await app.ok("medium-report");
    assert.ok(existsSync(join(app.workspace, "medium", "report.csv")));

    execFileSync(process.execPath, ["scripts/build.mjs", "--release"], {
      cwd: app.repo,
      env: app.env,
    });
    const release = join(app.repo, "dist-release");
    const files = readdirSync(release, {
      recursive: true,
      withFileTypes: true,
    }).filter((entry) => entry.isFile());
    for (const file of files) {
      assert.doesNotMatch(
        join(file.parentPath, file.name),
        /studio\.js|medium-inbox|studio-persian|medium-a0b1c2d3e4f5/,
      );
      if (/\.(?:html|xml|js|json)$/.test(file.name))
        assert.doesNotMatch(
          readFileSync(join(file.parentPath, file.name), "utf8"),
          /STUDIO_PRIVATE_SENTINEL_9048|SYNTHETIC_MEDIUM_DRAFT_ONLY_8|EBIMSV Studio/,
        );
    }
  },
);

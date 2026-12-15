import { execFileSync } from "node:child_process";
import console from "node:console";
import process from "node:process";
import { resolve } from "node:path";
import { getSiteOrigin } from "../src/data/site-origin.ts";
import { inspectArtifact } from "./release-artifact.mjs";

const args = process.argv.slice(2);
if (args.length && (args.length !== 1 || args[0] !== "--release"))
  throw new Error("Use npm run build or npm run build:release.");

const release = args[0] === "--release";
const output = release ? "dist-release" : "dist";
const origin = getSiteOrigin();
const env = {
  ...process.env,
  ASTRO_TELEMETRY_DISABLED: "1",
  SITE_INDEXING: release ? "release" : "preview",
  SITE_URL: origin,
};
if (release && process.env.CONTACT_FORMSPREE_ID)
  throw new Error(
    "This release candidate uses direct email. Remove CONTACT_FORMSPREE_ID.",
  );

const run = (...files) =>
  execFileSync(process.execPath, files, { env, stdio: "inherit" });
run("scripts/author.ts", "content:check");
run("node_modules/astro/bin/astro.mjs", "build", "--outDir", output);
run("scripts/pagefind.mjs", output);
const count = await inspectArtifact(resolve(output), origin, release);
console.log(
  `${output}: ${release ? "release" : "preview"}, ${count} indexable page(s).`,
);

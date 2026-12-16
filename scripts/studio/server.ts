import { randomBytes, timingSafeEqual } from "node:crypto";
import {
  createServer,
  type IncomingMessage,
  type ServerResponse,
} from "node:http";
import { readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { getPrivateRoot } from "../writing-files.ts";
import {
  createWorkspace,
  kind,
  maxImageBytes,
  object,
  slug,
  StudioError,
} from "./workspace.ts";
import { studioCommands } from "./commands.ts";

const repo = realpathSync(fileURLToPath(new URL("../../", import.meta.url)));
const host = "127.0.0.1";

function port(name: string, fallback: number) {
  const value = Number(process.env[name] ?? fallback);
  if (!Number.isInteger(value) || value < 1024 || value > 65535)
    throw new Error(`${name} must be a port between 1024 and 65535.`);
  return value;
}

const studioPort = port("STUDIO_PORT", 4310);
const previewPort = port("STUDIO_PREVIEW_PORT", 4331);
if (previewPort === studioPort)
  throw new Error("Studio and preview require distinct ports.");
const authority = `${host}:${studioPort}`;
const origin = `http://${authority}`;
const root = getPrivateRoot(
  repo,
  process.env.WRITING_WORKSPACE ||
    join(homedir(), ".local/share/ebimsv-writing"),
);
const workspace = createWorkspace(repo, root);
const commands = studioCommands(repo, root, origin, previewPort);
const token = randomBytes(32).toString("hex");
const assets = new Map(
  [
    ["/", "index.html", "text/html"],
    ["/studio.css", "studio.css", "text/css"],
    ["/studio.js", "studio.js", "text/javascript"],
  ].map(([route, file, type]) => [
    route,
    { bytes: readFileSync(new URL(file, import.meta.url)), type },
  ]),
);

const actions = {
  dashboard: () => workspace.dashboard(),
  draft: (input: Record<string, unknown>) =>
    workspace.draft(input.kind, input.slug),
  save: workspace.saveDraft,
  image: workspace.uploadImage,
  taxonomy: workspace.saveTaxonomy,
  portfolio: () => workspace.portfolio(),
  create: (input: Record<string, unknown>) =>
    commands.createDraft(input, kind(input.kind) === "series"),
  validate: () => commands.run("author.ts", ["post:validate"]),
  "validate-public": () => commands.run("author.ts", ["content:check"]),
  "preview-article": (input: Record<string, unknown>) =>
    commands.preview(slug(input.slug)),
  "preview-site": () => commands.preview(),
  "preview-stop": () => commands.stopPreview(),
  "medium-status": () => commands.run("medium.ts", ["status"]),
  "medium-scan": (input: Record<string, unknown>) =>
    commands.run("medium.ts", [
      "scan",
      "--save",
      workspace.mediumInput(input.file),
    ]),
  "medium-import": (input: Record<string, unknown>) => {
    if (
      !Array.isArray(input.ids) ||
      input.ids.length > 100 ||
      (input.all === true) === Boolean(input.ids.length)
    )
      throw new StudioError("Select all or provide between 1 and 100 IDs.");
    return commands.run("medium.ts", [
      "import",
      input.dryRun === false ? "--confirm" : "--dry-run",
      ...(input.all === true
        ? ["--all"]
        : input.ids.map((id) => `--id=${slug(id)}`)),
      workspace.mediumInput(input.file),
    ]);
  },
  "medium-review": (input: Record<string, unknown>) =>
    commands.run("medium.ts", ["review", slug(input.id)]),
  "medium-validate": (input: Record<string, unknown>) =>
    commands.run("medium.ts", [
      "validate",
      slug(input.id),
      ...(input.ready === true ? ["--ready", "--confirm"] : []),
    ]),
  "medium-report": () => commands.run("medium.ts", ["report"]),
};

function send(response: ServerResponse, status: number, body: unknown) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
  });
  response.end(JSON.stringify(body));
}

async function readBody(request: IncomingMessage, limit: number) {
  if (Number(request.headers["content-length"]) > limit)
    throw new StudioError("Request exceeds the size limit.", 413);
  const chunks: Buffer[] = [];
  let size = 0;
  // Preserve the connection long enough to send a bounded error response.
  for await (const chunk of request.iterator({ destroyOnReturn: false })) {
    size += chunk.length;
    if (size > limit)
      throw new StudioError("Request exceeds the size limit.", 413);
    chunks.push(chunk);
  }
  try {
    return object(JSON.parse(Buffer.concat(chunks).toString("utf8")));
  } catch {
    throw new StudioError("Invalid JSON request.");
  }
}

let busy = false;
const server = createServer(async (request, response) => {
  response.setHeaders(
    new Headers({
      "Cache-Control": "no-store",
      "Content-Security-Policy": `default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src http://${host}:${previewPort}; frame-ancestors 'none'; base-uri 'none'; form-action 'none'`,
      "Cross-Origin-Resource-Policy": "same-origin",
      "Referrer-Policy": "no-referrer",
      "X-Content-Type-Options": "nosniff",
      "X-Frame-Options": "DENY",
      "X-Robots-Tag": "noindex, nofollow",
    }),
  );
  try {
    const site = request.headers["sec-fetch-site"];
    if (
      request.headers.host !== authority ||
      (site && site !== "same-origin" && site !== "none")
    )
      throw new StudioError("Open Studio at its exact loopback address.", 403);
    const route = request.url ?? "";
    if (request.method === "GET") {
      const asset = assets.get(route);
      if (asset) {
        response.writeHead(200, {
          "Content-Type": `${asset.type}; charset=utf-8`,
        });
        response.end(asset.bytes);
        return;
      }
      if (route === "/api/session") return send(response, 200, { token });
    }
    if (request.method !== "POST" || !route.startsWith("/api/"))
      throw new StudioError("Route not found.", 404);
    const provided = request.headers["x-studio-token"];
    if (
      request.headers.origin !== origin ||
      typeof provided !== "string" ||
      !/^[a-f0-9]{64}$/.test(provided) ||
      !timingSafeEqual(Buffer.from(provided), Buffer.from(token))
    )
      throw new StudioError("Invalid Studio session. Reload the panel.", 403);
    if (request.headers["content-type"] !== "application/json")
      throw new StudioError("Expected application/json.", 415);
    const action = route.slice(5) as keyof typeof actions;
    if (!Object.hasOwn(actions, action))
      throw new StudioError("Action not found.", 404);
    if (busy)
      throw new StudioError(
        "Another Studio request is in progress. Try again.",
        409,
      );
    busy = true;
    try {
      const limit =
        action === "image"
          ? Math.ceil(maxImageBytes / 3) * 4 + 2048
          : 2 * 1024 * 1024;
      const input = await readBody(request, limit);
      send(response, 200, { result: (await actions[action](input)) ?? null });
    } finally {
      busy = false;
    }
  } catch (error) {
    const status = error instanceof StudioError ? error.status : 422;
    if (status === 413) response.setHeader("Connection", "close");
    send(response, status, {
      error: error instanceof Error ? error.message : "The request failed.",
    });
  }
});
server.requestTimeout = 20_000;
server.headersTimeout = 10_000;
server.listen(studioPort, host, () =>
  console.log(`EBIMSV Studio: ${origin}/\nPrivate workspace: ${root}`),
);
for (const signal of ["SIGINT", "SIGTERM"] as const)
  process.once(signal, async () => {
    server.close();
    try {
      await commands.shutdown();
    } catch (error) {
      console.error(error);
      process.exitCode = 1;
    }
  });

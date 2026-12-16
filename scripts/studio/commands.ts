import { execFile, spawn, type ChildProcess } from "node:child_process";
import { join } from "node:path";
import { promisify, stripVTControlCharacters } from "node:util";
import { field, StudioError, slug } from "./workspace.ts";

const execute = promisify(execFile);

export function studioCommands(
  repo: string,
  root: string,
  studioOrigin: string,
  previewPort: number,
) {
  const previewOrigin = `http://127.0.0.1:${previewPort}`;
  const options = {
    cwd: repo,
    env: {
      ...process.env,
      WRITING_WORKSPACE: root,
      CONTACT_FORMSPREE_ID: "",
      SITE_INDEXING: "preview",
      ASTRO_TELEMETRY_DISABLED: "1",
      STUDIO_PREVIEW_ORIGIN: studioOrigin,
      FORCE_COLOR: "0",
    },
    maxBuffer: 16 * 1024 * 1024,
    timeout: 90_000,
  };
  let child: ChildProcess | undefined;
  let closing = false;

  async function run(script: "author.ts" | "medium.ts", args: string[]) {
    try {
      const { stdout } = await execute(
        process.execPath,
        [join(repo, "scripts", script), ...args],
        options,
      );
      return stdout.trim();
    } catch (error) {
      const output = error as {
        stdout?: string;
        stderr?: string;
        killed?: boolean;
      };
      throw new StudioError(
        output.killed
          ? "The command timed out or exceeded the output limit."
          : [output.stderr, output.stdout]
              .filter(Boolean)
              .join("\n")
              .trim()
              .slice(0, 16000) || "The local command failed.",
        422,
      );
    }
  }

  async function stopPreview() {
    const current = child;
    if (!current || current.exitCode !== null || current.signalCode !== null)
      return;
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        current.removeListener("close", closed);
        reject(
          new StudioError(
            "Preview did not stop. Close the Studio process before retrying.",
            503,
          ),
        );
      }, 6000);
      function closed() {
        clearTimeout(timer);
        resolve();
      }
      current.once("close", closed);
      current.kill("SIGTERM");
    });
  }

  async function preview(key?: string) {
    await stopPreview();
    if (closing) throw new StudioError("Studio is shutting down.", 503);
    const article = key !== undefined;
    const path = article ? `/writing/${slug(key)}/` : "/";
    const args = article
      ? [
          join(repo, "scripts/author.ts"),
          "post:preview",
          key,
          `--port=${previewPort}`,
        ]
      : [
          join(repo, "node_modules/astro/bin/astro.mjs"),
          "dev",
          "--ignore-lock",
          "--host",
          "127.0.0.1",
          "--port",
          String(previewPort),
        ];
    const proc = spawn(process.execPath, args, {
      cwd: options.cwd,
      env: options.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child = proc;
    proc.once("close", () => {
      if (child === proc) child = undefined;
    });
    try {
      await new Promise<void>((resolve, reject) => {
        let output = "";
        const timer = setTimeout(
          () =>
            done(
              new StudioError("Astro did not start the preview in time.", 503),
            ),
          20_000,
        );
        function done(error?: Error) {
          clearTimeout(timer);
          proc.removeListener("close", closed);
          if (error) reject(error);
          else resolve();
        }
        function closed() {
          done(
            new StudioError(
              stripVTControlCharacters(output).trim() ||
                "Astro could not start.",
              422,
            ),
          );
        }
        function collect(chunk: Buffer) {
          output = (output + chunk.toString()).slice(-8000);
          const log = stripVTControlCharacters(output);
          if (
            log
              .split("\n")
              .some(
                (line) =>
                  /\bLocal\s+http:/.test(line) &&
                  line.includes(`${previewOrigin}/`),
              )
          )
            done();
        }
        proc.stdout.on("data", collect);
        proc.stderr.on("data", collect);
        proc.once("close", closed);
        proc.once("error", done);
      });
      const response = await fetch(previewOrigin + path, {
        redirect: "error",
        signal: AbortSignal.timeout(12000),
      });
      await response.arrayBuffer();
      if (!response.ok)
        throw new StudioError(
          "Astro could not render the preview. Check the draft and its media.",
          422,
        );
      return { url: previewOrigin + path };
    } catch (error) {
      await stopPreview();
      throw error;
    }
  }

  function createDraft(input: Record<string, unknown>, series: boolean) {
    const args = [
      series ? "series:new" : "post:new",
      `--slug=${slug(input.slug)}`,
      `--title=${field(input.title, "title", 250)}`,
      `--description=${field(input.description, "description", 1500)}`,
    ];
    if (!series) {
      args.push(`--language=${field(input.language, "language", 2)}`);
      args.push(`--template=${field(input.template, "template", 20)}`);
    }
    return run("author.ts", args);
  }

  function shutdown() {
    closing = true;
    return stopPreview();
  }

  return { run, preview, stopPreview, createDraft, shutdown };
}

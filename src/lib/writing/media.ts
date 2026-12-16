import {
  existsSync,
  lstatSync,
  readFileSync,
  readdirSync,
  realpathSync,
} from "node:fs";
import { dirname, isAbsolute, relative, resolve, sep } from "node:path";
import { SaxesParser } from "saxes";
import { mediaPath } from "../../data/writing-schema.ts";

const svgTags = new Set([
  "svg",
  "g",
  "path",
  "rect",
  "line",
  "polyline",
  "polygon",
  "circle",
  "ellipse",
  "text",
  "tspan",
  "title",
  "desc",
]);
const svgAttributes = new Set([
  "xmlns",
  "viewBox",
  "width",
  "height",
  "d",
  "x",
  "y",
  "x1",
  "y1",
  "x2",
  "y2",
  "cx",
  "cy",
  "r",
  "rx",
  "ry",
  "points",
  "fill",
  "stroke",
  "stroke-width",
  "stroke-linecap",
  "stroke-linejoin",
  "opacity",
  "fill-opacity",
  "stroke-opacity",
  "font-family",
  "font-size",
  "font-weight",
  "text-anchor",
  "dominant-baseline",
  "transform",
]);

export function validateSvg(svg: string) {
  const parser = new SaxesParser();
  let root = false;
  const reject = () => {
    throw new Error(
      "SVG must contain only approved static diagram elements and attributes.",
    );
  };
  parser.on("doctype", reject);
  parser.on("processinginstruction", reject);
  parser.on("opentag", ({ name, attributes }) => {
    if (!root) {
      if (
        name !== "svg" ||
        attributes.xmlns !== "http://www.w3.org/2000/svg" ||
        !/^\d+(?:\.\d+)?$/.test(attributes.width ?? "") ||
        !/^\d+(?:\.\d+)?$/.test(attributes.height ?? "") ||
        Number(attributes.width) <= 0 ||
        Number(attributes.height) <= 0
      )
        reject();
      root = true;
    }
    if (!svgTags.has(name)) reject();
    for (const [key, value] of Object.entries(attributes)) {
      if (
        !svgAttributes.has(key) ||
        /url\(|[<>]/i.test(value) ||
        (key === "xmlns" && value !== "http://www.w3.org/2000/svg")
      )
        reject();
    }
  });
  parser.write(svg).close();
  if (!root) reject();
}

export function isWithin(parent: string, child: string) {
  const path = relative(parent, child);
  return (
    path === "" ||
    (!isAbsolute(path) && path !== ".." && !path.startsWith(`..${sep}`))
  );
}

export function checkedMedia(file: string, src: string) {
  if (!mediaPath.test(src))
    throw new Error(
      "Images must be stored in this entry’s ./media/ directory.",
    );
  const base = realpathSync(dirname(file));
  const target = resolve(base, src);
  if (!lstatSync(dirname(target)).isDirectory())
    throw new Error("Media must use a regular in-bundle directory.");
  if (!lstatSync(target).isFile() || !isWithin(base, realpathSync(target))) {
    throw new Error("Image must be a regular in-bundle file.");
  }
  if (/\.svg$/i.test(src)) validateSvg(readFileSync(target, "utf8"));
  return target;
}

export function checkPublicMedia(file: string, requested: Set<string>) {
  const folder = resolve(dirname(file), "media");
  if (!existsSync(folder)) return;
  if (!lstatSync(folder).isDirectory())
    throw new Error(`${file}: media must be a regular directory.`);
  for (const name of readdirSync(folder)) {
    const path = `./media/${name}`;
    if (!requested.has(path))
      throw new Error(`${file}: remove unreferenced public media ${name}.`);
    checkedMedia(file, path);
  }
}

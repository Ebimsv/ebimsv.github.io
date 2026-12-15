import type { ImageMetadata } from "astro";
import type { ArticleData } from "../../data/writing-schema";

const assets = import.meta.glob<{ default: ImageMetadata }>(
  "/src/content/{writing,series}/*/media/*.{png,jpg,jpeg,webp,avif,svg,PNG,JPG,JPEG,WEBP,AVIF,SVG}",
);

export async function loadCover(
  filePath: string | undefined,
  cover: NonNullable<ArticleData["coverImage"]>,
) {
  const key =
    "/" +
    (filePath ?? "")
      .replaceAll("\\", "/")
      .replace(/^\.?\//, "")
      .replace(/index\.md$/, "") +
    cover.src.slice(2);
  const load = assets[key];
  if (!load) throw new Error("Missing article cover: " + key);
  return (await load()).default;
}

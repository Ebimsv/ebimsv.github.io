export const productionOrigin = "https://ebimsv.github.io";

export function getSiteOrigin(
  value = process.env.SITE_URL ?? productionOrigin,
) {
  const url = URL.parse(value);
  if (
    !url ||
    url.protocol !== "https:" ||
    url.origin !== value.replace(/\/$/, "") ||
    url.port
  ) {
    throw new Error(
      "SITE_URL must be an HTTPS site origin without a path or port.",
    );
  }
  return url.origin;
}

import { profile } from "../../data/profile";

export const absolute = (site: URL | undefined, path: string) =>
  new URL(path, site).href;

export function person(site: URL | undefined) {
  return {
    "@type": "Person",
    "@id": absolute(site, "/#person"),
    name: profile.name,
    url: absolute(site, "/about/"),
    image: absolute(site, "/images/profile.png"),
    jobTitle: profile.role,
    description: profile.summary,
    sameAs: Object.values(profile.socials).map(({ href }) => href),
  };
}

export function breadcrumbs(
  site: URL | undefined,
  ...trail: { label: string; href: string }[]
) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: [{ label: "Home", href: "/" }, ...trail].map(
      ({ label, href }, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: label,
        item: absolute(site, href),
      }),
    ),
  };
}

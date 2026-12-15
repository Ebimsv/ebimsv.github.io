import { profile } from "./profile";

export const site = {
  name: profile.name,
  title: `${profile.name} | ${profile.role}`,
  description: profile.summary,
  language: "en",
  socialImage: "/images/social-card.jpg",
  socialImageAlt: `${profile.name} · ${profile.role}`,
} as const;

export const navigation = [
  { href: "/", label: "Home" },
  { href: "/about/", label: "About" },
  { href: "/projects/", label: "Projects" },
  { href: "/research/", label: "Research" },
  { href: "/writing/", label: "Writing" },
  { href: "/teaching/", label: "Teaching" },
  { href: "/contact/", label: "Contact" },
  { href: "/cv/", label: "CV" },
] as const;

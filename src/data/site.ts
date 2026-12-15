import profile from "./profile.json";

export const site = {
  name: profile.name,
  title: `${profile.name} | ${profile.role}`,
  description: profile.summary,
  language: "en",
  socialImage: "/images/profile.png",
} as const;

export const navigation = [
  { href: "/", label: "Home" },
  { href: "/#expertise", label: "Research & engineering" },
  { href: "/#contact", label: "Connect" },
] as const;

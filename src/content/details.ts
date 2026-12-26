import { defaultSettings, type Settings } from "../server/dto/settings";
import type { Social } from "./contact";

/** The contact details a page shows, from the admin settings. */
export function details(locals: object) {
  const s = (locals as { settings?: Settings }).settings ?? defaultSettings;
  const handle = (url: string) => (url ? `@${url.replace(/\/+$/, "").split("/").pop()!.replace(/^@/, "")}` : "");
  const socials: Social[] = [
    { id: "instagram", label: "Instagram", handle: handle(s.instagram), href: s.instagram },
    { id: "linkedin", label: "LinkedIn", handle: handle(s.linkedin), href: s.linkedin },
    { id: "tiktok", label: "TikTok", handle: handle(s.tiktok), href: s.tiktok },
    { id: "x", label: "X", handle: handle(s.x), href: s.x },
  ];
  return {
    email: s.contactEmail,
    supportEmail: s.supportEmail,
    phone: { label: s.phone, href: `tel:${s.phone.replace(/ /g, "")}` },
    address: { lines: s.addressLines, maps: s.mapLink },
    socials,
  };
}

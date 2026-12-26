import { z } from "zod";
import { address, email, phone, socials } from "../../content/contact";

const link = z.string().trim().max(300).refine((v) => !v || /^https:\/\/[^\s"<>]+$/.test(v), "must start with https://");

export const settingsInput = z.strictObject({
  contactEmail: z.email().max(120),
  supportEmail: z.email().max(120),
  phone: z.string().trim().regex(/^\+[0-9 ]{7,20}$/, "use the international form, such as +234 903 000 0000"),
  addressLines: z.array(z.string().trim().min(1).max(120)).min(1).max(4),
  mapLink: link,
  instagram: link,
  linkedin: link,
  tiktok: link,
  x: link,
  maintenanceMode: z.boolean(),
});
export type Settings = z.infer<typeof settingsInput>;

const social = (id: string) => socials.find((s) => s.id === id)?.href ?? "";

/** Used until an admin saves, and if the database cannot be reached. */
export const defaultSettings: Settings = {
  contactEmail: email,
  supportEmail: email,
  phone: phone.label,
  addressLines: [...address.lines],
  mapLink: address.maps,
  instagram: social("instagram"),
  linkedin: social("linkedin"),
  tiktok: social("tiktok"),
  x: social("x"),
  maintenanceMode: false,
};

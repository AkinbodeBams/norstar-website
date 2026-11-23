import { families } from "../data/products";
export interface EnquiryData {
  name: string;
  contact: string;
  company: string;
  area: string;
  products: string[];
  quantity: string;
  details: string;
}
export function validateEnquiry(form: FormData): {
  data: EnquiryData;
  errors: Record<string, string>;
} {
  const errors: Record<string, string> = {};
  const text = (key: string, max: number) => {
    const value = form.get(key);
    const clean = typeof value === "string" ? value.trim() : "";
    if (clean.length > max)
      errors[key] = `Please use ${max} characters or fewer.`;
    return clean.slice(0, max);
  };
  const data: EnquiryData = {
    name: text("name", 120),
    contact: text("contact", 200),
    company: text("company", 120),
    area: text("area", 120),
    quantity: text("quantity", 100),
    details: text("details", 3000),
    products: form
      .getAll("products")
      .filter(
        (v): v is string =>
          typeof v === "string" && (v === "other" || families.some((f) => f.id === v)),
      ),
  };
  if (!data.name) errors.name = "Please enter your name.";
  if (!data.area) errors.area = "Please enter the delivery area.";
  const email = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.contact);
  const phone =
    /^\+?[\d() .-]+$/.test(data.contact) &&
    data.contact.replace(/\D/g, "").length >= 7 &&
    data.contact.replace(/\D/g, "").length <= 15;
  if (!email && !phone)
    errors.contact = "Please enter a valid email address or phone number.";
  if (text("website", 200))
    errors.form =
      "Unable to accept this enquiry. Please email info@norstarbf.com.";
  return { data, errors };
}

import type { EnquiryData } from "./enquiry-schema";
import { families } from "../data/products";
export const ENQUIRY_TO = "info@norstarbf.com";
export interface DeliveryConfig {
  apiKey?: string;
  from?: string;
}
export async function deliverEnquiry(
  data: EnquiryData,
  config: DeliveryConfig,
  transport: typeof fetch = fetch,
) {
  if (!config.apiKey || !config.from)
    return {
      ok: false,
      status: 503,
      message:
        "Online enquiries are temporarily unavailable. Please email info@norstarbf.com; your form has not been sent.",
    };
  const selected =
    data.products
      .map((id) => id === "other" ? "Other enquiry" : families.find((f) => f.id === id)!.label)
      .join(", ") || "Not specified";
  const text = [
    `Name: ${data.name}`,
    `Contact: ${data.contact}`,
    `Company: ${data.company || "Not supplied"}`,
    `Delivery area: ${data.area}`,
    `Enquiry about: ${selected}`,
    `Quantity: ${data.quantity || "Not supplied"}`,
    "",
    data.details || "No additional details.",
  ].join("\n");
  try {
    const response = await transport("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        to: [ENQUIRY_TO],
        subject: `Norstar enquiry — ${data.name.replace(/[\r\n]/g, " ")}`,
        text,
        ...(data.contact.includes("@") ? { reply_to: data.contact } : {}),
      }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok)
      return {
        ok: false,
        status: 502,
        message:
          "We could not send your enquiry. Please try again or email info@norstarbf.com. Your details remain in the form.",
      };
    const result = (await response.json()) as { id?: string };
    if (!result.id) throw new Error("Missing delivery receipt");
    return {
      ok: true,
      status: 200,
      message: "Thank you. Your enquiry has been sent to Norstar BlockForge.",
    };
  } catch {
    return {
      ok: false,
      status: 502,
      message:
        "We could not confirm delivery. Please try again or email info@norstarbf.com.",
    };
  }
}

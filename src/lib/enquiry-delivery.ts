import type { EnquiryData } from "./enquiry-schema";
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
  const selected = data.products.length
    ? data.products.map((item) => `${item.product}${item.variant ? ` (${item.variant})` : ""} — ${item.quantity.toLocaleString()} units`).join("\n")
    : "Not specified";
  const purpose = data.formType === "quote" ? "Quote request" : "Enquiry";
  const lines = [
    `Request purpose: ${purpose}`,
    `Name: ${data.name}`,
    `Email: ${data.email || "Not supplied"}`,
    `Phone: ${data.phone || "Not supplied"}`,
    `Products and quantities:\n${selected}`,
    `Other product / general inquiry: ${data.otherInquiry ? "Yes" : "No"}`,
    `Details: ${data.details || "No additional details"}`,
  ];
  if (data.formType === "quote") {
    lines.push(
      `Delivery area / project location: ${data.area || "Not supplied"}`,
      `Fulfilment: ${data.fulfilment === "pickup" ? "Pickup" : "Delivery"}`,
    );
    if (data.fulfilment === "pickup") {
      lines.push(
        `Loading: ${data.loadingArrangement === "customer" ? "Customer arranges loading" : "Norstar loads the order"}`,
      );
    } else if (data.fulfilment === "delivery") {
      lines.push(
        `Offloading: ${
          data.offloadingCapability === "site"
            ? "Site has forklift or suitable offloading equipment"
            : "Norstar should provide offloading"
        }`,
      );
    }
  }
  const text = lines.join("\n");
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
        subject: `Norstar ${data.formType === "quote" ? "quote request" : "enquiry"} — ${data.name.replace(/[\r\n]/g, " ")}`,
        text,
        ...(data.email ? { reply_to: data.email } : {}),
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
      message:
        data.formType === "quote"
          ? "Thank you. Your quote request has been sent to Norstar BlockForge."
          : "Thank you. Your enquiry has been sent to Norstar BlockForge.",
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

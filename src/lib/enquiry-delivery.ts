import type { EnquiryData } from "./enquiry-schema";
export const ENQUIRY_TO = "info@norstarbf.com";
export interface DeliveryConfig {
  apiKey?: string;
  from?: string;
  // Admin notification recipient. Defaults to ENQUIRY_TO when unset.
  adminEmail?: string;
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";

function productLines(data: EnquiryData): string {
  return data.products.length
    ? data.products.map((item) => `${item.product}${item.variant ? ` (${item.variant})` : ""} — ${item.quantity.toLocaleString()} units`).join("\n")
    : "Not specified";
}

function purposeLabel(data: EnquiryData): string {
  return data.formType === "quote" ? "Quote request" : "Enquiry";
}

function detailLines(data: EnquiryData): string[] {
  const selected = productLines(data);
  const lines = [
    `Request purpose: ${purposeLabel(data)}`,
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
      lines.push(`Loading: ${data.loadingArrangement === "customer" ? "Customer arranges loading" : "Norstar loads the order"}`);
    } else if (data.fulfilment === "delivery") {
      lines.push(`Offloading: ${data.offloadingCapability === "site" ? "Site has forklift or suitable offloading equipment" : "Norstar should provide offloading"}`);
    }
  }
  return lines;
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

// Themed visitor acknowledgment. Dark navy (#03173a), gold (#f4cd75), Inter/Manrope,
// matching the site's cinematic edition.
function visitorAckHtml(data: EnquiryData, lines: string[]): string {
  const purpose = purposeLabel(data);
  const name = data.name || "there";
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>We received your ${purpose.toLowerCase()}</title></head>
<body style="margin:0;padding:0;background:#03173a;color:#ffffff;font-family:Inter,system-ui,sans-serif;line-height:1.6">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto;background:#03173a;border-collapse:collapse">
    <tr><td align="center" style="padding:40px 20px 24px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="background:#0b2448;border-radius:8px;border:1px solid rgba(255,255,255,0.14);overflow:hidden">
        <tr><td style="padding:32px 24px">
          <h1 style="font-family:Manrope,Inter,sans-serif;font-size:28px;margin:0 0 16px;font-weight:700;color:#ffffff">Thank you, ${escapeHtml(name)}.</h1>
          <p style="margin:0 0 24px;color:#a9b9cb;font-size:16px">We've received your ${purpose.toLowerCase()} and our team will be in touch shortly.</p>
          <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:24px 0">
            <tr><td style="padding:16px 0;border-top:1px solid rgba(255,255,255,0.14);border-bottom:1px solid rgba(255,255,255,0.14);color:#a9b9cb;font-size:14px">${escapeHtml(purpose)} details</td></tr>
            ${lines.map((line) => `<tr><td style="padding:10px 0;color:#ffffff;font-size:15px;white-space:pre-wrap">${escapeHtml(line)}</td></tr>`).join("")}
          </table>
          <p style="margin:24px 0 0;color:#a9b9cb;font-size:15px">You can also write to us directly at <a href="mailto:info@norstarbf.com" style="color:#f4cd75;text-decoration:underline">info@norstarbf.com</a>.</p>
          <p style="margin:8px 0 0;color:#a9b9cb;font-size:13px">Norstar BlockForge — Building a responsible supply chain.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
}

type SendResult = {
  ok: boolean;
  status: number;
  message?: string;
  providerStatus?: number;
  providerBody?: string;
  id?: string;
};

async function sendEmail(
  config: DeliveryConfig,
  payload: Record<string, unknown>,
  transport: typeof fetch = fetch,
): Promise<SendResult> {
  let response: Response;
  try {
    response = await transport(RESEND_ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: config.from,
        ...payload,
      }),
      signal: AbortSignal.timeout(12000),
    });
  } catch (error) {
    return {
      ok: false,
      status: 502,
      message: "Provider rejected the email.",
      providerBody: String(error?.message ?? error),
    };
  }
  if (!response.ok) {
    let bodyText = "";
    try {
      bodyText = await response.text();
    } catch {
      // body unreadable; proceed without it
    }
    return {
      ok: false,
      status: 502,
      message: "Provider rejected the email.",
      providerStatus: response.status,
      providerBody: bodyText,
    };
  }
  const result = (await response.json()) as { id?: string };
  if (!result.id) throw new Error("Missing delivery receipt");
  return { ok: true, status: 200, id: result.id };
}

export async function deliverEnquiry(
  data: EnquiryData,
  config: DeliveryConfig,
  transport: typeof fetch = fetch,
) {
  if (!config.apiKey || !config.from) {
    return {
      ok: false,
      status: 503,
      message:
        "Online enquiries are temporarily unavailable. Please email info@norstarbf.com; your form has not been sent.",
    };
  }

  const adminTo = config.adminEmail || ENQUIRY_TO;
  const lines = detailLines(data);
  const text = lines.join("\n");

  // 1. Admin notification with all form details (plain text).
  const adminResult = await sendEmail(config, {
    from: config.from,
    to: [adminTo],
    subject: `Norstar ${data.formType === "quote" ? "quote request" : "enquiry"} — ${data.name.replace(/[\r\n]/g, " ")}`,
    text,
    ...(data.email ? { reply_to: data.email } : {}),
  }, transport);

  // 2. Visitor acknowledgment (themed HTML), only when the visitor supplied an email.
  let visitorOk = true;
  if (data.email) {
    const visitorResult = await sendEmail(config, {
      from: config.from,
      to: [data.email],
      subject: `We received your ${data.formType === "quote" ? "quote request" : "enquiry"}`,
      html: visitorAckHtml(data, lines),
    }, transport);
    visitorOk = visitorResult.ok;
  }

  const ok = adminResult.ok && visitorOk;
  return {
    ok,
    status: ok ? 200 : 502,
    message:
      data.formType === "quote"
        ? "Thank you. Your quote request has been sent to Norstar BlockForge."
        : "Thank you. Your enquiry has been sent to Norstar BlockForge.",
    providerStatus: adminResult.providerStatus ?? undefined,
    providerBody: adminResult.providerBody ?? undefined,
  };
}

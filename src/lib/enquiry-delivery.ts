import type { EnquiryData } from "./enquiry-schema";
export const ENQUIRY_TO = "info@norstarbf.com";
export interface DeliveryConfig {
  apiKey?: string;
  from?: string;
  // Admin notification recipient(s). Accepts a comma-separated string or an array.
  // Defaults to ENQUIRY_TO when unset.
  adminEmail?: string | string[];
}

const RESEND_ENDPOINT = "https://api.resend.com/emails";

const FROM_NAME = "Norstar Blockforge";

function fromHeader(config: DeliveryConfig): string {
  const from = config.from ?? "";
  if (!from) return "";
  // Already formatted as "Name <address>" — keep as-is.
  if (from.includes("<")) return from;
  return `${FROM_NAME} <${from}>`;
}

// Inline, email-safe logo. Dark theme friendly (gold on navy), no external
// image that email clients may block. Kept small so it never clips a message.
const LOGO_SVG = `<svg width="200" height="56" viewBox="0 0 200 56" fill="none" xmlns="http://www.w3.org/2000/svg">
  <rect x="0" y="12" width="32" height="32" rx="4" fill="#0b2448" stroke="#f4cd75" stroke-width="1.5"/>
  <rect x="4" y="16" width="24" height="24" rx="2" fill="#03173a"/>
  <rect x="40" y="8" width="32" height="32" rx="4" fill="#0b2448" stroke="#f4cd75" stroke-width="1.5"/>
  <rect x="44" y="12" width="24" height="24" rx="2" fill="#03173a"/>
  <rect x="80" y="12" width="32" height="32" rx="4" fill="#0b2448" stroke="#f4cd75" stroke-width="1.5"/>
  <rect x="84" y="16" width="24" height="24" rx="2" fill="#03173a"/>
  <text x="124" y="35" font-family="Inter,Manrope,sans-serif" font-size="20" font-weight="700" fill="#ffffff" letter-spacing="-0.02em">Norstar</text>
  <text x="124" y="51" font-family="Inter,Manrope,sans-serif" font-size="11" fill="#f4cd75" letter-spacing="0.12em">BLOCKFORGE</text>
</svg>`;

function logoCell(): string {
  return `<td align="center" style="padding:20px 0 10px">
    ${LOGO_SVG}
  </td>`;
}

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

// Shared themed shell for both emails. Dark navy (#03173a), panel (#0b2448),
// gold (#f4cd75), Inter/Manrope — matching the site's cinematic edition.
function shell({ title, body, preview }: { title: string; body: string; preview: string }): string {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background:#03173a;color:#ffffff;font-family:Inter,system-ui,sans-serif;line-height:1.6">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:600px;margin:0 auto;background:#03173a;border-collapse:collapse">
    <tr><td align="center" style="padding:32px 20px 16px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="background:#0b2448;border-radius:8px;border:1px solid rgba(255,255,255,0.14);overflow:hidden">
        <tr>${logoCell()}</tr>
        <tr><td style="padding:0 24px 24px">
          ${body}
        </td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:20px 0;color:#a9b9cb;font-size:12px">
      Norstar BlockForge — Building a responsible supply chain. &nbsp;|&nbsp;
      <a href="mailto:info@norstarbf.com" style="color:#f4cd75;text-decoration:underline">info@norstarbf.com</a>
    </td></tr>
  </table>
</body></html>`;
}

function section(title: string, lines: string[]): string {
  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:16px 0">
    <tr><td style="padding:14px 0;border-top:1px solid rgba(255,255,255,0.14);border-bottom:1px solid rgba(255,255,255,0.14);color:#a9b9cb;font-size:13px;text-transform:uppercase;letter-spacing:0.1em">${escapeHtml(title)}</td></tr>
    ${lines.map((line) => `<tr><td style="padding:8px 0;color:#ffffff;font-size:14px;white-space:pre-wrap">${escapeHtml(line)}</td></tr>`).join("")}
  </table>`;
}

// Themed visitor acknowledgment. Dark navy (#03173a), gold (#f4cd75), Inter/Manrope,
// matching the site's cinematic edition.
function visitorAckHtml(data: EnquiryData, lines: string[]): string {
  const purpose = purposeLabel(data);
  const name = data.name || "there";
  return shell({
    title: `We received your ${purpose.toLowerCase()}`,
    preview: `Thank you, ${escapeHtml(name)}. We've received your ${purpose.toLowerCase()}.`,
    body: `<h1 style="font-family:Manrope,Inter,sans-serif;font-size:26px;margin:0 0 14px;font-weight:700;color:#ffffff">Thank you, ${escapeHtml(name)}.</h1>
    <p style="margin:0 0 22px;color:#a9b9cb;font-size:16px">We've received your ${purpose.toLowerCase()} and our team will be in touch shortly.</p>
    ${section(`${purpose} details`, lines)}
    <p style="margin:22px 0 0;color:#a9b9cb;font-size:15px">You can also write to us directly at <a href="mailto:info@norstarbf.com" style="color:#f4cd75;text-decoration:underline">info@norstarbf.com</a>.</p>`,
  });
}

// Themed admin notification. Mirrors the visitor email's look so the team gets
// a branded, readable record instead of a blank plain-text mail.
function adminHtml(data: EnquiryData, lines: string[]): string {
  const purpose = purposeLabel(data);
  const replyTo = data.email ? `<tr><td style="padding:8px 0;color:#ffffff;font-size:14px"><strong>Reply to:</strong> <a href="mailto:${escapeHtml(data.email)}" style="color:#f4cd75;text-decoration:underline">${escapeHtml(data.email)}</a></td></tr>` : "";
  return shell({
    title: `Norstar ${purpose} — ${escapeHtml(data.name)}`,
    preview: `New ${purpose.toLowerCase()} from ${escapeHtml(data.name)}`,
    body: `<h1 style="font-family:Manrope,Inter,sans-serif;font-size:22px;margin:0 0 10px;font-weight:700;color:#ffffff">New ${purpose.toLowerCase()}</h1>
    <p style="margin:0 0 18px;color:#a9b9cb;font-size:15px">A ${purpose.toLowerCase()} was submitted on the Norstar BlockForge website.</p>
    ${section(`${purpose} details`, lines)}
    ${replyTo}
    <p style="margin:18px 0 0;color:#a9b9cb;font-size:13px">Reply directly to this email or write to <a href="mailto:info@norstarbf.com" style="color:#f4cd75;text-decoration:underline">info@norstarbf.com</a>.</p>`,
  });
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
      providerBody: String(error instanceof Error ? error.message : error),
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

  const adminTo = Array.isArray(config.adminEmail)
    ? config.adminEmail
    : config.adminEmail
      ? config.adminEmail.split(",").map((address) => address.trim()).filter(Boolean)
      : [ENQUIRY_TO];
  const lines = detailLines(data);

  // 1. Admin notification (themed HTML now, matching the visitor acknowledgment).
  const adminResult = await sendEmail(config, {
    from: fromHeader(config),
    to: adminTo,
    subject: `Norstar ${data.formType === "quote" ? "quote request" : "enquiry"} — ${data.name.replace(/[\r\n]/g, " ")}`,
    html: adminHtml(data, lines),
    ...(data.email ? { reply_to: data.email } : {}),
  }, transport);

  // 2. Visitor acknowledgment (themed HTML), only when the visitor supplied an email.
  let visitorOk = true;
  if (data.email) {
    const visitorResult = await sendEmail(config, {
      from: fromHeader(config),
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

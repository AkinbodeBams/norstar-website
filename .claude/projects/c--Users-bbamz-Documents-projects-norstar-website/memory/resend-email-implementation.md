---
name: resend-email-implementation
description: Dual-email Resend delivery for the enquiry/quote form (admin notification + visitor acknowledgment), themed to the site
metadata:
  type: project
---

The enquiry/quote form at src/components/Enquiry.astro posts to src/pages/api/enquiry.ts, which calls src/lib/enquiry-delivery.ts (deliverEnquiry) via Resend. Currently one plain-text email goes to info@norstarbf.com (ENQUIRY_TO).

User request: send TWO emails per submission, maintaining the site theme (dark navy #03173a, gold #f4cd75, Inter/Manrope):
1. Admin notification to ADMIN_EMAIL (new .env var, fallback ENQUIRY_TO) with all form details.
2. Visitor acknowledgment (HTML, themed) to the visitor's email, only when they supplied one.

Plan:
- Add ADMIN_EMAIL to .env.example.
- src/lib/enquiry-delivery.ts: refactor deliverEnquiry to send admin + visitor emails via Resend HTML; overall ok requires admin success and (no visitor email or visitor success).
- src/pages/api/enquiry.ts: pass adminEmail into DeliveryConfig.
- Update scripts/verify-enquiry.ts for two-email mock transport.
- Run npm run check, npm run build, npm run verify:enquiry.

Theme tokens: --night #03173a, --panel #0b2448, --gold #f4cd75, --fg #ffffff, --muted #a9b9cb.
Related: [[enquiry-quote-form]]

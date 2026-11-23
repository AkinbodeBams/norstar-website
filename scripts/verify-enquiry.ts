import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { validateEnquiry } from "../src/lib/enquiry-schema";
import { deliverEnquiry, ENQUIRY_TO } from "../src/lib/enquiry-delivery";
const form = new FormData();
form.set("name", "Test project");
form.set("contact", "+234 801 234 5678");
form.set("area", "Lagos");
form.append("products", "lebanese");
form.append("products", "other");
form.append("products", "unsupported");
const { data, errors } = validateEnquiry(form);
assert.deepEqual(errors, {});
assert.deepEqual(data.products, ["lebanese", "other"]);
form.set("contact", "invalid");
assert.ok(validateEnquiry(form).errors.contact);
form.set("contact", "test@example.com");
assert.deepEqual(validateEnquiry(form).errors, {});
form.set("name", "x".repeat(121));
assert.ok(validateEnquiry(form).errors.name);
form.set("name", "Test project");
form.set("website", "spam");
assert.ok(validateEnquiry(form).errors.form);
form.delete("website");
let calls = 0;
let payload: Record<string, unknown> = {};
const config = {
  apiKey: "local-test-key",
  from: "Local test <sender@example.com>",
};
const mock = (async (_url, options) => {
  calls++;
  payload = JSON.parse(String(options?.body));
  return Response.json({ id: "mock-receipt" });
}) as typeof fetch;
assert.equal((await deliverEnquiry(data, {}, mock)).status, 503);
assert.equal(calls, 0);
assert.equal((await deliverEnquiry(data, config, mock)).ok, true);
assert.deepEqual(payload.to, [ENQUIRY_TO]);
assert.equal(ENQUIRY_TO, "info@norstarbf.com");
assert.match(String(payload.text), /Lagos/);
assert.match(String(payload.text), /Lebanese blocks/);
assert.match(String(payload.text), /Enquiry about: Lebanese blocks, Other enquiry/);
assert.equal(
  (
    await deliverEnquiry(
      data,
      config,
      (async () => new Response("Rejected", { status: 403 })) as typeof fetch,
    )
  ).status,
  502,
);
assert.equal(
  (
    await deliverEnquiry(data, config, (async () => {
      throw new Error("network unavailable");
    }) as typeof fetch)
  ).ok,
  false,
);
assert.equal(
  (
    await deliverEnquiry(data, config, (async () =>
      Response.json({})) as typeof fetch)
  ).ok,
  false,
);
await writeFile(
  "artifacts/verification/enquiry.json",
  JSON.stringify(
    {
      verifiedAt: new Date().toISOString(),
      validation: true,
      recipient: ENQUIRY_TO,
      providerReceiptRequired: true,
      providerRejection: true,
      networkFailure: true,
      missingConfiguration: true,
      transport: "mock only; no emails sent",
      liveDelivery: "pending RESEND_API_KEY and ENQUIRY_FROM",
    },
    null,
    2,
  ),
);
console.log(
  "Enquiry validation and delivery boundaries verified using a mock transport. No real emails sent.",
);

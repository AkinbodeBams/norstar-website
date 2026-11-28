import assert from "node:assert/strict";
import { validateEnquiry } from "../src/lib/enquiry-schema";
import { deliverEnquiry, ENQUIRY_TO } from "../src/lib/enquiry-delivery";

function baseForm() {
  const form = new FormData();
  form.set("name", "Test project");
  form.set("email", "test@example.com");
  form.set("area", "Lagos");
  form.set("productFamily", "hollow");
  form.set("productVariant", "hollow-9inch");
  form.set("productQuantity", "500");
  form.set("formType", "quote");
  form.set("requiredDate", new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date(Date.now() + 86400000)));
  form.set("fulfilment", "delivery");
  form.set("offloadingCapability", "norstar");
  return form;
}

// Either email or phone is sufficient; neither is not.
{
  const form = baseForm();
  form.delete("email");
  form.set("phone", "+234 801 234 5678");
  assert.deepEqual(validateEnquiry(form).errors, {});
  form.delete("phone");
  assert.ok(validateEnquiry(form).errors.email);
  form.set("email", "bad-email");
  assert.ok(validateEnquiry(form).errors.email);
}

// Multiple variants and quantities remain distinct in structured data.
{
  const form = baseForm();
  form.append("productFamily", "hollow");
  form.append("productVariant", "hollow-6inch");
  form.append("productQuantity", "20");
  const { data, errors } = validateEnquiry(form);
  assert.deepEqual(errors, {});
  assert.equal(data.products.length, 2);
  assert.equal(data.products[0].variant, "9 inch");
  assert.equal(data.products[0].quantity, 500);
  assert.equal(data.products[1].variant, "6 inch");
  assert.equal(data.products[1].quantity, 20);
}

// Quote requires at least one valid product line.
{
  const form = baseForm();
  form.delete("productFamily");
  form.delete("productVariant");
  form.delete("productQuantity");
  assert.ok(validateEnquiry(form).errors.products);
}

// Enquiry mode can omit quote-only details and products.
{
  const form = baseForm();
  form.set("formType", "enquiry");
  form.delete("area");
  form.delete("requiredDate");
  form.delete("fulfilment");
  form.delete("offloadingCapability");
  form.delete("productFamily");
  form.delete("productVariant");
  form.delete("productQuantity");
  assert.deepEqual(validateEnquiry(form).errors, {});
}

// Delivery sends both an admin notification and a visitor acknowledgment via mock transport.
// No real emails are sent. Both emails are themed HTML with an inline logo.
let payloads: Record<string, unknown>[] = [];
const config = { apiKey: "local-test-key", from: "Local test <sender@example.com>" };
const mock = (async (_url, options) => {
  payloads.push(JSON.parse(String(options?.body)));
  return Response.json({ id: "mock-receipt" });
}) as typeof fetch;
{
  const form = baseForm();
  form.append("productFamily", "hollow");
  form.append("productVariant", "hollow-6inch");
  form.append("productQuantity", "20");
  const { data, errors } = validateEnquiry(form);
  assert.deepEqual(errors, {});
  const result = await deliverEnquiry(data, config, mock);
  assert.equal(result.ok, true);
  // Two emails: admin notification (html) + visitor acknowledgment (html).
  assert.equal(payloads.length, 2);
  assert.deepEqual(payloads[0].to, [ENQUIRY_TO]);
  assert.ok(payloads[0].html);
  assert.match(String(payloads[0].html), /Sand hollow block \(9 inch\) — 500 units/);
  assert.match(String(payloads[0].html), /Sand hollow block \(6 inch\) — 20 units/);
  assert.equal(payloads[0].reply_to, "test@example.com");
  assert.match(String(payloads[0].html), /Norstar/);
  assert.deepEqual(payloads[1].to, ["test@example.com"]);
  assert.ok(payloads[1].html);
  assert.match(String(payloads[1].html), /We received your quote request/);
  assert.match(String(payloads[1].html), /info@norstarbf\.com/);
}

// Without a visitor email, only the admin email is sent.
{
  const form = baseForm();
  form.delete("email");
  const { data } = validateEnquiry(form);
  const result2 = await deliverEnquiry(data, config, mock);
  assert.equal(result2.ok, true);
  assert.equal(payloads.length, 3);
  assert.deepEqual(payloads[2].to, [ENQUIRY_TO]);
  assert.ok(payloads[2].html);
}

// ADMIN_EMAIL overrides the default admin recipient.
{
  const form = baseForm();
  form.delete("email");
  const { data } = validateEnquiry(form);
  const adminConfig = { ...config, adminEmail: "admin@example.com" };
  const result3 = await deliverEnquiry(data, adminConfig, mock);
  assert.equal(result3.ok, true);
  assert.equal(payloads.length, 4);
  assert.deepEqual(payloads[3].to, ["admin@example.com"]);
  assert.ok(payloads[3].html);
}

// ADMIN_EMAIL can be a comma-separated list sending to multiple recipients.
{
  const form = baseForm();
  form.delete("email");
  const { data } = validateEnquiry(form);
  const multiConfig = { ...config, adminEmail: "admin@example.com, ops@example.com" };
  const result4 = await deliverEnquiry(data, multiConfig, mock);
  assert.equal(result4.ok, true);
  assert.equal(payloads.length, 5);
  assert.deepEqual(payloads[4].to, ["admin@example.com", "ops@example.com"]);
}

console.log("Enquiry schema and delivery verified using a mock transport. No real emails sent.");


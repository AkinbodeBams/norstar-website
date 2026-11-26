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

// Delivery uses mock transport only and includes every product line in the email.
let payload: Record<string, unknown> = {};
const config = { apiKey: "local-test-key", from: "Local test <sender@example.com>" };
const mock = (async (_url, options) => {
  payload = JSON.parse(String(options?.body));
  return Response.json({ id: "mock-receipt" });
}) as typeof fetch;
{
  const form = baseForm();
  form.append("productFamily", "hollow");
  form.append("productVariant", "hollow-6inch");
  form.append("productQuantity", "20");
  const { data, errors } = validateEnquiry(form);
  assert.deepEqual(errors, {});
  assert.equal((await deliverEnquiry(data, config, mock)).ok, true);
  assert.match(String(payload.text), /Sand hollow block \(9 inch\) — 500 units/);
  assert.match(String(payload.text), /Sand hollow block \(6 inch\) — 20 units/);
  assert.equal(payload.reply_to, "test@example.com");
  assert.deepEqual(payload.to, [ENQUIRY_TO]);
}

console.log("Enquiry schema and delivery verified using a mock transport. No real emails sent.");

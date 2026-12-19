import { products, type Product } from "../data/products";

export type FormType = "enquiry" | "quote";
export type Fulfilment = "delivery" | "pickup";
export type LoadingArrangement = "norstar" | "customer";
export type OffloadingCapability = "site" | "norstar";
export type PalletRequest = "yes" | "no";

export interface EnquiryData {
  name: string;
  email: string;
  phone: string;
  area: string;
  otherInquiry: boolean;
  products: { family: string; productId: string; product: string; variant: string; quantity: number }[];
  requiredDate: string;
  details: string;
  website: string;
  formType: FormType;
  fulfilment?: Fulfilment;
  loadingArrangement?: LoadingArrangement;
  offloadingCapability?: OffloadingCapability;
  palletRequest?: PalletRequest;
}

const lagosToday = () =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const isDate = (s: string) => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));

export function validateEnquiry(form: FormData, catalogueProducts: readonly Product[] = products): {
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

  const formTypeRaw = form.get("formType");
  const formType: FormType =
    formTypeRaw === "enquiry" || formTypeRaw === "quote" ? formTypeRaw : "quote";
  const data: EnquiryData = {
    name: text("name", 120),
    email: text("email", 200),
    phone: text("phone", 30),
    area: text("area", 120),
    requiredDate: text("requiredDate", 10),
    details: text("details", 3000),
    website: text("website", 200),
    otherInquiry: form.get("otherInquiry") === "yes",
    products: (() => {
      const familyValues = form.getAll("productFamily");
      const variantValues = form.getAll("productVariant");
      const quantityValues = form.getAll("productQuantity");
      return familyValues.flatMap((familyValue, index) => {
        const family = typeof familyValue === "string" ? familyValue : "";
        const productId = typeof variantValues[index] === "string" ? String(variantValues[index]) : "";
        const quantityRaw = typeof quantityValues[index] === "string" ? String(quantityValues[index]).trim() : "";
        const product = catalogueProducts.find((item) => item.id === productId && item.family === family);
        const quantity = Number(quantityRaw);
        if (!product || !Number.isSafeInteger(quantity) || quantity <= 0) return [];
        return [{ family, productId, product: product.name, variant: "size" in product ? (product.size ?? "") : "", quantity }];
      });
    })(),
    formType,
    fulfilment: undefined,
    loadingArrangement: undefined,
    offloadingCapability: undefined,
    palletRequest: undefined,
  };

  if (!data.name) errors.name = "Please enter your name.";
  const validEmail = !data.email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email);
  const phoneDigits = data.phone.replace(/\D/g, "");
  const validPhone = !data.phone || (/^\+?[\d() .-]+$/.test(data.phone) && phoneDigits.length >= 7 && phoneDigits.length <= 15);
  if (!data.email && !data.phone) errors.email = "Please provide an email address or phone number.";
  if (!validEmail) errors.email = "Please enter a valid email address.";
  if (!validPhone) errors.phone = "Please enter a valid phone number.";
  if (text("website", 200))
    errors.form =
      "Unable to accept this request. Please email info@norstarbf.com.";

  const submittedFamilies = form.getAll("productFamily");
  const submittedVariants = form.getAll("productVariant");
  const submittedQuantities = form.getAll("productQuantity");
  const hasProductRows = submittedFamilies.length > 0 || submittedVariants.length > 0 || submittedQuantities.length > 0;
  if (hasProductRows && (submittedFamilies.length !== data.products.length || submittedVariants.length !== submittedFamilies.length || submittedQuantities.length !== submittedFamilies.length)) {
    errors.products = "Check each product and enter a valid quantity.";
  }

  // Inquiry mode: the quote fields are not required, but valid values are accepted if supplied.
  if (data.formType === "enquiry") {
    const fulfilment = form.get("fulfilment");
    data.fulfilment =
      fulfilment === "delivery" || fulfilment === "pickup" ? (fulfilment as Fulfilment) : undefined;
    if (data.fulfilment === undefined && fulfilment !== null && fulfilment !== undefined)
      errors.fulfilment = "Please choose delivery or pickup.";
    const loading = form.get("loadingArrangement");
    data.loadingArrangement =
      loading === "norstar" || loading === "customer"
        ? (loading as LoadingArrangement)
        : undefined;
    if (data.loadingArrangement === undefined && loading !== null && loading !== undefined)
      errors.loadingArrangement = "Please tell us who will load the order.";
    const offloading = form.get("offloadingCapability");
    data.offloadingCapability =
      offloading === "site" || offloading === "norstar"
        ? (offloading as OffloadingCapability)
        : undefined;
    if (data.offloadingCapability === undefined && offloading !== null && offloading !== undefined)
      errors.offloadingCapability = "Please tell us whether your site can offload the delivery.";
    return { data, errors };
  }

  // Quote mode: require site location, at least one valid product line, date and fulfilment.
  if (!data.area) errors.area = "Please enter your site location.";
  if (!data.products.length) errors.products = "Add at least one product and enter its quantity.";
  if (!data.requiredDate) errors.requiredDate = "Please choose the date you need the order.";
  else if (!isDate(data.requiredDate) || data.requiredDate < lagosToday())
    errors.requiredDate = "Please choose today or a later date.";

  const fulfilment = form.get("fulfilment");
  const fulfilmentVal: Fulfilment | undefined =
    fulfilment === "delivery" || fulfilment === "pickup" ? (fulfilment as Fulfilment) : undefined;
  data.fulfilment = fulfilmentVal;
  if (!fulfilmentVal) errors.fulfilment = "Please choose delivery or pickup.";

  if (fulfilmentVal === "pickup") {
    const loading = form.get("loadingArrangement");
    const loadingVal: LoadingArrangement | undefined =
      loading === "norstar" || loading === "customer" ? (loading as LoadingArrangement) : undefined;
    data.loadingArrangement = loadingVal;
    if (!loadingVal) errors.loadingArrangement = "Please tell us who will load the order.";
    // Do not require or retain a delivery offloading value.
    data.offloadingCapability = undefined;
  } else if (fulfilmentVal === "delivery") {
    const offloading = form.get("offloadingCapability");
    const offloadingVal: OffloadingCapability | undefined =
      offloading === "site" || offloading === "norstar"
        ? (offloading as OffloadingCapability)
        : undefined;
    data.offloadingCapability = offloadingVal;
    if (!offloadingVal)
      errors.offloadingCapability = "Please tell us whether your site can offload the delivery.";
    // Pallets are optional and only kept when the site cannot offload itself.
    const pallets = form.get("palletRequest");
    if (offloadingVal === "norstar" && (pallets === "yes" || pallets === "no"))
      data.palletRequest = pallets;
    // Do not require or retain a pickup loading value.
    data.loadingArrangement = undefined;
  }

  return { data, errors };
}
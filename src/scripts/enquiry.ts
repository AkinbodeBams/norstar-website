import { families, products, labelOf } from '../data/products';

// Dual-purpose enquiry / quote-request form. One form, one endpoint (/api/enquiry),
// two mutually exclusive purposes: "Make an enquiry" (formType=enquiry) and
// "Request a quote" (formType=quote, the default).
//
// Reading the URL parameter, toggling quote-specific fields, toggling the
// fulfilment conditionals (loading vs offloading), keeping hidden inputs
// disabled, and submitting all live here.

const URL_PARAM = 'form';

type FormType = 'enquiry' | 'quote';
type Fulfilment = 'delivery' | 'pickup';

const FORM_DATA_ATTR = 'data-enquiry-form';
const PURPOSE_ATTR = 'data-purpose-selector';
const QUOTE_FIELDS_ATTR = 'data-quote-fields';
const CONDITIONAL_ATTR = 'data-fulfilment';

interface FormParts {
  form: HTMLFormElement;
  purposeRadios: HTMLInputElement[];
  fulfilmentRadios: HTMLInputElement[];
  quoteFields: HTMLElement;
  loadingGroup: HTMLElement;
  offloadingGroup: HTMLElement;
  status: HTMLElement;
  submit: HTMLButtonElement;
}

function getQueryFormType(): FormType {
  const params = new URLSearchParams(location.search);
  const value = params.get(URL_PARAM);
  return value === 'enquiry' ? 'enquiry' : 'quote';
}

function isChecked(radios: HTMLInputElement[]): HTMLInputElement | null {
  for (const radio of radios) if (radio.checked) return radio;
  return null;
}

function setFieldErrors(form: HTMLElement, errors: Record<string, string>) {
  form.querySelectorAll<HTMLElement>('[data-error-for]').forEach((field) => {
    field.textContent = errors[field.dataset.errorFor!] || '';
  });
  form.querySelectorAll<HTMLElement>('[aria-invalid="true"]').forEach((el) => {
    el.removeAttribute('aria-invalid');
  });
  for (const [key, message] of Object.entries(errors)) {
    const input = form.querySelector<HTMLElement>(`[name="${key}"]`)
      || (key === 'products' ? form.querySelector<HTMLElement>('[data-product-selector] [name="productFamily"]') || form.querySelector<HTMLElement>('[data-add-product]') : null);
    if (input && message) input.setAttribute('aria-invalid', 'true');
  }
  const firstInvalid = form.querySelector<HTMLElement>('[aria-invalid="true"]');
  firstInvalid?.focus();
}

function clearErrors(form: HTMLElement) {
  form.querySelectorAll<HTMLElement>('[data-error-for]').forEach((field) => {
    field.textContent = '';
  });
  form.querySelectorAll<HTMLElement>('[aria-invalid="true"]').forEach((el) => {
    el.removeAttribute('aria-invalid');
  });
}

function focusFirstInvalid(form: HTMLElement) {
  const first = form.querySelector<HTMLElement>('[aria-invalid="true"]');
  first?.focus();
}

// Conditional fields: when a fulfilment choice changes, show/hide and
// enable/disable the right group so only the chosen group is required and
// submitted.
function toggleConditionalGroups(parts: FormParts, fulfilment: Fulfilment | null) {
  const groups = [...parts.form.querySelectorAll<HTMLElement>(`[${CONDITIONAL_ATTR}]`)];
  for (const group of groups) {
    const mode = group.dataset.fulfilment;
    const show = mode === fulfilment;
    const radios = group.querySelectorAll<HTMLInputElement>('input[type=radio]');
    const legend = group.querySelector<HTMLElement>('legend');
    group.hidden = !show;
    if (legend) legend.hidden = !show;
    for (const radio of radios) {
      radio.required = show;
      radio.disabled = !show;
    }
  }
}

function toggleQuoteFields(parts: FormParts, formType: FormType) {
  const show = formType === 'quote';
  parts.quoteFields.hidden = !show;
  const inputs = parts.quoteFields.querySelectorAll('input, textarea, select');
  for (const input of inputs) {
    const el = input as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
    el.required = show;
    el.disabled = !show;
  }
  // Only keep the chosen fulfilment's conditional group enabled.
  const fulfilment = isChecked(parts.fulfilmentRadios);
  toggleConditionalGroups(parts, fulfilment ? (fulfilment.value as Fulfilment) : null);
}

function syncSubmitLabel(parts: FormParts, formType: FormType) {
  if (!parts.submit) return;
  parts.submit.textContent = formType === 'quote' ? 'Send quote request' : 'Send enquiry';
}

function statusText(parts: FormParts, kind: 'sending' | 'error' | 'none', formType: FormType) {
  if (kind === 'sending') {
    parts.status.textContent = formType === 'quote' ? 'Sending your quote request…' : 'Sending your enquiry…';
  }
}

function initProductLines(form: HTMLFormElement) {
  const container = form.querySelector<HTMLElement>('[data-product-lines]');
  const addButton = form.querySelector<HTMLButtonElement>('[data-add-product]');
  if (!container || !addButton) return;

  const addLine = (initialFamily = '') => {
    const row = document.createElement('div');
    row.className = 'product-line';
    const familyField = document.createElement('div');
    familyField.className = 'form-field product-line-family';
    const familyLabel = document.createElement('label');
    familyLabel.textContent = 'Product';
    const familySelect = document.createElement('select');
    familySelect.name = 'productFamily';
    familySelect.required = true;
    familySelect.innerHTML = '<option value="">Select a product</option>' + families.map((family) => `<option value="${family.id}">${family.label}</option>`).join('');
    familyLabel.append(familySelect);
    familyField.append(familyLabel);

    const variantField = document.createElement('div');
    variantField.className = 'form-field product-line-variant';
    const variantLabel = document.createElement('label');
    variantLabel.textContent = 'Type / size';
    const variantSelect = document.createElement('select');
    variantSelect.name = 'productVariant';
    variantSelect.required = true;
    variantLabel.append(variantSelect);
    variantField.append(variantLabel);

    const quantityField = document.createElement('div');
    quantityField.className = 'form-field product-line-quantity';
    const quantityLabel = document.createElement('label');
    quantityLabel.textContent = 'Quantity';
    const quantityInput = document.createElement('input');
    quantityInput.type = 'number';
    quantityInput.name = 'productQuantity';
    quantityInput.min = '1';
    quantityInput.step = '1';
    quantityInput.placeholder = 'e.g. 500';
    quantityInput.required = true;
    quantityLabel.append(quantityInput);
    quantityField.append(quantityLabel);
    const quantityHint = document.createElement('p');
    quantityHint.className = 'field-hint';
    quantityField.append(quantityHint);

    const updateHint = () => {
      const family = families.find((f: (typeof families)[number]) => f.id === familySelect.value);
      const product = products.find((p: (typeof products)[number]) => p.id === variantSelect.value);
      const qty = quantityInput.value.trim();
      if (!qty || !family || !product) {
        quantityHint.textContent = '';
        return;
      }
      const formatted = qty.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
      quantityHint.textContent = `${formatted} units of ${product.name}${product.size ? `, ${product.size}` : ''} — ${family.label}.`;
    };
    quantityInput.addEventListener('input', updateHint);
    familySelect.addEventListener('change', updateHint);
    variantSelect.addEventListener('change', updateHint);

    const updateVariants = () => {
      const matching = products.filter((product: (typeof products)[number]) => product.family === familySelect.value);
      variantSelect.replaceChildren();
      matching.forEach((product: (typeof products)[number]) => {
        const option = document.createElement('option');
        option.value = product.id;
        option.textContent = labelOf(product);
        variantSelect.append(option);
      });
      variantField.hidden = matching.length <= 1;
      variantSelect.disabled = matching.length === 0;
      variantSelect.required = matching.length > 1;
      if (matching.length === 1) variantSelect.value = matching[0].id;
    };
    familySelect.addEventListener('change', updateVariants);
    if (initialFamily && families.some((family) => family.id === initialFamily)) familySelect.value = initialFamily;
    updateVariants();

    const remove = document.createElement('button');
    remove.type = 'button';
    remove.className = 'product-remove';
    remove.textContent = 'Remove';
    remove.setAttribute('aria-label', 'Remove this product');
    remove.addEventListener('click', () => row.remove());

    row.append(familyField, variantField, quantityField, remove);
    updateHint();
    container.append(row);
    if (!initialFamily) familySelect.focus();
  };

  addButton.addEventListener('click', () => addLine());
  return { addLine };
}

function initForm(form: HTMLFormElement) {
  const status = form.querySelector<HTMLElement>('[data-form-status]')!;
  const submit = form.querySelector<HTMLButtonElement>('[type=submit]')!;
  const purposeRadios = [...form.querySelectorAll<HTMLInputElement>('[name=formType]')];
  const fulfilmentRadios = [...form.querySelectorAll<HTMLInputElement>('[name=fulfilment]')];
  const quoteFields = form.querySelector<HTMLElement>('[data-quote-fields]')!;
  const loadingGroup = form.querySelector<HTMLElement>('[data-fulfilment="pickup"]')!;
  const offloadingGroup = form.querySelector<HTMLElement>('[data-fulfilment="delivery"]')!;

  const parts: FormParts = {
    form,
    purposeRadios,
    fulfilmentRadios,
    quoteFields,
    loadingGroup,
    offloadingGroup,
    status,
    submit,
  };

  const productLines = initProductLines(form);

  // Restore the correct required/disabled state on load (from ?form= and from the checked radio).
  const initialType = getQueryFormType();
  const initialRadio = purposeRadios.find((r) => r.value === initialType);
  if (initialRadio) initialRadio.checked = true;
  toggleQuoteFields(parts, initialType);
  syncSubmitLabel(parts, initialType);

  // Purpose change: show the right fields, restore required/disabled state, clear stale errors.
  for (const radio of purposeRadios) {
    radio.addEventListener('change', () => {
      const type = (radio.value as FormType);
      toggleQuoteFields(parts, type);
      syncSubmitLabel(parts, type);
      clearErrors(form);
    });
  }

  // If the range studio seeded an enquiry (product family + details line), apply it now.
  const seed = sessionStorage.getItem('norstar-enquiry-seed');
  if (seed) {
    try {
      const { family, line } = JSON.parse(seed);
      if (productLines && !form.querySelector('[name="productFamily"]')) productLines.addLine(family);
      const details = form.querySelector<HTMLTextAreaElement>("[name=details]");
      if (details && line && !details.value.includes(line)) {
        details.value = details.value ? `${details.value}\n${line}` : line;
      }
    } catch {
      // Ignore a malformed seed.
    }
    sessionStorage.removeItem('norstar-enquiry-seed');
  }

  // Fulfilment change: show only the chosen conditional group.
  for (const radio of fulfilmentRadios) {
    radio.addEventListener('change', () => {
      const fulfilment = (radio.value as Fulfilment);
      toggleConditionalGroups(parts, fulfilment);
      clearErrors(form);
    });
  }

  // "I have another product or general inquiry": switch the purpose to
  // "Request a quote" while keeping anything the visitor has already filled in.
  const otherInquiry = form.querySelector<HTMLInputElement>('[name="otherInquiry"]');
  const quoteRadio = purposeRadios.find((r) => r.value === 'quote');
  if (otherInquiry && quoteRadio) {
    otherInquiry.addEventListener('change', () => {
      if (otherInquiry.checked) {
        quoteRadio.checked = true;
        toggleQuoteFields(parts, 'quote');
        syncSubmitLabel(parts, 'quote');
        clearErrors(form);
      }
    });
  }

  // Submission.
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (submit.disabled || !form.reportValidity()) return;
    const body = new FormData(form);
    const { validateEnquiry } = await import('../lib/enquiry-schema');
    const validation = validateEnquiry(body);
    const currentType = (isChecked(purposeRadios)?.value as FormType) || initialType;
    setFieldErrors(form, validation.errors);
    statusText(parts, 'none', currentType);
    if (Object.keys(validation.errors).length) {
      status.textContent = validation.errors.form || 'Please check your contact details.';
      focusFirstInvalid(form);
      return;
    }
    submit.disabled = true;
    form.setAttribute('aria-busy', 'true');
    statusText(parts, 'sending', currentType);
    try {
      const response = await fetch(form.action, {
        method: 'POST',
        body,
        headers: { Accept: 'application/json' },
        signal: AbortSignal.timeout(20000),
      });
      const result = (await response.json()) as {
        ok: boolean;
        message: string;
        errors?: Record<string, string>;
      };
      status.textContent = result.message;
      if (response.ok && result.ok) {
        form.reset();
        form.querySelector('[data-product-lines]')?.replaceChildren();
        status.dataset.result = 'success';
        status.focus();
      } else {
        status.dataset.result = 'error';
        if (result.errors) setFieldErrors(form, result.errors);
        focusFirstInvalid(form);
      }
    } catch {
      status.textContent =
        'We could not confirm delivery. Your details are still here. Please try again or email info@norstarbf.com.';
      status.dataset.result = 'error';
      status.focus();
    } finally {
      submit.disabled = false;
      form.removeAttribute('aria-busy');
    }
  });
}

for (const form of document.querySelectorAll<HTMLFormElement>(`[${FORM_DATA_ATTR}]`)) {
  initForm(form);
}

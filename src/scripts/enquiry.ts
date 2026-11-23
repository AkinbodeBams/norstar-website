import { validateEnquiry } from "../lib/enquiry-schema";
for (const form of document.querySelectorAll<HTMLFormElement>(
  "[data-enquiry-form]",
)) {
  const button = form.querySelector<HTMLButtonElement>("[type=submit]")!;
  const status = form.querySelector<HTMLElement>("[data-form-status]")!;
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (button.disabled || !form.reportValidity()) return;
    const body = new FormData(form);
    const validation = validateEnquiry(body);
    const showErrors = (errors: Record<string, string>) => {
      form
        .querySelectorAll<HTMLElement>("[data-error-for]")
        .forEach((field) => {
          field.textContent = errors[field.dataset.errorFor!] || "";
        });
      for (const id of ["name", "contact", "company", "area"])
        form
          .querySelector(`[name=${id}]`)
          ?.setAttribute("aria-invalid", String(Boolean(errors[id])));
      form.querySelector<HTMLInputElement>("[aria-invalid=true]")?.focus();
    };
    showErrors(validation.errors);
    if (Object.keys(validation.errors).length) {
      status.textContent =
        validation.errors.form || "Please check your contact details.";
      return;
    }
    button.disabled = true;
    form.setAttribute("aria-busy", "true");
    status.textContent = "Sending your enquiry…";
    try {
      const response = await fetch(form.action, {
        method: "POST",
        body,
        headers: { Accept: "application/json" },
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
        status.dataset.result = "success";
        status.focus();
      } else {
        status.dataset.result = "error";
        if (result.errors) showErrors(result.errors);
        status.focus();
      }
    } catch {
      status.textContent =
        "We could not confirm delivery. Your details are still here. Please try again or email info@norstarbf.com.";
      status.dataset.result = "error";
      status.focus();
    } finally {
      button.disabled = false;
      form.removeAttribute("aria-busy");
    }
  });
}

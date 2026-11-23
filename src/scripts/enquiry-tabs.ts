// Enquiry / review tabs. Links to #enquiry open the enquiry tab, links to #tab-review the review tab.
// The review form is not connected yet: submitting only shows a notice, nothing is sent or stored.
const root = document.querySelector<HTMLElement>("[data-enquiry-tabs]");
if (root) {
  const tabs = [...root.querySelectorAll<HTMLButtonElement>("[role=tab]")];
  const panels = [...root.querySelectorAll<HTMLElement>("[role=tabpanel]")];

  const select = (name: string, focus = false) => {
    for (const tab of tabs) {
      const on = tab.dataset.tab === name;
      tab.setAttribute("aria-selected", String(on));
      tab.tabIndex = on ? 0 : -1;
      if (on && focus) tab.focus();
    }
    for (const panel of panels) panel.hidden = panel.dataset.panel !== name;
  };

  tabs.forEach((tab, i) => {
    tab.addEventListener("click", () => select(tab.dataset.tab!));
    tab.addEventListener("keydown", (e) => {
      const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      const to = e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : step ? (i + step + tabs.length) % tabs.length : -1;
      if (to < 0) return;
      e.preventDefault();
      select(tabs[to].dataset.tab!, true);
    });
  });

  const fromHash = (hash: string) => (hash === "#tab-review" ? "review" : hash === "#enquiry" ? "enquiry" : null);
  const initial = fromHash(location.hash);
  if (initial) select(initial);
  document.addEventListener("click", (e) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>("a[href*='#']");
    const name = link && link.pathname === location.pathname && fromHash(link.hash);
    if (name) select(name);
  }, true);
  // The range studio's "Enquire about this product" seeds the enquiry form, so show it.
  document.querySelector("[data-product-enquiry]")?.addEventListener("click", () => select("enquiry"));

  // Review form: preview the chosen photo, then show a notice instead of submitting.
  const form = root.querySelector<HTMLFormElement>("[data-review-form]")!;
  const input = form.querySelector<HTMLInputElement>("[name=photo]")!;
  const preview = form.querySelector<HTMLElement>("[data-photo-preview]")!;
  const fileName = form.querySelector<HTMLElement>("[data-photo-name]")!;
  const status = form.querySelector<HTMLElement>("[data-review-status]")!;
  let url = "";
  input.addEventListener("change", () => {
    if (url) URL.revokeObjectURL(url);
    const file = input.files?.[0];
    url = file && file.type.startsWith("image/") ? URL.createObjectURL(file) : "";
    preview.style.backgroundImage = url ? `url("${url}")` : "";
    preview.classList.toggle("has-photo", Boolean(url));
    fileName.textContent = file ? file.name : "Choose a photo";
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (!form.reportValidity()) return;
    status.textContent = "Reviews are not open on the website yet, so nothing was sent. You can email your review to info@norstarbf.com.";
    status.focus();
  });
}

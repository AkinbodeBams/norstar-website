/** Shared create/edit modal for the admin screens. It moves one
 * server-rendered form into the dialog, keeps an opening-state snapshot for
 * the dirty check, and returns the form to its original place on close. */
export interface AdminModalOptions {
  confirmDiscard: (entityLabel: string) => Promise<boolean>;
}

interface ModalState {
  form: HTMLFormElement;
  trigger: HTMLElement;
  openingState: string;
  sentinel: Comment;
}

const CREATE_TARGETS: Record<string, string> = {
  category: "new-category-form",
  grade: "new-grade-form",
  colour: "new-colour-form",
};

let state: ModalState | null = null;

function dialogElements(): {
  dialog: HTMLDialogElement;
  title: HTMLElement;
  body: HTMLElement;
} | null {
  const dialog = document.querySelector<HTMLDialogElement>("[data-admin-form-dialog]");
  if (!dialog) return null;
  return {
    dialog,
    title: dialog.querySelector<HTMLElement>("[data-admin-modal-title]")!,
    body: dialog.querySelector<HTMLElement>("[data-admin-modal-body]")!,
  };
}

/** Field names and values, so preselected context is not mistaken for typing. */
function openingState(form: HTMLFormElement): string {
  return Array.from(form.elements)
    .filter((element): element is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
      (element instanceof HTMLInputElement || element instanceof HTMLSelectElement || element instanceof HTMLTextAreaElement)
      && element.name !== "" && element.type !== "submit" && !element.disabled)
    .map((element) => {
      const value = element instanceof HTMLInputElement && element.type === "checkbox"
        ? String(element.checked)
        : element.value;
      return `${element.name}=${value}`;
    })
    .join("\n");
}

function isDirty(current: string): boolean {
  return state !== null && current !== state.openingState;
}

function entityTitle(form: HTMLFormElement): string {
  return form.dataset.entityName
    ?? form.dataset.entityType
    ?? document.querySelector<HTMLElement>("[data-admin-modal-title]")?.textContent
    ?? "this item";
}

async function requestClose(options: AdminModalOptions): Promise<void> {
  if (!state || state.form.hasAttribute("data-submitting")) return;
  const current = openingState(state.form);
  if (isDirty(current) && !(await options.confirmDiscard(entityTitle(state.form)))) return;
  state.form.closest("dialog")?.close("discard");
}

export function initAdminModal(options: AdminModalOptions): void {
  const elements = dialogElements();
  if (!elements) return;
  const { dialog, title, body } = elements;
  document.documentElement.classList.add("admin-modal-enabled");

  const openFromTrigger = (trigger: HTMLElement): void => {
    const formId = trigger.getAttribute("data-admin-modal-open");
    const form = formId ? document.getElementById(formId) : null;
    if (!(form instanceof HTMLFormElement)) return;
    if (state?.form === form) return;
    if (state) state.form.closest("dialog")?.close("switched");
    if (state) return;

    const preselectCategory = trigger.getAttribute("data-modal-category");
    if (preselectCategory) {
      const category = form.elements.namedItem("categoryId");
      if (category instanceof HTMLSelectElement) {
        category.value = preselectCategory;
        category.dispatchEvent(new Event("change", { bubbles: true }));
      }
    }

    const sentinel = document.createComment(`admin-modal-home:${form.id}`);
    form.before(sentinel);
    body.append(form);
    form.setAttribute("data-modal-active", "");
    state = { form, trigger, openingState: openingState(form), sentinel };
    title.textContent = trigger.getAttribute("data-modal-title")
      ?? trigger.textContent?.trim()
      ?? "Edit item";
    dialog.showModal();
    const focusTarget = form.querySelector<HTMLElement>(
      'input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), button[type="submit"]',
    );
    focusTarget?.focus();
  };

  document.addEventListener("click", (event) => {
    const trigger = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-admin-modal-open]");
    if (trigger) {
      event.preventDefault();
      event.stopPropagation();
      openFromTrigger(trigger);
      return;
    }
    if (event.target === dialog) {
      // ::backdrop clicks target the dialog; form clicks target its descendants.
      const rect = dialog.getBoundingClientRect();
      const inside = event.clientX >= rect.left && event.clientX <= rect.right
        && event.clientY >= rect.top && event.clientY <= rect.bottom;
      if (!inside) void requestClose(options);
    }
  });

  dialog.querySelector<HTMLButtonElement>("[data-admin-modal-close]")
    ?.addEventListener("click", () => void requestClose(options));
  dialog.addEventListener("cancel", (event) => {
    event.preventDefault();
    void requestClose(options);
  });
  dialog.addEventListener("close", () => {
    if (!state) return;
    const { form, sentinel, trigger } = state;
    delete form.dataset.modalActive;
    sentinel.before(form);
    sentinel.remove();
    state = null;
    title.textContent = "";
    body.textContent = "";
    trigger.focus({ preventScroll: true });
  });

  const requestedCreate = new URLSearchParams(window.location.search).get("create");
  const createFormId = requestedCreate ? CREATE_TARGETS[requestedCreate] : undefined;
  if (createFormId) {
    const trigger = document.querySelector<HTMLElement>(`[data-admin-modal-open="${CSS.escape(createFormId)}"]`);
    window.history.replaceState(null, "", window.location.pathname);
    if (trigger) queueMicrotask(() => openFromTrigger(trigger));
  }
}

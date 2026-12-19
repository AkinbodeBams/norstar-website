/** Norstar product admin client: confirm-before-save, dirty diff, submit,
 * 409 recovery, list filtering. No auth or CSRF logic beyond sending the
 * token the middleware issued (meta tag, double-submit cookie fallback). */
import { modelLabel } from "../components/admin/modelLabels";
import { initAdminModal } from "./admin-modal";

export type Json = Record<string, unknown>;

interface ApiFailure {
  ok: false;
  status: number;
  message: string;
  details: string[];
  requestId?: string;
}
type ApiResult = { ok: true; data: Json } | ApiFailure;

interface FieldChange {
  name: string;
  label: string;
  from: string;
  to: string;
  toRaw: unknown;
}

/* ---------- Preview data (embedded by the categories page) ---------- */

interface PreviewCategory { id: string; code: string; name: string; parentId: string | null; status: Status; effective: boolean; }
interface PreviewGrade { id: string; code: string; name: string; categoryId: string; status: Status; effective: boolean; }
interface PreviewProduct { id: string; code: string; name: string; categoryId: string; gradeId: string | null; nameOverride: string | null; status: Status; effective: boolean; }
interface PreviewData { categories: PreviewCategory[]; grades: PreviewGrade[]; products: PreviewProduct[]; }
type Status = "active" | "inactive";
type StatusOverride = Map<string, Status>;
type ParentOverride = Map<string, string | null>;

/* ---------- Small helpers ---------- */

const FLASH_KEY = "norstar-admin-flash";

function readCsrfToken(): string {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]');
  if (meta?.content) return meta.content;
  const match = document.cookie.match(/(?:^|;\s*)norstar_admin_csrf=([^;]*)/);
  return match ? decodeURIComponent(match[1] ?? "") : "";
}

async function apiCall(method: string, url: string, body: unknown): Promise<ApiResult> {
  const token = readCsrfToken();
  const response = await fetch(url, {
    method,
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
      "X-Norstar-Csrf": token,
      "x-csrf-token": token,
    },
    body: JSON.stringify(body ?? {}),
  });
  let data: Json = {};
  try { data = await response.json() as Json; } catch { /* error envelope absent */ }
  if (response.ok) return { ok: true, data };
  const error = (data.error ?? {}) as Json;
  return {
    ok: false,
    status: response.status,
    message: typeof error.message === "string" && error.message ? error.message : `Request failed (${response.status})`,
    details: Array.isArray(error.details) ? error.details.filter((d): d is string => typeof d === "string") : [],
    requestId: typeof data.requestId === "string" ? data.requestId : undefined,
  };
}

function displayValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "(empty)";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

/** Server baseline null and an empty form field mean the same thing. */
function sameValue(a: unknown, b: unknown): boolean {
  const norm = (v: unknown) => (v === null || v === undefined || v === "" ? null : v);
  const left = norm(a);
  const right = norm(b);
  if (left === right) return true;
  return String(left) === String(right) && left !== null && right !== null && !isNaN(Number(left)) && !isNaN(Number(right));
}

function controlValue(control: HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement): unknown {
  if (control.dataset.coerce === "int") {
    const raw = control.value.trim();
    if (raw === "") return null;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) ? parsed : null;
  }
  if (control.dataset.emptyNull != null && control.value.trim() === "") return null;
  return control.value;
}

function namedControls(form: HTMLFormElement): (HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement)[] {
  return Array.from(form.elements).filter((el): el is HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement =>
    (el instanceof HTMLInputElement || el instanceof HTMLSelectElement || el instanceof HTMLTextAreaElement)
    && el.name !== "" && el.type !== "hidden" && !el.disabled && el.dataset.noDiff == null);
}

function fieldLabel(form: HTMLFormElement, control: HTMLElement): string {
  const labelledBy = control.getAttribute("aria-labelledby");
  if (labelledBy) {
    const node = document.getElementById(labelledBy);
    if (node?.textContent) return node.textContent.trim();
  }
  if (control.id) {
    const label = form.querySelector<HTMLLabelElement>(`label[for="${CSS.escape(control.id)}"]`);
    if (label?.textContent) return label.textContent.trim();
  }
  return control.getAttribute("aria-label") ?? control.getAttribute("name") ?? "field";
}

function formBaseline(form: HTMLFormElement): Json {
  const script = form.dataset.baseline ? document.getElementById(form.dataset.baseline) : null;
  if (!script?.textContent) return {};
  try { return JSON.parse(script.textContent) as Json; } catch { return {}; }
}

function setFormBaseline(form: HTMLFormElement, fresh: Json): void {
  const script = form.dataset.baseline ? document.getElementById(form.dataset.baseline) : null;
  if (script) script.textContent = JSON.stringify(fresh);
}

/** Typed values that differ from the saved item. */
function diffFormChanges(form: HTMLFormElement, baseline: Json): FieldChange[] {
  const changes: FieldChange[] = [];
  for (const control of namedControls(form)) {
    const current = controlValue(control);
    const original = control.name in baseline ? baseline[control.name] : null;
    if (!sameValue(original, current)) {
      changes.push({
        name: control.name,
        label: fieldLabel(form, control),
        from: displayValue(original),
        to: displayValue(current),
        toRaw: current,
      });
    }
  }
  return changes;
}

/* ---------- Shared dialog ---------- */

interface DialogElements {
  dialog: HTMLDialogElement;
  title: HTMLElement;
  note: HTMLElement;
  list: HTMLElement;
  review: HTMLElement;
  confirm: HTMLButtonElement;
  cancel: HTMLButtonElement;
}

function dialogElements(): DialogElements | null {
  const dialog = document.querySelector<HTMLDialogElement>("[data-admin-dialog]");
  if (!dialog) return null;
  const query = <T extends HTMLElement>(selector: string) => dialog.querySelector<T>(selector)!;
  return {
    dialog,
    title: query("[data-dialog-title]"),
    note: query("[data-dialog-note]"),
    list: query("[data-dialog-list]"),
    review: query("[data-dialog-review]"),
    confirm: query("[data-dialog-confirm]"),
    cancel: query("[data-dialog-cancel]"),
  };
}

const LIVE_NOTICE = "Saving publishes this change to the live website immediately — there is no draft step.";

interface ConfirmConfig {
  title: string;
  note?: string;
  items: string[];
  previewLines?: string[];
  confirmLabel: string;
}

/** Confirmation listing exactly what will change. Resolves true to proceed. */
function openConfirm(config: ConfirmConfig): Promise<boolean> {
  const el = dialogElements();
  if (!el) return Promise.resolve(window.confirm(`${config.title}\n\n${config.items.join("\n")}`));
  el.title.textContent = config.title;
  el.note.innerHTML = config.note ?? `<strong>Changes go live immediately.</strong> ${escapeHtml(LIVE_NOTICE)}`;
  el.list.innerHTML = "";
  const render = (text: string, className?: string) => {
    const li = document.createElement("li");
    if (className) li.className = className;
    li.innerHTML = text;
    el.list.append(li);
  };
  if (config.previewLines?.length) {
    render(config.previewLines[0] ?? "", "preview-head");
    for (const line of config.previewLines.slice(1)) render(line);
  }
  for (const item of config.items) render(item);
  el.review.hidden = true;
  el.confirm.textContent = config.confirmLabel;
  el.cancel.textContent = "Cancel";
  return runDialog(el).then((value) => value === "confirm");
}

interface ReviewRow { field: string; server: string; typed: string; }

/** 409 review: what is on the site now versus what was typed. */
function openReview(config: {
  title: string;
  note: string;
  rows: ReviewRow[];
  confirmLabel: string;
  cancelLabel: string;
}): Promise<boolean> {
  const el = dialogElements();
  if (!el) return Promise.resolve(window.confirm(`${config.title}\n\n${config.rows.map((r) => `${r.field}: site now “${r.server}”, your edit “${r.typed}”`).join("\n")}`));
  el.title.textContent = config.title;
  el.note.textContent = config.note;
  el.list.innerHTML = "";
  const table = document.createElement("table");
  table.innerHTML = `<thead><tr><th scope="col">Field</th><th scope="col">On the site now</th><th scope="col">Your unsaved edit</th></tr></thead><tbody></tbody>`;
  const tbody = table.querySelector("tbody")!;
  for (const row of config.rows) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<th scope="row">${escapeHtml(row.field)}</th><td>${escapeHtml(row.server)}</td><td>${escapeHtml(row.typed)}</td>`;
    tbody.append(tr);
  }
  el.review.innerHTML = "";
  el.review.append(table);
  el.review.hidden = false;
  el.confirm.textContent = config.confirmLabel;
  el.cancel.textContent = config.cancelLabel;
  return runDialog(el).then((value) => value === "confirm");
}

function runDialog(el: DialogElements): Promise<string> {
  const { promise, resolve } = Promise.withResolvers<string>();
  el.dialog.addEventListener("close", () => resolve(el.dialog.returnValue || "cancel"), { once: true });
  if (!el.dialog.open) el.dialog.showModal();
  return promise;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (ch) => (
    ch === "&" ? "&amp;" : ch === "<" ? "&lt;" : ch === ">" ? "&gt;" : ch === '"' ? "&quot;" : "&#39;"
  ));
}

/* ---------- Entity form: confirm → submit → 409 recovery ---------- */

function setBusy(form: HTMLFormElement, busy: boolean): void {
  form.querySelectorAll<HTMLButtonElement>("button[type=submit]").forEach((button) => {
    button.disabled = busy;
    button.setAttribute("aria-busy", String(busy));
  });
  if (busy) form.setAttribute("data-submitting", "");
  else delete form.dataset.submitting;
}

function showFormError(form: HTMLFormElement, message: string, details: string[], requestId?: string): void {
  const box = form.querySelector<HTMLElement>(".form-error");
  if (!box) { announce(`${message} ${details.join(" ")}`); return; }
  const lines = [`<p>${escapeHtml(message)}</p>`];
  if (details.length > 0) lines.push(`<ul>${details.map((d) => `<li>${escapeHtml(d)}</li>`).join("")}</ul>`);
  if (requestId) lines.push(`<p class="muted">Error reference: ${escapeHtml(requestId)}</p>`);
  box.innerHTML = lines.join("");
  box.hidden = false;
  box.focus?.();
  box.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

function clearFormError(form: HTMLFormElement): void {
  const box = form.querySelector<HTMLElement>(".form-error");
  if (box) { box.hidden = true; box.innerHTML = ""; }
}

function previewLinesFor(form: HTMLFormElement, baseline: Json): string[] {
  const entityType = form.dataset.entityType;
  if (entityType === "category") return categoryPreviewLines(form, baseline);
  if (entityType === "grade") return gradePreviewLines(form, baseline);
  if (entityType === "product" && form.dataset.method === "post") return newProductPreviewLines(form);
  return [];
}

function categoryPreviewLines(form: HTMLFormElement, baseline: Json): string[] {
  const data = previewData();
  const category = data?.categories.find((c) => c.id === form.dataset.entityId);
  if (!data || !category) return [];
  const lines: string[] = [];
  const changes = diffFormChanges(form, baseline);
  const byName = new Map(changes.map((c) => [c.name, c]));
  const statusChange = byName.get("status");
  const parentChange = byName.get("parentId");
  const nameChange = byName.get("name");

  if (nameChange) {
    lines.push(`The category will be renamed from “${nameChange.from}” to “${nameChange.to}”. Product names and codes do not change.`);
  }
  if (parentChange) {
    const newParent = data.categories.find((c) => c.id === (parentChange.toRaw as string | null));
    lines.push(newParent ? `It will move under “${newParent.name}”.` : "It will move to the top level.");
  }
  const statusOverride: StatusOverride | undefined = statusChange
    ? new Map([[category.id, statusChange.toRaw as Status]])
    : undefined;
  const parentOverride: ParentOverride | undefined = parentChange
    ? new Map([[category.id, (parentChange.toRaw as string | null)]])
    : undefined;
  if (statusChange || parentChange) {
    const flips = affectedProducts(data, statusOverride, parentOverride);
    lines.push(...flipLines(flips));
  }
  if (lines.length === 0) lines.push("No products are affected by this change.");
  return [`What changes for ${form.dataset.entityName ?? category.name}:`, ...lines];
}

function gradePreviewLines(form: HTMLFormElement, baseline: Json): string[] {
  const data = previewData();
  const grade = data?.grades.find((g) => g.id === form.dataset.entityId);
  if (!data || !grade) return [];
  const lines: string[] = [];
  const changes = diffFormChanges(form, baseline);
  const byName = new Map(changes.map((c) => [c.name, c]));
  const statusChange = byName.get("status");
  const categoryChange = byName.get("categoryId");
  const nameChange = byName.get("name");
  const newName = (form.elements.namedItem("name") as HTMLInputElement | null)?.value ?? grade.name;

  if (nameChange) {
    const using = data.products.filter((p) => p.gradeId === grade.id && !p.nameOverride);
    lines.push(using.length === 0
      ? `No products use this grade directly, so no product names change.`
      : `Product names change for ${using.length} ${using.length === 1 ? "product" : "products"} (grade name becomes “${newName}”): ${using.slice(0, 4).map((p) => p.code).join(", ")}${using.length > 4 ? ` and ${using.length - 4} more` : ""}. Codes stay the same.`);
  }
  if (categoryChange) {
    const newCategoryId = categoryChange.toRaw as string;
    const newCategory = data.categories.find((c) => c.id === newCategoryId);
    const mismatched = data.products.filter((p) => p.gradeId === grade.id && p.categoryId !== newCategoryId);
    lines.push(newCategory ? `The grade will move to category “${newCategory.name}”.` : "The grade will move to the top level.");
    if (mismatched.length > 0) {
      lines.push(`Careful: ${mismatched.length} ${mismatched.length === 1 ? "product uses" : "products use"} this grade but sit in another category (${mismatched.slice(0, 4).map((p) => p.code).join(", ")}${mismatched.length > 4 ? "…" : ""}). A grade must belong to the same category as its products — move those products first or the save may be refused.`);
    }
  }
  const statusOverride: StatusOverride | undefined = statusChange
    ? new Map([[grade.id, statusChange.toRaw as Status]])
    : undefined;
  if (statusChange) lines.push(...flipLines(affectedProducts(data, statusOverride)));
  if (lines.length === 0) lines.push("No products are affected by this change.");
  return [`What changes for grade ${form.dataset.entityName ?? grade.name}:`, ...lines];
}

function newProductPreviewLines(form: HTMLFormElement): string[] {
  const lines: string[] = [];
  const summary: string[] = [];
  for (const control of namedControls(form)) {
    if (control.name === "version" || control.name === "status" && control.value === "active") continue;
    const value = controlValue(control);
    if (value === null || value === "") continue;
    const label = fieldLabel(form, control);
    summary.push(`${label}: ${control instanceof HTMLSelectElement && control.name === "modelKey" ? modelLabel(String(value)) : displayValue(value)}`);
  }
  if (summary.length > 0) lines.push(...summary);
  const statusSelect = form.elements.namedItem("status") as HTMLSelectElement | null;
  if (statusSelect?.value === "active") lines.push("It will be active as soon as it is created.");
  return lines;
}

function flipLines(flips: { hidden: PreviewProduct[]; shown: PreviewProduct[] }): string[] {
  const lines: string[] = [];
  if (flips.hidden.length > 0) {
    lines.push(`${flips.hidden.length} ${flips.hidden.length === 1 ? "product becomes" : "products become"} hidden on the site: ${flips.hidden.slice(0, 4).map((p) => p.code).join(", ")}${flips.hidden.length > 4 ? ` and ${flips.hidden.length - 4} more` : ""}.`);
  }
  if (flips.shown.length > 0) {
    lines.push(`${flips.shown.length} ${flips.shown.length === 1 ? "product becomes" : "products become"} visible again: ${flips.shown.slice(0, 4).map((p) => p.code).join(", ")}${flips.shown.length > 4 ? ` and ${flips.shown.length - 4} more` : ""}.`);
  }
  return lines;
}

/* ---------- Effectiveness maths (pure, testable) ---------- */

function categoryChainIds(categories: PreviewCategory[], id: string, parents?: ParentOverride): string[] {
  const byId = new Map(categories.map((c) => [c.id, c]));
  const chain: string[] = [];
  const seen = new Set<string>();
  let current = byId.get(id);
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    chain.push(current.id);
    const parentId = parents && parents.has(current.id) ? parents.get(current.id)! : current.parentId;
    current = parentId ? byId.get(parentId) : undefined;
  }
  return chain;
}

/** Visible = own status, grade and every ancestor category active (rule 1). */
export function productVisible(
  data: PreviewData,
  product: PreviewProduct,
  statusOverride?: StatusOverride,
  parents?: ParentOverride,
): boolean {
  const status = (id: string, fallback: Status) => (statusOverride?.get(id) ?? fallback);
  if (status(product.id, product.status) !== "active") return false;
  if (product.gradeId) {
    const grade = data.grades.find((g) => g.id === product.gradeId);
    if (!grade || status(grade.id, grade.status) !== "active") return false;
  }
  for (const categoryId of categoryChainIds(data.categories, product.categoryId, parents)) {
    const category = data.categories.find((c) => c.id === categoryId);
    if (!category || status(categoryId, category.status) !== "active") return false;
  }
  return true;
}

interface Flips { hidden: PreviewProduct[]; shown: PreviewProduct[]; }

/** Products whose site visibility flips under the hypothetical overrides. */
export function affectedProducts(data: PreviewData, statusOverride?: StatusOverride, parents?: ParentOverride): Flips {
  const flips: Flips = { hidden: [], shown: [] };
  for (const product of data.products) {
    const before = productVisible(data, product);
    const after = productVisible(data, product, statusOverride, parents);
    if (before && !after) flips.hidden.push(product);
    if (!before && after) flips.shown.push(product);
  }
  return flips;
}

let previewCache: PreviewData | null | undefined;
function previewData(): PreviewData | null {
  if (previewCache !== undefined) return previewCache;
  const script = document.getElementById("admin-preview-data");
  if (!script?.textContent) { previewCache = null; return null; }
  try { previewCache = JSON.parse(script.textContent) as PreviewData; } catch { previewCache = null; }
  return previewCache;
}

/* ---------- Entity form wiring ---------- */

function versionInputOf(form: HTMLFormElement): HTMLInputElement | null {
  return form.querySelector<HTMLInputElement>('input[name="version"][type="hidden"]');
}

async function handleEntitySubmit(form: HTMLFormElement): Promise<void> {
  clearFormError(form);
  const method = (form.dataset.method ?? "patch").toLowerCase();
  const endpoint = form.dataset.endpoint ?? form.getAttribute("action") ?? "";
  const entityLabel = form.dataset.entityName ?? form.dataset.entityType ?? "item";
  const baseline = formBaseline(form);
  const changes = method === "patch" ? diffFormChanges(form, baseline) : [];

  if (method === "patch" && changes.length === 0) {
    announce(`Nothing to save for ${entityLabel} — no fields changed.`);
    return;
  }

  const body: Json = {};
  if (method === "patch") {
    const version = Number(versionInputOf(form)?.value ?? baseline.version ?? 0);
    if (!Number.isFinite(version) || version <= 0) {
      showFormError(form, "This form is missing its saved version. Reload the page and try again.", []);
      return;
    }
    body.version = version;
    for (const change of changes) body[change.name] = change.toRaw;
  } else {
    for (const control of namedControls(form)) {
      const value = controlValue(control);
      if (control.dataset.emptyNull != null || value !== "" && value !== null) body[control.name] = value;
    }
    if (typeof body.code !== "string" || body.code === "") {
      showFormError(form, "Choose a code before saving.", []);
      return;
    }
  }

  const itemHtml: string[] = method === "patch"
    ? changes.map((change) => `<b>${escapeHtml(change.label)}:</b> <span class="diff-from">${escapeHtml(change.from)}</span> <span class="diff-arrow">→</span> <span class="diff-to">${escapeHtml(change.to)}</span>`)
    : Object.entries(body)
      .map(([name, value]) => `<b>${escapeHtml(inputLabelFor(form, name))}:</b> ${escapeHtml(displayValue(value))}`);
  const previewLines = previewLinesFor(form, baseline);
  const noteOverride = form.dataset.note;

  const confirmed = await openConfirm({
    title: method === "patch" ? `Save changes to ${entityLabel}?` : `Create ${entityLabel}?`,
    note: noteOverride ? `<strong>Changes go live immediately.</strong> ${escapeHtml(noteOverride)}` : undefined,
    items: itemHtml,
    previewLines,
    confirmLabel: method === "patch" ? "Save and publish" : "Create and publish",
  });
  if (!confirmed) return;

  setBusy(form, true);
  let result: ApiResult;
  try {
    result = await apiCall(method === "patch" ? "PATCH" : "POST", endpoint, body);
  } catch {
    setBusy(form, false);
    showFormError(form, "The request could not be sent. Check the connection and try again.", []);
    return;
  }
  setBusy(form, false);

  if (result.ok) {
    const template = form.dataset.flash ?? "Saved. The change is live on the website.";
    const message = template.replace("{name}", entityLabel).replace("{code}", String(body.code ?? form.dataset.entityCode ?? ""));
    if (form.dataset.successUrl) {
      setFlash(`${message} Redirecting…`);
      window.location.assign(form.dataset.successUrl);
      return;
    }
    setFlash(`${message} Reloading…`);
    window.location.reload();
    return;
  }

  if (result.status === 409 && method === "patch") {
    await recoverFromConflict(form, entityLabel, changes);
    return;
  }
  if (result.status === 409 && form.dataset.entityType === "product" && typeof body.code === "string") {
    showFormError(form, result.message, [
      ...result.details,
      `If “${body.code}” already exists, open it instead: /admin/products/${body.code}`,
    ], result.requestId);
    return;
  }
  showFormError(form, result.message, result.details, result.requestId);
}

function inputLabelFor(form: HTMLFormElement, name: string): string {
  const control = form.elements.namedItem(name);
  if (control instanceof HTMLInputElement || control instanceof HTMLSelectElement || control instanceof HTMLTextAreaElement) {
    return fieldLabel(form, control);
  }
  return name;
}

/** 409: fetch the fresh item, keep typed values, show both for re-review. */
async function recoverFromConflict(
  form: HTMLFormElement,
  entityLabel: string,
  typedChanges: FieldChange[],
): Promise<void> {
  const reloadUrl = form.dataset.reloadUrl || window.location.pathname;
  let fresh: Json | null = null;
  try {
    const response = await fetch(reloadUrl, { headers: { Accept: "text/html" } });
    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, "text/html");
    const scriptId = form.dataset.baseline;
    const freshScript = scriptId ? doc.getElementById(scriptId) : null;
    fresh = freshScript?.textContent ? JSON.parse(freshScript.textContent) as Json : null;
  } catch {
    fresh = null;
  }
  if (!fresh) {
    showFormError(form, `This ${entityLabel} changed while you were editing and could not be reloaded. Reload the page to see the current version — your typed values are still in the form.`, []);
    announce(`${entityLabel} changed while you were editing. Reload to compare.`);
    return;
  }

  const serverVersion = typeof fresh.version === "number" ? fresh.version : null;
  const rows: ReviewRow[] = typedChanges.map((change) => ({
    field: change.label,
    server: displayValue(change.name in fresh! ? fresh![change.name] : null),
    typed: change.to,
  }));
  const keep = await openReview({
    title: `${entityLabel} changed while you were editing`,
    note: `Someone saved version ${serverVersion ?? "a newer"} while you worked. Your typed values are kept below — review them, then save again to publish over the current version.`,
    rows,
    confirmLabel: "Keep my edits and save again",
    cancelLabel: "Discard my edits and reload",
  });
  if (!keep) {
    window.location.reload();
    return;
  }
  setFormBaseline(form, fresh);
  const version = versionInputOf(form);
  if (version && serverVersion !== null) version.value = String(serverVersion);
  announce(`Now comparing your edits against version ${serverVersion ?? "current"}. Check the summary, then save again.`);
}

function initEntityForms(): void {
  document.querySelectorAll<HTMLFormElement>("form[data-admin-form]").forEach((form) => {
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void handleEntitySubmit(form);
    });
  });
}

/* ---------- Product list filtering ---------- */

function initProductFilters(): void {
  const toolbar = document.querySelector<HTMLElement>("[data-product-filters]");
  if (!toolbar) return;
  const rows = Array.from(document.querySelectorAll<HTMLElement>("[data-product-row]"));
  const groups = Array.from(document.querySelectorAll<HTMLElement>("[data-product-group]"));
  const count = document.querySelector<HTMLElement>("[data-product-count]");
  const empty = document.querySelector<HTMLElement>("[data-products-empty]");
  const controls = {
    q: toolbar.querySelector<HTMLInputElement>('input[name="q"]'),
    category: toolbar.querySelector<HTMLSelectElement>('select[name="category"]'),
    grade: toolbar.querySelector<HTMLSelectElement>('select[name="grade"]'),
    size: toolbar.querySelector<HTMLSelectElement>('select[name="size"]'),
    status: toolbar.querySelector<HTMLSelectElement>('select[name="status"]'),
  };

  const apply = () => {
    try {
      const q = controls.q?.value.trim().toLowerCase() ?? "";
    let visible = 0;
    for (const row of rows) {
      const matchesQ = q === "" || (row.dataset.q ?? "").includes(q);
      const matchesCategory = !controls.category?.value || row.dataset.category === controls.category.value;
      const matchesGrade = !controls.grade?.value || row.dataset.grade === controls.grade.value;
      const sizeFilter = controls.size?.value ?? "";
      const matchesSize = (sizeFilter === "") || (sizeFilter === "none" ? (row.dataset.size ?? "") === "" : row.dataset.size === sizeFilter);
      const status = controls.status?.value ?? "all";
      const matchesStatus = status === "all"
        || (status === "hidden" ? row.dataset.effective === "inactive" : row.dataset.status === status);
      const show = matchesQ && matchesCategory && matchesGrade && matchesSize && matchesStatus;
      row.hidden = !show;
      if (show) visible += 1;
    }
    for (const group of groups) {
      const groupRows = rows.filter((row) => group.contains(row));
      const groupVisible = groupRows.filter((row) => !row.hidden).length;
      group.hidden = groupVisible === 0;
      const label = group.querySelector<HTMLElement>("[data-product-group-count]");
      if (label) label.textContent = `${groupVisible} of ${groupRows.length} products`;
    }
    if (count) count.textContent = `Showing ${visible} of ${rows.length} products.`;
    if (empty) empty.hidden = visible !== 0;
    } catch (error) {
      console.error("ADMIN APPLY FAILED", error);
      throw error;
    }
  };

  toolbar.addEventListener("submit", (event) => event.preventDefault());
  Object.values(controls).forEach((control) => control?.addEventListener("input", apply));
  toolbar.querySelector<HTMLButtonElement>("[data-filters-reset]")?.addEventListener("click", () => {
    try {
      Object.values(controls).forEach((control) => {
        if (control) control.value = control.name === "status" ? "all" : "";
      });
      apply();
    } catch (error) {
      console.error("ADMIN RESET FAILED", error);
      throw error;
    }
  });
  apply();
}

/* ---------- Colour pickers, option gating, dates, flash ---------- */

function initColourPickers(): void {
  document.querySelectorAll<HTMLFormElement>("form[data-admin-form]").forEach((form) => {
    const picker = form.querySelector<HTMLInputElement>('input[type="color"][data-hex-for]');
    const text = picker ? form.querySelector<HTMLInputElement>(`#${CSS.escape(picker.dataset.hexFor ?? "")}`) : null;
    if (!picker || !text) return;
    picker.addEventListener("input", () => {
      text.value = picker.value;
      text.dispatchEvent(new Event("input", { bubbles: true }));
    });
    text.addEventListener("input", () => {
      if (/^#[0-9a-f]{6}$/i.test(text.value.trim())) picker.value = text.value.trim().toLowerCase();
    });
  });
}

/** Grade options must match the product's category (rule 7). */
function initGradeGating(): void {
  document.querySelectorAll<HTMLFormElement>("form[data-admin-form]").forEach((form) => {
    const categorySelect = form.elements.namedItem("categoryId");
    const gradeSelect = form.elements.namedItem("gradeId");
    if (!(categorySelect instanceof HTMLSelectElement) || !(gradeSelect instanceof HTMLSelectElement)) return;
    const apply = () => {
      let validSelection = true;
      gradeSelect.querySelectorAll<HTMLElement>("option[data-category]").forEach((option) => {
        const disabled = (option as HTMLOptionElement).dataset.category !== categorySelect.value;
        (option as HTMLOptionElement).disabled = disabled;
        if (disabled && (option as HTMLOptionElement).selected) validSelection = false;
      });
      if (!validSelection) gradeSelect.value = "";
    };
    categorySelect.addEventListener("change", apply);
    apply();
  });
}

/** A category cannot be its own ancestor (rule 7). */
function initParentGating(): void {
  document.querySelectorAll<HTMLFormElement>("form[data-admin-form][data-entity-type='category']").forEach((form) => {
    const parentSelect = form.elements.namedItem("parentId");
    if (!(parentSelect instanceof HTMLSelectElement)) return;
    const selfId = form.dataset.entityId ?? "";
    const data = previewData();
    if (!data) return;
    const descendants = new Set<string>();
    const collect = (parentId: string) => {
      for (const category of data.categories) {
        if (category.parentId === parentId && !descendants.has(category.id)) {
          descendants.add(category.id);
          collect(category.id);
        }
      }
    };
    collect(selfId);
    parentSelect.querySelectorAll<HTMLOptionElement>("option[data-category-id]").forEach((option) => {
      const optionId = option.dataset.categoryId ?? "";
      option.disabled = optionId === selfId || descendants.has(optionId);
    });
  });
}

function initLocalDates(): void {
  document.querySelectorAll<HTMLTimeElement>("time[data-local-datetime]").forEach((node) => {
    const raw = node.getAttribute("datetime");
    if (!raw) return;
    const date = new Date(raw);
    if (Number.isNaN(date.getTime())) return;
    node.textContent = date.toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  });
}

function announce(message: string): void {
  const region = document.querySelector<HTMLElement>("[data-admin-flash]");
  if (!region) return;
  region.textContent = message;
  region.hidden = false;
}

function setFlash(message: string): void {
  try { sessionStorage.setItem(FLASH_KEY, message); } catch { /* storage unavailable */ }
}

function replayFlash(): void {
  try {
    const message = sessionStorage.getItem(FLASH_KEY);
    if (message) {
      sessionStorage.removeItem(FLASH_KEY);
      announce(message);
    }
  } catch { /* storage unavailable */ }
}

/* ---------- Boot ---------- */

function boot(): void {
  replayFlash();
  initAdminModal({
    confirmDiscard: (entityLabel) => openConfirm({
      title: `Discard changes to ${entityLabel}?`,
      note: "Your unsaved changes will be lost. The published item will not change.",
      items: [],
      confirmLabel: "Discard changes",
    }),
  });
  initEntityForms();
  initProductFilters();
  initColourPickers();
  initGradeGating();
  initParentGating();
  initLocalDates();
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot, { once: true });
  } else {
    boot();
  }
}

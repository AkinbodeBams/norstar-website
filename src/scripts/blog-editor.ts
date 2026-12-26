import { Editor, type ChainedCommands } from "@tiptap/core";
import { Image } from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import StarterKit from "@tiptap/starter-kit";
import { marked } from "marked";
import { MEDIA_URL, slugify } from "../server/dto/blog";

const form = document.querySelector<HTMLFormElement>("[data-blog-form]")!;
const state = form.querySelector<HTMLElement>("[data-state]")!;
const input = (name: string) => form.elements.namedItem(name) as HTMLInputElement;
let { id, version, status = "draft" } = form.dataset;
let dirty = false;
let changes = 0;
let saving = false;
let timer = 0;
let slugEdited = Boolean(input("slug").value);

const CaptionImage = Image.extend({
  addAttributes() {
    return { ...this.parent?.(), caption: { default: "", renderHTML: () => ({}) } };
  },
  renderHTML({ node, HTMLAttributes }) {
    return ["figure", ["img", HTMLAttributes], ["figcaption", node.attrs.caption]];
  },
  parseHTML() {
    return [{ tag: "img[src]" }, {
      tag: "figure",
      priority: 60,
      getAttrs: (el) => {
        const img = el.querySelector("img");
        return img ? { src: img.getAttribute("src"), alt: img.getAttribute("alt"), caption: el.querySelector("figcaption")?.textContent ?? "" } : false;
      },
    }];
  },
});

const editor = new Editor({
  element: form.querySelector<HTMLElement>("[data-editor]")!,
  extensions: [StarterKit.configure({ link: { openOnClick: false } }), TableKit, CaptionImage],
  content: JSON.parse(form.querySelector("[data-content]")!.textContent!) ?? "",
  onUpdate: () => touch(),
});

function touch() {
  dirty = true;
  changes++;
  state.textContent = "Unsaved changes";
  clearTimeout(timer);
  // Only drafts autosave: a published article changes when the admin says so.
  if (status === "draft") timer = window.setTimeout(() => {
    if (input("title").value.trim() && input("slug").value && input("author").value.trim()) void save("draft");
  }, 3000);
}

async function call(method: string, url: string, body?: unknown) {
  const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? "";
  const response = await fetch(url, {
    method,
    headers: { "Content-Type": "application/json", "X-Norstar-Csrf": token },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message ?? `Request failed (${response.status})`);
  return data;
}

async function save(next: string, manual = false) {
  if (saving) return;
  saving = true;
  clearTimeout(timer);
  const buttons = form.querySelectorAll<HTMLButtonElement>('button[type=submit]');
  buttons.forEach((b) => { b.disabled = true; b.setAttribute("aria-busy", "true"); });
  state.textContent = "Saving…";
  const sent = changes;
  const body = {
    ...Object.fromEntries(["title", "slug", "excerpt", "featuredImage", "featuredImageAlt", "category", "author", "seoTitle", "seoDescription"].map((n) => [n, input(n).value])),
    tags: input("tags").value.split(",").map((t) => t.trim()).filter(Boolean),
    content: editor.getJSON(),
    status: next,
    ...(id ? { version: Number(version) } : {}),
  };
  try {
    const post = await call(id ? "PATCH" : "POST", `/api/v1/admin/blog${id ? `/${id}` : ""}`, body);
    const reload = next !== status || (manual && !id);
    id = post.id;
    version = String(post.version);
    status = post.status;
    history.replaceState(null, "", `?id=${id}`);
    dirty = changes !== sent;
    state.textContent = dirty ? "Unsaved changes" : `Saved (${status})`;
    // Reload so the action buttons match the new status.
    if (reload && !dirty) location.reload();
  } catch (error) {
    state.textContent = `Not saved: ${(error as Error).message}`;
  } finally {
    saving = false;
    buttons.forEach((b) => { b.disabled = false; b.removeAttribute("aria-busy"); });
  }
  if (changes !== sent && status === "draft") touch();
}

form.addEventListener("input", (event) => {
  const target = event.target as HTMLInputElement;
  if (!target.name) return;
  if (target.name === "slug") slugEdited = true;
  if (target.name === "title" && !slugEdited) input("slug").value = slugify(target.value);
  touch();
});

form.addEventListener("submit", (event) => {
  event.preventDefault();
  void save((event.submitter as HTMLElement | null)?.dataset.save ?? status, true);
});

const commands: Record<string, (c: ChainedCommands) => ChainedCommands> = {
  H2: (c) => c.toggleHeading({ level: 2 }),
  H3: (c) => c.toggleHeading({ level: 3 }),
  Paragraph: (c) => c.setParagraph(),
  Bold: (c) => c.toggleBold(),
  Italic: (c) => c.toggleItalic(),
  Bullets: (c) => c.toggleBulletList(),
  Numbers: (c) => c.toggleOrderedList(),
  Quote: (c) => c.toggleBlockquote(),
  Table: (c) => c.insertTable({ rows: 3, cols: 3, withHeaderRow: true }),
  "Add row": (c) => c.addRowAfter(),
  "Add column": (c) => c.addColumnAfter(),
  "Delete table": (c) => c.deleteTable(),
  Undo: (c) => c.undo(),
  Link: (c) => {
    // window.prompt is enough for this first release.
    const href = window.prompt("Link URL (https://…). Leave empty to remove.")?.trim();
    return href ? c.setLink({ href }) : c.unsetLink();
  },
};

form.querySelector("[data-toolbar]")!.addEventListener("click", (event) => {
  const tool = (event.target as HTMLElement).dataset.tool;
  if (tool && editor.isEditable) commands[tool]?.(editor.chain().focus()).run();
});

const preview = form.querySelector<HTMLButtonElement>("[data-preview]")!;
preview.addEventListener("click", () => {
  const on = editor.isEditable;
  editor.setEditable(!on, false);
  preview.setAttribute("aria-pressed", String(on));
  preview.textContent = on ? "Back to editing" : "Preview";
  form.querySelector<HTMLElement>("[data-toolbar]")!.hidden = on;
  form.querySelector<HTMLElement>("[data-markdown-panel]")!.hidden = true;
});

form.querySelector("[data-delete]")?.addEventListener("click", async () => {
  if (!window.confirm("Delete this article permanently?")) return;
  clearTimeout(timer);
  try {
    await call("DELETE", `/api/v1/admin/blog/${id}`);
    dirty = false;
    location.assign("/admin/blog");
  } catch (error) {
    state.textContent = `Not deleted: ${(error as Error).message}`;
  }
});

window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});

async function upload(file: File): Promise<string> {
  const body = new FormData();
  body.set("file", file);
  const token = document.querySelector<HTMLMetaElement>('meta[name="csrf-token"]')?.content ?? "";
  state.textContent = `Uploading ${file.name}…`;
  const response = await fetch("/api/v1/admin/blog/media", { method: "POST", headers: { "X-Norstar-Csrf": token }, body });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error?.message ?? `Upload failed (${response.status})`);
  return data.url;
}

const pick = <T extends Element>(selector: string) => form.querySelector<T>(selector)!;
const files = pick<HTMLInputElement>("[data-image-files]");
pick("[data-add-image]").addEventListener("click", () => editor.isEditable && files.click());
files.addEventListener("change", async () => {
  try {
    for (const file of files.files ?? []) {
      const src = await upload(file);
      // Insert after the current selection so a second image never replaces the first.
      editor.chain().focus().insertContentAt(editor.state.selection.to, { type: "image", attrs: { src, alt: "" } }).run();
    }
  } catch (error) {
    state.textContent = (error as Error).message;
  }
  files.value = "";
});

const details = pick<HTMLElement>("[data-image-details]");
const alt = pick<HTMLInputElement>("[data-image-alt]");
const caption = pick<HTMLInputElement>("[data-image-caption]");
editor.on("selectionUpdate", () => {
  details.hidden = !editor.isActive("image");
  const attrs = editor.getAttributes("image");
  alt.value = attrs.alt ?? "";
  caption.value = attrs.caption ?? "";
});
for (const [field, key] of [[alt, "alt"], [caption, "caption"]] as const) {
  field.addEventListener("input", () => editor.commands.updateAttributes("image", { [key]: field.value }));
}

const preview_ = pick<HTMLImageElement>("[data-featured-preview]");
function setFeatured(url: string) {
  input("featuredImage").value = url;
  preview_.src = url;
  preview_.hidden = !url;
  touch();
}
const featured = pick<HTMLInputElement>("[data-featured-file]");
featured.addEventListener("change", async () => {
  const file = featured.files?.[0];
  if (!file) return;
  try {
    setFeatured(await upload(file));
  } catch (error) {
    state.textContent = (error as Error).message;
  }
  featured.value = "";
});
pick("[data-featured-remove]").addEventListener("click", () => setFeatured(""));

const panel = pick<HTMLElement>("[data-markdown-panel]");
const markdown = pick<HTMLTextAreaElement>("[data-markdown-text]");
pick("[data-markdown-open]").addEventListener("click", () => {
  if (!editor.isEditable) return;
  panel.hidden = false;
  markdown.focus();
});
pick("[data-markdown-cancel]").addEventListener("click", () => { panel.hidden = true; });
pick("[data-markdown-insert]").addEventListener("click", () => {
  if (!markdown.value.trim()) return;
  // DOMParser builds an inert document: nothing in the pasted text runs or loads.
  const doc = new DOMParser().parseFromString(marked.parse(markdown.value, { async: false }), "text/html");
  let skipped = 0;
  for (const img of doc.querySelectorAll("img")) {
    if (!img.getAttribute("src")?.startsWith(MEDIA_URL)) { img.remove(); skipped++; }
  }
  for (const a of doc.querySelectorAll("a")) {
    if (!/^(https?:\/\/|mailto:|\/(?!\/))/i.test(a.getAttribute("href") ?? "")) a.replaceWith(...a.childNodes);
  }
  // The article title is the page's only top-level heading.
  for (const h1 of doc.querySelectorAll("h1")) {
    const h2 = doc.createElement("h2");
    h2.append(...h1.childNodes);
    h1.replaceWith(h2);
  }
  editor.chain().focus().insertContent(doc.body.innerHTML).run();
  markdown.value = "";
  panel.hidden = true;
  if (skipped) state.textContent = `Added. ${skipped} outside image(s) left out: upload them with the Image button.`;
});

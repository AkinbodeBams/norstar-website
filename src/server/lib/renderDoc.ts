/** Renders stored editor JSON to HTML. Only known nodes are emitted and every value is escaped. */
interface Node {
  type?: string;
  text?: string;
  attrs?: Record<string, unknown>;
  marks?: Node[];
  content?: Node[];
}

const esc = (value: unknown) =>
  String(value ?? "").replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const TAGS: Record<string, string> = {
  paragraph: "p", bulletList: "ul", orderedList: "ol", listItem: "li", blockquote: "blockquote", tableRow: "tr",
};
const MARKS: Record<string, string> = { bold: "strong", italic: "em", strike: "s", underline: "u", code: "code" };

export function renderDoc(node: Node): string {
  if (node.type === "text") {
    return (node.marks ?? []).reduce((html, mark) => {
      const tag = MARKS[mark.type ?? ""];
      if (tag) return `<${tag}>${html}</${tag}>`;
      const href = String(mark.attrs?.href ?? "");
      return mark.type === "link" && /^(https?:\/\/|mailto:|\/(?!\/))/i.test(href)
        ? `<a href="${esc(href)}" rel="noopener">${html}</a>`
        : html;
    }, esc(node.text));
  }
  const inner = (node.content ?? []).map(renderDoc).join("");
  switch (node.type) {
    case "doc": return inner;
    case "heading": {
      const level = [2, 3, 4].includes(Number(node.attrs?.level)) ? Number(node.attrs?.level) : 2;
      return `<h${level}>${inner}</h${level}>`;
    }
    case "codeBlock": return `<pre><code>${inner}</code></pre>`;
    case "hardBreak": return "<br>";
    case "horizontalRule": return "<hr>";
    case "table": return `<div class="table-scroll"><table><tbody>${inner}</tbody></table></div>`;
    case "tableCell":
    case "tableHeader": {
      const tag = node.type === "tableHeader" ? "th" : "td";
      return `<${tag} colspan="${Number(node.attrs?.colspan) || 1}" rowspan="${Number(node.attrs?.rowspan) || 1}">${inner}</${tag}>`;
    }
    case "image": {
      const { src, alt, caption } = node.attrs ?? {};
      if (!String(src).startsWith("https://")) return "";
      return `<figure><img src="${esc(src)}" alt="${esc(alt)}" loading="lazy">${caption ? `<figcaption>${esc(caption)}</figcaption>` : ""}</figure>`;
    }
    default: {
      const tag = TAGS[node.type ?? ""];
      return tag ? `<${tag}>${inner}</${tag}>` : inner;
    }
  }
}

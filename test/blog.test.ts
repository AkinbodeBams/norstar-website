import { describe, expect, it } from "vitest";
import { blogInput, slugify } from "../src/server/dto/blog";

const post = {
  title: "Blocks", slug: "blocks", excerpt: "", category: "", tags: [], author: "Norstar",
  seoTitle: "", seoDescription: "", status: "draft", content: { type: "doc", content: [] },
};
const linked = (href: string) => ({
  type: "doc", content: [{ type: "text", text: "x", marks: [{ type: "link", attrs: { href } }] }],
});

describe("blog input", () => {
  it("makes URL slugs", () => expect(slugify("  Hollow Blocks: 9″ & More! ")).toBe("hollow-blocks-9-more"));
  it("accepts a draft with a safe link", () =>
    expect(blogInput.safeParse({ ...post, content: linked("https://norstarbf.com") }).success).toBe(true));
  it("rejects script and protocol-relative links", () => {
    for (const href of ["javascript:alert(1)", "//evil.test"]) {
      expect(blogInput.safeParse({ ...post, content: linked(href) }).success).toBe(false);
    }
  });
});

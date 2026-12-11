// Newsletter issue loader + minimal markdown renderer.
//
// Issues live in web/content/newsletter/*.md. Each file starts with a
// frontmatter block:
//
//   ---
//   title: Summer at Nick Lake
//   description: Meta description for search + social (150-160 chars).
//   date: 2026-07-01
//   excerpt: One or two sentences shown on the /newsletter Past Issues list.
//   heroImage: /images/newsletter/2026-07-hero.jpg   (optional)
//   heroAlt: Sunset over Nick Lake                    (optional)
//   ---
//
// The slug is the filename without .md (e.g. 2026-07-summer-at-nick-lake.md
// -> /newsletter/2026-07-summer-at-nick-lake). Keep slugs keyword-rich.
//
// Everything runs at BUILD time (generateStaticParams / sitemap), so fs is
// safe here — no runtime file reads on Netlify.
//
// The markdown renderer intentionally supports a small, predictable subset:
// ## h2, ### h3, paragraphs, **bold**, *italic*, [links](url),
// ![images](src "alt"), - bullet lists, 1. numbered lists, > blockquote,
// --- horizontal rule. That's all a newsletter issue needs; anything fancier
// belongs in a real component.

import fs from "node:fs";
import path from "node:path";

const CONTENT_DIR = path.join(process.cwd(), "content", "newsletter");

function parseFrontmatter(raw) {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!match) return { meta: {}, body: raw };
  const meta = {};
  for (const line of match[1].split(/\r?\n/)) {
    const idx = line.indexOf(":");
    if (idx === -1) continue;
    const key = line.slice(0, idx).trim();
    const value = line.slice(idx + 1).trim();
    if (key) meta[key] = value;
  }
  return { meta, body: raw.slice(match[0].length) };
}

function escapeHtml(text) {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// Inline markdown: images, links, bold, italic. Runs on already-escaped text.
function renderInline(text) {
  return text
    .replace(
      /!\[([^\]]*)\]\(([^)\s]+)\)/g,
      '<img src="$2" alt="$1" loading="lazy" />'
    )
    .replace(
      /\[([^\]]+)\]\(([^)\s]+)\)/g,
      '<a href="$2">$1</a>'
    )
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

export function markdownToHtml(markdown) {
  const blocks = markdown.replace(/\r\n/g, "\n").split(/\n{2,}/);
  const html = [];

  for (const rawBlock of blocks) {
    const block = rawBlock.trim();
    if (!block) continue;

    if (/^---+$/.test(block)) {
      html.push("<hr />");
      continue;
    }
    if (block.startsWith("### ")) {
      html.push(`<h3>${renderInline(escapeHtml(block.slice(4)))}</h3>`);
      continue;
    }
    if (block.startsWith("## ")) {
      html.push(`<h2>${renderInline(escapeHtml(block.slice(3)))}</h2>`);
      continue;
    }
    if (block.startsWith("> ")) {
      const quote = block
        .split("\n")
        .map((l) => l.replace(/^>\s?/, ""))
        .join(" ");
      html.push(`<blockquote><p>${renderInline(escapeHtml(quote))}</p></blockquote>`);
      continue;
    }
    if (/^[-*] /.test(block)) {
      const items = block
        .split("\n")
        .filter((l) => /^[-*] /.test(l.trim()))
        .map((l) => `<li>${renderInline(escapeHtml(l.trim().slice(2)))}</li>`)
        .join("");
      html.push(`<ul>${items}</ul>`);
      continue;
    }
    if (/^\d+\. /.test(block)) {
      const items = block
        .split("\n")
        .filter((l) => /^\d+\. /.test(l.trim()))
        .map((l) => `<li>${renderInline(escapeHtml(l.trim().replace(/^\d+\. /, "")))}</li>`)
        .join("");
      html.push(`<ol>${items}</ol>`);
      continue;
    }

    const paragraph = block.split("\n").join(" ");
    html.push(`<p>${renderInline(escapeHtml(paragraph))}</p>`);
  }

  return html.join("\n");
}

export function formatIssueDate(isoDate) {
  const [year, month, day] = isoDate.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.toLocaleDateString("en-US", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    day: "numeric"
  });
}

export function getAllIssues() {
  if (!fs.existsSync(CONTENT_DIR)) return [];
  return fs
    .readdirSync(CONTENT_DIR)
    .filter((file) => file.endsWith(".md"))
    .map((file) => {
      const raw = fs.readFileSync(path.join(CONTENT_DIR, file), "utf8");
      const { meta, body } = parseFrontmatter(raw);
      return {
        slug: file.replace(/\.md$/, ""),
        title: meta.title || "Untitled issue",
        description: meta.description || "",
        date: meta.date || "1970-01-01",
        excerpt: meta.excerpt || meta.description || "",
        heroImage: meta.heroImage || null,
        heroAlt: meta.heroAlt || meta.title || "",
        body
      };
    })
    .sort((a, b) => (a.date < b.date ? 1 : -1));
}

export function getIssueBySlug(slug) {
  return getAllIssues().find((issue) => issue.slug === slug) || null;
}

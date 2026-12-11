#!/usr/bin/env node
//
// Send a newsletter issue as a Resend broadcast.
//
// The SAME markdown file that builds the website archive page also builds the
// email, so the two can never drift. Write the issue once in
// web/content/newsletter/<slug>.md, push it (web page), run this (email).
//
// USAGE (run from the web/ directory)
//   node scripts/send-newsletter.mjs <slug> --html-only > preview.html
//   node scripts/send-newsletter.mjs <slug> --test you@example.com
//   node scripts/send-newsletter.mjs <slug> --draft
//   node scripts/send-newsletter.mjs <slug> --send
//
//   --html-only     Print the rendered email HTML and exit. Touches nothing.
//   --test <email>  Send a one-off preview to a single address. Does NOT create
//                   a broadcast and does NOT touch the list. Do this first.
//   --draft         Create the broadcast in Resend without sending.
//   --send          Create AND send to the whole newsletter segment.
//                   Requires typing SEND at the confirmation prompt.
//   --schedule <t>  With --send, schedule instead of sending now.
//                   Natural language ("in 1 hour") or ISO 8601.
//
// WHY --test DOESN'T USE THE BROADCAST API
// Resend's POST /broadcasts/:id/send has no recipient parameter — it always
// goes to the whole segment. There is no API-level "send test to one person".
// So --test renders the identical HTML and delivers it through the regular
// /emails endpoint instead. One difference to know: {{{RESEND_UNSUBSCRIBE_URL}}}
// only resolves inside real broadcasts, so in test mode it's swapped for the
// live unsubscribe page. Everything else is byte-identical to what the list gets.
//
// CREDENTIALS — read from the environment. Never hardcode, never commit.
//   RESEND_API_KEY     Resend > API keys > Create. Needs "Sending access".
//                      Use a SEPARATE key from the Netlify one so this one can
//                      be revoked on its own if your laptop is compromised.
//   RESEND_SEGMENT_ID  Resend > Audience > Segments > click the segment; it's
//                      the segmentId in the URL.
//   RESEND_TOPIC_ID    Optional. Scopes the broadcast to an unsubscribe topic
//                      so people can opt out of the newsletter specifically
//                      rather than all mail from you.
//
// Put them in web/.env.local (gitignored) as KEY=value lines, or export them
// in your shell. The script loads .env.local automatically.

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { getIssueBySlug, formatIssueDate } from "../lib/newsletter.js";

const API = "https://api.resend.com";
const FROM = "Schliesmann Estates <website@schliesmannestates.com>";
const SITE = "https://schliesmannestates.com";

// ---------- tiny .env.local loader (no dependency) ----------

function loadEnvLocal() {
  const file = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const idx = trimmed.indexOf("=");
    if (idx === -1) continue;
    const key = trimmed.slice(0, idx).trim();
    let value = trimmed.slice(idx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = value;
  }
}

// ---------- markdown -> email-safe HTML ----------
//
// Email clients need inline styles and table layout. This mirrors the visual
// language of web/content/newsletter/email-template.html.

const C = {
  forest: "#1E271D",
  olive: "#344432",
  sage: "#707D6C",
  cream: "#F3EFE6",
  gold: "#B59A5C",
  body: "#3d453c",
  footerText: "#9aa596"
};

const FONT_H = "'Poppins', Georgia, serif";
const FONT_B = "'Inter', Arial, sans-serif";

const esc = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// Inline markdown -> HTML, with absolute URLs and gold link styling.
function inline(text) {
  return text
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_m, label, href) => {
      const url = href.startsWith("/") ? `${SITE}${href}` : href;
      return `<a href="${url}" style="color:${C.gold}; text-decoration:underline;">${label}</a>`;
    })
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>");
}

function cell(inner, extra = "") {
  return `<tr><td style="background-color:#ffffff; padding:28px 40px 0;${extra}">${inner}</td></tr>`;
}

function renderBody(markdown) {
  const blocks = markdown.replace(/\r\n/g, "\n").trim().split(/\n{2,}/);
  const out = [];

  for (const raw of blocks) {
    const block = raw.trim();
    if (!block) continue;

    if (/^---+$/.test(block)) {
      out.push(
        cell(
          `<hr style="border:none; height:1px; background:#E8DFCE; margin:8px auto; width:120px;" />`
        )
      );
      continue;
    }
    if (block.startsWith("## ")) {
      out.push(
        cell(
          `<h2 style="margin:0 0 10px; font-family:${FONT_H}; font-weight:500; font-size:18px; color:${C.olive};">${inline(esc(block.slice(3)))}</h2>`
        )
      );
      continue;
    }
    if (block.startsWith("### ")) {
      out.push(
        cell(
          `<h3 style="margin:0 0 8px; font-family:${FONT_H}; font-weight:500; font-size:15px; color:${C.olive};">${inline(esc(block.slice(4)))}</h3>`
        )
      );
      continue;
    }
    if (/^[-*] /.test(block)) {
      const items = block
        .split("\n")
        .filter((l) => /^[-*] /.test(l.trim()))
        .map(
          (l) =>
            `<li style="margin-bottom:8px;">${inline(esc(l.trim().slice(2)))}</li>`
        )
        .join("");
      out.push(
        cell(
          `<ul style="margin:0; padding-left:20px; font-family:${FONT_B}; font-weight:300; font-size:15px; line-height:1.7; color:${C.body};">${items}</ul>`
        )
      );
      continue;
    }
    if (/^> /.test(block)) {
      const quote = block.split("\n").map((l) => l.replace(/^>\s?/, "")).join(" ");
      out.push(
        cell(
          `<p style="margin:0; padding-left:16px; border-left:3px solid ${C.gold}; font-family:${FONT_B}; font-weight:300; font-style:italic; font-size:15px; line-height:1.7; color:${C.sage};">${inline(esc(quote))}</p>`
        )
      );
      continue;
    }

    // Numbered list. The web renderer supports these, so the email must too.
    if (/^\d+\. /.test(block)) {
      const items = block
        .split("\n")
        .filter((l) => /^\d+\. /.test(l.trim()))
        .map(
          (l) =>
            `<li style="margin-bottom:8px;">${inline(esc(l.trim().replace(/^\d+\. /, "")))}</li>`
        )
        .join("");
      out.push(
        cell(
          `<ol style="margin:0; padding-left:22px; font-family:${FONT_B}; font-weight:300; font-size:15px; line-height:1.7; color:${C.body};">${items}</ol>`
        )
      );
      continue;
    }

    // Standalone image on its own line: ![alt](src). Same treatment as the hero.
    const image = block.match(/^!\[([^\]]*)\]\(([^)\s]+)\)$/);
    if (image) {
      const src = image[2].startsWith("/") ? `${SITE}${image[2]}` : image[2];
      out.push(
        cell(
          `<img src="${src}" alt="${esc(image[1])}" width="520" style="width:100%; height:auto; border-radius:10px; display:block;" />`
        )
      );
      continue;
    }

    const paragraph = block.split("\n").join(" ");
    out.push(
      cell(
        `<p style="margin:0; font-family:${FONT_B}; font-weight:300; font-size:15px; line-height:1.7; color:${C.body};">${inline(esc(paragraph))}</p>`
      )
    );
  }

  return out.join("");
}

function renderEmail(issue) {
  const webUrl = `${SITE}/newsletter/${issue.slug}`;
  const hero = issue.heroImage
    ? `<tr><td style="background-color:#ffffff; padding:26px 40px 0;"><img src="${issue.heroImage.startsWith("/") ? SITE + issue.heroImage : issue.heroImage}" alt="${esc(issue.heroAlt)}" width="520" style="width:100%; height:auto; border-radius:10px; display:block;" /></td></tr>`
    : "";

  return `<!DOCTYPE html><html lang="en" xmlns="http://www.w3.org/1999/xhtml"><head><meta charset="utf-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><meta http-equiv="X-UA-Compatible" content="IE=edge" /><title>${esc(issue.title)}</title></head><body style="margin:0; padding:0; background-color:${C.cream};"><div style="display:none; max-height:0; overflow:hidden; mso-hide:all;">${esc(issue.excerpt)}</div><table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${C.cream};"><tr><td align="center" style="padding:28px 16px;"><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width:600px; max-width:100%;"><tr><td align="center" style="background-color:${C.forest}; border-radius:12px 12px 0 0; padding:34px 40px 30px;"><p style="margin:0 0 8px; font-family:${FONT_B}; font-size:11px; letter-spacing:3px; text-transform:uppercase; color:${C.gold};">Inside the Estates</p><p style="margin:0; font-family:${FONT_H}; font-weight:500; font-size:24px; line-height:1.3; color:${C.cream};">Schliesmann Estates</p></td></tr><tr><td align="center" style="background-color:#ffffff; padding:38px 40px 6px;"><h1 style="margin:0 0 8px; font-family:${FONT_H}; font-weight:500; font-size:26px; line-height:1.25; color:${C.forest};">${esc(issue.title)}</h1><p style="margin:0; font-family:${FONT_B}; font-size:13px; letter-spacing:1px; color:${C.sage};">${formatIssueDate(issue.date)}</p></td></tr>${hero}${renderBody(issue.body)}<tr><td align="center" style="background-color:#ffffff; padding:36px 40px 40px;"><table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" style="background-color:${C.gold}; border-radius:6px;"><a href="${SITE}/select-season" style="display:inline-block; padding:14px 30px; font-family:${FONT_H}; font-weight:500; font-size:13px; letter-spacing:2px; text-transform:uppercase; color:#ffffff; text-decoration:none;">Book Your Stay</a></td></tr></table><p style="margin:18px 0 0; font-family:${FONT_B}; font-size:13px; color:${C.sage};"><a href="${webUrl}" style="color:${C.sage}; text-decoration:underline;">Read this issue on our website</a></p></td></tr><tr><td align="center" style="background-color:${C.forest}; border-radius:0 0 12px 12px; padding:28px 40px;"><p style="margin:0 0 6px; font-family:${FONT_H}; font-weight:500; font-size:14px; color:${C.cream};">Schliesmann Estates</p><p style="margin:0 0 14px; font-family:${FONT_B}; font-weight:300; font-size:12px; line-height:1.6; color:${C.footerText};">Nick Lake Lodge &middot; Birchwood, Wisconsin<br />Luxury family vacations, reimagined.</p><p style="margin:0; font-family:${FONT_B}; font-size:11px; color:${C.sage};">You're receiving this because you joined our list at <a href="${SITE}/newsletter" style="color:${C.sage}; text-decoration:underline;">schliesmannestates.com</a>. <a href="{{{RESEND_UNSUBSCRIBE_URL}}}" style="color:${C.sage}; text-decoration:underline;">Unsubscribe</a></p></td></tr></table></td></tr></table></body></html>`;
}

// ---------- Resend API ----------

async function resend(key, method, route, body) {
  const res = await fetch(`${API}${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${key.trim()}`,
      "Content-Type": "application/json"
    },
    ...(body ? { body: JSON.stringify(body) } : {})
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    json = { raw: text };
  }
  if (!res.ok) {
    throw new Error(`Resend ${method} ${route} -> ${res.status}: ${text.slice(0, 400)}`);
  }
  return json;
}

// ---------- main ----------

async function main() {
  loadEnvLocal();

  const argv = process.argv.slice(2);
  const slug = argv.find((a) => !a.startsWith("--"));
  const flag = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i === -1 ? null : argv[i + 1] ?? true;
  };
  const has = (name) => argv.includes(`--${name}`);

  if (!slug) {
    console.error(
      "Usage: node scripts/send-newsletter.mjs <slug> [--test you@example.com | --send | --html-only]"
    );
    process.exit(1);
  }

  const issue = getIssueBySlug(slug);
  if (!issue) {
    console.error(`No issue found for slug "${slug}" in content/newsletter/.`);
    console.error("Run this from the web/ directory.");
    process.exit(1);
  }

  const html = renderEmail(issue);

  if (has("html-only")) {
    process.stdout.write(html);
    return;
  }

  const key = process.env.RESEND_API_KEY;
  const segmentId = process.env.RESEND_SEGMENT_ID;
  if (!key || !segmentId) {
    console.error(
      "Missing RESEND_API_KEY or RESEND_SEGMENT_ID. Add them to web/.env.local or export them."
    );
    process.exit(1);
  }

  const testTo = flag("test");
  const doDraft = has("draft");
  const doSend = has("send");

  if (!testTo && !doDraft && !doSend) {
    console.error(
      "Nothing to do. Try --html-only, then --test <email>, then --send when happy."
    );
    process.exit(1);
  }

  // --test: single preview via the regular email endpoint. Never touches the list.
  if (testTo) {
    if (typeof testTo !== "string" || !testTo.includes("@")) {
      console.error("--test needs an email address, e.g. --test you@example.com");
      process.exit(1);
    }
    const testHtml = html.replace(
      /\{\{\{RESEND_UNSUBSCRIBE_URL\}\}\}/g,
      `${SITE}/newsletter`
    );
    await resend(key, "POST", "/emails", {
      from: FROM,
      to: [testTo],
      subject: `[TEST] ${issue.title}`,
      html: testHtml
    });
    console.log(`Test sent to ${testTo} (subject prefixed [TEST]).`);
    console.log("Check: rendering on mobile, every link, and the footer.");
    console.log(
      "Note: the unsubscribe link is a placeholder in tests. It resolves per-recipient in the real send."
    );
    if (!doDraft && !doSend) {
      console.log(`\nWhen it looks right: node scripts/send-newsletter.mjs ${slug} --send`);
      return;
    }
  }

  // --send needs explicit typed confirmation. --draft does not (nothing goes out).
  const schedule = flag("schedule");
  if (doSend) {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const answer = await rl.question(
      `\nSend "${issue.title}" to the ENTIRE newsletter segment${typeof schedule === "string" ? ` (${schedule})` : " right now"}?\nType SEND to confirm: `
    );
    rl.close();
    if (answer.trim() !== "SEND") {
      console.log("Aborted. Nothing was created or sent.");
      return;
    }
  }

  const broadcast = await resend(key, "POST", "/broadcasts", {
    segmentId,
    from: FROM,
    subject: issue.title,
    html,
    name: `${issue.date} ${issue.title}`,
    ...(process.env.RESEND_TOPIC_ID ? { topicId: process.env.RESEND_TOPIC_ID.trim() } : {}),
    ...(doSend ? { send: true } : {}),
    ...(doSend && typeof schedule === "string" ? { scheduledAt: schedule } : {})
  });

  console.log(`\nBroadcast ${broadcast.id}`);
  console.log(`  Subject:     ${issue.title}`);
  console.log(`  Web version: ${SITE}/newsletter/${issue.slug}`);
  if (doSend) {
    console.log(
      typeof schedule === "string"
        ? `  Status:      scheduled (${schedule})`
        : "  Status:      sending to the newsletter segment"
    );
  } else {
    console.log("  Status:      draft (not sent)");
  }
}

main().catch((err) => {
  console.error(`\nFailed: ${err.message}`);
  process.exit(1);
});

#!/usr/bin/env node
//
// One-time backfill: send the branded welcome email to the people already on
// the newsletter list, so everyone starts from the same place.
//
// This is NOT the newsletter. It sends the same message web/lib/welcome-email.js
// produces for every new signup, so nobody gets two different welcomes.
//
// USAGE (run from the web/ directory)
//   node scripts/send-welcome.mjs --list
//   node scripts/send-welcome.mjs --html-only > preview.html
//   node scripts/send-welcome.mjs --test owner1@example.com
//   node scripts/send-welcome.mjs --send
//   node scripts/send-welcome.mjs --send --only someone@example.org
//
//   --list          Print the segment and exit. Sends nothing.
//   --html-only     Print the rendered welcome HTML and exit. Sends nothing.
//   --test <email>  Send one copy to a single address. Does not touch the list.
//   --send          Send to every eligible contact on the segment. Requires
//                   typing SEND at the prompt.
//   --only <list>   With --send, restrict to a comma separated set of
//                   addresses that must already be on the segment.
//
// WHY THIS DOES NOT USE BROADCASTS
// POST /broadcasts/:id/send has no recipient parameter. It always mails the
// entire segment, and it would double up with the automated welcome for
// anyone who signs up between the deploy and this run. So this script sends
// one message per person through POST /emails, the same endpoint the signup
// route uses. It never calls /broadcasts. It cannot.
//
// SAFETY
//   - Refuses to run while a throwaway address (example.com and friends) is
//     on the segment. Delete it in Resend first; one hard bounce on a list
//     this size is a 12% bounce rate and that is what damages a young domain.
//   - Skips anyone already unsubscribed. Transactional sends do not honour
//     suppression the way broadcasts do, so this filter is explicit on purpose.
//   - Prints the exact recipient list and makes you type SEND.
//   - One send per second, well inside the 100/day transactional cap.
//
// CREDENTIALS come from web/.env.local. Never hardcode, never commit.
//   RESEND_API_KEY
//   RESEND_SEGMENT_ID
//   NEWSLETTER_UNSUBSCRIBE_SECRET   must match the value in Netlify, or the
//                                   unsubscribe links in the backfill will not
//                                   validate against the live site.

import fs from "node:fs";
import path from "node:path";
import readline from "node:readline/promises";
import { buildWelcomeEmail } from "../lib/welcome-email.js";

const API = "https://api.resend.com";
const FROM = "Schliesmann Estates <website@schliesmannestates.com>";
const SEND_DELAY_MS = 1000;

// Addresses that must never receive mail and must not sit on the list.
const THROWAWAY = /@(example\.(com|org|net)|test\.com|localhost)$/i;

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

async function resend(key, method, route, body) {
  const res = await fetch(`${API}${route}`, {
    method,
    headers: {
      Authorization: `Bearer ${key.trim()}`,
      "Content-Type": "application/json",
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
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

async function fetchSegmentContacts(key, segmentId) {
  const contacts = [];
  let after = null;
  for (let page = 0; page < 25; page += 1) {
    const query = new URLSearchParams({ segment_id: segmentId, limit: "100" });
    if (after) query.set("after", after);
    const res = await resend(key, "GET", `/contacts?${query.toString()}`);
    const batch = Array.isArray(res?.data) ? res.data : [];
    contacts.push(...batch);
    if (!res?.has_more || batch.length === 0) break;
    after = batch[batch.length - 1]?.id;
    if (!after) break;
  }
  return contacts;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  loadEnvLocal();

  const argv = process.argv.slice(2);
  const has = (name) => argv.includes(`--${name}`);
  const flag = (name) => {
    const i = argv.indexOf(`--${name}`);
    return i === -1 ? null : argv[i + 1] ?? true;
  };

  // --html-only needs no credentials and touches nothing.
  if (has("html-only")) {
    process.stdout.write(buildWelcomeEmail({ email: "preview@schliesmannestates.com" }).html);
    return;
  }

  const key = process.env.RESEND_API_KEY;
  const segmentId = process.env.RESEND_SEGMENT_ID;
  if (!key || !segmentId) {
    console.error("Missing RESEND_API_KEY or RESEND_SEGMENT_ID. Add them to web/.env.local.");
    process.exit(1);
  }
  if (!process.env.NEWSLETTER_UNSUBSCRIBE_SECRET) {
    console.error(
      "Missing NEWSLETTER_UNSUBSCRIBE_SECRET. Unsubscribe links would not validate\n" +
        "against the live site. Add it to web/.env.local, matching Netlify."
    );
    process.exit(1);
  }

  const testTo = flag("test");
  const doSend = has("send");
  const doList = has("list");

  if (!testTo && !doSend && !doList) {
    console.error("Nothing to do. Try --list, then --test <email>, then --send.");
    process.exit(1);
  }

  // --test never reads the list.
  if (testTo) {
    if (typeof testTo !== "string" || !testTo.includes("@")) {
      console.error("--test needs an email address, e.g. --test you@example.com");
      process.exit(1);
    }
    const mail = buildWelcomeEmail({ email: testTo });
    await resend(key, "POST", "/emails", {
      from: FROM,
      to: [testTo],
      reply_to: mail.replyTo,
      subject: `[TEST] ${mail.subject}`,
      text: mail.text,
      html: mail.html,
      headers: mail.headers,
    });
    console.log(`Test sent to ${testTo} (subject prefixed [TEST]).`);
    console.log("Check: the badge renders, every link, dark mode, and the unsubscribe link.");
    if (!doSend && !doList) return;
  }

  const contacts = await fetchSegmentContacts(key, segmentId);

  const throwaway = contacts.filter((c) => THROWAWAY.test(String(c.email || "")));
  const unsubscribed = contacts.filter(
    (c) => c.unsubscribed && !THROWAWAY.test(String(c.email || ""))
  );
  let eligible = contacts.filter(
    (c) => !c.unsubscribed && !THROWAWAY.test(String(c.email || ""))
  );

  const only = flag("only");
  if (typeof only === "string") {
    const wanted = only.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
    const known = new Set(eligible.map((c) => String(c.email).toLowerCase()));
    const missing = wanted.filter((w) => !known.has(w));
    if (missing.length) {
      console.error(`--only listed addresses that are not eligible on this segment:\n  ${missing.join("\n  ")}`);
      process.exit(1);
    }
    eligible = eligible.filter((c) => wanted.includes(String(c.email).toLowerCase()));
  }

  console.log(`\nSegment ${segmentId}`);
  console.log(`  ${contacts.length} contact${contacts.length === 1 ? "" : "s"} total`);
  console.log(`  ${eligible.length} eligible for the welcome`);
  if (unsubscribed.length) console.log(`  ${unsubscribed.length} skipped (unsubscribed)`);
  if (throwaway.length) console.log(`  ${throwaway.length} throwaway address(es) present`);
  console.log("");
  for (const c of eligible) console.log(`  send  ${c.email}`);
  for (const c of unsubscribed) console.log(`  skip  ${c.email}  (unsubscribed)`);
  for (const c of throwaway) console.log(`  STOP  ${c.email}  (throwaway, delete this in Resend)`);

  if (throwaway.length) {
    console.error(
      `\nRefusing to send. Delete ${throwaway.map((c) => c.email).join(", ")} in Resend first.` +
        "\nAudience > the contact > delete. One hard bounce on a list this size is a 12% bounce rate."
    );
    process.exit(1);
  }

  if (doList || !doSend) {
    console.log("\nList only. Nothing was sent.");
    return;
  }

  if (eligible.length === 0) {
    console.log("\nNobody to send to. Nothing was sent.");
    return;
  }

  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const answer = await rl.question(
    `\nSend the welcome email to the ${eligible.length} address${eligible.length === 1 ? "" : "es"} marked "send" above?\nType SEND to confirm: `
  );
  rl.close();
  if (answer.trim() !== "SEND") {
    console.log("Aborted. Nothing was sent.");
    return;
  }

  console.log("");
  let sent = 0;
  const failures = [];
  for (const contact of eligible) {
    const address = String(contact.email);
    try {
      const mail = buildWelcomeEmail({ email: address, firstName: contact.first_name });
      await resend(key, "POST", "/emails", {
        from: FROM,
        to: [address],
        reply_to: mail.replyTo,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        headers: mail.headers,
      });
      sent += 1;
      console.log(`  sent  ${address}`);
    } catch (err) {
      failures.push({ address, message: err.message });
      console.error(`  FAIL  ${address}  ${err.message}`);
    }
    await sleep(SEND_DELAY_MS);
  }

  console.log(`\nSent ${sent} of ${eligible.length}.`);
  if (failures.length) {
    console.log("Failed:");
    for (const f of failures) console.log(`  ${f.address}  ${f.message}`);
    console.log("\nRe-run just those with --send --only <comma,separated,addresses>.");
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(`\nFailed: ${err.message}`);
  process.exit(1);
});

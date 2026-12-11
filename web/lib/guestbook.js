// SE Guestbook writes from the website.
//
// The SE GUESTBOOK Google Sheet is the single record of every guest, lead and
// subscriber. This file is the only place the site writes these three tabs:
//
//   Website Leads           one row per form submission (logInquiry)
//   Newsletter Subscribers  one row per subscriber (upsertSubscriber)
//   Do Not Contact          the one suppression list (markUnsubscribed)
//
// Rules every function here follows:
//   - Never throws and never takes long. A sheet problem must not fail or stall
//     a visitor's form. Each call is retried once, capped by a timeout, and
//     resolves { ok: false, error } so the caller can say so in the team email,
//     which is the fallback record.
//   - Plain text only. Values are written RAW and a leading = + - or @ is
//     stripped, so nothing a visitor types can run as a formula.
//   - A missing tab is created with its header row the first time it is needed.
//   - Manual columns (Status, Last contact, Next follow-up, Owner notes) are
//     written once, on the new row, and never touched again.
//
// Env vars (Netlify > Project configuration > Environment variables):
//   GOOGLE_SERVICE_ACCOUNT_JSON : required; shared with the review form. The
//                                 workbook must be shared with its client_email
//                                 as Editor.
//   GUESTBOOK_SHEET_ID          : optional; defaults to the SE GUESTBOOK workbook.

import crypto from "node:crypto";
import { readRange, writeRow, appendRows, addTab, renameTab } from "@/lib/google-sheets";

const SHEET_ID = () =>
  (process.env.GUESTBOOK_SHEET_ID || "your-guestbook-sheet-id").trim();

// Every lead from the website lands in one tab, with the Source column saying
// how it came in (Contact Us, Waitlist: Fall 2027, Newsletter, Ice Fish & Feast...).
// The tab was called "Website Inquiries" with a "Form" column until Dec 2026;
// ensureTab renames the old one in place the first time this code runs.
const INQUIRIES_TAB = "Website Leads";
const INQUIRIES_OLD_TAB = "Website Inquiries";
const INQUIRIES_HEADER = [
  "Timestamp (Central)", "Source", "First name", "Last name", "Email", "Phone",
  "Arrival date", "Nights", "Adults", "Kids", "Weekend selected", "Message",
  "Marketing consent", "Page URL", "UTM source", "UTM medium", "UTM campaign",
  "Status", "Last contact", "Next follow-up", "Owner notes",
  "Timestamp (UTC)", "Submission ID"
];

const SUBSCRIBERS_TAB = "Newsletter Subscribers";
const SUBSCRIBERS_HEADER = ["Signed up", "First name", "Last name", "Email", "Unsubscribed", "Type", "Notes"];

const DNC_TAB = "Do Not Contact";
const DNC_HEADER = ["Email", "Date", "Source"];

const TIMEOUT_MS = 3000;
const TRIES = 2;

// ── text hygiene ─────────────────────────────────────────────────────────

// One line of plain text. Leading = + - @ (and whitespace) are stripped so a
// cell can never be read as a formula.
export function plainText(value, max = 500) {
  return String(value ?? "")
    .replace(/[\u0000-\u001f\u007f]+/g, " ")
    .replace(/^[\s=+\-@]+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

// Trims and capitalizes the first letter of each name part. A last name is
// never split or shortened: "van dyke" becomes "Van Dyke", not "Van".
// Mixed-case input ("McDonald", "DeShawn") keeps the visitor's own capitals.
export function properName(value, max = 60) {
  const cap = (part) => {
    if (!part) return part;
    const sameCase = part === part.toLowerCase() || part === part.toUpperCase();
    const rest = sameCase ? part.slice(1).toLowerCase() : part.slice(1);
    return part.charAt(0).toUpperCase() + rest;
  };
  return plainText(value, max)
    .split(" ")
    .map((word) => word.split(/([-'’])/).map(cap).join(""))
    .join(" ");
}

export function normalizeEmail(value) {
  return plainText(value, 160).toLowerCase();
}

// ── time ─────────────────────────────────────────────────────────────────

function centralParts(date) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Chicago",
    year: "numeric", month: "2-digit", day: "2-digit",
    hour: "2-digit", minute: "2-digit", hourCycle: "h23"
  }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type)?.value || "";
  return { date: `${get("year")}-${get("month")}-${get("day")}`, time: `${get("hour")}:${get("minute")}` };
}

// ── plumbing ─────────────────────────────────────────────────────────────

function columnLetter(n) {
  let out = "";
  for (let i = n; i > 0; i = Math.floor((i - 1) / 26)) out = String.fromCharCode(65 + ((i - 1) % 26)) + out;
  return out;
}

function withTimeout(promise, ms) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`Guestbook write timed out after ${ms} ms`)), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// Runs a sheet job at most TRIES times. Never throws.
async function attempt(label, job) {
  let lastError = "";
  for (let i = 0; i < TRIES; i++) {
    try {
      const result = await withTimeout(job(), TIMEOUT_MS);
      return { ok: true, ...(result || {}) };
    } catch (err) {
      lastError = String(err?.message || err).slice(0, 200);
    }
  }
  console.error(`guestbook: ${label} failed`, lastError);
  return { ok: false, error: lastError };
}

// Tabs already checked by this server instance (saves a read per submission).
const readyTabs = new Set();

async function ensureTab(tab, header) {
  const id = SHEET_ID();
  const key = `${id}:${tab}`;
  if (readyTabs.has(key)) return;
  const cells = `A1:${columnLetter(header.length)}1`;
  let first;
  try {
    first = await readRange(id, tab, cells);
  } catch (err) {
    // Sheets answers 400 "Unable to parse range" when the tab is not there.
    if (!/unable to parse range|not found/i.test(err?.message || "")) throw err;
    if (tab === INQUIRIES_TAB && (await renameTab(id, INQUIRIES_OLD_TAB, INQUIRIES_TAB))) {
      // Old tab carried over with its rows.
      first = await readRange(id, tab, cells);
    } else {
      await addTab(id, tab);
      first = [];
    }
  }
  // The carried-over tab still says "Form" in B1. Checked on every cold start,
  // so a rename that timed out halfway finishes on the next submission.
  if (tab === INQUIRIES_TAB && String((first[0] || [])[1] || "").trim() === "Form") {
    await writeRow(id, tab, "B1:B1", ["Source"]);
  }
  const hasHeader = (first[0] || []).some((cell) => String(cell || "").trim());
  if (!hasHeader) await writeRow(id, tab, cells, header);
  readyTabs.add(key);
}

// ── Website Leads ────────────────────────────────────────────────────

/**
 * Appends one row for a form submission. `entry`:
 *   form, first, last, email, phone, arrival, nights, adults, kids, weekend,
 *   message, consent (boolean), page, utmSource, utmMedium, utmCampaign,
 *   submissionId (from the browser, so a retry cannot add a second row).
 */
export async function logInquiry(entry = {}) {
  const now = new Date();
  const central = centralParts(now);
  const submissionId = plainText(entry.submissionId, 80).replace(/[^A-Za-z0-9_-]/g, "") || crypto.randomUUID();
  const num = (v) => (v === "" || v === null || v === undefined ? "" : String(v).replace(/[^0-9]/g, "").slice(0, 3));

  const row = [
    `${central.date} ${central.time}`,
    plainText(entry.form, 60),
    properName(entry.first),
    properName(entry.last),
    normalizeEmail(entry.email),
    plainText(entry.phone, 40),
    plainText(entry.arrival, 30),
    num(entry.nights),
    num(entry.adults),
    num(entry.kids),
    plainText(entry.weekend, 100),
    plainText(entry.message, 1500),
    entry.consent ? "YES" : "no",
    plainText(entry.page, 200),
    plainText(entry.utmSource, 80),
    plainText(entry.utmMedium, 80),
    plainText(entry.utmCampaign, 80),
    "New",
    "",
    "",
    "",
    now.toISOString(),
    submissionId
  ];
  const lastCol = columnLetter(INQUIRIES_HEADER.length);

  return attempt("inquiry", async () => {
    const id = SHEET_ID();
    await ensureTab(INQUIRIES_TAB, INQUIRIES_HEADER);
    const seen = await readRange(id, INQUIRIES_TAB, `${lastCol}2:${lastCol}`);
    if (seen.some((r) => r[0] === submissionId)) return { duplicate: true };
    await appendRows(id, INQUIRIES_TAB, `A:${lastCol}`, [row]);
    return {};
  });
}

// One line for the team notification email: the fallback record says whether
// the row made it into the sheet.
export function guestbookLine(result) {
  return result?.ok
    ? "Guestbook: logged in Website Leads."
    : "Guestbook: NOT logged. Add this one to Website Leads by hand." +
        (result?.error ? ` (${result.error})` : "");
}

// ── Newsletter Subscribers ───────────────────────────────────────────────

async function findRow(tab, emailColumnIndex, email, lastColumn) {
  const rows = await readRange(SHEET_ID(), tab, `A2:${lastColumn}`);
  const index = rows.findIndex((r) => normalizeEmail(r[emailColumnIndex]) === email);
  return { rowNumber: index === -1 ? 0 : index + 2, row: index === -1 ? null : rows[index] };
}

/**
 * Adds a newsletter signup, or updates the name on the row that is already
 * there. A returning subscriber is switched back to Unsubscribed "No".
 */
export async function upsertSubscriber({ first, last, email, type = "Organic signup" } = {}) {
  const address = normalizeEmail(email);
  const firstName = properName(first);
  const lastName = properName(last);
  if (!address) return { ok: false, error: "No email" };

  return attempt("subscriber", async () => {
    const id = SHEET_ID();
    await ensureTab(SUBSCRIBERS_TAB, SUBSCRIBERS_HEADER);
    const { rowNumber, row } = await findRow(SUBSCRIBERS_TAB, 3, address, "G");
    if (rowNumber) {
      if (firstName || lastName) {
        await writeRow(id, SUBSCRIBERS_TAB, `B${rowNumber}:C${rowNumber}`, [
          firstName || row[1] || "",
          lastName || row[2] || ""
        ]);
      }
      if (/^yes$/i.test(String(row[4] || "").trim())) {
        await writeRow(id, SUBSCRIBERS_TAB, `E${rowNumber}:E${rowNumber}`, ["No"]);
      }
      return { updated: true };
    }
    await appendRows(id, SUBSCRIBERS_TAB, "A:G", [
      [centralParts(new Date()).date, firstName, lastName, address, "No", plainText(type, 40), ""]
    ]);
    return { added: true };
  });
}

// ── Do Not Contact ───────────────────────────────────────────────────────

/**
 * Marks the subscriber row Unsubscribed "Yes" (when there is one) and adds
 * the address to Do Not Contact, once.
 */
export async function markUnsubscribed(email, source = "Newsletter unsubscribe link") {
  const address = normalizeEmail(email);
  if (!address) return { ok: false, error: "No email" };

  return attempt("unsubscribe", async () => {
    const id = SHEET_ID();
    await ensureTab(SUBSCRIBERS_TAB, SUBSCRIBERS_HEADER);
    const { rowNumber } = await findRow(SUBSCRIBERS_TAB, 3, address, "G");
    if (rowNumber) await writeRow(id, SUBSCRIBERS_TAB, `E${rowNumber}:E${rowNumber}`, ["Yes"]);

    await ensureTab(DNC_TAB, DNC_HEADER);
    const listed = await findRow(DNC_TAB, 0, address, "C");
    if (!listed.rowNumber) {
      await appendRows(id, DNC_TAB, "A:C", [[address, centralParts(new Date()).date, plainText(source, 80)]]);
    }
    return {};
  });
}

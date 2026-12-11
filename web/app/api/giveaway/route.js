// Fall Colors Giveaway entry backend.
//
// On submit: verifies Cloudflare Turnstile, dedupes on email against the
// GIVEAWAY ENTRIES Google Sheet (one entry per email, repeats accepted
// silently), appends the entry row (timestamp, IP, utm source), and adds the
// contact to the Resend newsletter segment. Entrants who tick the 2027 box are
// also pushed to the real Summer 2027 waitlist (Firestore, via the booking
// service). The Sheet is the official entry pool for the winner draw; CSV
// export is File > Download in Google Sheets.
//
// Env vars (Netlify > Project configuration > Environment variables):
//   GOOGLE_SERVICE_ACCOUNT_JSON — required; full service-account key JSON.
//                                 Share the entries sheet with the service
//                                 account's client_email (Editor).
//   GIVEAWAY_SHEET_ID           — required; the spreadsheet ID from the URL.
//                                 Tab must be named "Entries" (auto-headers
//                                 are written on first entry).
//   TURNSTILE_SECRET_KEY        — Turnstile server secret. When set, every
//                                 entry must carry a valid token. (The site
//                                 key is NEXT_PUBLIC_TURNSTILE_SITE_KEY.)
//   RESEND_API_KEY              — shared with the newsletter/contact forms.
//   RESEND_SEGMENT_ID           — newsletter segment (consent line on the
//                                 form discloses the newsletter signup).
//
// Entries close Wednesday, August 19, 2026 at 11:59 PM Central (CDT, UTC-5).

import crypto from "node:crypto";

const ENTRIES_CLOSE_MS = Date.UTC(2026, 7, 20, 5, 0, 0);
const SHEET_TAB = "Entries";
// Column F used to be an unused "Group size" field; it now carries the
// Instagram handle, which is the only key that links a form row to the
// follow / tag / story steps that happen on Instagram. Columns J and K are
// the story-share bonus: J is what the entrant claimed, K is left blank for
// Adam to mark YES after confirming the story mention in the SE DM inbox.
// At draw time an entry is worth 6 tickets when K says YES, otherwise 1.
const HEADER_ROW = [
  "Timestamp (Central)",
  "Name",
  "Email",
  "Phone",
  "2027 waitlist",
  "Instagram handle",
  "UTM source",
  "IP",
  "Timestamp (UTC)",
  "Story share claim",
  "Story verified (YES = 6 entries)"
];
const SHEET_RANGE = `${SHEET_TAB}!A:K`;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const IG_HANDLE_RE = /^[a-z0-9._]{1,30}$/;

// Accepts "@name", "name", or a pasted profile URL. Returns "" when invalid.
function normalizeIgHandle(raw) {
  let value = String(raw || "").trim();
  const fromUrl = value.match(/instagram\.com\/([^/?#\s]+)/i);
  if (fromUrl) value = fromUrl[1];
  value = value.replace(/^@+/, "").trim().toLowerCase();
  if (!IG_HANDLE_RE.test(value)) return "";
  return `@${value}`;
}

// ---------------------------------------------------------------------------
// Google Sheets via service-account JWT (no SDK dependency).

let cachedToken = null; // { token, expiresAtMs }

function b64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

async function getSheetsAccessToken() {
  if (cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.token;
  }

  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON not configured");
  const sa = JSON.parse(raw);
  const privateKey = (sa.private_key || "").replace(/\\n/g, "\n");

  const nowSec = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600
    })
  );
  const unsigned = `${header}.${claims}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsigned)
    .sign(privateKey)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`
    })
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Google token exchange failed: ${res.status} ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  cachedToken = {
    token: data.access_token,
    expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000
  };
  return cachedToken.token;
}

async function sheetsFetch(path, options = {}) {
  const sheetId = process.env.GIVEAWAY_SHEET_ID;
  if (!sheetId) throw new Error("GIVEAWAY_SHEET_ID not configured");
  const token = await getSheetsAccessToken();
  const res = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/${path}`,
    {
      ...options,
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
        ...(options.headers || {})
      }
    }
  );
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Sheets API ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res.json();
}

// One read gives us both the dedupe set and the current header, so adding the
// Instagram columns costs no extra API call.
async function getSheetState() {
  const range = encodeURIComponent(SHEET_RANGE);
  const data = await sheetsFetch(`values/${range}`);
  const rows = data.values || [];
  const header = rows[0] || [];
  return {
    isEmpty: rows.length === 0,
    headerCurrent: HEADER_ROW.every((label, i) => (header[i] || "") === label),
    emails: new Set(
      rows
        .slice(1)
        .map((r) => (r[2] || "").trim().toLowerCase())
        .filter((v) => v && v !== "email")
    )
  };
}

// Self-heals the header when columns change, so an existing sheet picks up the
// new labels on the next entry instead of needing a manual edit.
async function writeHeaderRow() {
  const range = encodeURIComponent(`${SHEET_TAB}!A1:K1`);
  await sheetsFetch(`values/${range}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [HEADER_ROW] })
  });
}

async function appendRows(rows) {
  const range = encodeURIComponent(SHEET_RANGE);
  await sheetsFetch(
    `values/${range}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: rows }) }
  );
}

// ---------------------------------------------------------------------------
// Cloudflare Turnstile server-side verification.

async function verifyTurnstile(token, ip) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  if (!secret) {
    // Not configured yet (dev / preview). The form is unprotected only until
    // the key lands in Netlify env; log so it's visible.
    console.warn("giveaway: TURNSTILE_SECRET_KEY not set, skipping verification");
    return true;
  }
  if (!token) return false;
  try {
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        secret,
        response: token,
        ...(ip ? { remoteip: ip } : {})
      })
    });
    const data = await res.json().catch(() => ({}));
    return !!data.success;
  } catch (err) {
    console.error("giveaway: Turnstile verify error", err?.message);
    return false;
  }
}

// ---------------------------------------------------------------------------
// Resend: add the entrant to the newsletter segment (disclosed on the form).

async function addToResend(name, email) {
  const key = process.env.RESEND_API_KEY;
  const segmentId = process.env.RESEND_SEGMENT_ID || process.env.RESEND_AUDIENCE_ID;
  if (!key || !segmentId) {
    console.error("giveaway: RESEND_API_KEY or RESEND_SEGMENT_ID not configured");
    return;
  }
  const parts = name.split(/\s+/).filter(Boolean);
  const firstName = parts[0] || "";
  const lastName = parts.slice(1).join(" ");
  try {
    const res = await fetch("https://api.resend.com/contacts", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key.trim()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        email,
        first_name: firstName,
        last_name: lastName,
        unsubscribed: false,
        segments: [{ id: segmentId.trim() }]
      })
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      if (!/already exists|already registered|contact.*exist/i.test(detail)) {
        console.error("giveaway: Resend error", res.status, detail.slice(0, 300));
      }
    }
  } catch (err) {
    // The Sheet row is the official entry; a Resend hiccup must not fail it.
    console.error("giveaway: Resend add error", err?.message);
  }
}

// ---------------------------------------------------------------------------
// Summer 2027 waitlist. Posts to the booking service's existing public
// endpoint, which stores the signup in Firestore and sends the guest their
// "You're on the list" confirmation. Server-to-server, so this hits Cloud Run
// directly rather than the /api/booking rewrite (that rewrite exists for the
// browser). The giveaway sheet keeps its own flag in column E for campaign
// metrics; this call is what puts them on the real list.
//
// Heads up: the booking service emails support@ on every waitlist signup and
// does not dedupe, so a busy giveaway means a busy inbox.

const BOOKING_API_ORIGIN =
  process.env.BOOKING_API_ORIGIN ||
  "https://se-booking-api-000000000000.us-central1.run.app";

async function addToWaitlist(name, email) {
  try {
    const res = await fetch(`${BOOKING_API_ORIGIN}/public/waitlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name,
        email,
        season: "summer-2027",
        notes: "Joined via the Fall Colors Giveaway entry form."
      })
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("giveaway: waitlist error", res.status, detail.slice(0, 300));
    }
  } catch (err) {
    // The Sheet row is the official entry; a waitlist hiccup must not fail it.
    console.error("giveaway: waitlist add error", err?.message);
  }
}

// ---------------------------------------------------------------------------

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  // Honeypot filled => almost certainly a bot. Pretend success.
  if (body.company) return Response.json({ ok: true });

  if (Date.now() > ENTRIES_CLOSE_MS) {
    return Response.json({ error: "Entries are closed", closed: true }, { status: 410 });
  }

  const name = (body.name || "").trim().slice(0, 120);
  const email = (body.email || "").trim().toLowerCase().slice(0, 200);
  const phone = (body.phone || "").trim().slice(0, 40);
  const waitlist2027 = body.waitlist2027 === true;
  const igHandle = normalizeIgHandle(body.igHandle);
  const storyShare = body.storyShare === true;
  const utmSource = (body.utmSource || "").trim().slice(0, 200);

  if (!name) {
    return Response.json({ error: "Name is required" }, { status: 400 });
  }
  if (!EMAIL_RE.test(email)) {
    return Response.json({ error: "A valid email is required" }, { status: 400 });
  }
  if (!igHandle) {
    return Response.json(
      { error: "A valid Instagram handle is required" },
      { status: 400 }
    );
  }

  const ip =
    request.headers.get("x-nf-client-connection-ip") ||
    (request.headers.get("x-forwarded-for") || "").split(",")[0].trim() ||
    "";

  const human = await verifyTurnstile(body.turnstileToken, ip);
  if (!human) {
    return Response.json(
      { error: "Verification failed. Please try again." },
      { status: 403 }
    );
  }

  try {
    const { isEmpty, headerCurrent, emails } = await getSheetState();

    // One entry per email: silently accept repeats without a second row.
    if (emails.has(email)) {
      return Response.json({ ok: true });
    }

    const now = new Date();
    const central = now.toLocaleString("en-US", {
      timeZone: "America/Chicago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false
    });
    const row = [
      central,
      name,
      email,
      phone,
      waitlist2027 ? "YES" : "no",
      igHandle,
      utmSource,
      ip,
      now.toISOString(),
      storyShare ? "CLAIMED" : "no",
      "" // Story verified — filled in by hand after checking the DM inbox.
    ];

    if (isEmpty) {
      await appendRows([HEADER_ROW, row]);
    } else {
      if (!headerCurrent) {
        // Non-fatal: a header that fails to update must not lose the entry.
        await writeHeaderRow().catch((err) =>
          console.error("giveaway: header update failed", err?.message)
        );
      }
      await appendRows([row]);
    }
    await addToResend(name, email);
    if (waitlist2027) await addToWaitlist(name, email);

    return Response.json({ ok: true });
  } catch (err) {
    console.error("giveaway: entry store failed", err?.message);
    return Response.json(
      { error: "We couldn't record your entry. Please try again." },
      { status: 502 }
    );
  }
}

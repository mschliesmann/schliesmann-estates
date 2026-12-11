// One-click unsubscribe for newsletter mail sent through Resend's
// transactional endpoint.
//
// WHY THIS ROUTE EXISTS
// {{{RESEND_UNSUBSCRIBE_URL}}} only resolves inside a real broadcast. The
// welcome email goes out per-recipient through POST /emails, so there is no
// merge tag to lean on, so web/lib/welcome-email.js builds its own signed
// unsubscribe URL and links it in the footer. This route is the other half.
//
// The welcome email deliberately ships WITHOUT List-Unsubscribe headers: it is
// a transactional confirmation, those headers are the strongest bulk-marketing
// signal Gmail reads, and they are only required of senders above 5,000
// messages a day. The visible footer link satisfies CAN-SPAM. The POST path
// below stays in place for any future mail that does carry the headers.
//
//   GET   a person clicked Unsubscribe in the footer  -> confirmation page
//   POST  Gmail or Apple Mail one-click               -> 200, no body needed
//
// Both paths set unsubscribed: true on the Resend contact, which is the same
// state the hosted broadcast unsubscribe page produces. Broadcasts honour it
// automatically; the backfill script filters on it explicitly.
//
// Env vars (Netlify > Project configuration > Environment variables):
//   RESEND_API_KEY                  — required, shared with the signup route
//   NEWSLETTER_UNSUBSCRIBE_SECRET   — required in production; signs the link
//                                     so one link cannot unsubscribe someone
//                                     else's address

import { normalizeEmail, isValidUnsubscribeToken } from "@/lib/newsletter-unsubscribe";
import { markUnsubscribed } from "@/lib/guestbook";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_STYLE =
  "margin:0;padding:0;background:#1E271D;font-family:'Inter',Arial,sans-serif;font-weight:300;color:#F3EFE6";
const CARD_STYLE =
  "max-width:520px;margin:0 auto;padding:56px 32px;text-align:center;line-height:1.75";

function page({ heading, message, status = 200 }) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>${heading}</title>
</head>
<body style="${PAGE_STYLE}">
  <div style="${CARD_STYLE}">
    <p style="margin:0 0 10px;font-family:'Poppins',Arial,sans-serif;font-weight:500;font-size:12px;letter-spacing:0.16em;text-transform:uppercase;color:#B59A5C">Schliesmann Estates</p>
    <h1 style="margin:0 0 14px;font-family:'Poppins',Arial,sans-serif;font-weight:500;font-size:24px;color:#F3EFE6">${heading}</h1>
    <p style="margin:0 0 28px;font-size:15px;color:#C7CBBF">${message}</p>
    <a href="https://schliesmannestates.com" style="display:inline-block;padding:13px 30px;background:#B59A5C;border-radius:6px;color:#1E271D;text-decoration:none;font-family:'Poppins',Arial,sans-serif;font-weight:500;font-size:13px;letter-spacing:0.06em;text-transform:uppercase">Back to the site</a>
  </div>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8" },
  });
}

// Resend identifies a contact by id OR by email address in the path.
async function unsubscribeContact(email) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("newsletter unsubscribe: RESEND_API_KEY not configured");
    return { ok: false, reason: "not-configured" };
  }

  const res = await fetch(
    `https://api.resend.com/contacts/${encodeURIComponent(email)}`,
    {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${key.trim()}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ unsubscribed: true }),
    }
  );

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    // A contact we have no record of is not an error worth showing a human.
    // They asked to stop hearing from us and they will not hear from us.
    if (res.status === 404) return { ok: true, missing: true };
    console.error("newsletter unsubscribe: Resend error", res.status, detail.slice(0, 300));
    return { ok: false, reason: "resend-error" };
  }

  return { ok: true };
}

async function handle(request) {
  const url = new URL(request.url);
  const email = normalizeEmail(url.searchParams.get("email"));
  const token = url.searchParams.get("t") || "";

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return { status: 400, heading: "That link looks incomplete", message: "We could not tell which address to remove. Reply to any of our emails and we will take care of it." };
  }

  if (!process.env.NEWSLETTER_UNSUBSCRIBE_SECRET) {
    console.error(
      "newsletter unsubscribe: NEWSLETTER_UNSUBSCRIBE_SECRET is not set, links are unsigned"
    );
  }

  if (!isValidUnsubscribeToken(email, token)) {
    return { status: 400, heading: "That link is not valid", message: "It may have been edited or copied incorrectly. Reply to any of our emails and we will remove you." };
  }

  const result = await unsubscribeContact(email);

  // Guestbook: flag the subscriber row and add the address to Do Not Contact,
  // the one suppression list. Runs even when Resend had a problem, so the
  // request to stop is on record either way. Never throws.
  await markUnsubscribed(email, "Newsletter unsubscribe link");

  if (!result.ok) {
    return { status: 502, heading: "Something went wrong", message: "We could not process that just now. Reply to this email or text 715-600-2447 and we will remove you by hand." };
  }

  return { status: 200, heading: "You're unsubscribed", message: `${email} is off Inside the Estates. No hard feelings. The door at Nick Lake Lodge is always open.` };
}

export async function GET(request) {
  const result = await handle(request);
  return page(result);
}

// Gmail and Apple Mail one-click. They want a 200 and nothing else.
export async function POST(request) {
  const result = await handle(request);
  return new Response(null, { status: result.status === 200 ? 200 : result.status });
}

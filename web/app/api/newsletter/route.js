// Newsletter signup backend: adds the email as a Resend contact, attaches it
// to the newsletter segment, then emails a confirmation to the subscriber and
// a notification to the team. Every signup is also written to the SE Guestbook
// sheet, Newsletter Subscribers tab (lib/guestbook.js): a new row, or the name
// updated on the row already there. The sheet write never fails the signup.
// Env vars (Netlify > Project configuration > Environment variables):
//   RESEND_API_KEY     — required (shared with the contact form)
//   RESEND_SEGMENT_ID  — required; the segment to add contacts to
//                        (Resend > Audience > Segments > your segment;
//                        the segmentId in the segment's URL)
//   NEWSLETTER_FROM_EMAIL   — optional; defaults to the verified website@ sender
//   NEWSLETTER_TEAM_EMAILS  — optional comma list; defaults to the SE team
//   NEWSLETTER_UNSUBSCRIBE_SECRET — required; signs the unsubscribe link in
//                        the welcome email (see lib/newsletter-unsubscribe.js)
//
// The welcome email itself lives in web/lib/welcome-email.js so the signup
// route and the one-time backfill script (scripts/send-welcome.mjs) send a
// byte-identical message. It is email only and never published to the site.
//
// Uses Resend's current contacts API: POST https://api.resend.com/contacts
// with a `segments` array. (The older /audiences/{id}/contacts route is
// retired now that Resend organizes contacts by segment.)

import { buildWelcomeEmail } from "@/lib/welcome-email";
import { upsertSubscriber, logInquiry, properName } from "@/lib/guestbook";

const FROM =
  process.env.NEWSLETTER_FROM_EMAIL ||
  "Schliesmann Estates <website@schliesmannestates.com>";
// The welcome goes out from support@, like the waitlist and booking emails.
// From website@ it was landing in Gmail's Promotions tab (Dec 2026 test);
// the waitlist email from support@ landed in the main inbox.
const WELCOME_FROM =
  process.env.WELCOME_FROM_EMAIL ||
  "Schliesmann Estates <support@schliesmannestates.com>";
const TEAM = (process.env.NEWSLETTER_TEAM_EMAILS || "support@schliesmannestates.com")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

// Best effort: a failed email must never fail the subscriber's signup.
async function sendResendEmail(key, payload) {
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${key.trim()}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("newsletter: email send failed", res.status, detail.slice(0, 300));
    }
  } catch (err) {
    console.error("newsletter: email send error", err?.message);
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const email = (body.email || "").trim();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "A valid email is required" }, { status: 400 });
  }

  // The form asks for a first name (required there). The route stays
  // lenient so a page loaded before a deploy still signs people up; without a
  // name the welcome greets with "Hi there."
  const firstName = properName(body.firstName || body.first_name);
  const lastName = properName(body.lastName || body.last_name);

  const key = process.env.RESEND_API_KEY;
  const segmentId = process.env.RESEND_SEGMENT_ID || process.env.RESEND_AUDIENCE_ID;
  if (!key || !segmentId) {
    console.error("newsletter: RESEND_API_KEY or RESEND_SEGMENT_ID not configured");
    return Response.json({ error: "Signup not configured" }, { status: 503 });
  }

  const res = await fetch("https://api.resend.com/contacts", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key.trim()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      email,
      ...(firstName ? { first_name: firstName } : {}),
      ...(lastName ? { last_name: lastName } : {}),
      unsubscribed: false,
      segments: [{ id: segmentId.trim() }]
    })
  });

  // A repeat signup (contact already exists) is fine — treat as success so
  // returning visitors don't see an error, and skip the welcome/notification.
  let alreadyExists = false;
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    if (/already exists|already registered|contact.*exist/i.test(detail)) {
      alreadyExists = true;
    } else {
      console.error("newsletter: Resend error", res.status, detail.slice(0, 500));
      return Response.json({ error: "Failed to subscribe" }, { status: 502 });
    }
  }

  // Guestbook: the sheet is the record of who is on the list.
  const logged = await upsertSubscriber({ first: firstName, last: lastName, email });

  // Resend now accepts a repeat signup without saying "already exists", so the
  // Guestbook is the reliable check: an email that already has a row there is a
  // returning subscriber and gets no second welcome and no second lead row.
  const returning = alreadyExists || !!logged.updated;

  if (!returning) {
    // A new subscriber is a lead too, so it also gets a row in Website Leads.
    // Newsletter Subscribers above stays the one-row-per-email unsubscribe record.
    await logInquiry({
      form: "Newsletter",
      first: firstName,
      last: lastName,
      email,
      consent: true,
      page: body.page
    });

    // Branded welcome. Same builder the backfill script uses, so the people
    // already on the list and everyone who signs up from here get the exact
    // same email.
    const welcome = buildWelcomeEmail({ email, firstName });
    await sendResendEmail(key, {
      from: WELCOME_FROM,
      to: [email],
      reply_to: welcome.replyTo,
      subject: welcome.subject,
      text: welcome.text,
      html: welcome.html,
      headers: welcome.headers
    });

    // Team notification.
    await sendResendEmail(key, {
      from: FROM,
      to: TEAM,
      reply_to: email,
      subject: "New newsletter signup",
      text:
        `New newsletter subscriber: ${[firstName, lastName].filter(Boolean).join(" ") || "(no name)"} <${email}>\n\n` +
        (logged.ok
          ? "Guestbook: logged in Newsletter Subscribers."
          : `Guestbook: NOT logged. Add this one to Newsletter Subscribers by hand. (${logged.error || "unknown"})`)
    });
  }

  return Response.json({ ok: true, ...(alreadyExists ? { already: true } : {}) });
}

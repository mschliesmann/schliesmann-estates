// Waitlist signup. One call from the form does everything:
//
//   1. Saves the signup in the booking service (the system of record), which
//      also emails the team. If that fails, the guest sees an error.
//   2. Adds a row to the SE Guestbook, Website Leads tab (lib/guestbook.js).
//   3. Sends the guest the branded waitlist email (lib/waitlist-email.js).
//
// Steps 2 and 3 never fail the signup. If the Guestbook row does not land,
// the team gets a second email saying so, so a lead is never lost quietly.
// (Before this route the browser made the Guestbook call on its own after
// the signup, and a dropped call left no trace.)
//
// The booking service is told not to send its own plain confirmation
// (guest_email: false) because this route sends the branded one.
//
// Env vars: RESEND_API_KEY, GOOGLE_SERVICE_ACCOUNT_JSON (shared with the
// other forms), BOOKING_API_ORIGIN (optional).

import { logInquiry, properName } from "@/lib/guestbook";
import { buildWaitlistEmail } from "@/lib/waitlist-email";

const BOOKING_API_ORIGIN =
  process.env.BOOKING_API_ORIGIN ||
  "https://se-booking-api-000000000000.us-central1.run.app";

const GUEST_FROM = process.env.WAITLIST_FROM_EMAIL || "Schliesmann Estates <support@schliesmannestates.com>";
const ALERT_FROM = "Schliesmann Estates Alerts <website@schliesmannestates.com>";
const TEAM = "support@schliesmannestates.com";

const SEASONS = {
  "fall-2027": "Fall 2027",
  "summer-2027": "Summer 2027",
  fall: "Fall 2026",
  winter: "Winter"
};

const clean = (v, max = 300) => String(v ?? "").trim().slice(0, max);

async function sendResendEmail(payload) {
  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("waitlist: RESEND_API_KEY not configured");
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${key.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify(payload)
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      console.error("waitlist: email send failed", res.status, detail.slice(0, 300));
      return false;
    }
    return true;
  } catch (err) {
    console.error("waitlist: email send error", err?.message);
    return false;
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ ok: false, error: "Invalid request" }, { status: 400 });
  }

  // Honeypot filled => almost certainly a bot. Pretend success.
  if (clean(body.company)) return Response.json({ ok: true });

  const email = clean(body.email, 160).toLowerCase();
  const name = properName(body.name, 120);
  if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ ok: false, error: "Please enter your name and a valid email." }, { status: 400 });
  }

  const interest = clean(body.interest, 60);
  const isChef = interest === "chef-dinner";
  const season = isChef ? "" : clean(body.season, 30);
  const dates = clean(body.dates, 200);
  const groupSize = clean(body.groupSize, 50);
  const notes = clean(body.notes, 1000);
  const label = isChef ? "Private Chef Dinner" : SEASONS[season] || "";
  if (!label) {
    return Response.json({ ok: false, error: "Please choose a season." }, { status: 400 });
  }

  // 1. System of record.
  let saved;
  try {
    const res = await fetch(`${BOOKING_API_ORIGIN}/public/waitlist`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, email, season, interest: isChef ? interest : "", dates, groupSize, notes, guest_email: false })
    });
    saved = await res.json().catch(() => ({}));
    if (!res.ok || !saved.ok) {
      return Response.json({ ok: false, error: saved.error || "Something went wrong." }, { status: res.ok ? 502 : res.status });
    }
  } catch (err) {
    console.error("waitlist: booking service unreachable", err?.message);
    return Response.json({ ok: false, error: "Something went wrong." }, { status: 502 });
  }

  // 2. Guestbook row.
  const space = name.indexOf(" ");
  const first = space === -1 ? name : name.slice(0, space);
  const last = space === -1 ? "" : name.slice(space + 1);
  const logged = await logInquiry({
    form: `Waitlist: ${isChef ? "Private Chef" : label}`,
    first,
    last,
    email,
    message: [
      dates ? `Rough dates: ${dates}` : "",
      groupSize ? `Group: ${groupSize}` : "",
      notes ? `Notes: ${notes}` : ""
    ].filter(Boolean).join(". "),
    consent: false,
    page: body.page,
    utmSource: body.utmSource,
    utmMedium: body.utmMedium,
    utmCampaign: body.utmCampaign,
    submissionId: body.submissionId
  });

  // 3. Branded confirmation to the guest.
  const mail = buildWaitlistEmail({ firstName: first, label, isChef, dates, groupSize });
  const guestSent = await sendResendEmail({
    from: GUEST_FROM,
    to: [email],
    reply_to: mail.replyTo,
    subject: mail.subject,
    text: mail.text,
    html: mail.html
  });

  // Anything that did not land gets flagged to the team right away.
  if (!logged.ok || !guestSent) {
    await sendResendEmail({
      from: ALERT_FROM,
      to: [TEAM],
      reply_to: email,
      subject: `Waitlist follow-up needed: ${label} (${name})`,
      text: [
        `${name} <${email}> joined the ${label} waitlist. The signup is saved, but:`,
        "",
        logged.ok ? "" : `Guestbook: NOT logged. Add this one to Website Leads by hand. (${logged.error || "unknown"})`,
        guestSent ? "" : "Guest email: NOT sent. Reply to them yourself so they know they are on the list.",
        "",
        dates ? `Rough dates: ${dates}` : "",
        groupSize ? `Group: ${groupSize}` : "",
        notes ? `Notes: ${notes}` : ""
      ].filter((line, i, all) => line || (i > 0 && all[i - 1])).join("\n")
    });
  }

  return Response.json({ ok: true, logged: !!logged.ok });
}

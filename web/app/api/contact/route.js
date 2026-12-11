// Contact form backend: emails submissions via Resend and writes each one to
// the SE Guestbook sheet, Website Leads tab (lib/guestbook.js). The sheet
// write can never fail the request: the email is the fallback record and says
// whether the row was logged.
// Env vars (set in Netlify > Project configuration > Environment variables):
//   RESEND_API_KEY      — required for sending (form returns 503 without it)
//   CONTACT_TO_EMAIL    — defaults to support@schliesmannestates.com
//   CONTACT_FROM_EMAIL  — defaults to website@ on the Resend-verified domain

import { logInquiry, guestbookLine, properName } from "@/lib/guestbook";

const TO = process.env.CONTACT_TO_EMAIL || "support@schliesmannestates.com";
const FROM =
  process.env.CONTACT_FROM_EMAIL ||
  "Schliesmann Estates Website <website@schliesmannestates.com>";

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  const { phone = "", email = "", message = "", company = "" } = body;
  const fname = properName(body.fname);
  const lname = properName(body.lname);
  const consent = body.consent === "yes";

  // Honeypot filled => almost certainly a bot. Pretend success.
  if (company) return Response.json({ ok: true });

  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "A valid email is required" }, { status: 400 });
  }
  if (!message.trim() || !phone.trim()) {
    return Response.json({ error: "Phone and message are required" }, { status: 400 });
  }

  if (!process.env.RESEND_API_KEY) {
    console.error("contact: RESEND_API_KEY not configured");
    return Response.json({ error: "Email sending not configured" }, { status: 503 });
  }

  const logged = await logInquiry({
    form: "Contact Us",
    first: fname,
    last: lname,
    email,
    phone,
    message,
    consent,
    page: body.page,
    utmSource: body.utmSource,
    utmMedium: body.utmMedium,
    utmCampaign: body.utmCampaign,
    submissionId: body.submissionId
  });

  const name = [fname, lname].filter(Boolean).join(" ") || "Website visitor";
  const text = [
    `Name:  ${name}`,
    `Phone: ${phone}`,
    `Email: ${email}`,
    `Offers opt-in: ${consent ? "YES" : "no"}`,
    "",
    message,
    "",
    guestbookLine(logged)
  ].join("\n");

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: FROM,
      to: [TO],
      reply_to: email,
      subject: `New website message from ${name}`,
      text
    })
  });

  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("contact: Resend error", res.status, detail.slice(0, 500));
    return Response.json({ error: "Failed to send" }, { status: 502 });
  }

  return Response.json({ ok: true });
}

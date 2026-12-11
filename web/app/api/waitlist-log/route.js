// Guestbook copy of a waitlist signup. KEPT ONLY FOR PAGES LOADED BEFORE THE
// DEC 2026 DEPLOY: the form now posts to /api/waitlist, which saves, logs and
// emails in one call. A browser still holding the old form calls this route
// after the booking service, exactly as before. Safe to delete once no old
// page can still be open.
//
// The waitlist form (components/WaitlistForm.jsx) posts to the booking
// service first, which stores the signup and emails the team. That is the
// system of record and is not touched here. After it succeeds, the form sends
// the same fields to this route, which adds one row to the SE Guestbook
// sheet, Website Leads tab (lib/guestbook.js), so waitlist leads sit with
// every other lead. No email is sent from here: the booking service already
// sent one.

import { logInquiry, properName } from "@/lib/guestbook";

const SEASONS = {
  "fall-2027": "Fall 2027",
  "summer-2027": "Summer 2027",
  fall: "Fall 2026",
  winter: "Winter"
};

const clean = (v, max = 300) => String(v ?? "").trim().slice(0, max);

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  // Honeypot filled => almost certainly a bot. Pretend success.
  if (body.company) return Response.json({ ok: true });

  const email = clean(body.email, 160);
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return Response.json({ error: "A valid email is required" }, { status: 400 });
  }

  // One name box on the form. First word is the first name; everything after
  // it stays together as the last name ("Van Dyke" is never cut down).
  const name = properName(body.name, 120);
  const space = name.indexOf(" ");
  const first = space === -1 ? name : name.slice(0, space);
  const last = space === -1 ? "" : name.slice(space + 1);

  const interest = clean(body.interest, 60);
  const what =
    interest === "chef-dinner"
      ? "Private Chef"
      : SEASONS[clean(body.season, 30)] || clean(body.season, 30) || "General";

  const logged = await logInquiry({
    form: `Waitlist: ${what}`,
    first,
    last,
    email,
    message: [
      clean(body.dates) ? `Rough dates: ${clean(body.dates)}` : "",
      clean(body.groupSize) ? `Group: ${clean(body.groupSize)}` : "",
      clean(body.notes, 1000) ? `Notes: ${clean(body.notes, 1000)}` : ""
    ].filter(Boolean).join(". "),
    consent: false,
    page: body.page,
    utmSource: body.utmSource,
    utmMedium: body.utmMedium,
    utmCampaign: body.utmCampaign
  });

  return Response.json({ ok: true, logged: !!logged.ok });
}

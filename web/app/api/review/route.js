// Guest review form backend (direct bookers).
//
// WHY THIS EXISTS
// Airbnb, Vrbo and Booking.com only accept reviews from guests who booked
// through them, so a direct booker has nowhere to leave one. /review is our
// own form. Nothing here publishes anything: a submission becomes (1) an
// email to support@ laid out ready to paste, and (2) a Pending row in the
// "Guest Reviews" tab of the SE Guestbook workbook. Adam reviews the row,
// marks it Approved, then adds it to Elfsight by hand under the
// "Schliesmann Estates Direct" custom source. Elfsight has no API or import,
// so that last step stays manual on purpose.
//
// The photo travels as an email attachment only. The sheet just records
// whether one was included; download it from the email when posting.
//
// Env vars (Netlify > Project configuration > Environment variables):
//   RESEND_API_KEY              — shared with the contact form
//   GOOGLE_SERVICE_ACCOUNT_JSON — shared with the giveaway route
//   GUEST_REVIEWS_SHEET_ID      — optional; defaults to GIVEAWAY_SHEET_ID
//                                 (the giveaway Entries tab lives in the same
//                                 SE Guestbook workbook)
//   GUEST_REVIEWS_TAB           — optional; defaults to "Guest Reviews"
//   GUEST_REVIEWS_GUEST_TAB     — optional; defaults to "Past Guests". Read
//                                 only, to attach the reservation # by email.
//   REVIEW_TO_EMAIL             — optional; defaults to support@
//   REVIEW_FROM_EMAIL           — optional; defaults to website@ sender

import { appendRows, readRange, writeRow } from "@/lib/google-sheets";

const TO = process.env.REVIEW_TO_EMAIL || "support@schliesmannestates.com";
const FROM =
  process.env.REVIEW_FROM_EMAIL ||
  "Schliesmann Estates Website <website@schliesmannestates.com>";

const SHEET_TAB = process.env.GUEST_REVIEWS_TAB || "Guest Reviews";
const GUEST_TAB = process.env.GUEST_REVIEWS_GUEST_TAB || "Past Guests";
const HEADER_ROW = [
  "Timestamp (Central)",
  "First name",
  "Last name",
  "Email",
  "Stay month",
  "Rating",
  "Review",
  "Photo attached",
  "Status",
  "Reservation #",
  "Posted to Elfsight",
  "Notes"
];
const SHEET_COLS = "A:L";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const REVIEW_MIN = 20;
const REVIEW_MAX = 2500;
// The browser resizes to 1600px JPEG before upload, so a real photo is well
// under 1 MB. This cap only guards against someone bypassing the form.
const PHOTO_MAX_BYTES = 4 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);

function sheetId() {
  return process.env.GUEST_REVIEWS_SHEET_ID || process.env.GIVEAWAY_SHEET_ID || "";
}

function centralTimestamp(date) {
  return new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false
  }).format(date);
}

function clean(value, max) {
  return String(value ?? "").replace(/\s+/g, " ").trim().slice(0, max);
}

function stars(rating) {
  return "★".repeat(rating) + "☆".repeat(5 - rating);
}

// Best effort: look the guest up in the Past Guests tab by email so the row
// carries their Hostaway reservation #. A miss or an API error leaves it
// blank; it must never block the submission.
async function findReservation(email) {
  try {
    const rows = await readRange(sheetId(), GUEST_TAB, "A:L");
    if (!rows.length) return "";
    const header = rows[0].map((h) => String(h || "").trim().toLowerCase());
    const emailCol = header.findIndex((h) => h === "e-mail" || h === "email");
    const resCol = header.findIndex((h) => h.startsWith("reservation"));
    if (emailCol === -1 || resCol === -1) return "";
    const target = email.toLowerCase();
    const hit = rows.slice(1).find((r) => String(r[emailCol] || "").trim().toLowerCase() === target);
    return hit ? String(hit[resCol] || "").trim() : "";
  } catch (err) {
    console.error("review: reservation lookup skipped", err?.message);
    return "";
  }
}

async function appendReviewRow(row) {
  const id = sheetId();
  const existing = await readRange(id, SHEET_TAB, "A1:L1");
  const header = existing[0] || [];
  const headerCurrent = HEADER_ROW.every((label, i) => (header[i] || "") === label);
  if (!headerCurrent) await writeRow(id, SHEET_TAB, "A1:L1", HEADER_ROW);
  await appendRows(id, SHEET_TAB, SHEET_COLS, [row]);
}

async function sendReviewEmail({ name, email, stayMonth, rating, review, photo, reservation }) {
  const lines = [
    `Name:        ${name}`,
    `Rating:      ${rating} of 5  ${stars(rating)}`,
    `Stay:        ${stayMonth || "(not given)"}`,
    `Email:       ${email}`,
    `Reservation: ${reservation || "(no match in Past Guests)"}`,
    `Photo:       ${photo ? "attached" : "none"}`,
    "",
    "REVIEW (copy from here)",
    "----------------------------------------",
    review,
    "----------------------------------------",
    "",
    "Next: check the Guest Reviews tab in the SE Guestbook, mark the row",
    "Approved, then add it to Elfsight under Schliesmann Estates Direct."
  ];

  const payload = {
    from: FROM,
    to: [TO],
    reply_to: email,
    subject: `New guest review: ${name}, ${rating} star${rating === 1 ? "" : "s"}`,
    text: lines.join("\n")
  };
  if (photo) {
    payload.attachments = [{ filename: photo.filename, content: photo.base64 }];
  }

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${process.env.RESEND_API_KEY.trim()}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Resend ${res.status}: ${detail.slice(0, 300)}`);
  }
}

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  // Honeypot filled => almost certainly a bot. Pretend success.
  if (body.company) return Response.json({ ok: true });

  const firstName = clean(body.firstName, 60);
  const lastName = clean(body.lastName, 60);
  const email = clean(body.email, 120);
  const stayMonth = clean(body.stayMonth, 40);
  const rating = Number.parseInt(body.rating, 10);
  const review = String(body.review ?? "").trim().slice(0, REVIEW_MAX);

  if (!firstName) return Response.json({ error: "First name is required" }, { status: 400 });
  if (!EMAIL_RE.test(email)) return Response.json({ error: "A valid email is required" }, { status: 400 });
  if (!(rating >= 1 && rating <= 5)) return Response.json({ error: "Pick a star rating" }, { status: 400 });
  if (review.length < REVIEW_MIN) {
    return Response.json({ error: "Tell us a little more about your stay" }, { status: 400 });
  }

  let photo = null;
  if (body.photo && body.photo.base64) {
    const type = String(body.photo.type || "");
    const base64 = String(body.photo.base64).replace(/^data:[^,]*,/, "");
    const bytes = Math.floor((base64.length * 3) / 4);
    if (!PHOTO_TYPES.has(type) || bytes > PHOTO_MAX_BYTES) {
      return Response.json({ error: "Photo must be a JPG, PNG or WebP under 4 MB" }, { status: 400 });
    }
    const ext = type === "image/png" ? "png" : type === "image/webp" ? "webp" : "jpg";
    const slug = `${firstName}-${lastName}`.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    photo = { filename: `review-${slug || "guest"}.${ext}`, base64 };
  }

  if (!process.env.RESEND_API_KEY) {
    console.error("review: RESEND_API_KEY not configured");
    return Response.json({ error: "Reviews not configured" }, { status: 503 });
  }

  const name = [firstName, lastName].filter(Boolean).join(" ");
  const reservation = sheetId() ? await findReservation(email) : "";

  // Two independent writes. The email is what Adam sees first; the sheet row
  // is the record. Either one succeeding is a successful submission for the
  // guest; both failing is a real error.
  const [emailResult, sheetResult] = await Promise.allSettled([
    sendReviewEmail({ name, email, stayMonth, rating, review, photo, reservation }),
    sheetId()
      ? appendReviewRow([
          centralTimestamp(new Date()),
          firstName,
          lastName,
          email,
          stayMonth,
          rating,
          review,
          photo ? "Yes (in email)" : "No",
          "Pending",
          reservation,
          "",
          ""
        ])
      : Promise.reject(new Error("GUEST_REVIEWS_SHEET_ID / GIVEAWAY_SHEET_ID not configured"))
  ]);

  if (emailResult.status === "rejected") console.error("review: email failed", emailResult.reason?.message);
  if (sheetResult.status === "rejected") console.error("review: sheet append failed", sheetResult.reason?.message);

  if (emailResult.status === "rejected" && sheetResult.status === "rejected") {
    return Response.json({ error: "Failed to send" }, { status: 502 });
  }
  return Response.json({ ok: true });
}

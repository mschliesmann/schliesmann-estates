// Runs the real buildGuestConfirmationView from index.js (the glue between a
// booking record and guest-email.js) against sample bookings, then builds the
// email, the itinerary page and the calendar file from it.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import { buildTrip } from "./trip.js";
import { buildConfirmationEmail, buildItineraryPdfHtml, buildTripCalendar, buildStayPlan, buildNudgeEmail } from "./guest-email.js";

const src = readFileSync(new URL("./index.js", import.meta.url), "utf8");
function extract(name) {
  const start = src.indexOf(`\nfunction ${name}(`);
  if (start === -1) throw new Error(`function ${name} not found`);
  const end = src.indexOf("\n}\n", start);
  return src.slice(start + 1, end + 3);
}
const NAMES = [
  "numberOrZero", "formatUsdFromCents", "escapeAlertHtml", "normalizeBookingSeason",
  "parseHostawayCheckInHourMinute", "formatHourMinuteLabel", "formatHostawayCheckInTime", "normalizeTimeValue",
  "getBookingAddOnHaystacks", "getBookingStayTimes", "getCentralTodayIso", "buildGuestConfirmationView",
];
const preamble = `
const BOOKING_TIME_ZONE = "America/Chicago";
const CHECK_IN_HOUR_LOCAL = 15, CHECK_IN_MINUTE_LOCAL = 0;
const DEFAULT_CHECK_IN_TIME = "15:00", EARLY_CHECK_IN_TIME = "11:00", DEFAULT_CHECK_OUT_TIME = "11:00", LATE_CHECK_OUT_TIME = "15:00";
function getCustomerName(c){ return [c?.firstName, c?.lastName].filter(Boolean).join(" "); }
function getPaymentMethodLabel(){ return "Payment (Visa ending in 4242)"; }
function isInstallmentPlanBooking(b){ return Boolean(b?.pricing?.paymentPlanId); }
function buildPaymentScheduleLines(){ return ["Payment 2 of 3: $2,140.00 on Mar 8, 2027", "Payment 3 of 3: $2,140.00 on May 7, 2027"]; }
function getBookingAddOnNames(b){ return (b?.addOns || []).map((a) => a.title || a); }
function getSeasonLabel(s){ return s === "winter" ? "Winter" : "Summer 2027"; }
`;
const view = new Function(`${preamble}\n${NAMES.map(extract).join("\n")}\nreturn buildGuestConfirmationView;`)();
const HUB = "https://schliesmannestates.com/finalize?ref=TESTRES04&token=abc123";

const base = {
  bookingReference: "TESTRES04", season: "winter", checkIn: "2027-01-14", checkOut: "2027-01-18", nights: 4,
  guests: 13, adults: 10, children: 3, pets: 0, addOns: [], customer: { firstName: "Sarah", lastName: "Mitchell" },
  paymentOption: "pay_in_full", pricing: { dueNowCents: 881980, remainingCents: 0 },
};

test("Fish & Feast booking with a paid-in-full early check-in perk", () => {
  const trip = buildTrip({ fishFeastStay: { extraAdultPlates: 2, extraKidPlates: 3, utv: { riders: 6, days: 3, label: "(1) 6-Seater" } }, notes: "EARLY CHECK-IN 11 AM INCLUDED (paid in full). Chef dinner night: Saturday, Jan 16. Photo session day: Sunday, Jan 17", adults: 10, children: 3, checkIn: base.checkIn, checkOut: base.checkOut });
  const v = view({ ...base, trip }, HUB);
  assert.deepEqual(v.times, { checkIn: "11:00 AM", checkOut: "11:00 AM", early: true, late: false });
  assert.equal(v.itineraryPdfUrl, "https://schliesmannestates.com/api/booking/public/itinerary-pdf?ref=TESTRES04&token=abc123");
  assert.equal(v.calendarUrl, "https://schliesmannestates.com/api/booking/public/trip-calendar?ref=TESTRES04&token=abc123");
  assert.match(v.today, /^\d{4}-\d{2}-\d{2}$/);
  const mail = buildConfirmationEmail(v);
  assert.ok(mail.html.includes("You&#39;re booked, Sarah.") || mail.html.includes("You're booked, Sarah."));
  assert.ok(mail.html.includes("$8,819.80"));
  assert.ok(mail.html.includes("11:00 AM, early check-in"));
  assert.ok(!/undefined|NaN|Invalid Date|—/.test(mail.html + mail.text));
  assert.equal(buildStayPlan(v).days.length, 6);
  assert.ok(buildItineraryPdfHtml(v).includes("MLK Day"));
  assert.ok(buildTripCalendar(v).includes("20270116T163000"));
});

test("payment plan booking shows the schedule; an older booking with no trip still builds", () => {
  const v = view({ ...base, season: "summer", checkIn: "2027-07-06", checkOut: "2027-07-11", nights: 5, adults: 6, children: 2, guests: 8, paymentOption: "deposit_50", pricing: { dueNowCents: 214000, remainingCents: 428000, paymentPlanId: "equal_thirds" }, addOns: [{ title: "Pontoon" }] }, HUB);
  assert.deepEqual(v.times, { checkIn: "3:00 PM", checkOut: "11:00 AM", early: false, late: false });
  const mail = buildConfirmationEmail(v);
  assert.ok(mail.html.includes("Payment 2 of 3: $2,140.00 on Mar 8, 2027"));
  assert.ok(mail.html.includes("Pontoon"));
  assert.ok(mail.html.includes("Summer 2027 at Nick Lake Lodge"));
  assert.ok(mail.html.includes("One thing we need from you"));
  assert.match(mail.text, /Remaining balance: \$4,280\.00\. Payment 2 of 3/);
  assert.equal((buildTripCalendar(v).match(/BEGIN:VEVENT/g) || []).length, 3);
});

test("no hub link is an error, so the caller falls back", () => {
  assert.throws(() => view(base, ""), /finalize hub link/);
});

test("finalize reminders build from a booking with no trip", () => {
  const v = view(base, HUB);
  const first = buildNudgeEmail(v, "finalize");
  assert.equal(first.subject, "Re: You're booked, Sarah. Here's what happens next");
  assert.ok(first.html.includes("Open Your Trip Checklist"));
  const last = buildNudgeEmail(v, "finalize_last");
  assert.ok(last.html.includes("Thursday, January 14"));
  assert.ok(!/undefined|NaN|Invalid Date|\u2014/.test(first.html + last.html));
});

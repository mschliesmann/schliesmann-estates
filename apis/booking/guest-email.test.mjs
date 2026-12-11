import test from "node:test";
import assert from "node:assert/strict";
import { buildTrip } from "./trip.js";
import { buildConfirmationEmail, buildItineraryPdfHtml, buildTripCalendar } from "./guest-email.js";

const NOTES = "EARLY CHECK-IN 11 AM INCLUDED (paid in full). Chef dinner night: Saturday, Jan 16. Photo session day: Sunday, Jan 17. Celebrating grandma's 80th";
const trip = buildTrip({ fishFeastStay: { key: "mlk", extraAdultPlates: 2, extraKidPlates: 3, utv: { riders: 6, days: 3, label: "(1) 6-Seater" } }, notes: NOTES, addOns: [{ id: "family_photography_session" }], adults: 10, children: 3, checkIn: "2027-01-14", checkOut: "2027-01-18" });
export const full = {
  firstName: "Sarah", season: "winter", seasonLabel: "Winter 2027", bookingReference: "TESTRES04",
  checkIn: "2027-01-14", checkOut: "2027-01-18", adults: 10, children: 3, guests: 13, pets: 0,
  times: { checkIn: "11:00 AM", checkOut: "11:00 AM", early: true, late: false }, trip,
  hubUrl: "https://schliesmannestates.com/finalize?ref=TESTRES04&token=abc",
  itineraryPdfUrl: "https://schliesmannestates.com/api/booking/public/itinerary.pdf?ref=TESTRES04&token=abc",
  calendarUrl: "https://schliesmannestates.com/api/booking/public/trip-calendar.ics?ref=TESTRES04&token=abc",
  details: [["Booking reference", "TESTRES04"], ["Guest", "Sarah Mitchell"], ["Payment", "Paid in full"], ["Paid today", "$8,819.80"], ["Empty", ""]],
  textDetails: [["Booking reference", "TESTRES04"]], hasReceipt: true, today: "2026-12-05",
};
export const lodging = {
  ...full, firstName: "Mark", season: "summer", seasonLabel: "Summer 2027", checkIn: "2027-07-06", checkOut: "2027-07-11", adults: 6, children: 2, guests: 8,
  times: { checkIn: "3:00 PM", checkOut: "11:00 AM" },
  trip: buildTrip({ directStay: { offer: "summer", pkg: "lodging" }, adults: 6, children: 2, checkIn: "2027-07-06", checkOut: "2027-07-11" }),
};
export const legacy = { ...full, firstName: "", trip: null, times: { checkIn: "3:00 PM", checkOut: "11:00 AM" } };

test("full Fish & Feast confirmation", () => {
  const m = buildConfirmationEmail(full);
  assert.equal(m.subject, "You're booked, Sarah. Here's what happens next");
  for (const s of ["Three things we need from you", "By Dec 31", "Jan 12 to 13", "Your stay, day by day", "The day before you arrive", "MLK Day", "Private chef 5-course dinner", "13 plates: 10 adults, 3 kids", "Dana from Trailhead Adventures", "Share Itinerary PDF", "Add to Calendar", "Open Your Trip Checklist", "Stephanie", "11:00 AM, early check-in", "(1) 6-Seater, 6 riders, 3-day rental", "January 12 or 13"]) {
    assert.ok(m.html.includes(s), `missing: ${s}`);
  }
  assert.ok(!m.html.includes("Want to add anything"));
  assert.ok(!m.html.includes("Empty"));
  assert.ok(!/—|undefined|NaN|Invalid Date/.test(m.html + m.text), "em dash or bad value");
  assert.ok(!/chef dinner/i.test(m.html.replace(/Private chef 5-course dinner/gi, "").replace(/chef-dinner\.jpg/g, "")));
  assert.match(m.text, /1\. Verify your ID and sign the rental agreement \(Today\)/);
  assert.match(m.text, /4:30 PM {2}Private chef 5-course dinner/);
});

test("lodging only shows the add-on grid and no itinerary", () => {
  const m = buildConfirmationEmail(lodging);
  assert.ok(m.html.includes("One thing we need from you"));
  assert.ok(m.html.includes("Want to add anything to your stay?"));
  assert.ok(m.html.includes("Local golf package"));
  assert.ok(!m.html.includes("Ice fishing experience"));
  assert.ok(!m.html.includes("day by day"));
  assert.ok(m.html.includes("Summer 2027 at Nick Lake Lodge"));
  assert.ok(m.html.includes("token=abc#add-to-my-stay"));
});

test("a booking with no trip still gets a clean email", () => {
  const m = buildConfirmationEmail(legacy);
  assert.equal(m.subject, "You're booked. Here's what happens next");
  assert.ok(m.html.includes("One thing we need from you"));
  assert.ok(!m.html.includes("Want to add anything"));
  assert.ok(!/undefined|NaN|Invalid Date/.test(m.html + m.text));
  assert.ok(buildConfirmationEmail({ ...full, hasReceipt: false }).html.includes("separate email"));
});

test("guest text is escaped", () => {
  const m = buildConfirmationEmail({ ...full, firstName: "<b>Al</b>" });
  assert.ok(m.html.includes("&lt;b&gt;Al&lt;/b&gt;"));
  assert.ok(!m.html.includes("<b>Al</b>"));
});

test("itinerary PDF page", () => {
  const html = buildItineraryPdfHtml(full);
  assert.ok(html.includes("Your stay at Nick Lake Lodge"));
  assert.ok(html.includes("MLK Day"));
  assert.ok(!html.includes("TESTRES04"), "the shareable page carries no booking reference");
});

test("calendar file", () => {
  const ics = buildTripCalendar(full, { now: new Date("2026-12-05T18:00:00Z") });
  assert.ok(ics.startsWith("BEGIN:VCALENDAR\r\n"));
  assert.ok(ics.includes("DTSTART;VALUE=DATE:20270114\r\nDTEND;VALUE=DATE:20270119"));
  assert.ok(ics.includes("DTSTART;TZID=America/Chicago:20270116T163000\r\nDTEND;TZID=America/Chicago:20270116T193000"));
  assert.ok(ics.includes("DTSTART;TZID=America/Chicago:20270117T130000\r\nDTEND;TZID=America/Chicago:20270117T140000"));
  assert.ok(ics.includes("SUMMARY:UTVs delivered at Nick Lake Lodge"));
  assert.equal((ics.match(/BEGIN:VEVENT/g) || []).length, (ics.match(/END:VEVENT/g) || []).length);
  const plain = buildTripCalendar(legacy, { now: new Date("2026-12-05T18:00:00Z") });
  assert.equal((plain.match(/BEGIN:VEVENT/g) || []).length, 3);
  assert.ok(plain.includes("T150000"));
});

import { buildNudgeEmail, buildReviewEmail } from "./guest-email.js";

test("reminder emails", () => {
  const kinds = ["finalize", "finalize_last", "proteins_soon", "proteins_due", "grocery_open"];
  for (const kind of kinds) {
    const m = buildNudgeEmail(full, kind);
    assert.ok(m.subject && m.html.includes(full.hubUrl.replace(/&/g, "&amp;")), kind);
    assert.ok(m.html.includes("Stephanie"), kind);
    assert.ok(!/—|undefined|NaN|Invalid Date/.test(m.subject + m.html + m.text), kind);
  }
  assert.equal(buildNudgeEmail(full, "finalize").subject, "Re: You're booked, Sarah. Here's what happens next");
  assert.equal(buildNudgeEmail(full, "proteins_soon").subject, "Sarah, your chef needs everyone's dinner pick by Dec 31");
  assert.ok(buildNudgeEmail(full, "proteins_due").html.includes("on Saturday, January 16"));
  assert.ok(buildNudgeEmail(full, "grocery_open").html.includes("Wednesday, January 13 evening"));
  assert.ok(buildNudgeEmail(legacy, "finalize_last").html.includes("Thursday, January 14"));
  assert.throws(() => buildNudgeEmail(full, "nope"), /Unknown reminder/);
  assert.throws(() => buildNudgeEmail({ ...full, hubUrl: "" }, "finalize"), /checklist link/);
});

test("review email, with and without the rebook block", () => {
  const plain = buildReviewEmail({ firstName: "Sarah", season: "winter" });
  assert.equal(plain.subject, "Hi Sarah, how was your stay?");
  assert.ok(plain.html.includes("https://schliesmannestates.com/review"));
  assert.ok(!plain.html.includes("Same time next year?"));
  const offer = buildReviewEmail({ firstName: "Sarah", season: "winter", rebook: { line: "Want us to hold January 13 to 17, 2028?", url: "mailto:support@schliesmannestates.com?subject=Hold", note: "Tap and we'll reach out." } });
  assert.ok(offer.html.includes("Same time next year?"));
  assert.ok(offer.html.includes("Hold My Dates"));
  assert.match(offer.text, /Hold my dates: mailto:/);
  assert.equal(buildReviewEmail({}).subject, "How was your stay?");
});

import { buildAddOnReceiptEmail } from "./guest-email.js";

test("Add to My Stay receipt", () => {
  const quote = { id: "golf", title: "Local golf package", lines: [{ label: "Local golf package, 4 players", cents: 34000 }], subtotalCents: 34000, taxCents: 1870, totalCents: 35870 };
  const m = buildAddOnReceiptEmail({ firstName: "Mark", quote, cardLabel: "Visa ending in 4242", hubUrl: full.hubUrl, bookingReference: "7M2K4XP88" });
  assert.equal(m.subject, "Added to your stay: Local golf package");
  for (const s of ["$340.00", "$18.70", "$358.70", "Visa ending in 4242", "7M2K4XP88"]) assert.ok(m.html.includes(s), s);
  assert.match(m.text, /Total charged: \$358\.70/);
  assert.ok(buildAddOnReceiptEmail({ quote }).html.includes("the card you booked with"));
});

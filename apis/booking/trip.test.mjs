import test from "node:test";
import assert from "node:assert/strict";
import { parseTripNotes, resolveStayDate, buildTrip, buildItinerary, tripDeadlines, sanitizeChecklistInput, buildChecklistView, utvDayRange, stayDates, proteinSummaryText } from "./trip.js";

const NOTES = "EARLY CHECK-IN 11 AM INCLUDED (paid in full). Chef dinner night: Saturday, Jan 16. Photo session day: Sunday, Jan 17. Celebrating grandma's 80th";

test("parseTripNotes reads the pop-up line", () => {
  const p = parseTripNotes(NOTES);
  assert.equal(p.perk, "early");
  assert.equal(p.dinnerNightLabel, "Saturday, Jan 16");
  assert.equal(p.photoDayLabel, "Sunday, Jan 17");
  assert.equal(p.guestNotes, "Celebrating grandma's 80th");
  assert.equal(parseTripNotes("Chef dinner night: not picked").dinnerNightLabel, "");
  assert.equal(parseTripNotes("LATE CHECK-OUT 3 PM INCLUDED (paid in full)").perk, "late");
  const ai = parseTripNotes("ALL-INCLUSIVE REQUESTED: estimate $17,803.50, balance $12,558.50 plus tax to card on file after chef confirms. Chef dinner night: Sunday, Jan 10. hello");
  assert.equal(ai.allInclusive, true);
  assert.equal(ai.dinnerNightLabel, "Sunday, Jan 10");
  assert.equal(ai.guestNotes, "hello");
  assert.deepEqual(parseTripNotes(""), { perk: "", allInclusive: false, dinnerNightLabel: "", photoDayLabel: "", golfNote: "", dailyChefQuote: false, guestNotes: "" });
});

test("resolveStayDate only matches a day of the stay", () => {
  assert.equal(resolveStayDate("Saturday, Jan 16", "2027-01-14", "2027-01-18"), "2027-01-16");
  assert.equal(resolveStayDate("Saturday, Jan 23", "2027-01-14", "2027-01-18"), "");
  assert.equal(resolveStayDate("", "2027-01-14", "2027-01-18"), "");
  assert.equal(resolveStayDate("Sat, Jan 16", "2027-01-14", "2027-01-18"), "2027-01-16");
});

const ff = { key: "mlk", extraAdultPlates: 2, extraKidPlates: 3, utv: { riders: 6, days: 3, label: "(1) 6-Seater" } };
const trip = buildTrip({ fishFeastStay: ff, notes: NOTES, addOns: [{ id: "family_photography_session", title: "Family Photography Session" }], adults: 10, children: 3, checkIn: "2027-01-14", checkOut: "2027-01-18" });

test("buildTrip: Ice Fish & Feast", () => {
  assert.equal(trip.kind, "ice_fish_feast");
  assert.deepEqual(trip.chef, { adults: 10, kids: 3, nightLabel: "Saturday, Jan 16", night: "2027-01-16" });
  assert.equal(trip.grocery, true);
  assert.equal(trip.ice, true);
  assert.equal(trip.perk, "early");
  assert.deepEqual(trip.photo, { dayLabel: "Sunday, Jan 17", day: "2027-01-17" });
  assert.deepEqual(trip.utv, { riders: 6, days: 3, label: "(1) 6-Seater" });
  assert.ok(JSON.stringify(trip).length < 600);
});

test("buildTrip: plates for small and mixed groups", () => {
  const t = buildTrip({ fishFeastStay: { extraAdultPlates: 0, extraKidPlates: 0 }, adults: 5, children: 4 });
  assert.deepEqual([t.chef.adults, t.chef.kids], [5, 3]);
  const t2 = buildTrip({ fishFeastStay: { extraAdultPlates: 0, extraKidPlates: 1 }, adults: 5, children: 4 });
  assert.deepEqual([t2.chef.adults, t2.chef.kids], [5, 4]);
});

test("buildTrip: lodging only", () => {
  assert.equal(buildTrip({}), null);
  const bare = buildTrip({ directStay: { offer: "summer", pkg: "lodging", lines: [] }, adults: 6, children: 2 });
  assert.equal(bare.kind, "lodging");
  assert.equal(bare.chef, null);
  assert.equal(bare.grocery, false);
  assert.equal(bare.photo, null);
  const withChef = buildTrip({ directStay: { offer: "winter", pkg: "lodging", chefPlates: 8, chefKidPlates: 2, grocery: true, iceFishing: true, golfPlayers: 0 }, notes: "Chef dinner night: Friday, Jan 15", adults: 8, children: 2, checkIn: "2027-01-14", checkOut: "2027-01-17" });
  assert.deepEqual([withChef.chef.adults, withChef.chef.kids, withChef.chef.night], [8, 2, "2027-01-15"]);
  assert.equal(withChef.grocery && withChef.ice, true);
  const sig = buildTrip({ directStay: { offer: "summer", pkg: "signature", extraAdultPlates: 0, extraKidPlates: 0, golfPlayers: 4 }, notes: "Golf: Tagalong, Thursday", adults: 4, children: 0 });
  assert.equal(sig.kind, "float_feast");
  assert.equal(sig.grocery, true);
  assert.ok(sig.photo);
  assert.deepEqual(sig.golf, { players: 4, note: "Tagalong, Thursday" });
});

test("utvDayRange fits the rental inside the stay", () => {
  assert.deepEqual(utvDayRange({ utv: { days: 3 } }, stayDates("2027-01-14", "2027-01-18")), { start: 1, end: 3 });
  assert.deepEqual(utvDayRange({ utv: { days: 1 } }, stayDates("2027-01-14", "2027-01-18")), { start: 1, end: 1 });
  assert.deepEqual(utvDayRange({ utv: { days: 3 } }, stayDates("2027-01-15", "2027-01-17")), { start: 0, end: 2 });
  assert.equal(utvDayRange({}, stayDates("2027-01-14", "2027-01-18")), null);
});

test("buildItinerary", () => {
  const days = buildItinerary(trip, { checkIn: "2027-01-14", checkOut: "2027-01-18", times: { checkIn: "11:00 AM", checkOut: "11:00 AM", early: true, earlyNote: "Early check-in included" } });
  assert.equal(days.length, 6);
  assert.equal(days[0].pre, true);
  assert.equal(days[0].title, "The day before you arrive");
  assert.equal(days[1].items[0].text, "Check-in");
  assert.equal(days[1].items[0].time, "11:00 AM");
  assert.deepEqual(days.map((d) => Boolean(d.rail)), [false, false, true, true, true, false]);
  assert.ok(days[3].items.some((i) => i.text === "Private chef 5-course dinner" && i.time === "4:30 PM"));
  assert.ok(days[4].items.some((i) => i.text === "Family photography session"));
  assert.equal(days[4].items.at(-1).text, "UTVs picked up");
  assert.equal(days[5].holiday, "MLK Day");
  assert.equal(days[5].items.at(-1).text, "Check-out");
  const std = buildItinerary(trip, { checkIn: "2027-01-14", checkOut: "2027-01-18", times: {} });
  assert.equal(std[0].title, "Before you arrive");
  assert.match(std[0].items[0].text, /morning you arrive/);
  assert.deepEqual(buildItinerary(buildTrip({ directStay: { offer: "summer", pkg: "lodging" }, adults: 2 }), { checkIn: "2027-07-06", checkOut: "2027-07-11" }), []);
  assert.deepEqual(buildItinerary(null, {}), []);
  const quiet = buildItinerary(buildTrip({ directStay: { offer: "summer", pkg: "lodging", grocery: true }, adults: 2 }), { checkIn: "2027-07-06", checkOut: "2027-07-09" });
  assert.equal(quiet[2].items[0].text, "Nothing scheduled. The day is yours.");
});

test("tripDeadlines", () => {
  const d = tripDeadlines(trip, { checkIn: "2027-01-14", times: { early: true }, today: "2026-12-05" });
  assert.equal(d.proteinsBy, "2026-12-31");
  assert.equal(d.proteinsSoon, false);
  assert.equal(d.menuChangesBy, "2027-01-13");
  assert.equal(d.groceryFrom, "2027-01-12");
  assert.equal(d.groceryTo, "2027-01-13");
  assert.equal(d.groceryPickup, "Wednesday, January 13 evening");
  assert.equal(tripDeadlines(trip, { checkIn: "2027-01-14", today: "2027-01-05" }).proteinsSoon, true);
  assert.equal(tripDeadlines(trip, { checkIn: "2027-01-14" }).groceryPickup, "the morning of Thursday, January 14");
});

test("checklist input is cleaned and bounded", () => {
  const ok = sanitizeChecklistInput({ guests: [{ name: "  Sarah <b>", protein: "beef" }, { name: "Tom", protein: "tofu" }, { name: "", protein: "" }, { name: "Max", protein: "Fish", kid: true }], kidsNotes: "no nuts\n\nplease" }, trip);
  assert.deepEqual(ok.guests, [{ name: "Sarah <b>", protein: "Beef", kid: false }, { name: "Tom", protein: "", kid: false }, { name: "Max", protein: "Fish", kid: true }]);
  assert.equal(ok.kidsNotes, "no nuts please");
  assert.equal(sanitizeChecklistInput({ guests: Array.from({ length: 40 }, (_, i) => ({ name: `G${i}`, protein: "Pork" })) }, trip).guests.length, 13);
  assert.deepEqual(sanitizeChecklistInput({ grocery: "no_thanks" }, trip), { grocery: "no_thanks" });
  assert.equal(sanitizeChecklistInput({ grocery: "maybe" }, trip).error, "grocery_invalid");
  assert.equal(sanitizeChecklistInput({}, trip).error, "nothing_to_save");
  assert.equal(sanitizeChecklistInput({ guests: [] }, null).error, "no_checklist");
  assert.equal(sanitizeChecklistInput({ guests: [] }, { grocery: true }).error, "no_chef_dinner");
});

test("buildChecklistView", () => {
  const v = buildChecklistView(trip, { grocery: { status: "no_thanks" } }, { checkIn: "2027-01-14", times: { early: true }, today: "2026-12-05" });
  assert.equal(v.chef.dueBy, "Thursday, December 31");
  assert.equal(v.chef.night, "Saturday, January 16");
  assert.equal(v.chef.done, false);
  assert.equal(v.grocery.done, true);
  assert.equal(v.grocery.open, false);
  assert.equal(buildChecklistView(trip, {}, { checkIn: "2027-01-14", today: "2027-01-12" }).grocery.open, true);
  assert.equal(buildChecklistView(null, {}, {}), null);
  assert.equal(buildChecklistView({ utv: {} }, {}, {}), null);
  const full = Array.from({ length: 13 }, (_, i) => ({ name: `G${i}`, protein: "Beef" }));
  assert.equal(buildChecklistView(trip, { chef: { guests: full } }, { checkIn: "2027-01-14" }).chef.done, true);
});

test("proteinSummaryText", () => {
  const t = proteinSummaryText({ guests: [{ name: "Sarah", protein: "Beef" }, { name: "Max", protein: "Fish", kid: true }, { name: "Tom", protein: "Beef" }], kidsNotes: "no nuts" });
  assert.match(t, /Sarah: Beef/);
  assert.match(t, /Max \(kid\): Fish/);
  assert.match(t, /Totals: 2 Beef, 1 Fish/);
  assert.match(t, /no nuts/);
});

import { dueTripNudges, postStayStage, sameTimeNextYear } from "./trip.js";

test("dueTripNudges", () => {
  const view = (saved, today) => buildChecklistView(trip, saved, { checkIn: "2027-01-14", times: { early: true }, today });
  const run = (today, saved = {}, sent = {}, bookedOn = "2026-12-01") => dueTripNudges({ trip, view: view(saved, today), checkIn: "2027-01-14", today, sent, bookedOn });
  assert.deepEqual(run("2026-12-27"), []);
  assert.deepEqual(run("2026-12-28"), ["proteins_soon"]);
  assert.deepEqual(run("2026-12-29", {}, { proteins_soon: true }), []);
  assert.deepEqual(run("2026-12-31"), ["proteins_due"]);
  assert.deepEqual(run("2027-01-05", {}, { proteins_due: true }), []);
  assert.deepEqual(run("2027-01-12", {}, { proteins_due: true }), ["grocery_open"]);
  assert.deepEqual(run("2027-01-12", { grocery: { status: "no_thanks" } }, { proteins_due: true }), []);
  assert.deepEqual(run("2027-01-14"), []);
  const full = Array.from({ length: 13 }, (_, i) => ({ name: `G${i}`, protein: "Beef" }));
  assert.deepEqual(run("2026-12-31", { chef: { guests: full } }), []);
  // Booked inside two weeks: quiet for two days, then the last-call reminder.
  assert.deepEqual(run("2027-01-06", {}, {}, "2027-01-05"), []);
  assert.deepEqual(run("2027-01-07", {}, {}, "2027-01-05"), ["proteins_due"]);
  assert.deepEqual(dueTripNudges({ trip: null, view: null, checkIn: "2027-01-14", today: "2027-01-01" }), []);
});

test("postStayStage", () => {
  const s = (today, hour, state = {}, offerLive = true) => postStayStage({ checkOut: "2027-01-18", today, hour, state, offerLive });
  assert.equal(s("2027-01-17", 15), null);
  assert.equal(s("2027-01-18", 13), null);
  assert.equal(s("2027-01-18", 14), "ask");
  assert.equal(s("2027-01-18", 14, {}, false), null);
  assert.equal(s("2027-01-18", 16, { askedAt: 1 }), null);
  assert.equal(s("2027-01-19", 9), "ask");
  assert.equal(s("2027-01-19", 9, { askedAt: 1 }), null);
  assert.equal(s("2027-01-19", 11, { askedAt: 1 }), "send");
  assert.equal(s("2027-01-19", 11, {}, false), "send");
  assert.equal(s("2027-01-21", 3), "send");
  assert.equal(s("2027-01-21", 3, { sentAt: 1 }), null);
  assert.equal(s("2027-01-24", 12), null);
});

test("sameTimeNextYear keeps the weekdays", () => {
  assert.equal(sameTimeNextYear("2027-01-14", "2027-01-18"), "January 13 to 17, 2028");
  assert.equal(sameTimeNextYear("2027-08-30", "2027-09-03"), "August 28 to September 1, 2028");
  assert.equal(sameTimeNextYear("", ""), "");
});

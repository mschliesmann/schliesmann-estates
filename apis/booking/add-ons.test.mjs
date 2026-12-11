import test from "node:test";
import assert from "node:assert/strict";
import { buildTrip } from "./trip.js";
import { listAddOns, quoteAddOn, applyAddOnPatch, addOnFingerprint } from "./add-ons.js";
import { priceFishFeastUtv } from "./fish-feast.js";
import { STAY_OFFERS } from "./stay-data.js";

const summer = {
  trip: buildTrip({ directStay: { offer: "summer", pkg: "lodging" }, adults: 6, children: 2, checkIn: "2027-07-06", checkOut: "2027-07-11" }),
  season: "summer", checkIn: "2027-07-06", checkOut: "2027-07-11", adults: 6, children: 2, today: "2027-05-01", early: false, late: false,
};
const winterFF = {
  trip: buildTrip({ fishFeastStay: { extraAdultPlates: 0, extraKidPlates: 0 }, notes: "EARLY CHECK-IN 11 AM INCLUDED (paid in full)", adults: 8, children: 0, checkIn: "2027-01-14", checkOut: "2027-01-18" }),
  season: "winter", checkIn: "2027-01-14", checkOut: "2027-01-18", adults: 8, children: 0, today: "2026-12-05", early: true, late: false,
};

test("what a lodging-only summer stay can add", () => {
  const items = listAddOns(summer);
  assert.deepEqual(items.map((i) => `${i.id}:${i.mode}`), ["chef:instant", "grocery:instant", "utv:instant", "golf:instant", "photo:request", "early:request", "late:request", "daily_chef:request"]);
  const chef = items[0];
  assert.equal(chef.fields[0].value, 6);
  assert.equal(chef.fields[2].options.length, 5);
  assert.equal(chef.fields[2].options[0].label, "Tuesday, July 6");
});

test("a Fish & Feast stay only offers what it does not already include", () => {
  assert.deepEqual(listAddOns(winterFF).map((i) => i.id), ["utv", "photo", "late", "daily_chef"]);
  assert.deepEqual(listAddOns({ ...winterFF, trip: null }), []);
});

test("inside the cutoff an add-on becomes a request", () => {
  const late = listAddOns({ ...summer, today: "2027-07-01" });
  assert.equal(late.find((i) => i.id === "chef").mode, "request");
  assert.equal(late.find((i) => i.id === "grocery").mode, "instant");
  assert.equal(listAddOns({ ...summer, today: "2027-07-04" }).find((i) => i.id === "grocery").mode, "request");
  assert.equal(quoteAddOn("chef", { plates: 6, kidPlates: 0, night: "2027-07-08" }, { ...summer, today: "2027-07-01" }).error, "request_only");
});

test("quotes: prices come from the tables, tax is 5.5%", () => {
  const cfg = STAY_OFFERS.summer;
  const chef = quoteAddOn("chef", { plates: 8, kidPlates: 2, night: "2027-07-08" }, summer);
  assert.equal(chef.subtotalCents, (8 * cfg.chefPlate + 2 * cfg.chefKidPlate) * 100);
  assert.equal(chef.taxCents, Math.round(chef.subtotalCents * 0.055));
  assert.equal(chef.totalCents, chef.subtotalCents + chef.taxCents);
  assert.deepEqual(chef.patch, { chef: { adults: 8, kids: 2, night: "2027-07-08", nightLabel: "Thursday, July 8" } });
  assert.equal(quoteAddOn("grocery", {}, summer).subtotalCents, cfg.grocery * 100);
  assert.equal(quoteAddOn("golf", { players: 4 }, summer).subtotalCents, 4 * cfg.golf * 100);
  const utv = quoteAddOn("utv", { riders: 6, days: 3 }, summer);
  assert.equal(utv.subtotalCents, priceFishFeastUtv(6, 3).dollars * 100);
  assert.equal(utv.patch.utv.riders, 6);
});

test("quotes refuse bad input and anything not on the list", () => {
  assert.equal(quoteAddOn("chef", { plates: 5, kidPlates: 0, night: "2027-07-08" }, summer).error, "plates_invalid");
  assert.equal(quoteAddOn("chef", { plates: 8, kidPlates: 0, night: "2027-07-11" }, summer).error, "night_invalid");
  assert.equal(quoteAddOn("chef", { plates: 8, kidPlates: -3, night: "2027-07-08" }, summer).error, "plates_invalid");
  assert.equal(quoteAddOn("golf", { players: 0 }, summer).error, "players_invalid");
  assert.equal(quoteAddOn("utv", { riders: 40, days: 3 }, summer).error, "riders_invalid");
  assert.equal(quoteAddOn("ice", {}, summer).error, "not_available");
  assert.equal(quoteAddOn("photo", {}, summer).error, "request_only");
  assert.equal(quoteAddOn("lodging", { cents: 1 }, summer).error, "not_available");
  assert.equal(quoteAddOn("grocery", { cents: 1, price: 0 }, summer).subtotalCents, STAY_OFFERS.summer.grocery * 100);
  // Already bought: it leaves the list, so it cannot be charged twice.
  const after = { ...summer, trip: applyAddOnPatch(summer.trip, quoteAddOn("grocery", {}, summer).patch) };
  assert.equal(quoteAddOn("grocery", {}, after).error, "not_available");
});

test("fingerprint is stable per choice", () => {
  const a = quoteAddOn("golf", { players: 4 }, summer);
  const b = quoteAddOn("golf", { players: 4 }, summer);
  const c = quoteAddOn("golf", { players: 5 }, summer);
  assert.equal(addOnFingerprint(a), addOnFingerprint(b));
  assert.notEqual(addOnFingerprint(a), addOnFingerprint(c));
  assert.match(addOnFingerprint(a), /^[A-Za-z0-9-]+$/);
});

import assert from "node:assert/strict";
import test from "node:test";
import { describeFishFeastStay, fishFeastNights, priceFishFeastUtv, resolveFishFeastStay } from "./fish-feast.js";
import { FISH_FEAST_CONFIG, FISH_FEAST_WEEKENDS } from "./fish-feast-data.js";

const group = (adults, children = 0) => ({ adults, children });

test("not a Ice Fish & Feast request", () => {
  assert.equal(resolveFishFeastStay(undefined, { checkIn: "2027-01-07", checkOut: "2027-01-11", ...group(2) }), null);
  assert.equal(resolveFishFeastStay(null, {}), null);
});

test("2, 3 and 4 nights are the package price; a 5th night adds the extra-night rate", () => {
  const at = (checkIn, checkOut) => resolveFishFeastStay({}, { checkIn, checkOut, ...group(6) }).stay;
  assert.equal(at("2027-01-08", "2027-01-10").totalDollars, 4495);
  assert.equal(at("2027-01-07", "2027-01-10").totalDollars, 4495);
  assert.equal(at("2027-01-07", "2027-01-11").totalDollars, 4495);
  const five = at("2027-01-06", "2027-01-11");
  assert.equal(five.nights, 5);
  assert.equal(five.totalDollars, 4495 + FISH_FEAST_CONFIG.extraNight);
  assert.equal(five.totalCents, 524500);
});

test("holiday weekends carry the holiday price", () => {
  const mlk = resolveFishFeastStay({}, { checkIn: "2027-01-14", checkOut: "2027-01-18", ...group(4) }).stay;
  assert.equal(mlk.packagePrice, 5495);
  assert.equal(mlk.totalDollars, 5495);
});

test("dates off the table are refused, and a sold weekend is refused", () => {
  assert.deepEqual(resolveFishFeastStay({}, { checkIn: "2027-01-09", checkOut: "2027-01-12", ...group(4) }), { reason: "date_mismatch" });
  assert.deepEqual(resolveFishFeastStay({}, { checkIn: "2027-06-04", checkOut: "2027-06-07", ...group(4) }), { reason: "date_mismatch" });
  const sold = FISH_FEAST_WEEKENDS.find((w) => w.sold);
  if (sold) {
    const [checkIn, checkOut] = sold.options[0];
    assert.deepEqual(resolveFishFeastStay({}, { checkIn, checkOut, ...group(4) }), { reason: "dates_unavailable" });
  }
});

test("extra plates are opt-in and capped by the group", () => {
  const at = (ff, adults, children) => resolveFishFeastStay(ff, { checkIn: "2027-01-07", checkOut: "2027-01-11", adults, children }).stay;
  assert.equal(at({}, 10, 0).totalDollars, 4495);
  assert.equal(at({ extra_adult_plates: 2 }, 10, 0).totalDollars, 4495 + 350);
  assert.equal(at({ extra_adult_plates: 9 }, 10, 0).totalDollars, 4495 + 350);
  assert.equal(at({ extra_kid_plates: 4 }, 8, 4).totalDollars, 4495 + 220);   // kids' plates are $55
  assert.equal(at({ extra_kid_plates: 4 }, 6, 4).totalDollars, 4495 + 110);
  assert.equal(at({ extra_adult_plates: 5, extra_kid_plates: 5 }, 6, 0).totalDollars, 4495);
  assert.equal(at({ extra_adult_plates: -3, extra_kid_plates: "x" }, 12, 2).totalDollars, 4495);
});

test("group size is checked", () => {
  assert.deepEqual(resolveFishFeastStay({}, { checkIn: "2027-01-07", checkOut: "2027-01-11", adults: 12, children: 5 }), { reason: "group_size" });
  assert.deepEqual(resolveFishFeastStay({}, { checkIn: "2027-01-07", checkOut: "2027-01-11", adults: 0, children: 2 }), { reason: "group_size" });
});

test("nights list and the metadata line", () => {
  assert.deepEqual(fishFeastNights("2027-01-08", "2027-01-10"), ["2027-01-08", "2027-01-09"]);
  const stay = resolveFishFeastStay({ extra_adult_plates: 2 }, { checkIn: "2027-01-06", checkOut: "2027-01-11", adults: 10, children: 0 }).stay;
  const line = describeFishFeastStay(stay);
  assert.match(line, /5 nights/);
  assert.match(line, /total \$5595 before tax/);
  assert.ok(line.length < 480);
});

test("UTV rental is priced here from riders and days, and joins the total", () => {
  // The same picks the reserve pop-up shows.
  assert.deepEqual(priceFishFeastUtv(2, 3), { riders: 2, days: 3, label: "(1) 4-Seater", dollars: 1590 });
  assert.deepEqual(priceFishFeastUtv(5, 3), { riders: 5, days: 3, label: "(1) 5-Seater", dollars: 1850 });
  assert.deepEqual(priceFishFeastUtv(6, 1), { riders: 6, days: 1, label: "(1) 6-Seater", dollars: 1450 });
  assert.deepEqual(priceFishFeastUtv(8, 3), { riders: 8, days: 3, label: "(2) 4-Seater", dollars: 3180 });
  // Adam's example: 16 riders on a 3-day rental is 1 4-Seater + 2 6-Seaters.
  assert.deepEqual(priceFishFeastUtv(16, 3), { riders: 16, days: 3, label: "(1) 4-Seater + (2) 6-Seater", dollars: 5290 });
  assert.equal(priceFishFeastUtv(0, 3), null);
  assert.equal(priceFishFeastUtv(17, 3), null);

  const base = { checkIn: "2027-01-06", checkOut: "2027-01-10", adults: 4, children: 2 };
  const plain = resolveFishFeastStay({ weekend: "jan1" }, base).stay;
  const withUtv = resolveFishFeastStay({ weekend: "jan1", utv: { riders: 6, days: 3 } }, base).stay;
  assert.equal(plain.utv, null);
  assert.equal(withUtv.utvDollars, 1850);
  assert.equal(withUtv.totalDollars, plain.totalDollars + 1850);
  assert.match(describeFishFeastStay(withUtv), /UTV 3-day, 6 riders, \(1\) 6-Seater \+\$1850/);
  // A dollar figure from the browser is ignored; bad riders are refused.
  assert.equal(resolveFishFeastStay({ utv: { riders: 6, days: 3, dollars: 1 } }, base).stay.utvDollars, 1850);
  assert.equal(resolveFishFeastStay({ utv: { riders: 40, days: 3 } }, base).reason, "utv_invalid");
});

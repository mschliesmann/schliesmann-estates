import test from "node:test";
import assert from "node:assert/strict";
import { describeDirectStay, directLodgingDollars, resolveDirectStay } from "./stay.js";

// Every night at one flat rate, so the sums are easy to check by hand.
function flat(rate, from = "2027-01-01", days = 280) {
  const out = {};
  const d = new Date(`${from}T12:00:00Z`);
  for (let i = 0; i < days; i += 1) {
    out[d.toISOString().slice(0, 10)] = rate;
    d.setUTCDate(d.getUTCDate() + 1);
  }
  return out;
}
const PRICES = flat(1000);
const group = { adults: 4, children: 2, priceByDate: PRICES };

test("summer lodging follows the direct rule: $225 under the other sites with tax, cleaning included", () => {
  const lodging = directLodgingDollars("summer", "2027-07-08", "2027-07-12", PRICES);
  assert.equal(lodging.dollars, 4781.73);          // 4000 x 1.15 + 395 - 225 / 1.055
  assert.equal(lodging.freeNights, 0);
  const otherSitesWithTax = (4000 * 1.15 + 395) * 1.055;
  assert.ok(Math.abs(otherSitesWithTax - lodging.dollars * 1.055 - 225) < 0.01);
});

test("a full Tuesday to Monday summer week has its first night free", () => {
  const lodging = directLodgingDollars("summer", "2027-07-06", "2027-07-12", PRICES);
  assert.equal(lodging.nights, 6);
  assert.equal(lodging.freeNights, 1);
  assert.equal(lodging.dollars, 5931.73);          // 5 paid nights
});

test("winter lodging follows the same direct rule as summer", () => {
  const r = resolveDirectStay({ offer: "winter" }, { ...group, checkIn: "2027-01-07", checkOut: "2027-01-11", priceByDate: flat(800) });
  assert.equal(r.stay.totalDollars, 3861.73);       // 3200 x 1.15 + 395 - 225 / 1.055
  assert.equal(r.stay.rule, "direct");
  assert.equal(r.stay.pkg, "lodging");
});

test("Fish & Feast Signature adds the fixed package amount on top of lodging", () => {
  const r = resolveDirectStay({ offer: "summer", pkg: "signature" }, { ...group, checkIn: "2027-07-08", checkOut: "2027-07-12" });
  assert.equal(r.stay.totalDollars, 6776.73);
  assert.equal(r.stay.packageDollars, 1995);
  assert.match(describeDirectStay(r.stay), /Fish & Feast Signature/);
});

test("lodging-only add-ons: chef per plate, kids, grocery, golf, UTV", () => {
  const r = resolveDirectStay(
    { offer: "summer", chef_plates: 6, chef_kid_plates: 2, grocery: true, golf_players: 4, utv: { riders: 4, days: 3 } },
    { ...group, checkIn: "2027-07-08", checkOut: "2027-07-12" },
  );
  // 4781.73 + 6 x 215 + 2 x 65 + 250 + 4 x 85 + 1590
  assert.equal(r.stay.totalDollars, 4781.73 + 1290 + 130 + 250 + 340 + 1590);
});

test("chef dinner is 6 to 16 plates, and Signature ignores the lodging-only add-ons", () => {
  const dates = { ...group, checkIn: "2027-07-08", checkOut: "2027-07-12" };
  assert.equal(resolveDirectStay({ offer: "summer", chef_plates: 5 }, dates).reason, "chef_invalid");
  assert.equal(resolveDirectStay({ offer: "summer", chef_plates: 17 }, dates).reason, "chef_invalid");
  const sig = resolveDirectStay({ offer: "summer", pkg: "signature", chef_plates: 8, grocery: true }, dates);
  assert.equal(sig.stay.totalDollars, 6776.73);
});

test("Signature extra plates follow the group, like Ice Fish & Feast", () => {
  const r = resolveDirectStay({ offer: "summer", pkg: "signature", extra_adult_plates: 9, extra_kid_plates: 9 },
    { adults: 10, children: 3, priceByDate: PRICES, checkIn: "2027-07-08", checkOut: "2027-07-12" });
  assert.equal(r.stay.extraAdultPlates, 2);
  assert.equal(r.stay.extraKidPlates, 3);
  assert.equal(r.stay.totalDollars, 6776.73 + 2 * 175 + 3 * 55);
});

test("minimum nights: 4 in summer, 3 only with All-Inclusive, 2 in winter", () => {
  const thuSun = { ...group, checkIn: "2027-07-08", checkOut: "2027-07-11" };
  assert.equal(resolveDirectStay({ offer: "summer" }, thuSun).reason, "min_nights");
  assert.equal(resolveDirectStay({ offer: "summer", pkg: "signature" }, thuSun).reason, "min_nights");
  const ai = resolveDirectStay({ offer: "summer", pkg: "signature", all_inclusive: true }, thuSun);
  assert.equal(ai.stay.allInclusive, true);
  assert.equal(ai.stay.nights, 3);
  const winter = resolveDirectStay({ offer: "winter" }, { ...group, checkIn: "2027-01-08", checkOut: "2027-01-10" });
  assert.equal(winter.stay.nights, 2);
});

test("winter: ice fishing is an add-on, golf and the Signature package are not sold", () => {
  const dates = { ...group, checkIn: "2027-01-07", checkOut: "2027-01-11", priceByDate: flat(800) };
  assert.equal(resolveDirectStay({ offer: "winter", ice_fishing: true, golf_players: 4 }, dates).stay.totalDollars, 4261.73);
  assert.equal(resolveDirectStay({ offer: "winter", pkg: "signature" }, dates).reason, "package_invalid");
});

test("refusals: unknown dates, unknown offer, big group, missing rate, moved price", () => {
  const dates = { ...group, checkIn: "2027-07-08", checkOut: "2027-07-12" };
  assert.equal(resolveDirectStay(null, dates), null);
  assert.equal(resolveDirectStay({ offer: "fall" }, dates).reason, "offer_invalid");
  assert.equal(resolveDirectStay({ offer: "summer" }, { ...group, checkIn: "2027-07-09", checkOut: "2027-07-12" }).reason, "date_mismatch");
  assert.equal(resolveDirectStay({ offer: "summer" }, { ...dates, adults: 12, children: 5 }).reason, "group_size");
  assert.equal(resolveDirectStay({ offer: "summer" }, { ...dates, priceByDate: { "2027-07-08": 1000 } }).reason, "price_unavailable");
  assert.equal(resolveDirectStay({ offer: "summer", expected_total: 4000 }, dates).reason, "price_changed");
  assert.equal(resolveDirectStay({ offer: "summer", expected_total: 4781.73 }, dates).stay.totalDollars, 4781.73);
});

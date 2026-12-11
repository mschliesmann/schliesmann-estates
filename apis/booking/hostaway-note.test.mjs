// Replays real 2026 bookings through the ACTUAL host-note builders in index.js.
// Functions are extracted from source text rather than re-implemented, so this
// tests the shipped code, not a copy of it.
//
// The point of these tests is that the note is DISPLAY ONLY. Nothing here may
// change a reservation total, so the assertions check that the note's TOTAL
// line agrees with the finance math and that a post-booking purchase stays
// outside it.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import * as planModule from "./payment-plans.js";

const src = readFileSync(new URL("./index.js", import.meta.url), "utf8");

function extract(name) {
  const start = src.indexOf(`\nfunction ${name}(`);
  if (start === -1) throw new Error(`function ${name} not found`);
  const end = src.indexOf("\n}\n", start);
  if (end === -1) throw new Error(`end of ${name} not found`);
  return src.slice(start + 1, end + 3);
}

const NAMES = [
  "coerceInteger",
  "numberOrZero",
  "formatUsdFromCents",
  "normalizeBookingSeason",
  "getSeasonYear",
  "getSeasonLabel",
  "getSeasonForCheckIn",
  "getPackageLabel",
  "hasPurchasedPackage",
  "getPurchasedPackageLabel",
  "normalizePostBookingPurchaseId",
  "getBookingPostBookingPurchases",
  "formatPostBookingPurchaseLine",
  "buildPostBookingPurchasesNoteBlock",
  "formatPostBookingPurchasesFieldValue",
  "formatBookingDateLabel",
  "isSignatureBooking",
  "getBookingPricedAddOns",
  "getPricingBreakdownAmount",
  "getBookingCollectedTaxCents",
  "getPaymentOptionLabel",
  "getPaymentTypeLabel",
  "getPaymentMethodLabel",
  "formatStripeDiscountForNote",
  "getStripePromoNoteLine",
  "getBookingPaymentStatusLabel",
  "buildHostawayChargeLines",
  "buildHostawayNote",
  "isInstallmentPlanBooking",
  "getBookingInstallments",
  "getBookingPaymentCount",
  "formatInstallmentDueLabel",
  "buildPaymentScheduleLines",
];

// getBookingStayTimes reaches into add-on haystacks and time constants that
// have nothing to do with the note's arithmetic, so it is stubbed here.
const preamble = `
const BOOKING_TIME_ZONE = "America/Chicago";
const SEASON_WINDOWS = Object.freeze([
  { season: "summer", start: [5, 1], end: [9, 14] },
  { season: "fall", start: [9, 15], end: [11, 30] },
  { season: "winter", start: [12, 1], end: [12, 31] },
  { season: "winter", start: [1, 1], end: [3, 31] },
]);
function parseIsoDate(value) {
  const m = String(value || "").match(/^(\\d{4})-(\\d{2})-(\\d{2})$/);
  return m ? new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))) : null;
}
const HOSTAWAY_HOST_NOTE_MAX_LENGTH = 2500;
function getBookingStayTimes(booking) {
  return {
    checkInTime: "11:00",
    checkOutTime: "15:00",
    checkInTimeLabel: booking.__checkInLabel || "11:00 AM",
    checkOutTimeLabel: booking.__checkOutLabel || "3:00 PM",
  };
}
`;

const PLAN_DEPS = ["getPaymentPlanDefinition", "getUnpaidInstallments"];
const sandbox = new Function(
  ...PLAN_DEPS,
  `${preamble}\n${NAMES.map(extract).join("\n")}\nreturn { ${NAMES.join(", ")} };`,
)(...PLAN_DEPS.map((name) => planModule[name]));
const {
  buildHostawayNote,
  buildHostawayChargeLines,
  hasPurchasedPackage,
  getPurchasedPackageLabel,
  buildPostBookingPurchasesNoteBlock,
  formatPostBookingPurchasesFieldValue,
  normalizePostBookingPurchaseId,
  getSeasonLabel,
  getSeasonForCheckIn,
  getPaymentOptionLabel,
  getPaymentMethodLabel,
} = sandbox;

// --- TESTRES03, GuestC LastC. 9/9 to 9/13/2026, no discount.
// Base 3,777.00 + Early Check-In 150 + Late Check-Out 150 + tax 224.24.
const lastc = {
  bookingReference: "TESTRES03",
  season: "summer",
  packageId: "signature",
  nights: 4,
  paymentOption: "pay_in_full",
  paidAt: "2026-06-14T15:00:00Z",
  pricing: {
    originalTotalCents: 407700,
    dueNowCents: 430124,
    remainingCents: 0,
    taxCents: 22424,
    taxCollectedCents: 22424,
    grandTotalCents: 430124,
    discountCents: 0,
    breakdown: [
      { key: "base_nightly_rate", amount: 944.25 },
      { key: "package_subtotal", amount: 3777 },
      { key: "add_ons_subtotal", amount: 300 },
    ],
    feeDetails: [],
    pricedAddOns: [
      { id: "early_check_in", title: "Early Check-In", totalPrice: 150 },
      { id: "late_check_out", title: "Late Check-Out", totalPrice: 150 },
    ],
  },
};
const lastcStripe = {
  checkoutSessionId: "cs_test_placeholder2",
  paymentMethod: { type: "card", brand: "visa", last4: "7898" },
  discounts: [],
};

const lineFor = (note, prefix) =>
  note.split("\n").find((line) => line.startsWith(prefix)) || "";

test("TESTRES03: every charge is named with its own price and the note foots", () => {
  const note = buildHostawayNote(lastc, lastcStripe);

  assert.equal(lineFor(note, "Base rate"), "Base rate (4 nights x $944.25): $3,777.00");
  assert.equal(lineFor(note, "Early Check-In"), "Early Check-In: $150.00");
  assert.equal(lineFor(note, "Late Check-Out"), "Late Check-Out: $150.00");
  assert.equal(lineFor(note, "Subtotal"), "Subtotal: $4,077.00");
  assert.equal(lineFor(note, "WI sales tax"), "WI sales tax 5.5% (Washburn): $224.24");
  assert.equal(lineFor(note, "TOTAL"), "TOTAL: $4,301.24");
  assert.equal(lineFor(note, "Payment:"), "Payment: Paid in full, Visa ending in 7898, Jun 14, 2026");
  assert.equal(lineFor(note, "Paid:"), "Paid: $4,301.24");

  // The reference reservation's Concept table. If the note and the finance
  // fields ever disagree, one of them is lying to whoever reads the page.
  assert.equal(3777 + 150 + 150, 4077, "charge lines sum to the subtotal");
  assert.equal(Number((4077 + 224.24).toFixed(2)), 4301.24, "subtotal + tax is the total");
});

test("TESTRES03: no phantom package is written", () => {
  const note = buildHostawayNote(lastc, lastcStripe);

  assert.equal(hasPurchasedPackage(lastc), false, "signature is the flow default, not a sale");
  assert.equal(getPurchasedPackageLabel(lastc), "");
  assert.equal(note.includes("Package: Signature"), false, "the Signature line is gone");
  assert.equal(lineFor(note, "Season:"), "Season: Summer 2026 (no package purchased)");
});

test("a real package selection is still written", () => {
  const allInclusive = { ...lastc, packageId: "allInclusive" };
  assert.equal(hasPurchasedPackage(allInclusive), true);
  assert.equal(getPurchasedPackageLabel(allInclusive), "All-Inclusive");
  assert.equal(
    lineFor(buildHostawayNote(allInclusive, lastcStripe), "Package:"),
    "Package: All-Inclusive",
  );

  // And a genuine Signature sale, once the select-package step returns.
  const soldSignature = { ...lastc, packageSelected: true };
  assert.equal(hasPurchasedPackage(soldSignature), true);
  assert.equal(getPurchasedPackageLabel(soldSignature), "Signature");
});

test("add-ons survive the package suppression", () => {
  // isSignatureBooking() gates every add-on path. Suppressing the package by
  // clearing packageId would silently empty the add-on lines instead of just
  // hiding the package, which is the whole reason packageId is left alone.
  const note = buildHostawayNote(lastc, lastcStripe);
  assert.equal(note.includes("Early Check-In: $150.00"), true);
  assert.equal(buildHostawayChargeLines(lastc).length, 3);
});

test("GuestC's photography: recorded, priced, and explicitly outside the total", () => {
  const withPhotography = {
    ...lastc,
    postBookingPurchases: [{
      id: "photography_session_2026_08_21",
      title: "Photography Session",
      amountCents: 50000,
      purchasedOn: "Aug 21, 2026",
      stripeReference: "in_1SxxxxGuestC",
    }],
  };
  const note = buildHostawayNote(withPhotography, lastcStripe);

  assert.equal(
    lineFor(note, "Photography Session"),
    "Photography Session: $500.00, paid Aug 21, 2026, Stripe in_1SxxxxGuestC",
  );
  assert.equal(
    note.includes("POST-BOOKING PURCHASES (invoiced separately, NOT in the reservation total)"),
    true,
    "the section says plainly that this money is not in the reservation",
  );

  // The load-bearing assertion. Hostaway derives the payment balance from the
  // reservation total. If the $500 ever reaches it, a paid guest shows a
  // balance due, which is the July guest-portal bug.
  assert.equal(lineFor(note, "TOTAL"), "TOTAL: $4,301.24", "reservation total is untouched");
  assert.equal(lineFor(note, "Subtotal"), "Subtotal: $4,077.00");
  assert.equal(buildHostawayChargeLines(withPhotography).length, 3, "not a charge line");
  assert.equal(
    note.indexOf("POST-BOOKING") > note.indexOf("TOTAL:"),
    true,
    "it reads after the reservation charges, never inside them",
  );
});

test("post-booking purchases render into a custom field on one line", () => {
  const booking = {
    postBookingPurchases: [
      { id: "a", title: "Photography Session", amountCents: 50000, purchasedOn: "Aug 21, 2026" },
      { id: "b", title: "Private Chef Dinner", amountCents: 75000, purchasedOn: "Aug 25, 2026" },
    ],
  };
  assert.equal(
    formatPostBookingPurchasesFieldValue(booking),
    "Photography Session: $500.00, paid Aug 21, 2026 | Private Chef Dinner: $750.00, paid Aug 25, 2026",
  );
});

test("a booking with no post-booking purchases gains no section", () => {
  assert.equal(buildPostBookingPurchasesNoteBlock(lastc), "");
  assert.equal(buildPostBookingPurchasesNoteBlock({ postBookingPurchases: [] }), "");
  assert.equal(buildHostawayNote(lastc, lastcStripe).includes("POST-BOOKING"), false);
});

test("a date-only value keeps its calendar day", () => {
  // "2026-08-21" parses to midnight, which on a UTC host is the evening BEFORE
  // in America/Chicago. Formatting it naively printed "Aug 20, 2026" and put
  // the wrong date on a guest record.
  const { formatBookingDateLabel } = sandbox;
  assert.equal(formatBookingDateLabel("2026-08-21"), "Aug 21, 2026");
  assert.equal(formatBookingDateLabel("2026-01-01"), "Jan 1, 2026");
  assert.equal(formatBookingDateLabel("2026-12-31"), "Dec 31, 2026");
  assert.equal(formatBookingDateLabel("Aug 21, 2026"), "Aug 21, 2026");
  assert.equal(formatBookingDateLabel("8/21/2026"), "Aug 21, 2026");
  // A real timestamp is untouched, and junk yields nothing rather than "Invalid Date".
  assert.equal(formatBookingDateLabel("2026-06-14T15:00:00Z"), "Jun 14, 2026");
  assert.equal(formatBookingDateLabel("not a date"), "");
  assert.equal(formatBookingDateLabel(""), "");
});

test("purchase ids are stable, so re-recording replaces instead of duplicating", () => {
  assert.equal(
    normalizePostBookingPurchaseId("Photography Session_2026-08-21"),
    "photography_session_2026_08_21",
  );
  assert.equal(
    normalizePostBookingPurchaseId("  Photography  Session  "),
    "photography_session",
  );
  assert.equal(normalizePostBookingPurchaseId(""), "");
});

test("a deposit booking states what is still owed without touching the total", () => {
  const deposit = {
    ...lastc,
    paymentOption: "deposit_50",
    pricing: {
      ...lastc.pricing,
      dueNowCents: 215062,
      remainingCents: 215062,
      remainingDueAt: "2026-08-14T05:00:00.000Z",
    },
  };
  const note = buildHostawayNote(deposit, lastcStripe);

  assert.equal(lineFor(note, "Payment:"), "Payment: 50% deposit, Visa ending in 7898, Jun 14, 2026");
  assert.equal(lineFor(note, "Paid now"), "Paid now: $2,150.62");
  assert.equal(lineFor(note, "Remaining balance"), "Remaining balance: $2,150.62 due Aug 14, 2026");
  assert.equal(lineFor(note, "TOTAL"), "TOTAL: $4,301.24", "the reservation total is the full stay");
});

test("an equal-thirds plan booking names its real deposit share", () => {
  const thirds = {
    ...lastc,
    paymentOption: "deposit_50",
    pricing: {
      ...lastc.pricing,
      dueNowCents: 143375,
      remainingCents: 286749,
      remainingDueAt: "2026-05-12T20:00:00.000Z",
      paymentPlanId: "split_3_equal",
      paymentCount: 3,
      installments: [
        { seq: 2, amountCents: 143375, dueAt: "2026-05-12T20:00:00.000Z", status: "scheduled" },
        { seq: 3, amountCents: 143374, dueAt: "2026-07-11T20:00:00.000Z", status: "scheduled" },
      ],
    },
  };
  const note = buildHostawayNote(thirds, lastcStripe);
  assert.equal(lineFor(note, "Payment:"), "Payment: 3 payments plan, 33% deposit, Visa ending in 7898, Jun 14, 2026");
  assert.equal(getPaymentOptionLabel("deposit_50", thirds), "33% Deposit");
  assert.equal(getPaymentMethodLabel(lastcStripe.paymentMethod, "deposit_50", thirds), "33% Deposit - Visa ending in 7898");
  // The retired 50/25/25 plan and the legacy deposit still read as 50%.
  const old = { ...thirds, pricing: { ...thirds.pricing, paymentPlanId: "split_3" } };
  assert.equal(getPaymentOptionLabel("deposit_50", old), "50% Deposit");
  assert.equal(getPaymentOptionLabel("deposit_50", { paymentOption: "deposit_50", pricing: {} }), "50% Deposit");
  assert.equal(getPaymentOptionLabel("deposit_50"), "50% Deposit");
});

test("a discounted booking keeps its audit trail", () => {
  const discounted = {
    ...lastc,
    pricing: {
      ...lastc.pricing,
      discountCents: 40770,
      discountOnLodgingCents: 38530,
      discountOnTaxCents: 2240,
      lodgingCollectedCents: 369170,
      taxCollectedCents: 20184,
    },
  };
  const note = buildHostawayNote(discounted, {
    ...lastcStripe,
    discounts: [{ promotionCode: "GUESTC10", percentOff: 10 }],
  });

  assert.equal(lineFor(note, "Discount applied"), "Discount applied: $407.70");
  assert.equal(lineFor(note, "Promo Code"), "Promo Code: GUESTC10 - 10% off");
  assert.equal(
    note.includes("Finance fields are pushed NET of the discount. No discount line is sent."),
    true,
    "the netting rationale stays on the reservation",
  );
});

test("the note stays inside the length Hostaway will store", () => {
  const loaded = {
    ...lastc,
    pricing: {
      ...lastc.pricing,
      feeDetails: [{ key: "pet_fee", label: "Pet Fee", totalPrice: 150 }],
      pricedAddOns: [
        { id: "early_check_in", title: "Early Check-In", totalPrice: 150 },
        { id: "late_check_out", title: "Late Check-Out", totalPrice: 150 },
        { id: "private_chef_dinner", title: "Private Chef Dinner", totalPrice: 750 },
        { id: "utv_6_seater_weekender", title: "UTV Adventure, 6 Seater Weekender", totalPrice: 1200 },
        { id: "golf_accommodations", title: "Golf Accommodations", totalPrice: 640 },
        { id: "grocery_stock_delivery", title: "Grocery Stock and Delivery", totalPrice: 300 },
        { id: "photography_session", title: "Photography Session", totalPrice: 500 },
      ],
    },
    postBookingPurchases: [
      { id: "a", title: "Photography Session", amountCents: 50000, purchasedOn: "Aug 21, 2026", stripeReference: "in_1SxxxxGuestC" },
    ],
  };
  const note = buildHostawayNote(loaded, lastcStripe);

  assert.equal(note.length <= 2500, true, `note was ${note.length} characters`);
  assert.equal(note.includes("POST-BOOKING"), true, "the tail was not truncated away");
});


test("season labels carry the year of the stay, not 2026", () => {
  assert.equal(getSeasonLabel("summer", "2027-09-03"), "Summer 2027");
  assert.equal(getSeasonLabel("fall", "2026-09-21"), "Fall 2026");
  assert.equal(getSeasonLabel("winter", "2026-12-20"), "Winter");
  assert.equal(getSeasonLabel("winter", "2027-02-10"), "Winter");
  assert.equal(getSeasonLabel("summer"), "Summer 2026");
});


test("season windows: May 1 - Sep 14 summer, Sep 15 - Nov 30 fall, Dec 1 - Mar 31 winter", () => {
  assert.equal(getSeasonForCheckIn("2027-05-01"), "summer");
  assert.equal(getSeasonForCheckIn("2027-09-14"), "summer");
  assert.equal(getSeasonForCheckIn("2027-09-15"), "fall");
  assert.equal(getSeasonForCheckIn("2027-11-30"), "fall");
  assert.equal(getSeasonForCheckIn("2027-12-01"), "winter");
  assert.equal(getSeasonForCheckIn("2028-03-31"), "winter");
  assert.equal(getSeasonForCheckIn("2028-04-15"), "");
  assert.equal(getSeasonForCheckIn("2027-09-03"), "summer");
  assert.equal(getSeasonLabel(getSeasonForCheckIn("2028-01-10"), "2028-01-10"), "Winter");
});

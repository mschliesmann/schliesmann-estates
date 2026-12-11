// Replays the two real 2026 bookings through the ACTUAL functions in index.js.
// Functions are extracted from source text rather than re-implemented, so this
// tests the shipped code, not a copy of it.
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
  "roundDollars",
  "centsToDollarNumber",
  "numberOrZero",
  "clampNetFactor",
  "isCheckoutTaxLineItem",
  "getPricingBreakdownAmount",
  "getBookingFeeTotalByKeyOrLabel",
  "isSignatureBooking",
  "getBookingPricedAddOns",
  "getBookingAddOnsSubtotal",
  "buildHostawayFinanceField",
  "getBookingLodgingNetFactor",
  "getBookingCollectedTaxCents",
  "isSplitDepositBooking",
  "getHostawayReservationFinance",
  "buildHostawayFinanceFields",
  "getHostawayFinanceFieldVariance",
  "getDepositBalanceQuote",
  "getCheckoutPricingUpdate",
  "formatUsdFromCents",
  "getPaymentPlanDiscountCents",
  "getReceiptPromoDiscountRows",
  "computeReceiptTotals",
  "buildStripeFinanceMetadata",
  "buildStripeFinanceMetadataUpdate",
  "patchBookingPayloadFinance",
  "buildChunkedMetadataUpdate",
  "addChunkedMetadataValue",
  "readChunkedMetadataValue",
  "getStripeFinanceMetadataViolations",
  "getPaymentPlan",
  "getRemainingBalanceTaxCents",
  "buildRemainingBalanceFinanceMetadata",
  "getBookingPaymentStatusLabel",
  "isInstallmentPlanBooking",
  "getBookingInstallments",
  "getBookingPaymentCount",
  "getBookingInstallmentBySeq",
  "getBookingCurrentInstallment",
  "patchBookingInstallments",
  "formatInstallmentDueLabel",
  "buildPaymentScheduleLines",
  "getDueInstallmentForBooking",
  "isRemainingBalanceDue",
  "buildInstallmentPaidUpdate",
  "isPromoCompedAddOn",
  "promoStayCompsAddOns",
];

const preamble = `
const CHECKOUT_TAX_LINE_NAME_PREFIX = "sales tax";
const TAX_SPLIT_VERSION = 2;
const SALES_TAX_RATE = 0.055;
const STRIPE_FINANCE_METADATA_VERSION = "3";
const STRIPE_FINANCE_METADATA_RETIRED_KEYS = ["gross_discount_cents", "gross_tax_cents", "original_total_cents"];
const STRIPE_METADATA_MAX_KEYS = 50;
const STRIPE_METADATA_CHUNK_SIZE = 450;
const BOOKING_TIME_ZONE = "America/Chicago";
const REMAINING_BALANCE_LOCK_MS = 30 * 60 * 1000;
const INSTALLMENT_MAX_ATTEMPTS = 3;
function timestampToMillis(value) { return value ? new Date(value).getTime() : 0; }
function isCheckoutPaymentSettled(status) { return status === "paid"; }
function getCheckInDateTimeUtc(checkIn) {
  const parsed = new Date(String(checkIn) + "T16:00:00Z");
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}
const FieldValue = { delete: () => "__DELETE__", serverTimestamp: () => "__SERVER_TS__" };
function extractCheckoutDiscounts() { return []; }
`;

const PLAN_DEPS = ["buildPaymentPlanSchedule", "getNextDueInstallment", "getPaymentPlanDefinition", "getUnpaidInstallments", "isInstallmentAttemptEligible", "scaleInstallments", "sumUnpaidInstallmentCents", "PAYMENT_PLAN_TERMS_TEXT", "PAY_IN_FULL_DISCOUNT_LABEL"];
const sandbox = new Function(
  ...PLAN_DEPS,
  `${preamble}\n${NAMES.map(extract).join("\n")}\nreturn { ${NAMES.join(", ")} };`,
)(...PLAN_DEPS.map((name) => planModule[name]));
const {
  isSplitDepositBooking,
  getHostawayReservationFinance,
  buildHostawayFinanceFields,
  getCheckoutPricingUpdate,
  getDepositBalanceQuote,
  getHostawayFinanceFieldVariance,
  centsToDollarNumber,
  computeReceiptTotals,
  buildStripeFinanceMetadata,
  buildStripeFinanceMetadataUpdate,
  patchBookingPayloadFinance,
  buildChunkedMetadataUpdate,
  addChunkedMetadataValue,
  readChunkedMetadataValue,
  getStripeFinanceMetadataViolations,
  getPaymentPlan,
  getRemainingBalanceTaxCents,
  buildRemainingBalanceFinanceMetadata,
  getBookingPaymentStatusLabel,
  getBookingInstallments,
  getBookingPaymentCount,
  buildPaymentScheduleLines,
  getDueInstallmentForBooking,
  isRemainingBalanceDue,
  buildInstallmentPaidUpdate,
  isPromoCompedAddOn,
  promoStayCompsAddOns,
} = sandbox;

const sum = (fields) => Number(fields.reduce((t, f) => t + f.total, 0).toFixed(2));
const byName = (fields, name) => fields.find((f) => f.name === name) || null;

test("checkout exposes one canonical discounted grand total everywhere", () => {
  const routeStart = src.indexOf('app.post("/public/create-checkout-session"');
  const routeEnd = src.indexOf('\napp.get("/hostaway/calendar"', routeStart);
  assert.notEqual(routeStart, -1, "checkout route exists");
  assert.notEqual(routeEnd, -1, "checkout route end exists");
  const route = src.slice(routeStart, routeEnd);

  assert.match(
    route,
    /const grandTotalCents = planTotalCents - payInFullDiscountCents \+ taxCents;/,
    "grand total includes both discount paths before tax",
  );
  assert.match(route, /grand_total_cents: String\(grandTotalCents\)/, "Stripe metadata uses the canonical total");
  assert.match(route, /\n\s+grandTotalCents,\n/, "booking payload uses the canonical total");
  assert.match(route, /grand_total_cents: grandTotalCents,/, "checkout API response uses the canonical total");
  assert.doesNotMatch(route, /grand_total_cents: totalCents \+ taxCents/, "the response cannot restore the pre-discount total");
});

// --- TESTRES02, GuestB LastB. Real session cs_test_placeholder1..., promo GUESTB.
// $7,466.00 lodging + $410.63 tax, $2,876.63 coupon, charged $5,000.00.
const lastbSession = {
  id: "cs_test_placeholder1",
  amount_subtotal: 787663,
  amount_total: 500000,
  total_details: { amount_discount: 287663, amount_tax: 0 },
  line_items: {
    data: [
      { description: "Nick Lake Lodge Reservation", amount_subtotal: 746600, amount_total: 473934 },
      { description: "Sales Tax (WI 5.5%)", amount_subtotal: 41063, amount_total: 26066 },
    ],
  },
};
const lastbBooking = {
  paymentOption: "pay_in_full",
  pricing: {
    originalTotalCents: 746600,
    dueNowCents: 746600,
    taxCents: 41063,
    breakdown: [
      { key: "package_subtotal", amount: 7466 },
      { key: "add_ons_subtotal", amount: 0 },
    ],
    feeDetails: [],
    addOns: [],
  },
};

// --- TESTRES03, GuestC LastC. Real charge ch_TEST_PLACEHOLDER..., no discount.
const lastcSession = {
  id: "cs_live_lastc",
  amount_subtotal: 430124,
  amount_total: 430124,
  total_details: { amount_discount: 0, amount_tax: 0 },
  line_items: {
    data: [
      { description: "Nick Lake Lodge Reservation", amount_subtotal: 407700, amount_total: 407700 },
      { description: "Sales Tax (WI 5.5%)", amount_subtotal: 22424, amount_total: 22424 },
    ],
  },
};
const lastcBooking = {
  paymentOption: "pay_in_full",
  pricing: {
    originalTotalCents: 407700,
    dueNowCents: 407700,
    taxCents: 22424,
    breakdown: [
      { key: "package_subtotal", amount: 3777 },
      { key: "add_ons_subtotal", amount: 300 },
    ],
    feeDetails: [],
    addOns: [
      { id: "early_check_in", title: "Early Check-In", totalPrice: 150 },
      { id: "late_check_out", title: "Late Check-Out", totalPrice: 150 },
    ],
  },
};

// Mirrors getCheckoutLineAllocation without needing the Stripe client.
function allocate(session) {
  let taxGross = 0, taxNet = 0, lodgeGross = 0, lodgeNet = 0;
  for (const item of session.line_items.data) {
    const isTax = String(item.description).toLowerCase().startsWith("sales tax");
    if (isTax) { taxGross += item.amount_subtotal; taxNet += item.amount_total; }
    else { lodgeGross += item.amount_subtotal; lodgeNet += item.amount_total; }
  }
  return {
    source: "line_items",
    netFactor: lodgeNet / lodgeGross,
    taxGrossCents: taxGross,
    taxCollectedCents: taxNet,
    lodgingGrossCents: lodgeGross,
    lodgingCollectedCents: lodgeNet,
  };
}

test("LastB TESTRES02: discounted booking nets to what was charged", () => {
  const pricing = getCheckoutPricingUpdate(lastbBooking, lastbSession, [], allocate(lastbSession));
  assert.equal(pricing.taxCents, 41063, "gross tax preserved for the guest receipt");
  assert.equal(pricing.taxCollectedCents, 26066, "collected tax is post-discount");
  assert.equal(pricing.discountOnTaxCents, 14997);
  assert.equal(pricing.discountOnLodgingCents, 272666);
  assert.equal(pricing.effectiveTotalCents, 500000);
  assert.equal(pricing.discountCents, 287663, "receipt-facing discount unchanged");

  const fields = buildHostawayFinanceFields({ ...lastbBooking, pricing });
  assert.equal(byName(fields, "baseRate").total, 4739.34);
  assert.equal(byName(fields, "salesTax").total, 260.66);
  assert.equal(byName(fields, "otherSpecialDiscount"), null, "no discount line is sent");
  assert.equal(sum(fields), 5000.00);

  const totalPrice = centsToDollarNumber(pricing.effectiveTotalCents);
  assert.equal(getHostawayFinanceFieldVariance(fields, totalPrice).varianceDollars, 0);

  // The numbers the owner statement will now compute.
  const rentalRevenue = Number((byName(fields, "baseRate").total).toFixed(2));
  assert.equal(rentalRevenue, 4739.34);
  assert.equal(Number((rentalRevenue * 0.2).toFixed(2)), 947.87, "PM fee");
  // Tax collected must stay exactly 5.5% of lodging collected.
  assert.equal(Number((rentalRevenue * 0.055).toFixed(2)), 260.66);
});

test("LastC TESTRES03: undiscounted booking is unchanged, add-ons still in otherFees", () => {
  const pricing = getCheckoutPricingUpdate(lastcBooking, lastcSession, [], allocate(lastcSession));
  assert.equal(pricing.lodgingNetFactor, 1);
  assert.equal(pricing.taxCollectedCents, 22424);
  assert.equal(pricing.discountCents, 0);

  const fields = buildHostawayFinanceFields({ ...lastcBooking, pricing });
  assert.equal(byName(fields, "baseRate").total, 3777.00);
  assert.equal(byName(fields, "otherFees").total, 300.00, "add-ons still land in Other fees");
  assert.equal(byName(fields, "salesTax").total, 224.24);
  assert.equal(sum(fields), 4301.24);
  assert.equal(getHostawayFinanceFieldVariance(fields, 4301.24).varianceDollars, 0);
});

test("discount spread across fees and add-ons still balances to the cent", () => {
  const booking = {
    paymentOption: "pay_in_full",
    pricing: {
      originalTotalCents: 600000,
      dueNowCents: 600000,
      taxCents: 33000,
      breakdown: [
        { key: "package_subtotal", amount: 5000 },
        { key: "add_ons_subtotal", amount: 700 },
      ],
      feeDetails: [
        { key: "cleaning", label: "Cleaning fee", totalPrice: 200 },
        { key: "pet", label: "Pet fee", totalPrice: 100 },
      ],
      addOns: [{ id: "chef", title: "Chef", totalPrice: 700 }],
    },
  };
  // 33% off the whole session, an awkward factor that forces rounding residue.
  const lodgeNet = Math.round(600000 * 0.67);
  const taxNet = Math.round(33000 * 0.67);
  const session = {
    id: "cs_live_rounding",
    amount_subtotal: 633000,
    amount_total: lodgeNet + taxNet,
    total_details: { amount_discount: 633000 - (lodgeNet + taxNet), amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: 600000, amount_total: lodgeNet },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: 33000, amount_total: taxNet },
      ],
    },
  };

  const pricing = getCheckoutPricingUpdate(booking, session, [], allocate(session));
  const fields = buildHostawayFinanceFields({ ...booking, pricing });
  const totalPrice = centsToDollarNumber(pricing.effectiveTotalCents);
  assert.equal(getHostawayFinanceFieldVariance(fields, totalPrice).varianceDollars, 0);
  assert.ok(byName(fields, "otherFees").total > 0, "add-ons survive netting");
  assert.ok(byName(fields, "cleaningFee").total > 0, "cleaning fee survives netting");
  assert.ok(byName(fields, "baseRate").total > 0, "base rate never collapses");
});

test("deep discount does not delete the accommodation line", () => {
  // Discount larger than the base rate. Netting into baseRate alone would drive
  // it to zero and the <= 0 guard would drop it. Proration must not.
  const booking = {
    paymentOption: "pay_in_full",
    pricing: {
      originalTotalCents: 400000,
      dueNowCents: 400000,
      taxCents: 22000,
      breakdown: [
        { key: "package_subtotal", amount: 1500 },
        { key: "add_ons_subtotal", amount: 2500 },
      ],
      feeDetails: [],
      addOns: [{ id: "chef", title: "Chef", totalPrice: 2500 }],
    },
  };
  const session = {
    id: "cs_live_deep",
    amount_subtotal: 422000,
    amount_total: 84400, // 80% off
    total_details: { amount_discount: 337600, amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: 400000, amount_total: 80000 },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: 22000, amount_total: 4400 },
      ],
    },
  };
  const pricing = getCheckoutPricingUpdate(booking, session, [], allocate(session));
  const fields = buildHostawayFinanceFields({ ...booking, pricing });
  assert.equal(byName(fields, "baseRate").total, 300.00);
  assert.equal(byName(fields, "otherFees").total, 500.00);
  assert.equal(byName(fields, "salesTax").total, 44.00);
  assert.equal(sum(fields), 844.00);
});

test("no line items: falls back to proportional math and still balances", () => {
  const pricing = getCheckoutPricingUpdate(lastbBooking, lastbSession, [], {
    source: "line_items_unavailable",
    netFactor: 500000 / 787663,
    taxGrossCents: null,
    taxCollectedCents: null,
    lodgingGrossCents: null,
    lodgingCollectedCents: null,
  });
  assert.equal(pricing.lodgingNetFactorSource, "line_items_unavailable");
  assert.equal(pricing.taxCollectedCents, 26066, "proration matches Stripe exactly");
  const fields = buildHostawayFinanceFields({ ...lastbBooking, pricing });
  assert.equal(sum(fields), 5000.00);
});

test("legacy booking with no netting fields is untouched", () => {
  const legacy = {
    pricing: {
      taxCents: 22424,
      breakdown: [{ key: "package_subtotal", amount: 3777 }, { key: "add_ons_subtotal", amount: 300 }],
      feeDetails: [],
      addOns: [{ id: "a", totalPrice: 300 }],
    },
  };
  const fields = buildHostawayFinanceFields(legacy);
  assert.equal(byName(fields, "baseRate").total, 3777.00);
  assert.equal(byName(fields, "salesTax").total, 224.24);
  assert.equal(sum(fields), 4301.24);
});

test("complimentary booking sends no finance lines", () => {
  const booking = {
    paymentOption: "pay_in_full",
    pricing: {
      originalTotalCents: 400000,
      taxCents: 22000,
      taxCollectedCents: 0,
      lodgingCollectedCents: 0,
      lodgingNetFactor: 0,
      breakdown: [{ key: "package_subtotal", amount: 4000 }],
      feeDetails: [],
      addOns: [],
    },
  };
  assert.deepEqual(buildHostawayFinanceFields(booking), []);
});


// ---------------------------------------------------------------------------
// Receipt arithmetic and Stripe finance metadata
//
// These four cases are the acceptance tests from the 2026-08-05 handoff, run
// against the shipped functions instead of against live Stripe charges.
// ---------------------------------------------------------------------------

const GUESTB_DISCOUNTS = [{ promotionCode: "GUESTB", amountCents: 287663 }];

// Every receipt has to satisfy this, promo or not. It is the whole point.
function assertReceiptFoots(totals) {
  assert.equal(
    totals.subtotalCents + totals.collectedTaxCents,
    totals.reservationTotalCents,
    "Subtotal + WI Sales Tax must equal the total",
  );
  const rowsTotal = totals.discountRows.reduce((t, r) => t + r.amountCents, 0);
  assert.equal(rowsTotal, totals.preTaxDiscountCents, "discount rows must sum to the pre-tax discount");
  assert.equal(
    totals.pretaxSubtotalCents - rowsTotal,
    totals.subtotalCents,
    "line items minus discounts must equal the subtotal",
  );
}

test("acceptance 1, no promo (TESTRES03): regression, receipt unchanged and foots", () => {
  const pricing = getCheckoutPricingUpdate(lastcBooking, lastcSession, [], allocate(lastcSession));
  const totals = computeReceiptTotals({ ...lastcBooking, pricing });

  assert.equal(totals.pretaxSubtotalCents, 407700);
  assert.equal(totals.discountRows.length, 0, "no discount row on an undiscounted booking");
  assert.equal(totals.subtotalCents, 407700);
  assert.equal(totals.collectedTaxCents, 22424, "$224.24, matches the Stripe charge");
  assert.equal(totals.reservationTotalCents, 430124, "$4,301.24");
  assertReceiptFoots(totals);

  const metadata = buildStripeFinanceMetadata(pricing, 430124, []);
  assert.equal(metadata.promo_code, "");
  assert.equal(metadata.promo_mode, "none");
  assert.equal(metadata.discount_cents, "0");
  assert.equal(metadata.discounted_subtotal_cents, "407700");
  assert.equal(metadata.tax_cents, "22424");
  assert.equal(metadata.grand_total_cents, "430124");
  assert.deepEqual(getStripeFinanceMetadataViolations(metadata, 430124), []);
});

test("acceptance 2, Mode A 10% off: discount off the pre-tax subtotal, tax on the discounted base", () => {
  // Stripe splits a 10% coupon proportionally: $746.60 off lodging, $41.06 off
  // the tax line. Collected tax is 5.5% of the discounted base, to the cent.
  const modeASession = {
    id: "cs_live_mode_a",
    amount_subtotal: 787663,
    amount_total: 708897,
    total_details: { amount_discount: 78766, amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: 746600, amount_total: 671940 },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: 41063, amount_total: 36957 },
      ],
    },
  };
  const discounts = [{ promotionCode: "SAVE10", percentOff: 10, amountCents: 78766 }];
  const pricing = getCheckoutPricingUpdate(lastbBooking, modeASession, discounts, allocate(modeASession));
  const totals = computeReceiptTotals({ ...lastbBooking, pricing });

  assert.equal(totals.discountRows.length, 1);
  assert.equal(totals.discountRows[0].label, "Promo Code: SAVE10");
  assert.equal(totals.discountRows[0].amountCents, 74660, "$746.60 off the PRE-TAX subtotal");
  assert.equal(totals.subtotalCents, 671940, "$6,719.40");
  assert.equal(totals.collectedTaxCents, 36957, "$369.57, recomputed on the discounted base");
  assert.equal(totals.reservationTotalCents, 708897, "$7,088.97");
  assertReceiptFoots(totals);
  // Tax must still be 5.5% of the discounted base.
  assert.equal(Math.round(totals.subtotalCents * 0.055), totals.collectedTaxCents);
});

test("acceptance 3, Mode B all-in $5,000 (TESTRES02): the GUESTB booking done right", () => {
  const pricing = getCheckoutPricingUpdate(lastbBooking, lastbSession, GUESTB_DISCOUNTS, allocate(lastbSession));
  const totals = computeReceiptTotals({ ...lastbBooking, pricing });

  assert.equal(totals.pretaxSubtotalCents, 746600, "Lodging $7,466.00");
  assert.equal(totals.discountRows.length, 1);
  assert.equal(totals.discountRows[0].label, "Promo Code: GUESTB");
  assert.equal(totals.discountRows[0].amountCents, 272666, "-$2,726.66, not the $2,876.63 gross coupon");
  assert.equal(totals.subtotalCents, 473934, "Subtotal $4,739.34");
  assert.equal(totals.collectedTaxCents, 26066, "WI Sales Tax $260.66, never suppressed");
  assert.equal(totals.reservationTotalCents, 500000, "Total Paid $5,000.00, to the cent");
  assertReceiptFoots(totals);

  // The ST-12 taxable base drops from $5,000.00 to $4,739.34.
  assert.equal(Math.round(totals.subtotalCents * 0.055), totals.collectedTaxCents);

  const metadata = buildStripeFinanceMetadata(pricing, 500000, GUESTB_DISCOUNTS);
  assert.equal(metadata.promo_code, "GUESTB");
  assert.equal(metadata.promo_mode, "standard_discount");
  assert.equal(metadata.original_subtotal_cents, "746600");
  assert.equal(metadata.discount_cents, "272666");
  assert.equal(metadata.discounted_subtotal_cents, "473934");
  assert.equal(metadata.tax_cents, "26066");
  assert.equal(metadata.grand_total_cents, "500000");
  assert.equal(metadata.quoted_coupon_cents, "287663", "tax-inclusive coupon still recoverable, under a name that says so");
  assert.equal(metadata.quoted_tax_cents, "41063", "pre-coupon tax still recoverable");
  assert.equal(metadata.gross_discount_cents, undefined, "retired key is not re-emitted");
  assert.equal(metadata.due_now_rent_cents, "473934");
  assert.equal(metadata.due_now_tax_cents, "26066");
  assert.equal(metadata.finance_metadata_version, "3");
  assert.deepEqual(getStripeFinanceMetadataViolations(metadata, 500000), []);
});

test("acceptance 4, invariants refuse to write a record that does not tie out", () => {
  const pricing = getCheckoutPricingUpdate(lastbBooking, lastbSession, GUESTB_DISCOUNTS, allocate(lastbSession));
  const metadata = buildStripeFinanceMetadata(pricing, 500000, GUESTB_DISCOUNTS);

  // Invariant 2: metadata must match the charge that actually settled. A stale
  // or wrong charge amount (a decline, a retry at a different amount) fails.
  const wrongCharge = getStripeFinanceMetadataViolations(metadata, 499900);
  assert.equal(wrongCharge.length, 1);
  assert.match(wrongCharge[0], /grand_total_cents/);

  // Invariant 1: subtotal + tax must equal the grand total.
  const tampered = { ...metadata, tax_cents: "26067" };
  const notFooting = getStripeFinanceMetadataViolations(tampered, 500000);
  assert.ok(notFooting.length >= 1);
  assert.match(notFooting[0], /discounted_subtotal_cents/);

  // Garbage in is caught before it can be written.
  assert.equal(getStripeFinanceMetadataViolations({ tax_cents: "x" }, 500000).length, 1);
});

test("receipt: a deposit shows the full booking total plus what was paid today", () => {
  const totals = computeReceiptTotals({
    paymentOption: "deposit_50",
    pricing: {
      originalTotalCents: 400000,
      taxCents: 22000,
      taxCollectedCents: 22000,
      effectiveTotalCents: 400000,
      dueNowCents: 211000,
      remainingCents: 211000,
    },
  });
  assert.equal(totals.isDepositBooking, true);
  assert.equal(totals.subtotalCents, 400000);
  assert.equal(totals.collectedTaxCents, 22000);
  assert.equal(totals.reservationTotalCents, 422000, "full stay, not the deposit");
  assert.equal(totals.amountPaidCents, 211000, "paid today");
  assertReceiptFoots(totals);
});

test("receipt: a complimentary stay still states a tax line, at $0", () => {
  const totals = computeReceiptTotals({
    paymentOption: "complimentary",
    pricing: {
      originalTotalCents: 400000,
      taxCents: 22000,
      taxCollectedCents: 0,
      effectiveTotalCents: 0,
      dueNowCents: 0,
      remainingCents: 0,
    },
  });
  assert.equal(totals.collectedTaxCents, 0);
  assert.equal(totals.subtotalCents, 0);
  assert.equal(totals.reservationTotalCents, 0);
  assert.equal(totals.discountRows.length, 1, "the full comp is shown as a discount row");
  assert.equal(totals.discountRows[0].amountCents, 400000);
  assertReceiptFoots(totals);
});

test("receipt: awkward rounding still lands on the cent", () => {
  // 33% off, the same factor the Hostaway test uses to force rounding residue.
  const lodgeNet = Math.round(600000 * 0.67);
  const taxNet = Math.round(33000 * 0.67);
  const session = {
    id: "cs_live_receipt_rounding",
    amount_subtotal: 633000,
    amount_total: lodgeNet + taxNet,
    total_details: { amount_discount: 633000 - (lodgeNet + taxNet), amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: 600000, amount_total: lodgeNet },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: 33000, amount_total: taxNet },
      ],
    },
  };
  const booking = {
    paymentOption: "pay_in_full",
    pricing: { originalTotalCents: 600000, dueNowCents: 600000, taxCents: 33000 },
  };
  const discounts = [{ promotionCode: "THIRTYTHREE", amountCents: session.total_details.amount_discount }];
  const pricing = getCheckoutPricingUpdate(booking, session, discounts, allocate(session));
  const totals = computeReceiptTotals({ ...booking, pricing });
  assertReceiptFoots(totals);

  const metadata = buildStripeFinanceMetadata(pricing, session.amount_total, discounts);
  assert.deepEqual(getStripeFinanceMetadataViolations(metadata, session.amount_total), []);
});

test("receipt: two stacked promo codes each get their own pre-tax row", () => {
  const discounts = [
    { promotionCode: "GUESTB", amountCents: 200000 },
    { promotionCode: "REFERRAL", amountCents: 87663 },
  ];
  const pricing = getCheckoutPricingUpdate(lastbBooking, lastbSession, discounts, allocate(lastbSession));
  const totals = computeReceiptTotals({ ...lastbBooking, pricing });
  assert.equal(totals.discountRows.length, 2);
  assert.deepEqual(
    totals.discountRows.map((r) => r.label),
    ["Promo Code: GUESTB", "Promo Code: REFERRAL"],
  );
  assertReceiptFoots(totals);
});

// ---------------------------------------------------------------------------
// Deposit bookings: tax follows the money, one receipt per payment.
// ---------------------------------------------------------------------------

// Subtotal + Tax = Amount Paid, on the payment this receipt describes.
function assertPaymentReceiptFoots(totals) {
  assert.equal(
    totals.subtotalCents + totals.collectedTaxCents,
    totals.amountPaidCents,
    "Subtotal + WI Sales Tax must equal the amount paid on this receipt",
  );
}

function depositSession({ rentCents, taxCents, discountCents = 0 }) {
  const subtotal = rentCents + taxCents;
  const total = subtotal - discountCents;
  const rentNet = Math.round(rentCents * (total / subtotal));
  const taxNet = total - rentNet;
  return {
    id: "cs_live_deposit",
    amount_subtotal: subtotal,
    amount_total: total,
    total_details: { amount_discount: discountCents, amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: rentCents, amount_total: rentNet },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: taxCents, amount_total: taxNet },
      ],
    },
  };
}

function depositBookingFromPlan(plan) {
  return {
    paymentOption: "deposit_50",
    bookingReference: "DEPOSIT01",
    pricing: {
      originalTotalCents: plan.originalTotalCents,
      dueNowCents: plan.dueNowCents,
      remainingCents: plan.remainingCents,
      discountCents: 0,
      dueNowRentCents: plan.dueNowRentCents,
      dueNowTaxCents: plan.dueNowTaxCents,
      remainingRentCents: plan.remainingRentCents,
      remainingTaxCents: plan.remainingTaxCents,
      taxSplitVersion: plan.taxSplitVersion,
      taxCents: plan.taxCents,
      remainingDueAt: plan.remainingDueAt,
      breakdown: [{ key: "package_subtotal", amount: plan.originalTotalCents / 100 }],
      feeDetails: [],
      addOns: [],
    },
  };
}

test("deposit, no promo: each payment carries its own tax and the two sum to the reservation total", () => {
  const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);

  assert.equal(plan.dueNowRentCents, 500000);
  assert.equal(plan.dueNowTaxCents, 27500);
  assert.equal(plan.remainingRentCents, 500000);
  assert.equal(plan.remainingTaxCents, 27500);
  assert.equal(plan.remainingCents, 527500);

  const booking = depositBookingFromPlan(plan);
  const session = depositSession({ rentCents: plan.dueNowRentCents, taxCents: plan.dueNowTaxCents });
  const pricing = getCheckoutPricingUpdate(booking, session, [], allocate(session));
  const settled = { ...booking, pricing };

  const deposit = computeReceiptTotals(settled, 0, "deposit");
  assertPaymentReceiptFoots(deposit);
  assert.equal(deposit.amountPaidCents, 527500);
  assert.equal(deposit.collectedTaxCents, 27500);
  assert.equal(deposit.subtotalCents, 500000);

  const paid = { ...settled, remainingPayment: { status: "paid", amountCents: 527500, taxCents: 27500, rentCents: 500000 } };
  const balance = computeReceiptTotals(paid, 0, "balance");
  assertPaymentReceiptFoots(balance);
  assert.equal(balance.amountPaidCents, 527500);
  assert.equal(balance.collectedTaxCents, 27500);

  assert.equal(
    deposit.amountPaidCents + balance.amountPaidCents,
    plan.originalTotalCents + plan.taxCents,
    "the two charges must sum to the reservation total",
  );
  assert.equal(deposit.reservationTotalCents, 1055000);
});

test("deposit with an odd cent: the remainder lands on the balance and the totals still tie", () => {
  const plan = getPaymentPlan("deposit_50", 333333, "2026-08-15", 18333);

  assert.equal(plan.dueNowRentCents + plan.remainingRentCents, 333333);
  assert.equal(plan.dueNowTaxCents + plan.remainingTaxCents, 18333);
  assert.equal(
    plan.dueNowRentCents + plan.dueNowTaxCents + plan.remainingCents,
    333333 + 18333,
    "deposit charge plus balance charge must equal the reservation total to the cent",
  );
});

test("balance receipt renders standalone, with no dependence on the deposit receipt", () => {
  const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);
  const booking = {
    ...depositBookingFromPlan(plan),
    remainingPayment: { status: "paid", amountCents: 527500, taxCents: 27500, rentCents: 500000 },
  };
  booking.pricing = { ...booking.pricing, remainingCents: 0, remainingPaidCents: 527500, reservationTotalCents: 1055000 };

  const balance = computeReceiptTotals(booking, 0, "balance");
  assertPaymentReceiptFoots(balance);
  assert.equal(balance.isBalanceReceipt, true);
  assert.equal(balance.isPerPaymentReceipt, true);
  assert.equal(balance.showsTwoTotals, false, "no receipt may show two competing totals");
  assert.equal(balance.paymentSequence, 2);
  assert.equal(balance.discountRows.length, 0);
});

test("both charges carry finance metadata and both pass the invariants", () => {
  const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);
  const booking = depositBookingFromPlan(plan);
  const session = depositSession({ rentCents: plan.dueNowRentCents, taxCents: plan.dueNowTaxCents });
  const pricing = getCheckoutPricingUpdate(booking, session, [], allocate(session));

  const depositMetadata = buildStripeFinanceMetadata(pricing, session.amount_total, [], {
    originalSubtotalCents: pricing.dueNowRentCents,
    chargeType: "deposit",
    paymentSequence: 1,
    paymentCount: 2,
  });
  assert.deepEqual(getStripeFinanceMetadataViolations(depositMetadata, session.amount_total), []);
  assert.equal(depositMetadata.charge_type, "deposit");
  assert.equal(depositMetadata.discount_cents, "0", "a full-price deposit must not report a discount");

  const balanceMetadata = buildRemainingBalanceFinanceMetadata({ ...booking, pricing }, 527500);
  assert.deepEqual(getStripeFinanceMetadataViolations(balanceMetadata, 527500), []);
  assert.equal(balanceMetadata.charge_type, "remaining_balance");
  assert.equal(balanceMetadata.payment_sequence, "2");
  assert.equal(balanceMetadata.tax_cents, "27500");
});

test("regression: a pay-in-full plan is unchanged by the split", () => {
  const plan = getPaymentPlan("pay_in_full", 407700, "2026-08-15", 22424);
  assert.equal(plan.dueNowCents, 407700);
  assert.equal(plan.dueNowRentCents, 407700);
  assert.equal(plan.dueNowTaxCents, 22424);
  assert.equal(plan.remainingCents, 0);
  assert.equal(plan.remainingTaxCents, 0);
});

// --- The one that protects live money.
const legacyDepositBooking = {
  paymentOption: "deposit_50",
  bookingReference: "LEGACY001",
  pricing: {
    originalTotalCents: 1000000,
    dueNowCents: 555000,
    remainingCents: 445000,
    discountCents: 0,
    taxCents: 55000,
    taxCollectedCents: 55000,
    effectiveTotalCents: 1000000,
    breakdown: [{ key: "package_subtotal", amount: 10000 }],
    feeDetails: [],
    addOns: [],
  },
};

test("migration: a booking taken before the split charges its stored balance, untouched", () => {
  assert.equal(
    legacyDepositBooking.pricing.taxSplitVersion,
    undefined,
    "fixture must represent a pre-split booking",
  );

  assert.equal(
    getRemainingBalanceTaxCents(legacyDepositBooking, 445000),
    0,
    "a pre-split balance was quoted as rent only and must stay that way",
  );
  assert.equal(
    buildRemainingBalanceFinanceMetadata(legacyDepositBooking, 445000),
    null,
    "a pre-split balance charge must not be stamped with split finance metadata",
  );

  const session = {
    id: "cs_live_legacy",
    amount_subtotal: 555000,
    amount_total: 555000,
    total_details: { amount_discount: 0, amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: 500000, amount_total: 500000 },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: 55000, amount_total: 55000 },
      ],
    },
  };
  const pricing = getCheckoutPricingUpdate(legacyDepositBooking, session, [], allocate(session));
  assert.equal(pricing.remainingCents, 445000, "the pre-split balance formula must be preserved exactly");
  assert.equal(pricing.lodgingNetFactorSource, "deposit_not_netted");

  const totals = computeReceiptTotals({ ...legacyDepositBooking, pricing }, 1000000);
  assert.equal(totals.isPerPaymentReceipt, false, "pre-split bookings keep the receipt they were issued");
  assert.equal(totals.showsTwoTotals, true);
});

test("Hostaway payment status: says what is still owed, and stops saying it once paid", () => {
  const deposit = {
    paymentOption: "deposit_50",
    pricing: { remainingCents: 527500, remainingDueAt: "2026-08-14T16:00:00.000Z" },
  };
  assert.equal(
    getBookingPaymentStatusLabel(deposit),
    "Partial Payment, $5,275.00 due Aug 14, 2026",
  );

  const settled = { ...deposit, pricing: { ...deposit.pricing, remainingCents: 0 } };
  assert.equal(getBookingPaymentStatusLabel(settled), "Paid in Full");

  assert.equal(
    getBookingPaymentStatusLabel({ paymentOption: "pay_in_full", pricing: { remainingCents: 0 } }),
    "Paid in Full",
  );
});

test("Hostaway payment status: a missing due date still states the amount owed", () => {
  assert.equal(
    getBookingPaymentStatusLabel({ paymentOption: "deposit_50", pricing: { remainingCents: 527500 } }),
    "Partial Payment, $5,275.00 due",
  );
});

// ---------------------------------------------------------------------------
// Promotion codes on a deposit booking.
//
// Stripe can only discount the checkout session, which is payment one. Left
// alone, "10% off" plus a 50% deposit hands the guest 5% off their stay.
// ---------------------------------------------------------------------------

function discountedDepositSession({ rentCents, taxCents, discountCents }) {
  const subtotal = rentCents + taxCents;
  const total = subtotal - discountCents;
  const rentNet = Math.round(rentCents * (total / subtotal));
  return {
    id: "cs_live_promo",
    amount_subtotal: subtotal,
    amount_total: total,
    total_details: { amount_discount: discountCents, amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: rentCents, amount_total: rentNet },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: taxCents, amount_total: total - rentNet },
      ],
    },
  };
}

test("percentage promo on a deposit: the guest gets the full discount, evenly across both payments", () => {
  const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);
  const booking = depositBookingFromPlan(plan);
  const session = discountedDepositSession({
    rentCents: plan.dueNowRentCents,
    taxCents: plan.dueNowTaxCents,
    discountCents: 52750,
  });
  const discounts = [{ promotionCode: "SUMMER10", percentOff: 10, amountCents: 52750 }];
  const pricing = getCheckoutPricingUpdate(booking, session, discounts, allocate(session));

  assert.equal(pricing.dueNowCents, 474750, "deposit charge");
  assert.equal(pricing.remainingCents, 474750, "balance carries the same rate");
  assert.equal(pricing.dueNowCents, pricing.remainingCents, "an even split, not a fronted one");

  const reservationBefore = plan.originalTotalCents + plan.taxCents;
  assert.equal(
    pricing.dueNowCents + pricing.remainingCents,
    Math.round(reservationBefore * 0.9),
    "the guest receives the full 10% off the stay, not 10% off half of it",
  );
  assert.equal(pricing.remainingRentCents, 450000);
  assert.equal(pricing.remainingTaxCents, 24750, "tax follows the discounted rent");
  assert.equal(pricing.remainingDiscountCents, 52750);
});

test("percentage promo: the balance receipt names the code instead of just showing a smaller number", () => {
  const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);
  const booking = depositBookingFromPlan(plan);
  const session = discountedDepositSession({
    rentCents: plan.dueNowRentCents,
    taxCents: plan.dueNowTaxCents,
    discountCents: 52750,
  });
  const discounts = [{ promotionCode: "SUMMER10", percentOff: 10, amountCents: 52750 }];
  const pricing = getCheckoutPricingUpdate(booking, session, discounts, allocate(session));

  const paid = {
    ...booking,
    pricing: { ...pricing, remainingCents: 0, remainingPaidCents: 474750 },
    remainingPayment: { status: "paid", amountCents: 474750, taxCents: 24750, rentCents: 450000 },
  };
  const balance = computeReceiptTotals(paid, 0, "balance");

  assertPaymentReceiptFoots(balance);
  assert.equal(balance.pretaxSubtotalCents, 500000, "line item is the pre-discount rent");
  assert.deepEqual(balance.discountRows, [
    { label: "Promo Code: SUMMER10", meta: "10% off", amountCents: 50000 },
  ]);
  assert.equal(balance.subtotalCents, 450000);
  assert.equal(balance.collectedTaxCents, 24750);
  assert.equal(balance.amountPaidCents, 474750);

  const metadata = buildRemainingBalanceFinanceMetadata({ ...booking, pricing }, 474750);
  assert.deepEqual(getStripeFinanceMetadataViolations(metadata, 474750), []);
  assert.equal(metadata.discount_cents, "50000", "the balance charge reports what the code saved");
});

test("fixed-dollar promo on a deposit is NOT carried, or the guest would get it twice", () => {
  const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);
  const booking = depositBookingFromPlan(plan);
  const session = discountedDepositSession({
    rentCents: plan.dueNowRentCents,
    taxCents: plan.dueNowTaxCents,
    discountCents: 50000,
  });
  const discounts = [{ promotionCode: "SAVE500", amountOff: 50000, amountCents: 50000 }];
  const pricing = getCheckoutPricingUpdate(booking, session, discounts, allocate(session));

  assert.equal(pricing.remainingCents, 527500, "balance stands as quoted");
  assert.equal(
    pricing.dueNowCents + pricing.remainingCents,
    plan.originalTotalCents + plan.taxCents - 50000,
    "the guest gets exactly $500 off, once",
  );
});

test("no promo: nothing about the balance moves", () => {
  const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);
  const booking = depositBookingFromPlan(plan);
  const session = depositSession({ rentCents: plan.dueNowRentCents, taxCents: plan.dueNowTaxCents });
  const pricing = getCheckoutPricingUpdate(booking, session, [], allocate(session));

  assert.equal(pricing.remainingCents, 527500);
  assert.equal(pricing.remainingDiscountCents, 0);
  assert.deepEqual(pricing.remainingDiscountRows, []);
});

test("a pre-split deposit booking is untouched by promo carrying", () => {
  const discounts = [{ promotionCode: "SUMMER10", percentOff: 10, amountCents: 52750 }];
  const quote = getDepositBalanceQuote(legacyDepositBooking, discounts, 0.9);
  assert.equal(quote.remainingCents, 445000, "the stored balance is what the guest was quoted");
  assert.equal(quote.remainingDiscountCents, 0);
});


// ---------------------------------------------------------------------------
// Installment plans (2026-09-11): three payments, GuestD's stay.
// ---------------------------------------------------------------------------
function guestdPlanBooking(overrides = {}) {
  const plan = getPaymentPlan("deposit_50", 596800, "2027-09-03", 32824, { planId: "split_3" });
  return {
    bookingReference: "GUESTD27",
    paymentOption: "deposit_50",
    status: "deposit_paid",
    stripe: { paymentStatus: "paid", customerId: "cus_1" },
    pricing: {
      originalTotalCents: plan.originalTotalCents,
      dueNowCents: plan.dueNowCents,
      dueNowRentCents: plan.dueNowRentCents,
      dueNowTaxCents: plan.dueNowTaxCents,
      remainingCents: plan.remainingCents,
      remainingRentCents: plan.remainingRentCents,
      remainingTaxCents: plan.remainingTaxCents,
      remainingDueAt: plan.remainingDueAt,
      taxSplitVersion: plan.taxSplitVersion,
      taxCents: plan.taxCents,
      paymentPlanId: plan.paymentPlanId,
      paymentCount: plan.paymentCount,
      installments: plan.installments,
    },
    ...overrides,
  };
}

test("installment plan: getPaymentPlan splits 50/25/25 with the schedule attached", () => {
  const plan = getPaymentPlan("deposit_50", 596800, "2027-09-03", 32824, { planId: "split_3" });
  assert.equal(plan.paymentPlanId, "split_3");
  assert.equal(plan.paymentCount, 3);
  assert.equal(plan.dueNowRentCents + plan.dueNowTaxCents, 314812);
  assert.equal(plan.remainingCents, 314812);
  assert.equal(plan.installments.length, 2);
  assert.equal(plan.installments[0].amountCents, 157406);
  assert.equal(plan.installments[1].amountCents, 157406);
  assert.equal(plan.remainingDueAt, plan.installments[0].dueAt);
  // Legacy deposit still charges the day before check-in with no schedule.
  const legacy = getPaymentPlan("deposit_50", 596800, "2027-09-03", 32824);
  assert.equal(legacy.paymentPlanId, undefined);
  assert.equal(legacy.installments, undefined);
  assert.equal(legacy.remainingDueAt.slice(0, 10), "2027-09-02");
});

test("installment plan: split_3_equal splits into thirds at 120 and 60 days with a 33% label", () => {
  // GuestC's Sep 8-14 2027 option: $6,450 rent + $354.75 tax.
  const plan = getPaymentPlan("deposit_50", 645000, "2027-09-08", 35475, { planId: "split_3_equal" });
  assert.equal(plan.paymentPlanId, "split_3_equal");
  assert.equal(plan.paymentCount, 3);
  assert.equal(plan.label, "3 payments, 33% today");
  assert.equal(plan.dueNowRentCents + plan.dueNowTaxCents, 226825);
  assert.equal(plan.remainingCents, 453650);
  assert.equal(plan.installments[0].amountCents, 226825);
  assert.equal(plan.installments[1].amountCents, 226825);
  assert.equal(plan.installments[0].dueAt.slice(0, 10), "2027-05-11");
  assert.equal(plan.installments[1].dueAt.slice(0, 10), "2027-07-10");
  assert.equal(plan.remainingDueAt, plan.installments[0].dueAt);
  // The retired plan still builds for bookings already on it.
  const retired = getPaymentPlan("deposit_50", 596800, "2027-09-03", 32824, { planId: "split_3" });
  assert.equal(retired.label, "3 payments, 50% today");
});

test("installment plan: the charge loop takes payments in order and only when due", () => {
  const booking = guestdPlanBooking();
  assert.equal(getBookingPaymentCount(booking), 3);
  assert.equal(isRemainingBalanceDue(booking, new Date("2027-06-01T12:00:00Z")), false);
  const due = getDueInstallmentForBooking(booking, new Date("2027-06-06T12:00:00Z"));
  assert.equal(due.seq, 2);
  assert.equal(due.amountCents, 157406);
  // A declined card is not retried again that day or before 8 AM Central the
  // next day; the first hourly run at/after 8 AM may make attempt two.
  const failedOnce = guestdPlanBooking();
  failedOnce.pricing.installments = failedOnce.pricing.installments.map((i) => i.seq === 2 ? {
    ...i,
    attemptCount: 1,
    status: "failed",
    lastAttemptAt: "2027-06-06T16:00:00.000Z",
  } : i);
  assert.equal(getDueInstallmentForBooking(failedOnce, new Date("2027-06-06T20:00:00.000Z")), null);
  assert.equal(getDueInstallmentForBooking(failedOnce, new Date("2027-06-07T12:59:59.000Z")), null);
  assert.equal(getDueInstallmentForBooking(failedOnce, new Date("2027-06-07T13:00:00.000Z")).seq, 2);
  // Past its max attempts it waits for a human.
  const stuck = guestdPlanBooking();
  stuck.pricing.installments = stuck.pricing.installments.map((i) => i.seq === 2 ? { ...i, attemptCount: 3, status: "past_due" } : i);
  assert.equal(getDueInstallmentForBooking(stuck, new Date("2027-08-10T12:00:00Z")), null);
});

test("installment plan: paying payment 2 rolls the balance forward, paying 3 closes it", () => {
  const booking = guestdPlanBooking();
  const p2 = booking.pricing.installments[0];
  const first = buildInstallmentPaidUpdate(booking, p2, { amountCents: 157406, taxCents: p2.taxCents, paymentIntent: { id: "pi_2", currency: "usd" }, customerId: "cus_1", paymentMethodId: "pm_1" });
  assert.equal(first.fullyPaid, false);
  assert.equal(first.update["pricing.remainingCents"], 157406);
  assert.equal(first.update["pricing.remainingDueAt"], booking.pricing.installments[1].dueAt);
  assert.equal(first.update.remainingPayment.status, "installment_paid");
  assert.equal(first.update.status, "deposit_paid");
  const after2 = { ...booking, pricing: { ...booking.pricing, installments: first.update["pricing.installments"], remainingCents: 157406, remainingPaidCents: 157406 }, remainingPayment: first.update.remainingPayment };
  assert.equal(getDueInstallmentForBooking(after2, new Date("2027-08-05T12:00:00Z")).seq, 3);
  const p3 = after2.pricing.installments[1];
  const second = buildInstallmentPaidUpdate(after2, p3, { amountCents: 157406, taxCents: p3.taxCents, paymentIntent: { id: "pi_3", currency: "usd" }, customerId: "cus_1", paymentMethodId: "pm_1" });
  assert.equal(second.fullyPaid, true);
  assert.equal(second.update["pricing.remainingCents"], 0);
  assert.equal(second.update["pricing.remainingPaidCents"], 314812);
  assert.equal(second.update.remainingPayment.status, "paid");
  assert.equal(second.update.status, "paid");
});

test("installment plan: receipts, finance metadata, and the status label describe one payment at a time", () => {
  const booking = guestdPlanBooking();
  const p2 = booking.pricing.installments[0];
  const paid = buildInstallmentPaidUpdate(booking, p2, { amountCents: 157406, taxCents: p2.taxCents, paymentIntent: { id: "pi_2", currency: "usd" }, customerId: "cus_1", paymentMethodId: "pm_1" });
  const after2 = { ...booking, pricing: { ...booking.pricing, installments: paid.update["pricing.installments"], remainingCents: 157406 }, remainingPayment: paid.update.remainingPayment };
  const totals = computeReceiptTotals(after2, 0, "balance");
  assert.equal(totals.amountPaidCents, 157406);
  assert.equal(totals.collectedTaxCents, p2.taxCents);
  assert.equal(totals.paymentSequence, 2);
  assert.equal(totals.paymentCount, 3);
  const meta = buildRemainingBalanceFinanceMetadata(after2, 157406, p2);
  assert.equal(meta.payment_sequence, "2");
  assert.equal(meta.payment_count, "3");
  assert.deepEqual(getStripeFinanceMetadataViolations(meta, 157406), []);
  assert.match(getBookingPaymentStatusLabel(after2), /\$1,574\.06 due Aug 4, 2027 \(payment 3 of 3, \$1,574\.06 remaining\)/);
  const lines = buildPaymentScheduleLines(after2);
  assert.equal(lines.length, 3);
  assert.match(lines[0], /Payment 1 of 3: \$3,148\.12 paid at booking/);
  assert.match(lines[1], /Payment 2 of 3: \$1,574\.06 on Jun 5, 2027 \(paid\)/);
  assert.match(lines[2], /Payment 3 of 3: \$1,574\.06 on Aug 4, 2027 \(scheduled\)/);
});

test("legacy deposit bookings synthesize one installment and behave exactly as before", () => {
  const plan = getPaymentPlan("deposit_50", 100000, "2026-09-21", 5500);
  const booking = {
    paymentOption: "deposit_50",
    stripe: { paymentStatus: "paid" },
    pricing: { ...plan, remainingPaidCents: 0 },
    remainingPayment: {},
  };
  const list = getBookingInstallments(booking);
  assert.equal(list.length, 1);
  assert.equal(list[0].legacy, true);
  assert.equal(list[0].amountCents, plan.remainingCents);
  assert.equal(getBookingPaymentCount(booking), 2);
  assert.equal(isRemainingBalanceDue(booking, new Date("2026-09-19T12:00:00Z")), false);
  assert.equal(isRemainingBalanceDue(booking, new Date("2026-09-20T23:00:00Z")), true);
  assert.equal(getDueInstallmentForBooking(booking, new Date("2026-09-20T23:00:00Z")), null);
});


test("pay in full 120+ days out: 2.5% comes off the rent, tax follows, receipt names the savings", () => {
  const gross = 500000;
  const discount = Math.round(gross * 0.025);
  const tax = Math.round((gross - discount) * 0.055);
  const plan = getPaymentPlan("pay_in_full", gross, "2027-09-03", tax, { payInFullDiscountRate: 0.025 });
  assert.equal(plan.originalTotalCents, 500000);
  assert.equal(plan.payInFullDiscountCents, 12500);
  assert.equal(plan.dueNowRentCents, 487500);
  assert.equal(plan.discountCents, 12500);
  // After checkout settles: charge = net rent + tax, pricing carries the gross.
  const booking = {
    paymentOption: "pay_in_full",
    pricing: {
      originalTotalCents: 500000,
      payInFullDiscountCents: 12500,
      payInFullDiscountRate: 0.025,
      discountCents: 12500,
      dueNowCents: 487500 + tax,
      taxCents: tax,
      taxCollectedCents: tax,
      stripeCheckoutSubtotalCents: 487500 + tax,
      stripeCheckoutDiscountCents: 0,
      effectiveTotalCents: 487500 + tax,
    },
  };
  const totals = computeReceiptTotals(booking, 0, "");
  assert.equal(totals.subtotalCents, 487500);
  assert.equal(totals.preTaxDiscountCents, 12500);
  assert.equal(totals.discountRows.length, 1);
  assert.equal(totals.discountRows[0].label, "Pay in Full Savings");
  assert.equal(totals.discountRows[0].meta, "2.5% off");
  assert.equal(totals.discountRows[0].amountCents, 12500);
  // No discount when the rate is 0.
  const plain = getPaymentPlan("pay_in_full", gross, "2027-09-03", 27500);
  assert.equal(plain.discountCents, 0);
  assert.equal(plain.dueNowRentCents, 500000);
  assert.equal(plain.payInFullDiscountCents, undefined);
});

test("GuestD pays in full: 2.5% off the published price, coupon untouched, receipt rows exact", () => {
  // Checkout math as index.js does it: rack $8,500, published $5,968.
  const rack = 850000, published = 596800, promoBase = rack - published;
  const savings = Math.round(published * 0.025);                 // 14920
  const rentLine = rack - savings;                               // 835080
  const taxLine = Math.round(rentLine * 0.055);                  // 45929
  const coupon = Math.round(promoBase * 1.055);                  // 267126
  const charged = rentLine + taxLine - coupon;                   // 613883
  assert.equal(savings, 14920);
  assert.equal(charged, Math.round((published - savings) * 1.055));
  // Stripe splits the coupon across the two lines proportionally.
  const couponOnTax = Math.round(coupon * taxLine / (rentLine + taxLine));
  const taxCollected = taxLine - couponOnTax;
  const booking = {
    paymentOption: "pay_in_full",
    pricing: {
      originalTotalCents: rack,
      payInFullDiscountCents: savings,
      payInFullDiscountRate: 0.025,
      discountCents: savings + coupon,
      dueNowCents: charged,
      taxCents: taxLine,
      taxCollectedCents: taxCollected,
      stripeCheckoutSubtotalCents: rentLine + taxLine,
      stripeCheckoutDiscountCents: coupon,
      stripeDiscounts: [{ promotionCode: "SE-GUESTD27", amountOff: coupon, amountCents: coupon }],
      effectiveTotalCents: charged,
    },
  };
  const totals = computeReceiptTotals(booking, 0, "");
  assert.equal(totals.subtotalCents, charged - taxCollected);
  assert.equal(totals.preTaxDiscountCents, rack - (charged - taxCollected));
  assert.equal(totals.discountRows[0].label, "Pay in Full Savings");
  assert.equal(totals.discountRows[0].amountCents, 14920);
  assert.equal(totals.discountRows[1].label, "Promo Code: SE-GUESTD27");
  // Promo row = rack minus published, give or take Stripe's cent of rounding.
  assert.ok(Math.abs(totals.discountRows[1].amountCents - promoBase) <= 2, String(totals.discountRows[1].amountCents));
  assert.equal(totals.discountRows.reduce((s, r) => s + r.amountCents, 0), totals.preTaxDiscountCents);
});

// --- Regression: TESTRES04 (GuestD, 2026-09-16). The checkout_started
// document is built for the first time INSIDE the Stripe webhook, and from
// 2026-09-11 to 2026-09-16 that builder read promoCode / promoDiscountCents /
// paymentPlanConsent off a `payload` variable that did not exist, so every
// paid checkout threw ReferenceError, Stripe got a 500, and no Hostaway
// reservation or confirmation email was produced. Replays her real payload.
test("checkout_started document builds from a promo + installment payload without throwing", () => {
  const docSandbox = new Function(
    `const FieldValue = { serverTimestamp: () => "__SERVER_TS__", delete: () => "__DELETE__" };
     function getBookingStayTimes() { return { checkInTime: "4:00 PM", checkOutTime: "10:00 AM" }; }
     ${["numberOrZero", "normalizeBookingSeason", "buildCheckoutStartedBookingDocument"].map(extract).join("\n")}
     return { buildCheckoutStartedBookingDocument };`,
  )();
  const payload = {
    bookingReference: "TESTRES04", season: "summer", packageId: "signature",
    checkIn: "2027-09-03", checkOut: "2027-09-07", nights: 4, guests: 16, adults: 10, children: 6, pets: 0,
    addOns: [], addOnMeta: {},
    customer: { firstName: "GuestD", lastName: "LastD", email: "guest@example.com", phone: "" },
    pricing: { breakdown: [{ key: "package_subtotal", amount: 8500 }], feeDetails: [], addOns: [] },
    plan: {
      paymentOption: "deposit_50", originalTotalCents: 596800, taxCents: 32824,
      dueNowCents: 298400, dueNowRentCents: 298400, dueNowTaxCents: 16412,
      remainingCents: 314812, remainingRentCents: 298400, remainingTaxCents: 16412,
      discountCents: 0, remainingDueAt: "2027-06-05T20:00:00.000Z", taxSplitVersion: 2,
      paymentPlanId: "split_3", paymentCount: 3,
      installments: [
        { seq: 2, amountCents: 157406, status: "scheduled" },
        { seq: 3, amountCents: 157406, status: "scheduled" },
      ],
      promoCode: "SE-GUESTD27", promoDiscountCents: 253200,
    },
    taxCents: 32824, grandTotalCents: 629624, siteBaseUrl: "https://schliesmannestates.com",
    promoCode: "SE-GUESTD27", promoDiscountCents: 253200,
    paymentPlanConsent: { accepted: true, planId: "split_3", termsVersion: "2026-09-11" },
  };
  const doc = docSandbox.buildCheckoutStartedBookingDocument(payload);
  assert.equal(doc.status, "checkout_started");
  assert.equal(doc.pricing.promoCode, "SE-GUESTD27");
  assert.equal(doc.pricing.promoDiscountCents, 253200);
  assert.equal(doc.pricing.paymentPlanId, "split_3");
  assert.equal(doc.pricing.paymentCount, 3);
  assert.equal(doc.pricing.installments.length, 2);
  assert.deepEqual(doc.paymentPlanConsent, payload.paymentPlanConsent);
  assert.equal(doc.pricing.grandTotalCents, 629624);

  // A pay-in-full payload with none of the promo/plan fields still builds.
  const plain = docSandbox.buildCheckoutStartedBookingDocument({
    ...payload, promoCode: undefined, promoDiscountCents: undefined, paymentPlanConsent: undefined,
    plan: { paymentOption: "pay_in_full", originalTotalCents: 596800, dueNowCents: 596800, remainingCents: 0, discountCents: 0 },
  });
  assert.equal(plain.pricing.promoCode, null);
  assert.equal(plain.pricing.promoDiscountCents, null);
  assert.equal(plain.paymentPlanConsent, null);
});


// --- TESTRES04 in Hostaway. A 3-pay promo booking must reach Hostaway as ONE
// reservation: net rent for the whole stay, tax for the whole stay, and a
// tax-inclusive totalPrice, so Rental Revenue and Sales tax tie on the owner
// statement and the guest's balance due equals what the plan will charge.
test("split deposit with a netted promo: Hostaway gets whole-stay net rent, whole-stay tax, tax-inclusive total", () => {
  const booking = {
    paymentOption: "deposit_50",
    guests: 16,
    children: 6,
    pricing: {
      originalTotalCents: 596800,
      taxSplitVersion: 2,
      paymentPlanId: "split_3",
      paymentCount: 3,
      promoCode: "SE-GUESTD27",
      promoDiscountCents: 253200,
      // Written by getCheckoutPricingUpdate for PAYMENT ONE
      taxCents: 16412,
      taxCollectedCents: 16412,
      lodgingCollectedCents: 298400,
      lodgingNetFactor: 1,
      lodgingNetFactorSource: "line_items",
      effectiveTotalCents: 596800,
      reservationTotalCents: 629624,
      remainingRentCents: 298400,
      remainingTaxCents: 16412,
      breakdown: [{ key: "package_subtotal", label: "Package Subtotal", amount: 8500 }],
      feeDetails: [],
      pricedAddOns: [],
    },
  };
  const finance = getHostawayReservationFinance(booking);
  assert.equal(finance.split, true);
  assert.equal(finance.lodgingNetCents, 596800);
  assert.equal(finance.taxCents, 32824);
  assert.equal(finance.totalPriceCents, 629624);

  const fields = buildHostawayFinanceFields(booking);
  const byName = Object.fromEntries(fields.map((f) => [f.name, f.total]));
  assert.equal(byName.baseRate, 5968);
  assert.equal(byName.salesTax, 328.24);
  assert.equal(getHostawayFinanceFieldVariance(fields, finance.totalPriceCents / 100).varianceDollars, 0);
});

test("split deposit, no promo, with a cleaning fee: promo-free netting leaves every line at gross and still ties", () => {
  const booking = {
    paymentOption: "deposit_50",
    pricing: {
      originalTotalCents: 447600,
      taxSplitVersion: 2,
      taxCents: 12309,
      taxCollectedCents: 12309,
      lodgingCollectedCents: 223800,
      lodgingNetFactor: 1,
      effectiveTotalCents: 447600,
      remainingRentCents: 223800,
      remainingTaxCents: 12309,
      breakdown: [{ key: "package_subtotal", amount: 4081 }],
      feeDetails: [{ key: "cleaning_fee", label: "Cleaning fee", totalPrice: 395 }],
      pricedAddOns: [],
    },
  };
  const finance = getHostawayReservationFinance(booking);
  const fields = buildHostawayFinanceFields(booking);
  const byName = Object.fromEntries(fields.map((f) => [f.name, f.total]));
  assert.equal(byName.baseRate, 4081);
  assert.equal(byName.cleaningFee, 395);
  assert.equal(byName.salesTax, 246.18);
  assert.equal(getHostawayFinanceFieldVariance(fields, finance.totalPriceCents / 100).varianceDollars, 0);
});

test("pay in full is untouched by the split-deposit finance view", () => {
  const booking = {
    paymentOption: "pay_in_full",
    pricing: { effectiveTotalCents: 430124, originalTotalCents: 407700, taxCents: 22424, taxCollectedCents: 22424 },
  };
  const finance = getHostawayReservationFinance(booking);
  assert.equal(finance.split, false);
  assert.equal(finance.totalPriceCents, 430124);
  assert.equal(finance.taxCents, 22424);
});

// ---------------------------------------------------------------------------
// Version 3 finance metadata (2026-09-18 brief): one set of numbers per charge.
// ---------------------------------------------------------------------------

// TESTRES01, GuestA LastA. Real charge py_TEST_PLACEHOLDER, promo
// SE-GUESTA, 3 nights Signature at $0 + $250 cleaning fee, charged $263.75.
// The $2,103.00 lodging came off; the $250.00 per-stay fee stayed inside the
// taxable base (brief test case 6).
const lastaSession = {
  id: "cs_live_lasta",
  amount_subtotal: 248242,
  amount_total: 26375,
  total_details: { amount_discount: 221867, amount_tax: 0 },
  line_items: {
    data: [
      { description: "Nick Lake Lodge Reservation", amount_subtotal: 235300, amount_total: 25000 },
      { description: "Sales Tax (WI 5.5%)", amount_subtotal: 12942, amount_total: 1375 },
    ],
  },
};
const lastaBooking = {
  paymentOption: "pay_in_full",
  pricing: {
    originalTotalCents: 235300,
    dueNowCents: 235300,
    taxCents: 12942,
    breakdown: [{ key: "package_subtotal", amount: 2353 }, { key: "add_ons_subtotal", amount: 0 }],
    feeDetails: [],
    addOns: [],
  },
};
const LASTA_DISCOUNTS = [{ couponName: "SE-GUESTA", amountCents: 221867 }];
// The metadata exactly as Stripe holds it on that charge today (quote-time
// plan, version 2 additions), so the patch is exercised against real chunks.
function lastaChargeMetadata() {
  const metadata = {
    booking_reference: "TESTRES01",
    payment_option: "pay_in_full",
    original_total_cents: "235300",
    due_now_cents: "26375",
    remaining_cents: "0",
    discount_cents: "210300",
    tax_cents: "1375",
    due_now_rent_cents: "235300",
    due_now_tax_cents: "12942",
    remaining_rent_cents: "0",
    remaining_tax_cents: "0",
    tax_split_version: "2",
    grand_total_cents: "26375",
    gross_discount_cents: "221867",
    gross_tax_cents: "12942",
    finance_metadata_version: "2",
  };
  addChunkedMetadataValue(metadata, "booking_payload", {
    bookingReference: "TESTRES01",
    season: "summer",
    packageId: "signature",
    pricing: {
      pricing: { finalTotal: 2353 },
      breakdown: [{ label: "Package Subtotal", key: "package_subtotal", amount: 2353, perPerson: null }],
      feeDetails: [],
      addOns: [],
    },
    plan: {
      paymentOption: "pay_in_full", label: "Payment", originalTotalCents: 235300, taxCents: 12942,
      dueNowCents: 235300, dueNowRentCents: 235300, dueNowTaxCents: 12942,
      remainingCents: 0, remainingRentCents: 0, remainingTaxCents: 0, discountCents: 0,
      remainingDueAt: "", taxSplitVersion: 2,
    },
    taxCents: 12942,
    grandTotalCents: 248242,
    siteBaseUrl: "https://schliesmannestates.com",
  });
  return metadata;
}

function assertV3Invariants(metadata, chargeCents) {
  assert.deepEqual(getStripeFinanceMetadataViolations(metadata, chargeCents), []);
  const n = (key) => Number(metadata[key]);
  assert.equal(n("grand_total_cents"), n("discounted_subtotal_cents") + n("tax_cents"));
  assert.ok(Math.abs(n("tax_cents") - Math.round(n("discounted_subtotal_cents") * 0.055)) <= 2);
  assert.equal(n("due_now_cents"), n("due_now_rent_cents") + n("due_now_tax_cents"));
  assert.equal(n("remaining_cents"), n("remaining_rent_cents") + n("remaining_tax_cents"));
}

test("v3 case 1, full payment, no promo: every split key foots and nothing else moves", () => {
  const pricing = getCheckoutPricingUpdate(lastcBooking, lastcSession, [], allocate(lastcSession));
  const metadata = buildStripeFinanceMetadata(pricing, 430124, [], { remaining: { totalCents: 0, rentCents: 0, taxCents: 0 } });
  assert.equal(metadata.due_now_rent_cents, "407700");
  assert.equal(metadata.due_now_tax_cents, "22424");
  assert.equal(metadata.remaining_cents, "0");
  assert.equal(metadata.quoted_coupon_cents, "0");
  assert.equal(metadata.quoted_tax_cents, "22424", "no promo: quoted tax equals collected tax");
  assertV3Invariants(metadata, 430124);
});

test("v3 case 2, LastA TESTRES01: the charge tells one story, and the old one is unset", () => {
  const pricing = getCheckoutPricingUpdate(lastaBooking, lastaSession, LASTA_DISCOUNTS, allocate(lastaSession));
  const metadata = buildStripeFinanceMetadata(pricing, 26375, LASTA_DISCOUNTS, { remaining: { totalCents: 0, rentCents: 0, taxCents: 0 } });

  assert.equal(metadata.promo_code, "SE-GUESTA");
  assert.equal(metadata.original_subtotal_cents, "235300");
  assert.equal(metadata.discount_cents, "210300");
  assert.equal(metadata.discounted_subtotal_cents, "25000", "the $250 cleaning fee stays in the taxable base");
  assert.equal(metadata.tax_cents, "1375");
  assert.equal(metadata.grand_total_cents, "26375");
  assert.equal(metadata.due_now_rent_cents, "25000", "was 235300");
  assert.equal(metadata.due_now_tax_cents, "1375", "was 12942");
  assert.equal(metadata.quoted_tax_cents, "12942");
  assert.equal(metadata.quoted_coupon_cents, "221867");
  assertV3Invariants(metadata, 26375);

  // The record Stripe actually held before the fix fails the new invariants.
  const before = lastaChargeMetadata();
  const stale = { ...before, discounted_subtotal_cents: "25000" };
  const violations = getStripeFinanceMetadataViolations(stale, 26375);
  assert.ok(violations.some((v) => /due_now_rent_cents/.test(v)), "235300 + 12942 !== 26375 is caught");

  // The update payload unsets every retired key and patches the plan in place.
  const update = buildStripeFinanceMetadataUpdate(metadata);
  assert.equal(update.gross_discount_cents, "");
  assert.equal(update.gross_tax_cents, "");
  assert.equal(update.original_total_cents, "");
  assert.equal(update.finance_metadata_version, "3");

  const payload = readChunkedMetadataValue(before, "booking_payload");
  const patched = patchBookingPayloadFinance(payload, metadata, pricing);
  assert.equal(patched.plan.taxCents, 1375);
  assert.equal(patched.plan.dueNowCents, 26375);
  assert.equal(patched.plan.dueNowRentCents, 25000);
  assert.equal(patched.plan.dueNowTaxCents, 1375);
  assert.equal(patched.plan.discountCents, 210300);
  assert.equal(patched.plan.originalTotalCents, 235300, "list price is still the list price");
  assert.equal(patched.pricing.pricing.finalTotal, 250);
  assert.equal(patched.taxCents, 1375);
  assert.equal(patched.grandTotalCents, 26375);
  assert.equal(patched.plan.dueNowRentCents + patched.plan.dueNowTaxCents, patched.plan.dueNowCents);

  const chunkUpdate = buildChunkedMetadataUpdate(before, "booking_payload", patched, update);
  assert.ok(chunkUpdate, "fits under the 50-key cap");
  const merged = { ...before, ...update, ...chunkUpdate };
  for (const [key, value] of Object.entries(merged)) if (value === "") delete merged[key];
  const roundTrip = readChunkedMetadataValue(merged, "booking_payload");
  assert.deepEqual(roundTrip.plan, patched.plan, "the re-chunked payload reads back intact");
  assert.equal(merged.gross_tax_cents, undefined);
  assert.equal(merged.original_total_cents, undefined);
  assert.equal(Number(roundTrip.plan.dueNowTaxCents), Number(merged.tax_cents), "plan agrees with the top-level field");
  assert.ok(Object.keys(merged).length <= 50);
});

test("v3 case 3, deposit plus balance with a promo: remaining tax is post-promo", () => {
  const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);
  const booking = depositBookingFromPlan(plan);
  const session = discountedDepositSession({
    rentCents: plan.dueNowRentCents,
    taxCents: plan.dueNowTaxCents,
    discountCents: 52750,
  });
  const discounts = [{ promotionCode: "SUMMER10", percentOff: 10, amountCents: 52750 }];
  const pricing = getCheckoutPricingUpdate(booking, session, discounts, allocate(session));
  const metadata = buildStripeFinanceMetadata(pricing, session.amount_total, discounts, {
    originalSubtotalCents: pricing.dueNowRentCents,
    chargeType: "deposit",
    paymentSequence: 1,
    paymentCount: 2,
    remaining: { totalCents: pricing.remainingCents, rentCents: pricing.remainingRentCents, taxCents: pricing.remainingTaxCents },
  });
  assert.equal(metadata.remaining_rent_cents, "450000", "not the 500000 quoted before the promo");
  assert.equal(metadata.remaining_tax_cents, "24750");
  assert.equal(metadata.remaining_cents, "474750");
  assert.equal(metadata.due_now_rent_cents, "450000");
  assert.equal(metadata.due_now_tax_cents, "24750");
  assertV3Invariants(metadata, 474750);
  assert.equal(
    Number(metadata.due_now_tax_cents) + Number(metadata.remaining_tax_cents),
    Math.round(900000 * 0.055),
    "the two tax portions sum to tax on the discounted stay",
  );

  const payloadMetadata = {};
  addChunkedMetadataValue(payloadMetadata, "booking_payload", { plan, pricing: { pricing: { finalTotal: 10000 } }, taxCents: 55000, grandTotalCents: 1055000 });
  const patched = patchBookingPayloadFinance(readChunkedMetadataValue(payloadMetadata, "booking_payload"), metadata, pricing);
  assert.equal(patched.plan.remainingRentCents, 450000);
  assert.equal(patched.plan.remainingTaxCents, 24750);
  assert.equal(patched.plan.taxCents, 49500, "whole-stay tax, post-promo");
  assert.equal(patched.plan.discountCents, 50000 + 52750, "this charge's pre-tax discount plus the balance's carried coupon");
  assert.equal(patched.pricing.pricing.finalTotal, 9000);
});

test("v3 case 4, 100 percent promo: tax is 0 and the record still writes and foots", () => {
  const compSession = {
    id: "cs_live_comp",
    amount_subtotal: 248242,
    amount_total: 0,
    total_details: { amount_discount: 248242, amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: 235300, amount_total: 0 },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: 12942, amount_total: 0 },
      ],
    },
  };
  const discounts = [{ couponName: "SE-COMP", amountCents: 248242 }];
  const pricing = getCheckoutPricingUpdate(lastaBooking, compSession, discounts, allocate(compSession));
  const metadata = buildStripeFinanceMetadata(pricing, 0, discounts, { remaining: { totalCents: 0, rentCents: 0, taxCents: 0 } });
  assert.equal(metadata.tax_cents, "0");
  assert.equal(metadata.due_now_tax_cents, "0");
  assert.equal(metadata.discounted_subtotal_cents, "0");
  assert.equal(metadata.discount_cents, "235300");
  assertV3Invariants(metadata, 0);
  const totals = computeReceiptTotals({ ...lastaBooking, pricing });
  assert.equal(totals.collectedTaxCents, 0, "the receipt still carries a tax line, at $0.00");
});

test("v3 case 5, promo with taxable add-ons: add-ons sit inside the discounted base", () => {
  // LastC's stay ($3,777 + $300 add-ons) with a 10% code. Stripe takes the
  // coupon proportionally off the rent line (which already includes add-ons)
  // and the tax line.
  const session = {
    id: "cs_live_addons_promo",
    amount_subtotal: 430124,
    amount_total: 387112,
    total_details: { amount_discount: 43012, amount_tax: 0 },
    line_items: {
      data: [
        { description: "Nick Lake Lodge Reservation", amount_subtotal: 407700, amount_total: 366930 },
        { description: "Sales Tax (WI 5.5%)", amount_subtotal: 22424, amount_total: 20182 },
      ],
    },
  };
  const discounts = [{ promotionCode: "SAVE10", percentOff: 10, amountCents: 43012 }];
  const pricing = getCheckoutPricingUpdate(lastcBooking, session, discounts, allocate(session));
  const metadata = buildStripeFinanceMetadata(pricing, 387112, discounts, { remaining: { totalCents: 0, rentCents: 0, taxCents: 0 } });
  assert.equal(metadata.discounted_subtotal_cents, "366930", "$3,669.30 = 90% of rent + add-ons");
  assert.equal(metadata.tax_cents, "20182", "5.5% of the discounted base, add-ons included");
  assertV3Invariants(metadata, 387112);
});

test("v3 invariants: the tax-rate check catches a quote-time tax on a post-promo base", () => {
  const bad = {
    discounted_subtotal_cents: "25000",
    tax_cents: "12942",
    grand_total_cents: "37942",
    due_now_cents: "37942",
    due_now_rent_cents: "25000",
    due_now_tax_cents: "12942",
  };
  const violations = getStripeFinanceMetadataViolations(bad, 37942);
  assert.ok(violations.some((v) => /5\.5%/.test(v)), violations.join("; "));
  // A penny of Stripe rounding is not a violation.
  const rounding = { discounted_subtotal_cents: "473934", tax_cents: "26067", grand_total_cents: "500001" };
  assert.deepEqual(getStripeFinanceMetadataViolations(rounding, 500001), []);
});

test("v3 chunk rewrite: shrinking payloads blank the leftover chunk, and a full object is left alone", () => {
  const existing = {};
  addChunkedMetadataValue(existing, "booking_payload", { plan: { note: "x".repeat(900) } });
  assert.equal(existing.booking_payload_chunks, "3");
  const update = buildChunkedMetadataUpdate(existing, "booking_payload", { plan: { note: "short" } }, {});
  assert.equal(update.booking_payload_chunks, "1");
  assert.equal(update.booking_payload_1, "", "stale chunk unset");
  assert.equal(update.booking_payload_2, "", "stale chunk unset");

  const full = {};
  for (let i = 0; i < 49; i += 1) full[`k${i}`] = "v";
  addChunkedMetadataValue(full, "booking_payload", { plan: { a: 1 } });
  assert.equal(Object.keys(full).length, 51);
  assert.equal(buildChunkedMetadataUpdate(full, "booking_payload", { plan: { a: 1, b: "y".repeat(460) } }, {}), null, "would exceed 50 keys, so the caller writes finance fields alone");
  // Retiring three keys makes room: the same rewrite fits once the update carries the clears.
  const clears = { gross_discount_cents: "", gross_tax_cents: "", original_total_cents: "" };
  const withRetired = { ...full, gross_discount_cents: "1", gross_tax_cents: "1", original_total_cents: "1" };
  delete withRetired.k48; delete withRetired.k47; delete withRetired.k46;
  assert.ok(buildChunkedMetadataUpdate(withRetired, "booking_payload", { plan: { a: 1, b: "y".repeat(460) } }, clears));
});


// ---------------------------------------------------------------------------
// Comped add-ons on promo stays (2026-09-30): GuestC's returning-guest codes
// comp Early Check-In AND Late Check-Out; GuestE's comps Early Check-In only.
// ---------------------------------------------------------------------------
test("promo comps: early check-in and late checkout match by flag, nothing else does", () => {
  const early = { id: "early_check_in", title: "Early Check-In" };
  const late = { id: "late-checkout", title: "Late Check-Out", itineraryTitle: "Late Check Out" };
  const chef = { id: "private_chef", title: "Private Chef" };
  const guestc = { compEarlyCheckIn: true, compLateCheckOut: true };
  const gueste = { compEarlyCheckIn: true };
  const plain = {};
  assert.equal(isPromoCompedAddOn(early, guestc), true);
  assert.equal(isPromoCompedAddOn(late, guestc), true);
  assert.equal(isPromoCompedAddOn(chef, guestc), false);
  assert.equal(isPromoCompedAddOn(early, gueste), true);
  assert.equal(isPromoCompedAddOn(late, gueste), false);
  assert.equal(isPromoCompedAddOn(early, plain), false);
  assert.equal(isPromoCompedAddOn(early, null), false);
  assert.equal(promoStayCompsAddOns(guestc), true);
  assert.equal(promoStayCompsAddOns(gueste), true);
  assert.equal(promoStayCompsAddOns(plain), false);
  assert.equal(promoStayCompsAddOns(null), false);
});

test("GuestC's published prices land on her all-in totals to the cent", () => {
  // $1,075/night x 6 tax-inclusive = $6,450; August 10% more = $7,095.
  for (const [published, allIn] of [[611374, 645000], [672512, 709500]]) {
    const tax = Math.round(published * 0.055);
    assert.equal(published + tax, allIn);
  }
  // Three equal payments on the September option: $2,150.00 / $2,150.01 / $2,149.99.
  const plan = getPaymentPlan("deposit_50", 611374, "2027-09-08", 33626, { planId: "split_3_equal" });
  assert.equal(plan.dueNowRentCents + plan.dueNowTaxCents, 215000);
  assert.equal(plan.installments[0].amountCents + plan.installments[1].amountCents, 430000);
  assert.equal(plan.installments[0].dueAt.slice(0, 10), "2027-05-11");
  assert.equal(plan.installments[1].dueAt.slice(0, 10), "2027-07-10");
});

// Renders the real receipt template for each payment context and asserts the
// closing column adds up on the page, not just in computeReceiptTotals.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const src = readFileSync(new URL("./index.js", import.meta.url), "utf8");
function extract(name) {
  const start = src.indexOf(`\nfunction ${name}(`);
  if (start === -1) throw new Error(`function ${name} not found`);
  const end = src.indexOf("\n}\n", start);
  return src.slice(start + 1, end + 3);
}
const NAMES = [
  "numberOrZero", "formatUsdFromCents", "getBookingCollectedTaxCents",
  "getPaymentPlanDiscountCents", "getReceiptPromoDiscountRows", "computeReceiptTotals",
  "buildReservationReceiptPdfHtml", "getPaymentPlan",
];
const preamble = `
const TAX_SPLIT_VERSION = 2;
const BOOKING_TIME_ZONE = "America/Chicago";
function escapeAlertHtml(v){ return String(v ?? ""); }
function formatReceiptAmount(c){ return formatUsdFromCents(c); }
function formatFullDate(){ return "August 15, 2026"; }
function formatShortDate(){ return "8/11/26"; }
function toIsoDateInBookingZone(){ return "2026-08-11"; }
function getCustomerName(){ return "Test Guest"; }
function getGuestStayLabel(){ return "Summer Week"; }
function getSeasonLabel(){ return "Summer"; }
function getPackageLabel(){ return "Signature"; }
function getPaymentOptionLabel(){ return "50% Deposit"; }
function getPaymentTypeLabel(){ return "Visa"; }
function getBookingStayTimes(){ return { checkInTimeLabel: "4:00 PM", checkOutTimeLabel: "10:00 AM" }; }
function getBookingAddOnMetaEntries(){ return []; }
function getBookingPricedAddOns(){ return []; }
function getReceiptAddOnMetaLines(){ return []; }
function getReceiptPackageFeatureGroups(){ return []; }
function getReceiptPackageTotalCents(b){ return numberOrZero(b?.pricing?.originalTotalCents); }
function isSignatureBooking(){ return false; }
function isSummerBooking(){ return true; }
function parseIsoDate(){ return null; }
function getCheckInDateTimeUtc(){ return new Date("2026-08-15T16:00:00Z"); }
`;
const sandbox = new Function(`${preamble}\n${NAMES.map(extract).join("\n")}\nreturn { ${NAMES.join(", ")} };`)();
const { buildReservationReceiptPdfHtml, getPaymentPlan } = sandbox;

const money = (html) => (html.match(/\$[\d,]+\.\d{2}/g) || []);
function closingRows(html) {
  const grab = (label) => {
    const i = html.indexOf(label);
    assert.notEqual(i, -1, `receipt must contain a ${label} row`);
    const after = html.slice(i, i + 600);
    const m = after.match(/\$[\d,]+\.\d{2}/);
    return Number(m[0].replace(/[$,]/g, "")) * 100;
  };
  return { subtotal: grab("Subtotal"), tax: grab("WI Sales Tax"), paid: grab("Amount Paid") };
}

const plan = getPaymentPlan("deposit_50", 1000000, "2026-08-15", 55000);
const base = {
  bookingReference: "DEPOSIT01",
  paymentOption: "deposit_50",
  checkIn: "2026-08-15",
  checkOut: "2026-08-22",
  customer: { firstName: "Test", email: "t@example.com" },
  pricing: {
    originalTotalCents: 1000000,
    dueNowCents: 527500,
    remainingCents: 527500,
    discountCents: 0,
    dueNowRentCents: 500000,
    dueNowTaxCents: 27500,
    remainingRentCents: 500000,
    remainingTaxCents: 27500,
    taxSplitVersion: 2,
    taxCents: 27500,
    taxCollectedCents: 27500,
    reservationTotalCents: 1055000,
    breakdown: [{ key: "package_subtotal", amount: 10000 }],
    feeDetails: [], addOns: [], pricedAddOns: [],
  },
};

test("deposit receipt: the printed column adds up and shows one total", () => {
  const html = buildReservationReceiptPdfHtml(base, { payment: "deposit" });
  const rows = closingRows(html);
  assert.equal(rows.subtotal + rows.tax, rows.paid);
  assert.equal(rows.paid, 527500);
  assert.equal(html.includes("Booking Total"), false, "no competing total on the page");
  assert.equal(html.includes("Paid Today"), false);
  assert.ok(html.includes("Reservation total $10,550.00, payment 1 of 2"));
});

test("balance receipt: prints its own amount, not the deposit's", () => {
  const paid = {
    ...base,
    pricing: { ...base.pricing, remainingCents: 0, remainingPaidCents: 527500 },
    remainingPayment: { status: "paid", amountCents: 527500, taxCents: 27500, rentCents: 500000 },
  };
  const html = buildReservationReceiptPdfHtml(paid, { payment: "balance" });
  const rows = closingRows(html);
  assert.equal(rows.subtotal + rows.tax, rows.paid);
  assert.equal(rows.paid, 527500);
  assert.ok(html.includes("Reservation total $10,550.00, payment 2 of 2"));
  assert.equal(html.includes("Booking Total"), false);
});

test("the tax row is never suppressed, even at zero", () => {
  const comp = {
    ...base,
    pricing: { ...base.pricing, dueNowCents: 0, dueNowTaxCents: 0, taxCollectedCents: 0, dueNowRentCents: 0 },
  };
  const html = buildReservationReceiptPdfHtml(comp, { payment: "deposit" });
  assert.ok(html.includes("WI Sales Tax"));
  assert.ok(money(html).includes("$0.00"));
});

test("regression: a pay-in-full receipt keeps its itemization and foots", () => {
  const full = {
    bookingReference: "TESTRES03",
    paymentOption: "pay_in_full",
    checkIn: "2026-08-15",
    checkOut: "2026-08-22",
    customer: { firstName: "GuestC", email: "m@example.com" },
    pricing: {
      originalTotalCents: 407700,
      dueNowCents: 430124,
      remainingCents: 0,
      discountCents: 0,
      taxCents: 22424,
      taxCollectedCents: 22424,
      breakdown: [{ key: "package_subtotal", amount: 3777 }],
      feeDetails: [], addOns: [], pricedAddOns: [],
    },
  };
  const html = buildReservationReceiptPdfHtml(full);
  const rows = closingRows(html);
  assert.equal(rows.subtotal + rows.tax, rows.paid);
  assert.equal(rows.paid, 430124);
  assert.equal(html.includes("Lodging, this payment"), false, "full payments keep the itemized breakdown");
  assert.equal(html.includes("Reservation total"), false, "no per-payment context on a single-payment receipt");
});

test("discounted balance receipt: the promo prints as its own row and the column still adds up", () => {
  const discounted = {
    ...base,
    pricing: {
      ...base.pricing,
      remainingCents: 0,
      remainingPaidCents: 474750,
      remainingRentCents: 450000,
      remainingTaxCents: 24750,
      remainingRentGrossCents: 500000,
      remainingTaxGrossCents: 27500,
      remainingDiscountCents: 52750,
      remainingDiscountRows: [
        { label: "Promo Code: SUMMER10", meta: "10% off", amountCents: 50000 },
      ],
      reservationTotalCents: 949500,
    },
    remainingPayment: { status: "paid", amountCents: 474750, taxCents: 24750, rentCents: 450000 },
  };

  const html = buildReservationReceiptPdfHtml(discounted, { payment: "balance" });
  const rows = closingRows(html);
  assert.equal(rows.subtotal + rows.tax, rows.paid);
  assert.equal(rows.paid, 474750);
  assert.equal(rows.subtotal, 450000);
  assert.ok(html.includes("Promo Code: SUMMER10"), "the guest sees which code was applied");
  assert.ok(html.includes("10% off"));
  assert.ok(html.includes("Reservation total $9,495.00, payment 2 of 2"));
});

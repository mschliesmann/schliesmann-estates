import assert from "node:assert/strict";
import test from "node:test";
import {
  PAYMENT_PLAN_CATALOG,
  buildPaymentPlanSchedule,
  daysUntilCheckIn,
  getEligiblePaymentPlanIds,
  isInstallmentAttemptEligible,
  getNextDueInstallment,
  getPayInFullDiscountRate,
  scaleInstallments,
  sumUnpaidInstallmentCents,
} from "./payment-plans.js";

// GuestD: Sep 3 2027 check-in, 3pm Central = 20:00 UTC (CDT).
const CHECK_IN_UTC = new Date(Date.UTC(2027, 8, 3, 20, 0, 0));
const CHECK_IN_DATE = new Date(Date.UTC(2027, 8, 3));
const centralDayBeforeCheckIn = (days) => new Date(CHECK_IN_DATE.getTime() - days * 86400000 + 17 * 60 * 60 * 1000);

test("split_3 on GuestD's stay foots to the cent and lands on Jun 5 / Aug 4", () => {
  const schedule = buildPaymentPlanSchedule({
    planId: "split_3",
    rentCents: 596800,
    taxCents: 32824,
    checkInDateTimeUtc: CHECK_IN_UTC,
  });
  assert.equal(schedule.paymentCount, 3);
  assert.equal(schedule.depositCents, 314812);
  assert.equal(schedule.installments.length, 2);
  assert.equal(schedule.installments[0].amountCents, 157406);
  assert.equal(schedule.installments[1].amountCents, 157406);
  assert.equal(schedule.depositCents + schedule.remainingCents, 629624);
  assert.equal(schedule.installments[0].dueAt.slice(0, 10), "2027-06-05");
  assert.equal(schedule.installments[1].dueAt.slice(0, 10), "2027-08-04");
  assert.equal(schedule.installments[0].seq, 2);
  assert.equal(schedule.installments[1].label, "Payment 3 of 3");
});

// GuestC: Sep 8 2027 check-in, 6 nights at $1,075 = $6,450 rent + $354.75 tax.
const GUESTC_CHECK_IN_UTC = new Date(Date.UTC(2027, 8, 8, 20, 0, 0));

test("split_3_equal on GuestC's stay: three equal payments, 120 and 60 days out", () => {
  const schedule = buildPaymentPlanSchedule({
    planId: "split_3_equal",
    rentCents: 645000,
    taxCents: 35475,
    checkInDateTimeUtc: GUESTC_CHECK_IN_UTC,
  });
  assert.equal(schedule.paymentCount, 3);
  assert.equal(schedule.depositShare, 1 / 3);
  assert.equal(schedule.depositCents, 226825);
  assert.equal(schedule.installments[0].amountCents, 226825);
  assert.equal(schedule.installments[1].amountCents, 226825);
  assert.equal(schedule.depositCents + schedule.remainingCents, 680475);
  assert.equal(schedule.installments[0].daysBeforeCheckIn, 120);
  assert.equal(schedule.installments[0].dueAt.slice(0, 10), "2027-05-11");
  assert.equal(schedule.installments[1].daysBeforeCheckIn, 60);
  assert.equal(schedule.installments[1].dueAt.slice(0, 10), "2027-07-10");
  assert.equal(schedule.installments[1].label, "Payment 3 of 3");
});

test("split_3_equal rounding: the odd cent lands on the last payment", () => {
  // GuestC's August option: $7,095 rent + $390.23 tax = $7,485.23.
  const schedule = buildPaymentPlanSchedule({
    planId: "split_3_equal",
    rentCents: 709500,
    taxCents: 39023,
    checkInDateTimeUtc: new Date(Date.UTC(2027, 7, 23, 20, 0, 0)),
  });
  assert.equal(schedule.depositCents, 249508);
  assert.equal(schedule.installments[0].amountCents, 249508);
  assert.equal(schedule.installments[1].amountCents, 249507);
  assert.equal(schedule.depositCents + schedule.remainingCents, 748523);
  assert.equal(schedule.installments[0].dueAt.slice(0, 10), "2027-04-25");
  assert.equal(schedule.installments[1].dueAt.slice(0, 10), "2027-06-24");
});

test("split_2 charges the balance 30 days out and rounding lands on the last payment", () => {
  const schedule = buildPaymentPlanSchedule({
    planId: "split_2",
    rentCents: 100001,
    taxCents: 5501,
    checkInDateTimeUtc: CHECK_IN_UTC,
  });
  assert.equal(schedule.depositRentCents, 50001);
  assert.equal(schedule.depositTaxCents, 2751);
  assert.equal(schedule.installments[0].rentCents, 50000);
  assert.equal(schedule.installments[0].taxCents, 2750);
  assert.equal(schedule.installments[0].dueAt.slice(0, 10), "2027-08-04");
  assert.equal(schedule.depositCents + schedule.remainingCents, 105502);
});

test("eligibility follows the check-in distance alone", () => {
  const now = new Date(Date.UTC(2026, 8, 11));
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: CHECK_IN_DATE, now }), ["split_2", "split_3_equal"]);
  // The retired 50/25/25 plan is never offered, however far out the stay is.
  assert.ok(!getEligiblePaymentPlanIds({ checkInDateUtc: CHECK_IN_DATE, now }).includes("split_3"));
  assert.equal(PAYMENT_PLAN_CATALOG.split_3.retired, true);
  // Exactly 150 days out: both plans.
  const onefifty = centralDayBeforeCheckIn(150);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: CHECK_IN_DATE, now: onefifty }), ["split_2", "split_3_equal"]);
  // 149 days out: the 3-pay drops off; 2-pay and the pay-in-full savings stay.
  const belowThirds = centralDayBeforeCheckIn(149);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: CHECK_IN_DATE, now: belowThirds }), ["split_2"]);
  assert.equal(getPayInFullDiscountRate({ checkInDateUtc: CHECK_IN_DATE, now: belowThirds }), 0.025);
  // Exactly 120 days out: 2-pay, and the pay-in-full discount still applies.
  const onetwenty = centralDayBeforeCheckIn(120);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: CHECK_IN_DATE, now: onetwenty }), ["split_2"]);
  assert.equal(getPayInFullDiscountRate({ checkInDateUtc: CHECK_IN_DATE, now: onetwenty }), 0.025);
  // 119 days out: 2-pay only, no pay-in-full discount.
  const near = centralDayBeforeCheckIn(119);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: CHECK_IN_DATE, now: near }), ["split_2"]);
  assert.equal(getPayInFullDiscountRate({ checkInDateUtc: CHECK_IN_DATE, now: near }), 0.025);
  // 45 days out: 2-pay still offered (30-day charge date is ahead).
  const mid = centralDayBeforeCheckIn(45);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: CHECK_IN_DATE, now: mid }), ["split_2"]);
  // 20 days out: pay in full only.
  const close = centralDayBeforeCheckIn(20);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: CHECK_IN_DATE, now: close }), []);
});

test("payment eligibility uses Central calendar days for the entire boundary day", () => {
  const checkIn = new Date("2027-02-04T00:00:00.000Z");

  // October 7 is exactly 120 calendar days before February 4. The offer must
  // remain available in the morning, afternoon, and final second of that day.
  for (const now of [
    "2026-10-07T05:00:00.000Z", // midnight CDT
    "2026-10-07T17:00:00.000Z", // noon CDT
    "2026-10-08T04:59:59.999Z", // 11:59:59 PM CDT
  ]) {
    assert.equal(daysUntilCheckIn(checkIn, new Date(now)), 120);
    assert.equal(getPayInFullDiscountRate({ checkInDateUtc: checkIn, now: new Date(now) }), 0.025);
  }

  // At Central midnight on October 8 it becomes 119 days away.
  const nextDay = new Date("2026-10-08T05:00:00.000Z");
  assert.equal(daysUntilCheckIn(checkIn, nextDay), 119);
  assert.equal(getPayInFullDiscountRate({ checkInDateUtc: checkIn, now: nextDay }), 0.025);
});

test("31-day and 150-day payment plan boundaries use Central calendar dates", () => {
  const now = new Date("2026-10-07T21:30:00.000Z"); // 4:30 PM CDT
  const thirtyOneDays = new Date("2026-11-07T00:00:00.000Z");
  const oneHundredFiftyDays = new Date("2027-03-06T00:00:00.000Z");

  assert.equal(daysUntilCheckIn(thirtyOneDays, now), 31);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: thirtyOneDays, now }), ["split_2"]);
  assert.equal(daysUntilCheckIn(oneHundredFiftyDays, now), 150);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: oneHundredFiftyDays, now }), ["split_2", "split_3_equal"]);
});

test("calendar-day eligibility remains stable across the fall daylight-saving change", () => {
  const checkIn = new Date("2027-03-01T00:00:00.000Z");
  const beforeFallback = new Date("2026-11-01T05:30:00.000Z"); // 12:30 AM CDT
  const afterFallback = new Date("2026-11-01T07:30:00.000Z"); // 1:30 AM CST

  assert.equal(daysUntilCheckIn(checkIn, beforeFallback), daysUntilCheckIn(checkIn, afterFallback));
});

test("installment retries run once per Central day and wait until the next morning", () => {
  const firstFailure = "2026-10-07T21:00:00.000Z"; // 4:00 PM Central

  assert.equal(isInstallmentAttemptEligible({
    attemptCount: 0,
    now: new Date(firstFailure),
  }), true);
  assert.equal(isInstallmentAttemptEligible({
    attemptCount: 1,
    lastAttemptAt: firstFailure,
    now: new Date("2026-10-08T05:30:00.000Z"), // 12:30 AM Central
  }), false);
  assert.equal(isInstallmentAttemptEligible({
    attemptCount: 1,
    lastAttemptAt: firstFailure,
    now: new Date("2026-10-08T12:59:59.000Z"), // 7:59 AM Central
  }), false);
  assert.equal(isInstallmentAttemptEligible({
    attemptCount: 1,
    lastAttemptAt: firstFailure,
    now: new Date("2026-10-08T13:00:00.000Z"), // 8:00 AM Central
  }), true);
  assert.equal(isInstallmentAttemptEligible({
    attemptCount: 3,
    lastAttemptAt: firstFailure,
    now: new Date("2026-10-09T14:00:00.000Z"),
  }), false);
});

test("installment retry morning remains 8 AM Central across daylight saving time", () => {
  const firstFailure = "2026-10-31T14:00:00.000Z"; // 9:00 AM CDT

  assert.equal(isInstallmentAttemptEligible({
    attemptCount: 1,
    lastAttemptAt: firstFailure,
    now: new Date("2026-11-01T13:59:59.000Z"), // 7:59 AM CST
  }), false);
  assert.equal(isInstallmentAttemptEligible({
    attemptCount: 1,
    lastAttemptAt: firstFailure,
    now: new Date("2026-11-01T14:00:00.000Z"), // 8:00 AM CST
  }), true);
});

test("next due installment respects order, status, and due time", () => {
  const schedule = buildPaymentPlanSchedule({ planId: "split_3", rentCents: 596800, taxCents: 32824, checkInDateTimeUtc: CHECK_IN_UTC });
  const list = schedule.installments;
  assert.equal(getNextDueInstallment(list, new Date(Date.UTC(2027, 5, 1))), null);
  assert.equal(getNextDueInstallment(list, new Date(Date.UTC(2027, 5, 6))).seq, 2);
  // Payment 3 is never picked while payment 2 is unpaid, even past its date.
  assert.equal(getNextDueInstallment(list, new Date(Date.UTC(2027, 7, 10))).seq, 2);
  const paid2 = [{ ...list[0], status: "paid" }, list[1]];
  assert.equal(getNextDueInstallment(paid2, new Date(Date.UTC(2027, 7, 10))).seq, 3);
  assert.equal(sumUnpaidInstallmentCents(paid2), 157406);
});

test("scaleInstallments nets every installment and still foots", () => {
  const schedule = buildPaymentPlanSchedule({ planId: "split_3", rentCents: 100000, taxCents: 5500, checkInDateTimeUtc: CHECK_IN_UTC });
  // 10% off: remaining rent 50000 -> 45000, tax 2750 -> 2475
  const scaled = scaleInstallments(schedule.installments, 45000, 2475);
  assert.equal(scaled.reduce((s, i) => s + i.rentCents, 0), 45000);
  assert.equal(scaled.reduce((s, i) => s + i.taxCents, 0), 2475);
  assert.equal(scaled[0].rentGrossCents, 25000);
  assert.equal(scaled[0].amountCents, 22500 + 1238);
});

test("catalog shapes sum to 100%", () => {
  for (const plan of Object.values(PAYMENT_PLAN_CATALOG)) {
    const total = plan.depositShare + plan.installments.reduce((s, i) => s + i.share, 0);
    assert.ok(Math.abs(total - 1) < 1e-9, plan.id);
  }
});

test("Ice Fish & Feast checkouts get the 7-day plan and nothing else", () => {
  const checkIn = new Date("2027-01-15T00:00:00.000Z");
  const day = (n) => new Date(Date.UTC(2027, 0, 15 - n, 18));
  // 40 days out: the Ice Fish & Feast plan only; a regular stay still sees the 30-day plan.
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: checkIn, now: day(40), offer: "fish_feast" }), ["split_2_week"]);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: checkIn, now: day(40) }), ["split_2"]);
  // 8 days out: still offered. 7 days out: pay in full only.
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: checkIn, now: day(8), offer: "fish_feast" }), ["split_2_week"]);
  assert.deepEqual(getEligiblePaymentPlanIds({ checkInDateUtc: checkIn, now: day(7), offer: "fish_feast" }), []);
  // A regular stay is never offered it, however close.
  assert.ok(!getEligiblePaymentPlanIds({ checkInDateUtc: checkIn, now: day(20) }).includes("split_2_week"));
  const schedule = buildPaymentPlanSchedule({ planId: "split_2_week", rentCents: 449500, taxCents: 24723, checkInDateTimeUtc: new Date("2027-01-15T21:00:00.000Z") });
  assert.equal(schedule.installments.length, 1);
  assert.equal(schedule.installments[0].dueAt.slice(0, 10), "2027-01-08");
  assert.equal(schedule.depositCents + schedule.remainingCents, 474223);
});

test("Ice Fish & Feast has no pay-in-full saving (the perk is free early check-in); regular stays keep theirs", () => {
  const checkIn = new Date("2027-01-15T00:00:00.000Z");
  const now = new Date(Date.UTC(2027, 0, 5, 18));
  assert.equal(getPayInFullDiscountRate({ checkInDateUtc: checkIn, now, offer: "fish_feast" }), 0);
  assert.equal(getPayInFullDiscountRate({ checkInDateUtc: checkIn, now }), 0.025);
});

// ---------------------------------------------------------------------------
// Installment payment plans
//
// A plan is a deposit charged at checkout plus one or more installments
// charged off-session to the card on file. The catalog is the only place a
// plan's shape lives; eligibility is decided here from the check-in distance
// alone; and the schedule math splits a booking's rent and tax into
// per-payment amounts that foot to the cent.
//
// Pure module on purpose: no Firestore, no Stripe, no dates from the wall
// clock unless passed in. index.js owns the wiring.
// ---------------------------------------------------------------------------

export const PAYMENT_PLAN_TERMS_VERSION = "2026-09-30";

// Shown at checkout as the click-wrap agreement and reprinted on receipts and
// the confirmation email. Cancellation terms defer to the rental agreement on
// purpose (Adam's call, 2026-09-11): one policy, stated in one place.
export const PAYMENT_PLAN_TERMS_TEXT = [
  "By choosing a payment plan, you authorize Schliesmann Estates to charge the card you use today for each remaining payment on the dates shown, without further notice. You will receive a receipt for every payment.",
  "If a scheduled payment cannot be processed, we will contact you to update your card. You have 7 days from the scheduled date to do so; after that, your dates may be released. Your reservation is confirmed once all payments are complete.",
  "Cancellation terms are in your rental agreement and apply to every payment made under this plan.",
].join(" ");

export const PAYMENT_PLAN_CATALOG = Object.freeze({
  split_2: Object.freeze({
    id: "split_2",
    label: "2 payments",
    description: "50% down; remaining 50% 30 days prior to check-in",
    depositShare: 0.5,
    installments: Object.freeze([
      Object.freeze({ share: 0.5, daysBeforeCheckIn: 30 }),
    ]),
    // Offered for any stay whose 30-day charge date is still ahead (Adam,
    // 2026-09-11). Inside that window the balance would fire the next
    // morning, which reads as a double charge, so it is pay in full only.
    minDaysOut: 31,
  }),
  // Family Ice Fish & Feast only (Adam, 2026-12-04): the winter weekends are sold
  // close to arrival, so the balance is charged 7 days before check-in, not
  // 30. Offered when that charge date is still ahead. A plan with an `offer`
  // is only eligible for a checkout of that offer, and such a checkout is
  // offered no other plan (see getEligiblePaymentPlanIds).
  split_2_week: Object.freeze({
    id: "split_2_week",
    label: "2 payments",
    description: "50% down; remaining 50% 7 days prior to check-in",
    depositShare: 0.5,
    installments: Object.freeze([
      Object.freeze({ share: 0.5, daysBeforeCheckIn: 7 }),
    ]),
    minDaysOut: 8,
    offer: "fish_feast",
  }),
  split_3_equal: Object.freeze({
    id: "split_3_equal",
    label: "3 payments",
    description: "3 equal payments: one third today; one third 120 days prior to check-in; final third 60 days prior to check-in",
    depositShare: 1 / 3,
    installments: Object.freeze([
      Object.freeze({ share: 1 / 3, daysBeforeCheckIn: 120 }),
      Object.freeze({ share: 1 / 3, daysBeforeCheckIn: 60 }),
    ]),
    // Stays 150+ days out (Adam, 2026-09-30), so the 120-day charge lands at
    // least a month after the deposit and the last payment is always 60 days
    // ahead of arrival: a month more than the old plan to recover a failed
    // card or re-sell the week.
    minDaysOut: 150,
  }),
  // Retired 2026-09-30 in favor of split_3_equal. Kept so bookings already on
  // it (TESTRES04 and any other pre-9/30 plan) still resolve their label and
  // deposit share; never offered again (see PAYMENT_PLAN_IDS).
  split_3: Object.freeze({
    id: "split_3",
    label: "3 payments",
    description: "50% down; 25% 90 days prior to check-in; remaining 25% 30 days prior to check-in",
    depositShare: 0.5,
    installments: Object.freeze([
      Object.freeze({ share: 0.25, daysBeforeCheckIn: 90 }),
      Object.freeze({ share: 0.25, daysBeforeCheckIn: 30 }),
    ]),
    minDaysOut: 120,
    retired: true,
  }),
});

// The plans a new booking may choose. Retired shapes stay in the catalog for
// existing bookings but are never eligible.
export const PAYMENT_PLAN_IDS = Object.freeze(
  Object.keys(PAYMENT_PLAN_CATALOG).filter((id) => !PAYMENT_PLAN_CATALOG[id].retired),
);

// Paying in full earns a small discount on stays booked well ahead (Adam,
// 2026-09-11; raised from 2.5% to 5% on 2026-09-30). Promo stays get it too,
// on their published price.
// Adam, 2026-12-04: 2.5% (was 5%) and at any distance (was 120+ days out),
// so lodging-only stays match Family Ice Fish & Feast.
export const PAY_IN_FULL_DISCOUNT_RATE = 0.025;
export const PAY_IN_FULL_DISCOUNT_MIN_DAYS_OUT = 0;
export const PAY_IN_FULL_DISCOUNT_LABEL = "Pay in Full Savings";

// Remaining installments are checked by an hourly scheduler, but a declined
// card should only be tried once per calendar day. The first attempt runs as
// soon as the installment is due; retries wait until 8:00 AM Central on a
// later calendar day. Using local calendar dates (instead of 24 elapsed hours)
// keeps the behavior predictable for the team and across daylight saving time.
export const INSTALLMENT_RETRY_TIME_ZONE = "America/Chicago";
export const INSTALLMENT_RETRY_HOUR_LOCAL = 8;

// Family Ice Fish & Feast (Adam, 2026-12-04): no pay-in-full saving. Paying in
// full comes with free early check-in instead (handled on the page), because
// a percentage off would also come off pass-through items like the UTV rental.
// Regular stays keep their own rate above.
export const FISH_FEAST_PAY_IN_FULL_DISCOUNT_RATE = 0;

export function getPayInFullDiscountRate({ checkInDateUtc, now = new Date(), offer = "" } = {}) {
  const daysOut = daysUntilCheckIn(checkInDateUtc, now);
  if (String(offer || "").trim().toLowerCase() === "fish_feast") {
    return daysOut == null ? 0 : FISH_FEAST_PAY_IN_FULL_DISCOUNT_RATE;
  }
  // The lodging pages (/book/winter, /book/summer): paying in full earns a free
  // early check-in or late check-out instead of a discount (Adam, 2026-12-05).
  if (String(offer || "").trim().toLowerCase() === "direct_stay") return 0;
  if (daysOut == null || daysOut < PAY_IN_FULL_DISCOUNT_MIN_DAYS_OUT) return 0;
  return PAY_IN_FULL_DISCOUNT_RATE;
}

export function getPaymentPlanDefinition(planId) {
  const key = String(planId || "").trim().toLowerCase();
  return PAYMENT_PLAN_CATALOG[key] || null;
}

function getZonedDateParts(value, timeZone = INSTALLMENT_RETRY_TIME_ZONE) {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return null;

  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date).reduce((result, part) => {
    if (part.type !== "literal") result[part.type] = part.value;
    return result;
  }, {});

  if (!parts.year || !parts.month || !parts.day || parts.hour == null) return null;
  return {
    dateKey: `${parts.year}-${parts.month}-${parts.day}`,
    year: Number(parts.year),
    month: Number(parts.month),
    day: Number(parts.day),
    hour: Number(parts.hour),
  };
}

// True when an installment may be attempted now. Attempt one is controlled by
// the installment's dueAt. Attempts two and three must be on later Central
// calendar days and no earlier than the configured morning retry hour.
export function isInstallmentAttemptEligible({
  attemptCount = 0,
  lastAttemptAt,
  now = new Date(),
  maxAttempts = 3,
  retryHourLocal = INSTALLMENT_RETRY_HOUR_LOCAL,
  timeZone = INSTALLMENT_RETRY_TIME_ZONE,
} = {}) {
  const attempts = Math.max(0, Math.trunc(Number(attemptCount) || 0));
  if (attempts >= maxAttempts) return false;
  if (attempts === 0) return true;

  const previous = getZonedDateParts(lastAttemptAt, timeZone);
  const current = getZonedDateParts(now, timeZone);
  if (!previous || !current) return false;
  if (current.dateKey <= previous.dateKey) return false;
  return current.hour >= retryHourLocal;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toNumber(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

// Calendar days from today in Central time to the date-only check-in value.
// The caller passes check-in as UTC midnight only to preserve its YYYY-MM-DD;
// its UTC date components are the stay date, not an instant to compare against
// the current clock time. Normalizing both sides to date-only values keeps a
// 31/120/150-day offer available for the guest's entire Central calendar day.
export function daysUntilCheckIn(checkInDateUtc, now = new Date()) {
  const checkIn = checkInDateUtc instanceof Date ? checkInDateUtc : new Date(checkInDateUtc);
  const current = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(checkIn.getTime()) || Number.isNaN(current.getTime())) return null;

  const today = getZonedDateParts(current, INSTALLMENT_RETRY_TIME_ZONE);
  if (!today) return null;

  const checkInDayMs = Date.UTC(
    checkIn.getUTCFullYear(),
    checkIn.getUTCMonth(),
    checkIn.getUTCDate(),
  );
  const todayDayMs = Date.UTC(today.year, today.month - 1, today.day);
  return Math.round((checkInDayMs - todayDayMs) / DAY_MS);
}

// Which plans this booking may choose: purely a function of how far out the
// check-in is (Adam, 2026-09-11: no admin toggle, no per-guest overrides).
// `offer` names the offer being checked out ("fish_feast"), or is empty for a
// regular stay: each sees only its own plans.
export function getEligiblePaymentPlanIds({ checkInDateUtc, now = new Date(), offer = "" } = {}) {
  const daysOut = daysUntilCheckIn(checkInDateUtc, now);
  if (daysOut == null) return [];
  const wanted = String(offer || "").trim().toLowerCase();
  return PAYMENT_PLAN_IDS.filter((id) => {
    const plan = PAYMENT_PLAN_CATALOG[id];
    if ((plan.offer || "") !== wanted) return false;
    return daysOut >= plan.minDaysOut;
  });
}

// Splits a booking into the deposit and the scheduled installments.
//   rentCents / taxCents: the NET reservation rent and tax (after any promo).
//   checkInDateTimeUtc: a Date for check-in time in UTC (index.js's
//     getCheckInDateTimeUtc); installments are due that many days before it.
// Rounding: the deposit rounds, each installment except the last rounds, and
// the last installment absorbs the remainder so the pieces sum exactly.
export function buildPaymentPlanSchedule({ planId, rentCents, taxCents, checkInDateTimeUtc }) {
  const plan = getPaymentPlanDefinition(planId);
  if (!plan) return null;
  const rent = Math.max(0, Math.round(toNumber(rentCents)));
  const tax = Math.max(0, Math.round(toNumber(taxCents)));
  const checkInMs = checkInDateTimeUtc instanceof Date ? checkInDateTimeUtc.getTime() : Number(checkInDateTimeUtc);
  if (!Number.isFinite(checkInMs)) return null;

  const depositRentCents = Math.round(rent * plan.depositShare);
  const depositTaxCents = Math.round(tax * plan.depositShare);
  const remainingRentCents = rent - depositRentCents;
  const remainingTaxCents = tax - depositTaxCents;
  const remainingShare = plan.installments.reduce((sum, item) => sum + item.share, 0);

  let rentLeft = remainingRentCents;
  let taxLeft = remainingTaxCents;
  const paymentCount = plan.installments.length + 1;
  const installments = plan.installments.map((item, index) => {
    const isLast = index === plan.installments.length - 1;
    const portion = remainingShare > 0 ? item.share / remainingShare : 0;
    const itemRent = isLast ? rentLeft : Math.round(remainingRentCents * portion);
    const itemTax = isLast ? taxLeft : Math.round(remainingTaxCents * portion);
    rentLeft -= itemRent;
    taxLeft -= itemTax;
    const seq = index + 2;
    return {
      seq,
      label: `Payment ${seq} of ${paymentCount}`,
      daysBeforeCheckIn: item.daysBeforeCheckIn,
      dueAt: new Date(checkInMs - item.daysBeforeCheckIn * DAY_MS).toISOString(),
      rentCents: itemRent,
      taxCents: itemTax,
      amountCents: itemRent + itemTax,
      status: "scheduled",
    };
  });

  return {
    planId: plan.id,
    planLabel: plan.label,
    depositShare: plan.depositShare,
    paymentCount,
    depositRentCents,
    depositTaxCents,
    depositCents: depositRentCents + depositTaxCents,
    remainingRentCents,
    remainingTaxCents,
    remainingCents: remainingRentCents + remainingTaxCents,
    installments,
  };
}

// Scales every installment by the same net factor (a percentage promotion
// code typed at Stripe Checkout reaches the balance too). The last
// installment absorbs rounding so the pieces still sum to the netted totals.
export function scaleInstallments(installments, netRentCents, netTaxCents) {
  const list = Array.isArray(installments) ? installments : [];
  if (!list.length) return [];
  const grossRent = list.reduce((sum, item) => sum + toNumber(item.rentCents), 0);
  const grossTax = list.reduce((sum, item) => sum + toNumber(item.taxCents), 0);
  let rentLeft = Math.round(toNumber(netRentCents));
  let taxLeft = Math.round(toNumber(netTaxCents));
  return list.map((item, index) => {
    const isLast = index === list.length - 1;
    const netRent = Math.round(toNumber(netRentCents));
    const netTax = Math.round(toNumber(netTaxCents));
    const rentCents = isLast
      ? rentLeft
      : grossRent > 0 ? Math.round(toNumber(item.rentCents) / grossRent * netRent) : 0;
    const taxCents = isLast
      ? taxLeft
      : grossTax > 0 ? Math.round(toNumber(item.taxCents) / grossTax * netTax) : 0;
    rentLeft -= rentCents;
    taxLeft -= taxCents;
    return {
      ...item,
      rentGrossCents: toNumber(item.rentGrossCents) || toNumber(item.rentCents),
      taxGrossCents: toNumber(item.taxGrossCents) || toNumber(item.taxCents),
      rentCents,
      taxCents,
      amountCents: rentCents + taxCents,
    };
  });
}

// Every installment that still needs money, oldest first.
export function getUnpaidInstallments(installments) {
  return (Array.isArray(installments) ? installments : [])
    .filter((item) => item && String(item.status || "scheduled") !== "paid")
    .sort((a, b) => toNumber(a.seq) - toNumber(b.seq));
}

export function getNextDueInstallment(installments, now = new Date()) {
  const nowMs = now instanceof Date ? now.getTime() : Number(now);
  const unpaid = getUnpaidInstallments(installments);
  if (!unpaid.length) return null;
  const next = unpaid[0];
  const dueMs = new Date(String(next.dueAt || "")).getTime();
  if (!Number.isFinite(dueMs) || dueMs > nowMs) return null;
  return next;
}

export function sumUnpaidInstallmentCents(installments) {
  return getUnpaidInstallments(installments).reduce((sum, item) => sum + toNumber(item.amountCents), 0);
}

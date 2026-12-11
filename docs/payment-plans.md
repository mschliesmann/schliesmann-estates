# Installment payment plans

Built 2026-09-11. A plan is the existing 50% deposit flow with the balance cut
into scheduled charges to the card on file.

## Plans (apis/booking/payment-plans.js)

| id | Shape | Eligible when check-in is |
|---|---|---|
| split_2 | 50% down; remaining 50% 30 days prior to check-in | 31+ days out |
| split_3_equal | 3 equal payments: one third today; one third 120 days prior; final third 60 days prior | 150+ days out |
| split_3 | RETIRED 2026-09-30 (50% down; 25% 90 days prior; 25% 30 days prior). Stays in the catalog so bookings already on it resolve; never eligible | never |

Pay in full is always offered. Inside 31 days only pay in full is offered
(otherwise the 30-day charge would fire the morning after booking).

Why equal thirds at 120/60 (Adam, 2026-09-30): it is the plan guests are
actually pitched ("three payments"), the last charge lands a month earlier
than the old plan so a failed card or a cancellation leaves time to re-sell,
and the time-value cost to us versus the old shape is about a third of a
percent. No plan fee: the spread between paying now and paying over time is
the pay-in-full savings, not a surcharge.

Pay in full on a stay 120+ days out earns 5% off the rent ("Pay in Full
Savings", PAY_IN_FULL_DISCOUNT_RATE; 2.5% until 2026-09-30). Taken off the lodging line before tax;
persisted as pricing.payInFullDiscountCents / payInFullDiscountRate; prints as
its own receipt row. Promo-code stays (SE-* deep links) get it on their
published price (the coupon still removes rack minus published).

Eligibility is the check-in distance alone: no admin toggle, no per-guest
overrides (Adam, 2026-09-11). Changing a window or a share is an edit to
PAYMENT_PLAN_CATALOG and a deploy.

## How a plan booking flows

1. Reservation summary fetches `GET /public/payment-plans?check_in=` and
   shows the eligible plans with dates and amounts. Picking a plan reveals
   the terms and a required checkbox.
2. Checkout POST carries `payment_plan` + `payment_plan_consent`. The API
   validates eligibility and consent, sets `paymentOption = deposit_50`, and
   stores `pricing.installments[]` + `paymentPlanConsent` on the booking.
   A promo discount is netted into the line items (no Stripe coupon) so each
   payment carries its exact share; per-payment gross rent is kept for receipts.
3. Stripe Checkout charges payment 1 (50% rent + 50% tax) and saves the card
   off-session. Confirmation email, receipt PDF, host note, and the
   confirmation page all print the schedule and the terms.
4. The hourly `charge-remaining-balances` job charges the oldest unpaid
   installment whose date has arrived (idempotency key per attempt),
   emails a receipt ("Payment 2 of 3 Received"), and mirrors the charge into
   Hostaway. The last one flips the booking to paid.
5. A failed charge: guest gets one "action needed" email on the first failure,
   Adam gets the existing alert every attempt, and the job retries at or after
   8:00 AM Central on each following calendar day, up to 3 total attempts.
   The installment is then parked as `past_due` for a human. No
   auto-cancel. The click-wrap terms (v2026-09-30) tell the guest they have 7
   days from the scheduled date to update the card before the dates may be
   released; enforcing that is still a manual step (release in Hostaway,
   cancel per the rental agreement).

Labels follow the plan's deposit share: `getPaymentOptionLabel(option,
booking)` reads `pricing.paymentPlanId` from the catalog, so a thirds booking
prints "33% Deposit" on receipts, emails, the host note, and the reservation
page, while legacy deposits and the retired split_3 keep "50% Deposit".

Legacy deposit bookings (no installments array) are read through the same
helpers as a single synthesized installment; nothing about them changed.

### Hostaway gets the whole stay, not payment one (fixed 2026-09-16)

`getHostawayReservationFinance` builds the reservation-level view for a split
deposit: net rent = payment one's lodging + the balance's rent, tax = payment
one's tax + the balance's tax, `totalPrice` = the two together (tax-inclusive,
like a pay-in-full reservation). `buildHostawayFinanceFields` scales the sheet
lines to that net rent so a netted promo spreads across base rate / fees /
add-ons the way a coupon would. Hostaway's "balance due" then equals what the
plan still has to charge. Before this, TESTRES04 landed as base rate $8,500
(pre-promo gross) + half the tax against a $5,968 total.

### Gotchas that have already bitten

- The Firestore `checkout_started` document is created for the first time
  INSIDE the Stripe webhook (`ensureBookingFromPaidCheckoutSession`), not when
  the Checkout Session is created. Anything that throws in
  `buildCheckoutStartedBookingDocument` fails EVERY paid booking with a 500
  and no reservation, no email. Keep it covered by a replay test.
- A Checkout Session the API did not create (a Payment Link, a manual fee)
  has no booking reference. The webhook now acknowledges it with a warning
  instead of throwing, so Stripe stops retrying it for three days.
- `payment_count` on the Stripe finance metadata is the plan's real count
  (3 for a 3-pay), read from `pricing.paymentCount`.

## Tests

    cd apis/booking && node --test

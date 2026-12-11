---
name: resend-guest-email
description: >
  Resend a Schliesmann Estates post-booking email (confirmation, finalize
  reminder, completion reminder, arrival instructions, or pre-arrival
  follow-up) to a specific guest. Use when a guest reports not receiving
  their booking emails, or when Adam/Marlena say things like "resend the
  finalize email to the GuestC reservation" or "resend arrival to
  reservation 12345". Looks up the reservation, confirms the right guest,
  then calls the protected admin resend endpoint. Never touches the
  automatic email sequence.
---

# Resend a post-booking guest email

You are operating a **manual resend tool** for the Nick Lake Lodge booking
system. The engine is `POST /admin/resend-guest-email` on the booking API.
It reuses the exact same email senders as the automatic flow but never
touches the `notifications.*` sent-stamps, so a resend can never re-fire or
double-send the automatic sequence. Every send is logged server-side to the
`manualEmailSends` Firestore collection.

## 0. Load config (one-time setup per machine)

Read `~/.claude/se-booking-admin.env`. It must contain:

```
SE_BOOKING_API_BASE=https://se-booking-api-000000000000.us-central1.run.app
SE_ADMIN_API_KEY=<the admin key — treat like a password>
SE_OPERATOR_NAME=<adam or marlena>
```

If the file is missing, stop and walk the user through creating it (ask them
to paste the admin key; never echo the key back in chat). Never hard-code or
commit the key anywhere.

In every curl below, `$BASE` and `$KEY` come from that file, and
`requested_by` is `SE_OPERATOR_NAME`.

## 1. Parse which email is meant

Map the user's phrasing to the `email` parameter:

| User says | `email` value |
|---|---|
| confirmation email, booking email, finalize email, "the first email", Email 1 | `confirmation` |
| 48-hour reminder, finalize reminder, threaded reminder, Email 1b | `finalizeReminder` |
| standalone reminder, "REMINDER: Complete Your…", 7-day reminder | `completionReminder` |
| arrival instructions, arrival email, check-in instructions, Email 2 | `arrival` |
| pre-arrival, day-before email, door-code email, Email 2b | `preArrival` |

"Finalize email" most often means `confirmation` (Email 1 carries the
finalize CTA). If genuinely ambiguous, ask — do not guess between two
plausible emails.

## 2. Look up the reservation

By guest name:

```bash
curl -s "$BASE/admin/resend-guest-email?key=$KEY&action=lookup&guest=<name>"
```

Or by Hostaway reservation id: `...&action=lookup&reservation_id=<id>`.

The response lists matches with booking reference, guest name + email,
check-in/check-out dates, Hostaway reservation id, and the send-status of
every email in the sequence.

- 0 matches → tell the user; ask for a booking reference or reservation id.
- 2+ matches → show them all and ask the user to pick.

## 3. Preview and confirm — never skip this

Run a preview for the chosen booking:

```bash
curl -s "$BASE/admin/resend-guest-email?key=$KEY&action=preview&booking_reference=<REF>&email=<TYPE>"
```

Then show the user, plainly:

- Guest name, email address on file, stay dates, reservation id
- Which email will be sent (use the `emailLabel` from the response)
- Any `warnings`, the `gate` status, and whether it will thread onto the
  original email

**Wait for an explicit yes from the user in this conversation before
sending.** A prior "yes" for a different guest or email does not carry over.

## 4. Send

```bash
curl -s -X POST "$BASE/admin/resend-guest-email?key=$KEY&action=send&booking_reference=<REF>&email=<TYPE>&requested_by=$SE_OPERATOR_NAME"
```

Report back: which email, to whom (name + address), the timestamp, whether
it threaded, and the `resendEmailId`.

## Guardrails — enforced by the endpoint, respected by you

- **Arrival emails are hard-gated.** `arrival` and `preArrival` refuse
  (HTTP 409) unless the guest has completed ID verification AND signed the
  rental agreement. There is **no override** — never try to work around it;
  explain the gate to the user and point them to the finalize hub status.
- **Finalize-CTA emails to already-finalized guests** (`confirmation`,
  `finalizeReminder`, `completionReminder`) also return 409. `force=1`
  overrides, but only add it after telling the user why the endpoint
  refused and getting a fresh explicit go-ahead.
- One guest, one email per confirmed request. Never batch or loop sends.
- If the endpoint returns an error you don't understand, show it to the
  user verbatim and stop.

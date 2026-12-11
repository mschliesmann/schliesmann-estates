# Resend Guest Email — Claude plugin

Manual, on-demand resend of any post-booking email to a specific guest.
The plugin is the front door; the protected `/admin/resend-guest-email`
endpoint in the booking API does the work. Resends never touch the
automatic sequence's sent-stamps, so nothing re-fires or double-sends.

## Install (once per person — Adam and Marlena each do this)

Option A — as a plain skill (simplest):

```bash
mkdir -p ~/.claude/skills
cp -R skills/resend-guest-email ~/.claude/skills/resend-guest-email
```

Option B — as a plugin, if you use a plugin marketplace: point it at this
folder (`tools/claude-plugins/resend-guest-email`).

Then create the config file `~/.claude/se-booking-admin.env`:

```
SE_BOOKING_API_BASE=https://se-booking-api-000000000000.us-central1.run.app
SE_ADMIN_API_KEY=<ask Adam for the admin key>
SE_OPERATOR_NAME=<your first name, e.g. marlena>
```

The key is the same `SE_ADMIN_API_KEY` the booking API's scheduled jobs
use. If it is ever rotated, both installs update this one file.

## Use

Say it naturally, in any Claude Code / Claude Desktop session:

- "resend the finalize email to the GuestC reservation"
- "resend arrival to reservation 12345"
- or invoke `/resend-guest-email`

Claude will look up the reservation, show you the guest, dates, and email
address on file, and **only send after you confirm**.

## Email types

| Name Claude uses | What it is |
|---|---|
| `confirmation` | Email 1 — Reservation Confirmed (Action Required) |
| `finalizeReminder` | Email 1b — threaded 48h finalize reminder |
| `completionReminder` | Standalone REMINDER: Complete Your Reservation |
| `arrival` | Email 2 — Arrival Instructions (hard finalize gate, no override) |
| `preArrival` | Email 2b — day-before follow-up with door code (same gate) |

Every manual send is logged to the `manualEmailSends` Firestore collection
with who requested it, when, which email, and which reservation.

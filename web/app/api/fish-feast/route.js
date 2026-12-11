// Ice Fish & Feast landing page forms. One endpoint, three kinds:
//   interest : "Not ready to book?" email capture
//   reserve  : a guest picked a weekend and wants it held (no payment here;
//              the team confirms and sends the booking link)
//   inquiry  : Ice Fish & Feast All-Inclusive inquiry (quoted by hand)
//
// Every kind emails the team. reserve and inquiry also email the guest a
// copy. interest (and any form with the consent box checked) adds the
// contact to a Resend segment when one is configured.
//
// Every kind is also written to the SE Guestbook sheet, Website Leads
// tab (lib/guestbook.js). The sheet write can never fail the request: the
// team email is the fallback record and says whether the row was logged.
//
// Env vars (Netlify > Project configuration > Environment variables):
//   RESEND_API_KEY               : required (shared with the contact form)
//   FISH_FEAST_TO_EMAIL          : optional; defaults to support@
//   FISH_FEAST_FROM_EMAIL        : optional; defaults to the verified website@ sender
//   RESEND_FISH_FEAST_SEGMENT_ID : optional; the "fish-feast-interest" segment.
//                                   Without it the lead is still emailed to the team.

import { logInquiry, guestbookLine, properName } from "@/lib/guestbook";

const TO = process.env.FISH_FEAST_TO_EMAIL || "support@schliesmannestates.com";
const FROM =
  process.env.FISH_FEAST_FROM_EMAIL ||
  "Schliesmann Estates <website@schliesmannestates.com>";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ISO_RE = /^\d{4}-\d{2}-\d{2}$/;

// Light abuse guard. This endpoint emails a copy to whatever address is
// typed in, so cap how often one visitor can use it. In-memory, per server
// instance: good enough to blunt a script, not a security boundary.
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 6;
const hits = new Map();

function rateLimited(ip) {
  const now = Date.now();
  const recent = (hits.get(ip) || []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 2000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

function clean(value, max = 200) {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim().slice(0, max);
}
function cleanLong(value, max = 1500) {
  return String(value ?? "").trim().slice(0, max);
}
function money(n) {
  return "$" + Math.round(Number(n) || 0).toLocaleString("en-US");
}

async function sendEmail(key, payload) {
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key.trim()}`, "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    console.error("fish-feast: Resend error", res.status, detail.slice(0, 300));
  }
  return res.ok;
}

// Best effort: a list failure must never fail the guest's request.
async function addToSegment(key, email, firstName) {
  const segmentId = process.env.RESEND_FISH_FEAST_SEGMENT_ID;
  if (!segmentId) return;
  try {
    const res = await fetch("https://api.resend.com/contacts", {
      method: "POST",
      headers: { Authorization: `Bearer ${key.trim()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        ...(firstName ? { first_name: firstName } : {}),
        unsubscribed: false,
        segments: [{ id: segmentId.trim() }]
      })
    });
    if (!res.ok) {
      const detail = await res.text().catch(() => "");
      if (!/already exists|already registered|contact.*exist/i.test(detail)) {
        console.error("fish-feast: segment add failed", res.status, detail.slice(0, 300));
      }
    }
  } catch (err) {
    console.error("fish-feast: segment add error", err?.message);
  }
}

const GUEST_FOOTER = [
  "",
  "Questions in the meantime? Reply to this email or call (715) 600-2447.",
  "",
  "Schliesmann Estates",
  "Nick Lake Lodge, Birchwood, Wisconsin"
].join("\n");

export async function POST(request) {
  let body;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid request" }, { status: 400 });
  }

  // Honeypot filled: almost certainly a bot. Pretend success.
  if (body.company) return Response.json({ ok: true });

  const ip = clean((request.headers.get("x-forwarded-for") || "").split(",")[0] || "unknown", 60);
  if (rateLimited(ip)) {
    return Response.json({ error: "Too many requests. Please call (715) 600-2447." }, { status: 429 });
  }

  const kind = clean(body.kind, 20);
  const email = clean(body.email, 160);
  if (!EMAIL_RE.test(email)) {
    return Response.json({ error: "A valid email is required" }, { status: 400 });
  }

  const key = process.env.RESEND_API_KEY;
  if (!key) {
    console.error("fish-feast: RESEND_API_KEY not configured");
    return Response.json({ error: "Not configured yet. Please call (715) 600-2447." }, { status: 503 });
  }

  // Shared by every kind: names, the consent box, and where the visitor was.
  const first = properName(clean(body.first, 60));
  const last = properName(clean(body.last, 60));
  const consent = body.consent === "yes" || body.optin === "yes";
  const tracking = {
    consent,
    page: clean(body.page, 200),
    utmSource: clean(body.utmSource, 80),
    utmMedium: clean(body.utmMedium, 80),
    utmCampaign: clean(body.utmCampaign, 80),
    submissionId: clean(body.submissionId, 80)
  };
  const consentLine = `Offers opt-in: ${consent ? "YES" : "no"}`;

  // ── interest ──────────────────────────────────────────────────────────
  if (kind === "interest") {
    const logged = await logInquiry({
      ...tracking,
      form: "Ice Fish & Feast Menu Request",
      first,
      last,
      email,
      message: "Asked for the winter menu and to hear if a weekend opens up."
    });
    await addToSegment(key, email, first);
    const who = [first, last].filter(Boolean).join(" ");
    const ok = await sendEmail(key, {
      from: FROM,
      to: [TO],
      reply_to: email,
      subject: `Ice Fish & Feast interest: ${who || email}`,
      text:
        `${who ? who + " (" + email + ")" : email} asked for the winter menu and first dibs on open weekends.\n` +
        `Tag: fish-feast-interest\n${consentLine}\n\n${guestbookLine(logged)}`
    });
    return ok ? Response.json({ ok: true }) : Response.json({ error: "Failed to send" }, { status: 502 });
  }

  // ── reserve / inquiry share the contact and group fields ─────────────
  const phone = clean(body.phone, 40);
  const adults = Math.max(0, Math.min(16, parseInt(body.adults, 10) || 0));
  const children = Math.max(0, Math.min(15, parseInt(body.children, 10) || 0));
  const notes = cleanLong(body.notes);

  if (!first || !last || !phone) {
    return Response.json({ error: "Name and phone are required" }, { status: 400 });
  }
  // The lodge sleeps 16. A bigger group can still send a Ice Fish & Feast request
  // (kind "reserve" with overCapacity), which the team approves by hand. It
  // never reaches Stripe: the booking service refuses any group over 16.
  const overCapacity = kind === "reserve" && body.overCapacity === "yes" && body.checkout !== "yes";
  if (adults < 1 || (adults + children > 16 && !overCapacity)) {
    return Response.json({ error: "The lodge sleeps 16. Please adjust your group size." }, { status: 400 });
  }
  const name = `${first} ${last}`;
  const guests = adults + children;

  if (kind === "reserve") {
    const weekend = clean(body.weekend, 80);
    // The lodging pages (/book/winter and /book/summer) send their leads here
    // too. They say which page they are, the package picked, and the add-ons
    // as one priced line.
    const stayOffer = body.offer === "winter" || body.offer === "summer" ? body.offer : "";
    const offerName = stayOffer === "summer" ? "Summer Fish & Feast" : stayOffer === "winter" ? "Winter Lodging" : "Ice Fish & Feast";
    const pkgName = clean(body.pkgName, 40);
    const stayText = clean(body.stayText, 600);
    const checkIn = clean(body.checkIn, 10);
    const checkOut = clean(body.checkOut, 10);
    // Dinner plates: 8 are included and go to the adults first. Past that,
    // each adult plate is $175 and each kids' plate (under 12) is $55.
    // Keep these in step with CONFIG in tools/fish-and-feast/gen.py.
    const kidPlates = Math.max(0, Math.min(children, parseInt(body.kidPlates ?? children, 10) || 0));
    // The guest picks check-in and check-out on the weekend's row. 2 to 4
    // nights are the package price; a longer stay (Wed to Mon) pays $750 for
    // each night past the 4th. When nightsInDates is "yes" those nights are
    // already inside checkIn/checkOut. (Pages loaded before 2026-11-25 sent
    // them as a separate add-on.)
    const nightsInDates = body.nightsInDates === "yes";
    let extraNights = Math.max(0, Math.min(3, parseInt(body.extraNights, 10) || 0));
    // Since 2026-12-03 extra plates are opt-in: the form asks a bigger group
    // whether to add them and sends how many it added. The most that can be
    // added is worked out here from the group, never trusted from the page.
    // (Pages loaded before that sent kidPlates and added the plates always.)
    const optIn = body.extraAdultPlates !== undefined || body.extraKidPlates !== undefined;
    const maxAdult = Math.max(0, adults - 8);
    const maxKid = Math.max(0, children - Math.max(0, 8 - adults));
    const extraAdult = optIn ? Math.max(0, Math.min(maxAdult, parseInt(body.extraAdultPlates, 10) || 0)) : maxAdult;
    const extraKid = optIn ? Math.max(0, Math.min(maxKid, parseInt(body.extraKidPlates, 10) || 0)) : Math.max(0, kidPlates - Math.max(0, 8 - adults));
    const plateText = extraAdult || extraKid
      ? [extraAdult ? `${extraAdult} extra adult` : "", extraKid ? `${extraKid} extra kids'` : ""].filter(Boolean).join(" and ") + " plates added"
      : (maxAdult || maxKid) && optIn ? "no extra plates added (group is bigger than 8)" : "no extra plates";
    const plateAdd = extraAdult * 175 + extraKid * 55;
    const packagePrice = Number(body.packagePrice) || 0;
    if (!weekend || !ISO_RE.test(checkIn) || !ISO_RE.test(checkOut)) {
      return Response.json({ error: "Please choose your weekend and arrival" }, { status: 400 });
    }
    const stayNights = Math.round((Date.parse(checkOut) - Date.parse(checkIn)) / 86400000);
    // Add-ons the guest ticked on the form. Interest only: nothing is priced or charged here.
    // On a paid booking the UTV rental is charged with the booking (Adam, 2026-12-04). A request with no payment is an estimate.
    const utvCharged = body.utvCharged === "yes";
    // Paying in full comes with one free perk, the guest's pick: early check-in or late check-out.
    const freePerk = body.freePerk === "early" || body.freePerk === "late" ? body.freePerk : "";
    // The day they would like the family photography session (add-on, or included with All-Inclusive).
    const photoDay = clean(body.photoDay, 40);
    const utvText = clean(body.utvText, 160);   // e.g. "3-day rental, (1) 6-Seater, $1,850"
    const addOns = [
      body.addonChef === "yes" ? "daily private chef services" : "",
      body.addonPhoto === "yes" && body.pkg !== "ai" && !(stayOffer === "summer" && body.pkg === "core") ? `family photography session${photoDay ? ` (${photoDay})` : ""}` : "",
      freePerk === "early" ? "early check-in (included, paid in full)" : body.addonEarly === "yes" ? "early check-in" : "",
      freePerk === "late" ? "late check-out (included, paid in full)" : body.addonLate === "yes" ? "late check-out" : "",
      body.addonUtv === "yes" ? `UTV rental${utvText ? ` (${utvText}; ${utvCharged ? "charged with the booking" : "estimate, not charged"})` : ""}` : ""
    ].filter(Boolean);
    const dinnerNight = clean(body.dinnerNight, 40);
    // The pop-up's All-Inclusive estimate (never charged here) and what made it up.
    const aiTotal = Math.max(0, Math.min(99999, Math.round(Number(body.aiTotal) || 0)));
    const priced = clean(body.priced, 300);
    const aiUpgrade = body.aiUpgrade === "yes";
    const addOnText = addOns.length ? addOns.join(" and ") : "";
    // Since 2026-12-03 the form has two endings. "checkout": the guest is on
    // the way to Stripe, so this call only writes the lead to the Guestbook
    // (no email; the booking service takes it from there). "allInclusive":
    // the guest ticked daily private chef services and agreed to the starting
    // price, so it is a request for the team to price with the chef.
    const checkoutStarted = body.checkout === "yes";
    const allInclusive = !checkoutStarted && body.allInclusive === "yes";
    // Since 2026-12-04 All-Inclusive also goes through Stripe: the guest pays
    // the Signature price today (the stay is confirmed), keeps the card on
    // file, and the balance is charged once the chef confirms daily service.
    const aiRequested = checkoutStarted && body.aiRequested === "yes";
    const aiBalance = Math.max(0, Math.min(99999, Math.round(Number(body.aiBalance) || 0)));
    const aiPriced = clean(body.aiPriced, 300);
    const bigGroup = !checkoutStarted && !allInclusive && overCapacity;
    const payPlan = clean(body.payPlan, 40);
    // Work the paid nights out from the dates themselves, not from what the page sent.
    if (nightsInDates) extraNights = Math.max(0, Math.min(3, stayNights - 4));
    const nightAdd = extraNights * 750;
    // The price shown to the guest. Informational only: nothing is charged
    // here, and the team confirms the price when it sends the booking link.
    const total = packagePrice ? packagePrice + plateAdd + nightAdd : Number(body.total) || 0;

    const lines = [
      `Weekend:   ${weekend}`,
      `Arrival:   ${checkIn} to ${checkOut}`,
      `Group:     ${adults} adults, ${children} children (${guests} guests)`,
      `Package:   ${stayOffer ? (pkgName || "Lodging") : allInclusive ? "All-Inclusive (inquiry)" : "Signature"}`,
      stayOffer
        ? `Priced add-ons: ${stayText || "none"}`
        : `Dinner:    8 plates included, ${plateText}${plateAdd ? ` (+${money(plateAdd)})` : ""}`,
      `Dinner night: ${dinnerNight || "not picked yet"}${aiUpgrade ? " (wants to upgrade another dinner to 5 courses)" : ""}`,
      nightsInDates
        ? `Nights:    ${stayNights}${extraNights ? ` (night ${stayNights} is +${money(nightAdd)})` : ""}`
        : `Extra nights: ${extraNights ? `${extraNights} (+${money(nightAdd)}, if the calendar allows)` : "none"}`,
      `Price:     ${total ? money(total) + " plus tax (as shown on the page)" : "not captured"}`,
      "",
      `Name:      ${name}`,
      `Email:     ${email}`,
      `Phone:     ${phone}`,
      "",
      `Add-ons picked: ${addOnText || "none"}`,
      ...(allInclusive ? [`Photo session day: ${photoDay || "not picked yet"}`] : []),
      `Notes:     ${notes || "(none)"}`
    ].join("\n");

    const logged = await logInquiry({
      ...tracking,
      form: (aiRequested ? "Ice Fish & Feast Checkout Started (All-Inclusive requested)" : checkoutStarted ? "Ice Fish & Feast Checkout Started" : allInclusive ? "Ice Fish & Feast All-Inclusive Request" : bigGroup ? "Ice Fish & Feast Big Group Request" : "Ice Fish & Feast Reserve").replace("Ice Fish & Feast", offerName),
      first,
      last,
      email,
      phone,
      arrival: checkIn,
      nights: stayNights > 0 ? stayNights + (nightsInDates ? 0 : extraNights) : "",
      adults,
      kids: children,
      weekend,
      message: [
        `Check-out ${checkOut}`,
        extraNights ? (nightsInDates ? `Night ${stayNights} is +${money(nightAdd)}` : `${extraNights} extra night${extraNights > 1 ? "s" : ""} requested`) : "",
        stayOffer ? `${pkgName || "Lodging"}${stayText ? `: ${stayText}` : ""}` : `Dinner: ${plateText}`,
        checkoutStarted ? `Went to Stripe checkout (${payPlan || "pay in full"})` : "",
        aiRequested ? `ALL-INCLUSIVE REQUESTED: estimate ${money(aiTotal)}, balance ${money(aiBalance)} plus tax to charge to the card on file after the chef confirms${aiPriced ? ` (${aiPriced})` : ""}` : "",
        aiRequested && photoDay ? `Photo session day: ${photoDay}` : "",
        allInclusive ? `Was shown an All-Inclusive estimate${aiTotal ? ` of ${money(aiTotal)}` : ""} plus tax${priced ? ` (${priced})` : ""}` : "",
        bigGroup ? `Group of ${guests} is over the 16 the lodge sleeps: needs approval` : "",
        `Chef dinner night: ${dinnerNight || "not picked"}`,
        aiUpgrade ? "Wants to upgrade another dinner to 5 courses" : "",
        allInclusive && photoDay ? `Photo session day: ${photoDay}` : "",
        addOnText ? `Add-ons picked: ${addOnText}` : "",
        total ? `Price shown ${money(total)} plus tax` : "",
        notes ? `Notes: ${notes}` : ""
      ].filter(Boolean).join(". ")
    });

    if (checkoutStarted) {
      // An All-Inclusive checkout needs a person: tell the team right away so
      // the chef gets asked. Best effort; the guest is already on their way to Stripe.
      if (aiRequested) {
        await sendEmail(key, {
          from: FROM,
          to: [TO],
          reply_to: email,
          subject: `${offerName} ALL-INCLUSIVE requested at checkout: ${last}, ${weekend}, ${guests} guests`,
          text:
            `${name} went to Stripe to pay the Signature price for ${weekend} and asked for All-Inclusive.\n` +
            `All-Inclusive estimate: ${money(aiTotal)} plus tax${aiPriced ? ` (${aiPriced})` : ""}.\n` +
            `Balance to charge to their card on file once the chef confirms: ${money(aiBalance)} plus tax.\n\n` +
            "Next: 1) check Stripe that the payment went through (if it is not there, they left checkout). " +
            "2) Confirm daily private chef service with Joy. 3) Charge the balance to the saved card in Stripe, or tell the guest their stay continues as Signature.\n\n" +
            lines +
            `\n\n${guestbookLine(logged)}`
        }).catch(() => {});
      }
      if (consent) await addToSegment(key, email, first);
      return Response.json({ ok: true, logged: !!logged.ok });
    }

    const ok = await sendEmail(key, {
      from: FROM,
      to: [TO],
      reply_to: email,
      subject: allInclusive
        ? `${offerName} All-Inclusive request: ${last}, ${weekend}, ${guests} guests`
        : bigGroup
        ? `${offerName} big group request: ${last}, ${weekend}, ${guests} guests`
        : `${offerName} reserve request: ${last}, ${weekend}, ${guests} guests`,
      text:
        (allInclusive
          ? `A guest asked for Ice Fish & Feast All-Inclusive and was shown an estimate${aiTotal ? ` of ${money(aiTotal)}` : ""} plus tax${priced ? ` (${priced})` : ""}. No payment was taken and no dates are held.\nNext: check Hostaway, price it with Joy, then reply with the total.\n\n`
          : bigGroup
          ? `A group of ${guests} asked to reserve a Ice Fish & Feast weekend. The lodge sleeps 16, so this needs your approval. No payment was taken and no dates are held.\nNext: check Hostaway, talk through sleeping arrangements, then reply with the booking link.\n\n`
          : "A guest asked to reserve a Ice Fish & Feast weekend. No payment was taken and no dates are held.\nNext: check Hostaway, confirm Joy, then reply with the booking link.\n\n") +
        lines +
        `\n\n${consentLine}\n${guestbookLine(logged)}`
    });
    if (!ok) return Response.json({ error: "Failed to send" }, { status: 502 });

    if (consent) await addToSegment(key, email, first);

    await sendEmail(key, {
      from: FROM,
      to: [email],
      reply_to: TO,
      subject: stayOffer ? "We have your Nick Lake Lodge request" : allInclusive ? "We have your Ice Fish & Feast All-Inclusive inquiry" : "We have your Ice Fish & Feast weekend request",
      text:
        `Hi ${first},\n\n` +
        (stayOffer ? "Thanks for choosing Nick Lake Lodge. Here is what you sent us:\n\n" : "Thanks for choosing the Family Ice Fish & Feast Winter Getaway at Nick Lake Lodge. Here is what you sent us:\n\n") +
        lines +
        (allInclusive
          ? "\n\nNothing has been charged. We'll confirm with Chef Joy and send your All-Inclusive total within 24 hours."
          : bigGroup
          ? "\n\nNothing has been charged. The lodge comfortably sleeps 16, so we'll go over your group with you and confirm within 24 hours."
          : "\n\nNothing has been charged. We'll confirm your weekend and send your booking link within 24 hours.") +
        "\n" + GUEST_FOOTER
    });
    return Response.json({ ok: true });
  }

  if (kind === "inquiry") {
    const flexible = body.flexible === "yes";
    const checkIn = clean(body.checkIn, 10);
    const nights = ["3", "4", "5", "6", "7"].includes(String(body.nights)) ? String(body.nights) : "3";
    const fiveCourse = Math.max(1, Math.min(Number(nights), parseInt(body.fiveCourse, 10) || 1));
    if (!flexible && !ISO_RE.test(checkIn)) {
      return Response.json({ error: "Pick a check-in date, or mark your dates as flexible" }, { status: 400 });
    }
    const dateLabel = ISO_RE.test(checkIn) ? checkIn + (flexible ? " (flexible)" : "") : "Flexible";

    const lines = [
      `Check-in:  ${dateLabel}`,
      `Nights:    ${nights}`,
      `Group:     ${adults} adults, ${children} children (${guests} guests)`,
      `5-course dinners: ${fiveCourse} of ${nights} (the rest family-style)`,
      "",
      `Name:      ${name}`,
      `Email:     ${email}`,
      `Phone:     ${phone}`,
      "",
      `Dietary:   ${cleanLong(body.dietary) || "(none)"}`,
      `Celebrating: ${notes || "(nothing noted)"}`
    ].join("\n");

    const dietary = cleanLong(body.dietary);
    const logged = await logInquiry({
      ...tracking,
      form: "Ice Fish & Feast All-Inclusive Inquiry",
      first,
      last,
      email,
      phone,
      arrival: dateLabel,
      nights,
      adults,
      kids: children,
      message: [
        `${fiveCourse} of ${nights} dinners 5-course`,
        dietary ? `Dietary: ${dietary}` : "",
        notes ? `Celebrating: ${notes}` : ""
      ].filter(Boolean).join(". ")
    });

    const ok = await sendEmail(key, {
      from: FROM,
      to: [TO],
      reply_to: email,
      subject: `All-Inclusive inquiry: ${last}, ${dateLabel}, ${nights} nights, ${guests} guests`,
      text:
        "Tag: all-inclusive-inquiry. No payment taken, no dates held.\n\n" +
        lines +
        `\n\n${consentLine}\n${guestbookLine(logged)}`
    });
    if (!ok) return Response.json({ error: "Failed to send" }, { status: 502 });

    if (consent) await addToSegment(key, email, first);

    await sendEmail(key, {
      from: FROM,
      to: [email],
      reply_to: TO,
      subject: "We have your Ice Fish & Feast All-Inclusive inquiry",
      text:
        `Hi ${first},\n\n` +
        "Thanks for asking about the Ice Fish & Feast All-Inclusive at Nick Lake Lodge. Here is what you sent us:\n\n" +
        lines +
        "\n\nWe'll send your total within 24 hours." +
        "\n" + GUEST_FOOTER
    });
    return Response.json({ ok: true });
  }

  return Response.json({ error: "Unknown request" }, { status: 400 });
}

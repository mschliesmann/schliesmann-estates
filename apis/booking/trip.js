// The guest's trip, as data: what they picked at checkout (private chef
// dinner night, photo day, UTV, free perk), the day-by-day itinerary built
// from it, and the trip checklist the hub shows (dinner proteins, grocery
// order).
//
// Nothing in here touches money, Stripe, Hostaway or Firestore. It only
// reads a booking and shapes it for the confirmation email, the itinerary
// and the hub, so a mistake here can never change what a guest is charged.
//
// WHERE THE CHOICES COME FROM
// The reserve pop-up sends the guest's choices as one notes line ("Chef
// dinner night: Saturday, Jan 16. Photo session day: ..."). parseTripNotes
// reads that line. Anything it cannot read comes back empty and the email
// says "to be confirmed" rather than guessing.

const DAY_MS = 24 * 60 * 60 * 1000;

function toInt(value) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : 0;
}

function isoToDate(iso) {
  const d = new Date(`${String(iso || "").slice(0, 10)}T12:00:00Z`);
  return Number.isNaN(d.getTime()) ? null : d;
}

function dateToIso(d) {
  return d.toISOString().slice(0, 10);
}

export function addDays(iso, days) {
  const d = isoToDate(iso);
  if (!d) return "";
  return dateToIso(new Date(d.getTime() + days * DAY_MS));
}

// Every date of the stay, check-in through check-out, as ISO strings.
export function stayDates(checkIn, checkOut) {
  const out = [];
  const start = isoToDate(checkIn);
  const end = isoToDate(checkOut);
  if (!start || !end || end < start) return out;
  for (let d = start; d <= end && out.length < 21; d = new Date(d.getTime() + DAY_MS)) out.push(dateToIso(d));
  return out;
}

const fmt = (iso, options) => {
  const d = isoToDate(iso);
  return d ? d.toLocaleDateString("en-US", { timeZone: "UTC", ...options }) : "";
};
// "Saturday, January 16"
export const longDate = (iso) => fmt(iso, { weekday: "long", month: "long", day: "numeric" });
// "Sat, Jan 16"
export const shortDate = (iso) => fmt(iso, { weekday: "short", month: "short", day: "numeric" });
// "January 12"
export const monthDay = (iso) => fmt(iso, { month: "long", day: "numeric" });
// "Jan 12"
export const shortMonthDay = (iso) => fmt(iso, { month: "short", day: "numeric" });

// The pop-up labels a day as "Saturday, Jan 16". Find that day inside the
// stay. Returns "" when the label matches no day of the stay.
export function resolveStayDate(label, checkIn, checkOut) {
  const wanted = String(label || "").trim().toLowerCase();
  if (!wanted) return "";
  for (const iso of stayDates(checkIn, checkOut)) {
    const full = fmt(iso, { weekday: "long", month: "short", day: "numeric" }).toLowerCase();
    if (full === wanted) return iso;
  }
  // Looser: same weekday name and day number.
  const m = wanted.match(/^([a-z]+)[^0-9]*?(\d{1,2})\b/);
  if (m) {
    for (const iso of stayDates(checkIn, checkOut)) {
      const weekday = fmt(iso, { weekday: "long" }).toLowerCase();
      if (weekday.startsWith(m[1].slice(0, 3)) && toInt(iso.slice(8, 10)) === toInt(m[2])) return iso;
    }
  }
  return "";
}

// Reads the pop-up's notes line. Each piece is optional.
export function parseTripNotes(notes) {
  const text = String(notes || "");
  const grab = (re) => {
    const m = text.match(re);
    return m ? m[1].trim() : "";
  };
  const dinner = grab(/Chef dinner night:\s*([^.|]*)/i);
  const marked = [
    /EARLY CHECK-IN 11 AM INCLUDED \(paid in full\)\.?/i,
    /LATE CHECK-OUT 3 PM INCLUDED \(paid in full\)\.?/i,
    /ALL-INCLUSIVE REQUESTED:[^.]*(?:\.\d+[^.]*)*\.?/i,
    /Chef dinner night:[^.|]*\.?/i,
    /Photo session day:[^.|]*\.?/i,
    /Golf:[^.|]*\.?/i,
    /ASKED FOR A DAILY PRIVATE CHEF QUOTE\.?/i,
  ];
  let guestNotes = text;
  for (const re of marked) guestNotes = guestNotes.replace(re, " ");
  guestNotes = guestNotes.replace(/\s+/g, " ").trim();
  return {
    perk: /EARLY CHECK-IN 11 AM INCLUDED/i.test(text) ? "early" : /LATE CHECK-OUT 3 PM INCLUDED/i.test(text) ? "late" : "",
    allInclusive: /ALL-INCLUSIVE REQUESTED/i.test(text),
    dinnerNightLabel: /not picked/i.test(dinner) ? "" : dinner,
    photoDayLabel: grab(/Photo session day:\s*([^.|]*)/i),
    golfNote: grab(/Golf:\s*([^.|]*)/i),
    dailyChefQuote: /ASKED FOR A DAILY PRIVATE CHEF QUOTE/i.test(text),
    guestNotes: guestNotes.slice(0, 300),
  };
}

function hasAddOn(addOns, needle) {
  return (Array.isArray(addOns) ? addOns : []).some((a) => {
    const text = typeof a === "string" ? a : [a?.id, a?.title, a?.name].filter(Boolean).join(" ");
    return text.toLowerCase().replace(/[_-]+/g, " ").includes(needle);
  });
}

// Built once at checkout and saved on the booking as `trip`.
//   fishFeastStay / directStay: the priced stay objects from fish-feast.js and
//   stay.js (one or neither is set; neither means the older booking flow).
export function buildTrip({ fishFeastStay = null, directStay = null, notes = "", addOns = [], adults = 0, children = 0, checkIn = "", checkOut = "" } = {}) {
  if (!fishFeastStay && !directStay) return null;
  const parsed = parseTripNotes(notes);
  const adultCount = Math.max(0, toInt(adults));
  const kidCount = Math.max(0, toInt(children));
  const stay = fishFeastStay || directStay;
  const packaged = Boolean(fishFeastStay) || directStay?.pkg === "signature";

  // Dinner plates. In a package 8 plates are included and go to the adults
  // first; extra plates are what the guest added on top.
  let chef = null;
  if (packaged) {
    const includedAdults = Math.min(adultCount, 8);
    const includedKids = Math.min(kidCount, 8 - includedAdults);
    chef = { adults: includedAdults + toInt(stay.extraAdultPlates), kids: includedKids + toInt(stay.extraKidPlates) };
  } else if (toInt(directStay?.chefPlates) > 0) {
    chef = { adults: toInt(directStay.chefPlates), kids: toInt(directStay.chefKidPlates) };
  }
  if (chef) {
    chef.nightLabel = parsed.dinnerNightLabel;
    chef.night = resolveStayDate(parsed.dinnerNightLabel, checkIn, checkOut);
  }

  const photoOn = hasAddOn(addOns, "photo") || Boolean(parsed.photoDayLabel) || (directStay?.pkg === "signature");
  const photo = photoOn
    ? { dayLabel: parsed.photoDayLabel, day: resolveStayDate(parsed.photoDayLabel, checkIn, checkOut) }
    : null;

  const utv = stay.utv
    ? { riders: toInt(stay.utv.riders), days: toInt(stay.utv.days) === 1 ? 1 : 3, label: String(stay.utv.label || "").slice(0, 120) }
    : null;

  const golfPlayers = toInt(directStay?.golfPlayers);

  return {
    v: 1,
    kind: fishFeastStay ? "ice_fish_feast" : directStay.pkg === "signature" ? "float_feast" : "lodging",
    offer: fishFeastStay ? "winter" : String(directStay.offer || ""),
    perk: parsed.perk,
    allInclusive: Boolean(parsed.allInclusive || directStay?.allInclusive),
    chef,
    grocery: Boolean(fishFeastStay) || directStay?.pkg === "signature" || Boolean(directStay?.grocery),
    ice: Boolean(fishFeastStay) || Boolean(directStay?.iceFishing),
    utv,
    photo,
    golf: golfPlayers ? { players: golfPlayers, note: parsed.golfNote } : null,
    notes: parsed.guestNotes,
  };
}

// ── holidays worth a highlighted tile ────────────────────────────────────
const HOLIDAYS = {
  "2027-01-01": "New Year's Day",
  "2027-01-18": "MLK Day",
  "2027-02-14": "Super Bowl Sunday and Valentine's Day",
  "2027-02-15": "Presidents' Day",
  "2027-05-09": "Mother's Day",
  "2027-05-31": "Memorial Day",
  "2027-06-20": "Father's Day",
  "2027-07-04": "4th of July",
  "2027-09-06": "Labor Day",
  "2027-11-25": "Thanksgiving",
  "2027-12-25": "Christmas Day",
  "2027-12-31": "New Year's Eve",
  "2028-01-01": "New Year's Day",
  "2028-01-17": "MLK Day",
  "2028-02-14": "Valentine's Day",
  "2028-02-21": "Presidents' Day",
};

export const CHEF_ARRIVES = "4:30 PM";
export const DINNER_SERVED = "5:30 PM";
export const UTV_DELIVERY = "9:00 AM";
export const UTV_PICKUP = "5:00 PM";
export const PHOTO_TIME = "1:00 to 2:00 PM";

// Which stay days the UTVs are on site: delivered the morning after check-in
// when the rental fits, otherwise pulled earlier so it ends by check-out day.
export function utvDayRange(trip, dates) {
  if (!trip?.utv || dates.length < 2) return null;
  const last = dates.length - 1;
  const days = Math.min(trip.utv.days === 1 ? 1 : 3, dates.length);
  let start = 1;
  if (start + days - 1 > last) start = Math.max(0, last - days + 1);
  return { start, end: start + days - 1 };
}

/**
 * The day-by-day itinerary. `times`: { checkIn: "11:00 AM", checkOut: "11:00 AM",
 * early: bool, late: bool, earlyNote: "", lateNote: "" }.
 * Returns [] when there is nothing beyond check-in and check-out to show.
 * Each day: { pre?, iso, dow, day, mon, title, holiday, rail, items: [{ time, icon, text, sub }] }
 */
export function buildItinerary(trip, { checkIn, checkOut, times = {} } = {}) {
  if (!trip || !(trip.chef || trip.grocery || trip.ice || trip.utv || trip.photo)) return [];
  const dates = stayDates(checkIn, checkOut);
  if (dates.length < 2) return [];
  const utv = utvDayRange(trip, dates);
  const days = [];

  const pre = [];
  if (trip.grocery) {
    pre.push({ icon: "basket", text: times.early ? "In the evening, groceries are picked up and stocked" : "The morning you arrive, groceries are picked up and stocked" });
  }
  if (trip.ice) pre.push({ icon: "fish", text: "Ice fishing tent set up on Nick Lake" });
  if (pre.length) days.push({ pre: true, title: times.early ? "The day before you arrive" : "Before you arrive", items: pre });

  dates.forEach((iso, i) => {
    const items = [];
    if (i === 0) {
      items.push({ icon: "key", time: times.checkIn || "3:00 PM", text: "Check-in", sub: times.early ? (times.earlyNote || "Early check-in") : "" });
      if (trip.ice) items.push({ icon: "fish", text: "Ice fishing tent is ready all stay", sub: "Just turn on the heat" });
    }
    if (utv && i >= utv.start && i <= utv.end) {
      if (i === utv.start) {
        items.push({ icon: "utv", time: UTV_DELIVERY, text: "UTVs delivered", sub: "Waiver signed, machine walkthrough with Dana from Trailhead Adventures" });
      } else {
        items.push({ icon: "utv", text: "UTVs on site. Hit the trails any time." });
      }
    }
    if (trip.chef?.night === iso) {
      items.push({ icon: "chef", time: CHEF_ARRIVES, text: "Private chef 5-course dinner", sub: `Your chef arrives at ${CHEF_ARRIVES}. Dinner is served in the Coach House at ${DINNER_SERVED}. Cleanup included.` });
    }
    if (trip.photo?.day === iso) {
      items.push({ icon: "camera", time: PHOTO_TIME, text: "Family photography session", sub: "Up to a 60-minute session" });
    }
    if (utv && i === utv.end) items.push({ icon: "utv", time: UTV_PICKUP, text: "UTVs picked up" });
    if (i === dates.length - 1) {
      items.push({ icon: "key", time: times.checkOut || "11:00 AM", text: "Check-out", sub: times.late ? (times.lateNote || "Late check-out") : "" });
    }
    if (!items.length) items.push({ icon: "home", text: "Nothing scheduled. The day is yours." });
    days.push({
      iso,
      dow: fmt(iso, { weekday: "short" }),
      day: String(toInt(iso.slice(8, 10))),
      mon: fmt(iso, { month: "short" }),
      holiday: HOLIDAYS[iso] || "",
      rail: Boolean(utv && i >= utv.start && i <= utv.end),
      items,
    });
  });
  return days;
}

// ── trip checklist (what we need from the guest, and when) ───────────────
export const PROTEINS = ["Beef", "Poultry", "Pork", "Fish", "Vegetarian"];
export const MARKETPLACE_URL = "https://shop.shopmarketplacefoods.com/store/marketplace-foods/storefront";

// Dates the guest needs to know. `today` is an ISO date in Central time.
export function tripDeadlines(trip, { checkIn, times = {}, today = "" } = {}) {
  const out = {};
  if (trip?.chef) {
    const due = addDays(checkIn, -14);
    out.proteinsBy = due;
    // Booked inside two weeks: there is no future date to give.
    out.proteinsSoon = Boolean(today && due && due <= today);
    out.menuChangesBy = trip.chef.night ? addDays(trip.chef.night, -3) : "";
  }
  if (trip?.grocery) {
    out.groceryFrom = addDays(checkIn, -2);
    out.groceryTo = addDays(checkIn, -1);
    out.groceryPickup = times.early ? `${longDate(addDays(checkIn, -1))} evening` : `the morning of ${longDate(checkIn)}`;
  }
  return out;
}

const cleanLine = (value, max) => String(value ?? "").replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, max);

// Sanitizes what the hub posts. Returns { guests, kidsNotes, grocery } with
// only the keys that were sent, or { error }.
export function sanitizeChecklistInput(input, trip) {
  const out = {};
  if (!trip) return { error: "no_checklist" };
  if (input?.guests !== undefined) {
    if (!trip.chef) return { error: "no_chef_dinner" };
    if (!Array.isArray(input.guests)) return { error: "guests_invalid" };
    const max = Math.min(24, toInt(trip.chef.adults) + toInt(trip.chef.kids));
    const guests = [];
    for (const row of input.guests.slice(0, max)) {
      const name = cleanLine(row?.name, 60);
      const protein = PROTEINS.find((p) => p.toLowerCase() === cleanLine(row?.protein, 20).toLowerCase()) || "";
      if (!name && !protein) continue;
      guests.push({ name, protein, kid: row?.kid === true });
    }
    out.guests = guests;
    out.kidsNotes = cleanLine(input.kidsNotes, 600);
  }
  if (input?.grocery !== undefined) {
    if (!trip.grocery) return { error: "no_grocery" };
    const status = cleanLine(input.grocery, 20).toLowerCase();
    if (!["ordered", "no_thanks", ""].includes(status)) return { error: "grocery_invalid" };
    out.grocery = status;
  }
  if (!Object.keys(out).length) return { error: "nothing_to_save" };
  return out;
}

// What the hub needs to draw the checklist. `saved` is booking.checklist.
export function buildChecklistView(trip, saved, { checkIn, times = {}, today = "" } = {}) {
  if (!trip || !(trip.chef || trip.grocery)) return null;
  const d = tripDeadlines(trip, { checkIn, times, today });
  const view = {};
  if (trip.chef) {
    const guests = Array.isArray(saved?.chef?.guests) ? saved.chef.guests : [];
    const plates = toInt(trip.chef.adults) + toInt(trip.chef.kids);
    view.chef = {
      adults: toInt(trip.chef.adults),
      kids: toInt(trip.chef.kids),
      night: trip.chef.night ? longDate(trip.chef.night) : "",
      dueBy: d.proteinsSoon ? "" : longDate(d.proteinsBy),
      changesBy: d.menuChangesBy ? longDate(d.menuChangesBy) : "",
      proteins: PROTEINS,
      guests,
      kidsNotes: String(saved?.chef?.kidsNotes || ""),
      done: plates > 0 && guests.filter((g) => g.name && g.protein).length >= plates,
    };
  }
  if (trip.grocery) {
    const status = String(saved?.grocery?.status || "");
    view.grocery = {
      from: longDate(d.groceryFrom),
      to: longDate(d.groceryTo),
      open: Boolean(today && d.groceryFrom && today >= d.groceryFrom),
      pickup: d.groceryPickup,
      url: MARKETPLACE_URL,
      status,
      done: status === "ordered" || status === "no_thanks",
    };
  }
  return view;
}

// Plain text for the team email when a guest saves their proteins, laid out
// to forward to the chef.
export function proteinSummaryText({ guests = [], kidsNotes = "" } = {}) {
  const counts = {};
  for (const g of guests) if (g.protein) counts[g.protein] = (counts[g.protein] || 0) + 1;
  return [
    ...guests.map((g) => `${g.name || "(no name)"}${g.kid ? " (kid)" : ""}: ${g.protein || "not picked"}`),
    "",
    `Totals: ${PROTEINS.filter((p) => counts[p]).map((p) => `${counts[p]} ${p}`).join(", ") || "none picked"}`,
    kidsNotes ? `Kids' requests and allergies: ${kidsNotes}` : "",
  ].filter((line, i, all) => line || (i > 0 && all[i - 1])).join("\n");
}

// ── reminders and the post-stay email: what is due, as pure date logic ────
function daysBetween(fromIso, toIso) {
  const a = isoToDate(fromIso);
  const b = isoToDate(toIso);
  return a && b ? Math.round((b.getTime() - a.getTime()) / DAY_MS) : NaN;
}

/**
 * Checklist reminders due today. `view` is buildChecklistView's result,
 * `sent` is booking.notifications.tripNudges, `bookedOn` the ISO date the
 * booking was made (a guest who booked yesterday just got the confirmation
 * and is not nagged yet). Returns keys from:
 *   proteins_soon  3 days before the protein deadline
 *   proteins_due   on or after the deadline, until check-in
 *   grocery_open   the two days ordering is open
 */
export function dueTripNudges({ trip, view, checkIn, today, sent = {}, bookedOn = "" } = {}) {
  const out = [];
  if (!trip || !view || !today || !checkIn || today >= checkIn) return out;
  if (bookedOn && daysBetween(bookedOn, today) < 2) return out;
  const d = tripDeadlines(trip, { checkIn, today });
  if (view.chef && !view.chef.done) {
    if (today >= d.proteinsBy) {
      if (!sent.proteins_due) out.push("proteins_due");
    } else if (today >= addDays(d.proteinsBy, -3) && !sent.proteins_soon) {
      out.push("proteins_soon");
    }
  }
  if (view.grocery && !view.grocery.done && today >= d.groceryFrom && today <= d.groceryTo && !sent.grocery_open) {
    out.push("grocery_open");
  }
  return out;
}

/**
 * Where a checked-out booking is in the post-stay flow. `hour` is the hour of
 * day in Central (0 to 23). `state` is booking.postStay.
 *   "ask"   email the team the approve / skip buttons (only when the rebook
 *           offer is switched on): from 2 PM on check-out day
 *   "send"  send the guest the thank-you and review ask: from 11 AM the day
 *           after check-out, about 24 hours after they left
 *   null    nothing to do (not yet, already sent, or more than 5 days ago)
 */
export function postStayStage({ checkOut, today, hour = 0, state = {}, offerLive = false } = {}) {
  if (!checkOut || !today || state?.sentAt) return null;
  const days = daysBetween(checkOut, today);
  if (!(days >= 0 && days <= 5)) return null;
  if ((days === 1 && hour >= 11) || days >= 2) return "send";
  if (offerLive && !state?.askedAt && ((days === 0 && hour >= 14) || days === 1)) return "ask";
  return null;
}

// "MLK weekend 2028" style label is not knowable from dates alone, so the
// rebook line names the same dates a year on: "January 13 to 17, 2028".
export function sameTimeNextYear(checkIn, checkOut) {
  const a = isoToDate(checkIn);
  const b = isoToDate(checkOut);
  if (!a || !b) return "";
  // Same weekday pattern next year: 52 weeks on.
  const from = dateToIso(new Date(a.getTime() + 364 * DAY_MS));
  const to = dateToIso(new Date(b.getTime() + 364 * DAY_MS));
  const sameMonth = from.slice(0, 7) === to.slice(0, 7);
  return `${monthDay(from)} to ${sameMonth ? String(toInt(to.slice(8, 10))) : monthDay(to)}, ${to.slice(0, 4)}`;
}

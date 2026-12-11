// Add to My Stay: what a booked guest can still add, and what it costs.
//
// This module only works out prices. It never charges: index.js takes a quote
// from here, shows it to the guest on a confirm screen, and charges the saved
// card only for a quote this module produced a second time on the server.
// Nothing the browser sends can change a price.
//
// Prices come from the same generated tables the booking pages use
// (stay-data.js and fish-feast-data.js), so an add-on costs the same after
// booking as it does at booking. Tax is WI 5.5%, the same as checkout.
import { STAY_OFFERS } from "./stay-data.js";
import { priceFishFeastUtv } from "./fish-feast.js";
import { stayDates, addDays, longDate } from "./trip.js";

export const ADD_ON_TAX_RATE = 0.055;

// Days before check-in an add-on can still be bought in one tap. Inside the
// window it becomes a request, because a partner has to confirm it first.
const INSTANT_CUTOFF_DAYS = { chef: 7, grocery: 3, utv: 3, golf: 3, ice: 3 };

function toInt(value) {
  const n = Number.parseInt(value, 10);
  return Number.isFinite(n) ? n : 0;
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, toInt(value)));
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

function offerConfig(facts) {
  const offer = String(facts?.trip?.offer || facts?.season || "").toLowerCase();
  return STAY_OFFERS[offer] || null;
}

// Nights the guest sleeps at the lodge: check-in day through the day before check-out.
function stayNights(facts) {
  return stayDates(facts.checkIn, facts.checkOut).slice(0, -1);
}

function instantOpen(id, facts) {
  if (!facts.today || !facts.checkIn) return false;
  return facts.today <= addDays(facts.checkIn, -INSTANT_CUTOFF_DAYS[id]);
}

/**
 * What this booking can add. `facts`: { trip, season, checkIn, checkOut,
 * adults, children, today, early, late }.
 * Each item: { id, title, icon, mode: "instant" | "request", price, fields? }.
 * Returns [] for a booking with no trip record (older bookings).
 */
export function listAddOns(facts) {
  const trip = facts?.trip;
  const cfg = offerConfig(facts);
  if (!trip || !cfg) return [];
  const winter = String(trip.offer || facts.season) === "winter";
  const adults = Math.max(0, toInt(facts.adults));
  const kids = Math.max(0, toInt(facts.children));
  const mode = (id) => (instantOpen(id, facts) ? "instant" : "request");
  const items = [];

  if (!trip.chef && cfg.chefPlate > 0) {
    items.push({
      id: "chef",
      title: "Private chef 5-course dinner",
      icon: "chef",
      mode: mode("chef"),
      price: `$${cfg.chefPlate} per adult plate, $${cfg.chefKidPlate} per kid plate. ${cfg.chefMin} adult plates minimum.`,
      fields: [
        { name: "plates", label: "Adult plates", type: "number", min: cfg.chefMin, max: cfg.chefMax, value: clamp(adults, cfg.chefMin, cfg.chefMax) },
        { name: "kidPlates", label: "Kid plates", type: "number", min: 0, max: 15, value: clamp(kids, 0, 15) },
        { name: "night", label: "Dinner night", type: "select", options: stayNights(facts).map((iso) => ({ value: iso, label: longDate(iso) })) },
      ],
    });
  }
  if (!trip.grocery && cfg.grocery > 0) {
    items.push({ id: "grocery", title: "Grocery stocking", icon: "basket", mode: mode("grocery"), price: `$${cfg.grocery}. You order from Marketplace Foods, we pick up and stock the lodge.` });
  }
  if (!trip.utv) {
    const longStay = stayNights(facts).length >= 3;
    items.push({
      id: "utv",
      title: "UTV rental",
      icon: "utv",
      mode: mode("utv"),
      price: "Priced by riders and rental length. Delivery and fuel included.",
      fields: [
        { name: "riders", label: "Riders", type: "number", min: 1, max: 16, value: clamp(adults + kids, 1, 16) },
        { name: "days", label: "Rental", type: "select", options: [...(longStay ? [{ value: "3", label: "3 days" }] : []), { value: "1", label: "1 day" }] },
      ],
    });
  }
  if (!winter && !trip.golf && cfg.golf > 0) {
    items.push({
      id: "golf",
      title: "Local golf package",
      icon: "golf",
      mode: mode("golf"),
      price: `$${cfg.golf} per player.`,
      fields: [{ name: "players", label: "Players", type: "number", min: 1, max: 16, value: clamp(adults, 1, 16) }],
    });
  }
  if (winter && !trip.ice && cfg.iceFishing > 0) {
    items.push({ id: "ice", title: "Ice fishing experience", icon: "fish", mode: mode("ice"), price: `$${cfg.iceFishing}. Tent on Nick Lake, set up and ready.` });
  }

  // Not priced here yet, so these go to us as a request.
  if (!trip.photo) items.push({ id: "photo", title: "Family photography session", icon: "camera", mode: "request" });
  if (!facts.early) items.push({ id: "early", title: "Early check-in, 11 AM", icon: "key", mode: "request" });
  if (!facts.late) items.push({ id: "late", title: "Late check-out, 3 PM", icon: "clock", mode: "request" });
  items.push({ id: "daily_chef", title: "Daily private chef services", icon: "cloche", mode: "request" });
  return items;
}

/**
 * Prices one add-on for this booking. Returns
 *   { id, title, lines: [{ label, cents }], subtotalCents, taxCents, totalCents, patch }
 * where `patch` is what the purchase adds to booking.trip, or { error }.
 */
export function quoteAddOn(id, input, facts) {
  const item = listAddOns(facts).find((entry) => entry.id === id);
  if (!item) return { error: "not_available" };
  if (item.mode !== "instant") return { error: "request_only" };
  const cfg = offerConfig(facts);
  const lines = [];
  let patch = null;

  if (id === "chef") {
    const plates = toInt(input?.plates);
    const kidPlates = toInt(input?.kidPlates);
    const night = String(input?.night || "");
    if (plates < cfg.chefMin || plates > cfg.chefMax || kidPlates < 0 || kidPlates > 15) return { error: "plates_invalid" };
    if (!stayNights(facts).includes(night)) return { error: "night_invalid" };
    lines.push({ label: `Private chef 5-course dinner, ${plural(plates, "adult plate")}`, cents: plates * cfg.chefPlate * 100 });
    if (kidPlates) lines.push({ label: plural(kidPlates, "kid plate"), cents: kidPlates * cfg.chefKidPlate * 100 });
    patch = { chef: { adults: plates, kids: kidPlates, night, nightLabel: longDate(night) } };
  } else if (id === "grocery") {
    lines.push({ label: "Grocery stocking", cents: cfg.grocery * 100 });
    patch = { grocery: true };
  } else if (id === "utv") {
    const days = toInt(input?.days) === 1 ? 1 : 3;
    if (days === 3 && stayNights(facts).length < 3) return { error: "days_invalid" };
    const utv = priceFishFeastUtv(input?.riders, days);
    if (!utv) return { error: "riders_invalid" };
    lines.push({ label: `UTV rental: ${utv.days}-day, ${utv.label}`, cents: utv.dollars * 100 });
    patch = { utv: { riders: utv.riders, days: utv.days, label: utv.label } };
  } else if (id === "golf") {
    const players = toInt(input?.players);
    if (players < 1 || players > 16) return { error: "players_invalid" };
    lines.push({ label: `Local golf package, ${plural(players, "player")}`, cents: players * cfg.golf * 100 });
    patch = { golf: { players, note: "" } };
  } else if (id === "ice") {
    lines.push({ label: "Ice fishing experience", cents: cfg.iceFishing * 100 });
    patch = { ice: true };
  } else {
    return { error: "not_available" };
  }

  const subtotalCents = lines.reduce((sum, line) => sum + line.cents, 0);
  if (!(subtotalCents > 0)) return { error: "price_unavailable" };
  const taxCents = Math.round(subtotalCents * ADD_ON_TAX_RATE);
  return { id, title: item.title, lines, subtotalCents, taxCents, totalCents: subtotalCents + taxCents, patch };
}

// booking.trip after a purchase.
export function applyAddOnPatch(trip, patch) {
  return { ...(trip || {}), ...(patch || {}) };
}

// A short stable fingerprint of what was bought, for the Stripe idempotency
// key: the same tap twice is one charge, a different choice is a new one.
export function addOnFingerprint(quote) {
  return `${quote.id}-${quote.totalCents}-${JSON.stringify(quote.patch).replace(/[^A-Za-z0-9]/g, "").slice(0, 80)}`;
}

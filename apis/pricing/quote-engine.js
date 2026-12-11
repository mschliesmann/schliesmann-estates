export class QuoteEngineConfigurationError extends Error {
  constructor(message, details = {}) {
    super(message);
    this.name = "QuoteEngineConfigurationError";
    this.code = "QUOTE_ENGINE_CONFIGURATION_ERROR";
    this.details = details;
  }
}

function normalizeKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function compactKey(value) {
  return normalizeKey(value).replace(/_/g, "");
}

function addAlias(aliases, value) {
  const normalized = normalizeKey(value);
  if (normalized) aliases.add(normalized);

  const compacted = compactKey(value);
  if (compacted) aliases.add(compacted);
}

function getAddOnAliases(value) {
  const aliases = new Set();
  const normalized = normalizeKey(value);
  const compacted = compactKey(value);

  addAlias(aliases, normalized);

  if (normalized.includes("chef") || normalized.includes("dinner")) {
    addAlias(aliases, "private_chef_dinner");
    addAlias(aliases, "private_chef_dinner_per_plate");
    addAlias(aliases, "chef_dinner");
  }

  if (normalized.includes("grocery") || normalized.includes("stock")) {
    addAlias(aliases, "grocery_stock_delivery");
    addAlias(aliases, "grocery_stock_and_delivery");
    addAlias(aliases, "stocked_grocery_delivery");
  }

  if (normalized.includes("late") && (compacted.includes("checkout") || normalized.includes("check_out"))) {
    addAlias(aliases, "late_checkout");
    addAlias(aliases, "late_check_out");
  }

  if (normalized.includes("early") && (compacted.includes("checkin") || normalized.includes("check_in"))) {
    addAlias(aliases, "early_check_in");
    addAlias(aliases, "early_checkin");
  }

  if (normalized.includes("concierge")) {
    addAlias(aliases, "dedicated_trip_concierge");
    addAlias(aliases, "dedicated_concierge");
  }

  if (normalized.includes("photo")) {
    addAlias(aliases, "photography_session_60_mins_brittny");
    addAlias(aliases, "photography_session");
  }

  if (normalized.includes("golf")) {
    addAlias(aliases, "golf_accommodations");
  }

  if (normalized.includes("fish")) {
    if (normalized.includes("half")) addAlias(aliases, "open_water_half_day_travis");
    if (normalized.includes("full")) addAlias(aliases, "open_water_full_day_travis");
  }

  if (normalized.includes("utv") || normalized.includes("snowmobile") || normalized.includes("trailhead")) {
    if (normalized.includes("6") && normalized.includes("weekender")) addAlias(aliases, "utv_6_seater_weekender");
    if (normalized.includes("4") && normalized.includes("weekender")) addAlias(aliases, "utv_4_seater_weekender");
    if (normalized.includes("2") && normalized.includes("weekender")) addAlias(aliases, "utv_2_seater_weekender");
    if (normalized.includes("utv_adventure") || normalized.includes("full_day") || normalized.includes("adventure")) addAlias(aliases, "utv_6_seater_daily");
    if (normalized.includes("6") && normalized.includes("daily")) addAlias(aliases, "utv_6_seater_daily");
    if (normalized.includes("4") && normalized.includes("daily")) addAlias(aliases, "utv_4_seater_daily");
    if (normalized.includes("2") && normalized.includes("daily")) addAlias(aliases, "utv_2_seater_daily");
    if (normalized.includes("snowmobile") && normalized.includes("weekender")) addAlias(aliases, "snowmobile_1_sled_weekender");
    if (normalized.includes("snowmobile") && normalized.includes("daily")) addAlias(aliases, "snowmobile_1_sled_daily");
    if (normalized.includes("refuel")) addAlias(aliases, "trailhead_machine_refuel");
    if (normalized.includes("early") && normalized.includes("delivery")) addAlias(aliases, "trailhead_early_delivery_fee");
    if (!normalized.includes("early") && normalized.includes("delivery")) addAlias(aliases, "trailhead_delivery_fee");
  }

  return [...aliases].filter(Boolean);
}

function parseMoney(value) {
  if (value == null || value === "") return null;
  const numeric = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(numeric) ? numeric : null;
}

function roundCurrency(value) {
  return Number(Number(value || 0).toFixed(2));
}

function getFirstMoney(row, keys) {
  for (const key of keys) {
    const amount = parseMoney(row?.[key]);
    if (amount != null) return amount;
  }

  return null;
}

function isBlank(value) {
  return String(value ?? "").trim() === "";
}

function rowMatchesRequestedPackage(row, input) {
  const requestedPackageId = normalizeKey(input.package_id);
  const requestedPackageName = normalizeKey(input.package_name);
  const rowPackageId = normalizeKey(row.package_id || row.package_key || row.package);
  const rowPackageName = normalizeKey(row.package_name || row.package_title || row.package);

  if (requestedPackageId && (rowPackageId === requestedPackageId || rowPackageName === requestedPackageId)) {
    return true;
  }

  return Boolean(
    requestedPackageName &&
    (rowPackageName === requestedPackageName || rowPackageId === requestedPackageName)
  );
}

function rowMatchesDateWindow(row, input) {
  const rowWeekId = String(row.week_id || "").trim();
  const rowCheckIn = String(row.check_in || "").trim();
  const rowCheckOut = String(row.check_out || "").trim();
  const rowNights = Number(row.nights || row.nights_anchor || 0);

  if (rowWeekId && rowWeekId !== input.week_id) return false;
  if (rowCheckIn && rowCheckIn !== input.check_in) return false;
  if (rowCheckOut && rowCheckOut !== input.check_out) return false;
  if (Number.isFinite(rowNights) && rowNights > 0 && rowNights !== input.nights) return false;

  return true;
}

function findPackagePricingRow(packagePricingRows, input) {
  return packagePricingRows.find((row) => (
    rowMatchesRequestedPackage(row, input) &&
    rowMatchesDateWindow(row, input)
  ));
}

function getPackageSubtotal(packageRow) {
  return getFirstMoney(packageRow, [
    "package_subtotal",
    "base_price",
    "list_price",
    "total_price",
    "price",
  ]);
}

function normalizePricingType(value) {
  const normalized = normalizeKey(value);
  if (normalized.includes("per_guest") || normalized.includes("per_person") || normalized.includes("per_plate")) {
    return "per_guest";
  }
  if (normalized.includes("per_pet")) return "per_pet";
  if (normalized.includes("per_day")) return "per_day";
  if (normalized.includes("per_night")) return "per_night";
  if (normalized.includes("per_rider")) return "per_rider";
  return "flat";
}

function getRuleQuantity(rule, input) {
  const quantitySource = normalizeKey(rule.quantity_source || rule.quantity || rule.quantity_rule);
  const threshold = Number(rule.threshold || rule.guest_threshold || rule.pet_threshold || 0);

  if (quantitySource === "pets") return input.pets;
  if (quantitySource === "guests") return input.guests;
  if (quantitySource === "guests_over_threshold") return Math.max(0, input.guests - threshold);
  if (quantitySource === "nights") return input.nights;

  const explicitQuantity = Number(rule.default_quantity || rule.qty || 1);
  return Number.isFinite(explicitQuantity) && explicitQuantity > 0 ? explicitQuantity : 1;
}

function feeRuleApplies(rule, input) {
  const key = normalizeKey(rule.fee_key || rule.key || rule.label);
  const triggerType = normalizeKey(rule.trigger_type || rule.trigger || key);
  const threshold = Number(rule.threshold || rule.guest_threshold || rule.pet_threshold || 0);

  if (key.includes("pet") || triggerType.includes("pet")) {
    if (triggerType.includes("exact")) return input.pets === threshold;
    return input.pets >= (threshold || 1);
  }

  if (key.includes("additional_guest") || key.includes("extra_guest") || triggerType.includes("guest")) {
    return input.guests > threshold;
  }

  return ["always", "flat", "required"].includes(triggerType);
}

function buildFeeDetails(feeRows, input) {
  return feeRows
    .filter((rule) => feeRuleApplies(rule, input))
    .map((rule) => {
      const unitPrice = getFirstMoney(rule, ["unit_price", "price", "amount", "total_price"]) || 0;
      const quantity = getRuleQuantity(rule, input);
      const pricingType = normalizePricingType(rule.pricing_type || rule.unit || "");
      const multiplier = pricingType === "per_night" ? input.nights : 1;
      const totalPrice = roundCurrency(unitPrice * quantity * multiplier);

      return {
        label: String(rule.label || rule.fee_label || rule.fee_key || "").trim(),
        key: normalizeKey(rule.fee_key || rule.key || rule.label),
        totalPrice,
        nightlyPrice: input.nights > 0 ? roundCurrency(totalPrice / input.nights) : null,
      };
    })
    .filter((fee) => fee.label && fee.totalPrice > 0);
}

function getRequestedAddOnQuantity(addOn, pricingType, input) {
  const meta = addOn?.meta || {};

  // Golf is priced per round, per player, and must NEVER scale with nights.
  // Quantity = players x rounds, taken straight from the booking selections.
  const haystack = normalizeKey([addOn?.id, addOn?.title, addOn?.itineraryTitle].filter(Boolean).join(" "));
  if (haystack.includes("golf")) {
    const players = Math.max(1, Math.trunc(Number(meta.playerCount)) || 1);
    const rounds = Math.max(1, Math.trunc(Number(meta.roundCount)) || 1);
    return players * rounds;
  }

  if (pricingType === "per_guest") return Number(meta.guestCount || input.guests || 1);
  if (pricingType === "per_rider") return Number(meta.riderCount || 1);
  if (pricingType === "per_day") return Number(meta.roundCount || 1);
  if (pricingType === "per_pet") return Number(input.pets || 1);
  if (pricingType === "per_night") return Number(input.nights || 1);
  return Number(meta.quantity || 1);
}

function getRequestedRiderCount(addOn, input) {
  const riderCount = Number(addOn?.meta?.riderCount);
  if (Number.isFinite(riderCount) && riderCount > 0) return Math.trunc(riderCount);

  const guests = Number(input.guests);
  if (Number.isFinite(guests) && guests > 0) return Math.trunc(guests);

  return 1;
}

function isWebsiteUtvAdventureAddOn(addOn) {
  const normalized = normalizeKey([
    addOn?.id,
    addOn?.title,
    addOn?.itineraryTitle,
  ].filter(Boolean).join(" "));

  return (
    (normalized.includes("utv_adventure") || (normalized.includes("utv") && normalized.includes("adventure"))) &&
    !normalized.includes("weekender")
  );
}

// UTV is a flat per-stay weekender SKU: 4-seater, 6-seater, or two 2-seaters.
// One SKU per stay, charged as-is from the feed (no markup, no per-night or
// per-rider math). The SKU comes from the guest's machine choice, with a
// rider-count fallback for the single-machine options.
function resolveUtvSkuKey(addOn, input) {
  const choice = normalizeKey(addOn?.meta?.utvSku || addOn?.meta?.menuSelection || "");

  // Larger group: no flat SKU fits, so this is coordinated/pickup after booking.
  // Return a key no feed row matches so the engine treats it as contact-to-book.
  if (choice.includes("larger") || choice.includes("pickup")) return "utv_larger_group_pickup";

  if (choice.includes("6")) return "utv_6_seater_weekender";
  if (choice.includes("two") || choice.includes("2_2")) return "utv_2_seater_weekender";
  if (choice.includes("4")) return "utv_4_seater_weekender";
  if (choice.includes("2")) return "utv_2_seater_weekender";

  // No explicit choice: cheapest single machine that seats the rider count,
  // and 7+ riders has no single SKU so it routes to contact-to-book.
  const riders = getRequestedRiderCount(addOn, input);
  if (riders > 6) return "utv_larger_group_pickup";
  return riders > 4 ? "utv_6_seater_weekender" : "utv_4_seater_weekender";
}

function utvRowMatchesSku(row, skuKey) {
  // Only the flat weekender block (PUBLISHED_UPSELLS_V4 A29:B32, category
  // "utv_weekender") prices these SKUs. Ignore the legacy trailhead rows
  // (A3:B13): they hold wholesale prices plus a 25% markup and share the same
  // "utv_*_weekender" labels, so matching them would mischarge (e.g. $699 x 1.25).
  if (row.category !== "utv_weekender") return false;
  const aliases = [row.add_on_key, row.sheet_label, row.label, row.title]
    .filter(Boolean)
    .flatMap(getAddOnAliases);
  return aliases.includes(skuKey);
}

const UTV_COMBO_SKU_KEYS = {
  fourSeater: "utv_4_seater_weekender",
  fiveSeater: "utv_5_seater_weekender",
  sixSeater: "utv_6_seater_weekender",
  twoSeaterPair: "utv_2_seater_weekender",
};

// Sum the flat feed price for each machine in the guest's chosen combo.
function priceUtvCombo(addOnPricingRows, machines) {
  let total = 0;
  let anySelected = false;
  let anyMissing = false;
  const labels = [];
  for (const [key, skuKey] of Object.entries(UTV_COMBO_SKU_KEYS)) {
    const count = Math.max(0, Math.trunc(Number(machines?.[key]) || 0));
    if (count <= 0) continue;
    anySelected = true;
    const row = addOnPricingRows.find((r) => utvRowMatchesSku(r, skuKey));
    if (!row) { anyMissing = true; continue; }
    const price = getFirstMoney(row, ["unit_price", "price", "amount", "total_price"]) || 0;
    total += price * count;
    labels.push(`(${count}) ${String(row.sheet_label || row.label || skuKey).trim()}`);
  }
  return { total: roundCurrency(total), anySelected, anyMissing, label: labels.join(" + ") };
}

function rowMatchesAddOn(row, addOn) {
  const candidates = [
    row.add_on_key,
    row.add_on_id,
    row.sheet_label,
    row.label,
    row.title,
  ].flatMap(getAddOnAliases);

  const requested = [
    addOn.id,
    addOn.title,
    addOn.itineraryTitle,
  ].flatMap(getAddOnAliases);

  return requested.some((requestedValue) => (
    candidates.some((candidate) => (
      candidate === requestedValue ||
      candidate.includes(requestedValue) ||
      requestedValue.includes(candidate)
    ))
  ));
}

function buildAddOnDetails(addOnPricingRows, requestedAddOns, input) {
  return requestedAddOns.map((addOn) => {
    if (isWebsiteUtvAdventureAddOn(addOn)) {
      // Machine-builder combo: sum the flat feed price of each chosen machine.
      const machines = addOn?.meta?.utvMachines;
      if (machines && typeof machines === "object") {
        const combo = priceUtvCombo(addOnPricingRows, machines);
        if (combo.anySelected && !combo.anyMissing && combo.total > 0) {
          return {
            id: addOn.id,
            title: addOn.title || addOn.itineraryTitle || addOn.id,
            itineraryTitle: addOn.itineraryTitle || addOn.title || addOn.id,
            meta: { ...(addOn.meta || {}) },
            totalPrice: combo.total,
            priceStatus: "code",
            sheetLabel: combo.label,
            sheetQuantity: 1,
          };
        }
        // Combo chosen but the feed is missing one or more SKU rows: contact to book.
        return {
          id: addOn.id,
          title: addOn.title || addOn.itineraryTitle || addOn.id,
          itineraryTitle: addOn.itineraryTitle || addOn.title || addOn.id,
          meta: { ...(addOn.meta || {}) },
          totalPrice: null,
          priceStatus: "tbd",
          sheetLabel: "",
          sheetQuantity: 1,
        };
      }

      const skuKey = resolveUtvSkuKey(addOn, input);
      const skuRow = addOnPricingRows.find((row) => utvRowMatchesSku(row, skuKey));

      if (skuRow) {
        // Flat per-stay price, taken as-is from the feed. One SKU, quantity 1.
        const unitPrice = getFirstMoney(skuRow, ["unit_price", "price", "amount", "total_price"]) || 0;
        return {
          id: addOn.id,
          title: addOn.title || addOn.itineraryTitle || addOn.id,
          itineraryTitle: addOn.itineraryTitle || addOn.title || addOn.id,
          meta: { ...(addOn.meta || {}), utvSku: skuKey },
          totalPrice: roundCurrency(unitPrice),
          priceStatus: "code",
          sheetLabel: String(skuRow.sheet_label || skuRow.label || skuRow.title || "").trim(),
          sheetQuantity: 1,
        };
      }

      // SKU not in the feed yet: contact-to-book so it never auto-charges a
      // wrong amount and never breaks the rest of the quote.
      return {
        id: addOn.id,
        title: addOn.title || addOn.itineraryTitle || addOn.id,
        itineraryTitle: addOn.itineraryTitle || addOn.title || addOn.id,
        meta: { ...(addOn.meta || {}), utvSku: skuKey },
        totalPrice: null,
        priceStatus: "tbd",
        sheetLabel: "",
        sheetQuantity: 1,
      };
    }

    const pricingRow = addOnPricingRows.find((row) => rowMatchesAddOn(row, addOn));

    if (!pricingRow) {
      return {
        id: addOn.id,
        title: addOn.title || addOn.itineraryTitle || addOn.id,
        itineraryTitle: addOn.itineraryTitle || addOn.title || addOn.id,
        meta: addOn.meta || {},
        totalPrice: null,
        priceStatus: "missing_pricing_rule",
        sheetLabel: "",
        sheetQuantity: null,
      };
    }

    const unitPrice = getFirstMoney(pricingRow, ["unit_price", "price", "amount", "total_price"]) || 0;
    const pricingType = normalizePricingType(pricingRow.pricing_type || pricingRow.pricing_unit || pricingRow.unit);
    const quantity = getRequestedAddOnQuantity(addOn, pricingType, input);
    const totalPrice = roundCurrency(unitPrice * (Number.isFinite(quantity) && quantity > 0 ? quantity : 1));

    return {
      id: addOn.id,
      title: addOn.title || addOn.itineraryTitle || addOn.id,
      itineraryTitle: addOn.itineraryTitle || addOn.title || addOn.id,
      meta: addOn.meta || {},
      totalPrice,
      priceStatus: "code",
      sheetLabel: String(pricingRow.sheet_label || pricingRow.label || pricingRow.title || "").trim(),
      sheetQuantity: quantity,
    };
  });
}

function buildBreakdown({ packageSubtotal, feeDetails, addOnDetails, nights }) {
  const totalFees = feeDetails.reduce((sum, fee) => sum + Number(fee.totalPrice || 0), 0);
  const addOnsSubtotal = addOnDetails.reduce((sum, addOn) => sum + Number(addOn.totalPrice || 0), 0);
  const finalTotal = packageSubtotal + totalFees + addOnsSubtotal;

  return [
    {
      label: "Base Nightly Rate",
      key: "base_nightly_rate",
      amount: nights > 0 ? roundCurrency(packageSubtotal / nights) : null,
      perPerson: null,
    },
    {
      label: "Total Fees Per Night",
      key: "total_fees_per_night",
      amount: nights > 0 ? roundCurrency(totalFees / nights) : null,
      perPerson: null,
    },
    {
      label: "Total Add-Ons Per Night",
      key: "total_add_ons_per_night",
      amount: nights > 0 ? roundCurrency(addOnsSubtotal / nights) : null,
      perPerson: null,
    },
    {
      label: "Effective Nightly Rate",
      key: "effective_nightly_rate",
      amount: nights > 0 ? roundCurrency(finalTotal / nights) : null,
      perPerson: null,
    },
    {
      label: "Package Subtotal",
      key: "package_subtotal",
      amount: roundCurrency(packageSubtotal),
      perPerson: null,
    },
    {
      label: "Add-Ons Subtotal",
      key: "add_ons_subtotal",
      amount: roundCurrency(addOnsSubtotal),
      perPerson: null,
    },
    {
      label: "Final Total",
      key: "final_total",
      amount: roundCurrency(finalTotal),
      perPerson: null,
    },
  ];
}

export function calculateReservationQuote(input, rules = {}) {
  const packagePricingRows = Array.isArray(rules.packagePricingRows) ? rules.packagePricingRows : [];
  const addOnPricingRows = Array.isArray(rules.addOnPricingRows) ? rules.addOnPricingRows : [];
  let feeRows = Array.isArray(rules.feeRows) ? rules.feeRows : [];
  const requestedAddOns = Array.isArray(input.requestedAddOns) ? input.requestedAddOns : [];

  // Direct-lodging (summer) mode: the lodging total is computed upstream from the
  // live Hostaway nightly calendar and passed in as input.lodgingSubtotal. In this
  // mode we bypass the flat package ladder entirely and do NOT add a separate
  // cleaning fee, since cleaning is folded into the nightly rate. Fall/winter
  // package pricing (no lodgingSubtotal) keeps using the ladder below.
  const directLodging = Number(input.lodgingSubtotal);
  const useDirectLodging = Number.isFinite(directLodging) && directLodging > 0;

  let packageSubtotal;
  let matchedPackageRowDebug = null;

  if (useDirectLodging) {
    packageSubtotal = directLodging;
    feeRows = feeRows.filter(
      (row) => !normalizeKey(row.fee_key || row.key || row.label).includes("cleaning")
    );
  } else {
    if (!packagePricingRows.length) {
      throw new QuoteEngineConfigurationError("Code quote engine needs packagePricingRows before it can price reservations.");
    }

    const packageRow = findPackagePricingRow(packagePricingRows, input);
    if (!packageRow) {
      throw new QuoteEngineConfigurationError("No package pricing row matched the quote request.", {
        package_id: input.package_id,
        package_name: input.package_name,
        week_id: input.week_id,
        check_in: input.check_in,
        check_out: input.check_out,
        nights: input.nights,
      });
    }

    packageSubtotal = getPackageSubtotal(packageRow);
    if (packageSubtotal == null) {
      throw new QuoteEngineConfigurationError("Matched package pricing row did not include a usable price.", {
        packageRow,
      });
    }

    matchedPackageRowDebug = Object.fromEntries(
      Object.entries(packageRow).filter(([, value]) => !isBlank(value))
    );
  }

  const feeDetails = buildFeeDetails(feeRows, input);
  const addOnDetails = buildAddOnDetails(addOnPricingRows, requestedAddOns, input);
  const unresolvedAddOns = addOnDetails.filter((addOn) => addOn.priceStatus === "missing_pricing_rule");

  if (unresolvedAddOns.length) {
    throw new QuoteEngineConfigurationError("Some requested add-ons do not have pricing rules yet.", {
      addOns: unresolvedAddOns.map((addOn) => ({
        id: addOn.id,
        title: addOn.title,
      })),
    });
  }

  const breakdown = buildBreakdown({
    packageSubtotal,
    feeDetails,
    addOnDetails,
    nights: input.nights,
  });
  const addOnsOnlySubtotal = addOnDetails.reduce((sum, addOn) => sum + Number(addOn.totalPrice || 0), 0);
  const feesSubtotal = feeDetails.reduce((sum, fee) => sum + Number(fee.totalPrice || 0), 0);
  const finalTotal = packageSubtotal + feesSubtotal + addOnsOnlySubtotal;

  return {
    packageSubtotal: roundCurrency(packageSubtotal),
    addOnsSubtotal: roundCurrency(addOnsOnlySubtotal),
    finalTotal: roundCurrency(finalTotal),
    fees: {
      petFee: getFirstMoney(feeRows.find((row) => normalizeKey(row.fee_key || row.key || row.label).includes("pet")) || {}, ["unit_price", "price", "amount"]),
      additionalGuestFee: getFirstMoney(feeRows.find((row) => normalizeKey(row.fee_key || row.key || row.label).includes("guest")) || {}, ["unit_price", "price", "amount"]),
      cleaningFee: getFirstMoney(feeRows.find((row) => normalizeKey(row.fee_key || row.key || row.label).includes("cleaning")) || {}, ["unit_price", "price", "amount"]),
    },
    summaryRows: breakdown,
    feeDetails,
    addOnDetails,
    debug: {
      quoteEngine: useDirectLodging ? "code_direct_lodging" : "code",
      packagePricingMatched: matchedPackageRowDebug,
      lodgingSubtotal: useDirectLodging ? roundCurrency(directLodging) : null,
    },
  };
}

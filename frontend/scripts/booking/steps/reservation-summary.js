window.stepReservationSummary = async function () {
  const INCLUDED_GUEST_LIMIT = 16;
  const DEFAULT_EXTRA_GUEST_FEE = 250;
  const DEFAULT_PET_FEE = 100;
  const DEFAULT_CLEANING_FEE = 100;
  const SALES_TAX_RATE = 0.055; // WI state 5% + Washburn County 0.5%
  const API_BASE = window.SE_PRICING_API_BASE || "https://se-pricing-api-000000000000.us-central1.run.app";
  const CHECKOUT_API_BASE = window.SE_BOOKING_API_BASE || "https://se-booking-api-000000000000.us-central1.run.app";
  // The rental agreement the payment terms point to, offered for review
  // before booking. Served from the site itself (web/public/docs), so guests
  // never hit Drive permissions; replace the PDF and push to update. The
  // Hostaway guest-portal template is the signed copy and must match.
  const RENTAL_AGREEMENT_URL = window.SE_RENTAL_AGREEMENT_URL
    || "/docs/nick-lake-lodge-rental-agreement.pdf";

  SEBooking.markStepReached("reservation-summary");
  SEBooking.renderStepTrail("reservation-summary");

  const root = document.getElementById("se-summary");

  // ── Guard: require all prior steps ───────────────────────────────────────────
  const context = SEBooking.getBookingContext();
  const pkg = context.packageId;
  if (!context.season || !pkg) {
    root.innerHTML = `
      <div class="se-error">
        <div class="se-error-title">Missing selection</div>
        <div class="se-sub">Please go back and choose your season.</div>
      </div>
    `;
    return;
  }

  updateDetailsTrailLabel(pkg);

  const adults = SEBooking.get("adults");
  const guests = Number(SEBooking.get("guests") || 0);
  if (!adults) {
    root.innerHTML = `
      <div class="se-error">
        <div class="se-error-title">Missing group details</div>
        <div class="se-sub">Please go back and enter your group details.</div>
      </div>
    `;
    return;
  }

  const checkIn  = SEBooking.get("checkIn");
  const checkOut = SEBooking.get("checkOut");
  // Last Stay of the Season: only live while the dates in state still match
  // the promo stay exactly (getActivePromo enforces that plus expiry).
  const activePromo = SEBooking.getActivePromo();
  // One-shot notice left behind when the booking API refused a promo at
  // checkout and the step re-rendered at rack pricing.
  const promoNotice = String(SEBooking.get("promoNotice") || "");
  if (promoNotice) SEBooking.set("promoNotice", null);
  if (!checkIn || !checkOut) {
    root.innerHTML = `
      <div class="se-error">
        <div class="se-error-title">Missing dates</div>
        <div class="se-sub">Please go back and select your check-in and check-out dates.</div>
      </div>
    `;
    return;
  }

  // ── Helpers ───────────────────────────────────────────────────────────────────
  function fmtDisplay(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", {
      weekday: "long",
      month:   "long",
      day:     "numeric"
    });
  }

  function daysBetween(aStr, bStr) {
    const [ay, am, ad] = aStr.split("-").map(Number);
    const [by, bm, bd] = bStr.split("-").map(Number);
    return Math.round((new Date(by, bm - 1, bd) - new Date(ay, am - 1, ad)) / 86400000);
  }

  // ── Build display values ───────────────────────────────────────────────────────
  const pkgLabel = SEBooking.getPackageLabel(pkg) || pkg;
  const seasonLabel = SEBooking.getSeasonLabel(context.season);

  const children = SEBooking.get("children");
  const pets     = SEBooking.get("pets");
  const selectedAddOns = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
  let addOnCatalog = Array.isArray(SEBooking.get("addOnCatalog")) ? SEBooking.get("addOnCatalog") : [];
  const addOnMeta = SEBooking.get("addOnMeta") || {};
  const packageFeatureGroups = Array.isArray(SEBooking.get("packageFeatureGroups")) ? SEBooking.get("packageFeatureGroups") : [];

  await ensureAddOnCatalogForSummary();

  const guestParts = [`${adults} adult${Number(adults) !== 1 ? "s" : ""}`];
  if (Number(children) > 0) guestParts.push(`${children} child${Number(children) !== 1 ? "ren" : ""}`);
  if (Number(pets) > 0)     guestParts.push(`${pets} pet${Number(pets) !== 1 ? "s" : ""}`);
  const guestsLabel = guestParts.join(", ");

  const nights       = daysBetween(checkIn, checkOut);
  const checkInLabel  = fmtDisplay(checkIn);
  const checkOutLabel = fmtDisplay(checkOut);
  const hasExtraGuestCharge = guests > INCLUDED_GUEST_LIMIT;
  const hasPetFee = Number(pets) === 3;
  const showAddOnsSection = pkg === "signature";
  const selectedAddOnItems = selectedAddOns
    .map(id => findCatalogAddOnById(addOnCatalog, id) || {
      id,
      title: id,
      itineraryTitle: id,
      displayPrice: "",
      price: 0,
      pricingUnit: ""
    });

  // Early check-in / late check-out shift the displayed check-in / check-out
  // times in the Your Selections box.
  const isEarlyCheckInAddOn = (a) => {
    const h = normalizeAddOnText([a.id, a.title, a.itineraryTitle].join(" "));
    return h.includes("early") && h.includes("check");
  };
  const isLateCheckOutAddOn = (a) => {
    const h = normalizeAddOnText([a.id, a.title, a.itineraryTitle].join(" "));
    return h.includes("late") && h.includes("check");
  };
  const hasEarlyCheckIn = selectedAddOnItems.some(isEarlyCheckInAddOn);
  const hasLateCheckOut = selectedAddOnItems.some(isLateCheckOutAddOn);
  const checkInTime = hasEarlyCheckIn ? "11:00 AM" : "3:00 PM";
  const checkOutTime = hasLateCheckOut ? "3:00 PM" : "11:00 AM";
  const photographyPerkSelected = pkg === "signature" && selectedAddOnItems.some(isComplimentaryPhotographyAddOn);
  const visibleAddOnItems = selectedAddOnItems.filter((addOn) => !isComplimentaryPhotographyAddOn(addOn));
  const displayedPackageFeatureGroups = getDisplayedPackageFeatureGroups(packageFeatureGroups, {
    includePhotographyPerk: photographyPerkSelected,
    syncPhotographyPerk: pkg === "signature",
  });
  const initialQuote = {
    baseNightlyRate: null,
    effectiveNightlyRate: null,
    feesPerNight: null,
    addOnsPerNight: null,
    feeDetails: [],
    petFee: DEFAULT_PET_FEE,
    additionalGuestFee: DEFAULT_EXTRA_GUEST_FEE,
    cleaningFee: DEFAULT_CLEANING_FEE,
    addOns: [],
    finalTotal: null,
    lodgingSubtotal: null,
    loading: true,
    error: ""
  };

  let packageExpanded = true;
  let addOnsExpanded = visibleAddOnItems.length > 0;
  let feesExpanded = true;
  // Pay in full is the default. An installment plan (when the booking API
  // says the stay is eligible) rides along as payment_plan; the API maps it
  // onto its deposit machinery, so paymentOption itself stays pay_in_full.
  let paymentOption = "pay_in_full";
  SEBooking.set("paymentOption", paymentOption);
  // Installment plans offered for this stay (fetched after the quote), the
  // guest's pick, and whether they ticked the plan terms.
  let paymentPlans = { plans: [], termsText: "", termsVersion: "", payInFullDiscount: null, loading: true };
  let selectedPlanId = "";
  let planTermsAccepted = false;
  let planError = "";
  let customer = normalizeCustomer(SEBooking.get("customer"));
  let lastQuote = initialQuote;
  const holdStartTime = getOrCreateHoldStartTime();
  let holdTimerInterval = null;
  const pageCopy = await SEBooking.getPageCopy({
    stepKey: "reservation-summary",
    variantKey: pkg,
    fallbackTitle: "Review Your Booking",
    fallbackSubtitle: "Excited? Confirm your booking and start the countdown!",
    fallbackDocumentTitle: "Review Your Booking — Schliesmann Estates"
  });

  SEBooking.applyDocumentTitle(pageCopy.documentTitle);

  render(initialQuote);
  await fetchQuote();
  await fetchPaymentPlans();

  // Which installment plans this stay may use. Amounts are computed here from
  // the quoted total; the booking API recomputes and re-validates at checkout.
  async function fetchPaymentPlans() {
    try {
      const url = new URL(`${CHECKOUT_API_BASE}/public/payment-plans`);
      url.searchParams.set("check_in", checkIn);
      const resp = await fetch(url.toString(), { method: "GET" });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) throw new Error(data?.error || `HTTP ${resp.status}`);
      paymentPlans = {
        plans: Array.isArray(data?.result?.plans) ? data.result.plans : [],
        termsText: String(data?.result?.termsText || ""),
        termsVersion: String(data?.result?.termsVersion || ""),
        payInFullDiscount: data?.result?.payInFullDiscount && Number(data.result.payInFullDiscount.rate) > 0
          ? data.result.payInFullDiscount
          : null,
        loading: false
      };
    } catch (err) {
      console.warn("Payment plans fetch failed:", err);
      paymentPlans = { plans: [], termsText: "", termsVersion: "", payInFullDiscount: null, loading: false };
    }
    if (selectedPlanId && !paymentPlans.plans.some((plan) => plan.id === selectedPlanId)) {
      selectedPlanId = "";
      planTermsAccepted = false;
    }
    render(lastQuote);
  }

  // Mirrors apis/booking/payment-plans.js buildPaymentPlanSchedule, in cents:
  // the deposit rounds, each installment but the last rounds, the last one
  // absorbs the remainder.
  function buildPlanPreview(plan, pretaxDollars, taxDollars) {
    if (!plan || pretaxDollars == null || taxDollars == null) return null;
    const rent = Math.round(pretaxDollars * 100);
    const tax = Math.round(taxDollars * 100);
    const depositRent = Math.round(rent * plan.depositShare);
    const depositTax = Math.round(tax * plan.depositShare);
    const remainingRent = rent - depositRent;
    const remainingTax = tax - depositTax;
    const remainingShare = plan.installments.reduce((sum, item) => sum + Number(item.share || 0), 0);
    let rentLeft = remainingRent;
    let taxLeft = remainingTax;
    const installments = plan.installments.map((item, index) => {
      const isLast = index === plan.installments.length - 1;
      const portion = remainingShare > 0 ? Number(item.share || 0) / remainingShare : 0;
      const itemRent = isLast ? rentLeft : Math.round(remainingRent * portion);
      const itemTax = isLast ? taxLeft : Math.round(remainingTax * portion);
      rentLeft -= itemRent;
      taxLeft -= itemTax;
      return { seq: item.seq, dueAt: item.dueAt, amountCents: itemRent + itemTax };
    });
    return { depositCents: depositRent + depositTax, installments, paymentCount: installments.length + 1 };
  }

  function formatPercent(rate) {
    const pct = Number(rate || 0) * 100;
    return `${Number.isInteger(pct) ? pct : pct.toFixed(1)}%`;
  }

  function formatPlanDate(iso) {
    const date = new Date(String(iso || ""));
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
  }

  function getSelectedPlan() {
    return paymentPlans.plans.find((plan) => plan.id === selectedPlanId) || null;
  }

  function render(quote) {
    lastQuote = quote;

    const hasSelectedAddOns = visibleAddOnItems.length > 0;
    const addOnQuoteById = Array.isArray(quote.addOns)
      ? quote.addOns.reduce((acc, addOn) => {
          if (addOn?.id) acc[addOn.id] = addOn;
          return acc;
        }, {})
      : {};
    const feeDetailByKey = Array.isArray(quote.feeDetails)
      ? quote.feeDetails.reduce((acc, fee) => {
          if (fee?.key) acc[fee.key] = fee;
          return acc;
        }, {})
      : {};

    // Cost breakdown lists add-ons most-expensive first (unknown/TBD at bottom).
    const addOnTotalForSort = (a) => {
      const t = Number(addOnQuoteById[a.id]?.totalPrice);
      return Number.isFinite(t) ? t : -1;
    };
    const sortedAddOnItems = [...visibleAddOnItems].sort((a, b) => addOnTotalForSort(b) - addOnTotalForSort(a));
    // Comped add-ons (compEarlyCheckIn / compLateCheckOut): total of the comped
    // add-ons the guest has selected. They render as Complimentary or Included
    // line items and their cost comes off the payable total, mirroring the
    // booking API's coupon.
    const promoCompAddOnsTotal = activePromo && (activePromo.compEarlyCheckIn || activePromo.compLateCheckOut)
      ? sortedAddOnItems.reduce((sum, addOn) => {
          if (!promoCompsAddOn(activePromo, addOn)) return sum;
          const t = parseFiniteNumber(addOnQuoteById[addOn.id]?.totalPrice);
          return sum + (t != null && t > 0 ? t : 0);
        }, 0)
      : 0;
    const feeLineItems = [
      {
        label: "Cleaning Fee",
        note: "",
        amount: quote.loading
          ? "Calculating..."
          : parseFiniteNumber(feeDetailByKey.cleaning?.nightlyPrice) != null
            ? formatCurrency(feeDetailByKey.cleaning.nightlyPrice)
            : "Unavailable",
      },
      hasPetFee ? {
        label: "Pet Fee",
        note: "3rd pet",
        amount: quote.loading
          ? "Calculating..."
          : parseFiniteNumber(feeDetailByKey.pet?.nightlyPrice) != null
            ? formatCurrency(feeDetailByKey.pet.nightlyPrice)
            : "Unavailable",
      } : null,
    ].filter(Boolean);

    const baseNightlyRateAmount = quote.loading
      ? "Calculating..."
      : quote.baseNightlyRate != null
        ? formatAmountWithOptionalUnit(quote.baseNightlyRate, "night", true)
        : "Unavailable";
    const feesPerNightAmount = quote.loading
      ? "Calculating..."
      : quote.feesPerNight != null
        ? formatAmountWithOptionalUnit(quote.feesPerNight, "night", true)
        : "Unavailable";
    const shouldShowAddOnsSection = showAddOnsSection && hasSelectedAddOns;
    const addOnsNightlyAmount = !shouldShowAddOnsSection
      ? ""
      : quote.loading
        ? "Calculating..."
        : quote.addOnsPerNight != null
        ? formatAmountWithOptionalUnit(quote.addOnsPerNight, "night", true)
        : "Unavailable";
    const totalPerNightAmount = quote.loading
      ? "Calculating..."
      : quote.effectiveNightlyRate != null
        ? formatCurrency(quote.effectiveNightlyRate)
        : "Unavailable";
    const addOnsMarkup = !shouldShowAddOnsSection
      ? ""
      : `
            <button class="se-summary-cost-row se-summary-cost-row--addon-header" id="se-addon-toggle" type="button" aria-expanded="${addOnsExpanded}">
              <span class="se-summary-cost-label">
                Add-Ons
                <span class="se-summary-cost-addon-chevron${addOnsExpanded ? " se-summary-cost-addon-chevron--open" : ""}"></span>
              </span>
              <span class="se-summary-cost-amount${quote.addOnsPerNight != null ? " se-summary-cost-amount--known" : ""}">${addOnsNightlyAmount}</span>
            </button>
            ${addOnsExpanded ? `
              ${sortedAddOnItems.map(addOn => {
                const addOnQuote = addOnQuoteById[addOn.id] || null;
                const metaNote = getAddOnMetaNote(addOnQuote?.meta || addOnMeta[addOn.id]);
                return `
              <div class="se-summary-cost-row se-summary-cost-row--addon-item">
                <span class="se-summary-cost-label">${formatReservationSummarySheetTextHtml(addOn.itineraryTitle || addOn.title || addOn.id)}${metaNote}${getAddOnContextNote(addOn)}</span>
                <span class="se-summary-cost-amount${hasKnownAddOnPrice(addOnQuote) ? " se-summary-cost-amount--known" : ""}">${getAddOnSubrowHtml(addOn, addOnQuote)}</span>
              </div>`;
              }).join("")}
            ` : ""}
        `
      ;
    const feesMarkup = `
            <button class="se-summary-cost-row se-summary-cost-row--addon-header" id="se-fee-toggle" type="button" aria-expanded="${feesExpanded}">
              <span class="se-summary-cost-label">
                Fees
                <span class="se-summary-cost-addon-chevron${feesExpanded ? " se-summary-cost-addon-chevron--open" : ""}"></span>
              </span>
              <span class="se-summary-cost-amount${quote.feesPerNight != null ? " se-summary-cost-amount--known" : ""}">${feesPerNightAmount}</span>
            </button>
            ${feesExpanded ? `
              ${feeLineItems.map((item) => `
              <div class="se-summary-cost-row se-summary-cost-row--addon-item">
                <span class="se-summary-cost-label">${item.label}${item.note ? `<em class="se-summary-cost-label-note"> (${item.note})</em>` : ""}</span>
                <span class="se-summary-cost-amount se-summary-cost-amount--known">${item.amount}</span>
              </div>
              `).join("")}
            ` : ""}
        `
      ;
    // Direct seasons (summer/fall, Hostaway lodging): every line shows its total
    // AND an equivalent per-night figure (line total ÷ nights), so a one-time fee
    // or a 3-day UTV rental reads as part of one bundled nightly price.
    const isSummer = SEBooking.isDirectSeason(context.season);
    const perNightOf = (total) => Math.round(Number(total) / Math.max(1, nights));

    // Right-side cell for a summer row: the total with the per-night beside it.
    const costCell = (total, { isTotal = false } = {}) => {
      if (quote.loading) return `<span class="se-summary-cost-amount">Calculating...</span>`;
      if (!Number.isFinite(Number(total))) return `<span class="se-summary-cost-amount">Unavailable</span>`;
      const amtClass = isTotal ? "se-summary-cost-amount--total" : "se-summary-cost-amount--known";
      const perClass = isTotal ? " se-summary-cost-pernight--total" : "";
      return `<span class="se-summary-cost-amounts">`
        + `<span class="se-summary-cost-amount ${amtClass}">${formatCurrency(total)}</span>`
        + `<span class="se-summary-cost-pernight${perClass}">${formatCurrency(perNightOf(total))}/night</span>`
        + `</span>`;
    };

    const summerAddOnItemCell = (addOn, addOnQuote) => {
      if (quote.loading) return `<span class="se-summary-cost-amount">Calculating...</span>`;
      // Collab promo: comped add-on shows its regular cost crossed out. The
      // amount comes off the payable total below, matching the checkout coupon.
      if (promoCompsAddOn(activePromo, addOn)) {
        const compTotal = parseFiniteNumber(addOnQuote?.totalPrice);
        return `<span class="se-summary-cost-amount se-summary-cost-amount--known">${compTotal != null && compTotal > 0 ? `<s>${formatCurrency(compTotal)}</s> ` : ""}${escapeHtml(promoCompLabel(activePromo))} <em class="se-summary-cost-label-note se-summary-cost-label-note--promo">(${escapeHtml(activePromo.code)})</em></span>`;
      }
      if (addOnQuote?.priceStatus === "tbd") return `<span class="se-summary-cost-amount">TBD</span>`;
      const total = parseFiniteNumber(addOnQuote?.totalPrice);
      if (total == null) {
        if (addOnQuote?.priceStatus === "complimentary" || isComplimentaryAddOn(addOn)) {
          return `<span class="se-summary-cost-amount se-summary-cost-amount--known">Complimentary</span>`;
        }
        return `<span class="se-summary-cost-amount">Unavailable</span>`;
      }
      return costCell(total);
    };

    const summerAddOnsTotalRaw = quote.addOnsPerNight != null ? Math.round(quote.addOnsPerNight * nights) : null;
    const summerAddOnsTotal = summerAddOnsTotalRaw != null
      ? Math.max(0, summerAddOnsTotalRaw - promoCompAddOnsTotal)
      : null;
    const summerAddOnsMarkup = !shouldShowAddOnsSection ? "" : `
            <button class="se-summary-cost-row se-summary-cost-row--addon-header" id="se-addon-toggle" type="button" aria-expanded="${addOnsExpanded}">
              <span class="se-summary-cost-label">
                Add-Ons
                <span class="se-summary-cost-addon-chevron${addOnsExpanded ? " se-summary-cost-addon-chevron--open" : ""}"></span>
              </span>
              ${costCell(summerAddOnsTotal)}
            </button>
            ${addOnsExpanded ? `
              ${sortedAddOnItems.map(addOn => {
                const addOnQuote = addOnQuoteById[addOn.id] || null;
                const metaNote = getAddOnMetaNote(addOnQuote?.meta || addOnMeta[addOn.id]);
                return `
              <div class="se-summary-cost-row se-summary-cost-row--addon-item">
                <span class="se-summary-cost-label">${formatReservationSummarySheetTextHtml(addOn.itineraryTitle || addOn.title || addOn.id)}${metaNote}${getAddOnContextNote(addOn)}</span>
                ${summerAddOnItemCell(addOn, addOnQuote)}
              </div>`;
              }).join("")}
            ` : ""}
        `;
    // Fees are always shown and auto-opened: cleaning ($0, folded into lodging)
    // plus a pet line when pets are selected (free for 1-2, charged on the 3rd).
    const petCount = Number(pets) || 0;
    const petFeeTotal = petCount === 3 ? (parseFiniteNumber(feeDetailByKey.pet?.totalPrice) ?? 0) : 0;
    // Giveaway winner: the cleaning fee is her only lodging-side charge,
    // so it shows as a real fee line instead of "$0 included".
    const winnerCleaningFee = activePromo && activePromo.winner
      ? (parseFiniteNumber(activePromo.cleaningFee) ?? activePromo.total)
      : null;
    const summerFeeItems = [
      winnerCleaningFee != null
        ? { label: "Cleaning Fee", note: "Winner stay", total: winnerCleaningFee }
        : { label: "Cleaning Fee", note: "Included with lodging", total: 0 },
    ];
    if (petCount >= 1) {
      summerFeeItems.push({ label: "Pet Fee", note: `${petCount} pet${petCount === 1 ? "" : "s"}`, total: petFeeTotal });
    }
    summerFeeItems.sort((a, b) => b.total - a.total);
    const summerFeesTotal = summerFeeItems.reduce((sum, f) => sum + f.total, 0);
    const feeItemCell = (total) => {
      if (quote.loading) return `<span class="se-summary-cost-amount">Calculating...</span>`;
      if (!total) return `<span class="se-summary-cost-amount se-summary-cost-amount--known">$0</span>`;
      return costCell(total);
    };
    const summerFeesMarkup = `
            <button class="se-summary-cost-row se-summary-cost-row--addon-header" id="se-fee-toggle" type="button" aria-expanded="${feesExpanded}">
              <span class="se-summary-cost-label">
                Fees
                <span class="se-summary-cost-addon-chevron${feesExpanded ? " se-summary-cost-addon-chevron--open" : ""}"></span>
              </span>
              ${feeItemCell(summerFeesTotal)}
            </button>
            ${feesExpanded ? summerFeeItems.map((f) => `
              <div class="se-summary-cost-row se-summary-cost-row--addon-item">
                <span class="se-summary-cost-label">${escapeHtml(f.label)}<em class="se-summary-cost-label-note"> (${escapeHtml(f.note)})</em></span>
                ${feeItemCell(f.total)}
              </div>`).join("") : ""}
        `;
    // Wisconsin sales tax: 5% state + 0.5% Washburn County, applied to the full
    // booking total. Calculated here because Stripe Tax is not enabled; the
    // booking API recomputes the same rate so the charge always matches.
    // Last Stay of the Season: the published stay price replaces the live rack
    // lodging total (cleaning and fees are already inside the rack number).
    // Discount = rack lodging minus the published price, floored at zero so a
    // rack total already below the published price simply stays at rack. Tax
    // is computed on the discounted total, matching what Stripe collects.
    const rackPretaxTotal = parseFiniteNumber(quote.finalTotal);
    const promoRackLodging = activePromo && !quote.loading ? parseFiniteNumber(quote.lodgingSubtotal) : null;
    const promoDiscount = activePromo && promoRackLodging != null && rackPretaxTotal != null
      ? Math.max(0, promoRackLodging - activePromo.total)
      : null;
    const pretaxTotal = promoDiscount != null
      ? rackPretaxTotal - promoDiscount - promoCompAddOnsTotal
      : rackPretaxTotal;
    // Winner display: the discount ROW shows the whole lodging amount and the
    // cleaning fee rides as its own line, so the visible math still foots
    // to the same pretax total the charge is built on.
    const promoDisplayDiscount = activePromo && activePromo.winner && promoRackLodging != null
      ? promoRackLodging
      : promoDiscount;
    // Pay-in-full savings (far-out stays): shown and taken off the total only
    // while pay in full is the selected option. On a promo stay it applies to
    // the published price (pretaxTotal is already net of the promo). Plan
    // previews below are built from the undiscounted figures.
    const payInFullRate = paymentPlans.payInFullDiscount ? Number(paymentPlans.payInFullDiscount.rate) : 0;
    const payInFullSavings = !selectedPlanId && payInFullRate > 0 && pretaxTotal != null
      ? Math.round(Math.round(pretaxTotal * 100) * payInFullRate) / 100
      : 0;
    const pretaxTotalBase = pretaxTotal;
    const taxAmountBase = pretaxTotalBase != null ? pretaxTotalBase * SALES_TAX_RATE : null;
    const pretaxAfterSavings = pretaxTotal != null ? pretaxTotal - payInFullSavings : null;
    const taxAmount = pretaxAfterSavings != null ? pretaxAfterSavings * SALES_TAX_RATE : null;
    const grandTotal = pretaxAfterSavings != null ? pretaxAfterSavings + taxAmount : null;
    const payInFullRowMarkup = payInFullSavings > 0 ? `
            <div class="se-summary-cost-row se-summary-cost-row--promo">
              <span class="se-summary-cost-label">${escapeHtml(paymentPlans.payInFullDiscount?.label || "Pay in Full Savings")} <em class="se-summary-cost-label-note">(${escapeHtml(formatPercent(payInFullRate))} off)</em></span>
              <span class="se-summary-cost-amounts">
                <span class="se-summary-cost-amount se-summary-cost-amount--known se-summary-cost-amount--promo">&minus;${formatCurrency(payInFullSavings)}</span>
              </span>
            </div>` : "";
    const promoRowMarkup = promoDisplayDiscount != null && promoDisplayDiscount > 0 ? `
            <div class="se-summary-cost-row se-summary-cost-row--promo">
              <span class="se-summary-cost-label">${activePromo && activePromo.label ? escapeHtml(activePromo.label) : activePromo && activePromo.collab ? `${activePromo.collab} x SE Collab Discount` : activePromo && activePromo.winner ? "Fall Colors Giveaway Winner" : "Fall Colors Giveaway Rate"} <em class="se-summary-cost-label-note">(${escapeHtml(activePromo.code)})</em></span>
              <span class="se-summary-cost-amounts">
                <span class="se-summary-cost-amount se-summary-cost-amount--known se-summary-cost-amount--promo">&minus;${formatCurrency(promoDisplayDiscount)}</span>
              </span>
            </div>` : "";
    const summerCostInner = `
            <div class="se-summary-cost-row se-summary-cost-row--lodging">
              <span class="se-summary-cost-label">Lodging <em class="se-summary-cost-label-note">(${nights} night${nights !== 1 ? "s" : ""})</em></span>
              ${costCell(quote.lodgingSubtotal)}
            </div>
            ${promoRowMarkup}
            ${summerAddOnsMarkup}
            ${summerFeesMarkup}
            ${payInFullRowMarkup}
            <div class="se-summary-cost-row">
              <span class="se-summary-cost-label">Tax <em class="se-summary-cost-label-note">(WI 5.5%)</em></span>
              ${costCell(taxAmount)}
            </div>
            <div class="se-summary-cost-row se-summary-cost-row--total">
              <span class="se-summary-cost-label">Total <em class="se-summary-cost-label-note">(${nights} night${nights !== 1 ? "s" : ""})</em></span>
              ${costCell(grandTotal, { isTotal: true })}
            </div>
        `;
    const quoteNote = quote.error
      ? `<p class="se-summary-cost-note">${escapeHtml(quote.error)}</p>`
      : "";

    // Payment options: pay in full, plus any installment plan the stay is
    // eligible for. Amounts preview from the same totals shown above.
    const planPreviews = isSummer && !quote.loading && pretaxTotalBase != null && taxAmountBase != null
      ? paymentPlans.plans
          .map((plan) => ({ plan, preview: buildPlanPreview(plan, pretaxTotalBase, taxAmountBase) }))
          .filter((entry) => entry.preview)
      : [];
    const selectedEntry = planPreviews.find((entry) => entry.plan.id === selectedPlanId) || null;
    const ctaLabel = selectedEntry
      ? `Pay ${formatCurrency(selectedEntry.preview.depositCents / 100)} Today`
      : "Proceed to Secure Payment";
    const showPlanCard = isSummer && !quote.loading && grandTotal != null;
    const planCardMarkup = showPlanCard ? `
        <div class="se-card se-summary-card se-plan-card" id="se-plan-card">
          <div class="se-summary-section-label">Payment Options</div>
          <div class="se-plan-options" role="radiogroup" aria-label="Payment options">
            <label class="se-plan-option${!selectedPlanId ? " se-plan-option--selected" : ""}">
              <input type="radio" name="se-payment-plan" value="" ${!selectedPlanId ? "checked" : ""}/>
              <span class="se-plan-option-body">
                <span class="se-plan-option-title">Pay in full today${payInFullRate > 0 && pretaxTotalBase != null ? ` <span class="se-plan-option-save">Save ${escapeHtml(formatPercent(payInFullRate))} &middot; &minus;${escapeHtml(formatCurrency(Math.round(Math.round(pretaxTotalBase * 100) * payInFullRate) / 100))} off your stay</span>` : ""}</span>
                <span class="se-plan-option-meta">100% charged today</span>
              </span>
            </label>
            ${planPreviews.map(({ plan, preview }) => `
            <label class="se-plan-option${selectedPlanId === plan.id ? " se-plan-option--selected" : ""}">
              <input type="radio" name="se-payment-plan" value="${escapeHtml(plan.id)}" ${selectedPlanId === plan.id ? "checked" : ""}/>
              <span class="se-plan-option-body">
                <span class="se-plan-option-title">${escapeHtml(plan.label)}</span>
                <span class="se-plan-option-meta">${escapeHtml(plan.description || "")}</span>
              </span>
            </label>`).join("")}
          </div>
          ${selectedEntry ? `
          <div class="se-plan-schedule">
            <div class="se-plan-schedule-row"><span>Payment 1 of ${selectedEntry.preview.paymentCount}</span><span>${escapeHtml(formatCurrency(selectedEntry.preview.depositCents / 100))} today</span></div>
            ${selectedEntry.preview.installments.map((item) => `
            <div class="se-plan-schedule-row"><span>Payment ${item.seq} of ${selectedEntry.preview.paymentCount}</span><span>${escapeHtml(formatCurrency(item.amountCents / 100))} on ${escapeHtml(formatPlanDate(item.dueAt))}</span></div>`).join("")}
            <p class="se-plan-terms">${escapeHtml(paymentPlans.termsText)}</p>
            <label class="se-plan-consent">
              <input type="checkbox" id="se-plan-terms" ${planTermsAccepted ? "checked" : ""}/>
              <span>I agree to the payment plan terms above and authorize the remaining payments to be charged to my card on the dates shown.</span>
            </label>
            <div class="se-plan-error" id="se-plan-error" role="alert">${escapeHtml(planError)}</div>
          </div>` : ""}
          <div class="se-plan-agreement">
            <a class="se-plan-agreement-link" href="${escapeHtml(RENTAL_AGREEMENT_URL)}" target="_blank" rel="noopener noreferrer">Review the Nick Lake Lodge Rental Agreement<span aria-hidden="true"> &#8599;</span></a>
            <span class="se-plan-agreement-note">Opens in a new tab. Cancellation and payment terms are in the agreement.</span>
          </div>
        </div>` : "";
    root.innerHTML = `
      ${SEBooking.buildStepHeadMarkup(pageCopy)}

      ${promoNotice ? `
      <div class="se-promo-soldout" role="status">
        ${escapeHtml(promoNotice)}
      </div>` : ""}

      <div class="se-summary-sections">

        <div class="se-card se-summary-card" id="se-review-contact">
          <div class="se-summary-section-label">Contact Information</div>
          <div class="se-contact-grid">
            ${buildContactField("firstName", "First Name", "given-name", customer.firstName, "text")}
            ${buildContactField("lastName", "Last Name", "family-name", customer.lastName, "text")}
            ${buildContactField("email", "Email", "email", customer.email, "email")}
            ${buildContactField("phone", "Phone", "tel", customer.phone, "tel")}
          </div>
        </div>

        <div class="se-card se-summary-card">
          <div class="se-summary-section-label">Your Selections</div>
          <div class="se-summary-row">
            <span class="se-summary-row-label">Season</span>
            <span class="se-summary-row-value">${escapeHtml(seasonLabel)}</span>
            <a class="se-summary-row-edit" href="${SEBooking.buildBookingUrl("/select-availability")}">Edit</a>
          </div>
          <div class="se-summary-row">
            <span class="se-summary-row-label">Group Size</span>
            <span class="se-summary-row-value">${guestsLabel}</span>
            <a class="se-summary-row-edit" href="${SEBooking.buildBookingUrl("/group-details")}">Edit</a>
          </div>
          <div class="se-summary-row">
            <span class="se-summary-row-label">Check-in</span>
            <span class="se-summary-row-value">${checkInLabel}<em class="se-summary-cost-label-note se-summary-row-time">${checkInTime}${hasEarlyCheckIn ? " · early check-in" : ""}</em></span>
            <a class="se-summary-row-edit" href="${SEBooking.buildBookingUrl("/select-availability")}">Edit</a>
          </div>
          <div class="se-summary-row">
            <span class="se-summary-row-label">Check-out</span>
            <span class="se-summary-row-value">${checkOutLabel}<em class="se-summary-cost-label-note se-summary-row-time">${checkOutTime}${hasLateCheckOut ? " · late check-out" : ""}</em></span>
            <a class="se-summary-row-edit" href="${SEBooking.buildBookingUrl("/select-availability")}">Edit</a>
          </div>
          <div class="se-summary-row se-summary-row--meta">
            <span class="se-summary-row-label">Duration</span>
            <span class="se-summary-row-value">${nights} night${nights !== 1 ? "s" : ""}</span>
          </div>
        </div>

        <div class="se-card se-summary-card se-summary-card--cost">
          <div class="se-summary-section-label">Cost Breakdown</div>
          <div class="se-summary-cost-body">
            ${isSummer ? summerCostInner : `
            <button class="se-summary-cost-row se-summary-cost-row--addon-header" id="se-pkg-toggle" type="button" aria-expanded="${packageExpanded}">
              <span class="se-summary-cost-label">
                ${pkgLabel} Package
                ${displayedPackageFeatureGroups.length ? `<span class="se-summary-cost-addon-chevron${packageExpanded ? " se-summary-cost-addon-chevron--open" : ""}"></span>` : ""}
              </span>
              <span class="se-summary-cost-amount${quote.baseNightlyRate != null ? " se-summary-cost-amount--known" : ""}">${baseNightlyRateAmount}</span>
            </button>
            ${packageExpanded && displayedPackageFeatureGroups.length ? displayedPackageFeatureGroups.map((group, i) => `
              <div class="se-summary-cost-row--pkg-group${i > 0 ? " se-summary-cost-row--pkg-group--divided" : ""}">
                <div class="se-summary-cost-row se-summary-cost-row--pkg-group-header">
                  <span class="se-summary-cost-pkg-group-label">${escapeHtml(group.label)}</span>
                  <span class="se-summary-cost-badge">${i === 0 ? "Included" : "Complimentary"}</span>
                </div>
                ${Array.isArray(group.features) ? group.features.map(f => `
                <div class="se-summary-cost-row se-summary-cost-row--pkg-feature">
                  <span class="se-summary-cost-label">${formatReservationSummarySheetTextHtml(getPackageFeatureLabel(f))}</span>
                </div>`).join("") : ""}
              </div>
            `).join("") : ""}
            ${feesMarkup}
            ${addOnsMarkup}
            <div class="se-summary-cost-row se-summary-cost-row--total">
              <span class="se-summary-cost-label">Total Price Per Night <em class="se-summary-cost-label-note">(× ${nights} night${nights !== 1 ? "s" : ""})</em></span>
              <span class="se-summary-cost-amount${quote.effectiveNightlyRate != null ? " se-summary-cost-amount--total" : ""}">${totalPerNightAmount}</span>
            </div>
            `}
          </div>
          ${quoteNote}
        </div>

        ${planCardMarkup}

      </div>

      <div class="se-cta se-cta--center">
        <button class="se-btn" id="se-confirm" type="button">${escapeHtml(ctaLabel)}</button>
      </div>
    `;

    document.getElementById("se-confirm").addEventListener("click", () => {
      startStripeCheckout();
    });

    document.querySelectorAll("input[name='se-payment-plan']").forEach((input) => {
      input.addEventListener("change", (event) => {
        selectedPlanId = String(event.target.value || "");
        planTermsAccepted = false;
        planError = "";
        render(lastQuote);
      });
    });
    const planTermsInput = document.getElementById("se-plan-terms");
    if (planTermsInput) {
      planTermsInput.addEventListener("change", (event) => {
        planTermsAccepted = Boolean(event.target.checked);
        if (planTermsAccepted) planError = "";
        const errEl = document.getElementById("se-plan-error");
        if (errEl) errEl.textContent = planError;
      });
    }

    window.addEventListener("pageshow", resetStripeCheckoutButton, { once: true });

    const pkgToggle = document.getElementById("se-pkg-toggle");
    if (pkgToggle) {
      pkgToggle.addEventListener("click", () => {
        packageExpanded = !packageExpanded;
        render(lastQuote);
      });
    }

    const addonToggle = document.getElementById("se-addon-toggle");
    if (addonToggle) {
      addonToggle.addEventListener("click", () => {
        addOnsExpanded = !addOnsExpanded;
        render(lastQuote);
      });
    }

    const feeToggle = document.getElementById("se-fee-toggle");
    if (feeToggle) {
      feeToggle.addEventListener("click", () => {
        feesExpanded = !feesExpanded;
        render(lastQuote);
      });
    }

    // Contact form (moved here from the group-details step): save as they type.
    document.querySelectorAll("[data-se-contact-field]").forEach((input) => {
      input.addEventListener("input", () => {
        customer = normalizeCustomer(readContactFromForm());
        SEBooking.set("customer", customer);
        setContactFieldError(input.dataset.seContactField, "");
      });
      // Flag a bad email or phone the moment the guest leaves the field
      // instead of waiting for the payment button. Empty fields stay quiet
      // until submit so tabbing through the form doesn't nag.
      input.addEventListener("blur", () => {
        validateContactField(input.dataset.seContactField, customer, { skipEmpty: true });
      });
    });

    startHoldTimer();
  }

  function startHoldTimer() {
    clearInterval(holdTimerInterval);
    const countdownEl = document.getElementById("se-hold-countdown");
    if (!countdownEl) return;

    const HOLD_MS = 25 * 60 * 1000;

    function tick() {
      const remaining = Math.max(0, HOLD_MS - (Date.now() - holdStartTime));
      const mins = Math.floor(remaining / 60000);
      const secs = Math.floor((remaining % 60000) / 1000);
      countdownEl.textContent = `${mins}:${secs.toString().padStart(2, "0")}`;
      if (remaining === 0) {
        clearInterval(holdTimerInterval);
        SEBooking.showSessionTimeoutModal();
      }
    }

    tick();
    holdTimerInterval = setInterval(tick, 1000);
  }

  function getOrCreateHoldStartTime() {
    const storedHoldPackage = SEBooking.get("holdPackage");
    const storedHoldStartedAt = Number(SEBooking.get("holdStartedAt"));

    if (
      storedHoldPackage === pkg &&
      Number.isFinite(storedHoldStartedAt) &&
      storedHoldStartedAt > 0
    ) {
      return storedHoldStartedAt;
    }

    const nextHoldStartTime = Date.now();
    SEBooking.set("holdStartedAt", nextHoldStartTime);
    SEBooking.set("holdPackage", pkg);
    return nextHoldStartTime;
  }

  async function fetchQuote() {
    let lodgingSubtotal = null;
    try {
      // Summer: lodging is the live Hostaway nightly total. Pass it so the
      // displayed price matches the trusted price computed at checkout.
      lodgingSubtotal = await getSummerLodgingSubtotal();
      const data = await fetchReservationSummaryQuote({
        season: context.season,
        package_id: pkg,
        check_in: checkIn,
        check_out: checkOut,
        guests,
        pets: Number(pets || 0),
        add_ons: selectedAddOnItems.map((addOn) => ({
          id: addOn?.id || "",
          title: addOn?.title || addOn?.itineraryTitle || addOn?.id || "",
          itineraryTitle: addOn?.itineraryTitle || addOn?.title || addOn?.id || "",
          pricingUnit: addOn?.pricingUnit || "",
        })),
        add_on_meta: addOnMeta,
        ...(lodgingSubtotal != null ? { lodging_subtotal: lodgingSubtotal } : {})
      });

      if (data?.debug) {
        console.info("Reservation summary quote debug", data.debug);
      }

      SEBooking.set("pricingQuote", data.pricing);
      SEBooking.set("pricingBreakdown", data.breakdown);
      SEBooking.set("week_id", data?.input?.week_id || null);

      const baseNightlyRate = Array.isArray(data?.breakdown)
        ? data.breakdown.find(item => item?.key === "base_nightly_rate")?.amount ?? null
        : Number.isFinite(Number(data?.pricing?.baseNightlyRate))
        ? Number(data.pricing.baseNightlyRate)
        : null;
      const effectiveNightlyRate = getEffectiveNightlyRate(data, nights);
      const feesPerNight = getSummaryAmount(data, ["total_fees_per_night"], data?.pricing?.feesPerNight);
      const addOnsPerNight = getSummaryAmount(data, ["total_add_ons_per_night"], data?.pricing?.addOnsPerNight);
      const petFee = Number.isFinite(Number(data?.fees?.petFee))
        ? Number(data.fees.petFee)
        : DEFAULT_PET_FEE;
      const additionalGuestFee = Number.isFinite(Number(data?.fees?.additionalGuestFee))
        ? Number(data.fees.additionalGuestFee)
        : DEFAULT_EXTRA_GUEST_FEE;
      const cleaningFee = lodgingSubtotal != null
        ? 0
        : (Number.isFinite(Number(data?.fees?.cleaningFee))
          ? Number(data.fees.cleaningFee)
          : DEFAULT_CLEANING_FEE);

      render({
        baseNightlyRate,
        effectiveNightlyRate,
        feesPerNight,
        addOnsPerNight,
        feeDetails: Array.isArray(data?.feeDetails) ? data.feeDetails : [],
        petFee,
        additionalGuestFee,
        cleaningFee,
        addOns: Array.isArray(data?.addOns) ? data.addOns : [],
        finalTotal: Number.isFinite(Number(data?.pricing?.finalTotal))
          ? Number(data.pricing.finalTotal)
          : null,
        lodgingSubtotal,
        loading: false,
        error: ""
      });
    } catch (error) {
      console.warn("Reservation summary quote failed:", error, error?.details || "");

      render({
        baseNightlyRate: null,
        effectiveNightlyRate: null,
        feesPerNight: null,
        addOnsPerNight: null,
        feeDetails: [],
        petFee: DEFAULT_PET_FEE,
        additionalGuestFee: DEFAULT_EXTRA_GUEST_FEE,
        cleaningFee: DEFAULT_CLEANING_FEE,
        addOns: [],
        lodgingSubtotal,
        loading: false,
        error: "We couldn't load live pricing right now. Please try again in a moment."
      });
    }
  }

  async function fetchReservationSummaryQuote(payload) {
    const maxAttempts = 3;
    let lastError = null;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        const resp = await fetch(`${API_BASE}/public/reservation-summary-quote`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(payload)
        });

        const data = await resp.json().catch(() => ({}));
        if (resp.ok) return data;

        const message = data?.message || data?.error || `HTTP ${resp.status}`;
        const error = new Error(message);
        error.status = resp.status;
        error.details = data?.details || null;
        error.responseBody = data;

        if (resp.status >= 400 && resp.status < 500) {
          throw error;
        }

        lastError = error;
      } catch (error) {
        if (error?.status >= 400 && error.status < 500) {
          throw error;
        }
        lastError = error;
      }

      if (attempt < maxAttempts) {
        await delayQuoteRetry(attempt);
      }
    }

    throw lastError || new Error("Reservation summary quote failed");
  }

  // Direct-lodging window: every check-in from the Summer 2026 launch onward
  // (summer, fall, and winter stays all price off the Hostaway calendar).
  // Must match isSummerStay / DIRECT_LODGING_FROM in apis/booking/index.js.
  // The date lives inside the function (not a const below the call site):
  // fetchQuote runs before this part of the step body executes, and a
  // hoisted function can't read a const that hasn't initialized yet.
  function isDirectLodgingCheckIn(ci) {
    const DIRECT_LODGING_FROM = "2026-05-01";
    const text = String(ci || "");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    return text >= DIRECT_LODGING_FROM;
  }

  // Direct lodging total = sum of the live Hostaway nightly prices for the stay,
  // with a $700 fallback per night when Hostaway has no rate. Returns null for
  // check-ins outside the window so the quote falls back to the package ladder.
  async function getSummerLodgingSubtotal() {
    if (!checkIn || !checkOut || !isDirectLodgingCheckIn(checkIn)) return null;
    try {
      const url = new URL(`${CHECKOUT_API_BASE}/public/availability`);
      url.searchParams.set("startDate", checkIn);
      url.searchParams.set("endDate", checkOut);
      const resp = await fetch(url.toString(), { method: "GET" });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) return null;

      const priceByDate = data?.result?.priceByDate || {};
      const cur = new Date(`${checkIn}T00:00:00`);
      const end = new Date(`${checkOut}T00:00:00`);
      if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime()) || cur >= end) return null;

      let total = 0;
      while (cur < end) {
        const y = cur.getFullYear();
        const m = String(cur.getMonth() + 1).padStart(2, "0");
        const d = String(cur.getDate()).padStart(2, "0");
        const nightly = Number(priceByDate[`${y}-${m}-${d}`]);
        total += (Number.isFinite(nightly) && nightly > 0) ? nightly : 700;
        cur.setDate(cur.getDate() + 1);
      }
      return Math.round(total * 100) / 100;
    } catch (error) {
      console.warn("Summer lodging subtotal (summary) failed:", error);
      return null;
    }
  }

  async function ensureAddOnCatalogForSummary() {
    if (pkg !== "signature" || !selectedAddOns.length) return;

    const hasEverySelectedAddOn = selectedAddOns.every(id => findCatalogAddOnById(addOnCatalog, id));
    if (hasEverySelectedAddOn) return;

    try {
      const refreshedCatalog = await fetchSignatureAddOns();
      if (refreshedCatalog.length) {
        addOnCatalog = refreshedCatalog;
        SEBooking.set("addOnCatalog", refreshedCatalog);
      }
    } catch (error) {
      console.warn("Reservation summary add-on catalog refresh failed:", error);
    }
  }

  async function fetchSignatureAddOns() {
    const resp = await fetch(`${API_BASE}/public/signature-add-ons`, { method: "GET" });
    const data = await resp.json().catch(() => ({}));

    if (!resp.ok) {
      const message = data?.message || data?.error || `HTTP ${resp.status}`;
      throw new Error(message);
    }

    return Array.isArray(data?.addOns) ? data.addOns : [];
  }

  function findCatalogAddOnById(catalog, id) {
    const selectedId = String(id || "");
    if (!selectedId) return null;

    const normalizedSelectedId = normalizeAddOnText(selectedId);
    return Array.isArray(catalog)
      ? catalog.find((addOn) => {
          const catalogId = String(addOn?.id || "");
          return catalogId === selectedId || normalizeAddOnText(catalogId) === normalizedSelectedId;
        }) || null
      : null;
  }

  async function startStripeCheckout() {
    const button = document.getElementById("se-confirm");
    const originalText = button?.textContent || "Proceed to Secure Payment";

    // Validate the contact form on this page (it now lives here, not on the
    // group-details step) and surface inline errors instead of redirecting.
    customer = normalizeCustomer(readContactFromForm());
    SEBooking.set("customer", customer);
    if (!validateContactForm(customer)) {
      const firstError = document.querySelector(".se-contact-input--error");
      firstError?.scrollIntoView({ behavior: "smooth", block: "center" });
      firstError?.focus();
      return;
    }

    // An installment plan needs the guest's explicit agreement to the terms.
    const selectedPlan = getSelectedPlan();
    if (selectedPlan && !planTermsAccepted) {
      planError = "Please agree to the payment plan terms to continue, or choose Pay in full.";
      const errEl = document.getElementById("se-plan-error");
      if (errEl) errEl.textContent = planError;
      document.getElementById("se-plan-card")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    if (button) {
      const width = Math.ceil(button.getBoundingClientRect().width);
      if (width > 0) {
        button.style.minWidth = `${width}px`;
      }
      button.disabled = true;
      button.setAttribute("aria-busy", "true");
      button.textContent = "Preparing secure checkout...";
    }

    try {
      const resp = await fetch(`${CHECKOUT_API_BASE}/public/create-checkout-session`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          season: context.season,
          package_id: pkg,
          check_in: checkIn,
          check_out: checkOut,
          adults: Number(adults || 0),
          children: Number(children || 0),
          guests,
          pets: Number(pets || 0),
          add_ons: selectedAddOnItems.map((addOn) => ({
            id: addOn?.id || "",
            title: addOn?.title || addOn?.itineraryTitle || addOn?.id || "",
            itineraryTitle: addOn?.itineraryTitle || addOn?.title || addOn?.id || "",
            pricingUnit: addOn?.pricingUnit || "",
          })),
          add_on_meta: addOnMeta,
          payment_option: paymentOption,
          ...(selectedPlan ? {
            payment_plan: selectedPlan.id,
            payment_plan_consent: {
              accepted: true,
              version: paymentPlans.termsVersion,
              text: "I agree to the payment plan terms above and authorize the remaining payments to be charged to my card on the dates shown.",
            },
          } : {}),
          customer,
          pricing_quote: SEBooking.get("pricingQuote"),
          week_id: SEBooking.get("week_id"),
          ...(activePromo ? { promo_code: activePromo.code } : {})
        })
      });

      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) {
        // The booking API re-validates the promo (code, dates, expiry). If it
        // says no, drop to rack pricing and re-render so the guest never pays
        // a number different from the one on screen.
        if (data?.error === "promo_invalid") {
          SEBooking.clearPromo();
          SEBooking.set("promoNotice", "That special rate is no longer available, so pricing below now shows our standard rate.");
          window.SERenderBookingRoute?.(window.location.href);
          return;
        }
        throw new Error(data?.message || data?.error || `Checkout failed with HTTP ${resp.status}`);
      }

      const checkoutUrl = String(data?.url || "");
      if (!checkoutUrl) {
        throw new Error("Checkout response did not include a Stripe URL.");
      }

      if (data?.booking_reference) {
        SEBooking.set("pendingBookingReference", String(data.booking_reference));
      }
      window.location.href = checkoutUrl;
    } catch (error) {
      console.warn("Stripe checkout start failed:", error);
      if (button) {
        button.disabled = false;
        button.removeAttribute("aria-busy");
        button.textContent = originalText;
        button.style.minWidth = "";
      }
    }
  }

  function resetStripeCheckoutButton() {
    const button = document.getElementById("se-confirm");
    if (!button) return;

    button.disabled = false;
    button.removeAttribute("aria-busy");
    button.textContent = "Proceed to Secure Payment";
    button.style.minWidth = "";
  }

  function delayQuoteRetry(attempt) {
    return new Promise(resolve => setTimeout(resolve, attempt * 900));
  }

  function normalizeCustomer(value) {
    const input = value && typeof value === "object" ? value : {};
    return {
      firstName: String(input.firstName || "").trim(),
      lastName: String(input.lastName || "").trim(),
      email: String(input.email || "").trim(),
      phone: String(input.phone || "").trim(),
    };
  }

  // ── Contact form (on this Review page) ──────────────────────────────────────
  function buildContactField(field, label, autocomplete, value, type) {
    const id = `se-customer-${field}`;
    return `
      <label class="se-contact-field" for="${id}">
        <span>${escapeHtml(label)}</span>
        <input
          class="se-contact-input"
          id="${id}"
          data-se-contact-field="${field}"
          type="${type}"
          autocomplete="${autocomplete}"
          value="${escapeHtml(value)}"
          aria-invalid="false"
          aria-describedby="${id}-error"
        >
        <em class="se-contact-error" id="${id}-error" hidden></em>
      </label>
    `;
  }

  function readContactFromForm() {
    return {
      firstName: String(document.getElementById("se-customer-firstName")?.value || "").trim(),
      lastName: String(document.getElementById("se-customer-lastName")?.value || "").trim(),
      email: String(document.getElementById("se-customer-email")?.value || "").trim(),
      phone: String(document.getElementById("se-customer-phone")?.value || "").trim(),
    };
  }

  function setContactFieldError(field, message) {
    const input = document.getElementById(`se-customer-${field}`);
    const errorEl = document.getElementById(`se-customer-${field}-error`);
    if (!input || !errorEl) return;
    const text = String(message || "");
    input.classList.toggle("se-contact-input--error", Boolean(text));
    input.setAttribute("aria-invalid", text ? "true" : "false");
    errorEl.textContent = text;
    errorEl.hidden = !text;
  }

  const CONTACT_FIELD_RULES = [
    ["firstName", "first name", null],
    ["lastName", "last name", null],
    ["email", "email address", isValidEmail],
    ["phone", "phone number", isValidPhone],
  ];

  function validateContactField(field, contactData, { skipEmpty = false } = {}) {
    const rule = CONTACT_FIELD_RULES.find(([name]) => name === field);
    if (!rule) return true;
    const [, label, validator] = rule;
    const value = String(contactData[field] || "").trim();
    if (!value && skipEmpty) return true;
    const message = !value
      ? `Please enter your ${label}.`
      : (typeof validator === "function" && !validator(value)) ? `Please enter a valid ${label}.` : "";
    setContactFieldError(field, message);
    return !message;
  }

  function validateContactForm(contactData) {
    let valid = true;
    CONTACT_FIELD_RULES.forEach(([field]) => {
      if (!validateContactField(field, contactData)) valid = false;
    });
    return valid;
  }

  function isValidEmail(value) {
    // Requires a real-looking domain with a 2+ letter TLD, e.g. name@host.com.
    return /^[^\s@]+@[^\s@]+\.[a-zA-Z]{2,}$/.test(String(value || "").trim());
  }

  function isValidPhone(value) {
    const text = String(value || "").trim();
    const digits = text.replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) return false;

    return /^[+]?[\d\s().-]+$/.test(text);
  }

  function formatCurrency(value) {
    const roundedValue = Math.round(Number(value) || 0);
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: 0,
      maximumFractionDigits: 0
    }).format(roundedValue);
  }

  function formatAmountWithOptionalUnit(value, unit, alwaysShowUnit = false) {
    const amount = formatCurrency(value);
    if (!unit || (!alwaysShowUnit && unit === "night")) {
      return amount;
    }

    return `${amount} <em class="se-summary-cost-label-note">/${escapeHtml(unit)}</em>`;
  }

  function getSummaryAmount(data, keys, fallbackValue = null) {
    const amount = Array.isArray(data?.breakdown)
      ? data.breakdown.find(item => keys.includes(item?.key))?.amount
      : null;
    if (Number.isFinite(Number(amount))) {
      return Number(amount);
    }

    if (Number.isFinite(Number(fallbackValue))) {
      return Number(fallbackValue);
    }

    return null;
  }

  function getEffectiveNightlyRate(data, nightCount) {
    const breakdownAmount = Array.isArray(data?.breakdown)
      ? data.breakdown.find(item => (
          item?.key === "effective_nightly_rate" ||
          item?.key === "effectiveNightlyRate" ||
          item?.key === "effective-nightly-rate"
        ))?.amount
      : null;
    if (Number.isFinite(Number(breakdownAmount))) {
      return Number(breakdownAmount);
    }

    const pricingAmount =
      data?.pricing?.effectiveNightlyRate ??
      data?.pricing?.effective_nightly_rate ??
      null;
    if (Number.isFinite(Number(pricingAmount))) {
      return Number(pricingAmount);
    }

    const finalTotal = Number(data?.pricing?.finalTotal);
    if (Number.isFinite(finalTotal) && nightCount > 0) {
      return finalTotal / nightCount;
    }

    return null;
  }

  function hasKnownAddOnPrice(addOnQuote) {
    if (!addOnQuote) return false;
    if (Number.isFinite(Number(addOnQuote.totalPrice))) return true;
    return addOnQuote.priceStatus === "tbd" || addOnQuote.priceStatus === "complimentary";
  }

  function getAddOnSubrowHtml(addOn, addOnQuote) {
    if (addOnQuote?.priceStatus === "tbd") {
      return "TBD";
    }

    if (Number.isFinite(Number(addOnQuote?.totalPrice))) {
      const catalogPrice = getCatalogAddOnPriceDisplay(addOn);
      if (catalogPrice) return catalogPrice;

      const unit = getAddOnPriceUnit(addOn, addOnQuote);
      const divisor = getAddOnPriceDivisor(unit, addOn, addOnQuote, nights);
      return formatAmountWithOptionalUnit(Number(addOnQuote.totalPrice) / divisor, unit);
    }

    if (addOnQuote?.priceStatus === "complimentary" || isComplimentaryAddOn(addOn)) {
      return getCatalogAddOnPriceDisplay(addOn) || "Complimentary";
    }

    return getCatalogAddOnPriceDisplay(addOn) || "Unavailable";
  }

  function getAddOnPriceUnit(addOn, addOnQuote) {
    const explicitUnit = normalizePricingUnit(addOn?.pricingUnit);
    if (explicitUnit) return explicitUnit;

    const haystack = normalizeAddOnText([
      addOn?.id,
      addOn?.title,
      addOn?.itineraryTitle,
      addOnQuote?.sheetLabel,
    ].join(" "));

    if (haystack.includes("chef") || haystack.includes("dinner")) return "plate";
    if (haystack.includes("golf")) return "round";
    if (haystack.includes("utv") || haystack.includes("snowmobile") || haystack.includes("trailhead")) return "day";
    return "night";
  }

  function getAddOnPriceDivisor(unit, addOn, addOnQuote, nightCount) {
    if (unit === "night") {
      return Math.max(1, nightCount || 1);
    }

    const meta = addOnQuote?.meta || {};
    if (unit === "plate") {
      return Math.max(
        1,
        parseFiniteNumber(meta.guestCount) ||
        parseFiniteNumber(addOnQuote?.sheetQuantity) ||
        1
      );
    }

    if (unit === "round") {
      return Math.max(
        1,
        parseFiniteNumber(meta.roundCount) ||
        parseFiniteNumber(addOnQuote?.sheetQuantity) ||
        1
      );
    }

    if (unit === "day") {
      return Math.max(
        1,
        parseFiniteNumber(addOnQuote?.sheetQuantity) ||
        1
      );
    }

    if (unit === "stay") {
      return 1;
    }

    return 1;
  }

  function getAddOnMetaNote(meta) {
    if (!meta || typeof meta !== "object") return "";

    // Golf multi-round: list each round (players, course, day, time).
    if (Array.isArray(meta.golfRounds) && meta.golfRounds.length) {
      const fmtDate = (s) => {
        if (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s)) {
          const [y, m, d] = s.split("-").map(Number);
          const o = new Date(y, m - 1, d);
          if (!Number.isNaN(o.getTime())) return o.toLocaleDateString("en-US", { month: "short", day: "numeric" });
        }
        return "";
      };
      const txt = meta.golfRounds.map((r, i) => {
        const bits = [`${r.players} player${Number(r.players) === 1 ? "" : "s"}`];
        if (r.course && !/no preference/i.test(r.course)) bits.push(String(r.course));
        const d = fmtDate(r.date);
        if (d) bits.push(d);
        if (r.time) bits.push(String(r.time));
        return `Round ${i + 1}: ${bits.join(", ")}`;
      }).join(" · ");
      return `<em class="se-summary-cost-label-note"> (${escapeHtml(txt)})</em>`;
    }

    const parts = [];
    const primaryCount = meta.playerCount ?? meta.guestCount ?? meta.riderCount;

    if (Number.isFinite(Number(primaryCount))) {
      const primaryUnit = meta.unit
        || (meta.playerCount !== undefined ? "player"
          : meta.guestCount !== undefined ? "plate"
          : "rider");
      parts.push(`${primaryCount} ${Number(primaryCount) === 1 ? primaryUnit : primaryUnit + "s"}`);
    }

    if (Number.isFinite(Number(meta.roundCount))) {
      const secondUnit = meta.secondUnit || "round";
      parts.push(`${meta.roundCount} ${Number(meta.roundCount) === 1 ? secondUnit : secondUnit + "s"}`);
    }

    const chosenDate = meta.golfDate || meta.photoDate;
    if (typeof chosenDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(chosenDate)) {
      const [gy, gm, gd] = chosenDate.split("-").map(Number);
      const dateObj = new Date(gy, gm - 1, gd);
      if (!Number.isNaN(dateObj.getTime())) {
        parts.push(dateObj.toLocaleDateString("en-US", { month: "short", day: "numeric" }));
      }
    }

    if (meta.golfTime) {
      parts.push(meta.golfTime);
    }

    if (meta.machineLabel) {
      // UTV machine builder combo, e.g. "(1) 5-Seater + (1) 6-Seater".
      parts.push(String(meta.machineLabel));
    } else if (meta.menuSelection) {
      const sel = String(meta.menuSelection);
      // Single UTV machines read as "(1) 6-Seater"; courses / pairs are unchanged.
      parts.push(/^\d+-seater$/i.test(sel) ? `(1) ${sel}` : sel);
    }

    if (!parts.length) return "";
    return `<em class="se-summary-cost-label-note"> (${escapeHtml(parts.join(" · "))})</em>`;
  }

  // Extra context shown after an add-on's name in the cost breakdown, based on
  // the add-on type and the stay (not on the guest's pop-up selections).
  function getAddOnContextNote(addOn) {
    const h = normalizeAddOnText([addOn?.id, addOn?.title, addOn?.itineraryTitle].join(" "));
    let text = "";
    if (h.includes("grocer")) {
      const [y, m, d] = String(checkIn).split("-").map(Number);
      const dObj = new Date(y, m - 1, d);
      if (!Number.isNaN(dObj.getTime())) {
        text = `delivered the morning of ${dObj.toLocaleDateString("en-US", { month: "long", day: "numeric" })}`;
      }
    } else if (h.includes("early") && h.includes("check")) {
      text = "11:00 AM";
    } else if (h.includes("late") && h.includes("check")) {
      text = "3:00 PM";
    }
    return text ? ` <em class="se-summary-cost-label-note"> (${escapeHtml(text)})</em>` : "";
  }

  function isComplimentaryAddOn(addOn) {
    const displayPrice = String(addOn?.displayPrice || "").trim().toLowerCase();
    if (displayPrice === "$0" || displayPrice === "0" || displayPrice === "$0.00") return true;
    if (displayPrice.includes("complimentary") || displayPrice.includes("on the house")) return true;

    const price = getAddOnBasePrice(addOn);
    return price === 0;
  }

  function isComplimentaryPhotographyAddOn(addOn) {
    const haystack = normalizeAddOnText([
      addOn?.id,
      addOn?.title,
      addOn?.itineraryTitle,
    ].join(" "));

    return haystack.includes("photo") && isComplimentaryAddOn(addOn);
  }

  function getDisplayedPackageFeatureGroups(groups, { includePhotographyPerk, syncPhotographyPerk } = {}) {
    if (!Array.isArray(groups)) return [];

    const nextGroups = groups.map((group, index) => {
      const features = Array.isArray(group?.features)
        ? group.features.map(getPackageFeatureLabel).filter(Boolean)
        : [];
      const nextGroup = { ...group, features };

      if (syncPhotographyPerk && includePhotographyPerk && index > 0 && !features.some(isPhotographyFeature)) {
        nextGroup.features = ["Professional Photography Session", ...features];
      }

      if (syncPhotographyPerk && !includePhotographyPerk) {
        nextGroup.features = features.filter((feature) => !isPhotographyFeature(feature));
      }

      return nextGroup;
    });

    if (
      syncPhotographyPerk &&
      includePhotographyPerk &&
      !nextGroups.some((group, index) => index > 0 && Array.isArray(group.features) && group.features.some(isPhotographyFeature))
    ) {
      nextGroups.push({
        label: "SIGNATURE PACKAGE PERKS",
        features: ["Professional Photography Session"],
      });
    }

    return nextGroups;
  }

  function getPackageFeatureLabel(feature) {
    if (feature && typeof feature === "object") {
      return String(feature.cardName || feature.label || "").trim();
    }

    return String(feature || "").trim();
  }

  function isPhotographyFeature(feature) {
    return normalizeAddOnText(getPackageFeatureLabel(feature)).includes("photo");
  }

  function getCatalogAddOnPriceDisplay(addOn) {
    if (shouldUseWorkbookAddOnPrice(addOn)) return "";

    const priceText = String(addOn?.price || "").trim();
    const unit = normalizePricingUnit(addOn?.pricingUnit);
    if (!priceText) return "";

    if (!unit) return escapeHtml(priceText);
    if (priceText.includes("/")) return escapeHtml(priceText);

    return `${escapeHtml(priceText)} <em class="se-summary-cost-label-note">/${escapeHtml(unit)}</em>`;
  }

  function shouldUseWorkbookAddOnPrice(addOn) {
    const haystack = normalizeAddOnText([
      addOn?.id,
      addOn?.title,
      addOn?.itineraryTitle,
    ].join(" "));

    return haystack.includes("utv");
  }

  function getAddOnBasePrice(addOn) {
    const directPrice = parseFiniteNumber(addOn?.price);
    if (directPrice != null) return directPrice;

    const displayPrice = String(addOn?.displayPrice || "");
    const currencyMatch = displayPrice.match(/\$?\s*([\d,]+(?:\.\d+)?)/);
    return currencyMatch ? parseFiniteNumber(currencyMatch[1].replace(/,/g, "")) : null;
  }

  function parseFiniteNumber(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }

  function normalizeAddOnText(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/&/g, "and")
      .replace(/[^a-z0-9]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function normalizePricingUnit(value) {
    const normalized = normalizeAddOnText(value);
    if (!normalized) return "";
    if (normalized === "per night" || normalized === "night") return "night";
    if (normalized === "per day" || normalized === "day") return "day";
    if (normalized === "per round" || normalized === "round") return "round";
    if (normalized === "per plate" || normalized === "plate") return "plate";
    if (normalized === "per stay" || normalized === "stay") return "stay";
    return normalized.replace(/\s+/g, "-");
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatReservationSummarySheetTextHtml(value, options = {}) {
    if (window.SEBooking?.formatSheetTextHtml) {
      return window.SEBooking.formatSheetTextHtml(value, options);
    }
    return escapeHtml(value).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  function updateDetailsTrailLabel(packageId) {
    const detailsLink = document.querySelector('.se-step-trail a[href="/reservation-details"]');
    if (!detailsLink) return;
    detailsLink.innerHTML = formatStepTrailLabel(getDetailsStepLabel(packageId));
  }

  function getDetailsStepLabel(packageId) {
    if (packageId === "signature") return "Add Ons";
    if (packageId === "allInclusive") return "Preview";
    return "Preview";
  }
};

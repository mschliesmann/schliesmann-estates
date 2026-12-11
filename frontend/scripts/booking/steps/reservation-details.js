window.stepReservationDetails = async function () {
  const API_BASE = window.SE_PRICING_API_BASE || "https://se-pricing-api-000000000000.us-central1.run.app";
  const NEXT_URL = "/reservation-summary";

  SEBooking.markStepReached("reservation-details");
  SEBooking.renderStepTrail("reservation-details");

  const root = document.getElementById("se-reservation-details");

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

  const fallbackDocumentTitle = pkg === "signature"
    ? "Customize Your Stay — Schliesmann Estates"
    : "Preview Your Week — Schliesmann Estates";
  SEBooking.applyDocumentTitle(fallbackDocumentTitle);

  const pageCopy = await SEBooking.getPageCopy({
    stepKey: "reservation-details",
    variantKey: pkg,
    fallbackTitle: pkg === "signature" ? "Customize Your Stay" : "Preview Your Week",
    fallbackSubtitle: pkg === "signature"
      ? "Pick now, pay later! Mix & match any Signature add-ons that interest you.\nWe'll follow up post-booking to arrange details and payment."
      : "Our suggested All-Inclusive itinerary for your stay — curated around the best of the Northwoods.\nWe'll follow up post-booking to coordinate any customizations and finalize logistics.",
    fallbackDocumentTitle
  });
  SEBooking.applyDocumentTitle(pageCopy.documentTitle);

  const checkIn = SEBooking.get("checkIn");
  const checkOut = SEBooking.get("checkOut");
  if (!checkIn || !checkOut) {
    root.innerHTML = `
      <div class="se-error">
        <div class="se-error-title">Missing dates</div>
        <div class="se-sub">Please go back and select your check-in and check-out dates.</div>
      </div>
    `;
    return;
  }

  if (pkg === "signature") {
    await renderSignatureAddOns(root, NEXT_URL, API_BASE, pageCopy);
  } else {
    await renderAllInclusivePreview(root, NEXT_URL, API_BASE, getNightCount(checkIn, checkOut), checkIn, pageCopy);
  }
};

async function renderSignatureAddOns(root, nextUrl, apiBase, pageCopy) {
  renderSignatureAddOnsState(root, nextUrl, {
    loading: true,
    addOns: [],
    error: "",
    pageCopy
  });

  try {
    const addOns = await fetchSignatureAddOns(apiBase);
    SEBooking.set("addOnCatalog", addOns);
    syncSelectedAddOns(addOns);
    dropWinterHiddenAddOns(addOns);
    renderSignatureAddOnsState(root, nextUrl, {
      loading: false,
      addOns,
      error: "",
      pageCopy
    });
  } catch (error) {
    console.warn("Signature add-ons fetch failed:", error);
    SEBooking.set("addOnCatalog", []);
    renderSignatureAddOnsState(root, nextUrl, {
      loading: false,
      addOns: [],
      error: error?.message || "Unable to load add-ons right now.",
      pageCopy
    });
  }
}

async function renderAllInclusivePreview(root, nextUrl, apiBase, nightCount, checkIn, pageCopy) {
  renderAllInclusivePreviewState(root, nextUrl, {
    loading: true,
    previewItems: [],
    nightCount,
    checkIn,
    error: "",
    pageCopy
  });

  try {
    const previewItems = await fetchAllInclusivePreview(apiBase);
    renderAllInclusivePreviewState(root, nextUrl, {
      loading: false,
      previewItems,
      nightCount,
      checkIn,
      error: "",
      pageCopy
    });
  } catch (error) {
    console.warn("All-inclusive week preview fetch failed:", error);
    renderAllInclusivePreviewState(root, nextUrl, {
      loading: false,
      previewItems: [],
      nightCount,
      checkIn,
      error: error?.message || "Unable to load the week preview right now.",
      pageCopy
    });
  }
}

function renderAllInclusivePreviewState(root, nextUrl, state) {
  root.classList.add("se-ai-preview-mode");
  const previewRow = findPreviewRowForNightCount(state.previewItems, state.nightCount);
  const previewDays = previewRow ? getPreviewDays(previewRow, state.nightCount, state.checkIn) : [];
  const bodyMarkup = state.loading
    ? `
      <div class="se-card se-summary-card">
        <p class="se-sub" style="padding:1.25rem 1.4rem;margin:0;">Loading your sample week preview...</p>
      </div>
    `
    : state.error
    ? `
      <div class="se-card se-summary-card">
        <p class="se-sub" style="padding:1.25rem 1.4rem;margin:0;">${escapeHtml(state.error)}</p>
      </div>
    `
    : !state.nightCount
    ? `
      <div class="se-card se-summary-card">
        <p class="se-sub" style="padding:1.25rem 1.4rem;margin:0;">We couldn't determine the number of nights for this stay.</p>
      </div>
    `
    : !previewRow
    ? `
      <div class="se-card se-summary-card">
        <p class="se-sub" style="padding:1.25rem 1.4rem;margin:0;">We couldn't find a sample itinerary for ${escapeHtml(state.nightCount)} night${state.nightCount === 1 ? "" : "s"}.</p>
      </div>
    `
    : `
      <div class="se-week-cal" style="--se-week-cols:${previewDays.length}">
        ${previewDays.map((day) => {
          const parts = day.dateLabel.split(", ");
          const dow  = parts[0] || "";
          const date = parts[1] || day.dateLabel;
          return `
            <div class="se-week-cal-cell">
              <div class="se-week-cal-cell-hd">
                <span class="se-week-cal-dow">${escapeHtml(dow)}</span>
                <span class="se-week-cal-date">${escapeHtml(date)}</span>
              </div>
              <div class="se-week-cal-slots">
                ${day.slots.filter((s) => s.text).map((slot) => `
                  <div class="se-week-cal-slot">
                    <div class="se-week-cal-slot-hd">
                      <span class="se-week-cal-slot-icon" aria-hidden="true">${getSlotIcon(slot.slot)}</span>
                      ${slot.label ? `<span class="se-week-cal-slot-label">${formatReservationDetailsSheetTextHtml(slot.label)}</span>` : ""}
                    </div>
                    <p class="se-week-cal-slot-text">${formatReservationDetailsSheetTextHtml(slot.text)}</p>
                  </div>
                `).join("")}
              </div>
            </div>`;
        }).join("")}
      </div>
    `;

  root.innerHTML = `
    ${SEBooking.buildStepHeadMarkup(state.pageCopy)}

    ${SEBooking.buildHoldBannerMarkup()}

    ${bodyMarkup}

    ${previewDays.length ? `
    <div class="se-preview-share-row">
      <button class="se-preview-share-btn" id="se-preview-share" type="button">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/><polyline points="16 6 12 2 8 6"/><line x1="12" y1="2" x2="12" y2="15"/></svg>
        Share Itinerary
      </button>
    </div>
    ` : ""}

    <div class="se-cta se-cta--center se-addon-cta">
      <button class="se-btn" id="se-details-continue">Continue</button>
    </div>
  `;

  SEBooking.startHoldBannerTimer();

  document.getElementById("se-details-continue").addEventListener("click", () => {
    SEBooking.navigateTo(SEBooking.buildBookingUrl(nextUrl));
  });

  const shareBtn = document.getElementById("se-preview-share");
  if (shareBtn) {
    shareBtn.addEventListener("click", () => {
      openShareWindow(previewDays, state.checkIn, state.nightCount);
    });
  }

  // Mobile carousel: dots + auto-advance
  if (window.matchMedia("(max-width:680px)").matches) {
    const weekCal = root.querySelector(".se-week-cal");
    if (weekCal) {
      const cells = weekCal.querySelectorAll(".se-week-cal-cell");
      let currentIndex = 0;
      let autoTimeout = null;
      let autoInterval = null;

      // Inject dot indicators after the calendar
      const dotsRow = document.createElement("div");
      dotsRow.className = "se-week-cal-dots";
      cells.forEach((_, i) => {
        const dot = document.createElement("button");
        dot.className = "se-week-cal-dot" + (i === 0 ? " se-week-cal-dot--active" : "");
        dot.setAttribute("aria-label", `Day ${i + 1}`);
        dot.addEventListener("click", () => scrollToIndex(i));
        dotsRow.appendChild(dot);
      });
      weekCal.parentNode.insertBefore(dotsRow, weekCal.nextSibling);

      function setActiveDot(index) {
        dotsRow.querySelectorAll(".se-week-cal-dot").forEach((d, i) => {
          d.classList.toggle("se-week-cal-dot--active", i === index);
        });
      }

      function scrollToIndex(index) {
        currentIndex = index;
        weekCal.scrollTo({ left: weekCal.offsetWidth * index, behavior: "smooth" });
        setActiveDot(index);
      }

      // Sync dot on manual scroll
      weekCal.addEventListener("scroll", () => {
        const nearest = Math.round(weekCal.scrollLeft / weekCal.offsetWidth);
        if (nearest !== currentIndex) {
          currentIndex = nearest;
          setActiveDot(currentIndex);
        }
      }, { passive: true });

      // Auto-advance
      function stopAuto() {
        clearTimeout(autoTimeout);
        clearInterval(autoInterval);
      }

      autoTimeout = setTimeout(() => {
        scrollToIndex((currentIndex + 1) % cells.length);
        autoInterval = setInterval(() => {
          scrollToIndex((currentIndex + 1) % cells.length);
        }, 3000);
      }, 2500);

      weekCal.addEventListener("touchstart", stopAuto, { once: true, passive: true });
    }
  }
}

function renderSignatureAddOnsState(root, nextUrl, state) {
  const selectedIds = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
  const activePromo = SEBooking.getActivePromo();
  const nights = getNightCount(SEBooking.get("checkIn"), SEBooking.get("checkOut"));
  const winterStay = isWinterStayForAddOns();
  const addOnsMarkup = state.loading
    ? `
      <div class="se-card se-summary-card">
        <p class="se-sub" style="padding:1.25rem 1.4rem;margin:0;">Loading add-ons...</p>
      </div>
    `
    : state.error
    ? `
      <div class="se-card se-summary-card">
        <p class="se-sub" style="padding:1.25rem 1.4rem;margin:0;">${escapeHtml(state.error)}</p>
      </div>
    `
    : `
      <div class="se-addons-list" id="se-addons-grid">
        ${sortAddonsForDisplay(state.addOns.filter((addOn) => !/concierge/i.test((addOn.id || "") + " " + (addOn.title || "")) && !(winterStay && isWinterHiddenAddOn(addOn)))).map((addOn) => {
          const isComped = promoCompsAddOn(activePromo, addOn);
          const badge = isComped ? promoCompLabel(activePromo) : getAddonBadge(addOn);
          const icon  = getAddonIcon(addOn.id, addOn.title);
          const image = getAddonImage(addOn.id, addOn.title);
          const isSelected = selectedIds.includes(addOn.id);
          const soonIdTitle = (addOn.id || "") + " " + (addOn.title || "");
          const isChefSoon  = /chef/i.test(soonIdTitle);
          const isUtvSoon   = /utv|adventure/i.test(soonIdTitle);
          const comingSoon  = isChefSoon || isUtvSoon;
          const soonStamp   = "Coming Soon · 2027";
          const perNight = buildAddonPerNightLine(addOn, nights, !!image);
          const desc = isChefSoon
            ? "A five-course dinner served in the Coach House, built around the season's freshest local ingredients. The Private Chef Experience launches in 2027."
            : isUtvSoon
            ? "Three days of UTV trails, lake stops, and northwoods adventure straight from the lodge. The UTV Rental & Adventure returns in 2027."
            : formatReservationDetailsSheetTextHtml((winterStay && getWinterAddOnDescription(addOn)) || addOn.description);
          return `
            <button
              class="se-addon-card${image ? "" : " se-addon-card--noimg"}${isSelected ? " se-addon-card--selected" : ""}${badge ? " se-addon-card--badged" : ""}${comingSoon ? " se-addon-card--soon" : ""}"
              data-addon-id="${escapeHtml(addOn.id)}"
              type="button"
              aria-pressed="${isSelected}"
              ${comingSoon ? `aria-disabled="true"` : ""}
            >
              ${image ? `<span class="se-addon-media" aria-hidden="true"><img src="${escapeHtml(image)}" alt="" loading="lazy" decoding="async"></span>` : ""}
              <span class="se-addon-body">
                <span class="se-addon-head">
                  <span class="se-addon-icon" aria-hidden="true">${icon}</span>
                  <span class="se-addon-label">${formatReservationDetailsSheetTextHtml(addOn.title)}</span>
                  ${badge ? `<span class="se-addon-badge">${escapeHtml(badge)}</span>` : ""}
                </span>
                <span class="se-addon-desc">${desc}</span>
                ${comingSoon
                  ? `<span class="se-addon-foot"><span class="se-addon-soon-stamp">${soonStamp}</span></span>`
                  : `<span class="se-addon-foot">
                  <span class="se-addon-add"><span class="se-addon-add-label">${isSelected ? "Added to Stay" : "Add to Stay"}</span></span>
                  ${isComped
                    ? `<span class="se-addon-pernight">${buildCompedAddonPriceLine(addOn, perNight, promoCompLabel(activePromo))}</span>`
                    : perNight ? `<span class="se-addon-pernight">${escapeHtml(perNight)}</span>` : ""}
                  ${image ? `<span class="se-addon-more" role="button" tabindex="0">More details</span>` : ""}
                </span>`}
              </span>
            </button>
          `;
        }).join("")}
      </div>
    `;

  root.innerHTML = `
    ${SEBooking.buildStepHeadMarkup(state.pageCopy)}

    ${SEBooking.buildHoldBannerMarkup()}

    ${addOnsMarkup}

    <div class="se-cta se-cta--center se-addon-cta">
      <button class="se-btn" id="se-details-continue">Continue</button>
    </div>
  `;

  SEBooking.startHoldBannerTimer();

  const grid = document.getElementById("se-addons-grid");
  if (grid) {
    grid.addEventListener("click", (e) => {
      const card = e.target.closest(".se-addon-card");
      if (!card) return;

      const id = card.dataset.addonId;
      const catalog = Array.isArray(SEBooking.get("addOnCatalog")) ? SEBooking.get("addOnCatalog") : [];
      const addOn = catalog.find((a) => a.id === id) || { id, title: card.querySelector(".se-addon-label")?.textContent || "" };

      // "More details" link opens the info pop-up (works for coming-soon too).
      if (e.target.closest(".se-addon-more")) {
        showAddonDetailsModal(addOn, card);
        return;
      }

      // Coming-soon cards (chef, UTV) are display-only until those experiences launch in 2027.
      if (card.classList.contains("se-addon-card--soon")) return;

      const current = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
      if (current.includes(id)) {
        SEBooking.set("addOns", current.filter((item) => item !== id));
        const meta = { ...(SEBooking.get("addOnMeta") || {}) };
        delete meta[id];
        SEBooking.set("addOnMeta", meta);
        setAddonCardSelected(card, false);
        return;
      }

      openAddOnSelection(addOn, card);
    });
  }

  document.getElementById("se-details-continue").addEventListener("click", () => {
    SEBooking.navigateTo(nextUrl);
  });

  window.SEAddonDetailEdit = function(addonId) {
    const catalog = Array.isArray(SEBooking.get("addOnCatalog")) ? SEBooking.get("addOnCatalog") : [];
    const addOn = catalog.find((a) => a.id === addonId) || { id: addonId, title: addonId };
    const detailConfig = getAddonDetailConfig(addOn);
    if (!detailConfig) return;

    const currentMeta = SEBooking.get("addOnMeta") || {};
    const currentCount = currentMeta[addonId]?.[detailConfig.metaKey] ?? null;
    const currentMenu = currentMeta[addonId]?.menuSelection || null;
    const currentSecondCount = detailConfig.secondMetaKey
      ? (currentMeta[addonId]?.[detailConfig.secondMetaKey] ?? null)
      : null;
    const currentDate = detailConfig.dateMetaKey
      ? (currentMeta[addonId]?.[detailConfig.dateMetaKey] ?? null)
      : null;
    const currentTime = detailConfig.timeMetaKey
      ? (currentMeta[addonId]?.[detailConfig.timeMetaKey] ?? null)
      : null;
    const { defaultCount, maxCount } = resolveAddonModalDefaults(detailConfig, currentCount);
    const secondDefaults = resolveSecondCountDefaults(detailConfig, currentSecondCount);

    showAddonDetailModal({
      question: detailConfig.question,
      linkText: detailConfig.linkText || null,
      linkHref: detailConfig.linkHref || null,
      menuQuestion: detailConfig.menuQuestion || null,
      menuQuestionHtml: detailConfig.menuQuestionHtml || null,
      menuOptions: detailConfig.menuOptions || null,
      menuPlaceholder: detailConfig.menuPlaceholder || null,
      machineBuilder: detailConfig.machineBuilder || false,
      defaultMachines: currentMeta[addonId]?.utvMachines || null,
      note: detailConfig.note || null,
      defaultMenu: currentMenu,
      addonTitle: addOn.title,
      addonIcon: getAddonIcon(addOn.id, addOn.title),
      defaultCount,
      maxCount,
      secondQuestion: detailConfig.secondQuestion || null,
      secondDefaultCount: secondDefaults ? secondDefaults.defaultCount : null,
      secondMaxCount: secondDefaults ? secondDefaults.maxCount : null,
      dateQuestion: detailConfig.dateQuestion || null,
      defaultDate: currentDate,
      timeQuestion: detailConfig.timeQuestion || null,
      timeOptions: detailConfig.timeOptions || null,
      timePlaceholder: detailConfig.timePlaceholder || null,
      defaultTime: currentTime,
      onConfirm({ count, menuSelection, secondCount, dateSelection, timeSelection, machines, specialRequests }) {
        SEBooking.set("addOnMeta", buildAddonMetaEntry(detailConfig, { count, menuSelection, secondCount, dateSelection, timeSelection, machines, specialRequests },addonId));
      }
    });
  };
}

// Build the updated addOnMeta object for a confirmed add-on selection.
function buildAddonMetaEntry(detailConfig, { count, menuSelection, secondCount, dateSelection, timeSelection, machines, specialRequests }, id) {
  const meta = { ...(SEBooking.get("addOnMeta") || {}) };
  const entry = {};
  if (detailConfig.metaKey && count != null) {
    entry[detailConfig.metaKey] = count;
    if (detailConfig.unit) entry.unit = detailConfig.unit;
  }
  if (menuSelection != null) entry.menuSelection = menuSelection;
  if (detailConfig.secondMetaKey && secondCount != null) {
    entry[detailConfig.secondMetaKey] = secondCount;
    if (detailConfig.secondUnit) entry.secondUnit = detailConfig.secondUnit;
  }
  if (detailConfig.dateMetaKey && dateSelection != null) entry[detailConfig.dateMetaKey] = dateSelection;
  if (detailConfig.timeMetaKey && timeSelection != null) entry[detailConfig.timeMetaKey] = timeSelection;
  if (machines && typeof machines === "object") {
    entry.utvMachines = machines;
    entry.machineLabel = utvComboLabel(machines);
  }
  if (specialRequests) entry.specialRequests = specialRequests;
  meta[id] = entry;
  return meta;
}

const ADDON_ICONS = {
  "photography":                `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  "complimentary-photography":  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>`,
  "chef-dinner":                `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="9" y1="2" x2="9" y2="8"/><line x1="12" y1="2" x2="12" y2="8"/><line x1="15" y1="2" x2="15" y2="8"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="12" y1="8" x2="12" y2="22"/></svg>`,
  "utv-adventure":              `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 17 9 3 15 13 18 9 21 17"/><line x1="3" y1="17" x2="21" y2="17"/></svg>`,
  "fishing":                    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="14" cy="12" rx="6" ry="4"/><path d="M8 12L3 9v6l5-3z"/><circle cx="18" cy="11" r="1" fill="currentColor" stroke="none"/></svg>`,
  "golf":                       `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="22" x2="12" y2="2"/><polyline points="12 2 20 7 12 12"/><ellipse cx="12" cy="21" rx="6" ry="1.5"/></svg>`,
  "grocery-delivery":           `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>`,
  "concierge":                  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>`,
  "early-checkin":              `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="5"/><line x1="12" y1="1" x2="12" y2="3"/><line x1="12" y1="21" x2="12" y2="23"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="1" y1="12" x2="3" y2="12"/><line x1="21" y1="12" x2="23" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  "late-checkout":              `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
};

const ADDON_ICON_DEFAULT = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`;

const ADDON_DETAIL_CONFIGS = {
  "chef-dinner": {
    question: "How many guests will be dining for this meal?",
    metaKey: "guestCount",
    unit: "plate",
    maxCountFromGuests: true,
    menuQuestion: "Which chef curated menu do you prefer?",
    menuQuestionHtml: `Which <a class="se-addon-detail-menu-link" href="https://www.schliesmannestates.com/private-chef-experience" target="_blank" rel="noopener noreferrer"><strong>chef curated menu</strong></a> do you prefer?`,
    menuOptions: ["Fresh From the Water", "Farmhouse Chicken", "Slow-Smoked Pork", "Northwoods Sirloin"],
    note: "After booking, we'll reach out to discuss any dietary restrictions, allergies, or menu customizations."
  },
  "utv-adventure": {
    question: "How many riders will be going on this adventure?",
    metaKey: "riderCount",
    unit: "rider",
    maxCountFromGuests: true,
    machineBuilder: true,
    note: "Each machine is a flat weekend rate, delivered to the lodge fueled and ready to ride. We'll suggest the best fit for your group; adjust it however you like, and we'll confirm delivery details with you after booking."
  },
  "golf": {
    question: "How many players will be golfing?",
    metaKey: "playerCount",
    unit: "player",
    maxCountFromGuests: true,
    maxCount: 4,
    menuQuestion: "Which course would you prefer?",
    menuOptions: ["Butternut Hills", "Tagalong", "No preference, prioritize my tee time"],
    menuPlaceholder: "Select a course…",
    secondQuestion: "How many rounds would you like to golf during your stay?",
    secondMetaKey: "roundCount",
    secondUnit: "round",
    secondMaxCount: 3,
    secondDefaultTo: 1,
    timeQuestion: "What time of day do you prefer to tee off?",
    timeOptions: ["Morning (before 11 AM)", "Midday (11 AM – 2 PM)", "Afternoon (after 2 PM)"],
    timePlaceholder: "Select a time…",
    timeMetaKey: "golfTime",
    note: "Each golfer gets green fees, a drink ticket, and a seat in a shared cart (one cart per two golfers, so a threesome or foursome rides in two carts). Tell us your course and tee-time preference; we'll coordinate the exact day and time for each round with you after booking."
  },
  "photography": {
    dateQuestion: "Which day would you prefer for your golden hour session?",
    dateMetaKey: "photoDate",
    note: "A 60-minute session timed for golden hour. We'll confirm the exact start time with you after booking."
  }
};

function getAddonDetailConfig(addOn) {
  const id = String(addOn.id || "").toLowerCase();
  const title = String(addOn.title || "").toLowerCase();

  if (ADDON_DETAIL_CONFIGS[id]) return ADDON_DETAIL_CONFIGS[id];

  if (title.includes("chef") || title.includes("dinner")) return ADDON_DETAIL_CONFIGS["chef-dinner"];
  if (title.includes("utv") || title.includes("adventure")) return ADDON_DETAIL_CONFIGS["utv-adventure"];
  if (title.includes("golf")) return ADDON_DETAIL_CONFIGS["golf"];
  if (title.includes("photo")) return ADDON_DETAIL_CONFIGS["photography"];

  return null;
}

function resolveAddonModalDefaults(detailConfig, existingCount) {
  // Add-ons with no count question (e.g. photography) skip the count select.
  if (!detailConfig.question) return { defaultCount: null, maxCount: 0 };

  let maxCount = 18;
  if (detailConfig.maxCountFromGuests) {
    const totalGuests = (Number(SEBooking.get("adults")) || 0) + (Number(SEBooking.get("children")) || 0);
    maxCount = totalGuests > 0 ? totalGuests : 18;
  } else if (detailConfig.maxCountFromNights) {
    const checkIn = SEBooking.get("checkIn");
    const checkOut = SEBooking.get("checkOut");
    const nights = (checkIn && checkOut) ? getNightCount(checkIn, checkOut) : null;
    maxCount = nights != null ? nights + 1 : 18;
  }

  // Hard cap (e.g. golf is a foursome max regardless of group size).
  if (Number.isFinite(detailConfig.maxCount)) {
    maxCount = Math.min(maxCount, detailConfig.maxCount);
  }

  let defaultCount;
  if (existingCount != null) {
    defaultCount = Math.min(existingCount, maxCount);
  } else if ("defaultTo" in detailConfig) {
    defaultCount = detailConfig.defaultTo; // explicit static default (null = no default, number = that value)
  } else {
    const totalGuests = (Number(SEBooking.get("adults")) || 0) + (Number(SEBooking.get("children")) || 0);
    defaultCount = Math.max(1, Math.min(maxCount, totalGuests || 1));
  }

  return { defaultCount, maxCount };
}

function resolveSecondCountDefaults(detailConfig, existingCount) {
  if (!detailConfig.secondQuestion) return null;
  const maxCount = detailConfig.secondMaxCount || 6;
  let defaultCount;
  if (existingCount != null) {
    defaultCount = Math.min(existingCount, maxCount);
  } else if ("secondDefaultTo" in detailConfig) {
    defaultCount = detailConfig.secondDefaultTo;
  } else {
    defaultCount = 1;
  }
  return { defaultCount, maxCount };
}

// UTV machine catalog for the builder. Prices here are display-only estimates
// for the card and the live "starting at" figure; the charge always comes from
// the feed via the pricing engine. Keep these in sync with the feed SKUs.
const UTV_MACHINES = [
  { key: "fourSeater",    label: "4-Seater",      seats: 4, price: 1590 },
  { key: "fiveSeater",    label: "5-Seater",      seats: 5, price: 1850 },
  { key: "sixSeater",     label: "6-Seater",      seats: 6, price: 1850 },
  { key: "twoSeaterPair", label: "2-Seater", seats: 2, price: 1390 },
];
const UTV_COMBO_TYPES = ["fourSeater", "fiveSeater", "sixSeater"]; // auto-recommend pool (not the 2-seater pair)

// Lowest-cost combination of 4/5/6-seaters that seats everyone. Ties break to
// the least wasted seats, then the fewest machines. Returns a counts object.
function recommendUtvMachines(riders) {
  const need = Math.max(1, Math.trunc(Number(riders) || 1));
  const byKey = Object.fromEntries(UTV_MACHINES.map((m) => [m.key, m]));
  let best = null;
  for (let c4 = 0; c4 <= 4; c4 += 1) {
    for (let c5 = 0; c5 <= 4; c5 += 1) {
      for (let c6 = 0; c6 <= 4; c6 += 1) {
        const seats = 4 * c4 + 5 * c5 + 6 * c6;
        if (seats < need) continue;
        const cost = c4 * byKey.fourSeater.price + c5 * byKey.fiveSeater.price + c6 * byKey.sixSeater.price;
        const machines = c4 + c5 + c6;
        if (machines === 0) continue;
        const cand = { fourSeater: c4, fiveSeater: c5, sixSeater: c6, twoSeaterPair: 0, _cost: cost, _waste: seats - need, _machines: machines };
        if (!best
          || cand._cost < best._cost
          || (cand._cost === best._cost && cand._waste < best._waste)
          || (cand._cost === best._cost && cand._waste === best._waste && cand._machines < best._machines)) {
          best = cand;
        }
      }
    }
  }
  if (!best) best = { fourSeater: 0, fiveSeater: 0, sixSeater: 1, twoSeaterPair: 0 };
  return { fourSeater: best.fourSeater, fiveSeater: best.fiveSeater, sixSeater: best.sixSeater, twoSeaterPair: 0 };
}

function utvComboSeats(counts) {
  return UTV_MACHINES.reduce((sum, m) => sum + (Number(counts?.[m.key]) || 0) * m.seats, 0);
}
function utvComboPrice(counts) {
  return UTV_MACHINES.reduce((sum, m) => sum + (Number(counts?.[m.key]) || 0) * m.price, 0);
}
function utvComboLabel(counts) {
  return UTV_MACHINES
    .filter((m) => (Number(counts?.[m.key]) || 0) > 0)
    .map((m) => `(${Number(counts[m.key])}) ${m.label}`)
    .join(" + ");
}

// Add an add-on: opens the config pop-up for ones that need choices (UTV, golf,
// photography), or adds directly (grocery). Reused by the card and the
// "More details" pop-up's Add to Stay.
function openAddOnSelection(addOn, card) {
  const id = addOn.id;
  if (/golf/.test(((addOn.id || "") + " " + (addOn.title || "")).toLowerCase())) {
    showGolfModal(addOn, card);
    return;
  }
  const detailConfig = getAddonDetailConfig(addOn);
  if (detailConfig) {
    const { defaultCount, maxCount } = resolveAddonModalDefaults(detailConfig, null);
    const secondDefaults = resolveSecondCountDefaults(detailConfig, null);
    showAddonDetailModal({
      question: detailConfig.question,
      linkText: detailConfig.linkText || null,
      linkHref: detailConfig.linkHref || null,
      menuQuestion: detailConfig.menuQuestion || null,
      menuQuestionHtml: detailConfig.menuQuestionHtml || null,
      menuOptions: detailConfig.menuOptions || null,
      menuPlaceholder: detailConfig.menuPlaceholder || null,
      machineBuilder: detailConfig.machineBuilder || false,
      defaultMachines: null,
      note: (addOn && addOn.note) || detailConfig.note || null,
      defaultMenu: null,
      addonTitle: addOn.title,
      addonIcon: getAddonIcon(addOn.id, addOn.title),
      defaultCount,
      maxCount,
      secondQuestion: detailConfig.secondQuestion || null,
      secondDefaultCount: secondDefaults ? secondDefaults.defaultCount : null,
      secondMaxCount: secondDefaults ? secondDefaults.maxCount : null,
      dateQuestion: detailConfig.dateQuestion || null,
      defaultDate: null,
      timeQuestion: detailConfig.timeQuestion || null,
      timeOptions: detailConfig.timeOptions || null,
      timePlaceholder: detailConfig.timePlaceholder || null,
      defaultTime: null,
      onConfirm({ count, menuSelection, secondCount, dateSelection, timeSelection, machines, specialRequests }) {
        const fresh = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
        if (!fresh.includes(id)) SEBooking.set("addOns", [...fresh, id]);
        SEBooking.set("addOnMeta", buildAddonMetaEntry(detailConfig, { count, menuSelection, secondCount, dateSelection, timeSelection, machines, specialRequests },id));
        if (card) setAddonCardSelected(card, true);
      }
    });
  } else {
    const fresh = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
    if (!fresh.includes(id)) SEBooking.set("addOns", [...fresh, id]);
    if (card) setAddonCardSelected(card, true);
  }
}

// Golf: progressive multi-round picker. Start with one round (players, day,
// course, tee time); "Add another round" repeats the block so a guest can book,
// say, a foursome at Butternut and a twosome at Tagalong. Each round is one
// round per its players; total billable = sum of players across rounds. We set
// playerCount = that sum and roundCount = 1 so the pricing engine (players ×
// rounds) charges the correct total without any engine change.
function closeActiveAddonModal() {
  const overlay = document.querySelector(".se-addon-detail-overlay");
  if (overlay) overlay.remove();
  unlockAddonModalScroll();
}

function lockAddonModalScroll() {
  document.documentElement.classList.add("se-addon-modal-open");
}

function unlockAddonModalScroll() {
  document.documentElement.classList.remove("se-addon-modal-open");
}

function showGolfModal(addOn, card) {
  closeActiveAddonModal();
  const id = addOn.id;
  const closeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
  const icon = getAddonIcon(addOn.id, addOn.title);
  const cfg = ADDON_DETAIL_CONFIGS.golf || {};
  const note = (addOn && addOn.note) || cfg.note || "";
  const perPlayer = parseFirstPriceNumber(addOn.displayPrice) || parseFirstPriceNumber(addOn.price) || 95;
  const stayDates = enumerateStayDates(SEBooking.get("checkIn"), SEBooking.get("checkOut"));
  const groupSize = (Number(SEBooking.get("adults")) || 0) + (Number(SEBooking.get("children")) || 0);
  const maxPlayers = Math.max(1, Math.min(4, groupSize || 4));
  const courses = cfg.menuOptions || ["Butternut Hills", "Tagalong", "No preference, prioritize my tee time"];
  const times = cfg.timeOptions || ["Morning (before 11 AM)", "Midday (11 AM – 2 PM)", "Afternoon (after 2 PM)"];

  const dateOpts = stayDates.map((d) => `<option value="${escapeHtml(d.value)}">${escapeHtml(d.label)}</option>`).join("");
  const playerOpts = Array.from({ length: maxPlayers }, (_, i) => `<option value="${i + 1}">${i + 1}</option>`).join("");
  const courseOpts = courses.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("");
  const timeOpts = times.map((t) => `<option value="${escapeHtml(t)}">${escapeHtml(t)}</option>`).join("");

  function roundBlock(n) {
    return `<div class="se-golf-round" data-round="${n}">
      <div class="se-golf-round-head">
        <span class="se-golf-round-title">Round ${n}</span>
        ${n > 1 ? `<button class="se-golf-remove" type="button">Remove</button>` : ""}
      </div>
      <p class="se-addon-detail-question">How many players?</p>
      <div class="se-addon-detail-field"><select class="se-addon-detail-select se-golf-players" aria-label="Players"><option value="" disabled selected>Select…</option>${playerOpts}</select></div>
      <p class="se-addon-detail-question">Which day?</p>
      <div class="se-addon-detail-field"><select class="se-addon-detail-select se-golf-date" aria-label="Day"><option value="" disabled selected>Select a date…</option>${dateOpts}</select></div>
      <p class="se-addon-detail-question">Which course?</p>
      <div class="se-addon-detail-field"><select class="se-addon-detail-select se-golf-course" aria-label="Course"><option value="" disabled selected>Select a course…</option>${courseOpts}</select></div>
      <p class="se-addon-detail-question">Preferred tee time?</p>
      <div class="se-addon-detail-field"><select class="se-addon-detail-select se-golf-time" aria-label="Tee time"><option value="" disabled selected>Select a time…</option>${timeOpts}</select></div>
    </div>`;
  }

  const overlay = document.createElement("div");
  overlay.className = "se-addon-detail-overlay";
  overlay.innerHTML = `
    <div class="se-addon-detail-modal se-addon-detail-modal--light" role="dialog" aria-modal="true">
      <div class="se-addon-detail-header"><span class="se-addon-detail-header-spacer" aria-hidden="true"></span><button class="se-addon-detail-close" aria-label="Close" type="button">${closeSvg}</button></div>
      <div class="se-addon-detail-icon-wrap" aria-hidden="true">${icon}</div>
      <h3 class="se-addon-detail-title">${formatReservationDetailsSheetTextHtml(addOn.title)}</h3>
      <div class="se-golf-rounds">${roundBlock(1)}</div>
      <button class="se-golf-add-round" type="button">+ Add another round</button>
      <p class="se-addon-detail-dynamic-note se-golf-summary"></p>
      ${note ? `<p class="se-addon-detail-note"><em>${escapeHtml(note)}</em></p>` : ""}
      <button class="se-addon-detail-confirm" type="button" disabled>Add to Stay</button>
    </div>`;
  document.body.appendChild(overlay);
  lockAddonModalScroll();

  const roundsEl = overlay.querySelector(".se-golf-rounds");
  const addRoundBtn = overlay.querySelector(".se-golf-add-round");
  const summaryEl = overlay.querySelector(".se-golf-summary");
  const confirmBtn = overlay.querySelector(".se-addon-detail-confirm");
  let roundN = 1;

  function readRounds() {
    return Array.from(roundsEl.querySelectorAll(".se-golf-round")).map((el) => ({
      players: Number(el.querySelector(".se-golf-players").value) || 0,
      date: el.querySelector(".se-golf-date").value || "",
      course: el.querySelector(".se-golf-course").value || "",
      time: el.querySelector(".se-golf-time").value || "",
    }));
  }
  function refresh() {
    const rounds = readRounds();
    const complete = rounds.length > 0 && rounds.every((r) => r.players > 0 && r.date && r.course && r.time);
    const totalPlayers = rounds.reduce((s, r) => s + (r.players || 0), 0);
    if (summaryEl) summaryEl.textContent = totalPlayers > 0
      ? `${rounds.length} round${rounds.length === 1 ? "" : "s"} · ${totalPlayers} player${totalPlayers === 1 ? "" : "s"} total · $${(totalPlayers * perPlayer).toLocaleString()}`
      : "";
    confirmBtn.disabled = !complete;
  }
  function renumber() {
    Array.from(roundsEl.querySelectorAll(".se-golf-round")).forEach((el, i) => {
      const t = el.querySelector(".se-golf-round-title");
      if (t) t.textContent = `Round ${i + 1}`;
    });
  }
  function bindRound(el) {
    el.querySelectorAll("select").forEach((s) => s.addEventListener("change", refresh));
    const rm = el.querySelector(".se-golf-remove");
    if (rm) rm.addEventListener("click", () => { el.remove(); renumber(); refresh(); });
  }
  bindRound(roundsEl.querySelector(".se-golf-round"));

  addRoundBtn.addEventListener("click", () => {
    if (roundsEl.querySelectorAll(".se-golf-round").length >= 6) return;
    roundN += 1;
    const wrap = document.createElement("div");
    wrap.innerHTML = roundBlock(roundN).trim();
    const node = wrap.firstChild;
    roundsEl.appendChild(node);
    renumber();
    bindRound(node);
    refresh();
  });

  function close() { overlay.remove(); unlockAddonModalScroll(); document.removeEventListener("keydown", onKey); }
  function onKey(e) { if (e.key === "Escape") close(); }
  document.addEventListener("keydown", onKey);
  overlay.querySelector(".se-addon-detail-close").addEventListener("click", close);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  confirmBtn.addEventListener("click", () => {
    const rounds = readRounds().filter((r) => r.players > 0 && r.date && r.course && r.time);
    if (!rounds.length) return;
    const totalPlayers = rounds.reduce((s, r) => s + r.players, 0);
    const meta = { ...(SEBooking.get("addOnMeta") || {}) };
    meta[id] = { playerCount: totalPlayers, roundCount: 1, unit: "player", golfRounds: rounds };
    SEBooking.set("addOnMeta", meta);
    const fresh = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
    if (!fresh.includes(id)) SEBooking.set("addOns", [...fresh, id]);
    if (card) setAddonCardSelected(card, true);
    close();
  });

  refresh();
}

// Extra media shown inside the "More details" pop-up so a guest gets the gist
// of the experience without leaving the booking flow. Image paths live in the
// site's /public/images tree (same source as the experience pages).
// Only the UTV pop-up keeps an in-modal gallery (the machine line-up). Every
// pop-up links out to its full experience page for the rest of the detail.
const ADDON_DETAILS_MEDIA = {
  utv: {
    gallery: {
      title: "Our machines",
      items: [
        { img: "/images/utv-adventure/utv-machine-3.jpg", name: "The Northstar · 6 Seater", note: "Enclosed and climate-controlled." },
        { img: "/images/utv-adventure/utv-machine-4.jpg", name: "The Expedition · 5 Seater", note: "Enclosed and climate-controlled." },
        { img: "/images/utv-adventure/utv-machine-2.jpg", name: "The General · 4 Seater", note: "Open-air, built for warm-weather riding." },
        { img: "/images/utv-adventure/utv-machine-1.jpg", name: "The Sportster · 2 Seater", note: "Sporty, open-air ride for two." },
      ],
    },
  },
};

// Each add-on links to its full experience page. Opens in a new tab so the
// guest keeps their place in the booking flow. Relative paths resolve on the
// site serving the booking.
const ADDON_LEARN_MORE = [
  { test: /utv|adventure/, url: "/utv-adventure", label: "See the full UTV adventure" },
  { test: /golf/, url: "/golf-packages", label: "See the full golf experience" },
  { test: /chef|dinner/, url: "/private-chef-experience", label: "See the full private chef experience" },
  { test: /grocer|stock/, url: "/grocery-stock", label: "See the full grocery service" },
  { test: /photo/, url: "/family-photography", label: "See the full photography experience" },
];

function getAddonDetailsMedia(idTitle) {
  if (/utv|adventure/.test(idTitle)) return ADDON_DETAILS_MEDIA.utv;
  return null;
}

function getAddonLearnMore(idTitle) {
  return ADDON_LEARN_MORE.find((m) => m.test.test(idTitle)) || null;
}

function buildAddonDetailsMediaHtml(media) {
  if (!media || !media.gallery) return "";
  const galleryItem = (it) => `
    <figure class="se-details-gallery-item">
      <img src="${escapeHtml(it.img)}" alt="${escapeHtml(it.name || "")}" loading="lazy">
      ${it.name ? `<figcaption><strong>${escapeHtml(it.name)}</strong>${it.note ? `<span>${escapeHtml(it.note)}</span>` : ""}</figcaption>` : ""}
    </figure>`;
  return `<div class="se-details-section-title">${escapeHtml(media.gallery.title)}</div>`
    + `<div class="se-details-gallery">${media.gallery.items.map(galleryItem).join("")}</div>`;
}

// "More details" info pop-up: a richer look at an add-on (photo, full write-up,
// plus the machine lineup or courses), with Add to Stay in the top-right that
// closes the pop-up and resumes the add-ons page.
function showAddonDetailsModal(addOn, card) {
  closeActiveAddonModal();
  const closeSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
  const soonIdTitle = (addOn.id || "") + " " + (addOn.title || "");
  const isChefSoon  = /chef/i.test(soonIdTitle);
  const isUtvSoon   = /utv|adventure/i.test(soonIdTitle);
  const comingSoon  = isChefSoon || isUtvSoon;
  const soonStamp   = "Coming Soon · 2027";
  const idTitle = ((addOn.id || "") + " " + (addOn.title || "")).toLowerCase();
  const image = getAddonImage(addOn.id, addOn.title);
  const selected = (Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : []).includes(addOn.id);

  // The sheet's chef details still name the previous chef partner; while the
  // chef dinner is Coming Soon, show neutral copy instead.
  const bodyText = isChefSoon
    ? "A five-course dinner served in the Coach House, built around fresh, locally sourced ingredients. No reservation, no driving, no dishes to wash. The Private Chef Experience launches in 2027."
    : (addOn.details && String(addOn.details).trim()) || String(addOn.description || "");
  const bodyHtml = bodyText.split(/\n+/).map((line) => {
    const t = line.trim();
    return t ? `<p>${formatReservationDetailsSheetTextHtml(t)}</p>` : "";
  }).join("");

  const extra = buildAddonDetailsMediaHtml(getAddonDetailsMedia(idTitle));

  const overlay = document.createElement("div");
  overlay.className = "se-addon-detail-overlay";
  const priceText = String(addOn.displayPrice || addOn.price || "").trim();
  const learn = getAddonLearnMore(idTitle);
  const learnHtml = learn ? `<a class="se-details-learn" href="${escapeHtml(learn.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(learn.label)}</a>` : "";
  overlay.innerHTML = `
    <div class="se-addon-detail-modal se-addon-details-modal se-addon-detail-modal--light" role="dialog" aria-modal="true">
      <div class="se-details-header">
        <button class="se-addon-detail-close" aria-label="Close" type="button">${closeSvg}</button>
      </div>
      ${image ? `<div class="se-details-media"><img src="${escapeHtml(image)}" alt="" loading="lazy"></div>` : ""}
      <h3 class="se-addon-detail-title se-details-title">${formatReservationDetailsSheetTextHtml(addOn.title)}</h3>
      ${(!comingSoon && priceText) ? `<div class="se-details-price">${escapeHtml(priceText)}</div>` : ""}
      <div class="se-details-body">${bodyHtml}${extra}</div>
      ${learnHtml}
      <div class="se-details-footer">
        ${comingSoon
          ? `<span class="se-details-soon">${soonStamp}</span>`
          : `<button class="se-details-add" type="button">${selected ? "✓ Added to Stay" : "Add to Stay"}</button>`}
      </div>
    </div>
  `;
  document.body.appendChild(overlay);
  lockAddonModalScroll();

  function close() { overlay.remove(); unlockAddonModalScroll(); document.removeEventListener("keydown", onKey); }
  function onKey(e) { if (e.key === "Escape") close(); }
  document.addEventListener("keydown", onKey);
  overlay.querySelector(".se-addon-detail-close").addEventListener("click", close);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  const addBtn = overlay.querySelector(".se-details-add");
  if (addBtn) {
    addBtn.addEventListener("click", () => {
      const current = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
      if (current.includes(addOn.id)) {
        // Already added: this button removes it (mirrors the card toggle).
        SEBooking.set("addOns", current.filter((x) => x !== addOn.id));
        if (card) setAddonCardSelected(card, false);
        close();
      } else {
        close();
        openAddOnSelection(addOn, card);
      }
    });
  }
}

function showAddonDetailModal({ question, linkText, linkHref, menuQuestion, menuQuestionHtml, menuOptions, menuPlaceholder, defaultMenu, addonTitle, addonIcon, defaultCount, maxCount, secondQuestion, secondDefaultCount, secondMaxCount, dateQuestion, defaultDate, timeQuestion, timeOptions, timePlaceholder, defaultTime, machineBuilder, defaultMachines, note, onConfirm }) {
  closeActiveAddonModal();

  const hasCount = !!question;
  const resolvedMax = maxCount || 18;
  const hasDefault = defaultCount != null;
  const hasSecondCount = !!secondQuestion;
  const secondResolvedMax = secondMaxCount || 6;
  const hasSecondDefault = secondDefaultCount != null;

  // Date field: options are limited to the days within the guest's stay
  // (check-in through check-out, inclusive) so a date outside the reservation
  // can't be picked.
  const stayDates = enumerateStayDates(SEBooking.get("checkIn"), SEBooking.get("checkOut"));
  const hasDateField = !!dateQuestion && stayDates.length > 0;
  const hasDateDefault = defaultDate != null && stayDates.some((d) => d.value === defaultDate);
  const dateOptionsHtml = hasDateField
    ? `<option value="" disabled${hasDateDefault ? "" : " selected"}>Select a date…</option>` +
      stayDates.map((d) => `<option value="${escapeHtml(d.value)}"${d.value === defaultDate ? " selected" : ""}>${escapeHtml(d.label)}</option>`).join("")
    : "";

  // Tee-time / time-window field.
  const hasTimeField = !!timeQuestion && Array.isArray(timeOptions) && timeOptions.length > 0;
  const timeOptionsHtml = hasTimeField
    ? `<option value="" disabled${defaultTime ? "" : " selected"}>${escapeHtml(timePlaceholder || "Select…")}</option>` +
      timeOptions.map((opt) => `<option value="${escapeHtml(opt)}"${opt === defaultTime ? " selected" : ""}>${escapeHtml(opt)}</option>`).join("")
    : "";

  const countPlaceholder = hasDefault ? "" : `<option value="" disabled selected>Select…</option>`;
  const countOptionsHtml = hasCount
    ? countPlaceholder + Array.from({ length: resolvedMax }, (_, i) => {
        const n = i + 1;
        return `<option value="${n}"${n === defaultCount ? " selected" : ""}>${n}</option>`;
      }).join("")
    : "";

  const secondPlaceholder = hasSecondDefault ? "" : `<option value="" disabled selected>Select…</option>`;
  const secondCountOptionsHtml = hasSecondCount
    ? secondPlaceholder + Array.from({ length: secondResolvedMax }, (_, i) => {
        const n = i + 1;
        return `<option value="${n}"${n === secondDefaultCount ? " selected" : ""}>${n}</option>`;
      }).join("")
    : "";

  const hasMenuOptions = Array.isArray(menuOptions) && menuOptions.length > 0;

  function buildMenuOptionsHtml(opts, selected) {
    if (!Array.isArray(opts) || !opts.length) return "";
    return `<option value="" disabled${selected ? "" : " selected"}>${escapeHtml(menuPlaceholder || "Select…")}</option>` +
      opts.map((opt) => `<option value="${escapeHtml(opt)}"${opt === selected ? " selected" : ""}>${escapeHtml(opt)}</option>`).join("");
  }
  const menuOptionsHtml = hasMenuOptions ? buildMenuOptionsHtml(menuOptions, defaultMenu) : "";

  // UTV: recommend a combo from the rider count.
  const initialMachines = (machineBuilder && defaultMachines && typeof defaultMachines === "object")
    ? defaultMachines
    : (machineBuilder ? recommendUtvMachines(defaultCount) : null);

  const confirmEnabled = (!hasCount || hasDefault)
    && (!hasMenuOptions || !!defaultMenu)
    && (!hasSecondCount || hasSecondDefault)
    && (!hasDateField || hasDateDefault)
    && (!hasTimeField || !!defaultTime)
    && (!machineBuilder || (utvComboSeats(initialMachines) >= (Number(defaultCount) || 0) && utvComboSeats(initialMachines) > 0));

  const overlay = document.createElement("div");
  overlay.className = "se-addon-detail-overlay";

  overlay.innerHTML = `
    <div class="se-addon-detail-modal${machineBuilder ? " se-addon-detail-modal--light" : ""}" role="dialog" aria-modal="true" aria-labelledby="se-addon-detail-title">
      <div class="se-addon-detail-header">
        <span class="se-addon-detail-header-spacer" aria-hidden="true"></span>
        <button class="se-addon-detail-close" aria-label="Close" type="button">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
        </button>
      </div>
      <div class="se-addon-detail-icon-wrap" aria-hidden="true">${addonIcon}</div>
      <h3 class="se-addon-detail-title" id="se-addon-detail-title">${formatReservationDetailsSheetTextHtml(addonTitle)}</h3>
      ${hasCount ? `
      <p class="se-addon-detail-question">${escapeHtml(question)}</p>
      <div class="se-addon-detail-field">
        <select class="se-addon-detail-select" aria-label="${escapeHtml(question)}">${countOptionsHtml}</select>
      </div>
      ` : ""}
      ${hasSecondCount ? `
      <p class="se-addon-detail-question">${escapeHtml(secondQuestion)}</p>
      <div class="se-addon-detail-field">
        <select class="se-addon-detail-select" data-addon-detail-second aria-label="${escapeHtml(secondQuestion)}">${secondCountOptionsHtml}</select>
      </div>
      ` : ""}
      ${hasDateField ? `
      <p class="se-addon-detail-question">${escapeHtml(dateQuestion)}</p>
      <div class="se-addon-detail-field">
        <select class="se-addon-detail-date-select" aria-label="${escapeHtml(dateQuestion)}">${dateOptionsHtml}</select>
      </div>
      ` : ""}
      ${hasTimeField ? `
      <p class="se-addon-detail-question">${escapeHtml(timeQuestion)}</p>
      <div class="se-addon-detail-field">
        <select class="se-addon-detail-time-select" aria-label="${escapeHtml(timeQuestion)}">${timeOptionsHtml}</select>
      </div>
      ` : ""}
      ${machineBuilder ? `
      <p class="se-addon-detail-question">Our recommended machines for your group's 3-day rental</p>
      <p class="se-utv-recommended"></p>
      <p class="se-addon-detail-dynamic-note se-utv-builder-summary"></p>
      <p class="se-addon-detail-question se-utv-requests-label">Any special requests? <span>(optional)</span></p>
      <textarea class="se-addon-detail-textarea se-utv-requests" rows="2" placeholder="Prefer different machines, or have a question? Tell us here and we'll do our best to accommodate."></textarea>
      ` : ""}
      ${hasMenuOptions ? `
      <div class="se-addon-detail-menu-section">
        <p class="se-addon-detail-question">${menuQuestionHtml || escapeHtml(menuQuestion)}</p>
        ${!menuQuestionHtml && linkText && linkHref ? `<a class="se-addon-detail-link" href="${escapeHtml(linkHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkText)}</a>` : ""}
      </div>
      <div class="se-addon-detail-field">
        <select class="se-addon-detail-menu-select" aria-label="${escapeHtml(menuQuestion)}">${menuOptionsHtml}</select>
      </div>
      ` : `
      ${linkText && linkHref ? `<a class="se-addon-detail-link" href="${escapeHtml(linkHref)}" target="_blank" rel="noopener noreferrer">${escapeHtml(linkText)}</a>` : ""}
      `}
      ${note ? `<p class="se-addon-detail-note"><em>${escapeHtml(note)}</em></p>` : ""}
      <button class="se-addon-detail-confirm" type="button"${confirmEnabled ? "" : " disabled"}>Add to Stay</button>
    </div>
  `;

  document.body.appendChild(overlay);
  lockAddonModalScroll();

  const confirmBtn = overlay.querySelector(".se-addon-detail-confirm");
  const countSelectEl = overlay.querySelector(".se-addon-detail-select:not([data-addon-detail-second])");
  const secondSelectEl = overlay.querySelector(".se-addon-detail-select[data-addon-detail-second]");
  const menuSelectEl = overlay.querySelector(".se-addon-detail-menu-select");
  const dateSelectEl = overlay.querySelector(".se-addon-detail-date-select");
  const timeSelectEl = overlay.querySelector(".se-addon-detail-time-select");
  const builderSummaryEl = overlay.querySelector(".se-utv-builder-summary");
  const recommendedEl = overlay.querySelector(".se-utv-recommended");

  // No manual customization at booking: the recommended combo for the current
  // rider count is what the guest prepays for.
  function readUtvCounts() {
    return recommendUtvMachines(countSelectEl ? countSelectEl.value : null);
  }
  const requestsEl = overlay.querySelector(".se-utv-requests");

  function formatUtvRecommended(counts) {
    return UTV_MACHINES
      .filter((m) => (Number(counts[m.key]) || 0) > 0)
      .map((m) => `<span class="se-utv-rec-row"><span class="se-utv-rec-qty">Qty: ${Number(counts[m.key])}</span> ${escapeHtml(m.label)}</span>`)
      .join("");
  }

  function refreshUtvBuilder() {
    if (!machineBuilder) return;
    const riders = Number(countSelectEl?.value) || 0;
    const counts = readUtvCounts();
    const seats = utvComboSeats(counts);
    const price = utvComboPrice(counts);
    const machineTotal = Object.values(counts).reduce((a, b) => a + b, 0);
    if (recommendedEl) recommendedEl.innerHTML = machineTotal > 0 ? formatUtvRecommended(counts) : "Select at least one machine";
    if (builderSummaryEl) {
      const perDay = Math.round(price / 3);
      if (machineTotal === 0) builderSummaryEl.textContent = "Select at least one machine.";
      else if (seats < riders) builderSummaryEl.textContent = `Seats ${seats} for ${riders} riders. Add ${riders - seats} more seat${riders - seats === 1 ? "" : "s"}.`;
      else builderSummaryEl.textContent = `Seats ${seats} for ${riders} riders · $${perDay.toLocaleString()}/day`;
    }
  }

  function updateConfirmState() {
    const countOk = !countSelectEl || countSelectEl.value !== "";
    const secondOk = !secondSelectEl || secondSelectEl.value !== "";
    const menuOk = !menuSelectEl || menuSelectEl.value !== "";
    const dateOk = !dateSelectEl || dateSelectEl.value !== "";
    const timeOk = !timeSelectEl || timeSelectEl.value !== "";
    let machineOk = true;
    if (machineBuilder) {
      const counts = readUtvCounts();
      const riders = Number(countSelectEl?.value) || 0;
      machineOk = utvComboSeats(counts) >= riders && Object.values(counts).some((v) => v > 0);
    }
    confirmBtn.disabled = !(countOk && secondOk && menuOk && dateOk && timeOk && machineOk);
  }

  if (countSelectEl) countSelectEl.addEventListener("change", updateConfirmState);
  if (secondSelectEl) secondSelectEl.addEventListener("change", updateConfirmState);
  if (menuSelectEl) menuSelectEl.addEventListener("change", updateConfirmState);
  if (dateSelectEl) dateSelectEl.addEventListener("change", updateConfirmState);
  if (timeSelectEl) timeSelectEl.addEventListener("change", updateConfirmState);

  // UTV: re-show the recommended combo whenever the rider count changes.
  if (machineBuilder) {
    if (countSelectEl) {
      countSelectEl.addEventListener("change", () => { refreshUtvBuilder(); updateConfirmState(); });
    }
    refreshUtvBuilder();
  }

  function close() {
    overlay.remove();
    unlockAddonModalScroll();
    document.removeEventListener("keydown", onKeyDown);
  }

  function onKeyDown(e) {
    if (e.key === "Escape") close();
  }

  document.addEventListener("keydown", onKeyDown);
  overlay.querySelector(".se-addon-detail-close").addEventListener("click", close);
  overlay.addEventListener("click", (e) => { if (e.target === overlay) close(); });
  confirmBtn.addEventListener("click", () => {
    const count = countSelectEl ? Number(countSelectEl.value) : null;
    const secondCount = secondSelectEl ? Number(secondSelectEl.value) : null;
    const menuSelection = menuSelectEl ? menuSelectEl.value || null : null;
    const dateSelection = dateSelectEl ? dateSelectEl.value || null : null;
    const timeSelection = timeSelectEl ? timeSelectEl.value || null : null;
    const machines = machineBuilder ? readUtvCounts() : null;
    const specialRequests = requestsEl ? requestsEl.value.trim() : "";
    close();
    onConfirm({ count, menuSelection, secondCount, dateSelection, timeSelection, machines, specialRequests });
  });

  setTimeout(() => (countSelectEl || menuSelectEl || dateSelectEl || timeSelectEl)?.focus(), 50);
}

// Days within the guest's stay (check-in through check-out, inclusive),
// formatted for the golf date picker so a date outside the reservation
// can't be selected.
function enumerateStayDates(checkIn, checkOut) {
  if (!checkIn || !checkOut) return [];
  const [sy, sm, sd] = String(checkIn).split("-").map(Number);
  const [ey, em, ed] = String(checkOut).split("-").map(Number);
  if (!sy || !ey) return [];

  const cur = new Date(sy, sm - 1, sd);
  const end = new Date(ey, em - 1, ed);
  if (Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime()) || cur > end) return [];

  const out = [];
  let guard = 0;
  while (cur <= end && guard < 60) {
    const y = cur.getFullYear();
    const m = String(cur.getMonth() + 1).padStart(2, "0");
    const d = String(cur.getDate()).padStart(2, "0");
    const weekday = cur.toLocaleDateString("en-US", { weekday: "long" });
    const month = cur.toLocaleDateString("en-US", { month: "long" });
    const day = cur.getDate();
    out.push({ value: `${y}-${m}-${d}`, label: `${weekday}, ${month} ${day}${ordinalSuffix(day)}` });
    cur.setDate(cur.getDate() + 1);
    guard += 1;
  }
  return out;
}

function ordinalSuffix(n) {
  const v = n % 100;
  if (v >= 11 && v <= 13) return "th";
  switch (n % 10) {
    case 1: return "st";
    case 2: return "nd";
    case 3: return "rd";
    default: return "th";
  }
}

function getAddonIcon(id, title) {
  if (ADDON_ICONS[id]) return ADDON_ICONS[id];

  // Fallback: match against title keywords when API id doesn't match
  const t = String(title || "").toLowerCase();
  if (t.includes("photo"))                          return ADDON_ICONS["photography"];
  if (t.includes("chef") || t.includes("dinner"))  return ADDON_ICONS["chef-dinner"];
  if (t.includes("utv")  || t.includes("adventure")) return ADDON_ICONS["utv-adventure"];
  if (t.includes("fish"))                           return ADDON_ICONS["fishing"];
  if (t.includes("golf"))                           return ADDON_ICONS["golf"];
  if (t.includes("grocer"))                         return ADDON_ICONS["grocery-delivery"];
  if (t.includes("concierge"))                      return ADDON_ICONS["concierge"];
  if (t.includes("early") || t.includes("check-in") || t.includes("checkin")) return ADDON_ICONS["early-checkin"];
  if (t.includes("late")  || t.includes("check-out") || t.includes("checkout")) return ADDON_ICONS["late-checkout"];

  return ADDON_ICON_DEFAULT;
}

// Photo on each add-on row. Returns null for items shown without a photo
// (early check-in / late check-out get the slim, centered treatment).
const ADDON_IMAGE_BASE = "/images/add-ons/";
function getAddonImage(id, title) {
  const t = (String(id || "") + " " + String(title || "")).toLowerCase();
  if (/photo/.test(t))            return ADDON_IMAGE_BASE + "photography.jpg";
  if (/chef|dinner/.test(t))      return ADDON_IMAGE_BASE + "chef.jpg";
  if (/utv|adventure/.test(t))    return ADDON_IMAGE_BASE + "utv.jpg";
  if (/golf/.test(t))             return ADDON_IMAGE_BASE + "golf.jpg";
  if (/grocer/.test(t))           return ADDON_IMAGE_BASE + "grocery.jpg";
  return null;
}

// Fixed display order: available add-ons first (grocery, golf, photography,
// early check-in, late checkout), any other extras next, and the coming-soon
// cards (private chef, UTV) at the very bottom.
function addonSortRank(addOn) {
  const t = (String(addOn.id || "") + " " + String(addOn.title || "")).toLowerCase();
  if (/grocer/.test(t))        return 1;
  if (/golf/.test(t))          return 2;
  if (/photo/.test(t))         return 3;
  if (/early|check-?in/.test(t))  return 4;
  if (/late|check-?out/.test(t))  return 5;
  if (/chef|dinner/.test(t))   return 96;
  if (/utv|adventure/.test(t)) return 97;
  return 50;
}

// ── Winter stays ─────────────────────────────────────────────────────────────
// The add-on catalog comes from the WEBSITE CONTENT sheet and has no season
// column, so winter differences live here: golf is hidden (courses are
// closed) and the check-in / check-out cards get winter copy in place of the
// dock-and-water lines the sheet carries for summer.
function isWinterStayForAddOns() {
  const checkIn = SEBooking.get("checkIn");
  const season = checkIn
    ? SEBooking.getSeasonForDate(checkIn)
    : SEBooking.getBookingContext().season;
  return season === "winter";
}

function isWinterHiddenAddOn(addOn) {
  return /golf/i.test(String(addOn?.id || "") + " " + String(addOn?.title || ""));
}

const WINTER_ADDON_DESCRIPTIONS = [
  { test: /early[\s_-]*check/i, text: "Get settled in by lunch and out on the ice by afternoon. Check in as early as 11 AM." },
  { test: /late[\s_-]*check/i,  text: "One more slow morning by the fire. Stay until 3 PM." }
];

function getWinterAddOnDescription(addOn) {
  const idTitle = String(addOn?.id || "") + " " + String(addOn?.title || "");
  const hit = WINTER_ADDON_DESCRIPTIONS.find((entry) => entry.test.test(idTitle));
  return hit ? hit.text : "";
}

// A golf pick carried over from an earlier summer session must not ride along
// into a winter booking where the card is no longer shown.
function dropWinterHiddenAddOns(addOns) {
  if (!isWinterStayForAddOns()) return;
  const hiddenIds = (Array.isArray(addOns) ? addOns : []).filter(isWinterHiddenAddOn).map((addOn) => addOn.id);
  if (!hiddenIds.length) return;
  const selected = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
  const kept = selected.filter((id) => !hiddenIds.includes(id));
  if (kept.length !== selected.length) SEBooking.set("addOns", kept);
}

function sortAddonsForDisplay(addOns) {
  return addOns
    .map((addOn, index) => ({ addOn, index, rank: addonSortRank(addOn) }))
    .sort((a, b) => (a.rank - b.rank) || (a.index - b.index))
    .map((entry) => entry.addOn);
}

// Pull the first dollar figure out of a catalog price string ("$500",
// "Starting at $1,200 / machine", etc.). Returns a positive number or null.
function parseFirstPriceNumber(str) {
  const match = /\$\s?([\d,]+(?:\.\d+)?)/.exec(String(str || ""));
  if (!match) return null;
  const n = Number(match[1].replace(/,/g, ""));
  return Number.isFinite(n) && n > 0 ? n : null;
}

// "Adds about $X per night to your stay" framing. For the photo experiences we
// spread the starting price across the nights of the stay; for the slim
// check-in / check-out rows we show the flat add instead (per-night reads odd
// for a one-time fee). NOTE: this is an estimate off the catalog starting
// price, not the final per-unit charge — wired to be replaced once pricing lands.
// Comped add-on (collab promo): the regular cost crossed out, then the word
// the guest actually cares about. Falls back to striking the whole per-night
// line when no clean dollar figure can be parsed from the sheet.
function buildCompedAddonPriceLine(addOn, perNight, label = "Complimentary") {
  const word = escapeHtml(label || "Complimentary");
  const base = parseFirstPriceNumber(addOn.displayPrice) || parseFirstPriceNumber(addOn.price);
  if (base != null) return `<s>$${base.toLocaleString()}</s> ${word}`;
  if (perNight) return `<s>${escapeHtml(perNight)}</s> ${word}`;
  return word;
}

function buildAddonPerNightLine(addOn, nights, hasImage) {
  const idTitle = (String(addOn.id || "") + " " + String(addOn.title || "")).toLowerCase();
  // Fall back to the raw catalog Price column when the sheet's Display Price
  // label has no dollar sign (e.g. photography ships as "500/session"), so the
  // per-night line still renders instead of silently disappearing.
  const base = parseFirstPriceNumber(addOn.displayPrice) || parseFirstPriceNumber(addOn.price);
  const groupSize = (Number(SEBooking.get("adults")) || 0) + (Number(SEBooking.get("children")) || 0);

  // Golf: priced per player. Default to the group size (max foursome), 1 round.
  if (/golf/.test(idTitle)) {
    if (base == null || !nights || nights <= 0) return null;
    const players = Math.max(1, Math.min(4, groupSize || 1));
    const total = base * players;
    const per = Math.max(1, Math.round(total / nights));
    return `Starting at $${base.toLocaleString()} per player for ${players} player${players === 1 ? "" : "s"}. Adds about $${per.toLocaleString()} per night to your stay`;
  }

  // UTV: estimate from the recommended machine combo for the group size, shown
  // per day across the 3-day weekend rental.
  if (/utv/.test(idTitle)) {
    const riders = Math.max(1, groupSize || 1);
    const total = utvComboPrice(recommendUtvMachines(riders));
    if (!total) return null;
    const perDay = Math.max(1, Math.round(total / 3));
    return `Starting at $${perDay.toLocaleString()} per day for your group of ${riders} rider${riders === 1 ? "" : "s"}`;
  }

  // Slim check-in / check-out rows (no image): a one-time flat fee.
  if (!hasImage) {
    if (base == null) return null;
    return `Adds $${base.toLocaleString()} to your stay`;
  }

  // Flat single-price experiences (grocery, photography): per-night, rounded up,
  // no cents (we know the exact amount, so no "about").
  if (base == null || !nights || nights <= 0) return null;
  return `Adds $${Math.ceil(base / nights).toLocaleString()} per night to your stay`;
}

// Single source of truth for a card's selected look (border/background via the
// class, the aria state, and the "Add to Stay" → "Added to Stay" pill label).
function setAddonCardSelected(card, selected) {
  if (!card) return;
  card.classList.toggle("se-addon-card--selected", selected);
  card.setAttribute("aria-pressed", selected ? "true" : "false");
  const label = card.querySelector(".se-addon-add-label");
  if (label) label.textContent = selected ? "Added to Stay" : "Add to Stay";
}

function isZeroPrice(displayPrice) {
  const p = String(displayPrice || "").trim();
  return p === "$0" || p === "0" || p === "$0.00";
}

function getAddonBadge(addOn) {
  // Photography is no longer complimentary — suppress the badge so it is not
  // shown as free or auto-selected. Its price will come from the pricing Sheet.
  if (/photo/i.test(String(addOn.id || "") + " " + String(addOn.title || ""))) return null;
  if (addOn.badge) return addOn.badge;
  if (String(addOn.displayPrice || "").toLowerCase().includes("on the house")) return "Complimentary";
  if (isZeroPrice(addOn.displayPrice)) return "Complimentary";
  return null;
}

async function fetchSignatureAddOns(apiBase) {
  const resp = await fetch(`${apiBase}/public/signature-add-ons`, { method: "GET" });
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok) {
    const message = data?.message || data?.error || `HTTP ${resp.status}`;
    throw new Error(message);
  }

  return Array.isArray(data?.addOns) ? data.addOns : [];
}

async function fetchAllInclusivePreview(apiBase) {
  const resp = await fetch(`${apiBase}/public/ai-week-preview`, { method: "GET" });
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok) {
    const message = data?.message || data?.error || `HTTP ${resp.status}`;
    throw new Error(message);
  }

  return Array.isArray(data?.weekPreview) ? data.weekPreview : [];
}

function getNightCount(checkIn, checkOut) {
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  const diff = end.getTime() - start.getTime();
  if (!Number.isFinite(diff) || diff <= 0) return null;

  const nights = Math.round(diff / 86400000);
  return nights > 0 ? nights : null;
}

function findPreviewRowForNightCount(rows, nightCount) {
  if (!Array.isArray(rows) || !nightCount) return null;

  return rows.find((row) => Number(row?.of_nights) === nightCount) || null;
}

function getPreviewDays(row, nightCount, checkIn) {
  const days = [];

  for (let dayIndex = 1; dayIndex <= nightCount + 1; dayIndex += 1) {
    const rawText = String(row?.[`day_${dayIndex}`] || "").trim();
    days.push({
      dateLabel: getDayDate(checkIn, dayIndex),
      slots: parseTimeSlots(rawText)
    });
  }

  return days;
}

function getDayDate(checkIn, dayIndex) {
  if (!checkIn) return `Day ${dayIndex}`;
  const [y, m, d] = checkIn.split("-").map(Number);
  const date = new Date(y, m - 1, d + (dayIndex - 1));
  return date.toLocaleDateString("en-US", {
    weekday: "long",
    month: "short",
    day: "numeric"
  });
}

const TIME_SLOT_PREFIX_RE = /^(Check-?In\s*\([^)]+\)|Check-?Out\s*\([^)]+\)|Morning\s*[\/&]\s*Afternoon|Morning\s*[\/&]\s*Night|Afternoon\s*[\/&]\s*Night|All\s*Day|Morning|Afternoon|Night)\s*[-–]\s*(.+)$/i;

function parseTimeSlots(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return [{ slot: "unslotted", label: "", text: "" }];

  const lines = text.split(/\n/).map(s => s.trim()).filter(Boolean);

  return lines.map(line => {
    const match = TIME_SLOT_PREFIX_RE.exec(line);
    if (!match) return { slot: "unslotted", label: "", text: line };

    const raw = match[1].toLowerCase().replace(/\s+/g, " ");
    const activity = match[2].trim();
    let slot, label;

    if (/check.?in/i.test(raw)) {
      slot = "checkin";
      const timeMatch = /\(([^)]+)\)/.exec(match[1]);
      label = "Check-In" + (timeMatch ? ` · ${timeMatch[1]}` : "");
    } else if (/check.?out/i.test(raw)) {
      slot = "checkout";
      const timeMatch = /\(([^)]+)\)/.exec(match[1]);
      label = "Check-Out" + (timeMatch ? ` · ${timeMatch[1]}` : "");
    } else if (/morning.*afternoon/.test(raw))    { slot = "morning-afternoon"; label = "Morning & Afternoon"; }
    else if (/morning.*night/.test(raw))   { slot = "morning-night";     label = "Day & Evening"; }
    else if (/afternoon.*night/.test(raw)) { slot = "afternoon-night";   label = "Afternoon & Evening"; }
    else if (/all.?day/.test(raw))         { slot = "all-day";           label = "All Day"; }
    else if (/morning/.test(raw))          { slot = "morning";           label = "Morning"; }
    else if (/afternoon/.test(raw))        { slot = "afternoon";         label = "Afternoon"; }
    else                                   { slot = "night";             label = "Evening"; }

    return { slot, label, text: activity };
  });
}

const SLOT_ICONS = {
  morning:            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  afternoon:          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v2"/><path d="m4.93 4.93 1.41 1.41"/><path d="M20 12h2"/><path d="m19.07 4.93-1.41 1.41"/><path d="M15.947 12.65a4 4 0 0 0-5.925-4.128"/><path d="M13 22H7a5 5 0 1 1 4.9-6H13a3 3 0 0 1 0 6z"/></svg>`,
  night:              `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  "morning-afternoon":`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  "morning-night":    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  "afternoon-night":  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`,
  "all-day":          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4"/><line x1="12" y1="2" x2="12" y2="4"/><line x1="12" y1="20" x2="12" y2="22"/><line x1="4.22" y1="4.22" x2="5.64" y2="5.64"/><line x1="18.36" y1="18.36" x2="19.78" y2="19.78"/><line x1="2" y1="12" x2="4" y2="12"/><line x1="20" y1="12" x2="22" y2="12"/><line x1="4.22" y1="19.78" x2="5.64" y2="18.36"/><line x1="18.36" y1="5.64" x2="19.78" y2="4.22"/></svg>`,
  unslotted:          `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
  checkin:            `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
  checkout:           `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M3 9l9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><polyline points="9 22 9 12 15 12 15 22"/></svg>`,
};

function getSlotIcon(slot) {
  return SLOT_ICONS[slot] || SLOT_ICONS.unslotted;
}

function syncSelectedAddOns(addOns) {
  const validIds = new Set(addOns.map((addOn) => addOn.id));
  const stored = SEBooking.get("addOns");
  const isFirstVisit = !Array.isArray(stored);
  const current = isFirstVisit ? [] : stored;
  const next = current.filter((id) => validIds.has(id));

  if (isFirstVisit) {
    const activePromo = SEBooking.getActivePromo();
    for (const addOn of addOns) {
      if ((getAddonBadge(addOn) || promoCompsAddOn(activePromo, addOn)) && !next.includes(addOn.id)) {
        next.push(addOn.id);
      }
    }
  }

  if (isFirstVisit || next.length !== current.length) {
    SEBooking.set("addOns", next);
  }
}

function openShareWindow(previewDays, checkIn, nightCount) {
  const checkOut = SEBooking.get("checkOut");
  const adults   = Number(SEBooking.get("adults") || 0);
  const children = Number(SEBooking.get("children") || 0);
  const guestCount = adults + children || Number(SEBooking.get("guests") || 0);
  const context = SEBooking.getBookingContext();
  const stayLabel = SEBooking.getGuestStayLabel(context);
  const stayLabelName = SEBooking.isDirectSeason(context.season) ? "Season" : "Package";
  const stayLabelValue = SEBooking.isDirectSeason(context.season)
    ? SEBooking.getSeasonLabel(context.season)
    : stayLabel.replace(/\s+Package$/, "");

  const formatDate = (dateStr) => {
    if (!dateStr) return "—";
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", {
      weekday: "long", month: "long", day: "numeric", year: "numeric"
    });
  };

  const calCols = previewDays.length;

  const dayCellsHtml = previewDays.map((day) => {
    const parts = day.dateLabel.split(", ");
    const dow  = (parts[0] || "").toUpperCase();
    const date = parts[1] || day.dateLabel;
    const slotsHtml = day.slots.filter((s) => s.text).map((slot) => {
      const iconSvg = getSlotIcon(slot.slot);
      const labelHtml = slot.label
        ? `<span class="sp-slot-label">${formatReservationDetailsSheetTextHtml(slot.label)}</span>`
        : "";
      return `
        <div class="sp-slot">
          <div class="sp-slot-hd">
            <span class="sp-slot-icon">${iconSvg}</span>
            ${labelHtml}
          </div>
          <p class="sp-slot-text">${formatReservationDetailsSheetTextHtml(slot.text)}</p>
        </div>`;
    }).join("");

    return `
      <div class="sp-cell">
        <div class="sp-cell-hd">
          <span class="sp-dow">${escapeHtml(dow)}</span>
          <span class="sp-date">${escapeHtml(date)}</span>
        </div>
        <div class="sp-slots">${slotsHtml}</div>
      </div>`;
  }).join("");

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>YourSuggestedItinerary-NickLakeLodge</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Poppins:wght@300;400;600;700&family=Inter:wght@300;400;600&display=swap">
  <style>
    *,*::before,*::after{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Inter',sans-serif;font-weight:300;color:#1E271D;background:#fff;padding:2.5rem 2rem 3rem;margin:0}
    .sp-page{width:min(100%,1100px);margin:0 auto}
    header{text-align:center;margin-bottom:2rem;padding-bottom:1.5rem;border-bottom:1px solid #e2d9c8}
    .sp-estate-name{font-family:'Poppins',sans-serif;font-size:1.1rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:#1E271D}
    .sp-estate-sub{font-size:.75rem;letter-spacing:.07em;text-transform:uppercase;color:#B59A5C;margin-top:.3rem}
    .sp-details{display:flex;justify-content:center;flex-wrap:wrap;column-gap:2.5rem;row-gap:.55rem;margin-bottom:2rem;padding:1.25rem 2.5rem;background:#f5f2ec;border-radius:10px;border:1px solid #e2d9c8}
    .sp-detail{text-align:center}
    .sp-detail-label{font-size:.62rem;font-weight:700;letter-spacing:.09em;text-transform:uppercase;color:#B59A5C;display:block;margin-bottom:.08rem}
    .sp-detail-value{font-size:.85rem;font-weight:600;color:#1E271D}
    .sp-section-title{font-family:'Poppins',sans-serif;font-size:.7rem;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:#B59A5C;text-align:center;margin-bottom:1rem}
    .sp-cal{display:grid;grid-template-columns:repeat(${calCols},1fr);gap:1px;background:#bdb09a;border:1px solid #bdb09a;border-radius:10px;overflow:hidden}
    .sp-cell{background:#fff;display:flex;flex-direction:column;min-width:0}
    .sp-cell-hd{padding:.45rem .55rem .35rem;background:#f5f2ec;border-bottom:1px solid #e2d9c8}
    .sp-dow{display:block;font-size:.55rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#8a7e6a;line-height:1;margin-bottom:.15rem}
    .sp-date{display:block;font-size:.75rem;font-weight:600;color:#1E271D;line-height:1}
    .sp-slots{padding:.4rem .45rem;display:flex;flex-direction:column;gap:.25rem;flex:1}
    .sp-slot{padding:.28rem .35rem;border-radius:4px;background:#f0ece4}
    .sp-slot-hd{display:flex;align-items:center;gap:.22rem;margin-bottom:.14rem}
    .sp-slot-icon{width:10px;height:10px;flex-shrink:0;color:#B59A5C}
    .sp-slot-icon svg{width:100%;height:100%;display:block}
    .sp-slot-label{font-size:.52rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;color:#B59A5C;line-height:1}
    .sp-slot-text{font-size:.7rem;line-height:1.4;color:#1E271D;margin:0}
    footer{margin-top:2rem;padding-top:1.5rem;border-top:1px solid #c8d8c6;text-align:center}
    .sp-footer-brand{display:flex;align-items:center;justify-content:center;gap:.85rem;margin-bottom:1rem}
    .sp-footer-logo{width:30px;height:auto;flex-shrink:0;opacity:.75}
    .sp-footer-tagline{font-size:.7rem;color:#4a5a49;line-height:1.55;max-width:360px;text-align:left}
    .sp-footer-actions{display:flex;align-items:center;justify-content:center;gap:.65rem;flex-wrap:wrap;margin-bottom:1rem}
    .sp-social-link{display:inline-flex;align-items:center;gap:.28rem;text-decoration:none;color:#3a3a3a;font-size:.7rem;font-weight:600}
    .sp-social-link svg{width:14px;height:14px;flex-shrink:0}
    .sp-footer-pipe{color:#d5c9ae;font-size:.9rem;line-height:1}
    .sp-reviews-btn{display:inline-flex;align-items:center;gap:.3rem;text-decoration:none;padding:.28rem .7rem;border:1px solid #B59A5C;border-radius:5px;color:#B59A5C;font-size:.65rem;font-weight:700;letter-spacing:.06em;text-transform:uppercase;font-family:'Poppins',sans-serif}
    .sp-footer-contact{display:flex;align-items:center;justify-content:center;gap:.55rem;flex-wrap:wrap;margin-bottom:.85rem}
    .sp-contact-link{font-size:.68rem;color:#6a7a69;text-decoration:none}
    .sp-contact-sep{color:#d5c9ae;font-size:.85rem;line-height:1}
    .sp-footer-note{font-size:.66rem;color:#9aaa99;font-style:italic;line-height:1.5}
    @media (min-width:701px){
      .sp-cell-hd{
        padding:.45rem .5rem .38rem;
        text-align:center;
      }
      .sp-dow{
        font-size:.62rem;
        font-weight:700;
        letter-spacing:.07em;
        color:#1E271D;
        margin-bottom:.18rem;
      }
      .sp-date{
        font-size:.55rem;
        font-weight:600;
        letter-spacing:.07em;
        text-transform:uppercase;
        color:#8a7e6a;
      }
    }
    @media (max-width:700px){
      body{padding:1.25rem 1rem 2rem}
      header{margin-bottom:1.25rem;padding-bottom:1.15rem}
      .sp-estate-name{font-size:1rem;letter-spacing:.1em}
      .sp-estate-sub{font-size:.68rem;line-height:1.45}
      .sp-details{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:.9rem .45rem;padding:1rem .65rem;margin-bottom:1.5rem}
      .sp-detail{grid-column:span 2;min-width:0}
      .sp-detail:nth-child(4):nth-last-child(2){grid-column:2 / span 2}
      .sp-detail:nth-child(5):last-child{grid-column:4 / span 2}
      .sp-detail-label{font-size:.56rem;letter-spacing:.06em;margin-bottom:.01rem}
      .sp-detail-value{font-size:clamp(.52rem,2.45vw,.68rem);line-height:.9;white-space:normal;overflow-wrap:normal;word-break:normal}
      .sp-section-title{margin-bottom:.85rem}
      .sp-cal{display:flex;flex-direction:column;align-items:center;gap:.75rem;background:transparent;border:0;border-radius:0;overflow:visible}
      .sp-cell{width:92%;max-width:34rem;border:1px solid #d5c9ae;border-radius:8px;overflow:hidden;background:#fff}
      .sp-cell-hd{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;padding:.7rem .85rem}
      .sp-dow{font-size:.62rem;margin-bottom:0}
      .sp-date{font-size:.76rem;font-weight:700;letter-spacing:.03em}
      .sp-slots{padding:.75rem;gap:.55rem}
      .sp-slot{padding:.7rem .75rem;border-radius:7px}
      .sp-slot-hd{gap:.35rem;margin-bottom:.28rem}
      .sp-slot-icon{width:13px;height:13px}
      .sp-slot-label{font-size:.56rem;letter-spacing:.05em}
      .sp-slot-text{font-size:.86rem;line-height:1.45}
      footer{margin-top:1.5rem;padding-top:1.25rem}
      .sp-footer-brand{align-items:flex-start}
      .sp-footer-tagline{text-align:left}
      .sp-footer-actions{gap:.8rem}
      .sp-footer-pipe{display:none}
    }
    @media print{
      body{padding:.55in .55in .55in .55in}
      .sp-page{width:100%;max-width:640px;margin:0 auto}
      header{margin-bottom:1rem;padding-bottom:.85rem}
      .sp-estate-name{font-size:1.05rem;letter-spacing:.12em}
      .sp-estate-sub{font-size:.7rem;margin-top:.28rem}
      .sp-details{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:center;column-gap:1.5rem;row-gap:.45rem;padding:.85rem 1rem;margin-bottom:1.05rem}
      .sp-detail{text-align:center;flex:0 1 auto;min-width:0}
      .sp-detail-label{font-size:.6rem;letter-spacing:.08em;margin-bottom:.08rem}
      .sp-detail-value{font-size:.78rem;line-height:1.2;white-space:nowrap}
      .sp-section-title{margin-bottom:.85rem}
      .sp-cal{display:block;grid-template-columns:none;gap:0;background:transparent;border:0;border-radius:0;overflow:visible}
      .sp-cell{display:block;width:92%;max-width:520px;margin:0 auto .65rem;border:1px solid #d5c9ae;border-radius:8px;overflow:hidden;background:#fff;break-inside:avoid;page-break-inside:avoid;-webkit-column-break-inside:avoid}
      .sp-cell:last-child{margin-bottom:0}
      .sp-cell-hd{display:flex;align-items:baseline;justify-content:space-between;gap:1rem;padding:.6rem .85rem;background:#f5f2ec;border-bottom:1px solid #e2d9c8;text-align:left}
      .sp-dow{display:block;font-size:.62rem;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#1E271D;line-height:1;margin-bottom:0}
      .sp-date{display:block;font-size:.76rem;font-weight:700;letter-spacing:.03em;color:#1E271D;line-height:1;text-transform:none}
      .sp-slots{padding:.65rem .8rem;gap:.5rem;flex:none}
      .sp-slot{padding:.55rem .7rem;border-radius:6px;break-inside:avoid;page-break-inside:avoid;-webkit-column-break-inside:avoid}
      .sp-slot-hd{gap:.32rem;margin-bottom:.22rem}
      .sp-slot-icon{width:12px;height:12px}
      .sp-slot-label{font-size:.55rem;letter-spacing:.05em;line-height:1}
      .sp-slot-text{font-size:.78rem;line-height:1.45}
      footer{margin-top:1.25rem;padding-top:1rem}
      .sp-footer-actions{margin-bottom:.8rem}
      .sp-footer-contact{margin-bottom:.7rem}
    }
  </style>
</head>
<body>
  <div class="sp-page" id="sp-print-page">
  <header>
    <div class="sp-estate-name">Schliesmann Estates</div>
    <div class="sp-estate-sub">Nick Lake Lodge &middot; Birchwood, WI &middot; Est. 1927</div>
  </header>

  <div class="sp-details">
    <div class="sp-detail">
      <span class="sp-detail-label">${escapeHtml(stayLabelName)}</span>
      <span class="sp-detail-value">${escapeHtml(stayLabelValue || stayLabel)}</span>
    </div>
    <div class="sp-detail">
      <span class="sp-detail-label">Check-In</span>
      <span class="sp-detail-value">${escapeHtml(formatDate(checkIn))}</span>
    </div>
    <div class="sp-detail">
      <span class="sp-detail-label">Check-Out</span>
      <span class="sp-detail-value">${escapeHtml(formatDate(checkOut))}</span>
    </div>
    <div class="sp-detail">
      <span class="sp-detail-label">Nights</span>
      <span class="sp-detail-value">${escapeHtml(String(nightCount))}</span>
    </div>
    ${guestCount ? `<div class="sp-detail">
      <span class="sp-detail-label">Guests</span>
      <span class="sp-detail-value">${escapeHtml(String(guestCount))}</span>
    </div>` : ""}
  </div>

  <p class="sp-section-title">Your Suggested Itinerary</p>
  <div class="sp-cal">${dayCellsHtml}</div>

  <footer>
    <div class="sp-footer-brand">
      <svg class="sp-footer-logo" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 497.88 945.78"><rect x="214.16" y="320.17" width="68.84" height="129.21"/><polygon points="119.65 449.39 197.15 449.34 197.11 320.38 119.65 449.39"/><polygon points="205.1 284.21 292.06 284.18 248.6 187.45 205.1 284.21"/><polygon points="300.04 449.38 377.55 449.38 300.12 320.51 300.04 449.38"/><path d="M424.77,73.11C377.63,25.96,315.18,0,248.94,0S120.26,25.96,73.11,73.11C25.96,120.26,0,182.7,0,248.94v447.89c0,66.24,25.96,128.68,73.11,175.83,47.15,47.15,109.59,73.11,175.83,73.11s128.68-25.96,175.83-73.11c47.15-47.15,73.11-109.59,73.11-175.83V248.94c0-66.24-25.97-128.68-73.11-175.83ZM242.67,740.3c-6.44,10.62-15.82,19.15-28.14,25.59-12.32,6.44-26.84,9.66-43.57,9.66-15.82,0-30.06-2.77-42.71-8.31-12.66-5.54-22.6-13.39-29.84-23.56-7.24-10.17-10.84-22.03-10.84-35.6h41.36c.9,10.17,4.92,18.54,12.03,25.09,7.12,6.56,17.12,9.83,30,9.83s23.73-3.22,31.19-9.66c7.46-6.44,11.19-14.75,11.19-24.92,0-7.91-2.32-14.35-6.95-19.32-4.63-4.97-10.4-8.82-17.29-11.53-6.9-2.71-16.44-5.65-28.65-8.82-15.37-4.07-27.86-8.19-37.46-12.37-9.61-4.18-17.8-10.68-24.58-19.49-6.78-8.82-10.17-20.56-10.17-35.26,0-13.56,3.39-25.43,10.17-35.59,6.78-10.17,16.27-17.97,28.48-23.39,12.2-5.42,26.33-8.14,42.38-8.14,22.82,0,41.53,5.71,56.11,17.12,14.58,11.42,22.66,27.07,24.24,46.95h-42.71c-.68-8.59-4.75-15.93-12.2-22.03-7.46-6.1-17.29-9.15-29.5-9.15-11.08,0-20.12,2.83-27.12,8.48-7.01,5.65-10.51,13.79-10.51,24.41,0,7.24,2.2,13.17,6.61,17.8,4.41,4.64,10,8.31,16.78,11.02,6.78,2.71,16.05,5.65,27.8,8.81,15.6,4.3,28.31,8.59,38.14,12.89,9.83,4.3,18.19,10.9,25.09,19.83,6.89,8.93,10.34,20.85,10.34,35.77,0,11.98-3.22,23.28-9.66,33.9ZM407.94,568.76h-91.53v69.16h81.36v31.53h-81.36v72.21h91.53v31.53h-130.18v-235.96h130.18v31.53ZM76.68,470.3c-.49-.26-.59-.34-.59-.66L248.61,123.55l51.27,102.83.07-107.37h23.32s0,154.4,0,154.4l98.52,196.89H76.68Z"/></svg>
      <p class="sp-footer-tagline">Family-owned since 1927. As fifth-generation stewards of Schliesmann Estates, we are deeply committed to the details required to deliver an exceptional family vacation experience.</p>
    </div>

    <div class="sp-footer-actions">
      <a href="https://www.instagram.com/schliesmannestates" class="sp-social-link">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="2" width="20" height="20" rx="5" ry="5"/><path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/><line x1="17.5" y1="6.5" x2="17.51" y2="6.5"/></svg>
        Instagram
      </a>
      <span class="sp-footer-pipe">|</span>
      <a href="https://www.facebook.com/schliesmannestates" class="sp-social-link">
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round"><path d="M18 2h-3a5 5 0 0 0-5 5v3H7v4h3v8h4v-8h3l1-4h-4V7a1 1 0 0 1 1-1h3z"/></svg>
        Facebook
      </a>
      <span class="sp-footer-pipe">|</span>
      <a href="https://www.schliesmannestates.com/reviews" class="sp-reviews-btn" target="_blank" rel="noopener noreferrer">View Our Reviews</a>
    </div>

    <div class="sp-footer-contact">
      <a href="tel:7156002447" class="sp-contact-link">(715) 600 - 2447</a>
      <span class="sp-contact-sep">·</span>
      <a href="mailto:support@schliesmannestates.com" class="sp-contact-link">support@schliesmannestates.com</a>
      <span class="sp-contact-sep">·</span>
      <a href="https://www.schliesmannestates.com" class="sp-contact-link">schliesmannestates.com</a>
    </div>

    <p class="sp-footer-note">This is a suggested itinerary. We&rsquo;ll follow up post-booking to coordinate any customizations and finalize logistics.</p>
  </footer>
  </div>

  <script>window.addEventListener("load",function(){window.print()});<\/script>
</body>
</html>`;

  const blob = new Blob([html], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, "_blank");
  if (!win) {
    URL.revokeObjectURL(url);
    alert("Please allow pop-ups to save your itinerary.");
    return;
  }
  win.addEventListener("unload", () => URL.revokeObjectURL(url), { once: true });
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatReservationDetailsSheetTextHtml(value, options = {}) {
  if (window.SEBooking?.formatSheetTextHtml) {
    return window.SEBooking.formatSheetTextHtml(value, options);
  }
  return escapeHtml(value).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
}

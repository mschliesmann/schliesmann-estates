window.stepSelectAvailability = async function () {
  const API_BASE = window.SE_BOOKING_API_BASE || "https://se-booking-api-000000000000.us-central1.run.app";
  const NEXT_URL = "/reservation-details";
  const DEFAULT_MIN_STAY = 4;
  const DEFAULT_MAX_STAY = 7;
  const FALLBACK_NIGHTLY = 700;

  SEBooking.markStepReached("select-availability");
  SEBooking.renderStepTrail("select-availability");

  const root = document.getElementById("se-availability");

  // ── Context: booking starts at group details now; default if missing ────────
  const context = SEBooking.ensureDirectBookingContext();
  const pkg = context.packageId;

  const guests = SEBooking.get("guests");
  if (!guests) {
    root.innerHTML = `
      <div class="se-error">
        <div class="se-error-title">Missing group details</div>
        <div class="se-sub">Please go back and enter your group details.</div>
      </div>
    `;
    return;
  }

  // ── Season ───────────────────────────────────────────────────────────────────
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const MONTH_NAMES  = ["January","February","March","April","May","June","July","August","September","October","November","December"];
  // Bookable windows, in calendar order. Each is what Hostaway has open for
  // that season (end = last check-out day). Adam's season definitions:
  // Summer May 1 - Sep 14, Fall Sep 15 - Nov 30, Winter Dec 1 - Mar 31.
  //   Fall 2026   : the close-out window (last check-out Oct 7 before the
  //                 Coach House build). Not on the season picker any more;
  //                 reachable only through Last Stay / collab promo links.
  //   Winter 26/27: Jan 1 - Mar 15, 2027 (Mar 15 = last check-out). The
  //                 season is still Dec 1 - Mar 31 by definition, but the
  //                 lodge only opens Jan 1 this winter and Hostaway has
  //                 December and Mar 15 onward blocked (2026-11-22).
  //   Summer 2027 : May 1 - Sep 14, 2027. Hostaway also has Apr 29-30 open,
  //                 but the card says May 1 and Adam wants the calendar to
  //                 open on May (2026-09-19), so the window starts May 1.
  // When a new season opens in Hostaway, add its row here and open its card
  // in select-season.html. Keep the direct-lodging pricing window in the
  // booking API (isSummerStay / DIRECT_LODGING_FROM) covering every row.
  const BOOKING_WINDOWS = [
    { season: "fall",   name: "Fall",   label: "Fall 2026",        start: new Date(2026, 8, 15), end: new Date(2026, 9, 7) },
    { season: "winter", name: "Winter", label: "Winter", start: new Date(2027, 0, 1), end: new Date(2027, 2, 15) },
    { season: "summer", name: "Summer", label: "Summer 2027",      start: new Date(2027, 4, 1), end: new Date(2027, 8, 14) }
  ];

  // The calendar shows the window for the season picked on step 1. A deep
  // link with locked dates (promo / held stay) wins over the stored season so
  // a Fall 2026 close-out link still lands on the 2026 calendar.
  const promoForWindow = SEBooking.getActivePromo();
  const season = getBookingWindow(context.season, today, promoForWindow ? promoForWindow.checkIn : null);
  const SEASON_START = season.start;
  const SEASON_END = season.end;
  const seasonLabel = season.label;
  // Month tabs start at the current month so past months (June, July...) don't
  // clutter the picker — e.g. in August this shows AUG / SEP / OCT.
  const monthTabsStart = today > SEASON_START
    ? new Date(today.getFullYear(), today.getMonth(), 1)
    : SEASON_START;
  const seasonMonths = getMonthStartsInRange(monthTabsStart, SEASON_END);
  const pageCopy = await SEBooking.getPageCopy({
    stepKey: "select-availability",
    variantKey: pkg,
    fallbackTitle: "Select Your Dates",
    fallbackSubtitle: "Choose your check-in and check-out dates.",
    fallbackDocumentTitle: "Select Your Dates — Schliesmann Estates",
    tokens: { seasonLabel }
  });

  // ── State ────────────────────────────────────────────────────────────────────
  let blockedDates = new Set();
  let minimumStayByDate = {};
  let maximumStayByDate = {};
  let priceByDate = {};
  let closedOnArrival = new Set();
  let closedOnDeparture = new Set();
  let checkIn      = null;
  let checkOut     = null;
  let hoverDate    = null;
  const savedCheckIn = SEBooking.get("checkIn");
  const savedCheckOut = SEBooking.get("checkOut");

  // Last Stay of the Season deep links land here with the stay's dates already
  // locked in state. Capture the promo before hydration: if the dates fail
  // validation below (someone booked them), hydrateSavedDates clears the promo
  // and we show the sold-out note instead of a price the guest can't have.
  const promoAtEntry = SEBooking.getActivePromo();
  const promoWantsAutoAdvance = !!SEBooking.get("promoAutoAdvance");

  // Always start fresh — no pre-filled dates
  let currentMonthKey = fmtMonthKey(SEASON_START);
  SEBooking.applyDocumentTitle(pageCopy.documentTitle);

  // ── Render shell ─────────────────────────────────────────────────────────────
  root.innerHTML = `
    ${SEBooking.buildStepHeadMarkup(pageCopy)}

    ${SEBooking.buildHoldBannerMarkup()}

    <div id="se-promo-note"></div>

    <div id="se-date-display" class="se-date-display"></div>

    <div id="se-cal-wrap" class="se-cal-wrap">
    </div>

    <div id="se-avail-err" class="se-limit-error"></div>

    <div class="se-cta se-cta--center">
      <button class="se-btn" id="se-continue" disabled>Continue</button>
    </div>

    <div class="se-reopen-note">
      <p class="se-reopen-note-text">Looking at a different time of year? <a class="se-reopen-note-link" href="/select-season">Change season</a>.</p>
    </div>
  `;

  SEBooking.startHoldBannerTimer();

  const calWrap     = document.getElementById("se-cal-wrap");
  const statusEl    = document.getElementById("se-date-display");
  const errEl       = document.getElementById("se-avail-err");
  const continueBtn = document.getElementById("se-continue");

  // ── Fetch availability from booking API ──────────────────────────────────────
  try {
    const avail = await fetchAvailability();
    blockedDates = avail.blockedDates;
    minimumStayByDate = avail.minimumStayByDate;
    maximumStayByDate = avail.maximumStayByDate;
    priceByDate = avail.priceByDate;
    closedOnArrival = avail.closedOnArrival;
    closedOnDeparture = avail.closedOnDeparture;
  } catch (err) {
    console.warn("Availability fetch failed:", err);
  }

  // Default to the first month that actually has availability.
  currentMonthKey = firstAvailableCheckInMonthKey();

  // Reserved stay (a returning guest's held dates): the stay can sit outside
  // the season window this calendar shows, or under Hostaway's minimum stay,
  // so the normal validation below would refuse it. Check only that no night
  // is blocked, then hand off with the dates set. A blocked night drops to
  // the sold-out note and the calendar at rack, like any other promo.
  if (promoWantsAutoAdvance && promoAtEntry && promoAtEntry.reservedStay) {
    SEBooking.set("promoAutoAdvance", null);
    const open = await reservedStayIsOpen(promoAtEntry);
    if (open === true) {
      SEBooking.set("checkIn", promoAtEntry.checkIn);
      SEBooking.set("checkOut", promoAtEntry.checkOut);
      SEBooking.setBookingContext({ season: SEBooking.getSeasonForDate(promoAtEntry.checkIn) });
      SEBooking.navigateTo(SEBooking.buildBookingUrl(NEXT_URL, {
        checkIn: promoAtEntry.checkIn,
        checkOut: promoAtEntry.checkOut
      }));
      return;
    }
    if (open === null) {
      // Availability could not be confirmed (network); keep the promo and let
      // the guest retry the link rather than telling them the dates are gone.
      const promoNoteEl = document.getElementById("se-promo-note");
      if (promoNoteEl) {
        promoNoteEl.innerHTML = `
          <div class="se-promo-soldout">
            <strong>We couldn't confirm your held dates just now.</strong>
            Please open your link again in a moment.
          </div>
        `;
      }
      renderCalendar();
      return;
    }
    // A night is blocked: drop the held stay so the sold-out note below shows
    // and the calendar takes over at rack.
    SEBooking.set("checkIn", null);
    SEBooking.set("checkOut", null);
    clearReservationSummaryState();
  }

  // Reserved stay reached WITHOUT the auto-advance flag (the guest pressed
  // Back, or opened the calendar directly). The held dates can't be shown on
  // this season's calendar, so instead of wiping them offer a one-click
  // return; picking any date below still drops the held stay as usual.
  const heldStay = promoAtEntry && promoAtEntry.reservedStay && SEBooking.getActivePromo();
  if (heldStay) {
    const promoNoteEl = document.getElementById("se-promo-note");
    if (promoNoteEl) {
      promoNoteEl.innerHTML = `
        <div class="se-promo-held">
          <strong>Your dates are held: ${fmtDisplayIso(heldStay.checkIn, true)} &ndash; ${fmtDisplayIso(heldStay.checkOut, true)}.</strong>
          <button class="se-btn se-btn--small" id="se-keep-held-dates" type="button">Continue with these dates</button>
          <span class="se-promo-held-note">Choosing other dates on the calendar below releases your held rate.</span>
        </div>
      `;
      document.getElementById("se-keep-held-dates")?.addEventListener("click", () => {
        SEBooking.set("promoAutoAdvance", true);
        SEBooking.navigateTo(window.location.pathname + window.location.search);
      });
    }
  } else {
    hydrateSavedDates();
  }

  // Deep-linked promo stay: if the locked dates survived validation, skip this
  // step entirely and land the guest on the next one with dates set. The flag
  // is consumed either way, so Back or Edit always shows the calendar.
  if (promoWantsAutoAdvance) {
    SEBooking.set("promoAutoAdvance", null);
    const promoStillValid = promoAtEntry && checkIn && checkOut &&
      fmtDate(checkIn) === promoAtEntry.checkIn &&
      fmtDate(checkOut) === promoAtEntry.checkOut &&
      !!SEBooking.getActivePromo();
    if (promoStillValid) {
      SEBooking.setBookingContext({ season: SEBooking.getSeasonForDate(checkIn) });
      SEBooking.navigateTo(SEBooking.buildBookingUrl(NEXT_URL, {
        checkIn: fmtDate(checkIn),
        checkOut: fmtDate(checkOut)
      }));
      return;
    }
  }

  // The linked stay is gone: say so plainly and let the calendar show what's
  // still open, at the promo link's rack price.
  if (promoAtEntry && !SEBooking.getActivePromo()) {
    const promoNoteEl = document.getElementById("se-promo-note");
    if (promoNoteEl) {
      promoNoteEl.innerHTML = `
        <div class="se-promo-soldout">
          <strong>That stay was just booked.</strong>
          The dates in your ${promoAtEntry.reservedStay ? "link" : "Last Stay of the Season link"} are no longer open. Everything still available is on the calendar below.
        </div>
      `;
    }
  }

  renderCalendar(); // If the API fails, render with all dates shown as available.

  async function fetchAvailability() {
    const url = new URL(`${API_BASE}/public/availability`);
    url.searchParams.set("startDate", fmtDate(SEASON_START));
    url.searchParams.set("endDate",   fmtDate(SEASON_END));

    const resp = await fetch(url.toString(), { method: "GET" });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const message = data?.message || data?.error || `HTTP ${resp.status}`;
      throw new Error(message);
    }
    return {
      blockedDates: new Set(data?.result?.blockedDates || []),
      minimumStayByDate: data?.result?.minimumStayByDate || {},
      maximumStayByDate: data?.result?.maximumStayByDate || {},
      priceByDate: data?.result?.priceByDate || {},
      closedOnArrival: new Set(data?.result?.closedOnArrivalDates || []),
      closedOnDeparture: new Set(data?.result?.closedOnDepartureDates || [])
    };
  }

  // Reserved stay check: true when every night from check-in through the night
  // before check-out is open, false when any is blocked, null when the
  // availability request itself failed.
  async function reservedStayIsOpen(stay) {
    try {
      const url = new URL(`${API_BASE}/public/availability`);
      url.searchParams.set("startDate", stay.checkIn);
      url.searchParams.set("endDate", stay.checkOut);
      const resp = await fetch(url.toString(), { method: "GET" });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok) return null;
      const blocked = new Set(data?.result?.blockedDates || []);
      const cur = parseDate(stay.checkIn);
      const end = parseDate(stay.checkOut);
      if (!cur || !end || Number.isNaN(cur.getTime()) || Number.isNaN(end.getTime())) return null;
      while (cur < end) {
        if (blocked.has(fmtDate(cur))) return false;
        cur.setDate(cur.getDate() + 1);
      }
      return true;
    } catch (err) {
      console.warn("Reserved stay availability check failed:", err);
      return null;
    }
  }

  // ── Render calendar ───────────────────────────────────────────────────────────
  function renderCalendar() {
    hoverDate = null;
    updateStatus();
    continueBtn.disabled = !(checkIn && checkOut);

    calWrap.innerHTML = "";

    // Month tabs
    const tabs = document.createElement("div");
    tabs.className = "se-cal-tabs";

    for (const monthStart of seasonMonths) {
      const monthKey = fmtMonthKey(monthStart);
      const soldOut = isMonthSoldOut(monthStart);
      const tab = document.createElement("button");
      tab.className = "se-cal-tab"
        + (monthKey === currentMonthKey ? " se-cal-tab--active" : "")
        + (soldOut ? " se-cal-tab--soldout" : "");
      tab.setAttribute("type", "button");
      tab.innerHTML = `<span class="se-cal-tab-month">${MONTH_NAMES[monthStart.getMonth()].slice(0, 3)}</span>${soldOut ? `<span class="se-cal-tab-soldout">Sold Out</span>` : ""}`;
      tab.addEventListener("click", () => {
        currentMonthKey = monthKey;
        renderCalendar();
      });
      tabs.appendChild(tab);
    }
    calWrap.appendChild(tabs);

    // Single month
    const currentMonthStart = seasonMonths.find(monthStart => fmtMonthKey(monthStart) === currentMonthKey) || seasonMonths[0];
    calWrap.appendChild(buildMonth(currentMonthStart));

    // Legend
    const legend = document.createElement("div");
    legend.className = "se-cal-legend";
    legend.innerHTML = `
      <span class="se-cal-legend-item">
        <span class="se-cal-legend-swatch se-cal-legend-swatch--available"></span>Available
      </span>
      <span class="se-cal-legend-item">
        <span class="se-cal-legend-swatch se-cal-legend-swatch--unavailable"></span>Unavailable
      </span>
      <span class="se-cal-legend-item">
        <span class="se-cal-legend-swatch se-cal-legend-swatch--selected"></span>Selected
      </span>
    `;
    calWrap.appendChild(legend);

    // Attach interaction listeners to each available day cell
    calWrap.querySelectorAll(".se-cal-day[data-date]").forEach(cell => {
      cell.addEventListener("mouseenter", () => {
        hoverDate = parseDate(cell.dataset.date);
        updateHighlights();
        refreshTotals();
      });
      cell.addEventListener("mouseleave", () => {
        hoverDate = null;
        updateHighlights();
        refreshTotals();
      });
      cell.addEventListener("touchstart", (e) => {
        e.preventDefault();
        handleDayClick(cell.dataset.date);
      }, { passive: false });
      cell.addEventListener("click", () => handleDayClick(cell.dataset.date));
      cell.addEventListener("keydown", e => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleDayClick(cell.dataset.date);
        }
      });
    });

    updateHighlights();
  }

  function buildMonth(monthStart) {
    const year = monthStart.getFullYear();
    const month = monthStart.getMonth();
    const wrap = document.createElement("div");
    wrap.className = "se-cal-month se-card";

    // Month heading
    const heading = document.createElement("div");
    heading.className = "se-cal-month-name";
    heading.textContent = `${MONTH_NAMES[month]} ${year}`;
    wrap.appendChild(heading);

    // Day-of-week header
    const dowRow = document.createElement("div");
    dowRow.className = "se-cal-dow-header";
    ["Su","Mo","Tu","We","Th","Fr","Sa"].forEach(label => {
      const s = document.createElement("span");
      s.textContent = label;
      dowRow.appendChild(s);
    });
    wrap.appendChild(dowRow);

    // Days grid
    const daysGrid = document.createElement("div");
    daysGrid.className = "se-cal-days";

    const firstDow    = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // Leading empty cells
    for (let i = 0; i < firstDow; i++) {
      const empty = document.createElement("span");
      empty.className = "se-cal-day se-cal-day--empty";
      daysGrid.appendChild(empty);
    }

    // Day cells
    const choosingCheckout = isCheckoutMode();
    for (let d = 1; d <= daysInMonth; d++) {
      const date    = new Date(year, month, d);
      const dateStr = fmtDate(date);
      const cell    = document.createElement("span");
      cell.className    = "se-cal-day";
      cell.dataset.date = dateStr;

      const disabled = isDisabled(date);
      // While choosing a check-out, gray out dates after check-in that fall
      // outside the valid min/max window so only real options stay clickable.
      const checkoutBlocked = !disabled && choosingCheckout && date > checkIn && !isValidCheckout(date);
      const nightly  = !disabled ? getNightlyPrice(date) : null;
      cell.innerHTML = `<span class="se-cal-day-num">${d}</span>${nightly != null ? `<span class="se-cal-day-price">$${Math.round(nightly)}</span>` : ""}`;

      if (disabled || checkoutBlocked) {
        cell.classList.add(disabled ? "se-cal-day--disabled" : "se-cal-day--checkout-blocked");
        cell.setAttribute("aria-disabled", "true");
      } else {
        cell.setAttribute("role", "button");
        cell.setAttribute("tabindex", "0");
      }

      if (date.getDay() === 6) {
        cell.classList.add("se-cal-day--saturday");
      }

      daysGrid.appendChild(cell);
    }

    wrap.appendChild(daysGrid);
    return wrap;
  }

  // ── Interaction ───────────────────────────────────────────────────────────────
  function handleDayClick(dateStr) {
    const date = parseDate(dateStr);
    if (isDisabled(date)) return;
    // Ignore clicks on dates grayed out as invalid check-outs.
    if (isCheckoutMode() && date > checkIn && !isValidCheckout(date)) return;

    errEl.style.display = "none";

    // Block choosing a closed-arrival date as check-in
    const willBeCheckIn = !checkIn || checkOut || date < checkIn;
    if (willBeCheckIn && isClosedOnArrival(date)) {
      showErr(`${fmtDisplay(date)} isn't available for check-in. Please choose another date.`);
      return;
    }

    // Clicked same check-in date → deselect all
    if (checkIn && fmtDate(date) === fmtDate(checkIn)) {
      checkIn  = null;
      checkOut = null;
      clearReservationSummaryState();
      SEBooking.set("checkIn",  null);
      SEBooking.set("checkOut", null);
      renderCalendar();
      return;
    }

    // Clicked same check-out date → clear check-out only
    if (checkOut && fmtDate(date) === fmtDate(checkOut)) {
      checkOut = null;
      clearReservationSummaryState();
      SEBooking.set("checkOut", null);
      renderCalendar();
      return;
    }

    // First click (or resetting after full selection): set check-in
    if (!checkIn || checkOut) {
      checkIn  = date;
      checkOut = null;
      clearReservationSummaryState();
      SEBooking.set("checkIn",  dateStr);
      SEBooking.set("checkOut", null);
      autoAdvanceMonthIfNeeded(date);
      renderCalendar();
      return;
    }

    // Clicked earlier date → restart check-in
    if (date < checkIn) {
      checkIn  = date;
      checkOut = null;
      clearReservationSummaryState();
      SEBooking.set("checkIn",  dateStr);
      SEBooking.set("checkOut", null);
      autoAdvanceMonthIfNeeded(date);
      renderCalendar();
      return;
    }

    // Second click: validate check-out
    const nights = daysBetween(checkIn, date);
    const minimumStay = getMinimumStayForDate(checkIn);
    const maximumStay = getMaximumStayForDate(checkIn);

    if (nights < minimumStay) {
      showErr(`Minimum stay for ${fmtDisplay(checkIn)} is ${minimumStay} night${minimumStay !== 1 ? "s" : ""}.`);
      return;
    }
    if (nights > maximumStay) {
      showErr(`Maximum stay for ${fmtDisplay(checkIn)} is ${maximumStay} night${maximumStay !== 1 ? "s" : ""}.`);
      return;
    }
    if (isClosedOnDeparture(date)) {
      showErr(`${fmtDisplay(date)} isn't available for check-out. Please choose another date.`);
      return;
    }
    if (hasBlockedInRange(checkIn, date)) {
      showErr("Your selected range includes unavailable nights. Please choose different dates.");
      return;
    }

    checkOut = date;
    clearReservationSummaryState();
    SEBooking.set("checkIn",  fmtDate(checkIn));
    SEBooking.set("checkOut", fmtDate(checkOut));
    renderCalendar();
  }

  // ── Highlight state ───────────────────────────────────────────────────────────
  function updateHighlights() {
    const cells = calWrap.querySelectorAll(".se-cal-day[data-date]");

    cells.forEach(cell => {
      const d = parseDate(cell.dataset.date);

      cell.classList.remove(
        "se-cal-day--checkin",
        "se-cal-day--checkout",
        "se-cal-day--in-range",
        "se-cal-day--hover-range",
        "se-cal-day--hover-end",
        "se-cal-day--valid-checkout"
      );

      // Confirmed selection
      if (checkIn && fmtDate(d) === fmtDate(checkIn)) {
        cell.classList.add("se-cal-day--checkin");
      }
      if (checkOut && fmtDate(d) === fmtDate(checkOut)) {
        cell.classList.add("se-cal-day--checkout");
      }
      if (checkIn && checkOut && d > checkIn && d < checkOut) {
        cell.classList.add("se-cal-day--in-range");
      }

      // Hover preview: only when check-in is set and check-out is not yet chosen
      if (checkIn && !checkOut && hoverDate && hoverDate > checkIn) {
        const hoverNights  = daysBetween(checkIn, hoverDate);
        const minimumStay  = getMinimumStayForDate(checkIn);
        const maximumStay  = getMaximumStayForDate(checkIn);
        const isValidRange = hoverNights >= minimumStay && hoverNights <= maximumStay && !isClosedOnDeparture(hoverDate);

        if (isValidRange) {
          if (d > checkIn && d < hoverDate) {
            cell.classList.add("se-cal-day--hover-range");
          }
          if (fmtDate(d) === fmtDate(hoverDate)) {
            cell.classList.add("se-cal-day--hover-end");
          }
        }
      }

      // Highlight valid checkout options once check-in is set
      if (checkIn && !checkOut && !isDisabled(d) && d > checkIn) {
        const nights      = daysBetween(checkIn, d);
        const minimumStay = getMinimumStayForDate(checkIn);
        const maximumStay = getMaximumStayForDate(checkIn);
        const inWindow    = nights >= minimumStay && nights <= maximumStay;
        if (inWindow && !isClosedOnDeparture(d) && !hasBlockedInRange(checkIn, d)) {
          cell.classList.add("se-cal-day--valid-checkout");
        }
      }
    });
  }

  // ── Date display (vertical fields) ───────────────────────────────────────────
  function updateStatus() {
    // Both boxes always show. Empty = centered label only. Set = label (left),
    // full date (centered), check-in/out time (right).
    const checkinInner = checkIn
      ? `<span class="se-date-field-label">Check-in</span>
         <span class="se-date-field-value">${fmtFull(checkIn)}</span>
         <span class="se-date-field-time">3:00 PM</span>`
      : `<span class="se-date-field-label">Check-in</span>`;
    const checkoutInner = checkOut
      ? `<span class="se-date-field-label">Check-out</span>
         <span class="se-date-field-value">${fmtFull(checkOut)}</span>
         <span class="se-date-field-time">11:00 AM</span>`
      : `<span class="se-date-field-label">Check-out</span>`;

    statusEl.innerHTML = `
      <div class="se-date-fields-wrap">
        <div id="se-checkin-field" class="se-date-field-item ${checkIn ? "se-date-field-item--set se-date-field-item--clickable" : "se-date-field-item--empty"}">
          ${checkinInner}
        </div>
        <div id="se-checkout-field" class="se-date-field-item ${checkOut ? "se-date-field-item--set se-date-field-item--clickable" : "se-date-field-item--empty"}">
          ${checkoutInner}
        </div>
      </div>
      <div id="se-date-total-slot" class="${checkIn ? "se-date-total-slot--reserved" : ""}"></div>
    `;

    if (checkIn) {
      statusEl.querySelector("#se-checkin-field").addEventListener("click", () => {
        currentMonthKey = fmtMonthKey(checkIn);
        renderCalendar();
      });
    }
    if (checkOut) {
      statusEl.querySelector("#se-checkout-field").addEventListener("click", () => {
        currentMonthKey = fmtMonthKey(checkOut);
        renderCalendar();
      });
    }

    refreshTotals();
  }

  // Effective range for the price summary: the confirmed stay, or, while only
  // check-in is set, the date the guest is hovering (if it's a valid checkout).
  function getEffectiveRange() {
    if (!checkIn) return null;
    if (checkOut) {
      return { from: checkIn, to: checkOut, nights: daysBetween(checkIn, checkOut) };
    }
    if (hoverDate && hoverDate > checkIn) {
      const n = daysBetween(checkIn, hoverDate);
      const minS = getMinimumStayForDate(checkIn);
      const maxS = getMaximumStayForDate(checkIn);
      if (n >= minS && n <= maxS && !isClosedOnDeparture(hoverDate) && !hasBlockedInRange(checkIn, hoverDate)) {
        return { from: checkIn, to: hoverDate, nights: n };
      }
    }
    return null;
  }

  function refreshTotals() {
    const slot = statusEl.querySelector("#se-date-total-slot");
    if (!slot) return;
    const r = getEffectiveRange();
    if (!r || !r.nights) { slot.innerHTML = ""; return; }
    const perNight = Math.round(computeLodgingTotal(r.from, r.to) / r.nights);
    slot.innerHTML = `<div class="se-date-total"><strong>$${perNight.toLocaleString()}</strong> per night<span class="se-date-total-note">for ${r.nights} night${r.nights !== 1 ? "s" : ""}</span></div>`;
  }

  function showErr(msg) {
    errEl.textContent   = msg;
    errEl.style.display = "flex";
    errEl.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  function hydrateSavedDates() {
    const savedSelection = getValidSavedSelection(savedCheckIn, savedCheckOut);

    if (!savedSelection) {
      if (savedCheckIn || savedCheckOut) {
        checkIn = null;
        checkOut = null;
        clearReservationSummaryState();
        SEBooking.set("checkIn", null);
        SEBooking.set("checkOut", null);
      }
      return;
    }

    checkIn = savedSelection.checkIn;
    checkOut = savedSelection.checkOut;
    currentMonthKey = fmtMonthKey(checkIn);
  }

  function getValidSavedSelection(checkInStr, checkOutStr) {
    if (!checkInStr || !checkOutStr) return null;

    const parsedCheckIn = parseDate(checkInStr);
    const parsedCheckOut = parseDate(checkOutStr);

    if (Number.isNaN(parsedCheckIn.getTime()) || Number.isNaN(parsedCheckOut.getTime())) {
      return null;
    }
    if (isDisabled(parsedCheckIn) || isDisabled(parsedCheckOut)) {
      return null;
    }
    if (parsedCheckOut <= parsedCheckIn) {
      return null;
    }

    const nights = daysBetween(parsedCheckIn, parsedCheckOut);
    const minimumStay = getMinimumStayForDate(parsedCheckIn);
    const maximumStay = getMaximumStayForDate(parsedCheckIn);

    if (nights < minimumStay || nights > maximumStay) {
      return null;
    }
    if (isClosedOnArrival(parsedCheckIn) || isClosedOnDeparture(parsedCheckOut)) {
      return null;
    }
    if (hasBlockedInRange(parsedCheckIn, parsedCheckOut)) {
      return null;
    }

    return {
      checkIn: parsedCheckIn,
      checkOut: parsedCheckOut
    };
  }

  // ── Continue ──────────────────────────────────────────────────────────────────
  continueBtn.addEventListener("click", () => {
    if (!checkIn || !checkOut) return;

    // Season is no longer chosen up front: derive it from the check-in date
    // (summer May 1 - Sep 14, fall Sep 15 - Nov 30, winter Dec 1 - Mar 31) so
    // receipts and emails label the stay correctly.
    SEBooking.setBookingContext({ season: SEBooking.getSeasonForDate(checkIn) });

    SEBooking.navigateTo(SEBooking.buildBookingUrl(NEXT_URL, {
      checkIn: fmtDate(checkIn),
      checkOut: fmtDate(checkOut)
    }));
  });

  // ── Helpers ───────────────────────────────────────────────────────────────────
  function autoAdvanceMonthIfNeeded(checkInDate) {
    const minCheckout = new Date(checkInDate);
    minCheckout.setDate(minCheckout.getDate() + getMinimumStayForDate(checkInDate));
    const minCheckoutKey = fmtMonthKey(minCheckout);
    if (minCheckoutKey !== currentMonthKey) {
      const exists = seasonMonths.some(m => fmtMonthKey(m) === minCheckoutKey);
      if (exists) currentMonthKey = minCheckoutKey;
    }
  }

  function clearReservationSummaryState() {
    SEBooking.clear(["pricingQuote", "pricingBreakdown", "week_id"]);
    // A promo rate is tied to its exact dates. Any date change, or a failed
    // validation of the linked dates, drops the guest back to rack pricing.
    SEBooking.clearPromo();
  }

  function getMinimumStayForDate(date) {
    const dateKey = typeof date === "string" ? date : fmtDate(date);
    const minimumStay = Number(minimumStayByDate[dateKey]);
    return Number.isFinite(minimumStay) && minimumStay > 0 ? minimumStay : DEFAULT_MIN_STAY;
  }

  function getMaximumStayForDate(date) {
    const dateKey = typeof date === "string" ? date : fmtDate(date);
    const maximumStay = Number(maximumStayByDate[dateKey]);
    return Number.isFinite(maximumStay) && maximumStay > 0 ? maximumStay : DEFAULT_MAX_STAY;
  }

  function isClosedOnArrival(date) {
    return closedOnArrival.has(typeof date === "string" ? date : fmtDate(date));
  }

  function isClosedOnDeparture(date) {
    return closedOnDeparture.has(typeof date === "string" ? date : fmtDate(date));
  }

  function getNightlyPrice(date) {
    const value = Number(priceByDate[typeof date === "string" ? date : fmtDate(date)]);
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  function isAvailableCheckIn(date) {
    return !isDisabled(date) && !isClosedOnArrival(date);
  }

  function isMonthSoldOut(monthStart) {
    const y = monthStart.getFullYear();
    const m = monthStart.getMonth();
    const days = new Date(y, m + 1, 0).getDate();
    for (let d = 1; d <= days; d++) {
      if (isAvailableCheckIn(new Date(y, m, d))) return false;
    }
    return true;
  }

  function firstAvailableCheckInMonthKey() {
    const cur = new Date(Math.max(today.getTime(), SEASON_START.getTime()));
    cur.setHours(0, 0, 0, 0);
    while (cur <= SEASON_END) {
      if (isAvailableCheckIn(cur)) return fmtMonthKey(cur);
      cur.setDate(cur.getDate() + 1);
    }
    return fmtMonthKey(SEASON_START);
  }

  function isCheckoutMode() {
    return !!checkIn && !checkOut;
  }

  function isValidCheckout(date) {
    if (!checkIn || date <= checkIn) return false;
    const nights = daysBetween(checkIn, date);
    const minS = getMinimumStayForDate(checkIn);
    const maxS = getMaximumStayForDate(checkIn);
    return nights >= minS && nights <= maxS
      && !isClosedOnDeparture(date)
      && !hasBlockedInRange(checkIn, date);
  }

  function ordinalSuffix(n) {
    const j = n % 10, k = n % 100;
    if (k >= 11 && k <= 13) return "th";
    if (j === 1) return "st";
    if (j === 2) return "nd";
    if (j === 3) return "rd";
    return "th";
  }

  function fmtFull(date) {
    const weekday = date.toLocaleDateString("en-US", { weekday: "long" });
    const month = date.toLocaleDateString("en-US", { month: "long" });
    const day = date.getDate();
    return `${weekday}, ${month} ${day}${ordinalSuffix(day)}`;
  }

  function computeLodgingTotal(from, to) {
    let total = 0;
    const cur = new Date(from);
    while (cur < to) {
      const nightly = getNightlyPrice(cur);
      total += nightly != null ? nightly : FALLBACK_NIGHTLY;
      cur.setDate(cur.getDate() + 1);
    }
    return total;
  }

  function isDisabled(date) {
    if (date < today)        return true;
    if (date < SEASON_START) return true;
    if (date > SEASON_END)   return true;
    if (blockedDates.has(fmtDate(date))) return true;
    return false;
  }

  function hasBlockedInRange(from, to) {
    const cur = new Date(from);
    cur.setDate(cur.getDate() + 1);
    while (cur < to) {
      if (blockedDates.has(fmtDate(cur))) return true;
      cur.setDate(cur.getDate() + 1);
    }
    return false;
  }

  function fmtDate(date) {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, "0");
    const d = String(date.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  function fmtMonthKey(date) {
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
  }

  function parseDate(str) {
    const [y, m, d] = str.split("-").map(Number);
    return new Date(y, m - 1, d);
  }

  function getMonthStartsInRange(start, end) {
    const months = [];
    const cursor = new Date(start.getFullYear(), start.getMonth(), 1);

    while (cursor <= end) {
      months.push(new Date(cursor));
      cursor.setMonth(cursor.getMonth() + 1);
    }

    return months;
  }

  // Pick the calendar window: the one holding a locked promo check-in, else
  // the first still-open window for the chosen season, else the first window
  // that hasn't closed yet (a stale session season with no open window).
  function getBookingWindow(seasonKey, date, promoCheckIn) {
    const open = BOOKING_WINDOWS.filter(w => w.end >= date);
    if (promoCheckIn) {
      const promoDate = parseDate(promoCheckIn);
      const hit = BOOKING_WINDOWS.find(w => promoDate >= w.start && promoDate <= w.end);
      if (hit) return hit;
    }
    return open.find(w => w.season === seasonKey) || open[0] || BOOKING_WINDOWS[BOOKING_WINDOWS.length - 1];
  }

  function daysBetween(a, b) {
    return Math.round((b - a) / 86400000);
  }

  function fmtDisplayIso(iso, withYear = false) {
    const [y, m, d] = String(iso || "").split("-").map(Number);
    if (!y || !m || !d) return "";
    return new Date(y, m - 1, d).toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric",
      ...(withYear ? { year: "numeric" } : {})
    });
  }

  function fmtDisplay(date) {
    return date.toLocaleDateString("en-US", {
      weekday: "short",
      month: "short",
      day: "numeric"
    });
  }
};

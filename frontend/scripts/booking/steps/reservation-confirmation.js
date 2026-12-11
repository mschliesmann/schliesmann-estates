window.stepReservationConfirmation = async function () {
  const CHECKOUT_API_BASE = window.SE_BOOKING_API_BASE || "https://se-booking-api-000000000000.us-central1.run.app";
  const root = document.getElementById("se-confirmation");

  // ── Read booking state before clearing ────────────────────────────────────
  const context      = SEBooking.getBookingContext();
  const pkg          = context.packageId;
  const checkIn      = SEBooking.get("checkIn");
  const checkOut     = SEBooking.get("checkOut");
  const adults       = SEBooking.get("adults");
  const children     = Number(SEBooking.get("children") || 0);
  const pets         = Number(SEBooking.get("pets") || 0);
  const customer     = SEBooking.get("customer") || {};
  const paymentOption = SEBooking.get("paymentOption") || "pay_in_full";
  const selectedAddOns = Array.isArray(SEBooking.get("addOns")) ? SEBooking.get("addOns") : [];
  const addOnCatalog   = Array.isArray(SEBooking.get("addOnCatalog")) ? SEBooking.get("addOnCatalog") : [];
  const chefWaitlistOptIn = !!SEBooking.get("chefWaitlistOptIn");

  // ── Helpers ────────────────────────────────────────────────────────────────
  function fmtDisplay(dateStr) {
    const [y, m, d] = dateStr.split("-").map(Number);
    return new Date(y, m - 1, d).toLocaleDateString("en-US", {
      weekday: "long",
      month:   "long",
      day:     "numeric",
      year:    "numeric"
    });
  }

  function daysBetween(aStr, bStr) {
    const [ay, am, ad] = aStr.split("-").map(Number);
    const [by, bm, bd] = bStr.split("-").map(Number);
    return Math.round((new Date(by, bm - 1, bd) - new Date(ay, am - 1, ad)) / 86400000);
  }

  function daysUntilLocal(targetStr) {
    const [y, m, d] = targetStr.split("-").map(Number);
    const target = new Date(y, m - 1, d);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    return Math.round((target - today) / 86400000);
  }

  function escapeHtml(str) {
    return String(str || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderValueLines(values) {
    const lines = values
      .map(value => String(value || "").trim())
      .filter(Boolean);

    return lines.length
      ? lines.map(value => `<span class="se-summary-value-line">${escapeHtml(value)}</span>`).join("")
      : "—";
  }

  function getPaymentLines(label) {
    const text = String(label || "").trim();
    if (!text) return ["Payment"];

    const parts = text.split(" - ");
    if (parts.length < 2) return [text];

    return [parts.shift(), parts.join(" - ")];
  }

  function normalizeAddOnText(value) {
    return String(value || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  }

  // Plain-text version of the checkout page's add-on selection note (players,
  // dates, machines...), rendered under each add-on title on this page.
  function formatAddOnMetaNote(meta) {
    if (!meta || typeof meta !== "object") return "";

    const fmtDate = (s) => {
      if (typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s)) {
        const [y, m, d] = s.split("-").map(Number);
        const o = new Date(y, m - 1, d);
        if (!Number.isNaN(o.getTime())) return o.toLocaleDateString("en-US", { month: "short", day: "numeric" });
      }
      return "";
    };

    if (Array.isArray(meta.golfRounds) && meta.golfRounds.length) {
      return meta.golfRounds.map((r, i) => {
        const bits = [`${r.players} player${Number(r.players) === 1 ? "" : "s"}`];
        if (r.course && !/no preference/i.test(r.course)) bits.push(String(r.course));
        const d = fmtDate(r.date);
        if (d) bits.push(d);
        if (r.time) bits.push(String(r.time));
        return `Round ${i + 1}: ${bits.join(", ")}`;
      }).join(" · ");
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

    const chosenDate = fmtDate(meta.golfDate || meta.photoDate);
    if (chosenDate) parts.push(chosenDate);
    if (meta.golfTime) parts.push(String(meta.golfTime));

    if (meta.machineLabel) {
      parts.push(String(meta.machineLabel));
    } else if (meta.menuSelection) {
      const sel = String(meta.menuSelection);
      parts.push(/^\d+-seater$/i.test(sel) ? `(1) ${sel}` : sel);
    }

    return parts.join(" · ");
  }

  function getFallbackStayTimes(addOns) {
    const haystacks = (Array.isArray(addOns) ? addOns : [])
      .map(addOn => normalizeAddOnText([
        addOn?.id,
        addOn?.title,
        addOn?.itineraryTitle,
        typeof addOn === "string" ? addOn : "",
      ].filter(Boolean).join(" ")));
    const hasEarlyCheckIn = haystacks.some(text => text.includes("early") && text.includes("check"));
    const hasLateCheckOut = haystacks.some(text => text.includes("late") && text.includes("check"));
    return {
      checkInTimeLabel: hasEarlyCheckIn ? "11:00 AM" : "3:00 PM",
      checkOutTimeLabel: hasLateCheckOut ? "3:00 PM" : "11:00 AM",
    };
  }

  async function fetchCheckoutConfirmation() {
    const params = new URLSearchParams(window.location.search);
    const sessionId = params.get("session_id");
    const bookingReference = params.get("booking_reference") || SEBooking.get("pendingBookingReference") || "";
    if (!sessionId && !bookingReference) return null;

    try {
      const confirmationParams = new URLSearchParams();
      if (sessionId) confirmationParams.set("session_id", sessionId);
      if (bookingReference) confirmationParams.set("booking_reference", bookingReference);
      const resp = await fetch(`${CHECKOUT_API_BASE}/public/checkout-confirmation?${confirmationParams.toString()}`);
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.ok || !data?.booking) {
        throw new Error(data?.error || `Confirmation lookup failed with HTTP ${resp.status}`);
      }
      return data.booking;
    } catch (error) {
      console.warn("Unable to load Stripe confirmation details:", error);
      return null;
    }
  }

  // ── Build display values ───────────────────────────────────────────────────
  const confirmedBooking = await fetchCheckoutConfirmation();
  const confirmedSeason = confirmedBooking?.season || context.season;
  // Direct seasons (summer / fall / winter) lead with the season, not a package.
  const isSummerStay = SEBooking.isDirectSeason(confirmedSeason);
  const stayRowLabel = isSummerStay ? "Season" : "Package";
  const stayRowValue = isSummerStay
    ? (confirmedBooking?.seasonLabel || SEBooking.getSeasonLabel(confirmedSeason, confirmedBooking?.checkIn || SEBooking.get("checkIn")) || "Summer Stay")
    : (confirmedBooking?.packageLabel || SEBooking.getPackageLabel(pkg) || pkg || "—");
  const bookingReference = confirmedBooking?.bookingReference || "—";

  const displayCheckIn = confirmedBooking?.checkIn || checkIn;
  const displayCheckOut = confirmedBooking?.checkOut || checkOut;
  const checkInLabel  = displayCheckIn  ? fmtDisplay(displayCheckIn)  : "—";
  const checkOutLabel = displayCheckOut ? fmtDisplay(displayCheckOut) : "—";
  const nights        = confirmedBooking?.nights || ((displayCheckIn && displayCheckOut) ? daysBetween(displayCheckIn, displayCheckOut) : 0);

  const displayGuests = confirmedBooking?.guests || adults || 0;
  const displayPets = confirmedBooking ? Number(confirmedBooking.pets || 0) : pets;
  const guestParts = confirmedBooking
    ? [`${displayGuests} guest${Number(displayGuests) !== 1 ? "s" : ""}`]
    : [`${adults || 0} adult${Number(adults) !== 1 ? "s" : ""}`];
  if (!confirmedBooking && children > 0) guestParts.push(`${children} child${children !== 1 ? "ren" : ""}`);
  if (displayPets > 0)     guestParts.push(`${displayPets} pet${displayPets !== 1 ? "s" : ""}`);
  const guestsLabel = guestParts.join(", ");

  const displayCustomer = confirmedBooking?.customer || customer;
  const firstName  = escapeHtml(displayCustomer.firstName || "");
  const lastName   = escapeHtml(displayCustomer.lastName  || "");
  const email      = escapeHtml(displayCustomer.email     || "");
  const fullName   = [firstName, lastName].filter(Boolean).join(" ") || "—";

  const paymentLabel = confirmedBooking?.payment?.methodLabel
    || (confirmedBooking?.payment?.label)
    || (paymentOption === "deposit_50" ? "Deposit" : "Payment");
  const dueNowCents = Number(confirmedBooking?.payment?.dueNowCents || 0);
  const isComplimentaryPayment = dueNowCents === 0 || String(paymentLabel).toLowerCase() === "complimentary";
  const paymentMarkup = isComplimentaryPayment
    ? `<span class="se-summary-cost-badge se-confirmation-complimentary-badge">Complimentary</span>`
    : renderValueLines(getPaymentLines(paymentLabel));
  const paidTodayLabel = !isComplimentaryPayment && dueNowCents > 0
    ? `$${(dueNowCents / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
    : "";
  const paidTodayMarkup = paidTodayLabel
    ? `<div class="se-summary-row">
        <span class="se-summary-row-label">Paid Today</span>
        <span class="se-summary-row-value">${paidTodayLabel}</span>
      </div>`
    : "";
  // Installment plan: list the scheduled payments so the guest leaves this
  // page knowing exactly what is charged when.
  const installments = Array.isArray(confirmedBooking?.payment?.installments)
    ? confirmedBooking.payment.installments
    : [];
  const paymentCount = Number(confirmedBooking?.payment?.paymentCount || installments.length + 1);
  const scheduleMarkup = !isComplimentaryPayment && installments.length
    ? `<div class="se-summary-row">
        <span class="se-summary-row-label">Upcoming Payments</span>
        <span class="se-summary-row-value">${renderValueLines(installments.map((item) => {
          const amount = `$${(Number(item.amountCents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
          const date = new Date(String(item.dueAt || ""));
          const dateLabel = Number.isNaN(date.getTime()) ? "" : date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "America/Chicago" });
          return `Payment ${item.seq} of ${paymentCount}: ${amount}${dateLabel ? ` on ${dateLabel}` : ""}${String(item.status || "") === "paid" ? " (paid)" : ""}`;
        }))}</span>
      </div>`
    : "";

  const selectedAddOnItems = confirmedBooking
    ? (Array.isArray(confirmedBooking.addOns) ? confirmedBooking.addOns : [])
    : selectedAddOns
    .map(id => addOnCatalog.find(a => a?.id === id))
    .filter(Boolean);
  const fallbackStayTimes = getFallbackStayTimes(selectedAddOnItems);
  const checkInTimeLabel = confirmedBooking?.checkInTimeLabel || fallbackStayTimes.checkInTimeLabel;
  const checkOutTimeLabel = confirmedBooking?.checkOutTimeLabel || fallbackStayTimes.checkOutTimeLabel;

  // Most-expensive add-on first (unknown/TBD prices sink to the bottom),
  // matching the checkout page's cost breakdown ordering.
  const addOnPriceForSort = (a) => {
    const total = Number(a?.totalPrice);
    if (Number.isFinite(total)) return total;
    const catalogPrice = Number(a?.price);
    return Number.isFinite(catalogPrice) ? catalogPrice : -1;
  };
  const sortedAddOnItems = [...selectedAddOnItems].sort((a, b) => addOnPriceForSort(b) - addOnPriceForSort(a));

  // The guest's pop-up selections, keyed by add-on id: prefer what the API
  // stored on the booking, fall back to this session's local state.
  const localAddOnMeta = SEBooking.get("addOnMeta") || {};
  const getAddOnMeta = (addOn) => (
    (addOn?.meta && typeof addOn.meta === "object" && Object.keys(addOn.meta).length ? addOn.meta : null)
    || localAddOnMeta[addOn?.id]
    || null
  );

  const addOnsMarkup = sortedAddOnItems.length
    ? `
      <div class="se-summary-row">
        <span class="se-summary-row-label">Add-Ons</span>
        <span class="se-summary-row-value">${sortedAddOnItems.map((addOn) => {
          const title = addOn.title || addOn.itineraryTitle || addOn.id;
          const note = formatAddOnMetaNote(getAddOnMeta(addOn));
          return `<span class="se-summary-value-line">${escapeHtml(title)}</span>`
            + (note ? `<span class="se-summary-value-subnote">${escapeHtml(note)}</span>` : "");
        }).join("")}</span>
      </div>`
    : "";

  // ── "Share with Your Group" receipt context ───────────────────────────────
  // The receipt endpoint accepts the same identifiers as the confirmation
  // lookup: the Stripe session id and/or the booking reference.
  const shareParams = new URLSearchParams(window.location.search);
  const shareSessionId = shareParams.get("session_id") || "";
  const shareBookingReference = (bookingReference !== "—" && bookingReference)
    || shareParams.get("booking_reference")
    || String(SEBooking.get("pendingBookingReference") || "");
  const receiptQuery = new URLSearchParams();
  if (shareSessionId) receiptQuery.set("session_id", shareSessionId);
  if (shareBookingReference) receiptQuery.set("booking_reference", shareBookingReference);
  const canShareReceipt = Boolean(shareSessionId || shareBookingReference);
  const shareMarkup = canShareReceipt ? `
      <div class="se-confirmation-share">
        <button class="se-btn se-confirmation-btn" id="se-share-group" type="button">Share with Your Group</button>
      </div>
      ` : "";

  // ── Countdown banner ──────────────────────────────────────────────────────
  const countdownMarkup = (() => {
    if (!displayCheckIn) return "";
    const daysLeft = daysUntilLocal(displayCheckIn);
    if (daysLeft < 0) return "";

    const createdAtMs = Number(confirmedBooking?.createdAtMs) || 0;
    const [cy, cm, cd] = displayCheckIn.split("-").map(Number);
    const checkInMs = new Date(cy, cm - 1, cd).getTime();
    let progress;
    if (createdAtMs > 0 && checkInMs > createdAtMs) {
      progress = (Date.now() - createdAtMs) / (checkInMs - createdAtMs);
    } else {
      const horizon = 365;
      progress = (horizon - daysLeft) / horizon;
    }
    progress = Math.max(0, Math.min(1, progress));

    const progressBar = `
      <div class="se-countdown-progress">
        <div class="se-countdown-track" aria-hidden="true">
          <div class="se-countdown-fill"></div>
          <span class="se-countdown-marker"></span>
        </div>
        <div class="se-countdown-endpoints" aria-hidden="true">
          <span class="se-countdown-endpoint">Booked</span>
          <span class="se-countdown-endpoint">Arrival</span>
        </div>
      </div>`;

    if (daysLeft === 0) {
      return `
        <div class="se-countdown se-countdown--today" role="group" aria-label="Today is your check-in day" style="--se-countdown-progress:1">
          <div class="se-countdown-headline">Today's the day!</div>
          ${progressBar}
        </div>`;
    }

    const unit = daysLeft === 1 ? "Day" : "Days";
    return `
      <div class="se-countdown" role="group" aria-label="${daysLeft} ${unit.toLowerCase()} until arrival" style="--se-countdown-progress:${progress.toFixed(4)}">
        <div class="se-countdown-number">${daysLeft}</div>
        <div class="se-countdown-label">${unit} Until Arrival</div>
        ${progressBar}
      </div>`;
  })();

  // ── Render ─────────────────────────────────────────────────────────────────
  root.innerHTML = `
    <div class="se-confirmation-hero">
      <div class="se-confirmation-check" aria-hidden="true">
        <svg viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
          <circle cx="24" cy="24" r="23" stroke="currentColor" stroke-width="1.5" opacity=".35"/>
          <polyline points="13,25 21,33 35,16" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
      </div>
      <div class="se-head">
        <h2>You're officially booked!</h2>
        <p class="se-sub">We are excited to host you${firstName ? `, ${firstName}` : ""}.</p>
        ${email
          ? `<p class="se-confirmation-email-note">A confirmation email has been sent to <strong>${email}</strong> to finalize your reservation.</p>`
          : `<p class="se-confirmation-email-note">A confirmation email is on its way to finalize your reservation — check your inbox shortly.</p>`
        }
      </div>
    </div>

    <div class="se-summary-sections">
      ${countdownMarkup}
      <div class="se-card se-summary-card">
        <div class="se-summary-section-label">Reservation Summary</div>
        <div class="se-summary-row">
          <span class="se-summary-row-label">Booking Reference</span>
          <span class="se-summary-row-value">${escapeHtml(bookingReference)}</span>
        </div>
        <div class="se-summary-row">
          <span class="se-summary-row-label">Guest</span>
          <span class="se-summary-row-value">${fullName}</span>
        </div>
        <div class="se-summary-row">
          <span class="se-summary-row-label">${stayRowLabel}</span>
          <span class="se-summary-row-value">${escapeHtml(stayRowValue)}</span>
        </div>
        <div class="se-summary-row">
          <span class="se-summary-row-label">Check-In</span>
          <span class="se-summary-row-value">${escapeHtml(checkInLabel)}<em class="se-summary-cost-label-note se-summary-row-time">${escapeHtml(checkInTimeLabel)}</em></span>
        </div>
        <div class="se-summary-row">
          <span class="se-summary-row-label">Check-Out</span>
          <span class="se-summary-row-value">${escapeHtml(checkOutLabel)}<em class="se-summary-cost-label-note se-summary-row-time">${escapeHtml(checkOutTimeLabel)}</em></span>
        </div>
        <div class="se-summary-row">
          <span class="se-summary-row-label">Duration</span>
          <span class="se-summary-row-value">${nights} night${nights !== 1 ? "s" : ""}</span>
        </div>
        <div class="se-summary-row">
          <span class="se-summary-row-label">Group</span>
          <span class="se-summary-row-value">${escapeHtml(guestsLabel)}</span>
        </div>
        ${addOnsMarkup}
        <div class="se-summary-row">
          <span class="se-summary-row-label">Payment</span>
          <span class="se-summary-row-value">${paymentMarkup}</span>
        </div>
        ${paidTodayMarkup}
        ${scheduleMarkup}
      </div>

    </div>

    <div class="se-confirmation-footer">
      ${shareMarkup}
      ${chefWaitlistOptIn ? `
      <div class="se-confirmation-newsletter se-confirmation-chef-wl">
        <p class="se-confirmation-newsletter-heading">You're interested in our Private Chef dinners.</p>
        <p class="se-confirmation-newsletter-body">Reservations open in 2027. Join the waitlist to learn more about the experience and be first in line the moment it opens.</p>
        <a class="se-btn se-confirmation-btn" href="/waitlist?interest=chef-dinner" id="se-chef-waitlist">Join the Private Chef Waitlist</a>
      </div>
      ` : ""}
      <div class="se-confirmation-card">
        <img src="/images/lodge/thumb/lodge-dusk-lights.jpg" alt="" loading="lazy">
        <div class="se-confirmation-card-in">
          <p class="se-confirmation-card-title">Stay in the loop</p>
          <p class="se-confirmation-card-sub">Insider tips and first look at new dates</p>
          <a class="se-confirmation-card-btn" href="https://www.schliesmannestates.com/newsletter" id="se-stay-tuned">Join the Newsletter <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></a>
        </div>
      </div>
      <a class="se-btn se-confirmation-btn se-confirmation-btn--ghost" href="https://www.schliesmannestates.com" id="se-back-home">Back to Home</a>
      <p class="se-sub se-confirmation-contact">Questions? Reach us at <a class="se-confirmation-link" href="mailto:support@schliesmannestates.com">support@schliesmannestates.com</a></p>
    </div>
  `;

  // ── Animate countdown progress fill on next frame ─────────────────────────
  const countdownEl = root.querySelector(".se-countdown");
  if (countdownEl) {
    requestAnimationFrame(() => {
      requestAnimationFrame(() => countdownEl.classList.add("is-active"));
    });
  }

  // ── "Share with Your Group": share (or download) the receipt PDF ─────────
  const shareButton = document.getElementById("se-share-group");
  if (shareButton) {
    const receiptFilename = shareBookingReference
      ? `Receipt-${shareBookingReference}-NickLakeLodge.pdf`
      : "Receipt-NickLakeLodge.pdf";

    const fetchReceiptBlob = async () => {
      const resp = await fetch(`${CHECKOUT_API_BASE}/public/reservation-receipt?${receiptQuery.toString()}`);
      if (!resp.ok) throw new Error(`Receipt request failed with HTTP ${resp.status}`);
      return resp.blob();
    };

    const downloadReceiptBlob = (blob) => {
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = receiptFilename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    };

    // Start building the PDF as soon as the page renders so the share sheet
    // can open right away on tap (Safari drops the share permission when the
    // click handler spends too long fetching first).
    let receiptBlobPromise = fetchReceiptBlob().catch(() => null);

    shareButton.addEventListener("click", async () => {
      const originalText = shareButton.textContent;
      shareButton.disabled = true;
      shareButton.textContent = "Preparing your breakdown...";
      try {
        let blob = await receiptBlobPromise;
        if (!blob) {
          receiptBlobPromise = fetchReceiptBlob().catch(() => null);
          blob = await receiptBlobPromise;
        }
        if (!blob) throw new Error("Receipt PDF unavailable");

        const file = new File([blob], receiptFilename, { type: "application/pdf" });
        if (navigator.canShare && navigator.canShare({ files: [file] })) {
          try {
            await navigator.share({ files: [file], title: "Nick Lake Lodge Reservation" });
          } catch (error) {
            // Guest closed the share sheet: do nothing. Anything else: fall
            // back to a plain download so they still get the PDF.
            if (error?.name !== "AbortError") downloadReceiptBlob(blob);
          }
        } else {
          downloadReceiptBlob(blob);
        }
      } catch (error) {
        console.warn("Unable to share the reservation receipt:", error);
      } finally {
        shareButton.disabled = false;
        shareButton.textContent = originalText;
      }
    });
  }

  // ── Wire "Stay Tuned" to reset state then navigate ────────────────────────
  document.getElementById("se-stay-tuned")?.addEventListener("click", (e) => {
    e.preventDefault();
    SEBooking.reset();
    window.location.href = "https://www.schliesmannestates.com/newsletter";
  });

  document.getElementById("se-back-home")?.addEventListener("click", (e) => {
    e.preventDefault();
    SEBooking.reset();
    window.location.href = "https://www.schliesmannestates.com";
  });

  // ── Clear booking state now that we've read everything ────────────────────
  SEBooking.reset();
};

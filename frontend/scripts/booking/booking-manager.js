/**
 * GLOBAL MANAGER FOR BOOKING PROCESS
 */

const SE_BOOKING_INITIAL_STATE = Object.freeze({
  season: null,
  package: null,
  adults: null,
  children: null,
  guests: null,
  pets: null,
  addOns: null,
  addOnCatalog: null,
  addOnMeta: null,
  checkIn: null,
  checkOut: null,
  pricingQuote: null,
  pricingBreakdown: null,
  promoCode: null,
  promoAutoAdvance: null,
  paymentOption: null,
  customer: null,
  pendingBookingReference: null,
  week_id: null,
  holdStartedAt: null,
  holdPackage: null,
  lastActivityAt: null,
  furthestStep: 1
});

window.SEBooking = {
  state: getInitialBookingState(),
  pageTitleRowsPromise: null,
  pageTitleRows: null,
  sessionTimeoutInterval: null,
  inactivityTrackingBound: false,
  lastActivityWriteAt: 0,
  navigationIntentBound: false,
  internalNavigationInProgress: false,
  internalNavigationResetTimer: null,
  bookingLoaderHideTimer: null,

  stepConfig: [
    // Season picker restored 2026-09-19 now that two windows are open (Winter
    // 2026/27 and Summer 2027). The package step stays hidden (not deleted):
    // every open season books the Signature package straight off the Hostaway
    // calendar. Re-add a select-package entry here when packages return.
    { key: "select-season", label: "Season", href: "/select-season" },
    { key: "group-details", label: "Group Details", href: "/group-details" },
    { key: "select-availability", label: "Availability", href: "/select-availability" },
    { key: "reservation-details", label: "Preview", href: "/reservation-details" },
    { key: "reservation-summary", label: "Review", href: "/reservation-summary" }
  ],

  load() {
    const stored = sessionStorage.getItem("se_booking");
    if (!stored) {
      this.state = getInitialBookingState();
      this.hydrateContextFromUrl();
      return;
    }

    try {
      this.state = {
        ...getInitialBookingState(),
        ...JSON.parse(stored)
      };
    } catch (error) {
      console.warn("Invalid booking session data; resetting booking state.", error);
      this.state = getInitialBookingState();
      this.save();
    }

    this.state.furthestStep = this.normalizeStepIndex(this.state.furthestStep || 1);
    this.hydrateContextFromUrl();
  },

  save() {
    sessionStorage.setItem("se_booking", JSON.stringify(this.state));
  },

  set(key, value) {
    this.state[key] = value;
    this.save();
    window.dispatchEvent(new CustomEvent("se-booking-change", { detail: { key, value } }));
  },

  get(key) {
    return this.state[key];
  },

  hydrateContextFromUrl() {
    const params = getBookingSearchParams();
    if (!params) return;

    const season = normalizeBookingSeason(params.get("season"));
    const packageId = normalizeBookingPackage(params.get("package"));
    let changed = false;

    if (season && season !== this.state.season) {
      this.state.season = season;
      changed = true;
    }

    if (packageId && packageId !== this.state.package) {
      this.state.package = packageId;
      changed = true;
    }

    // Last Stay of the Season deep links: /group-details?checkin=...&checkout=...&promo=...
    // A valid, unexpired code locks the stay's dates into the booking state so
    // the availability step can auto-advance past date selection. Invalid,
    // mismatched, or expired links fall through to the normal flow at rack.
    const promoStay = findPromoStay(
      params.get("promo"),
      params.get("checkin"),
      params.get("checkout")
    );
    if (promoStay && !isPromoWindowClosed(promoStay)) {
      const stayChanged = this.state.promoCode !== promoStay.code ||
        this.state.checkIn !== promoStay.checkIn ||
        this.state.checkOut !== promoStay.checkOut;
      if (stayChanged) {
        this.state.promoCode = promoStay.code;
        this.state.checkIn = promoStay.checkIn;
        this.state.checkOut = promoStay.checkOut;
        this.state.pricingQuote = null;
        this.state.pricingBreakdown = null;
        this.state.week_id = null;
      }
      // Re-arm on EVERY open of the link, not only when the stay changed: a
      // browser that already holds this stay from an earlier visit (the flag
      // was consumed then) must still skip the calendar on a re-click, or a
      // reserved 2027 stay lands on a 2026 calendar and reads as sold out.
      if (stayChanged || !this.state.promoAutoAdvance) {
        this.state.promoAutoAdvance = true;
        changed = true;
      }
    }

    if (changed) this.save();
  },

  // The active promo stay, or null. Only returns a stay while the code is
  // still valid AND the locked dates in state still match the stay exactly —
  // any manual date change kills the promo.
  getActivePromo() {
    const stay = getPromoStayByCode(this.state.promoCode);
    if (!stay || isPromoWindowClosed(stay)) return null;
    if (this.state.checkIn !== stay.checkIn || this.state.checkOut !== stay.checkOut) return null;
    return stay;
  },

  clearPromo() {
    if (!this.state.promoCode && !this.state.promoAutoAdvance) return;
    this.state.promoCode = null;
    this.state.promoAutoAdvance = null;
    this.save();
  },

  getBookingContext(overrides = {}) {
    const season = normalizeBookingSeason(overrides.season ?? this.state.season);
    const packageId = normalizeBookingPackage(overrides.package ?? overrides.packageId ?? this.state.package);
    return { season, packageId };
  },

  setBookingContext(context = {}) {
    const season = normalizeBookingSeason(context.season);
    const packageId = normalizeBookingPackage(context.package ?? context.packageId);
    let changed = false;

    if (season && season !== this.state.season) {
      this.state.season = season;
      changed = true;
    }

    if (packageId && packageId !== this.state.package) {
      this.state.package = packageId;
      changed = true;
    }

    if (changed) {
      this.save();
      window.dispatchEvent(new CustomEvent("se-booking-change", { detail: { context: this.getBookingContext() } }));
    }
  },

  buildBookingUrl(pathname, params = {}) {
    const url = new URL(pathname || "/", window.location.origin);
    const context = this.getBookingContext(params);

    if (context.season) url.searchParams.set("season", context.season);
    if (context.packageId) url.searchParams.set("package", context.packageId);

    Object.entries(params || {}).forEach(([key, value]) => {
      if (["season", "package", "packageId"].includes(key)) return;
      if (value === undefined || value === null || value === "") return;
      url.searchParams.set(key, String(value));
    });

    return url.pathname + (url.search ? url.search : "");
  },

  // Season of a stay from its check-in date (Adam's windows, 2026-09-11):
  // Summer May 1 - Sep 14, Fall Sep 15 - Nov 30, Winter Dec 1 - Mar 31.
  // April sits in no window and falls back to summer. Mirrors the booking
  // API's getSeasonForCheckIn, which has the final say at checkout.
  getSeasonForDate(value) {
    let month = 0;
    let day = 0;
    if (value instanceof Date && !Number.isNaN(value.getTime())) {
      month = value.getMonth() + 1;
      day = value.getDate();
    } else {
      const [, m, d] = String(value || "").split("-").map(Number);
      month = m || 0;
      day = d || 0;
    }
    if (!month || !day) return "";
    const md = month * 100 + day;
    if (md >= 501 && md <= 914) return "summer";
    if (md >= 915 && md <= 1130) return "fall";
    if (md >= 1201 || md <= 331) return "winter";
    return "summer";
  },

  // Season label with the year of the STAY (from the check-in in state), so
  // a 2027 booking reads "Summer 2027" everywhere, not the current season.
  getSeasonLabel(season = this.state.season, checkIn = this.state.checkIn) {
    const normalized = normalizeBookingSeason(season);
    if (!normalized) return "";
    const [y, m] = String(checkIn || "").split("-").map(Number);
    if (!y) return SEASON_LABELS[normalized];
    const year = normalized === "winter" && m && m <= 3 ? y - 1 : y;
    if (normalized === "summer") return `Summer ${year}`;
    if (normalized === "fall") return `Fall ${year}`;
    return `Winter ${year} / ${String(year + 1).slice(-2)}`;
  },

  getPackageLabel(packageId = this.state.package) {
    const normalized = normalizeBookingPackage(packageId);
    return normalized ? PACKAGE_LABELS[normalized] : "";
  },

  isSummerSeason(season = this.state.season) {
    return normalizeBookingSeason(season) === "summer";
  },

  // Booking steps call this to guarantee a context exists. The season comes
  // from the picker (step 1); a guest arriving on a deep link with dates
  // already locked (promo / held stay) gets the season of that check-in, and
  // anything else defaults to summer. The package is always Signature while
  // the package step is hidden, and its feature groups are seeded so the
  // reservation summary still shows the perks. The availability step
  // re-derives the season from the final check-in date either way.
  ensureDirectBookingContext() {
    const context = this.getBookingContext();
    if (context.season && context.packageId) return context;

    const promo = this.getActivePromo();
    const seededSeason = promo && promo.checkIn ? this.getSeasonForDate(promo.checkIn) : "";

    this.setBookingContext({
      season: context.season || seededSeason || "summer",
      packageId: context.packageId || "signature"
    });

    if (!this.get("packageFeatureGroups")) {
      this.set("packageFeatureGroups", [
        {
          label: "ESSENTIALS",
          features: ["Family Lodging", "Coach House & Hot Tub", "SE Clean Guarantee"]
        },
        {
          label: "SIGNATURE PACKAGE PERKS",
          features: ["Self-Guided Fishing"]
        }
      ]);
    }

    return this.getBookingContext();
  },

  // Direct-booking seasons: lodging priced off the live Hostaway calendar,
  // package screen skipped, guest-facing labels lead with the season. Every
  // season is direct now (Summer + Fall 2026, Winter 2026/27, Summer 2027).
  isDirectSeason(season = this.state.season) {
    return ["summer", "fall", "winter"].includes(normalizeBookingSeason(season));
  },

  getGuestStayLabel(context = {}) {
    const { season, packageId } = this.getBookingContext(context);
    const seasonLabel = this.getSeasonLabel(season);

    if (this.isDirectSeason(season)) return seasonLabel ? `${seasonLabel} Stay` : "Seasonal Stay";

    const packageLabel = this.getPackageLabel(packageId);
    if (seasonLabel && packageLabel) return `${seasonLabel} ${packageLabel} Package`;
    if (seasonLabel) return `${seasonLabel} Stay`;
    if (packageLabel) return `${packageLabel} Package`;
    return "Reservation";
  },

  getInternalStayLabel(context = {}) {
    const { season, packageId } = this.getBookingContext(context);
    const seasonLabel = this.getSeasonLabel(season);
    const packageLabel = this.getPackageLabel(packageId);
    return [seasonLabel, packageLabel ? `${packageLabel} Package` : ""].filter(Boolean).join(" / ") || "Reservation";
  },

  normalizeStepIndex(stepIndex) {
    const maxIndex = this.stepConfig.length;
    const parsed = Number(stepIndex);
    if (!Number.isFinite(parsed)) return 1;
    return Math.min(Math.max(Math.trunc(parsed), 1), maxIndex);
  },

  getStepIndex(stepKey) {
    const index = this.stepConfig.findIndex(step => step.key === stepKey);
    return index >= 0 ? index + 1 : 1;
  },

  markStepReached(stepKey) {
    const stepIndex = this.getStepIndex(stepKey);
    if (stepIndex > this.normalizeStepIndex(this.state.furthestStep || 1)) {
      this.set("furthestStep", stepIndex);
      return;
    }

    this.state.furthestStep = this.normalizeStepIndex(this.state.furthestStep || 1);
    this.save();
  },

  renderStepTrail(currentStepKey) {
    const trailEl = document.querySelector(".se-step-trail");
    if (!trailEl) return;

    const currentStepIndex = this.getStepIndex(currentStepKey);
    const furthestStep = Math.max(
      this.normalizeStepIndex(this.state.furthestStep || 1),
      currentStepIndex
    );

    trailEl.innerHTML = this.stepConfig
      .filter((_, index) => index < furthestStep)
      .map((step, index, visibleSteps) => {
        const stepIndex = index + 1;
        const isCurrent = step.key === currentStepKey;
        const className = isCurrent ? "se-trail-active" : "se-trail-done";
        const href = isCurrent ? "" : step.href;
        const labelHtml = formatStepTrailLabel(this.getStepLabel(step));
        const itemHtml = `<a class="${className}" href="${href}">${labelHtml}</a>`;

        if (index === visibleSteps.length - 1) return itemHtml;
        const breakHtml = index === 2 ? `<span class="se-trail-break" aria-hidden="true"></span>` : "";
        return `${itemHtml}<span class="se-trail-sep" aria-hidden="true">›</span>${breakHtml}`;
      })
      .join("");
  },

  getStepLabel(step) {
    if (step?.key === "reservation-details") {
      return this.state.package === "signature" ? "Add Ons" : "Preview";
    }

    return step?.label || "";
  },

  clear(keys = []) {
    keys.forEach(k => {
      this.state[k] = null;
    });
    this.save();
    window.dispatchEvent(new CustomEvent("se-booking-change", { detail: { keys } }));
  },

  reset() {
    sessionStorage.removeItem("se_booking");
    this.state = getInitialBookingState();
    this.stopSessionTimeouts();
    window.dispatchEvent(new CustomEvent("se-booking-change", { detail: { reset: true } }));
  },

  markInternalNavigation(targetUrl = "") {
    if (!this.isInternalBookingNavigationTarget(targetUrl)) return false;

    this.internalNavigationInProgress = true;
    this.showBookingLoader();
    if (this.internalNavigationResetTimer) {
      clearTimeout(this.internalNavigationResetTimer);
    }

    // If navigation is canceled, drop the flag so a later tab close can still clean up.
    this.internalNavigationResetTimer = window.setTimeout(() => {
      this.internalNavigationInProgress = false;
      this.internalNavigationResetTimer = null;
    }, 1500);

    return true;
  },

  navigateTo(targetUrl = "") {
    if (
      this.isInternalBookingNavigationTarget(targetUrl) &&
      typeof window.SERenderBookingRoute === "function" &&
      window.SERenderBookingRoute(targetUrl)
    ) {
      return;
    }

    this.markInternalNavigation(targetUrl);
    window.location.href = targetUrl;
  },

  ensureBookingLoader() {
    this.ensureBookingLoaderStyles();

    let loader = document.getElementById("se-loader");
    if (loader) return loader;

    loader = document.createElement("div");
    loader.id = "se-loader";
    loader.setAttribute("aria-hidden", "true");
    loader.innerHTML = `
      <img src="/images/brand/schliesmann-estates-icon-white.png" alt="" id="se-loader-logo">
    `;
    (document.body || document.documentElement).appendChild(loader);
    return loader;
  },

  ensureBookingLoaderStyles() {
    if (document.getElementById("se-loader-critical-styles")) return;

    const style = document.createElement("style");
    style.id = "se-loader-critical-styles";
    style.textContent = `
      #se-loader{position:fixed;top:calc(env(safe-area-inset-top,0px) * -1);right:0;bottom:calc(env(safe-area-inset-bottom,0px) * -1);left:0;width:100vw;min-height:calc(100dvh + env(safe-area-inset-top,0px) + env(safe-area-inset-bottom,0px));height:calc(100dvh + env(safe-area-inset-top,0px) + env(safe-area-inset-bottom,0px));padding:env(safe-area-inset-top,0px) env(safe-area-inset-right,0px) env(safe-area-inset-bottom,0px) env(safe-area-inset-left,0px);box-sizing:border-box;background:#1E271D;display:flex;align-items:center;justify-content:center;z-index:999999;opacity:1;transition:opacity .6s ease;touch-action:none;overscroll-behavior:contain;}
      #se-loader.se-loader-hidden{opacity:0;pointer-events:none;}
      #se-loader-logo{width:80px;height:auto;animation:se-spin 2s ease-in-out infinite;}
      .se-loader-active,.se-loader-active body{overflow:hidden;background:#1E271D;overscroll-behavior:none;}
      @keyframes se-spin{0%{transform:rotate(0deg) scale(1);opacity:.7;}50%{transform:rotate(180deg) scale(1.05);opacity:1;}100%{transform:rotate(360deg) scale(1);opacity:.7;}}
    `;
    document.head.appendChild(style);
  },

  showBookingLoader() {
    sessionStorage.setItem("se-booking-loader", "1");

    if (this.bookingLoaderHideTimer) {
      clearTimeout(this.bookingLoaderHideTimer);
      this.bookingLoaderHideTimer = null;
    }

    const loader = this.ensureBookingLoader();
    loader.style.display = "flex";
    loader.style.opacity = "1";
    loader.classList.remove("se-loader-hidden");
    document.documentElement.classList.add("se-loader-active");
    document.documentElement.classList.add("se-booking-preload");
  },

  hideBookingLoader() {
    sessionStorage.removeItem("se-booking-loader");

    const loader = document.getElementById("se-loader");
    if (!loader) return;

    loader.style.opacity = "";
    loader.classList.add("se-loader-hidden");
    document.documentElement.classList.remove("se-loader-active");
    document.documentElement.classList.remove("se-booking-preload");

    if (this.bookingLoaderHideTimer) {
      clearTimeout(this.bookingLoaderHideTimer);
    }

    this.bookingLoaderHideTimer = window.setTimeout(() => {
      if (loader.classList.contains("se-loader-hidden")) {
        loader.style.display = "none";
      }
      this.bookingLoaderHideTimer = null;
    }, 650);
  },

  async waitForBookingStepReady() {
    await waitWithTimeout(window.SE_BOOKING_ASSETS_READY, 2500);
    await waitWithTimeout(document.fonts?.ready, 1200);
    await waitForAnimationFrames(2);
    await waitForDelay(120);
    await waitForAnimationFrames(1);
  },

  initSessionTimeouts(currentPath = window.location.pathname) {
    const HOLD_LIMIT_MS = 25 * 60 * 1000;
    const INACTIVITY_LIMIT_MS = 60 * 60 * 1000;
    const pageKey = this.getPageKeyFromPath(currentPath);

    if (!this.inactivityTrackingBound) {
      const handleActivity = () => {
        this.recordActivity();
      };

      ["pointerdown", "keydown", "touchstart", "scroll"].forEach((eventName) => {
        window.addEventListener(eventName, handleActivity, { passive: true });
      });

      document.addEventListener("visibilitychange", () => {
        if (document.visibilityState === "visible") {
          this.recordActivity();
        }
      });

      this.inactivityTrackingBound = true;
    }

    if (!this.navigationIntentBound) {
      document.addEventListener("click", (event) => {
        if (event.defaultPrevented) return;
        if (event.button !== 0) return;
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

        const link = event.target.closest("a[href]");
        if (!link) return;
        if (link.target && link.target !== "_self") return;
        if (link.hasAttribute("download")) return;

        if (
          this.isInternalBookingNavigationTarget(link.href) &&
          typeof window.SERenderBookingRoute === "function" &&
          window.SERenderBookingRoute(link.href)
        ) {
          event.preventDefault();
          return;
        }

        this.markInternalNavigation(link.href);
      }, true);

      this.navigationIntentBound = true;
    }

    if (!this.get("package")) {
      this.stopSessionTimeouts();
      return;
    }

    if (!Number.isFinite(Number(this.get("lastActivityAt")))) {
      this.recordActivity(true);
    }

    if (this.sessionTimeoutInterval) {
      clearInterval(this.sessionTimeoutInterval);
      this.sessionTimeoutInterval = null;
    }

    this.sessionTimeoutInterval = window.setInterval(() => {
      if (!this.get("package")) {
        this.stopSessionTimeouts();
        return;
      }

      const currentPageKey = this.getPageKeyFromPath(window.location.pathname);
      const holdStartedAt = Number(this.get("holdStartedAt"));
      const hasActiveHold = Number.isFinite(holdStartedAt) && holdStartedAt > 0;

      // The 25-minute "hold" no longer ends the session (the countdown is
      // gone); only the inactivity timeout below does.
      void hasActiveHold; void HOLD_LIMIT_MS;

      if (!this.shouldRunInactivityTimeout(currentPageKey)) {
        return;
      }

      const lastActivityAt = Number(this.get("lastActivityAt"));
      if (!Number.isFinite(lastActivityAt) || lastActivityAt <= 0) {
        this.recordActivity(true);
        return;
      }

      if (Date.now() - lastActivityAt >= INACTIVITY_LIMIT_MS) {
        this.showSessionTimeoutModal();
      }
    }, pageKey === "reservation-summary" ? 1000 : 5000);
  },

  stopSessionTimeouts() {
    if (!this.sessionTimeoutInterval) return;
    clearInterval(this.sessionTimeoutInterval);
    this.sessionTimeoutInterval = null;
  },

  recordActivity(force = false) {
    if (!this.get("package")) return;

    const now = Date.now();
    if (!force && now - this.lastActivityWriteAt < 15000) return;

    this.lastActivityWriteAt = now;
    this.set("lastActivityAt", now);
  },

  showSessionTimeoutModal() {
    if (document.querySelector(".se-timeout-overlay")) return;

    this.reset();

    const overlay = document.createElement("div");
    overlay.className = "se-timeout-overlay";
    overlay.innerHTML = `
      <div class="se-timeout-modal" role="dialog" aria-modal="true" aria-labelledby="se-timeout-title">
        <div class="se-timeout-divider"></div>
        <h2 class="se-timeout-title" id="se-timeout-title">No Rush — We'll Be Here</h2>
        <p class="se-timeout-body">Your session has ended, but your escape hasn't! Nick Lake Lodge will be ready and waiting whenever you are.</p>
        <button class="se-btn se-timeout-btn" id="se-timeout-cta">Return to Home</button>
        <div class="se-timeout-divider"></div>
      </div>
    `;
    document.body.appendChild(overlay);

    document.getElementById("se-timeout-cta").addEventListener("click", () => {
      window.location.href = "/";
    });
  },

  buildHoldBannerMarkup() {
    // The "Holding your reservation" countdown was removed (Adam, 2026-12-04):
    // nothing was actually held. Steps still call this, so it returns nothing.
    return "";
    const holdStartedAt = Number(this.get("holdStartedAt"));
    const holdPackage = this.get("holdPackage");
    if (!Number.isFinite(holdStartedAt) || holdStartedAt <= 0 || !holdPackage) return "";

    return `
      <div class="se-hold-banner" aria-live="polite">
        <svg class="se-hold-icon" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <circle cx="12" cy="12" r="9.5" stroke="currentColor" stroke-width="1.25"/>
          <path d="M12 7v5.25l3.25 2" stroke="currentColor" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>
        <span>Holding your reservation for <strong id="se-hold-countdown">--:--</strong> — book before it's gone!</span>
      </div>
    `;
  },

  startHoldBannerTimer() {
    if (this.holdBannerInterval) {
      clearInterval(this.holdBannerInterval);
      this.holdBannerInterval = null;
    }

    const countdownEl = document.getElementById("se-hold-countdown");
    if (!countdownEl) return;

    const holdStartedAt = Number(this.get("holdStartedAt"));
    if (!Number.isFinite(holdStartedAt) || holdStartedAt <= 0) return;

    const HOLD_MS = 25 * 60 * 1000;
    const self = this;

    function tick() {
      const el = document.getElementById("se-hold-countdown");
      if (!el) {
        clearInterval(self.holdBannerInterval);
        self.holdBannerInterval = null;
        return;
      }
      const remaining = Math.max(0, HOLD_MS - (Date.now() - holdStartedAt));
      const mins = Math.floor(remaining / 60000);
      const secs = Math.floor((remaining % 60000) / 1000);
      el.textContent = `${mins}:${secs.toString().padStart(2, "0")}`;
    }

    tick();
    this.holdBannerInterval = setInterval(tick, 1000);
  },

  shouldRunInactivityTimeout(pageKey) {
    return pageKey === "group-details" ||
      pageKey === "select-availability" ||
      pageKey === "reservation-details";
  },

  getPageKeyFromPath(pathname = "") {
    const normalized = String(pathname || "")
      .replace(/^\/|\/$/g, "")
      .trim();
    return normalized || "group-details";
  },

  isInternalBookingNavigationTarget(targetUrl = "") {
    if (!targetUrl) return false;

    try {
      const url = new URL(targetUrl, window.location.origin);
      if (url.origin !== window.location.origin) return false;

      const path = url.pathname.replace(/\/+$/, "") || "/";
      return [
        "/select-season",
        "/select-package",
        "/group-details",
        "/select-availability",
        "/reservation-details",
        "/reservation-summary",
      ].includes(path);
    } catch (error) {
      return false;
    }
  },

  async getPublishedPageTitles() {
    if (Array.isArray(this.pageTitleRows)) return this.pageTitleRows;
    if (this.pageTitleRowsPromise) return this.pageTitleRowsPromise;

    const apiBase = window.SE_PRICING_API_BASE || "https://se-pricing-api-000000000000.us-central1.run.app";
    const url = new URL(`${apiBase}/public/page-titles`);

    this.pageTitleRowsPromise = fetch(url.toString(), { method: "GET" })
      .then(async (resp) => {
        const data = await resp.json().catch(() => ({}));
        if (!resp.ok) {
          const message = data?.message || data?.error || `HTTP ${resp.status}`;
          throw new Error(message);
        }

        const rows = Array.isArray(data?.pageTitles) ? data.pageTitles : [];
        this.pageTitleRows = rows;
        return rows;
      })
      .catch((error) => {
        this.pageTitleRowsPromise = null;
        throw error;
      });

    return this.pageTitleRowsPromise;
  },

  async getPageCopy(options = {}) {
    const {
      stepKey = "",
      variantKey = "",
      fallbackTitle = "",
      fallbackSubtitle = "",
      fallbackDocumentTitle = "",
      tokens = {},
    } = options;

    try {
      const rows = await this.getPublishedPageTitles();
      const row = findPageCopyRow(rows, stepKey, variantKey);

      return {
        title: interpolatePageCopy(resolvePageCopyValue(row?.title, fallbackTitle), tokens),
        subtitle: interpolatePageCopy(resolvePageCopyValue(row?.subtitle, fallbackSubtitle), tokens),
        documentTitle: interpolatePageCopy(resolvePageCopyValue(row?.document_title, fallbackDocumentTitle), tokens),
      };
    } catch (error) {
      console.warn(`Page copy lookup failed for ${stepKey}:`, error);
      return {
        title: interpolatePageCopy(fallbackTitle, tokens),
        subtitle: interpolatePageCopy(fallbackSubtitle, tokens),
        documentTitle: interpolatePageCopy(fallbackDocumentTitle, tokens),
      };
    }
  },

  buildStepHeadMarkup(copy = {}) {
    const title = formatBookingSheetTextHtml(copy?.title || "");
    const subtitle = formatBookingSheetTextHtml(copy?.subtitle || "", { preserveLineBreaks: true });
    return `
      <div class="se-head">
        <h2>${title}</h2>
        <p class="se-sub">${subtitle}</p>
      </div>
    `;
  },

  applyDocumentTitle(documentTitle) {
    const nextTitle = String(documentTitle || "").trim();
    if (nextTitle) {
      document.title = nextTitle;
    }
  },

  formatSheetTextHtml(value, options = {}) {
    return formatBookingSheetTextHtml(value, options);
  }
};

function getInitialBookingState() {
  return { ...SE_BOOKING_INITIAL_STATE };
}

const SEASON_LABELS = Object.freeze({
  summer: "Summer 2026",
  fall: "Fall 2026",
  winter: "Winter"
});

const PACKAGE_LABELS = Object.freeze({
  signature: "Signature",
  allInclusive: "All-Inclusive"
});

function normalizeBookingSeason(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (["summer", "fall", "winter"].includes(normalized)) return normalized;
  return "";
}

function normalizeBookingPackage(value) {
  const normalized = String(value || "").trim();
  if (["signature", "allInclusive"].includes(normalized)) return normalized;
  if (normalized.toLowerCase() === "allinclusive") return "allInclusive";
  return "";
}

// ── Last Stay of the Season (2026 close-out email campaign) ──────────────────
// Eleven fixed stays sold by coupon-coded deep links. The code never shows a
// price by itself: dates AND code must match a row exactly. The booking API
// holds the same table and is the only place the discount is actually applied,
// so tampering with the URL can change nothing about what gets charged.
// Codes run through the season: they expire end of day Thursday, October 1,
// 2026 (Central), the last promo check-in day.
const SE_PROMO_EXPIRES_AT_MS = Date.UTC(2026, 9, 2, 5, 0, 0); // Oct 2 05:00 UTC = the moment Oct 1 ends in CDT
const SE_PROMO_STAYS = Object.freeze([
  { code: "SE-LONG25", checkIn: "2026-08-25", checkOut: "2026-08-30", total: 3200 },
  { code: "SE-FULL14", checkIn: "2026-09-14", checkOut: "2026-09-20", total: 3675 },
  { code: "SE-FULL21", checkIn: "2026-09-21", checkOut: "2026-09-27", total: 3700 },
  { code: "SE-FULL28", checkIn: "2026-09-28", checkOut: "2026-10-04", total: 4250 },
  { code: "SE-AUG31",  checkIn: "2026-08-31", checkOut: "2026-09-03", total: 1700 },
  { code: "SE-WE27",   checkIn: "2026-08-27", checkOut: "2026-08-30", total: 2450 },
  { code: "SE-MW14",   checkIn: "2026-09-14", checkOut: "2026-09-16", total: 1400 },
  { code: "SE-WE17",   checkIn: "2026-09-17", checkOut: "2026-09-20", total: 2325 },
  { code: "SE-MW21",   checkIn: "2026-09-21", checkOut: "2026-09-23", total: 1375 },
  { code: "SE-WE24",   checkIn: "2026-09-24", checkOut: "2026-09-27", total: 2350 },
  { code: "SE-MW28",   checkIn: "2026-09-28", checkOut: "2026-09-30", total: 1475 },
  { code: "SE-WE01",   checkIn: "2026-10-01", checkOut: "2026-10-04", total: 2900 },
  // Giveaway winner: 3 comped nights. The published "price" IS the $250
  // cleaning fee, so the standard coupon math lands her at $250 plus tax.
  { code: "SE-GUESTA", checkIn: "2026-09-14", checkOut: "2026-09-17", total: 250, winner: "GuestA", cleaningFee: 250 },
  // Influencer collab (GuestE): 20% off the two-night rack ($2,695 -> $2,156),
  // plus complimentary Early Check-In only (the checkout coupon comps it
  // server-side; compEarlyCheckIn drives the display + preselection).
  { code: "SE-GUESTE", checkIn: "2026-10-02", checkOut: "2026-10-04", total: 2156, collab: "GuestE", compEarlyCheckIn: true },
  // Returning guest (GuestD): Labor Day weekend 2027 at her 2026 nightly rate
  // ($1,492 x 4 nights, cleaning included), one extra night. reservedStay lets
  // the calendar step honor these dates outside the season window shown and
  // under Hostaway's minimum stay; only a blocked night can refuse the link.
  // Her code carries its own expiry (end of day Sept 30, 2026, Central).
  { code: "SE-GUESTD27", checkIn: "2027-09-03", checkOut: "2027-09-07", total: 5968, guest: "GuestD", label: "Returning Guest Rate", reservedStay: true, expiresAtMs: Date.UTC(2026, 9, 1, 5, 0, 0) },
  // Returning guest (GuestC): one 6-night week in late Aug / early Sep 2027 at
  // her 2026 all-in rate ($6,450 for September, $7,095 for August, tax
  // included; total here is the pre-tax published price) with Early Check-In
  // and Late Check-Out included, pre-selected and shown as "Included". Three
  // codes, one per option; expire end of day Oct 31, 2026 (Central).
  { code: "SE-GUESTC-AUG23", checkIn: "2027-08-23", checkOut: "2027-08-29", total: 6725.12, guest: "GuestC", label: "Returning Guest Rate", reservedStay: true, compEarlyCheckIn: true, compLateCheckOut: true, compLabel: "Included", expiresAtMs: Date.UTC(2026, 10, 1, 5, 0, 0) },
  { code: "SE-GUESTC-AUG25", checkIn: "2027-08-25", checkOut: "2027-08-31", total: 6725.12, guest: "GuestC", label: "Returning Guest Rate", reservedStay: true, compEarlyCheckIn: true, compLateCheckOut: true, compLabel: "Included", expiresAtMs: Date.UTC(2026, 10, 1, 5, 0, 0) },
  { code: "SE-GUESTC-SEP8",  checkIn: "2027-09-08", checkOut: "2027-09-14", total: 6113.74, guest: "GuestC", label: "Returning Guest Rate", reservedStay: true, compEarlyCheckIn: true, compLateCheckOut: true, compLabel: "Included", expiresAtMs: Date.UTC(2026, 10, 1, 5, 0, 0) }
]);

function getPromoStayByCode(code) {
  const normalized = String(code || "").trim().toUpperCase();
  if (!normalized) return null;
  return SE_PROMO_STAYS.find(stay => stay.code === normalized) || null;
}

function findPromoStay(code, checkin, checkout) {
  const stay = getPromoStayByCode(code);
  if (!stay) return null;
  if (String(checkin || "").trim() !== stay.checkIn) return null;
  if (String(checkout || "").trim() !== stay.checkOut) return null;
  return stay;
}

// True when the given promo comps this add-on: compEarlyCheckIn comps Early
// Check-In, compLateCheckOut comps Late Check-Out. Name-matched with
// punctuation stripped so the sheet's id, title, and itinerary title all hit;
// mirrors isPromoCompedAddOn in the booking API.
function promoCompsAddOn(promo, addOn) {
  if (!promo || !addOn || !(promo.compEarlyCheckIn || promo.compLateCheckOut)) return false;
  const compact = [addOn.id, addOn.title, addOn.itineraryTitle]
    .filter(Boolean)
    .join(" ")
    .toLowerCase()
    .replace(/[^a-z]/g, "");
  if (promo.compEarlyCheckIn && compact.includes("earlycheckin")) return true;
  if (promo.compLateCheckOut && compact.includes("latecheckout")) return true;
  return false;
}

// What a comped add-on is called on the cards and the summary: "Included" for
// a returning-guest stay that carries it in the rate, "Complimentary" for a
// collab comp. Falls back to Complimentary.
function promoCompLabel(promo) {
  return promo && promo.compLabel ? String(promo.compLabel) : "Complimentary";
}

// A stay may carry its own expiresAtMs; everything else runs on the season-wide
// close date above.
function isPromoWindowClosed(stay, nowMs = Date.now()) {
  const expiresAtMs = Number.isFinite(stay?.expiresAtMs) ? stay.expiresAtMs : SE_PROMO_EXPIRES_AT_MS;
  return nowMs >= expiresAtMs;
}

function formatPromoStayDate(dateStr, withYear = false) {
  const [y, m, d] = String(dateStr || "").split("-").map(Number);
  if (!y || !m || !d) return "";
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    ...(withYear ? { year: "numeric" } : {})
  });
}

function formatPromoStayTotal(total) {
  return "$" + Number(total || 0).toLocaleString("en-US");
}

function getBookingSearchParams() {
  try {
    return new URLSearchParams(window.location.search || "");
  } catch (error) {
    return null;
  }
}

function formatStepTrailLabel(label) {
  return label;
}

function normalizePageCopyKey(value) {
  return String(value || "").trim().toLowerCase();
}

function resolvePageCopyValue(value, fallbackValue) {
  const normalizedValue = String(value || "").trim();
  return normalizedValue ? value : fallbackValue;
}

function findPageCopyRow(rows, stepKey, variantKey) {
  const normalizedStepKey = normalizePageCopyKey(stepKey);
  const normalizedVariantKey = normalizePageCopyKey(variantKey);
  const matchingRows = (rows || []).filter((row) =>
    normalizePageCopyKey(row?.step_key) === normalizedStepKey
  );

  if (!matchingRows.length) return null;

  return (
    matchingRows.find((row) => normalizePageCopyKey(row?.variant_key) === normalizedVariantKey) ||
    matchingRows.find((row) => !normalizePageCopyKey(row?.variant_key)) ||
    matchingRows[0]
  );
}

function interpolatePageCopy(template, tokens = {}) {
  return String(template || "").replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_, key) => {
    return Object.prototype.hasOwnProperty.call(tokens, key) ? String(tokens[key] ?? "") : "";
  });
}

function escapePageCopyHtml(value) {
  return String(value || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatBookingSheetTextHtml(value, options = {}) {
  const { preserveLineBreaks = false } = options;
  let html = escapePageCopyHtml(value).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  if (preserveLineBreaks) {
    html = html.replace(/\r?\n/g, "<br>");
  }
  return html;
}

function waitWithTimeout(promise, timeoutMs) {
  if (!promise || typeof promise.then !== "function") return Promise.resolve();

  return new Promise(resolve => {
    const timer = window.setTimeout(resolve, timeoutMs);
    promise.then(resolve, resolve).finally(() => {
      window.clearTimeout(timer);
    });
  });
}

// Frames never arrive while the tab is hidden (browsers pause
// requestAnimationFrame), which left the booking loader up until the guest
// came back to the tab. Fall back to a short timer so readiness never hangs
// on a frame.
function waitForAnimationFrames(count = 1) {
  return new Promise(resolve => {
    let settled = false;
    const fallback = window.setTimeout(() => {
      settled = true;
      resolve();
    }, 250 * Math.max(1, count));

    function step(remaining) {
      if (settled) return;
      if (remaining <= 0) {
        settled = true;
        window.clearTimeout(fallback);
        resolve();
        return;
      }

      window.requestAnimationFrame(() => step(remaining - 1));
    }

    step(count);
  });
}

function waitForDelay(delayMs) {
  return new Promise(resolve => {
    window.setTimeout(resolve, delayMs);
  });
}

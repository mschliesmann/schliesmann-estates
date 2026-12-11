window.stepSelectPackage = async function () {
  const API_BASE = window.SE_PRICING_API_BASE || "https://se-pricing-api-000000000000.us-central1.run.app";
  const DEFAULT_NIGHTS = 7;
  const PACKAGE_PRICE_IDS = {
    signature: "signature",
    allInclusive: "allInclusive"
  };
  const FALLBACK_PACKAGES = [
    {
      packageKey: "allInclusive",
      packageId: "allInclusive",
      displayOrder: 2,
      isActive: true,
      seasonKey: "summer",
      title: "All-Inclusive",
      subtitle: "The ultimate cabin escape — everything included for an unforgettable stay.",
      badgeText: "BEST VALUE",
      ctaLabel: "Select Package",
      bullets: [
        "Family Lodging",
        "Coach House & Hot Tub",
        "SE Clean Guarantee",
        "Family Photography",
        "Self-Guided Fishing",
        "Private Chef Dinner",
        "UTV Adventure",
        "Free Golf",
        "Backyard Olympics",
        "Grocery Delivery",
        "Concierge Services"
      ],
      featureGroups: [
        {
          label: "ESSENTIALS",
          features: [
            "Family Lodging",
            "Coach House & Hot Tub",
            "SE Clean Guarantee"
          ]
        },
        {
          label: "ALL-INCLUSIVE PACKAGE PERKS",
          features: [
            "Family Photography",
            "Self-Guided Fishing",
            "Private Chef Dinner",
            "UTV Adventure",
            "Free Golf",
            "Backyard Olympics",
            "Grocery Delivery",
            "Concierge Services"
          ]
        }
      ]
    },
    {
      packageKey: "signature",
      packageId: "signature",
      displayOrder: 1,
      isActive: true,
      seasonKey: "summer",
      title: "Signature",
      subtitle: "A cozy cabin retreat with picture-perfect moments to treasure.",
      badgeText: "",
      ctaLabel: "Select Package",
      bullets: [
        "Family Lodging",
        "Coach House & Hot Tub",
        "SE Clean Guarantee",
        "Self-Guided Fishing"
      ],
      featureGroups: [
        {
          label: "ESSENTIALS",
          features: [
            "Family Lodging",
            "Coach House & Hot Tub",
            "SE Clean Guarantee"
          ]
        },
        {
          label: "SIGNATURE PACKAGE PERKS",
          features: [
            "Self-Guided Fishing"
          ]
        }
      ]
    }
  ];
  const FEATURE_DETAILS = {
    lodging: {
      name: "Family & Pet Lodging",
      desc: "Nick Lake Lodge sleeps 16+ guests. The cabin has 4 bedrooms and a loft, and 4 bathrooms. Up to 2 pets stay free.",
      link: "https://www.schliesmannestates.com/nick-lake-lodge"
    },
    coachhouse: {
      name: "Coach House & Hot Tub",
      desc: "Exclusively for Nick Lake Lodge guests. The Coach House is a 4-season lakeside gathering space featuring a large dining area, lounge seating, and a recessed hot tub with panoramic lake views. Just steps away from Nick Lake Lodge.",
      link: "https://www.schliesmannestates.com/nick-lake-lodge"
    },
    squeakyclean: {
      name: "SE Squeaky Clean Guarantee",
      desc: "We guarantee the cabin will be thoroughly cleaned, staged, and detailed before your check-in. If you are unsatisfied, we will refund your cleaning fee. Just send us a picture so we can continue to improve!",
      link: null
    },
    chef: {
      name: "Onsite 5-Course Private Chef Dinner",
      desc: "Dinner on the house. A private 5-course dinner in the new Nick Lake Lodge Coach House, hosted by your private chef and team. Menus shift with the season and pull from local Northwoods farms.",
      link: "https://www.schliesmannestates.com/private-chef-experience"
    },
    utv: {
      name: "Family UTV Adventure",
      desc: "UTVs fueled, prepped, and delivered to the cabin when you're ready to ride. Pre-mapped routes across Wisconsin's Tuscobia Trail, with stops at our favorite Northwoods bars, restaurants, and scenic overlooks.",
      link: "https://www.schliesmannestates.com/utv-snowmobile"
    },
    golf: {
      name: "Complimentary Local Golf",
      desc: "One round per day for up to four players, two carts included. Your trip coordinator books the tee times. Choose between two courses, both about 15 minutes from the lodge.",
      link: null
    },
    photography: {
      name: "Professional Family Photography",
      desc: "A professional family photo session on the property, included with your stay. Perfect for your next holiday card or a proper family portrait. Edited photos land in a shared digital gallery after you head home.",
      link: null
    },
    backyard: {
      name: "Pre-Staged Backyard Olympics",
      desc: "Before your arrival, we fully stage the yard of outdoor games for a day of \"Backyard Olympics.\" Games include volleyball, spikeball, cornhole, beersby, and more. Team rules provided. Split up into 2 teams and compete for team gold!",
      link: null
    },
    grocery: {
      name: "Pre-Arrival Grocery Delivery and Fridge Stock",
      desc: "Shop online 48 hours before check-in. We handle the pickup, delivery, and stocking so your groceries and favorite bottles are waiting when you walk in. No coolers, no checkout lines.",
      link: null
    },
    concierge: {
      name: "Full Trip Dedicated Concierge Services",
      desc: "One person on call for your entire stay. Text or call your trip coordinator for dinner reservations, itinerary help, campfire setup, guided fishing, or anything else your group needs.",
      link: null
    },
    fishing: {
      name: "Self-Guided Fishing",
      desc: "Enjoy self-guided fishing access on Nick Lake with seasonal amenities including 2 14-foot fishing boats, 2 kayaks, and 1 canoe. Includes 4 poles, bait, and lake recommendations.",
      link: null
    }
  };
  const FEATURE_ALIASES = {
    "family lodging": "lodging",
    "family pet lodging": "lodging",
    "family and pet lodging": "lodging",
    "coach house hot tub": "coachhouse",
    "coach house hot tub access": "coachhouse",
    "se clean guarantee": "squeakyclean",
    "se squeaky clean guarantee": "squeakyclean",
    "private chef dinner": "chef",
    "onsite 5 course private chef dinner": "chef",
    "utv adventure": "utv",
    "full day utv adventure": "utv",
    "full day family utv adventure": "utv",
    "free golf": "golf",
    "complimentary local golf": "golf",
    "local golf access accommodations": "golf",
    "local golf access accomodations": "golf",
    "family photography": "photography",
    "professional photography session": "photography",
    "professional family photography": "photography",
    "backyard olympics": "backyard",
    "pre staged backyard olympics": "backyard",
    "pre staged yard games": "backyard",
    "grocery delivery": "grocery",
    "pre arrival grocery delivery stock": "grocery",
    "pre arrival grocery delivery and stock": "grocery",
    "pre arrival grocery delivery and fridge stock": "grocery",
    "concierge services": "concierge",
    "full trip dedicated concierge services": "concierge",
    "self guided fishing": "fishing"
  };
  const FEATURE_ICONS = {
    lodging: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21L12 4l9 17H3z"/><path d="M12 9l-3 6h6l-3-6z"/><line x1="16.5" y1="7.5" x2="16.5" y2="3.5"/><rect x="9.5" y="16" width="5" height="5"/></svg>',
    coachhouse: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M5 3.5q.6-1.2 0-2.5"/><path d="M9 3.5q.6-1.2 0-2.5"/><path d="M13 3.5q.6-1.2 0-2.5"/><path d="M17 3.5q.6-1.2 0-2.5"/><rect x="2" y="6" width="20" height="15" rx="2"/><line x1="2" y1="12" x2="22" y2="12"/><line x1="6" y1="12" x2="6" y2="19"/><line x1="9.5" y1="12" x2="9.5" y2="19"/><line x1="13" y1="12" x2="13" y2="19"/><line x1="16.5" y1="12" x2="16.5" y2="19"/></svg>',
    squeakyclean: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" stroke="none"><path d="M10 2l1.2 5.3L16.5 9l-5.3 1.2L10 15.5l-1.2-5.3L3.5 9l5.3-1.2L10 2z"/><path d="M19 13l.7 2.8L22.5 17l-2.8.7L19 20.5l-.7-2.8L15.5 17l2.8-.7L19 13z"/><path d="M5.5 17l.4 1.6 1.6.4-1.6.4-.4 1.6-.4-1.6-1.6-.4 1.6-.4.4-1.6z"/></svg>',
    chef: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="9" y1="2" x2="9" y2="8"/><line x1="12" y1="2" x2="12" y2="8"/><line x1="15" y1="2" x2="15" y2="8"/><line x1="9" y1="8" x2="15" y2="8"/><line x1="12" y1="8" x2="12" y2="22"/></svg>',
    utv: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="6" y1="3" x2="18" y2="3"/><line x1="6" y1="3" x2="4" y2="9"/><line x1="18" y1="3" x2="20" y2="9"/><path d="M8 6.5h8"/><rect x="3" y="9" width="18" height="5" rx="1"/><line x1="12" y1="9" x2="12" y2="14"/><circle cx="5.5" cy="18.5" r="3"/><circle cx="18.5" cy="18.5" r="3"/><line x1="8.5" y1="17" x2="15.5" y2="17"/></svg>',
    golf: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><line x1="12" y1="22" x2="12" y2="2"/><polyline points="12 2 20 7 12 12"/><ellipse cx="12" cy="21" rx="6" ry="1.5"/></svg>',
    photography: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/></svg>',
    backyard: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="17" r="5"/><circle cx="12" cy="17" r="2.5"/><path d="M12 12v-1.5"/><path d="M8.5 4l3.5 6.5 3.5-6.5"/></svg>',
    grocery: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z"/><line x1="3" y1="6" x2="21" y2="6"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>',
    concierge: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
    fishing: '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="14" cy="12" rx="6" ry="4"/><path d="M8 12L3 9v6l5-3z"/><circle cx="18" cy="11" r="1" fill="currentColor" stroke="none"/></svg>'
  };

  SEBooking.markStepReached("select-package");
  SEBooking.renderStepTrail("select-package");

  let loadedPackages = FALLBACK_PACKAGES;
  let previewDismissBound = false;
  let packageNavigationStarted = false;
  const pricePromiseByPackage = {};

  renderPackageCards(FALLBACK_PACKAGES);
  ensureFeatureModal();
  bindPackageCards();
  bindFeatureChips();
  await Promise.allSettled([
    renderPrices().catch(err => console.warn("select-package price render failed:", err)),
    refreshPageCopy().catch(err => console.warn("select-package copy render failed:", err)),
    refreshDynamicPackages().catch(err => console.warn("Booking packages fetch failed:", err))
  ]);

  async function refreshPageCopy() {
    const pageCopy = await SEBooking.getPageCopy({
      stepKey: "select-package",
      fallbackTitle: "Select Your Package",
      fallbackSubtitle: "Pick your perfect cabin experience.",
      fallbackDocumentTitle: "Select Your Package — Schliesmann Estates"
    });
    const headEl = document.querySelector("#se-package-step .se-head");
    if (headEl) {
      headEl.outerHTML = SEBooking.buildStepHeadMarkup(pageCopy);
    }
    SEBooking.applyDocumentTitle(pageCopy.documentTitle);
  }

  async function refreshDynamicPackages() {
    const data = await fetchBookingPackages();
    const packages = Array.isArray(data?.packages) ? data.packages : [];
    if (!packages.length || packageNavigationStarted) return;

    renderPackageCards(packages);
    bindPackageCards();
    bindFeatureChips();
    await renderPrices();
  }

  function renderPackageCards(packages) {
    const grid = document.getElementById("se-package-cards");
    if (!grid) return;

    loadedPackages = orderPackagesForDisplay(packages);
    grid.innerHTML = loadedPackages.map(buildPackageCardMarkup).join("");

    const selectedPackage = SEBooking.get("package");
    if (selectedPackage) {
      grid.querySelector(`[data-package="${cssEscape(selectedPackage)}"]`)?.classList.add("active");
    }
  }

  function orderPackagesForDisplay(packages) {
    return [...packages].sort((a, b) => {
      const aKey = a?.packageId || a?.packageKey || "";
      const bKey = b?.packageId || b?.packageKey || "";
      if (aKey === "signature" && bKey !== "signature") return -1;
      if (bKey === "signature" && aKey !== "signature") return 1;
      if (aKey === "allInclusive" && bKey !== "allInclusive") return -1;
      if (bKey === "allInclusive" && aKey !== "allInclusive") return 1;
      return Number(a?.displayOrder || 0) - Number(b?.displayOrder || 0);
    });
  }

  function bindPackageCards() {
    const cards = document.querySelectorAll(".se-package-card");

    cards.forEach(card => {
      card.addEventListener("click", event => {
        if (event.target.closest(".se-package-chip")) return;
        if (packageNavigationStarted) return;
        packageNavigationStarted = true;
        const pkg = card.dataset.package;
        const previousPackage = SEBooking.get("package");
        const packageChanged = previousPackage && previousPackage !== pkg;

        if (packageChanged) {
          SEBooking.clear(["addOns", "addOnCatalog", "holdStartedAt", "holdPackage"]);
        }

        SEBooking.setBookingContext({ packageId: pkg });
        if (!previousPackage || packageChanged) {
          SEBooking.set("furthestStep", SEBooking.getStepIndex("select-package"));
        }

        const pkgData = loadedPackages.find(p => p?.packageId === pkg);
        if (pkgData?.featureGroups) {
          SEBooking.set("packageFeatureGroups", pkgData.featureGroups);
        }

        cards.forEach(c => c.classList.remove("active"));
        card.classList.add("active");

        SEBooking.navigateTo(SEBooking.buildBookingUrl("/group-details", { packageId: pkg }));
      });
    });
  }

  function bindFeatureChips() {
    const chips = document.querySelectorAll(".se-package-chip");
    const isTouch = !window.matchMedia("(hover: hover)").matches;

    chips.forEach(chip => {
      if (chip.dataset.bound === "true") return;
      chip.dataset.bound = "true";
      chip.addEventListener("click", event => {
        event.preventDefault();
        event.stopPropagation();

        if (isTouch && !chip.classList.contains("is-previewing")) {
          clearPreviewing(chip);
          chip.classList.add("is-previewing");
          return;
        }

        chip.classList.remove("is-previewing");
        openFeatureModal({
          featureKey: chip.dataset.featureKey,
          fallbackLabel: chip.dataset.featureLabel,
          modalName: chip.dataset.modalName,
          modalDescription: chip.dataset.modalDescription,
          learnMoreLink: chip.dataset.learnMoreLink,
        });
      });
    });

    if (!previewDismissBound) {
      document.addEventListener("click", clearPreviewing);
      previewDismissBound = true;
    }
  }

  function clearPreviewing(except) {
    document.querySelectorAll(".se-package-chip.is-previewing").forEach(chip => {
      if (chip !== except) chip.classList.remove("is-previewing");
    });
  }

  async function renderPrices() {
    const priceEls = document.querySelectorAll(".se-package-pricing[data-price-for]");
    if (!priceEls.length) return;

    await Promise.all(Array.from(priceEls).map(async priceEl => {
      const pkg = priceEl.dataset.priceFor;
      const packageId = PACKAGE_PRICE_IDS[pkg];
      if (!packageId) return;

      try {
        pricePromiseByPackage[packageId] = pricePromiseByPackage[packageId] || fetchPackagePrice({
          package_id: packageId,
          nights: DEFAULT_NIGHTS
        });
        const data = await pricePromiseByPackage[packageId];

        const perNight = Number(data?.pricing?.perNight);
        if (Number.isFinite(perNight)) {
          priceEl.textContent = `starting at ${formatCurrency(roundToNearestFive(perNight))}/night`;
          return;
        }

        priceEl.textContent = "Price unavailable";
      } catch (error) {
        console.warn(`Price fetch failed for ${packageId}:`, error);
        priceEl.textContent = "Price unavailable";
      }
    }));
  }

  async function fetchPackagePrice({ package_id, nights }) {
    const url = new URL(`${API_BASE}/public/package-price`);
    url.searchParams.set("package_id", package_id);
    url.searchParams.set("nights", String(nights));

    const resp = await fetch(url.toString(), { method: "GET" });
    const data = await resp.json();
    if (!resp.ok) {
      const message = data?.message || data?.error || `HTTP ${resp.status}`;
      throw new Error(message);
    }
    return data;
  }

  async function fetchBookingPackages() {
    const url = new URL(`${API_BASE}/public/booking-packages`);
    const resp = await fetch(url.toString(), { method: "GET" });
    const data = await resp.json().catch(() => ({}));

    if (!resp.ok) {
      const message = data?.message || data?.error || `HTTP ${resp.status}`;
      throw new Error(message);
    }

    return data;
  }

  function buildPackageCardMarkup(pkg) {
    const packageId = pkg?.packageId;
    const badgeText = String(pkg?.badgeText || "").trim();
    const title = formatSelectPackageSheetTextHtml(pkg?.title || packageId || "");
    const subtitle = formatSelectPackageSheetTextHtml(pkg?.subtitle || "");
    const ctaLabel = formatSelectPackageSheetTextHtml(pkg?.ctaLabel || "Select Package");
    const bullets = Array.isArray(pkg?.bullets) ? pkg.bullets.filter(Boolean) : [];
    const featureGroups = Array.isArray(pkg?.featureGroups) && pkg.featureGroups.length > 0
      ? pkg.featureGroups
      : buildDefaultFeatureGroups(bullets, pkg?.title || packageId || "");
    const featuredClass = badgeText ? " se-package-card--featured" : "";
    const innerClass = badgeText ? "se-package-inner se-package-inner--badged" : "se-package-inner";

    const addOnNoteMarkup = packageId === "signature" ? `
        <div class="se-package-addon-note">
          <span class="se-package-addon-note-mark" aria-hidden="true">+</span>
          <div class="se-package-addon-note-text">
            <span class="se-package-addon-note-eyebrow">Available as Add-Ons</span>
            <span class="se-package-addon-note-copy">Any All-Inclusive perk can be added à la carte during booking.</span>
          </div>
        </div>
      ` : "";

    const featuresMarkup = `<div class="se-package-features-wrap">
        ${featureGroups.map(group => `
          <div class="se-package-group">
            <p class="se-package-group-label">${escapeHtml(group.label)}</p>
            <div class="se-package-features">
              ${getGroupFeatures(group).map(buildFeatureChipMarkup).join("")}
            </div>
          </div>
        `).join("")}
        ${addOnNoteMarkup}
      </div>`;

    return `
      <div class="se-card se-card-hover se-package-card${featuredClass}" data-package="${escapeHtml(packageId)}">
        <div class="${innerClass}">
          ${badgeText ? `<div class="se-package-badge">${formatSelectPackageSheetTextHtml(badgeText)}</div>` : ""}
          <div class="se-package-header">
            <h4 class="se-package-title">${title}</h4>
            <p class="se-package-subtitle">${subtitle}</p>
          </div>

          ${featuresMarkup}

          <div class="se-package-footer">
            <div class="se-package-cta-row">
              <span class="se-select-ring"></span>
              <span class="se-select-text">${ctaLabel}</span>
            </div>
            <p class="se-package-pricing se-note" data-price-for="${escapeHtml(packageId)}"></p>
          </div>
        </div>
      </div>
    `;
  }

  function buildFeatureChipMarkup(feature) {
    const featureData = feature && typeof feature === "object"
      ? feature
      : { cardName: String(feature || "").trim() };
    const label = String(featureData.cardName || featureData.label || "").trim();
    const key = getFeatureKey(label);
    const icon = FEATURE_ICONS[key] || FEATURE_ICONS.lodging;
    const modalName = String(featureData.modalName || "").trim();
    const modalDescription = String(featureData.modalDescription || "").trim();
    const learnMoreLink = String(featureData.learnMoreLink || "").trim();

    return `
      <button class="se-package-chip" data-feature-key="${escapeHtml(key)}" data-feature-label="${escapeHtml(label)}" data-modal-name="${escapeHtml(modalName)}" data-modal-description="${escapeHtml(modalDescription)}" data-learn-more-link="${escapeHtml(learnMoreLink)}" type="button">
        <span class="se-package-chip-icon" aria-hidden="true">${icon}</span>
        <span class="se-package-chip-label">${formatSelectPackageSheetTextHtml(label)}</span>
        <span class="se-package-chip-cta" aria-hidden="true">Click for Details</span>
      </button>
    `;
  }

  function getGroupFeatures(group) {
    return Array.isArray(group?.features) ? group.features.filter(Boolean) : [];
  }

  function buildDefaultFeatureGroups(features, packageTitle) {
    const normalizedFeatures = Array.isArray(features) ? features.filter(Boolean) : [];
    const essentials = normalizedFeatures.slice(0, 4);
    const perks = normalizedFeatures.slice(4);

    return [
      ...(essentials.length ? [{ label: "ESSENTIALS", features: essentials }] : []),
      ...(perks.length
        ? [{ label: `${String(packageTitle || "").trim().toUpperCase()} PACKAGE PERKS`, features: perks }]
        : []),
    ];
  }

  function getFeatureKey(label) {
    const normalized = normalizeFeatureLabel(label);
    return FEATURE_ALIASES[normalized] || normalized.replace(/\s+/g, "");
  }

  function normalizeFeatureLabel(label) {
    return String(label || "")
      .toLowerCase()
      .replace(/\*\*/g, "")
      .replace(/&/g, " and ")
      .replace(/[^a-z0-9]+/g, " ")
      .trim()
      .replace(/\s+/g, " ");
  }

  function ensureFeatureModal() {
    const root = document.getElementById("se-package-step");
    if (!root || document.getElementById("se-package-feature-modal")) return;

    root.insertAdjacentHTML("beforeend", `
      <div class="se-package-modal-overlay" id="se-package-feature-modal" aria-hidden="true">
        <div class="se-package-modal" role="dialog" aria-modal="true" aria-labelledby="se-package-modal-name">
          <div class="se-package-modal-header">
            <span class="se-package-modal-header-spacer" aria-hidden="true"></span>
            <button class="se-package-modal-close" id="se-package-modal-close" aria-label="Close" type="button">&times;</button>
          </div>
          <div class="se-package-modal-icon" aria-hidden="true">
            <span id="se-package-modal-icon"></span>
          </div>
          <h4 class="se-package-modal-name" id="se-package-modal-name"></h4>
          <p class="se-package-modal-desc" id="se-package-modal-desc"></p>
          <a class="se-package-modal-link se-package-modal-link--hidden" id="se-package-modal-link" href="#">LEARN MORE</a>
        </div>
      </div>
    `);

    const overlay = document.getElementById("se-package-feature-modal");
    const closeBtn = document.getElementById("se-package-modal-close");

    closeBtn?.addEventListener("click", closeFeatureModal);
    overlay?.addEventListener("click", event => {
      if (event.target === overlay) closeFeatureModal();
    });
    document.addEventListener("keydown", event => {
      if (event.key === "Escape" && overlay?.classList.contains("se-modal-open")) {
        closeFeatureModal();
      }
    });
  }

  function openFeatureModal({ featureKey, fallbackLabel, modalName, modalDescription, learnMoreLink } = {}) {
    const overlay = document.getElementById("se-package-feature-modal");
    const nameEl = document.getElementById("se-package-modal-name");
    const descEl = document.getElementById("se-package-modal-desc");
    const linkEl = document.getElementById("se-package-modal-link");
    const iconEl = document.getElementById("se-package-modal-icon");
    const closeBtn = document.getElementById("se-package-modal-close");
    const detail = (modalName || modalDescription || learnMoreLink)
      ? {
          name: modalName || fallbackLabel || "Package Detail",
          desc: modalDescription || "More details for this package feature are coming soon.",
          link: learnMoreLink || null
        }
      : FEATURE_DETAILS[featureKey] || {
      name: fallbackLabel || "Package Detail",
      desc: "More details for this package feature are coming soon.",
      link: null
      };

    if (!overlay || !nameEl || !descEl || !linkEl || !iconEl) return;

    openFeatureModal.prevFocus = document.activeElement;
    nameEl.innerHTML = formatSelectPackageSheetTextHtml(detail.name || fallbackLabel || "Package Detail");
    descEl.innerHTML = formatSelectPackageSheetTextHtml(detail.desc || "More details for this package feature are coming soon.");
    iconEl.innerHTML = FEATURE_ICONS[featureKey] || FEATURE_ICONS.lodging;

    if (detail.link) {
      linkEl.href = detail.link;
      linkEl.classList.remove("se-package-modal-link--hidden");
    } else {
      linkEl.classList.add("se-package-modal-link--hidden");
    }

    overlay.setAttribute("aria-hidden", "false");
    overlay.classList.add("se-modal-open");
    document.body.style.overflow = "hidden";
    closeBtn?.focus();
  }

  function closeFeatureModal() {
    const overlay = document.getElementById("se-package-feature-modal");
    if (!overlay) return;

    overlay.classList.remove("se-modal-open");
    overlay.setAttribute("aria-hidden", "true");
    document.body.style.overflow = "";
    if (openFeatureModal.prevFocus) openFeatureModal.prevFocus.focus();
  }

  function formatCurrency(value) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0
    }).format(value);
  }

  function roundToNearestFive(value) {
    return Math.round(value / 5) * 5;
  }

  function escapeHtml(value) {
    return String(value || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function formatSelectPackageSheetTextHtml(value, options = {}) {
    if (window.SEBooking?.formatSheetTextHtml) {
      return window.SEBooking.formatSheetTextHtml(value, options);
    }
    return escapeHtml(value).replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  }

  function cssEscape(value) {
    if (window.CSS?.escape) return window.CSS.escape(String(value || ""));
    return String(value || "").replace(/"/g, '\\"');
  }
};

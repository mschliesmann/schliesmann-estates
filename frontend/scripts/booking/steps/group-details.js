window.stepGroupDetails = async function () {
  const MAX_GUESTS = 16;
  const DEFAULT_PET_FEE = 100;
  const API_BASE = window.SE_PRICING_API_BASE || "https://se-pricing-api-000000000000.us-central1.run.app";
  const root = document.getElementById("se-group");
  const qs = new URLSearchParams(window.location.search);

  SEBooking.markStepReached("group-details");
  SEBooking.renderStepTrail("group-details");
  
  // Step routing
  const NEXT_URL = "/select-availability";  // Step 3

  // Season comes from step 1 (or from a deep link's locked dates). A guest who
  // lands here with neither goes back to the picker instead of silently
  // getting a default season's calendar.
  if (!SEBooking.getBookingContext().season && !SEBooking.getActivePromo()) {
    SEBooking.navigateTo("/select-season");
    return;
  }
  SEBooking.ensureDirectBookingContext();


  // Preserve existing values if user is returning, but do NOT default guests to 12
  const savedAdults = getValidInt(qs.get("adults") || SEBooking.get("adults"), 1, 18) ?? "";
  const savedChildren  = getValidInt(qs.get("children") || SEBooking.get("children"), 0, 17) ?? 0;
  const savedPets   = getValidInt(qs.get("pets") || SEBooking.get("pets"), 0, 3) ?? 0;
  let petFee = DEFAULT_PET_FEE;
  const pageCopy = await SEBooking.getPageCopy({
    stepKey: "group-details",
    fallbackTitle: "Group Details",
    fallbackSubtitle: "Tell us more about your party.",
    fallbackDocumentTitle: "Group Details — Schliesmann Estates"
  });

  SEBooking.applyDocumentTitle(pageCopy.documentTitle);

  // Last Stay of the Season deep link: confirm the locked stay up front so the
  // guest knows their dates and special rate are riding along.
  const activePromo = SEBooking.getActivePromo();
  const promoBannerMarkup = activePromo ? (activePromo.reservedStay ? `
    <div class="se-promo-banner">
      <span class="se-promo-banner-eyebrow">Welcome back${activePromo.guest ? `, ${activePromo.guest}` : ""}!</span>
      <span class="se-promo-banner-dates">${formatPromoStayDate(activePromo.checkIn, true)} &ndash; ${formatPromoStayDate(activePromo.checkOut, true)}</span>
      <span class="se-promo-banner-price"><em>Your dates are held and your ${activePromo.label ? activePromo.label.toLowerCase() : "special rate"} is applied at checkout.${activePromo.compEarlyCheckIn && activePromo.compLateCheckOut ? " Early check-in and late checkout are included." : activePromo.compEarlyCheckIn ? " Early check-in is included." : activePromo.compLateCheckOut ? " Late checkout is included." : ""}</em></span>
    </div>
  ` : activePromo.collab ? `
    <div class="se-promo-banner">
      <span class="se-promo-banner-eyebrow">${activePromo.collab} x SE Collab Discount</span>
      <span class="se-promo-banner-dates">${formatPromoStayDate(activePromo.checkIn)} &ndash; ${formatPromoStayDate(activePromo.checkOut)}</span>
      <span class="se-promo-banner-price"><em>Fall colors discount rate and complimentary early check-in applied at checkout.</em></span>
    </div>
  ` : activePromo.winner ? `
    <div class="se-promo-banner">
      <span class="se-promo-banner-eyebrow">Congrats ${activePromo.winner}!</span>
      <span class="se-promo-banner-dates">You are the Nick Lake Lodge Fall Colors Giveaway Winner!</span>
      <span class="se-promo-banner-price"><em>Your special rates are applied at checkout.</em></span>
    </div>
  ` : `
    <div class="se-promo-banner">
      <span class="se-promo-banner-eyebrow">Fall Colors Giveaway Rate</span>
      <span class="se-promo-banner-dates">${formatPromoStayDate(activePromo.checkIn)} &ndash; ${formatPromoStayDate(activePromo.checkOut)}</span>
      <span class="se-promo-banner-price"><em>special rate applied</em></span>
    </div>
  `) : "";

  root.innerHTML = `
    ${SEBooking.buildStepHeadMarkup(pageCopy)}

    ${SEBooking.buildHoldBannerMarkup()}

    ${promoBannerMarkup}

    <div class="se-card se-stack" id="se-size-card">
      <div class="se-card-title">Group Size</div>

      <div class="se-field">
        <label for="se-adults">Adults</label>
        <select id="se-adults" class="se-input"></select>

        <div id="se-adults-err" class="se-inline-error se-limit-error">
          Please select your total number of adults.
        </div>
      </div>

      <div class="se-field">
        <label for="se-children">Children</label>
        <select id="se-children" class="se-input"></select>
      </div>

      <div class="se-field">
        <label for="se-pets">Pets</label>
        <select id="se-pets" class="se-input"></select>

        <div id="se-pet-note" class="se-note se-hidden"></div>
      </div>

      <div id="se-total-guests-err" class="se-inline-error se-limit-error se-hidden">
        Maximum number of guests allowed is 16.
      </div>
    </div>

    <div class="se-card se-stack se-oversize-card" id="se-oversize-card" style="display:none">
      <div class="se-card-title">Let's Learn More About Your Group</div>
      <p class="se-sub se-oversize-text">For parties over 16, please reach out so we can learn a little more about your group and make sure the lodge is the right fit.</p>
      <div class="se-cta se-cta--center">
        <a class="se-btn se-oversize-btn" id="se-oversize-contact" href="/contact-us">Contact Us</a>
      </div>
    </div>

    <div class="se-cta se-cta--center" id="se-continue-wrap">
      <button class="se-btn" id="se-continue">Continue</button>
    </div>
  `;

  SEBooking.startHoldBannerTimer();

  const adultsSel = document.getElementById("se-adults");
  const childrenSel = document.getElementById("se-children");
  const petsSel = document.getElementById("se-pets");
  const adultsErr = document.getElementById("se-adults-err");
  const petNote = document.getElementById("se-pet-note");
  const totalGuestsErr = document.getElementById("se-total-guests-err");
  const oversizeCard = document.getElementById("se-oversize-card");
  const continueWrap = document.getElementById("se-continue-wrap");

  // Adults dropdown: placeholder + 1..18 (no default pre-select unless returning)
  const adultPlaceholder = document.createElement("option");
  adultPlaceholder.value = "";
  adultPlaceholder.textContent = "Select adults";
  adultPlaceholder.disabled = true;
  adultPlaceholder.selected = (savedAdults === "");
  adultsSel.appendChild(adultPlaceholder);

  for (let i = 1; i <= 18; i++){
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = String(i);
    if (String(i) === String(savedAdults)) opt.selected = true;
    adultsSel.appendChild(opt);
  }
  
  // Children dropdown: 0..17 (default 0 is fine)
  for (let i = 0; i <= 17; i++){
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = String(i);
    if (i === Number(savedChildren)) opt.selected = true;
    childrenSel.appendChild(opt);
  }
  
  // Pets dropdown: 0..3 (default 0 is fine)
  for (let i = 0; i <= 3; i++){
    const opt = document.createElement("option");
    opt.value = String(i);
    opt.textContent = String(i);
    if (i === Number(savedPets)) opt.selected = true;
    petsSel.appendChild(opt);
  }

  function updateFeeNotes() {
    const pets = parseInt(petsSel.value, 10) || 0;
    const messages = [];

    if (pets === 1 || pets === 2) {
      messages.push("Up to two pets stay free.");
    } else if (pets === 3) {
      messages.push(`Two pets stay free. Additional pet will incur a pet fee of ${formatMessageCurrency(petFee)}.`);
    }

    if (messages.length) {
      petNote.style.display = "block";
      petNote.innerHTML = messages.join("<br>");
      return;
    }

    petNote.style.display = "none";
    petNote.innerHTML = "";
  }
  petsSel.addEventListener("change", updateFeeNotes);
  updateFeeNotes();

  function hideGuestMessages() {
    adultsErr.style.display = "none";
    totalGuestsErr.style.display = "none";
  }

  function getSelectedGuestCount() {
    const adults = parseInt(adultsSel.value, 10);
    const children = parseInt(childrenSel.value, 10);
    return (Number.isFinite(adults) ? adults : 0) + (Number.isFinite(children) ? children : 0);
  }

  function updateGuestMessages() {
    hideGuestMessages();
    updateFeeNotes();

    const totalGuests = getSelectedGuestCount();
    const oversize = !!adultsSel.value && totalGuests > MAX_GUESTS;
    if (oversizeCard) oversizeCard.style.display = oversize ? "" : "none";
    if (continueWrap) continueWrap.style.display = oversize ? "none" : "";
  }

  adultsSel.addEventListener("change", () => {
    updateGuestMessages();
  });
  childrenSel.addEventListener("change", updateGuestMessages);
  updateGuestMessages();

  document.getElementById("se-continue").addEventListener("click", () => {
    hideGuestMessages();

    // Require adults selection
    if (!adultsSel.value){
      adultsErr.style.display = "flex";
      adultsSel.focus();
      return;
    }

    const adults = clampInt(adultsSel.value, 1, 18, 12);
    const children = clampInt(childrenSel.value, 0, 17, 0);
    const pets = clampInt(petsSel.value, 0, 3, 0);
    const totalGuests = adults + children;

    // Parties over 16 route to Contact Us instead of continuing.
    if (totalGuests > MAX_GUESTS) {
      updateGuestMessages();
      oversizeCard?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      return;
    }

    SEBooking.set("adults", String(adults));
    SEBooking.set("children", String(children));
    SEBooking.set("pets", String(pets));
    SEBooking.set("guests", String(totalGuests));

    // Step 3 (contact info is now collected on the Review page)
    SEBooking.navigateTo(SEBooking.buildBookingUrl(NEXT_URL, {
      adults: String(adults),
      children: String(children),
      pets: String(pets)
    }));
  });

  try {
    const fees = await fetchFeeConfig();
    if (fees.petFee != null) petFee = fees.petFee;
    updateFeeNotes();
    updateGuestMessages();
  } catch (err) {
    console.warn("Fee config fetch failed:", err);
  }

  async function fetchFeeConfig() {
    const resp = await fetch(`${API_BASE}/public/fee-config`, { method: "GET" });
    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      const message = data?.message || data?.error || `HTTP ${resp.status}`;
      throw new Error(message);
    }
    return data?.fees || {};
  }
};

/* ---------- Helper Functions ---------- */
function getValidInt(v, min, max){
  const n = parseInt(String(v ?? ""), 10);
  if (Number.isNaN(n)) return null;
  if (n < min || n > max) return null;
  return n;
}

function clampInt(v, min, max, fallback){
  const n = parseInt(String(v ?? ""), 10);
  if (Number.isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function formatMessageCurrency(value) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0
  }).format(value);
}

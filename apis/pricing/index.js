import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import { google } from "googleapis";
import { QuoteEngineConfigurationError, calculateReservationQuote } from "./quote-engine.js";

dotenv.config();

const app = express();
const PORT = process.env.PORT || 8080;
const PRICING_V4_SHEET = "PUBLISHED_PRICING_V4";
const BOOKING_ADD_ONS_SHEET = "BOOKING_ADD_ONS";
const BOOKING_AI_WEEK_SHEET = "BOOKING_AI_WEEK";
const BOOKING_PAGE_TITLES_SHEET = "BOOKING_PAGE_TITLES";
const BOOKING_PACKAGES_SHEET = "BOOKING_PACKAGES";
const BOOKING_PACKAGE_FEATURES_SHEET = "BOOKING_PACKAGES_FEATURES";
const PUBLISHED_UPSELLS_V4_SHEET = "PUBLISHED_UPSELLS_V4";
const PUBLISHED_MULTIPLIERS_V4_SHEET = "PUBLISHED_MULTIPLIERS_V4";
const DEFAULT_V4_NIGHTS = 7;
const PRICING_V4_RANGE = `'${PRICING_V4_SHEET}'!A:H`;
const QUOTE_PACKAGE_PRICING_RANGE = `'${PRICING_V4_SHEET}'!A:C`;
const BOOKING_ADD_ONS_RANGE = `'${BOOKING_ADD_ONS_SHEET}'!A:H`;
const BOOKING_AI_WEEK_RANGE = `'${BOOKING_AI_WEEK_SHEET}'!A:Z`;
const BOOKING_PAGE_TITLES_RANGE = `'${BOOKING_PAGE_TITLES_SHEET}'!A:E`;
const BOOKING_PACKAGES_RANGE = `'${BOOKING_PACKAGES_SHEET}'!A:Z`;
const BOOKING_PACKAGE_FEATURES_RANGE = `'${BOOKING_PACKAGE_FEATURES_SHEET}'!A:Z`;
const PRICING_V4_HEADER_ROW_INDEX = 0;
const PUBLISHED_UPSELLS_V4_FEE_RANGE = `'${PUBLISHED_UPSELLS_V4_SHEET}'!F12:F14`;
const PUBLISHED_UPSELLS_V4_TRAILHEAD_RANGE = `'${PUBLISHED_UPSELLS_V4_SHEET}'!A3:B13`;
const PUBLISHED_UPSELLS_V4_CHEF_RANGE = `'${PUBLISHED_UPSELLS_V4_SHEET}'!A17:B17`;
const PUBLISHED_UPSELLS_V4_PHOTOGRAPHY_RANGE = `'${PUBLISHED_UPSELLS_V4_SHEET}'!A21:B21`;
const PUBLISHED_UPSELLS_V4_FISHING_RANGE = `'${PUBLISHED_UPSELLS_V4_SHEET}'!A25:B26`;
// UTV weekender SKUs (flat per-stay, read AS-IS with no markup). Label in col A,
// final price in col B. Rows expected: "UTV | 4-seater | weekender",
// "UTV | 6-seater | weekender", "UTV | two 2-seaters | weekender".
// Move/resize this range if the feed is reformatted; non-matching rows are ignored.
const PUBLISHED_UPSELLS_V4_UTV_WEEKENDER_RANGE = `'${PUBLISHED_UPSELLS_V4_SHEET}'!A29:B32`;
const PUBLISHED_UPSELLS_V4_OTHER_RANGE = `'${PUBLISHED_UPSELLS_V4_SHEET}'!E3:F7`;
const PUBLISHED_MULTIPLIERS_V4_RANGE = `'${PUBLISHED_MULTIPLIERS_V4_SHEET}'!A2:B9`;
const PACKAGE_V4_NAMES = {
  signature: "The Summertime Signature Week",
  allInclusive: "The All-Inclusive Northwoods Family Week",
};
const BOOKING_PACKAGE_KEY_TO_ID = {
  signature: "signature",
  allinclusive: "allInclusive",
  all_inclusive: "allInclusive",
};
const GOOGLE_PROJECT_ID = process.env.GOOGLE_PROJECT_ID || "";
const GOOGLE_CLIENT_EMAIL = process.env.GOOGLE_CLIENT_EMAIL || "";
const GOOGLE_PRIVATE_KEY = (process.env.GOOGLE_PRIVATE_KEY || "").replace(/\\n/g, "\n");

// CONFIG
const PUBLISHED_PRICING_SHEET_ID = process.env.WEBSITE_FEED_SHEET_ID;
const WEBSITE_CONTENT_SHEET_ID = process.env.WEBSITE_CONTENT_SHEET_ID;
if (!PUBLISHED_PRICING_SHEET_ID) {
  console.warn("WARN: WEBSITE_FEED_SHEET_ID is not set.");
}
if (!WEBSITE_CONTENT_SHEET_ID) {
  console.warn("WARN: WEBSITE_CONTENT_SHEET_ID is not set.");
}

// CORS (allow site front-end calls)
app.use(
  cors({
    origin: "*",
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
  })
);

app.use(express.json());
app.use(express.text({ type: "text/plain" }));

app.get("/health", (req, res) => {
  res.json({
    ok: true,
    service: "se-pricing-api",
    hasWebsiteFeedSheetId: Boolean(PUBLISHED_PRICING_SHEET_ID),
    hasWebsiteContentSheetId: Boolean(WEBSITE_CONTENT_SHEET_ID),
    quoteEngine: "code",
  });
});

// Google Sheets read helper
async function getSheetsClient() {
  const authConfig = {
    scopes: ["https://www.googleapis.com/auth/spreadsheets"],
  };

  if (GOOGLE_CLIENT_EMAIL && GOOGLE_PRIVATE_KEY) {
    authConfig.credentials = {
      client_email: GOOGLE_CLIENT_EMAIL,
      private_key: GOOGLE_PRIVATE_KEY,
    };

    if (GOOGLE_PROJECT_ID) {
      authConfig.projectId = GOOGLE_PROJECT_ID;
      authConfig.credentials.project_id = GOOGLE_PROJECT_ID;
    }
  }

  const auth = new google.auth.GoogleAuth(authConfig);
  return google.sheets({ version: "v4", auth });
}

async function readSheetRange(spreadsheetId, rangeA1) {
  const sheets = await getSheetsClient();

  const resp = await sheets.spreadsheets.values.get({
    spreadsheetId,
    range: rangeA1,
  });

  return resp.data.values || [];
}

async function readSheetRanges(spreadsheetId, ranges) {
  const sheets = await getSheetsClient();

  const resp = await sheets.spreadsheets.values.batchGet({
    spreadsheetId,
    ranges,
  });

  const valueRanges = resp.data.valueRanges || [];
  return ranges.map((requestedRange, index) => ({
    requestedRange,
    returnedRange: valueRanges[index]?.range || requestedRange,
    values: valueRanges[index]?.values || [],
  }));
}

// Helper to parse "$7,921.65" -> 7921.65
function parseMoney(val) {
  if (val == null) return null;
  const s = String(val).replace(/[^0-9.]/g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

// Convert sheet rows to objects using header row
function normalizeKey(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function rowsToNormalizedObjects(values) {
  if (!values || values.length < 2) return [];
  const headers = values[0].map(h => normalizeKey(h));
  return values.slice(1).map(row => {
    const obj = {};
    headers.forEach((h, i) => {
      obj[h] = row[i];
    });
    return obj;
  });
}

function parseBoolean(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized) return false;
  return ["true", "yes", "y", "1"].includes(normalized);
}

function detectSeasonKey(value) {
  const normalized = normalizeKey(value);
  if (normalized.includes("summer")) return "summer";
  if (normalized.includes("fall") || normalized.includes("autumn")) return "fall";
  if (normalized.includes("winter")) return "winter";
  return "";
}

function getActiveSeasonKey(date = new Date()) {
  const year = date.getFullYear();
  const summer = {
    key: "summer",
    start: new Date(year, 5, 29),
    end: new Date(year, 8, 14),
  };
  const fall = {
    key: "fall",
    start: new Date(year, 8, 15),
    end: new Date(year, 10, 30),
  };
  const winterCurrent = {
    key: "winter",
    start: new Date(year, 11, 1),
    end: new Date(year + 1, 2, 1),
  };
  const winterCarryover = {
    key: "winter",
    start: new Date(year - 1, 11, 1),
    end: new Date(year, 2, 1),
  };

  if (date >= summer.start && date <= summer.end) return summer.key;
  if (date >= fall.start && date <= fall.end) return fall.key;
  if (date >= winterCurrent.start && date <= winterCurrent.end) return winterCurrent.key;
  if (date >= winterCarryover.start && date <= winterCarryover.end) return winterCarryover.key;
  return "summer";
}

function getBookingPackageId(row) {
  const candidates = [
    row.package_id,
    row.package_key,
    row.title,
  ];

  for (const candidate of candidates) {
    const normalized = normalizeKey(candidate);
    if (!normalized) continue;
    if (BOOKING_PACKAGE_KEY_TO_ID[normalized]) {
      return BOOKING_PACKAGE_KEY_TO_ID[normalized];
    }
    if (normalized.includes("all_inclusive") || normalized.includes("allinclusive")) {
      return "allInclusive";
    }
    if (normalized.includes("signature")) {
      return "signature";
    }
  }

  return "";
}

function rowHasValues(row) {
  return Array.isArray(row) && row.some((cell) => String(cell || "").trim());
}

function isBookingPackageFeatureSectionRow(row) {
  if (!rowHasValues(row)) return false;
  const cells = Array.isArray(row) ? row.map((cell) => String(cell || "").trim()) : [];
  const firstCell = cells[0] || "";
  if (!firstCell) return false;
  if (cells.slice(1).some(Boolean)) return false;
  return Boolean(getBookingPackageId({
    package_id: firstCell,
    package_key: firstCell,
    title: firstCell,
  }));
}

function isBookingPackageFeatureHeaderRow(row) {
  if (!rowHasValues(row)) return false;
  const normalizedCells = (Array.isArray(row) ? row : []).map((cell) => normalizeKey(cell));
  return normalizedCells[0] === "category"
    && normalizedCells[1] === "card_name"
    && normalizedCells[2] === "modal_name"
    && normalizedCells[3] === "modal_description";
}

function inferPackageIdFromFeatureRows(rows) {
  const joinedCategories = rows
    .map((row) => String(row?.category || "").trim())
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  if (joinedCategories.includes("all-inclusive") || joinedCategories.includes("all inclusive")) {
    return "allInclusive";
  }

  if (joinedCategories.includes("signature")) {
    return "signature";
  }

  return "";
}

function buildFeatureGroupsForPackage(features, packageTitle) {
  const groups = [];
  const groupsByLabel = new Map();

  features.forEach((feature) => {
    const normalizedCategory = normalizeKey(feature.category);
    const groupLabel = normalizedCategory === "essentials"
      ? "ESSENTIALS"
      : `${String(packageTitle || "").trim().toUpperCase()} PACKAGE PERKS`;

    if (!groupsByLabel.has(groupLabel)) {
      const group = { label: groupLabel, features: [] };
      groupsByLabel.set(groupLabel, group);
      groups.push(group);
    }

    groupsByLabel.get(groupLabel).features.push({
      cardName: feature.cardName,
      modalName: feature.modalName,
      modalDescription: feature.modalDescription,
      learnMoreLink: feature.learnMoreLink,
    });
  });

  return groups.filter((group) => group.features.length > 0);
}

function buildDefaultPackageFeatureGroups(bullets, packageTitle) {
  const normalizedBullets = Array.isArray(bullets)
    ? bullets.map((bullet) => String(bullet || "").trim()).filter(Boolean)
    : [];
  const essentials = normalizedBullets.slice(0, 4);
  const perks = normalizedBullets.slice(4);

  return [
    ...(essentials.length ? [{ label: "ESSENTIALS", features: essentials }] : []),
    ...(perks.length
      ? [{ label: `${String(packageTitle || "").trim().toUpperCase()} PACKAGE PERKS`, features: perks }]
      : []),
  ];
}

function parseBookingPackageFeatures(values) {
  const sections = [];

  for (let index = 0; index < values.length; index++) {
    const headerRow = values[index];
    if (!isBookingPackageFeatureHeaderRow(headerRow)) continue;

    let sectionName = "";
    for (let sectionIndex = index - 1; sectionIndex >= 0; sectionIndex--) {
      const candidateRow = values[sectionIndex];
      if (!rowHasValues(candidateRow)) continue;
      const firstCell = String(candidateRow?.[0] || "").trim();
      if (!firstCell) continue;
      sectionName = firstCell;
      if (isBookingPackageFeatureSectionRow(candidateRow)) break;
    }

    const packageId = getBookingPackageId({
      package_id: sectionName,
      package_key: sectionName,
      title: sectionName,
    });
    const seasonKey = detectSeasonKey(sectionName);

    const sectionRows = [];
    let cursor = index + 1;

    while (cursor < values.length) {
      const candidateRow = values[cursor];
      if (isBookingPackageFeatureHeaderRow(candidateRow)) break;
      if (isBookingPackageFeatureSectionRow(candidateRow)) break;
      if (!rowHasValues(candidateRow)) {
        cursor += 1;
        continue;
      }
      sectionRows.push(candidateRow);
      cursor += 1;
    }

    const featureRows = rowsToNormalizedObjects([headerRow, ...sectionRows])
      .map((featureRow, featureIndex) => ({
        packageId,
        seasonKey,
        category: String(featureRow.category || "").trim(),
        cardName: String(featureRow.card_name || "").trim(),
        modalName: String(featureRow.modal_name || "").trim(),
        modalDescription: String(featureRow.modal_description || "").trim(),
        learnMoreLink: String(featureRow.learn_more_link || "").trim(),
        displayOrder: featureIndex,
      }))
      .filter((featureRow) => featureRow.cardName);

    const inferredPackageId = packageId || inferPackageIdFromFeatureRows(featureRows);
    if (!inferredPackageId) {
      index = cursor - 1;
      continue;
    }

    const normalizedFeatureRows = featureRows.map((featureRow) => ({
      ...featureRow,
      packageId: inferredPackageId,
    }));

    sections.push({
      packageId: inferredPackageId,
      seasonKey,
      features: normalizedFeatureRows,
    });

    index = cursor - 1;
  }

  return sections;
}

function getBookingPackageFeaturesForSeason(featureSections, packageId, currentSeason) {
  const matches = featureSections.filter((section) => section.packageId === packageId);
  if (!matches.length) return [];

  const seasonMatch = matches.find((section) => section.seasonKey === currentSeason);
  if (seasonMatch) return seasonMatch.features;

  const noSeasonMatch = matches.find((section) => !section.seasonKey);
  if (noSeasonMatch) return noSeasonMatch.features;

  return matches[0].features;
}

function requireWebsiteFeedSheetId(res) {
  if (!PUBLISHED_PRICING_SHEET_ID) {
    res.status(500).json({
      error: "Missing WEBSITE_FEED_SHEET_ID env var"
    });
    return false;
  }

  return true;
}

function requireWebsiteContentSheetId(res) {
  if (!WEBSITE_CONTENT_SHEET_ID) {
    res.status(500).json({
      error: "Missing WEBSITE_CONTENT_SHEET_ID env var"
    });
    return false;
  }

  return true;
}

function parseIsoDate(dateStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateStr || ""));
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(year, month - 1, day);
  if (
    date.getFullYear() !== year ||
    date.getMonth() !== month - 1 ||
    date.getDate() !== day
  ) {
    return null;
  }

  return date;
}

function formatIsoDate(date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const year = String(date.getFullYear());
  return `${year}-${month}-${day}`;
}

function getWeekIdFromDate(date) {
  const monday = new Date(date);
  const day = monday.getDay();
  const diff = day === 0 ? -6 : 1 - day;
  monday.setDate(monday.getDate() + diff);
  return formatIsoDate(monday);
}

function coerceInteger(value, min, max) {
  const num = Number(value);
  if (!Number.isFinite(num)) return null;

  const int = Math.trunc(num);
  if (int < min || int > max) return null;
  return int;
}

function parseRequestedAddOns(addOns, addOnMeta) {
  if (!Array.isArray(addOns)) return [];

  return addOns.map((addOn, index) => {
    if (typeof addOn === "string") {
      return {
        index,
        id: addOn,
        title: addOn,
        itineraryTitle: addOn,
        meta: addOnMeta?.[addOn] || {},
      };
    }

    const id = String(addOn?.id || "").trim();
    return {
      index,
      id,
      title: String(addOn?.title || id).trim(),
      itineraryTitle: String(addOn?.itineraryTitle || addOn?.title || id).trim(),
      meta: addOnMeta?.[id] || addOn?.meta || {},
    };
  });
}

async function readFeeConfig() {
  if (!PUBLISHED_PRICING_SHEET_ID) {
    throw new Error("Missing WEBSITE_FEED_SHEET_ID env var");
  }

  const values = await readSheetRange(PUBLISHED_PRICING_SHEET_ID, PUBLISHED_UPSELLS_V4_FEE_RANGE);
  const petFee = parseMoney(values?.[0]?.[0]);
  const additionalGuestFee = parseMoney(values?.[1]?.[0]);
  const cleaningFee = parseMoney(values?.[2]?.[0]);

  return {
    petFee,
    additionalGuestFee,
    cleaningFee,
  };
}

function getSummaryRowAmount(summaryRows, key) {
  const amount = summaryRows.find(row => row.key === key)?.amount;
  return Number.isFinite(amount) ? amount : null;
}

function rowsToPackagePricingRules(values) {
  return (values || [])
    .map((row) => ({
      package_name: String(row?.[0] || "").trim(),
      nights: row?.[1],
      package_subtotal: row?.[2],
    }))
    .filter((row) => row.package_name && parseMoney(row.package_subtotal) != null);
}

function getMultiplierByName(markupRows) {
  return (markupRows || []).reduce((acc, row) => {
    const key = normalizeKey(row?.[0]);
    if (!key) return acc;

    const raw = row?.[1];
    const amount = parseMoney(raw);
    acc[key] = amount == null ? 0 : String(raw || "").includes("%") ? amount / 100 : amount;
    return acc;
  }, {});
}

function getNamedMarkup(markupByName, name) {
  return markupByName[normalizeKey(name)] || 0;
}

function rowsToAddOnPricingRules(values, {
  category,
  pricingType = "flat",
  markup = 0,
  forcePrice = null,
} = {}) {
  return (values || [])
    .map((row) => {
      const label = String(row?.[0] || "").trim();
      if (!label) return null;

      const basePrice = forcePrice != null ? forcePrice : parseMoney(row?.[1]);
      if (basePrice == null) return null;

      return {
        add_on_key: normalizeKey(label),
        sheet_label: label,
        category,
        pricing_type: pricingType,
        unit_price: Number((basePrice * (1 + markup)).toFixed(2)),
      };
    })
    .filter(Boolean);
}

async function readCodeQuoteRules() {
  if (!PUBLISHED_PRICING_SHEET_ID) {
    throw new QuoteEngineConfigurationError("Missing WEBSITE_FEED_SHEET_ID env var");
  }

  const [
    packageRange,
    trailheadRange,
    chefRange,
    photographyRange,
    fishingRange,
    otherRange,
    utvWeekenderRange,
    markupRange,
  ] = await readSheetRanges(PUBLISHED_PRICING_SHEET_ID, [
    QUOTE_PACKAGE_PRICING_RANGE,
    PUBLISHED_UPSELLS_V4_TRAILHEAD_RANGE,
    PUBLISHED_UPSELLS_V4_CHEF_RANGE,
    PUBLISHED_UPSELLS_V4_PHOTOGRAPHY_RANGE,
    PUBLISHED_UPSELLS_V4_FISHING_RANGE,
    PUBLISHED_UPSELLS_V4_OTHER_RANGE,
    PUBLISHED_UPSELLS_V4_UTV_WEEKENDER_RANGE,
    PUBLISHED_MULTIPLIERS_V4_RANGE,
  ]);

  const fees = await readFeeConfig();
  const markupByName = getMultiplierByName(markupRange.values);

  return {
    packagePricingRows: rowsToPackagePricingRules(packageRange.values),
    addOnPricingRows: [
      ...rowsToAddOnPricingRules(trailheadRange.values, {
        category: "trailhead",
        pricingType: "flat",
        markup: getNamedMarkup(markupByName, "Trailhead machines"),
      }),
      ...rowsToAddOnPricingRules(chefRange.values, {
        category: "chef",
        pricingType: "per_guest",
        markup: getNamedMarkup(markupByName, "Private chef plates"),
      }),
      ...rowsToAddOnPricingRules(photographyRange.values, {
        category: "photography",
        pricingType: "flat",
      }),
      ...rowsToAddOnPricingRules(fishingRange.values, {
        category: "fishing",
        pricingType: "flat",
        markup: getNamedMarkup(markupByName, "Fishing"),
      }),
      // UTV weekender SKUs: read AS-IS, no markup (the feed holds final prices).
      // Distinct category so the flat weekender SKUs (A29:B32) are matched only
      // by the UTV combo pricer and never collide with the legacy, marked-up
      // trailhead weekender rows (A3:B13).
      ...rowsToAddOnPricingRules(utvWeekenderRange.values, {
        category: "utv_weekender",
        pricingType: "flat",
      }),
      ...rowsToAddOnPricingRules(otherRange.values, {
        category: "other",
        pricingType: "flat",
      }).map((rule) => ({
        ...rule,
        pricing_type: normalizeKey(rule.sheet_label).includes("golf_accommodations")
          ? "per_day"
          : rule.pricing_type,
        category: normalizeKey(rule.sheet_label).includes("golf_accommodations")
          ? "golf"
          : rule.category,
        unit_price: Number((rule.unit_price * (1 + getNamedMarkup(markupByName, rule.sheet_label))).toFixed(2)),
      })),
    ],
    feeRows: [
      {
        fee_key: "cleaning",
        label: "Cleaning",
        trigger_type: "always",
        quantity_source: "flat",
        pricing_type: "flat",
        unit_price: fees.cleaningFee,
      },
      {
        fee_key: "pet",
        label: "Pet",
        trigger_type: "pets_exact",
        threshold: 3,
        quantity_source: "flat",
        pricing_type: "flat",
        unit_price: fees.petFee,
      },
      // No additional-guest fee: the only guest fee is the 3rd-pet fee. Parties
      // over 16 are routed to Contact Us, so there is nothing to charge above 16.
    ],
  };
}

// PUBLIC endpoint: package price for a specific package_id.
app.get("/public/package-price", async (req, res) => {
  try {
    if (!requireWebsiteFeedSheetId(res)) return;

    const packageId = String(req.query.package_id || "");
    const nights = Number(req.query.nights || 0);

    if (!packageId) {
      return res.status(400).json({
        error: "Missing required query params",
        required: ["package_id"]
      });  
    }

    const values = await readSheetRange(PUBLISHED_PRICING_SHEET_ID, PRICING_V4_RANGE);
    const rows = rowsToNormalizedObjects(values.slice(PRICING_V4_HEADER_ROW_INDEX));
    const sheetPackageName = PACKAGE_V4_NAMES[packageId] || packageId;
    const requestedNights = nights || DEFAULT_V4_NIGHTS;

    const row = rows.find(r =>
      String(r.package || "").trim() === sheetPackageName &&
      Number(r.nights_anchor || 0) === requestedNights
    );

    if (!row) {
      return res.status(404).json({
        error: "Package price not found",
        packageId,
        sheetPackageName,
        nights: requestedNights,
      });
    }

    const listPrice = parseMoney(row.list_price);
    if (listPrice == null) {
      return res.status(500).json({
        error: "Invalid 'List price' value in pricing sheet",
        packageId,
        sheetPackageName,
        nights: requestedNights,
      });
    }

    const perNight = listPrice / requestedNights;

    return res.json({
      input: {
        package_id: packageId,
        nights: requestedNights,
        pricingSheet: PRICING_V4_SHEET,
      },
      package: {
        package_id: packageId,
        sheet_name: sheetPackageName,
        currency: "USD",
      },
      pricing: {
        totalPrice: Number(listPrice.toFixed(2)),
        perNight: Number(perNight.toFixed(2)),
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error", message: err?.message || String(err) });
  }
});

app.get("/public/fee-config", async (req, res) => {
  try {
    if (!requireWebsiteFeedSheetId(res)) return;

    const fees = await readFeeConfig();
    return res.json({
      fees: {
        petFee: fees.petFee != null ? Number(fees.petFee.toFixed(2)) : null,
        additionalGuestFee: fees.additionalGuestFee != null ? Number(fees.additionalGuestFee.toFixed(2)) : null,
        cleaningFee: fees.cleaningFee != null ? Number(fees.cleaningFee.toFixed(2)) : null,
        currency: "USD",
      }
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error", message: err?.message || String(err) });
  }
});

app.get("/public/signature-add-ons", async (req, res) => {
  try {
    if (!requireWebsiteContentSheetId(res)) return;

    const values = await readSheetRange(WEBSITE_CONTENT_SHEET_ID, BOOKING_ADD_ONS_RANGE);
    const rows = values.slice(1);

    const addOns = rows
      .map((row) => {
        const cardTitle = String(row?.[0] || "").trim();
        const itineraryTitle = String(row?.[1] || "").trim();
        const description = String(row?.[2] || "").trim();
        const price = String(row?.[3] || "").trim();
        const pricingUnit = String(row?.[4] || "").trim();
        const displayPrice = String(row?.[5] || "").trim();
        const note = String(row?.[6] || "").trim(); // Column G: pop-up fine print
        const details = String(row?.[7] || "").trim(); // Column H: "More details" pop-up body

        if (!cardTitle) return null;

        return {
          id: normalizeKey(itineraryTitle || cardTitle),
          title: cardTitle,
          itineraryTitle: itineraryTitle || cardTitle,
          description,
          price,
          pricingUnit,
          displayPrice,
          note,
          details,
        };
      })
      .filter(Boolean);

    return res.json({
      source: {
        spreadsheetId: WEBSITE_CONTENT_SHEET_ID,
        sheet: BOOKING_ADD_ONS_SHEET,
        range: BOOKING_ADD_ONS_RANGE,
      },
      addOns,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error", message: err?.message || String(err) });
  }
});

app.get("/public/ai-week-preview", async (req, res) => {
  try {
    if (!requireWebsiteContentSheetId(res)) return;

    const values = await readSheetRange(WEBSITE_CONTENT_SHEET_ID, BOOKING_AI_WEEK_RANGE);
    const rows = rowsToNormalizedObjects(values)
      .map((row) => {
        const normalizedRow = Object.fromEntries(
          Object.entries(row).map(([key, value]) => [key, String(value || "").trim()])
        );

        const hasContent = Object.values(normalizedRow).some(Boolean);
        if (!hasContent) return null;

        return normalizedRow;
      })
      .filter(Boolean);

    return res.json({
      source: {
        spreadsheetId: WEBSITE_CONTENT_SHEET_ID,
        sheet: BOOKING_AI_WEEK_SHEET,
        range: BOOKING_AI_WEEK_RANGE,
      },
      weekPreview: rows,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error", message: err?.message || String(err) });
  }
});

app.get("/public/page-titles", async (req, res) => {
  try {
    if (!requireWebsiteContentSheetId(res)) return;

    const values = await readSheetRange(WEBSITE_CONTENT_SHEET_ID, BOOKING_PAGE_TITLES_RANGE);
    const rows = rowsToNormalizedObjects(values)
      .map((row) => ({
        step_key: String(row.step_key || "").trim(),
        variant_key: String(row.variant_key || "").trim(),
        title: String(row.title || "").trim(),
        subtitle: String(row.subtitle || "").trim(),
        document_title: String(row.document_title || "").trim(),
      }))
      .filter((row) => row.step_key);

    return res.json({
      source: {
        spreadsheetId: WEBSITE_CONTENT_SHEET_ID,
        sheet: BOOKING_PAGE_TITLES_SHEET,
        range: BOOKING_PAGE_TITLES_RANGE,
      },
      pageTitles: rows,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error", message: err?.message || String(err) });
  }
});

app.get("/public/booking-packages", async (req, res) => {
  try {
    if (!requireWebsiteContentSheetId(res)) return;

    const [packagesSheet, featureSheet] = await readSheetRanges(WEBSITE_CONTENT_SHEET_ID, [
      BOOKING_PACKAGES_RANGE,
      BOOKING_PACKAGE_FEATURES_RANGE,
    ]);
    const values = packagesSheet?.values || [];
    const featureSections = parseBookingPackageFeatures(featureSheet?.values || []);
    const currentSeason = getActiveSeasonKey();
    const packages = rowsToNormalizedObjects(values)
      .map((row) => {
        const packageId = getBookingPackageId(row);
        const packageKey = String(row.package_key || "").trim();
        const title = String(row.title || "").trim();
        if (!packageId || !packageKey || !title) return null;

        const explicitSeason = String(row.season || row.season_key || "").trim();
        const normalizedSeason = detectSeasonKey(explicitSeason);
        const bullets = Object.entries(row)
          .filter(([key, value]) => key.startsWith("bullet") && String(value || "").trim())
          .sort(([a], [b]) => {
            const aIndex = Number(a.replace(/[^0-9]/g, "")) || 0;
            const bIndex = Number(b.replace(/[^0-9]/g, "")) || 0;
            return aIndex - bIndex;
          })
          .map(([, value]) => String(value || "").trim());
        const dynamicFeatures = getBookingPackageFeaturesForSeason(featureSections, packageId, currentSeason);
        const featureGroups = dynamicFeatures.length > 0
          ? buildFeatureGroupsForPackage(dynamicFeatures, title)
          : buildDefaultPackageFeatureGroups(bullets, title);
        const displayBullets = dynamicFeatures.length > 0
          ? dynamicFeatures.map((feature) => String(feature.cardName || "").trim()).filter(Boolean)
          : bullets;

        return {
          packageKey,
          packageId,
          displayOrder: Number(row.display_order || 0) || 0,
          isActive: parseBoolean(row.is_active),
          seasonKey: normalizedSeason,
          title,
          subtitle: String(row.subtitle || "").trim(),
          badgeText: String(row.badge_text || "").trim(),
          ctaLabel: String(row.cta_label || "").trim(),
          bullets: displayBullets,
          ...(featureGroups.length > 0 ? { featureGroups } : {}),
        };
      })
      .filter(Boolean)
      .filter((row) => row.isActive)
      .filter((row) => !row.seasonKey || row.seasonKey === currentSeason)
      .sort((a, b) => a.displayOrder - b.displayOrder);

    return res.json({
      source: {
        spreadsheetId: WEBSITE_CONTENT_SHEET_ID,
        sheets: [
          {
            sheet: BOOKING_PACKAGES_SHEET,
            range: BOOKING_PACKAGES_RANGE,
          },
          {
            sheet: BOOKING_PACKAGE_FEATURES_SHEET,
            range: BOOKING_PACKAGE_FEATURES_RANGE,
          },
        ],
      },
      meta: {
        currentSeason,
      },
      packages,
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "Server error", message: err?.message || String(err) });
  }
});

app.post("/public/reservation-summary-quote", async (req, res) => {
  try {
    if (!requireWebsiteFeedSheetId(res)) return;

    const packageId = String(req.body?.package_id || "");
    const checkInStr = String(req.body?.check_in || "");
    const checkOutStr = String(req.body?.check_out || "");
    const guests = coerceInteger(req.body?.guests, 1, 16);
    const pets = coerceInteger(req.body?.pets, 0, 3);
    const requestedAddOns = parseRequestedAddOns(req.body?.add_ons, req.body?.add_on_meta);
    const sheetPackageName = PACKAGE_V4_NAMES[packageId];
    const checkInDate = parseIsoDate(checkInStr);
    const checkOutDate = parseIsoDate(checkOutStr);

    if (!sheetPackageName || !checkInDate || !checkOutDate || guests == null || pets == null) {
      return res.status(400).json({
        error: "Invalid request payload",
        required: {
          package_id: Object.keys(PACKAGE_V4_NAMES),
          check_in: "YYYY-MM-DD",
          check_out: "YYYY-MM-DD",
          guests: "integer 1-16",
          pets: "integer 0-3",
        },
      });
    }

    const nights = Math.round((checkOutDate - checkInDate) / 86400000);
    if (nights <= 0) {
      return res.status(400).json({ error: "check_out must be after check_in" });
    }

    const weekId = getWeekIdFromDate(checkInDate);
    // Summer/direct-lodging: caller passes the Hostaway nightly total. When present
    // (> 0), the engine uses it instead of the flat ladder and skips the cleaning fee.
    const lodgingSubtotal = Number(req.body?.lodging_subtotal) || undefined;
    const rules = await readCodeQuoteRules();
    const pricing = calculateReservationQuote({
      package_id: packageId,
      package_name: sheetPackageName,
      week_id: weekId,
      check_in: checkInStr,
      check_out: checkOutStr,
      nights,
      guests,
      pets,
      requestedAddOns,
      lodgingSubtotal,
    }, rules);

    return res.json({
      input: {
        package_id: packageId,
        package_name: sheetPackageName,
        week_id: weekId,
        check_in: checkInStr,
        check_out: checkOutStr,
        nights,
        guests,
        pets,
      },
      pricing: {
        packageSubtotal: Number(pricing.packageSubtotal.toFixed(2)),
        addOnsSubtotal: Number(pricing.addOnsSubtotal.toFixed(2)),
        finalTotal: Number(pricing.finalTotal.toFixed(2)),
        effectiveNightlyRate: getSummaryRowAmount(pricing.summaryRows, "effective_nightly_rate"),
        baseNightlyRate: getSummaryRowAmount(pricing.summaryRows, "base_nightly_rate"),
        feesPerNight: getSummaryRowAmount(pricing.summaryRows, "total_fees_per_night"),
        addOnsPerNight: getSummaryRowAmount(pricing.summaryRows, "total_add_ons_per_night"),
        currency: "USD",
      },
      fees: {
        petFee: pricing.fees.petFee != null ? Number(pricing.fees.petFee.toFixed(2)) : null,
        additionalGuestFee: pricing.fees.additionalGuestFee != null ? Number(pricing.fees.additionalGuestFee.toFixed(2)) : null,
        cleaningFee: pricing.fees.cleaningFee != null ? Number(pricing.fees.cleaningFee.toFixed(2)) : null,
        currency: "USD",
      },
      feeDetails: pricing.feeDetails,
      addOns: pricing.addOnDetails,
      breakdown: pricing.summaryRows,
      debug: pricing.debug,
    });
  } catch (err) {
    console.error(err);
    if (err instanceof QuoteEngineConfigurationError) {
      return res.status(501).json({
        error: "Code quote engine is not fully configured",
        message: err.message,
        code: err.code,
        details: err.details || {},
      });
    }
    return res.status(500).json({ error: "Server error", message: err?.message || String(err) });
  }
});

app.listen(PORT, () => {
  console.log(`se-pricing-api listening on port ${PORT}`);
});

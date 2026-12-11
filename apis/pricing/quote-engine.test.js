import assert from "node:assert/strict";
import test from "node:test";
import { QuoteEngineConfigurationError, calculateReservationQuote } from "./quote-engine.js";

const baseInput = {
  package_id: "signature",
  package_name: "The Summertime Signature Week",
  week_id: "2026-07-06",
  check_in: "2026-07-06",
  check_out: "2026-07-13",
  nights: 7,
  guests: 16,
  pets: 0,
  requestedAddOns: [],
};

const packagePricingRows = [
  {
    package: "The Summertime Signature Week",
    nights_anchor: "7",
    list_price: "$7,000.00",
  },
];

test("calculates a base package quote from read-only pricing rows", () => {
  const quote = calculateReservationQuote(baseInput, {
    packagePricingRows,
    addOnPricingRows: [],
    feeRows: [],
  });

  assert.equal(quote.packageSubtotal, 7000);
  assert.equal(quote.addOnsSubtotal, 0);
  assert.equal(quote.finalTotal, 7000);
  assert.equal(quote.summaryRows.find((row) => row.key === "base_nightly_rate")?.amount, 1000);
  assert.equal(quote.summaryRows.find((row) => row.key === "effective_nightly_rate")?.amount, 1000);
});

test("applies known fee rules without writing to a simulator sheet", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    guests: 18,
    pets: 3,
  }, {
    packagePricingRows,
    addOnPricingRows: [],
    feeRows: [
      {
        fee_key: "pet",
        label: "Pet",
        trigger_type: "pets_exact",
        threshold: 3,
        quantity_source: "flat",
        pricing_type: "flat",
        unit_price: "$250",
      },
      {
        fee_key: "additional_guest_s",
        label: "Additional guest(s)",
        trigger_type: "guests_over_threshold",
        threshold: 16,
        quantity_source: "flat",
        pricing_type: "flat",
        unit_price: "$100",
      },
    ],
  });

  assert.equal(quote.addOnsSubtotal, 0);
  assert.equal(quote.finalTotal, 7350);
  assert.deepEqual(quote.feeDetails.map((fee) => [fee.key, fee.totalPrice, fee.nightlyPrice]), [
    ["pet", 250, 35.71],
    ["additional_guest_s", 100, 14.29],
  ]);
});

test("always applies cleaning fee before conditional fees", () => {
  const quote = calculateReservationQuote(baseInput, {
    packagePricingRows,
    addOnPricingRows: [],
    feeRows: [
      {
        fee_key: "cleaning",
        label: "Cleaning",
        trigger_type: "always",
        quantity_source: "flat",
        pricing_type: "flat",
        unit_price: "$100",
      },
      {
        fee_key: "pet",
        label: "Pet",
        trigger_type: "pets_exact",
        threshold: 3,
        quantity_source: "flat",
        pricing_type: "flat",
        unit_price: "$250",
      },
      {
        fee_key: "additional_guest_s",
        label: "Additional guest(s)",
        trigger_type: "guests_over_threshold",
        threshold: 16,
        quantity_source: "flat",
        pricing_type: "flat",
        unit_price: "$100",
      },
    ],
  });

  assert.equal(quote.finalTotal, 7100);
  assert.deepEqual(quote.feeDetails.map((fee) => [fee.key, fee.totalPrice, fee.nightlyPrice]), [
    ["cleaning", 100, 14.29],
  ]);
  assert.equal(quote.summaryRows.find((row) => row.key === "total_fees_per_night")?.amount, 14.29);
  assert.equal(quote.fees.cleaningFee, 100);
});

test("requires add-on pricing rows for selected add-ons", () => {
  assert.throws(
    () => calculateReservationQuote({
      ...baseInput,
      requestedAddOns: [
        {
          id: "private_chef_dinner",
          title: "Private chef dinner",
          itineraryTitle: "Private chef dinner",
          meta: { guestCount: 10 },
        },
      ],
    }, {
      packagePricingRows,
      addOnPricingRows: [],
      feeRows: [],
    }),
    QuoteEngineConfigurationError
  );
});

test("calculates configured add-ons by pricing unit", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    requestedAddOns: [
      {
        id: "private_chef_dinner",
        title: "Private chef dinner",
        itineraryTitle: "Private chef dinner",
        meta: { guestCount: 10 },
      },
    ],
  }, {
    packagePricingRows,
    addOnPricingRows: [
      {
        add_on_key: "private_chef_dinner",
        sheet_label: "Private chef dinner | per plate",
        pricing_type: "per_guest",
        unit_price: "$125",
      },
    ],
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 1250);
  assert.equal(quote.finalTotal, 8250);
  assert.equal(quote.addOnDetails[0].sheetQuantity, 10);
  assert.equal(quote.addOnDetails[0].totalPrice, 1250);
});

test("matches storefront add-on labels to their pricing sheet labels", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    nights: 3,
    guests: 17,
    requestedAddOns: [
      {
        id: "chef_dinner",
        title: "Chef Dinner",
        itineraryTitle: "Chef Dinner",
        meta: { guestCount: 17 },
      },
      {
        id: "grocery_stock_delivery",
        title: "Grocery Stock & Delivery",
        itineraryTitle: "Grocery Stock & Delivery",
        meta: {},
      },
      {
        id: "late_check_out",
        title: "Late Check-Out",
        itineraryTitle: "Late Check-Out",
        meta: {},
      },
    ],
  }, {
    packagePricingRows: [
      {
        package: "The Summertime Signature Week",
        nights_anchor: "3",
        list_price: "$3,000.00",
      },
    ],
    addOnPricingRows: [
      {
        add_on_key: "private_chef_dinner_per_plate",
        sheet_label: "Private chef dinner | per plate",
        pricing_type: "per_guest",
        unit_price: "$152",
      },
      {
        add_on_key: "grocery_stock_delivery",
        sheet_label: "Grocery stock & delivery",
        pricing_type: "flat",
        unit_price: "$400",
      },
      {
        add_on_key: "late_checkout",
        sheet_label: "Late checkout",
        pricing_type: "flat",
        unit_price: "$50",
      },
    ],
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 3034);
  assert.deepEqual(quote.addOnDetails.map((addOn) => addOn.sheetLabel), [
    "Private chef dinner | per plate",
    "Grocery stock & delivery",
    "Late checkout",
  ]);
});

const weekenderUtvPricingRows = [
  {
    add_on_key: "utv_4_seater_weekender",
    sheet_label: "UTV | 4-seater | weekender",
    category: "utv_weekender",
    pricing_type: "flat",
    unit_price: "$1,390",
  },
  {
    add_on_key: "utv_6_seater_weekender",
    sheet_label: "UTV | 6-seater | weekender",
    category: "utv_weekender",
    pricing_type: "flat",
    unit_price: "$1,650",
  },
  {
    add_on_key: "utv_5_seater_weekender",
    sheet_label: "UTV | 5-seater | weekender",
    category: "utv_weekender",
    pricing_type: "flat",
    unit_price: "$1,650",
  },
  {
    add_on_key: "utv_2_seater_weekender",
    sheet_label: "UTV | two 2-seaters | weekender",
    category: "utv_weekender",
    pricing_type: "flat",
    unit_price: "$2,350",
  },
];

test("prices the website UTV adventure at the selected flat weekender SKU", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    requestedAddOns: [
      {
        id: "utv_adventure",
        title: "Family UTV Adventure",
        itineraryTitle: "Family UTV Adventure",
        meta: { riderCount: 6, menuSelection: "6-Seater" },
      },
    ],
  }, {
    packagePricingRows,
    addOnPricingRows: weekenderUtvPricingRows,
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 1650);
  assert.equal(quote.addOnDetails[0].sheetLabel, "UTV | 6-seater | weekender");
  assert.equal(quote.addOnDetails[0].sheetQuantity, 1);
  assert.equal(quote.addOnDetails[0].totalPrice, 1650);
});

test("charges one flat UTV SKU regardless of nights or rider count", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    nights: 3,
    requestedAddOns: [
      {
        id: "utv_adventure",
        title: "Family UTV Adventure",
        itineraryTitle: "Family UTV Adventure",
        meta: { riderCount: 2, menuSelection: "Two 2-Seaters" },
      },
    ],
  }, {
    packagePricingRows: [
      { package: "The Summertime Signature Week", nights_anchor: "3", list_price: "$3,000.00" },
    ],
    addOnPricingRows: weekenderUtvPricingRows,
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 2350);
  assert.equal(quote.addOnDetails[0].sheetLabel, "UTV | two 2-seaters | weekender");
  assert.equal(quote.addOnDetails[0].sheetQuantity, 1);
});

test("falls back to the cheapest single UTV machine that fits when none is chosen", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    requestedAddOns: [
      {
        id: "utv_adventure",
        title: "Family UTV Adventure",
        itineraryTitle: "Family UTV Adventure",
        meta: { riderCount: 3 },
      },
    ],
  }, {
    packagePricingRows,
    addOnPricingRows: weekenderUtvPricingRows,
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 1390);
  assert.equal(quote.addOnDetails[0].sheetLabel, "UTV | 4-seater | weekender");
});

test("treats the UTV adventure as contact-to-book when no SKU is in the feed", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    requestedAddOns: [
      {
        id: "utv_adventure",
        title: "Family UTV Adventure",
        itineraryTitle: "Family UTV Adventure",
        meta: { menuSelection: "6-Seater" },
      },
    ],
  }, {
    packagePricingRows,
    addOnPricingRows: [],
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 0);
  assert.equal(quote.finalTotal, 7000);
  assert.equal(quote.addOnDetails[0].priceStatus, "tbd");
  assert.equal(quote.addOnDetails[0].totalPrice, null);
});

test("prices the website UTV adventure from a machine-builder combo", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    requestedAddOns: [
      {
        id: "utv_adventure",
        title: "Family UTV Adventure",
        itineraryTitle: "Family UTV Adventure",
        meta: { riderCount: 11, utvMachines: { fourSeater: 0, fiveSeater: 1, sixSeater: 1, twoSeaterPair: 0 } },
      },
    ],
  }, {
    packagePricingRows,
    addOnPricingRows: [
      { add_on_key: "utv_4_seater_weekender", sheet_label: "UTV | 4-seater | weekender", category: "utv_weekender", pricing_type: "flat", unit_price: "$1,390" },
      { add_on_key: "utv_5_seater_weekender", sheet_label: "UTV | 5-seater | weekender", category: "utv_weekender", pricing_type: "flat", unit_price: "$1,650" },
      { add_on_key: "utv_6_seater_weekender", sheet_label: "UTV | 6-seater | weekender", category: "utv_weekender", pricing_type: "flat", unit_price: "$1,650" },
    ],
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 3300);
  assert.equal(quote.addOnDetails[0].totalPrice, 3300);
  assert.equal(quote.addOnDetails[0].priceStatus, "code");
});

test("prices UTV machine-builder combinations from flat weekender SKUs", () => {
  const cases = [
    {
      name: "single 4-seater",
      riderCount: 4,
      machines: { fourSeater: 1, fiveSeater: 0, sixSeater: 0, twoSeaterPair: 0 },
      total: 1390,
      labels: ["UTV | 4-seater | weekender"],
    },
    {
      name: "single 5-seater",
      riderCount: 5,
      machines: { fourSeater: 0, fiveSeater: 1, sixSeater: 0, twoSeaterPair: 0 },
      total: 1650,
      labels: ["UTV | 5-seater | weekender"],
    },
    {
      name: "single 6-seater",
      riderCount: 6,
      machines: { fourSeater: 0, fiveSeater: 0, sixSeater: 1, twoSeaterPair: 0 },
      total: 1650,
      labels: ["UTV | 6-seater | weekender"],
    },
    {
      name: "two 2-seaters",
      riderCount: 4,
      machines: { fourSeater: 0, fiveSeater: 0, sixSeater: 0, twoSeaterPair: 1 },
      total: 2350,
      labels: ["UTV | two 2-seaters | weekender"],
    },
    {
      name: "mixed 4- and 6-seater",
      riderCount: 10,
      machines: { fourSeater: 1, fiveSeater: 0, sixSeater: 1, twoSeaterPair: 0 },
      total: 3040,
      labels: ["UTV | 4-seater | weekender", "UTV | 6-seater | weekender"],
    },
  ];

  for (const testCase of cases) {
    const quote = calculateReservationQuote({
      ...baseInput,
      requestedAddOns: [
        {
          id: "utv_adventure",
          title: "Family UTV Adventure",
          itineraryTitle: "Family UTV Adventure",
          meta: { riderCount: testCase.riderCount, utvMachines: testCase.machines },
        },
      ],
    }, {
      packagePricingRows,
      addOnPricingRows: weekenderUtvPricingRows,
      feeRows: [],
    });

    assert.equal(quote.addOnsSubtotal, testCase.total, testCase.name);
    assert.equal(quote.addOnDetails[0].totalPrice, testCase.total, testCase.name);
    assert.equal(quote.addOnDetails[0].priceStatus, "code", testCase.name);
    for (const label of testCase.labels) {
      assert.match(quote.addOnDetails[0].sheetLabel, new RegExp(label.replace(/[|]/g, "\\|")), testCase.name);
    }
  }
});

test("marks UTV machine-builder combo TBD if any selected SKU is missing", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    requestedAddOns: [
      {
        id: "utv_adventure",
        title: "Family UTV Adventure",
        itineraryTitle: "Family UTV Adventure",
        meta: { riderCount: 5, utvMachines: { fourSeater: 0, fiveSeater: 1, sixSeater: 0, twoSeaterPair: 0 } },
      },
    ],
  }, {
    packagePricingRows,
    addOnPricingRows: weekenderUtvPricingRows.filter((row) => row.add_on_key !== "utv_5_seater_weekender"),
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 0);
  assert.equal(quote.addOnDetails[0].priceStatus, "tbd");
  assert.equal(quote.addOnDetails[0].totalPrice, null);
});

test("ignores legacy marked-up trailhead weekender rows and uses the flat block", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    requestedAddOns: [
      {
        id: "utv_adventure",
        title: "Family UTV Adventure",
        itineraryTitle: "Family UTV Adventure",
        meta: { riderCount: 2, utvMachines: { fourSeater: 1, fiveSeater: 0, sixSeater: 0, twoSeaterPair: 0 } },
      },
    ],
  }, {
    packagePricingRows,
    addOnPricingRows: [
      // Legacy trailhead row: wholesale $699 + 25% markup = $873.75, same SKU
      // label, loaded first. Must NOT be matched.
      { add_on_key: "utv_4_seater_weekender", sheet_label: "UTV | 4-seater | weekender", category: "trailhead", pricing_type: "flat", unit_price: 873.75 },
      // New flat weekender block, read as-is.
      { add_on_key: "utv_4_seater_weekender", sheet_label: "UTV | 4-seater | weekender", category: "utv_weekender", pricing_type: "flat", unit_price: "$1,390" },
    ],
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 1390);
  assert.equal(quote.addOnDetails[0].totalPrice, 1390);
  assert.equal(quote.addOnDetails[0].priceStatus, "code");
});

test("charges website photography from the pricing sheet", () => {
  const quote = calculateReservationQuote({
    ...baseInput,
    requestedAddOns: [
      {
        id: "family_photography",
        title: "Family Photography",
        itineraryTitle: "Family Photography",
        meta: {},
      },
    ],
  }, {
    packagePricingRows,
    addOnPricingRows: [
      {
        add_on_key: "photography_session_60_mins_brittny",
        sheet_label: "Photography session | 60-mins | Brittny",
        pricing_type: "flat",
        unit_price: "$480",
      },
    ],
    feeRows: [],
  });

  assert.equal(quote.addOnsSubtotal, 480);
  assert.equal(quote.finalTotal, 7480);
  assert.equal(quote.addOnDetails[0].sheetLabel, "Photography session | 60-mins | Brittny");
});

test("matches the simulator screenshot-style all-inclusive quote breakdown", () => {
  const quote = calculateReservationQuote({
    package_id: "allInclusive",
    package_name: "The All-Inclusive Northwoods Family Week",
    week_id: "2026-06-29",
    check_in: "2026-06-30",
    check_out: "2026-07-06",
    nights: 6,
    guests: 17,
    pets: 3,
    requestedAddOns: [
      { id: "utv_6_seater_weekender", title: "UTV | 6-seater | weekender", itineraryTitle: "UTV | 6-seater | weekender", meta: { riderCount: 1 } },
      { id: "private_chef_dinner", title: "Private chef dinner", itineraryTitle: "Private chef dinner", meta: { guestCount: 1 } },
      { id: "photography_session_60_mins_brittny", title: "Photography session | 60-mins | Brittny", itineraryTitle: "Photography session | 60-mins | Brittny", meta: {} },
      { id: "golf_accommodations", title: "Golf accommodations", itineraryTitle: "Golf accommodations", meta: { playerCount: 4, roundCount: 1 } },
      { id: "early_check_in", title: "Early check-in", itineraryTitle: "Early check-in", meta: {} },
      { id: "late_checkout", title: "Late checkout", itineraryTitle: "Late checkout", meta: {} },
      { id: "grocery_stock_delivery", title: "Grocery stock & delivery", itineraryTitle: "Grocery stock & delivery", meta: {} },
      { id: "dedicated_trip_concierge", title: "Dedicated trip concierge", itineraryTitle: "Dedicated trip concierge", meta: {} },
    ],
  }, {
    packagePricingRows: [
      {
        package_name: "The All-Inclusive Northwoods Family Week",
        nights: "6",
        package_subtotal: "$30,625",
      },
    ],
    addOnPricingRows: [
      { add_on_key: "utv_6_seater_weekender", sheet_label: "UTV | 6-seater | weekender", pricing_type: "per_rider", unit_price: 1123.75 },
      { add_on_key: "private_chef_dinner_per_plate", sheet_label: "Private chef dinner | per plate", pricing_type: "per_guest", unit_price: 152 },
      { add_on_key: "photography_session_60_mins_brittny", sheet_label: "Photography session | 60-mins | Brittny", pricing_type: "flat", unit_price: 0 },
      { add_on_key: "golf_accommodations", sheet_label: "Golf accommodations", pricing_type: "per_day", unit_price: 125 },
      { add_on_key: "early_check_in", sheet_label: "Early check-in", pricing_type: "flat", unit_price: 31.25 },
      { add_on_key: "late_checkout", sheet_label: "Late checkout", pricing_type: "flat", unit_price: 31.25 },
      { add_on_key: "grocery_stock_delivery", sheet_label: "Grocery stock & delivery", pricing_type: "flat", unit_price: 125 },
      { add_on_key: "dedicated_trip_concierge", sheet_label: "Dedicated trip concierge", pricing_type: "flat", unit_price: 625 },
    ],
    feeRows: [
      { fee_key: "pet_fee", label: "Pet", trigger_type: "pets_exact", threshold: 3, quantity_source: "flat", pricing_type: "flat", unit_price: 150 },
      { fee_key: "additional_guest_fee", label: "Additional guest(s)", trigger_type: "guests_over_threshold", threshold: 16, quantity_source: "flat", pricing_type: "flat", unit_price: 300 },
    ],
  });

  assert.equal(quote.packageSubtotal, 30625);
  assert.equal(quote.addOnsSubtotal, 2588.25);
  assert.equal(quote.finalTotal, 33663.25);
  assert.equal(quote.summaryRows.find((row) => row.key === "base_nightly_rate")?.amount, 5104.17);
  assert.equal(quote.summaryRows.find((row) => row.key === "total_fees_per_night")?.amount, 75);
  assert.equal(quote.summaryRows.find((row) => row.key === "total_add_ons_per_night")?.amount, 431.38);
  assert.equal(quote.summaryRows.find((row) => row.key === "effective_nightly_rate")?.amount, 5610.54);
});

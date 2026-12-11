// Custom field IDs are resolved from Hostaway's own field names, so creating a
// field in Hostaway is the whole setup. These tests pin that behaviour and,
// more importantly, pin that HOSTAWAY_CUSTOM_FIELD_MAP still wins wherever it
// is set, so nothing already configured changes.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const src = readFileSync(new URL("./index.js", import.meta.url), "utf8");
function extract(name) {
  const start = src.indexOf(`\nfunction ${name}(`);
  if (start === -1) throw new Error(`function ${name} not found`);
  const end = src.indexOf("\n}\n", start);
  if (end === -1) throw new Error(`end of ${name} not found`);
  return src.slice(start + 1, end + 3);
}

const NAMES = ["normalizeHostawayCustomFieldKey", "buildHostawayCustomFieldValues"];
const preamble = `
let cachedHostawayCustomFieldIdsByKey = null;
let HOSTAWAY_CUSTOM_FIELD_MAP_VALUE = {};
let VALUES = {};
function parseHostawayCustomFieldMap() { return HOSTAWAY_CUSTOM_FIELD_MAP_VALUE; }
function getHostawayCustomFieldValueMap() { return VALUES; }
function coercePositiveInteger(v) { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.floor(n) : null; }
function isSignatureBooking() { return true; }
function isHostawayAddOnsCustomFieldKey() { return false; }
function __setup({ ids, map, values }) {
  cachedHostawayCustomFieldIdsByKey = ids;
  HOSTAWAY_CUSTOM_FIELD_MAP_VALUE = map;
  VALUES = values;
}
`;
const sandbox = new Function(
  `${preamble}\n${NAMES.map(extract).join("\n")}\nreturn { ${NAMES.join(", ")}, __setup };`,
)();
const { buildHostawayCustomFieldValues, __setup, normalizeHostawayCustomFieldKey } = sandbox;

test("the Hostaway field named Payment_status resolves without any env config", () => {
  __setup({
    ids: { payment_status: 4417, booking_reference: 4401 },
    map: {},
    values: { paymentStatus: "Paid in Full", bookingReference: "TESTRES03" },
  });

  const values = buildHostawayCustomFieldValues({}, {});
  assert.deepEqual(
    values.sort((a, b) => a.customFieldId - b.customFieldId),
    [
      { customFieldId: 4401, value: "TESTRES03" },
      { customFieldId: 4417, value: "Paid in Full" },
    ],
  );
});

test("an explicitly mapped field still wins over the resolved one", () => {
  __setup({
    ids: { payment_status: 4417 },
    map: { payment_status: 9999 },
    values: { paymentStatus: "Paid in Full" },
  });

  const values = buildHostawayCustomFieldValues({}, {});
  assert.deepEqual(values, [{ customFieldId: 9999, value: "Paid in Full" }]);
});

test("a field with no value is not pushed, and nothing is pushed twice", () => {
  __setup({
    ids: { payment_status: 4417, season: 4402, package_type: 4403 },
    map: { season: 4402 },
    values: { paymentStatus: "Paid in Full", season: "Summer", packageType: "" },
  });

  const values = buildHostawayCustomFieldValues({}, {});
  const ids = values.map((entry) => entry.customFieldId).sort((a, b) => a - b);
  assert.deepEqual(ids, [4402, 4417], "empty package_type is skipped, season is not duplicated");
});

test("if the Hostaway lookup never ran, the env map alone still works", () => {
  __setup({
    ids: null,
    map: { payment_status: 4417 },
    values: { paymentStatus: "Partial Payment, $5,275.00 due Aug 14, 2026" },
  });

  const values = buildHostawayCustomFieldValues({}, {});
  assert.deepEqual(values, [
    { customFieldId: 4417, value: "Partial Payment, $5,275.00 due Aug 14, 2026" },
  ]);
});

test("Hostaway field names map to our keys regardless of casing or spacing", () => {
  for (const name of ["Payment_status", "Payment Status", "paymentStatus", "PAYMENT-STATUS"]) {
    assert.equal(normalizeHostawayCustomFieldKey(name), "payment_status", name);
  }
});

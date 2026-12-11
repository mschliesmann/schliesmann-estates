// Google Sheets access via a service-account JWT. No SDK dependency.
//
// Used by the guest review form (app/api/review/route.js) and by
// lib/guestbook.js (website inquiries, newsletter subscribers, do-not-contact)
// to write into the SE Guestbook workbook. The giveaway route carries its own copy of this
// logic from before this file existed; it was left alone on purpose so a
// finished campaign never gets touched by a refactor.
//
// Env vars (Netlify > Project configuration > Environment variables):
//   GOOGLE_SERVICE_ACCOUNT_JSON — full service-account key JSON. The workbook
//                                 must be shared with its client_email (Editor).

import crypto from "node:crypto";

let cachedToken = null; // { token, expiresAtMs }

function b64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

export async function getSheetsAccessToken() {
  if (cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.token;
  }

  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (!raw) throw new Error("GOOGLE_SERVICE_ACCOUNT_JSON not configured");
  const sa = JSON.parse(raw);
  const privateKey = (sa.private_key || "").replace(/\\n/g, "\n");

  const nowSec = Math.floor(Date.now() / 1000);
  const header = b64url(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const claims = b64url(
    JSON.stringify({
      iss: sa.client_email,
      scope: "https://www.googleapis.com/auth/spreadsheets",
      aud: "https://oauth2.googleapis.com/token",
      iat: nowSec,
      exp: nowSec + 3600
    })
  );
  const unsigned = `${header}.${claims}`;
  const signature = crypto
    .createSign("RSA-SHA256")
    .update(unsigned)
    .sign(privateKey)
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: `${unsigned}.${signature}`
    })
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Google token exchange failed: ${res.status} ${detail.slice(0, 200)}`);
  }
  const data = await res.json();
  cachedToken = {
    token: data.access_token,
    expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000
  };
  return cachedToken.token;
}

async function sheetsFetch(sheetId, path, options = {}) {
  if (!sheetId) throw new Error("Sheet ID not configured");
  const token = await getSheetsAccessToken();
  // A path that starts with ":" is a method on the workbook itself (":batchUpdate");
  // one that starts with "?" reads the workbook itself ("?fields=...").
  const sep = /^[:?]/.test(path) ? "" : "/";
  const res = await fetch(`https://sheets.googleapis.com/v4/spreadsheets/${sheetId}${sep}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(options.headers || {})
    }
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`Sheets API ${res.status}: ${detail.slice(0, 300)}`);
  }
  return res.json();
}

// Quote the tab name so tabs with spaces ("Guest Reviews") work in A1 ranges.
function tabRange(tab, cells) {
  return encodeURIComponent(`'${tab.replace(/'/g, "''")}'!${cells}`);
}

export async function readRange(sheetId, tab, cells) {
  const data = await sheetsFetch(sheetId, `values/${tabRange(tab, cells)}`);
  return data.values || [];
}

export async function writeRow(sheetId, tab, cells, row) {
  await sheetsFetch(sheetId, `values/${tabRange(tab, cells)}?valueInputOption=RAW`, {
    method: "PUT",
    body: JSON.stringify({ values: [row] })
  });
}

export async function appendRows(sheetId, tab, cells, rows) {
  await sheetsFetch(
    sheetId,
    `values/${tabRange(tab, cells)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`,
    { method: "POST", body: JSON.stringify({ values: rows }) }
  );
}

// Renames a tab. Resolves false when no tab has the old name, so a caller can
// use it as "move the old tab over if it is still there".
export async function renameTab(sheetId, from, to) {
  const meta = await sheetsFetch(sheetId, "?fields=sheets.properties(sheetId,title)");
  const found = (meta.sheets || []).find((sheet) => sheet?.properties?.title === from);
  if (!found) return false;
  await sheetsFetch(sheetId, ":batchUpdate", {
    method: "POST",
    body: JSON.stringify({
      requests: [{
        updateSheetProperties: {
          properties: { sheetId: found.properties.sheetId, title: to },
          fields: "title"
        }
      }]
    })
  });
  return true;
}

// Adds a tab with a frozen header row. Resolves false when a tab with that
// name is already there, so callers can treat "make sure it exists" as one call.
export async function addTab(sheetId, title) {
  try {
    await sheetsFetch(sheetId, ":batchUpdate", {
      method: "POST",
      body: JSON.stringify({
        requests: [{ addSheet: { properties: { title, gridProperties: { frozenRowCount: 1 } } } }]
      })
    });
    return true;
  } catch (err) {
    if (/already exists/i.test(err?.message || "")) return false;
    throw err;
  }
}

// Signed unsubscribe links for newsletter mail that goes out through Resend's
// transactional endpoint (POST /emails).
//
// WHY THIS EXISTS
// The {{{RESEND_UNSUBSCRIBE_URL}}} merge tag only resolves inside a real
// broadcast. The welcome email is sent per-recipient through /emails, so
// there is no merge tag available and we have to supply our own URL plus the
// List-Unsubscribe headers Gmail's bulk sender rules expect.
//
// The token is an HMAC of the address, so a link can only unsubscribe the
// person it was mailed to. Without it, anyone could unsubscribe any address
// by editing the query string.
//
// Set NEWSLETTER_UNSUBSCRIBE_SECRET in Netlify (Project configuration >
// Environment variables) and in web/.env.local. Any long random string works.
// If it is missing the link still functions, but unsigned, which is why the
// route logs loudly in that case.

import crypto from "node:crypto";

export const UNSUBSCRIBE_PATH = "/api/newsletter/unsubscribe";

export function normalizeEmail(value) {
  return String(value ?? "").trim().toLowerCase();
}

export function unsubscribeToken(email) {
  const secret = process.env.NEWSLETTER_UNSUBSCRIBE_SECRET;
  if (!secret) return "";
  return crypto
    .createHmac("sha256", secret)
    .update(normalizeEmail(email))
    .digest("base64url")
    .slice(0, 24);
}

export function isValidUnsubscribeToken(email, token) {
  const expected = unsubscribeToken(email);
  // No secret configured means we cannot verify anything. Accept, and let the
  // route log a warning so this does not fail silently in production.
  if (!expected) return true;
  const a = Buffer.from(String(token ?? ""));
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function buildUnsubscribeUrl(email, siteBaseUrl = "https://schliesmannestates.com") {
  const base = String(siteBaseUrl).replace(/\/+$/, "");
  const address = normalizeEmail(email);
  const token = unsubscribeToken(address);
  const query = new URLSearchParams({ email: address, ...(token ? { t: token } : {}) });
  return `${base}${UNSUBSCRIBE_PATH}?${query.toString()}`;
}

// Guest emails sent by the booking service, in the same look as the emails the
// website sends (web/lib/email-shell.js and web/lib/email-rows.js). The booking
// service deploys on its own and cannot import from web/, so the chrome and the
// shared rows are carried here. If the look changes in web/lib, change it here
// too.
//
// Nothing in this file sends mail, reads a booking or touches money. Every
// function takes plain data and returns a string, so it is safe to test and
// safe to fall back from: index.js keeps the previous confirmation email and
// uses it if anything here throws.
//
// Rules that are not obvious:
//   - Inline styles and table layout only. The <style> block carries dark mode
//     overrides ONLY.
//   - Font stacks fall back to Arial.
//   - The badge asset is PORTRAIT: 1348 wide x 2560 tall.

import { longDate, shortDate, monthDay, shortMonthDay, tripDeadlines, buildItinerary, utvDayRange, stayDates, UTV_DELIVERY } from "./trip.js";

export const SITE = "https://schliesmannestates.com";

export const BRAND = {
  forest: "#1E271D",
  olive: "#344432",
  cream: "#F3EFE6",
  warm: "#FBF8F2",
  gold: "#B59A5C",
  goldDeep: "#7A6A48",
  goldMuted: "#9C8A66",
  muted: "#4A5548",
  rule: "#E8E2D8",
};

export const FONT_H = "'Poppins', Arial, sans-serif";
export const FONT_B = "'Inter', Arial, sans-serif";

export const GUEST_QUESTIONS_PHONE = "715-600-2447";
export const SUPPORT_EMAIL = "support@schliesmannestates.com";

const BADGE_URL = `${SITE}/images/brand/schliesmann-estates-sub-mark-dark-greenoutline.png`;
const ICON_URL = `${SITE}/images/brand/schliesmann-estates-icon-green-15.png`;
const ICON_INSTAGRAM_URL = `${SITE}/images/brand/email-icon-instagram.png`;
const ICON_FACEBOOK_URL = `${SITE}/images/brand/email-icon-facebook.png`;
const SOCIAL_INSTAGRAM_URL = "https://www.instagram.com/schliesmannestates";
const SOCIAL_FACEBOOK_URL = "https://www.facebook.com/schliesmannestates";

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Badge sub-mark, centered and sized by height because the asset is portrait
// (1348 x 2560). The badge already contains the SE lettering, so no separate
// wordmark is rendered next to it.
export function logoBadge({ badgeHeight = 48 } = {}) {
  const badgeWidth = Math.round((badgeHeight * 1348) / 2560);
  return `
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto">
              <tr>
                <td align="center" style="padding:0">
                  <img src="${BADGE_URL}" width="${badgeWidth}" height="${badgeHeight}" alt="Schliesmann Estates" border="0" style="display:block;margin:0 auto;border:0;outline:none;text-decoration:none;width:${badgeWidth}px;max-width:${badgeWidth}px;height:${badgeHeight}px;color:${BRAND.forest};font-family:Arial,sans-serif;font-size:11px;line-height:14px"/>
                </td>
              </tr>
            </table>`;
}

// Gold pill CTA. Dark text on gold, matching the reservation emails.
export function ctaButton({ href, label }) {
  return `
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto">
              <tr>
                <td align="center" bgcolor="${BRAND.gold}" style="background:${BRAND.gold};background-color:${BRAND.gold};border-radius:6px;mso-padding-alt:0">
                  <a href="${escapeHtml(href)}" style="display:inline-block;padding:14px 32px;font-family:${FONT_H};font-size:13px;font-weight:500;color:${BRAND.forest};text-decoration:none;border-radius:6px;letter-spacing:0.06em;text-transform:uppercase">${escapeHtml(label)}</a>
                </td>
              </tr>
            </table>`;
}

// Warm cell with a gold bar down the left edge. Same treatment the booking
// emails use for the door code note.
export function calloutBlock(innerHtml, { align = "center" } = {}) {
  return `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;background-color:#ffffff;padding:18px 48px 24px">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr>
                <td width="3" bgcolor="${BRAND.gold}" style="background:${BRAND.gold};background-color:${BRAND.gold};font-size:1px;line-height:1px">&nbsp;</td>
                <td align="${align}" bgcolor="${BRAND.warm}" class="dm-bg-warm" style="background:${BRAND.warm};background-color:${BRAND.warm};padding:16px 22px">${innerHtml}
                </td>
              </tr>
            </table>
          </td>
        </tr>`;
}

// A plain white content row.
export function whiteBlock(innerHtml, { align = "center", padding = "32px 48px 16px" } = {}) {
  return `
        <tr>
          <td align="${align}" bgcolor="#ffffff" style="background:#ffffff;background-color:#ffffff;padding:${padding}">${innerHtml}
          </td>
        </tr>`;
}

// Questions block + brand lockup. footerNoteHtml hangs one extra line under
// the Est. 1927 line, which is where the unsubscribe copy goes on list mail.
export function footerBlock({ exploreHtml = "", footerNoteHtml = "" } = {}) {
  const exploreLine = exploreHtml
    ? `
            <p class="dm-text-muted" style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.75">${exploreHtml}</p>`
    : "";
  const noteLine = footerNoteHtml
    ? `
            <p class="dm-text-gold" style="margin:14px 0 0 0;color:${BRAND.goldMuted};font-family:${FONT_B};font-size:10px;font-weight:300;line-height:1.7;letter-spacing:0.02em">${footerNoteHtml}</p>`
    : "";

  return `
        <!-- QUESTIONS -->
        <tr>
          <td align="center" bgcolor="${BRAND.warm}" class="dm-bg-warm" style="background:${BRAND.warm};background-color:${BRAND.warm};padding:26px 48px 22px;border-top:1px solid ${BRAND.rule}">
            <p class="dm-text-dark" style="margin:0 0 6px 0;color:${BRAND.forest};font-family:${FONT_H};font-size:17px;font-weight:500;letter-spacing:-0.01em">Questions?</p>
            <p class="dm-text-muted" style="margin:0 0 8px 0;color:${BRAND.muted};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.75">Reply to this email or text us at <a href="tel:+1${GUEST_QUESTIONS_PHONE.replace(/[^0-9]/g, "")}" style="color:${BRAND.goldDeep};text-decoration:none;font-weight:500">${GUEST_QUESTIONS_PHONE}</a>.</p>${exploreLine}
          </td>
        </tr>

        <!-- BRAND FOOTER -->
        <tr>
          <td align="center" bgcolor="${BRAND.warm}" class="dm-bg-warm" style="background:${BRAND.warm};background-color:${BRAND.warm};padding:6px 48px 28px;border-radius:0 0 10px 10px">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">
              <tr><td style="height:1px;background-color:${BRAND.rule};font-size:1px;line-height:1px"></td></tr>
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:20px auto 0">
              <tr>
                <td valign="middle" style="padding:0 11px 0 0">
                  <img src="${ICON_URL}" width="36" height="37" alt="Schliesmann Estates" border="0" style="display:block;border:0;outline:none;width:36px;max-width:36px;height:37px"/>
                </td>
                <td valign="middle" align="left" style="padding:0">
                  <p class="dm-text-dark" style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:12px;font-weight:500;letter-spacing:0.16em;line-height:1.4;text-transform:uppercase">Schliesmann Estates</p>
                  <p class="dm-text-gold" style="margin:2px 0 0 0;color:${BRAND.gold};font-family:${FONT_B};font-size:9.5px;font-weight:300;letter-spacing:0.22em;line-height:1.4;text-transform:uppercase">Vacation Reimagined.</p>
                </td>
              </tr>
            </table>
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:16px auto 0">
              <tr>
                <td style="padding:0 9px">
                  <a href="${SOCIAL_INSTAGRAM_URL}" style="text-decoration:none">
                    <img src="${ICON_INSTAGRAM_URL}" width="22" height="22" alt="Instagram" border="0" style="display:block;border:0;outline:none;width:22px;height:22px"/>
                  </a>
                </td>
                <td style="padding:0 9px">
                  <a href="${SOCIAL_FACEBOOK_URL}" style="text-decoration:none">
                    <img src="${ICON_FACEBOOK_URL}" width="22" height="22" alt="Facebook" border="0" style="display:block;border:0;outline:none;width:22px;height:22px"/>
                  </a>
                </td>
              </tr>
            </table>
            <p class="dm-text-gold" style="margin:14px 0 0 0;color:${BRAND.goldMuted};font-family:${FONT_B};font-size:11px;font-weight:300;letter-spacing:0.04em">Birchwood, Wisconsin &bull; Est. 1927</p>${noteLine}
          </td>
        </tr>`;
}

// Full document wrapper. bodyHtml is a run of <tr> rows built from the
// helpers above; the header, gold rule, and footer are supplied here so every
// email is laid out identically.
export function emailDocument({
  title,
  preheader = "",
  eyebrow,
  bodyHtml,
  exploreHtml = "",
  footerNoteHtml = "",
}) {
  const preheaderHtml = preheader
    ? `<div style="display:none;max-height:0;overflow:hidden;mso-hide:all">${escapeHtml(preheader)}</div>`
    : "";

  return `<!DOCTYPE html PUBLIC "-//W3C//DTD XHTML 1.0 Transitional//EN" "http://www.w3.org/TR/xhtml1/DTD/xhtml1-transitional.dtd">
<html xmlns="http://www.w3.org/1999/xhtml" lang="en">
<head>
<meta http-equiv="Content-Type" content="text/html; charset=UTF-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<meta http-equiv="X-UA-Compatible" content="IE=edge"/>
<meta name="color-scheme" content="light"/>
<meta name="supported-color-schemes" content="light"/>
<title>${escapeHtml(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@500&family=Inter:wght@300;500&display=swap" rel="stylesheet"/>
<style type="text/css">
:root { color-scheme: light only; supported-color-schemes: light; }
body, table, td, p, a { -webkit-text-size-adjust:100%; -ms-text-size-adjust:100%; }
u + .body .dm-bg-cream { background-color:#F3EFE6 !important; }
u + .body .dm-bg-warm { background-color:#FBF8F2 !important; }
u + .body .dm-bg-white { background-color:#ffffff !important; }
u + .body .dm-text-dark { color:#1E271D !important; }
u + .body .dm-text-muted { color:#4A5548 !important; }
u + .body .dm-text-gold { color:#7A6A48 !important; }
[data-ogsc] .dm-bg-cream { background-color:#F3EFE6 !important; }
[data-ogsc] .dm-bg-warm { background-color:#FBF8F2 !important; }
[data-ogsc] .dm-bg-white { background-color:#ffffff !important; }
[data-ogsc] .dm-text-dark { color:#1E271D !important; }
[data-ogsc] .dm-text-muted { color:#4A5548 !important; }
[data-ogsc] .dm-text-gold { color:#7A6A48 !important; }
[data-ogsb] .dm-bg-cream { background-color:#F3EFE6 !important; }
[data-ogsb] .dm-bg-warm { background-color:#FBF8F2 !important; }
[data-ogsb] .dm-bg-white { background-color:#ffffff !important; }
@media (prefers-color-scheme: dark) {
  .dm-bg-cream { background-color:#F3EFE6 !important; }
  .dm-bg-warm { background-color:#FBF8F2 !important; }
  .dm-bg-white { background-color:#ffffff !important; }
  .dm-text-dark { color:#1E271D !important; }
  .dm-text-muted { color:#4A5548 !important; }
  .dm-text-gold { color:#7A6A48 !important; }
}
</style>
</head>
<body class="body" style="margin:0;padding:0;background-color:${BRAND.forest};-webkit-text-size-adjust:100%;-ms-text-size-adjust:100%">
${preheaderHtml}
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${BRAND.forest}" style="background:${BRAND.forest};background-color:${BRAND.forest};min-width:100%">
  <tr>
    <td align="center" style="padding:32px 16px">
      <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:580px">

        <!-- HEADER -->
        <tr>
          <td align="center" bgcolor="${BRAND.warm}" class="dm-bg-warm" style="background:${BRAND.warm};background-color:${BRAND.warm};padding:26px 48px 20px;border-radius:10px 10px 0 0">
            ${logoBadge()}
            <p class="dm-text-dark" style="margin:14px 0 0 0;color:${BRAND.forest};font-family:${FONT_H};font-size:15px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.3">${escapeHtml(eyebrow)}</p>
          </td>
        </tr>

        <!-- GOLD ACCENT LINE -->
        <tr>
          <td bgcolor="${BRAND.gold}" style="background:${BRAND.gold};background-color:${BRAND.gold};height:3px;font-size:1px;line-height:1px">&nbsp;</td>
        </tr>
${bodyHtml}
${footerBlock({ exploreHtml, footerNoteHtml })}

      </table>
    </td>
  </tr>
</table>
</body>
</html>`;
}

const e = escapeHtml;

// ---------- shared rows (mirrors web/lib/email-rows.js) ----------
const IMG = (p) => `${SITE}/images/${p}`;
// Gold line icons, the same set the site uses, exported as PNGs for email.
const ICON = (name) => IMG(`email-icons/${name}.png`);
// Hero photo matches the season card on the Select Your Season page.
const SEASON_HERO = { winter: "email/hero-winter.jpg", summer: "email/hero-summer.jpg", fall: "email/hero-fall.jpg" };
const seasonHero = (season) => hero(IMG(SEASON_HERO[season] || SEASON_HERO.winter), "Nick Lake Lodge");

// ---------- shared rows ----------
const hero = (src, alt) => `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:0;font-size:0;line-height:0">
            <img src="${src}" width="580" alt="${e(alt)}" border="0" style="display:block;width:100%;max-width:580px;height:auto;border:0;outline:none"/>
          </td>
        </tr>`;

const headline = (title, sub = "") => whiteBlock(`
            <h1 style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:26px;font-weight:500;line-height:1.2;letter-spacing:-0.01em">${title}</h1>${sub ? `
            <p style="margin:10px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:14px;font-weight:300;line-height:1.7">${sub}</p>` : ""}`,
  { padding: "30px 40px 6px" });

const sectionTitle = (title, sub = "") => whiteBlock(`
            <p style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:18px;font-weight:500;line-height:1.3;letter-spacing:-0.01em">${title}</p>${sub ? `
            <p style="margin:6px 0 0 0;color:${BRAND.gold};font-family:${FONT_B};font-size:11px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.5">${sub}</p>` : ""}`,
  { padding: "30px 40px 4px" });

const rule = () => whiteBlock(`
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td style="height:1px;background-color:${BRAND.rule};font-size:1px;line-height:1px">&nbsp;</td></tr></table>`,
  { padding: "28px 40px 0" });

const label = (t) => `<p style="margin:0 0 4px 0;color:${BRAND.gold};font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.4">${t}</p>`;

// Three facts side by side on a cream band.
const factStrip = (facts) => `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:20px 40px 0">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${BRAND.warm}" class="dm-bg-warm" style="background:${BRAND.warm};border:1px solid ${BRAND.rule};border-radius:8px">
              <tr>${facts.map(([k, big, small], i) => `
                <td align="center" valign="top" width="${Math.round(100 / facts.length)}%" style="padding:16px 8px;${i ? `border-left:1px solid ${BRAND.rule};` : ""}">
                  ${label(k)}
                  <p style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:15px;font-weight:500;line-height:1.3">${big}</p>
                  <p style="margin:2px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:12px;font-weight:300;line-height:1.5">${small}</p>
                </td>`).join("")}
              </tr>
            </table>
          </td>
        </tr>`;

// Numbered steps. Each: [title, detail, due].
const steps = (items) => `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:14px 40px 0">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${items.map(([title, detail, due], i) => `
              <tr>
                <td valign="top" width="40" style="padding:12px 0;${i ? `border-top:1px solid ${BRAND.rule};` : ""}">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td align="center" width="28" height="28" bgcolor="${BRAND.forest}" style="background:${BRAND.forest};border-radius:14px;color:${BRAND.cream};font-family:${FONT_H};font-size:13px;font-weight:500;line-height:28px">${i + 1}</td></tr></table>
                </td>
                <td valign="top" align="left" style="padding:12px 0;${i ? `border-top:1px solid ${BRAND.rule};` : ""}">
                  <p style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:14.5px;font-weight:500;line-height:1.4">${title}</p>
                  ${detail ? `<p style="margin:2px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:13px;font-weight:300;line-height:1.6">${detail}</p>` : ""}
                </td>${due ? `
                <td valign="top" align="right" width="112" style="padding:14px 0 12px 8px;${i ? `border-top:1px solid ${BRAND.rule};` : ""}color:${BRAND.goldDeep};font-family:${FONT_B};font-size:12px;font-weight:500;line-height:1.4;white-space:nowrap">${due}</td>` : ""}
              </tr>`).join("")}
            </table>
          </td>
        </tr>`;

// One purchased item: photo, title, what is locked in, what we need.
const itemCard = ({ img, title, lines = [], what = "", when = "" }) => `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:12px 40px 0">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="border:1px solid ${BRAND.rule};border-radius:8px">
              <tr>
                <td valign="top" width="88" style="padding:14px 0 14px 14px">
                  <img src="${img}" width="74" height="74" alt="" border="0" style="display:block;width:74px;height:74px;border-radius:6px;border:0"/>
                </td>
                <td valign="top" align="left" style="padding:14px 16px 14px 0">
                  <p style="margin:0 0 3px 0;color:${BRAND.forest};font-family:${FONT_H};font-size:14.5px;font-weight:500;line-height:1.35">${title}</p>${lines.map((l) => `
                  <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:13px;font-weight:300;line-height:1.6">${l}</p>`).join("")}
                  <p style="margin:8px 0 0 0;color:${BRAND.goldDeep};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.6">${what ? `<strong style="font-weight:500">What we need from you:</strong> ${what}<br/><strong style="font-weight:500">When:</strong> ${when}` : `<strong style="font-weight:500">Nothing needed from you</strong>`}</p>
                </td>
              </tr>
            </table>
          </td>
        </tr>`;

const button = (href, text, note = "") => whiteBlock(`${ctaButton({ href, label: text })}${note ? `
            <p style="margin:14px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.7">${note}</p>` : ""}`,
  { padding: "22px 40px 0" });

const detailTable = (rows) => `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:10px 40px 0">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${rows.map(([k, v], i) => `
              <tr>
                <td valign="top" width="38%" style="padding:10px 12px 10px 0;${i ? `border-top:1px solid ${BRAND.rule};` : ""}color:${BRAND.gold};font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;line-height:1.7">${k}</td>
                <td valign="top" align="left" style="padding:10px 0;${i ? `border-top:1px solid ${BRAND.rule};` : ""}color:${BRAND.forest};font-family:${FONT_B};font-size:13px;font-weight:300;line-height:1.7">${v}</td>
              </tr>`).join("")}
            </table>
          </td>
        </tr>`;

const para = (html, padding = "16px 40px 0") => whiteBlock(`
            <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:14px;font-weight:300;line-height:1.75;text-align:left">${html}</p>`, { align: "left", padding });

const signOff = ({ line = "See you at the lake!", name = "Stephanie", role = "Your trip concierge", phone = true } = {}) => whiteBlock(`
            <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:14px;font-weight:300;line-height:1.7;text-align:left">${line}</p>
            <p style="margin:4px 0 0 0;color:${BRAND.forest};font-family:${FONT_H};font-size:15px;font-weight:500;line-height:1.4;text-align:left">${name}</p>
            <p style="margin:1px 0 0 0;color:${BRAND.gold};font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.6;text-align:left">${role}</p>${phone ? `
            <p style="margin:0;font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.16em;line-height:1.6;text-align:left"><a href="tel:+17156002447" style="color:${BRAND.gold};text-decoration:none">715-600-2447</a></p>` : ""}`,
  { align: "left", padding: "26px 40px 34px" });

// Day-by-day itinerary.
// days: [{ dow, day, mon, muted, title, holiday, rail, items: [{ time, icon, text, sub }] }]
// rail: true draws a gold line down the day (machines on site).
const RUST = "#A35D3C";
const itinerary = (days) => `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:14px 40px 0">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${days.map((d, i) => {
    const top = i && !days[i - 1].pre ? `border-top:1px solid ${BRAND.rule};` : "";
    const head = d.holiday ? RUST : d.muted ? BRAND.warm : BRAND.forest;
    const edge = d.holiday ? RUST : d.muted ? BRAND.rule : BRAND.gold;
    const cap = d.holiday || d.title;
    const itemRows = d.items.map((it) => `
                    <tr>
                      <td valign="top" width="34" style="padding:4px 0">${it.icon ? `<img src="${ICON(it.icon)}" width="24" height="24" alt="" border="0" style="display:block;width:24px;height:24px;border:0"/>` : ""}</td>
                      <td valign="top" style="padding:4px 0">
                        <p style="margin:0;color:${BRAND.forest};font-family:${FONT_B};font-size:13px;font-weight:300;line-height:1.55">${it.time ? `<strong style="font-weight:500;color:${BRAND.goldDeep}">${it.time}</strong>&nbsp; ` : ""}${it.text}</p>${it.sub ? `
                        <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:12px;font-weight:300;line-height:1.55">${it.sub}</p>` : ""}
                      </td>
                    </tr>`).join("");
    // Pre-arrival work gets a box and no calendar tile, so the first tile a guest sees is check-in day.
    if (d.pre) return `
              <tr>
                <td colspan="2" style="padding:0 0 14px 0">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${BRAND.warm}" class="dm-bg-warm" style="background:${BRAND.warm};border:1px solid ${BRAND.rule};border-radius:8px"><tr><td align="left" style="padding:14px 16px 12px">
                    <p style="margin:0 0 5px 0;color:${BRAND.gold};font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.4">${d.title}</p>
                    <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${itemRows}
                    </table>
                  </td></tr></table>
                </td>
              </tr>`;
    return `
              <tr>
                <td valign="top" width="66" style="padding:12px 0;${top}">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="54" style="border:${d.holiday ? 2 : 1}px solid ${edge};border-radius:8px">
                    <tr><td align="center" bgcolor="${head}" style="background:${head};border-radius:6px 6px 0 0;padding:4px 0;color:${d.muted ? BRAND.goldDeep : BRAND.cream};font-family:${FONT_B};font-size:10px;font-weight:500;letter-spacing:0.14em;text-transform:uppercase;line-height:1.4">${d.dow}</td></tr>
                    <tr><td align="center" bgcolor="#ffffff" style="background:#ffffff;border-radius:0 0 6px 6px;padding:4px 0 6px">
                      <p style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:20px;font-weight:500;line-height:1.15">${d.day}</p>
                      <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:10px;font-weight:300;letter-spacing:0.08em;text-transform:uppercase;line-height:1.3">${d.mon}</p>
                    </td></tr>
                  </table>
                </td>
                <td valign="top" align="left" style="padding:12px 0 12px 12px;${top}border-left:3px solid ${d.rail ? BRAND.gold : "#ffffff"}">${cap ? `
                  <p style="margin:0 0 5px 0;color:${d.holiday ? RUST : BRAND.gold};font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.4">${cap}</p>` : ""}
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${d.items.map((it) => `
                    <tr>
                      <td valign="top" width="34" style="padding:4px 0">${it.icon ? `<img src="${ICON(it.icon)}" width="24" height="24" alt="" border="0" style="display:block;width:24px;height:24px;border:0"/>` : ""}</td>
                      <td valign="top" style="padding:4px 0">
                        <p style="margin:0;color:${BRAND.forest};font-family:${FONT_B};font-size:13px;font-weight:300;line-height:1.55">${it.time ? `<strong style="font-weight:500;color:${BRAND.goldDeep}">${it.time}</strong>&nbsp; ` : ""}${it.text}</p>${it.sub ? `
                        <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:12px;font-weight:300;line-height:1.55">${it.sub}</p>` : ""}
                      </td>
                    </tr>`).join("")}
                  </table>
                </td>
              </tr>`; }).join("")}
            </table>
          </td>
        </tr>`;

// Two quiet outline buttons side by side.
const linkPair = (links, note = "Send it to your group so everyone knows the plan.") => whiteBlock(`
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto"><tr>${links.map(([href, text], i) => `
              <td style="padding:0 ${i ? 0 : 10}px 0 0"><a href="${href}" style="display:inline-block;padding:11px 18px;border:1px solid ${BRAND.gold};border-radius:6px;color:${BRAND.forest};font-family:${FONT_H};font-size:12px;font-weight:500;letter-spacing:0.05em;text-transform:uppercase;text-decoration:none">${text}</a></td>`).join("")}
            </tr></table>
            <p style="margin:12px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.7">${note}</p>`,
  { padding: "20px 40px 0" });

// Rows with a gold line icon instead of a number. Each: [icon, title, detailHtml].
const iconRows = (items) => `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:14px 40px 0">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${items.map(([icon, title, detail], i) => `
              <tr>
                <td valign="top" width="42" style="padding:12px 0;${i ? `border-top:1px solid ${BRAND.rule};` : ""}"><img src="${ICON(icon)}" width="28" height="28" alt="" border="0" style="display:block;width:28px;height:28px;border:0"/></td>
                <td valign="top" align="left" style="padding:12px 0;${i ? `border-top:1px solid ${BRAND.rule};` : ""}">
                  <p style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:14.5px;font-weight:500;line-height:1.4">${title}</p>${detail ? `
                  <p style="margin:2px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:13px;font-weight:300;line-height:1.6">${detail}</p>` : ""}
                </td>
              </tr>`).join("")}
            </table>
          </td>
        </tr>`;

// Two-column grid of things a guest can still add. Each: [icon, label].
const addOnGrid = (items) => {
  const rows = [];
  for (let i = 0; i < items.length; i += 2) rows.push(items.slice(i, i + 2));
  const cell = (it) => it ? `
                <td valign="middle" width="50%" style="padding:5px 4px">
                  <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" bgcolor="${BRAND.warm}" class="dm-bg-warm" style="background:${BRAND.warm};border:1px solid ${BRAND.rule};border-radius:8px"><tr>
                    <td width="40" style="padding:11px 0 11px 12px"><img src="${ICON(it[0])}" width="24" height="24" alt="" border="0" style="display:block;width:24px;height:24px;border:0"/></td>
                    <td align="left" style="padding:11px 10px 11px 0;color:${BRAND.forest};font-family:${FONT_B};font-size:12.5px;font-weight:500;line-height:1.35">${it[1]}</td>
                  </tr></table>
                </td>` : `<td width="50%"></td>`;
  return `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:12px 36px 0">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%">${rows.map((r) => `
              <tr>${cell(r[0])}${cell(r[1])}
              </tr>`).join("")}
            </table>
          </td>
        </tr>`;
};

const smallLinks = (links, note = "") => whiteBlock(`
            <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.8;text-align:left">${links.map(([href, text]) => `<a href="${href}" style="color:${BRAND.goldDeep};text-decoration:underline;font-weight:500">${text}</a>`).join(" &nbsp;&bull;&nbsp; ")}${note ? `<br/>${note}` : ""}</p>`,
  { align: "left", padding: "14px 40px 0" });


// ---------- booking confirmation ----------
const STAY_NAMES = {
  ice_fish_feast: "Family Ice Fish & Feast Winter Getaway at Nick Lake Lodge",
  float_feast: "Family Fish & Feast Summer Getaway at Nick Lake Lodge",
};
const COUNT_WORDS = ["", "One thing", "Two things", "Three things", "Four things"];
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

// "Jan 12 to 13", or "Jan 31 to Feb 1" across a month end.
function dayRange(fromIso, toIso, format, joiner) {
  const from = format(fromIso);
  const to = format(toIso);
  const sameMonth = String(fromIso).slice(0, 7) === String(toIso).slice(0, 7);
  return `${from} ${joiner} ${sameMonth ? to.replace(/^\S+\s+/, "") : to}`;
}

function groupFacts(v) {
  const adults = Number(v.adults) || 0;
  const kids = Number(v.children) || 0;
  const guests = Number(v.guests) || adults + kids;
  const parts = [];
  if (adults) parts.push(plural(adults, "adult"));
  if (kids) parts.push(plural(kids, "kid"));
  if (Number(v.pets)) parts.push(plural(Number(v.pets), "pet"));
  return [plural(guests, "guest"), parts.join(", ")];
}

function stayTimes(v) {
  const t = v.times || {};
  return {
    checkIn: t.checkIn || "3:00 PM",
    checkOut: t.checkOut || "11:00 AM",
    early: Boolean(t.early),
    late: Boolean(t.late),
    earlyNote: v.trip?.perk === "early" ? "Early check-in included" : "Early check-in",
    lateNote: v.trip?.perk === "late" ? "Late check-out included" : "Late check-out",
  };
}

// Everything the email, the PDF and the calendar file say about this stay,
// worked out once so the three can never disagree.
export function buildStayPlan(v) {
  const trip = v.trip || null;
  const times = stayTimes(v);
  const days = buildItinerary(trip, { checkIn: v.checkIn, checkOut: v.checkOut, times });
  const deadlines = tripDeadlines(trip, { checkIn: v.checkIn, times, today: v.today });
  const stayName = STAY_NAMES[trip?.kind] || (v.seasonLabel ? `${v.seasonLabel} at Nick Lake Lodge` : "Nick Lake Lodge");
  return { trip, times, days, deadlines, stayName };
}

function utvSummary(trip) {
  const u = trip.utv;
  const riders = u.riders ? `, ${plural(u.riders, "rider")}` : "";
  return `${e(u.label || "UTV rental")}${riders}, ${u.days === 1 ? "1-day" : "3-day"} rental`;
}

const ADD_ON_CHOICES = [
  ["chef", "Private chef 5-course dinner", (t) => !t.chef],
  ["basket", "Grocery stocking", (t) => !t.grocery],
  ["utv", "UTV rental", (t) => !t.utv],
  ["camera", "Family photography session", (t) => !t.photo],
  ["fish", "Ice fishing experience", (t, v) => v.season === "winter" && !t.ice],
  ["golf", "Local golf package", (t, v) => v.season !== "winter" && !t.golf],
  ["cloche", "Daily private chef services", () => true],
  ["key", "Early check-in, 11 AM", (t, v, times) => !times.early],
  ["clock", "Late check-out, 3 PM", (t, v, times) => !times.late],
];

/**
 * The booking confirmation. `v`:
 *   firstName, season ("winter" | "summer" | "fall"), seasonLabel, bookingReference,
 *   checkIn, checkOut (ISO dates), adults, children, guests, pets,
 *   times { checkIn, checkOut, early, late }, trip (booking.trip or null),
 *   hubUrl, itineraryPdfUrl, calendarUrl, details [[label, html]],
 *   textDetails [[label, text]], hasReceipt, today (ISO, Central).
 * Returns { subject, text, html }.
 */
export function buildConfirmationEmail(v) {
  const first = String(v.firstName || "").trim();
  const plan = buildStayPlan(v);
  const { trip, times, days, deadlines, stayName } = plan;
  const dates = stayDates(v.checkIn, v.checkOut);

  const todo = [["Verify your ID and sign the rental agreement", "Takes about 2 minutes", "Today"]];
  if (trip?.chef) {
    todo.push([
      "Pick everyone's dinner protein",
      "Beef, poultry, pork, fish or vegetarian. Your chef builds a custom menu for your group from there. We share it with you and dial in any changes you'd like.",
      deadlines.proteinsSoon ? "This week" : `By ${shortMonthDay(deadlines.proteinsBy)}`,
    ]);
  }
  if (trip?.grocery) {
    todo.push([
      "Place your grocery order",
      "Opens 2 days before check-in. Bringing your own? Tap No thanks.",
      dayRange(deadlines.groceryFrom, deadlines.groceryTo, shortMonthDay, "to"),
    ]);
  }

  const cards = [];
  if (trip?.chef) {
    const plates = trip.chef.adults + trip.chef.kids;
    const who = [trip.chef.adults ? plural(trip.chef.adults, "adult") : "", trip.chef.kids ? plural(trip.chef.kids, "kid") : ""].filter(Boolean).join(", ");
    cards.push(itemCard({
      img: IMG("fish-and-feast/chef-dinner.jpg"),
      title: "Private chef 5-course dinner",
      lines: [
        `${trip.chef.night ? `${longDate(trip.chef.night)}. ` : ""}${plural(plates, "plate")}${who ? `: ${who}` : ""}. Gratuity and cleanup included.`,
        trip.chef.night
          ? `Your chef sends a custom menu built around your picks. Changes welcome until ${longDate(deadlines.menuChangesBy)}.`
          : "We'll confirm your dinner night with you. Your chef sends a custom menu built around your picks.",
      ],
      what: "everyone's protein and any kids' requests",
      when: deadlines.proteinsSoon ? "as soon as you can" : `by ${longDate(deadlines.proteinsBy)}`,
    }));
  }
  if (trip?.grocery) {
    const win = dayRange(deadlines.groceryFrom, deadlines.groceryTo, monthDay, "or");
    cards.push(itemCard({
      img: IMG("add-ons/grocery.jpg"),
      title: "Grocery stocking",
      lines: [`Order online from Marketplace Foods on ${win} and set pickup for ${deadlines.groceryPickup}. We handle the pickup and stock the fridge and pantry.`],
      what: "your Marketplace Foods order. Bringing your own? Tap No thanks in the checklist.",
      when: win,
    }));
  }
  if (trip?.ice) {
    cards.push(itemCard({
      img: IMG("fish-and-feast/ice-tent-wide.jpg"),
      title: "Ice fishing experience",
      lines: ["Tent on Nick Lake, steps from the lodge. Fits 8. It's set up and ready, just turn on the heat."],
    }));
  }
  if (trip?.utv) {
    const range = utvDayRange(trip, dates);
    cards.push(itemCard({
      img: IMG("add-ons/utv.jpg"),
      title: "UTV rental",
      lines: [`${utvSummary(trip)}. Once they're dropped off, hit the trails any time. Delivery and fuel included.`],
      what: "a signed waiver",
      when: range ? `at delivery, ${longDate(dates[range.start])} at ${UTV_DELIVERY}` : "at delivery",
    }));
  }
  if (trip?.photo) {
    cards.push(itemCard({
      img: IMG("add-ons/photography.jpg"),
      title: "Family photography session",
      lines: [`${trip.photo.day ? `${longDate(trip.photo.day)}. ` : ""}Up to 60 minutes at the lodge with a local photographer.${trip.photo.day ? "" : " We'll confirm the day with you."}`],
    }));
  }
  if (trip?.golf) {
    cards.push(itemCard({
      img: IMG("add-ons/golf.jpg"),
      title: "Local golf package",
      lines: [`${plural(trip.golf.players, "player")}${trip.golf.note ? `. ${e(trip.golf.note)}` : ""}. We book the tee time and confirm it with you.`],
    }));
  }

  // Lodging only: what they can still add. Sent to us by reply for now.
  let addOnRows = [];
  if (trip?.kind === "lodging") {
    const choices = ADD_ON_CHOICES.filter(([, , show]) => show(trip, v, times)).map(([icon, text]) => [icon, text]);
    if (choices.length) {
      addOnRows = [
        rule(),
        sectionTitle("Want to add anything to your stay?", "Available any time before check-in"),
        addOnGrid(choices),
        button(`${v.hubUrl}#add-to-my-stay`, "Add to My Stay", "Pick what you'd like in your trip checklist. We confirm it and charge the card you booked with."),
      ];
    }
  }

  const earlyLate = (on, note) => (on ? `, ${note.toLowerCase()}` : "");
  const bodyHtml = [
    seasonHero(v.season),
    headline(first ? `You're booked, ${e(first)}.` : "You're booked.", e(stayName)),
    factStrip([
      ["Check-in", shortDate(v.checkIn), `${times.checkIn}${earlyLate(times.early, "Early check-in")}`],
      ["Check-out", shortDate(v.checkOut), `${times.checkOut}${earlyLate(times.late, "Late check-out")}`],
      ["Group", ...groupFacts(v)],
    ]),
    sectionTitle(`${COUNT_WORDS[todo.length] || `${todo.length} things`} we need from you`),
    steps(todo),
    button(v.hubUrl, "Open Your Trip Checklist", "One link for everything. It saves as you go, so come back any time.<br/>Once your ID and agreement are done, we send your arrival details and door code."),
    ...(days.length ? [
      rule(),
      sectionTitle("Your stay, day by day"),
      itinerary(days),
      ...(v.itineraryPdfUrl && v.calendarUrl ? [linkPair([[e(v.itineraryPdfUrl), "Share Itinerary PDF"], [e(v.calendarUrl), "Add to Calendar"]])] : []),
    ] : []),
    ...(cards.length ? [rule(), sectionTitle("More details on what's included in your stay"), ...cards] : []),
    ...addOnRows,
    rule(),
    sectionTitle("Your reservation"),
    detailTable((v.details || []).filter(([, value]) => value)),
    para(v.hasReceipt === false
      ? "Your itemized receipt is on its way in a separate email. Reply here if it hasn't arrived by tomorrow."
      : "Your itemized receipt is attached as a PDF.", "14px 40px 0"),
    smallLinks(
      [[`${SITE}/docs/nick-lake-lodge-rental-agreement.pdf`, "Rental agreement"], [`${SITE}/terms-conditions`, "Cancellation policy"]],
      "Once you sign, your signed copy lives in your trip checklist.",
    ),
    signOff(),
  ].join("\n");

  const text = [
    first ? `You're booked, ${first}.` : "You're booked.",
    stayName,
    "",
    `Check-in: ${longDate(v.checkIn)} at ${times.checkIn}`,
    `Check-out: ${longDate(v.checkOut)} at ${times.checkOut}`,
    "",
    "WHAT WE NEED FROM YOU",
    ...todo.map(([title, , due], i) => `${i + 1}. ${title} (${due})`),
    "",
    `Open your trip checklist: ${v.hubUrl}`,
    "Once your ID and agreement are done, we send your arrival details and door code.",
    ...(days.length ? ["", "YOUR STAY, DAY BY DAY", ...itineraryTextLines(days)] : []),
    "",
    "YOUR RESERVATION",
    ...(v.textDetails || []).filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`),
    "",
    "See you at the lake!",
    "Stephanie, your trip concierge",
    GUEST_QUESTIONS_PHONE,
  ].join("\n");

  return {
    subject: first ? `You're booked, ${first}. Here's what happens next` : "You're booked. Here's what happens next",
    text,
    html: emailDocument({
      title: "Reservation Confirmed",
      preheader: todo.length === 1 ? "Your dates are locked in. One quick thing we need from you." : "Your dates are locked in. A few quick things we need from you.",
      eyebrow: "Reservation Confirmed",
      bodyHtml,
    }),
  };
}

function itineraryTextLines(days) {
  const out = [];
  for (const d of days) {
    out.push(d.pre ? d.title : `${longDate(d.iso)}${d.holiday ? ` (${d.holiday})` : ""}`);
    for (const it of d.items) out.push(`  ${it.time ? `${it.time}  ` : ""}${it.text}${it.sub ? ` (${it.sub})` : ""}`);
  }
  return out;
}

// ---------- itinerary PDF (a page the guest can forward to their group) ----------
// No address, door code or booking reference: this one is meant to be shared.
export function buildItineraryPdfHtml(v) {
  const { days, stayName, times } = buildStayPlan(v);
  const [guestsLine, whoLine] = groupFacts(v);
  const item = (it) => `
        <tr>
          <td class="ic">${it.icon ? `<img src="${ICON(it.icon)}" width="20" height="20" alt=""/>` : ""}</td>
          <td><p class="it">${it.time ? `<b>${e(it.time)}</b>&nbsp; ` : ""}${e(it.text)}</p>${it.sub ? `<p class="sub">${e(it.sub)}</p>` : ""}</td>
        </tr>`;
  const dayRows = days.map((d) => d.pre ? `
    <div class="pre"><p class="cap">${e(d.title)}</p><table>${d.items.map(item).join("")}</table></div>` : `
    <div class="day${d.rail ? " rail" : ""}">
      <div class="tile${d.holiday ? " hol" : ""}"><span class="dow">${e(d.dow)}</span><span class="num">${e(d.day)}</span><span class="mon">${e(d.mon)}</span></div>
      <div class="body">${d.holiday ? `<p class="cap hol">${e(d.holiday)}</p>` : ""}<table>${d.items.map(item).join("")}</table></div>
    </div>`).join("");
  return `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8"/><title>Your stay at Nick Lake Lodge</title>
<link href="https://fonts.googleapis.com/css2?family=Poppins:wght@500&family=Inter:wght@300;500&display=swap" rel="stylesheet"/>
<style>
  * { box-sizing: border-box; }
  body { margin: 0; color: ${BRAND.forest}; font-family: ${FONT_B}; font-weight: 300; font-size: 12px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  h1 { margin: 0; font-family: ${FONT_H}; font-weight: 500; font-size: 22px; letter-spacing: -0.01em; }
  .eyebrow, .cap { margin: 0 0 4px; color: ${BRAND.gold}; font-size: 9px; font-weight: 500; letter-spacing: 0.16em; text-transform: uppercase; }
  .cap.hol { color: #A35D3C; }
  .lede { margin: 6px 0 0; color: ${BRAND.muted}; font-size: 12px; line-height: 1.6; }
  .facts { display: flex; margin: 16px 0 18px; background: ${BRAND.warm}; border: 1px solid ${BRAND.rule}; border-radius: 8px; }
  .facts div { flex: 1; padding: 12px 10px; text-align: center; border-left: 1px solid ${BRAND.rule}; }
  .facts div:first-child { border-left: 0; }
  .facts b { display: block; font-family: ${FONT_H}; font-weight: 500; font-size: 13px; }
  .facts span { color: ${BRAND.muted}; font-size: 10.5px; }
  .pre { margin: 0 0 6px; padding: 12px 14px 8px; background: ${BRAND.warm}; border: 1px solid ${BRAND.rule}; border-radius: 8px; break-inside: avoid; }
  .day { display: flex; padding: 10px 0; border-top: 1px solid ${BRAND.rule}; break-inside: avoid; }
  .tile { width: 50px; height: 58px; flex: none; border: 1px solid ${BRAND.gold}; border-radius: 8px; overflow: hidden; text-align: center; }
  .tile.hol { border: 2px solid #A35D3C; }
  .tile .dow { display: block; padding: 3px 0; background: ${BRAND.forest}; color: ${BRAND.cream}; font-size: 8.5px; font-weight: 500; letter-spacing: 0.14em; text-transform: uppercase; }
  .tile.hol .dow { background: #A35D3C; }
  .tile .num { display: block; font-family: ${FONT_H}; font-weight: 500; font-size: 17px; line-height: 1.25; }
  .tile .mon { display: block; color: ${BRAND.muted}; font-size: 8.5px; letter-spacing: 0.08em; text-transform: uppercase; }
  .body { flex: 1; margin-left: 12px; padding-left: 12px; border-left: 3px solid #ffffff; }
  .day.rail .body { border-left-color: ${BRAND.gold}; }
  table { border-collapse: collapse; width: 100%; }
  td { vertical-align: top; padding: 3px 0; }
  td.ic { width: 28px; }
  td.ic img { display: block; width: 20px; height: 20px; }
  .it { margin: 0; font-size: 12px; line-height: 1.5; }
  .it b { font-weight: 500; color: ${BRAND.goldDeep}; }
  .sub { margin: 0; color: ${BRAND.muted}; font-size: 10.5px; line-height: 1.5; }
  .foot { margin-top: 18px; padding-top: 12px; border-top: 1px solid ${BRAND.rule}; color: ${BRAND.muted}; font-size: 10.5px; line-height: 1.6; }
</style></head>
<body>
  <p class="eyebrow">Schliesmann Estates</p>
  <h1>Your stay at Nick Lake Lodge</h1>
  <p class="lede">${e(stayName)}. Birchwood, Wisconsin.</p>
  <div class="facts">
    <div><p class="cap">Check-in</p><b>${e(shortDate(v.checkIn))}</b><span>${e(times.checkIn)}</span></div>
    <div><p class="cap">Check-out</p><b>${e(shortDate(v.checkOut))}</b><span>${e(times.checkOut)}</span></div>
    <div><p class="cap">Group</p><b>${e(guestsLine)}</b><span>${e(whoLine)}</span></div>
  </div>
  ${dayRows}
  <p class="foot">Times can shift a little with weather and the season. Questions? Text us at ${GUEST_QUESTIONS_PHONE}.<br/>schliesmannestates.com</p>
</body></html>`;
}

// ---------- calendar file (.ics) ----------
function icsTime(label) {
  const m = String(label || "").match(/(\d{1,2}):(\d{2})\s*([AP]M)/i);
  if (!m) return "";
  let h = Number(m[1]) % 12;
  if (m[3].toUpperCase() === "PM") h += 12;
  return `${String(h).padStart(2, "0")}${m[2]}00`;
}
const icsEscape = (s) => String(s || "").replace(/\\/g, "\\\\").replace(/;/g, "\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const icsDate = (iso) => String(iso || "").replace(/-/g, "");
function icsNextDay(iso) {
  const d = new Date(`${iso}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10).replace(/-/g, "");
}

// One all-day event for the stay plus a timed event for each scheduled item.
// Times are Central (the lodge), whatever time zone the guest's phone is in.
export function buildTripCalendar(v, { now = new Date() } = {}) {
  const { days, stayName } = buildStayPlan(v);
  const ref = String(v.bookingReference || "stay").replace(/[^A-Za-z0-9]/g, "");
  const stamp = `${now.toISOString().replace(/[-:]/g, "").slice(0, 15)}Z`;
  const events = [];
  const add = (uid, lines) => events.push(["BEGIN:VEVENT", `UID:${ref}-${uid}@schliesmannestates.com`, `DTSTAMP:${stamp}`, ...lines, "END:VEVENT"].join("\r\n"));

  add("stay", [
    `DTSTART;VALUE=DATE:${icsDate(v.checkIn)}`,
    `DTEND;VALUE=DATE:${icsNextDay(v.checkOut)}`,
    "SUMMARY:Nick Lake Lodge",
    `DESCRIPTION:${icsEscape(stayName)}`,
    "LOCATION:Nick Lake Lodge\\, Birchwood\\, WI",
    "TRANSP:TRANSPARENT",
  ]);
  const realDays = days.length ? days.filter((d) => !d.pre) : [];
  const timed = realDays.length
    ? realDays.flatMap((d) => d.items.filter((it) => it.time).map((it) => ({ ...it, iso: d.iso })))
    : [
        { iso: v.checkIn, time: stayTimes(v).checkIn, text: "Check-in" },
        { iso: v.checkOut, time: stayTimes(v).checkOut, text: "Check-out" },
      ];
  timed.forEach((it, i) => {
    const [startLabel, endLabel] = String(it.time).split(/\s+to\s+/i);
    const meridiem = (String(it.time).match(/[AP]M/gi) || []).pop() || "";
    const start = icsTime(/[AP]M/i.test(startLabel) ? startLabel : `${startLabel} ${meridiem}`);
    if (!start) return;
    const end = endLabel ? icsTime(endLabel) : "";
    const hour = Number(start.slice(0, 2));
    const fallbackEnd = `${String(Math.min(hour + (/dinner/i.test(it.text) ? 3 : 1), 23)).padStart(2, "0")}${start.slice(2)}`;
    add(`e${i}`, [
      `DTSTART;TZID=America/Chicago:${icsDate(it.iso)}T${start}`,
      `DTEND;TZID=America/Chicago:${icsDate(it.iso)}T${end || fallbackEnd}`,
      `SUMMARY:${icsEscape(`${it.text} at Nick Lake Lodge`)}`,
      ...(it.sub ? [`DESCRIPTION:${icsEscape(it.sub)}`] : []),
      "LOCATION:Nick Lake Lodge\\, Birchwood\\, WI",
    ]);
  });

  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Schliesmann Estates//Trip Itinerary//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Nick Lake Lodge",
    "X-WR-TIMEZONE:America/Chicago",
    "BEGIN:VTIMEZONE",
    "TZID:America/Chicago",
    "BEGIN:STANDARD",
    "DTSTART:19701101T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=11;BYDAY=1SU",
    "TZOFFSETFROM:-0500",
    "TZOFFSETTO:-0600",
    "TZNAME:CST",
    "END:STANDARD",
    "BEGIN:DAYLIGHT",
    "DTSTART:19700308T020000",
    "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=2SU",
    "TZOFFSETFROM:-0600",
    "TZOFFSETTO:-0500",
    "TZNAME:CDT",
    "END:DAYLIGHT",
    "END:VTIMEZONE",
    ...events,
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

// ---------- reminders ----------
// One short email per nudge, all pointing at the trip checklist. `kind`:
//   finalize        48 hours after booking, ID and agreement still open (threads under the confirmation)
//   finalize_last   later reminder for the same two steps
//   proteins_soon   3 days before the dinner protein deadline
//   proteins_due    deadline reached and picks still missing
//   grocery_open    the two days grocery ordering is open
export function buildNudgeEmail(v, kind) {
  const first = String(v.firstName || "").trim();
  const name = first ? `, ${first}` : "";
  const { trip, deadlines } = buildStayPlan(v);
  const night = trip?.chef?.night ? ` on ${longDate(trip.chef.night)}` : "";
  const finalizeBody = "Your ID check and rental agreement are still open. Together they take about 2 minutes. We can't send your arrival details and door code until both are done, so knocking them out now means zero friction later.";
  const kinds = {
    finalize: {
      subject: `Re: ${first ? `You're booked, ${first}. Here's what happens next` : "You're booked. Here's what happens next"}`,
      eyebrow: "Quick Reminder",
      title: `Two quick steps left${name}.`,
      body: [finalizeBody],
      button: "Open Your Trip Checklist",
    },
    finalize_last: {
      subject: "Reminder: finish your Nick Lake Lodge reservation",
      eyebrow: "Reminder",
      title: `Your stay is coming up${name}.`,
      body: [`Your stay starting ${longDate(v.checkIn)} still needs two things from you. ${finalizeBody}`],
      button: "Open Your Trip Checklist",
    },
    proteins_soon: {
      subject: `${first ? `${first}, your` : "Your"} chef needs everyone's dinner pick by ${shortMonthDay(deadlines.proteinsBy || v.checkIn)}`,
      eyebrow: "Dinner Picks",
      title: `Dinner picks are due ${longDate(deadlines.proteinsBy || v.checkIn)}.`,
      body: [`Your private chef 5-course dinner is coming up${night}. Add each person's name and protein in your trip checklist, and your chef builds a custom menu from there.`, "Beef, poultry, pork, fish or vegetarian. It takes a couple of minutes."],
      button: "Pick Dinner Proteins",
    },
    proteins_due: {
      subject: `Last call for dinner picks${name}`,
      eyebrow: "Dinner Picks",
      title: "Your chef is ready to build your menu.",
      body: [`We still need everyone's protein for your private chef 5-course dinner${night}. Add each person's name and pick in your trip checklist. It takes a couple of minutes.`],
      button: "Pick Dinner Proteins",
    },
    grocery_open: {
      subject: "Grocery ordering is open for your stay",
      eyebrow: "Grocery Stocking",
      title: "Time to place your grocery order.",
      body: [`Order online from Marketplace Foods today or tomorrow and set pickup for ${deadlines.groceryPickup || "your arrival"}. We handle the pickup and stock the fridge and pantry before you walk in.`, "Bringing your own? Tap No thanks in your trip checklist and you're done."],
      button: "Open Your Trip Checklist",
    },
  };
  const k = kinds[kind];
  if (!k) throw new Error(`Unknown reminder kind: ${kind}`);
  if (!String(v.hubUrl || "").trim()) throw new Error("Reminder email is missing the trip checklist link");

  const bodyHtml = [
    headline(e(k.title)),
    ...k.body.map((line, i) => para(e(line), i ? "12px 40px 0" : "14px 40px 0")),
    button(v.hubUrl, k.button),
    signOff(),
  ].join("\n");
  return {
    subject: k.subject,
    text: [k.title, "", ...k.body, "", `${k.button}: ${v.hubUrl}`, "", "See you at the lake!", "Stephanie, your trip concierge", GUEST_QUESTIONS_PHONE].join("\n"),
    html: emailDocument({ title: k.eyebrow, preheader: k.body[0], eyebrow: k.eyebrow, bodyHtml }),
  };
}

// ---------- post-stay thank-you and review ask ----------
// `rebook`: null, or { line, url, note } for guests approved for the
// "Same time next year?" block.
export function buildReviewEmail({ firstName = "", season = "summer", reviewUrl = `${SITE}/review`, rebook = null } = {}) {
  const first = String(firstName || "").trim();
  const lines = [
    "We really appreciate you choosing Nick Lake Lodge. It was great having you, and we hope you loved your stay.",
    "If you feel we earned it, we'd really appreciate a review.",
  ];
  const bodyHtml = [
    seasonHero(season),
    headline(first ? `Thanks for staying with us, ${e(first)}.` : "Thanks for staying with us."),
    para(e(lines[0]), "16px 40px 0"),
    para(e(lines[1]), "12px 40px 0"),
    button(e(reviewUrl), "Share Your Review", "Takes about a minute."),
    ...(rebook ? [
      rule(),
      sectionTitle("Same time next year?"),
      para(e(rebook.line), "12px 40px 0"),
      linkPair([[e(rebook.url), "Hold My Dates"]], e(rebook.note || "")),
    ] : []),
    signOff(),
  ].join("\n");
  return {
    subject: first ? `Hi ${first}, how was your stay?` : "How was your stay?",
    text: [
      first ? `Thanks for staying with us, ${first}.` : "Thanks for staying with us.",
      "",
      ...lines,
      "",
      `Share your review: ${reviewUrl}`,
      ...(rebook ? ["", "SAME TIME NEXT YEAR?", rebook.line, `Hold my dates: ${rebook.url}`] : []),
      "",
      "See you at the lake!",
      "Stephanie, your trip concierge",
      GUEST_QUESTIONS_PHONE,
    ].join("\n"),
    html: emailDocument({ title: "Thanks for staying with us", preheader: "It was great having you at Nick Lake Lodge.", eyebrow: "Thanks for Staying", bodyHtml }),
  };
}

// ---------- Add to My Stay receipt ----------
const usd = (cents) => `$${(Number(cents || 0) / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

// `quote` is what add-ons.js priced and index.js charged.
export function buildAddOnReceiptEmail({ firstName = "", quote, cardLabel = "", hubUrl = "", bookingReference = "" } = {}) {
  const first = String(firstName || "").trim();
  const rows = [
    ...quote.lines.map((line) => [e(line.label), usd(line.cents)]),
    ["Sales tax (WI 5.5%)", usd(quote.taxCents)],
    ["Total charged", `<strong style="font-weight:500">${usd(quote.totalCents)}</strong>`],
    ...(bookingReference ? [["Booking reference", e(bookingReference)]] : []),
  ];
  const paid = cardLabel ? `Charged to your ${cardLabel}.` : "Charged to the card you booked with.";
  const bodyHtml = [
    headline(first ? `It's added, ${e(first)}.` : "It's added.", `${e(quote.title)} is now part of your stay.`),
    detailTable(rows),
    para(`${e(paid)} Your trip checklist and itinerary are updated.`, "16px 40px 0"),
    ...(hubUrl ? [button(hubUrl, "Open Your Trip Checklist")] : []),
    signOff(),
  ].join("\n");
  return {
    subject: `Added to your stay: ${quote.title}`,
    text: [
      first ? `It's added, ${first}.` : "It's added.",
      `${quote.title} is now part of your stay.`,
      "",
      ...quote.lines.map((line) => `${line.label}: ${usd(line.cents)}`),
      `Sales tax (WI 5.5%): ${usd(quote.taxCents)}`,
      `Total charged: ${usd(quote.totalCents)}`,
      "",
      paid,
      ...(hubUrl ? ["", `Open your trip checklist: ${hubUrl}`] : []),
      "",
      "See you at the lake!",
      "Stephanie, your trip concierge",
      GUEST_QUESTIONS_PHONE,
    ].join("\n"),
    html: emailDocument({ title: "Added to Your Stay", preheader: `${quote.title} is now part of your stay.`, eyebrow: "Added to Your Stay", bodyHtml }),
  };
}

// Shared email chrome for every message Schliesmann Estates sends from the
// website: the document head with the dark mode overrides, the brand badge
// header, the gold CTA button, the "Questions?" block, and the brand footer
// lockup.
//
// The reference implementation is apis/booking/index.js (read only, never
// edit). The reservation emails are the most polished thing we send, so this
// module ports their conventions instead of inventing a second look. Anything
// that emails a human from web/ should build on this so the three email types
// can never drift apart.
//
// Rules that are not obvious:
//   - Inline styles and table layout only. Gmail and Outlook strip <style>
//     blocks unevenly, so the <style> block carries dark mode overrides ONLY.
//   - The dm-text-* / dm-bg-* classes plus the u + .body and [data-ogsc]
//     selectors stop Gmail and Outlook dark mode inverting the palette.
//   - Font stacks fall back to Arial, never Georgia.
//   - The badge asset is PORTRAIT: 1348 wide x 2560 tall. Width is derived
//     from height. Do not swap those numbers.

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

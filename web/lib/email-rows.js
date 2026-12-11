// Shared content rows for every guest email sent from the website: hero
// photo, headline, icon rows, detail table, sign-off and the rest. Chrome
// (document, header, footer, button) stays in email-shell.js; this file is
// the layer on top of it, so the waitlist, welcome and booking emails all
// read as one family.
//
// Rules: table layout and inline styles only (see email-shell.js). Icons are
// PNGs in web/public/images/email-icons, because Gmail and Outlook strip
// inline SVG. Hero photos match the season cards on the Select Your Season
// page.

import { SITE, BRAND, FONT_H, FONT_B, whiteBlock, ctaButton, escapeHtml as e } from "./email-shell.js";

export const IMG = (p) => `${SITE}/images/${p}`;
// Gold line icons, the same set the site uses, exported as PNGs for email.
export const ICON = (name) => IMG(`email-icons/${name}.png`);
// Email-sized crops (1160 x 560) of the season card photos, in web/public/images/email.
export const SEASON_HERO = { winter: "email/hero-winter.jpg", summer: "email/hero-summer.jpg", fall: "email/hero-fall.jpg" };
export const seasonHero = (season) => hero(IMG(SEASON_HERO[season] || SEASON_HERO.winter), "Nick Lake Lodge");

// ---------- shared rows ----------
export const hero = (src, alt) => `
        <tr>
          <td bgcolor="#ffffff" style="background:#ffffff;padding:0;font-size:0;line-height:0">
            <img src="${src}" width="580" alt="${e(alt)}" border="0" style="display:block;width:100%;max-width:580px;height:auto;border:0;outline:none"/>
          </td>
        </tr>`;

export const headline = (title, sub = "") => whiteBlock(`
            <h1 style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:26px;font-weight:500;line-height:1.2;letter-spacing:-0.01em">${title}</h1>${sub ? `
            <p style="margin:10px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:14px;font-weight:300;line-height:1.7">${sub}</p>` : ""}`,
  { padding: "30px 40px 6px" });

export const sectionTitle = (title, sub = "") => whiteBlock(`
            <p style="margin:0;color:${BRAND.forest};font-family:${FONT_H};font-size:18px;font-weight:500;line-height:1.3;letter-spacing:-0.01em">${title}</p>${sub ? `
            <p style="margin:6px 0 0 0;color:${BRAND.gold};font-family:${FONT_B};font-size:11px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.5">${sub}</p>` : ""}`,
  { padding: "30px 40px 4px" });

export const rule = () => whiteBlock(`
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr><td style="height:1px;background-color:${BRAND.rule};font-size:1px;line-height:1px">&nbsp;</td></tr></table>`,
  { padding: "28px 40px 0" });

export const label = (t) => `<p style="margin:0 0 4px 0;color:${BRAND.gold};font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.4">${t}</p>`;

// Three facts side by side on a cream band.
export const factStrip = (facts) => `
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
export const steps = (items) => `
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
export const itemCard = ({ img, title, lines = [], what = "", when = "" }) => `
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

export const button = (href, text, note = "") => whiteBlock(`${ctaButton({ href, label: text })}${note ? `
            <p style="margin:14px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.7">${note}</p>` : ""}`,
  { padding: "22px 40px 0" });

export const detailTable = (rows) => `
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

export const para = (html, padding = "16px 40px 0") => whiteBlock(`
            <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:14px;font-weight:300;line-height:1.75;text-align:left">${html}</p>`, { align: "left", padding });

export const signOff = ({ line = "See you at the lake!", name = "Stephanie", role = "Your trip concierge", phone = true } = {}) => whiteBlock(`
            <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:14px;font-weight:300;line-height:1.7;text-align:left">${line}</p>
            <p style="margin:4px 0 0 0;color:${BRAND.forest};font-family:${FONT_H};font-size:15px;font-weight:500;line-height:1.4;text-align:left">${name}</p>
            <p style="margin:1px 0 0 0;color:${BRAND.gold};font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.16em;text-transform:uppercase;line-height:1.6;text-align:left">${role}</p>${phone ? `
            <p style="margin:0;font-family:${FONT_B};font-size:10.5px;font-weight:500;letter-spacing:0.16em;line-height:1.6;text-align:left"><a href="tel:+17156002447" style="color:${BRAND.gold};text-decoration:none">715-600-2447</a></p>` : ""}`,
  { align: "left", padding: "26px 40px 34px" });

// Day-by-day itinerary.
// days: [{ dow, day, mon, muted, title, holiday, rail, items: [{ time, icon, text, sub }] }]
// rail: true draws a gold line down the day (machines on site).
export const RUST = "#A35D3C";
export const itinerary = (days) => `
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
export const linkPair = (links, note = "Send it to your group so everyone knows the plan.") => whiteBlock(`
            <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:0 auto"><tr>${links.map(([href, text], i) => `
              <td style="padding:0 ${i ? 0 : 10}px 0 0"><a href="${href}" style="display:inline-block;padding:11px 18px;border:1px solid ${BRAND.gold};border-radius:6px;color:${BRAND.forest};font-family:${FONT_H};font-size:12px;font-weight:500;letter-spacing:0.05em;text-transform:uppercase;text-decoration:none">${text}</a></td>`).join("")}
            </tr></table>
            <p style="margin:12px 0 0 0;color:${BRAND.muted};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.7">${note}</p>`,
  { padding: "20px 40px 0" });

// Rows with a gold line icon instead of a number. Each: [icon, title, detailHtml].
export const iconRows = (items) => `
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
export const addOnGrid = (items) => {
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

export const smallLinks = (links, note = "") => whiteBlock(`
            <p style="margin:0;color:${BRAND.muted};font-family:${FONT_B};font-size:12.5px;font-weight:300;line-height:1.8;text-align:left">${links.map(([href, text]) => `<a href="${href}" style="color:${BRAND.goldDeep};text-decoration:underline;font-weight:500">${text}</a>`).join(" &nbsp;&bull;&nbsp; ")}${note ? `<br/>${note}` : ""}</p>`,
  { align: "left", padding: "14px 40px 0" });

// Waitlist confirmation, sent to the guest by web/app/api/waitlist/route.js
// right after a signup is saved. One builder for every waitlist: a season
// ("Fall 2027") or the private chef dinner list.

import { SITE, emailDocument, escapeHtml, SUPPORT_EMAIL, GUEST_QUESTIONS_PHONE } from "./email-shell.js";
import { seasonHero, headline, sectionTitle, iconRows, rule, detailTable, para, button, signOff } from "./email-rows.js";

// Which season card photo to show for a waitlist label.
function heroSeason(label) {
  if (/fall/i.test(label)) return "fall";
  if (/summer/i.test(label)) return "summer";
  return "winter";
}

/**
 * label: "Fall 2027", "Summer 2027", "Winter" or "Private Chef Dinner".
 * dates, groupSize: what the guest typed, shown back to them when present.
 */
export function buildWaitlistEmail({ firstName = "", label = "", isChef = false, dates = "", groupSize = "" } = {}) {
  const first = String(firstName || "").trim();
  const listName = `${label} waitlist`;
  const intro = isChef
    ? "Private chef dinners on their own aren't open for booking yet. When reservations open, you hear first."
    : `${label} at Nick Lake Lodge isn't open for booking yet. When dates release, you hear first.`;
  // [label, plain value] pairs; values are escaped where they go into HTML.
  const details = [
    [isChef ? "Waitlist" : "Season", String(label)],
    ...(dates ? [["Rough dates", String(dates)]] : []),
    ...(groupSize ? [["Group size", String(groupSize)]] : []),
  ];

  const bodyHtml = [
    seasonHero(heroSeason(label)),
    headline(first ? `You're on the list, ${escapeHtml(first)}.` : "You're on the list.", escapeHtml(intro)),
    sectionTitle("What to expect"),
    iconRows([
      ["mail", isChef ? "We email you before reservations open to the public" : "We email you before dates open to the public", ""],
      ["calendar", "You get first pick of the calendar", ""],
      ["clock", "Nothing to do until then", "No deposit, no commitment"],
    ]),
    rule(),
    sectionTitle("What we have for you"),
    detailTable(details.map(([k, v]) => [k, escapeHtml(v)])),
    para("Something change? Just reply to this email.", "12px 40px 0"),
    button(`${SITE}/select-season`, "See What's Open Now", "Don't want to wait? Winter and summer 2027 are booking now."),
    signOff(),
  ].join("\n");

  const subject = first ? `You're on the ${listName}, ${first}` : `You're on the ${listName}`;
  const text = [
    first ? `You're on the list, ${first}.` : "You're on the list.",
    "",
    intro,
    "",
    "WHAT TO EXPECT",
    isChef ? "- We email you before reservations open to the public" : "- We email you before dates open to the public",
    "- You get first pick of the calendar",
    "- Nothing to do until then. No deposit, no commitment.",
    "",
    "WHAT WE HAVE FOR YOU",
    ...details.map(([k, v]) => `${k}: ${v}`),
    "",
    "Something change? Just reply to this email.",
    "",
    `Don't want to wait? Winter and summer 2027 are booking now: ${SITE}/select-season`,
    "",
    "See you at the lake!",
    "Stephanie, your trip concierge",
    GUEST_QUESTIONS_PHONE,
  ].join("\n");

  return {
    subject,
    text,
    html: emailDocument({ title: `${label} Waitlist`, preheader: "You'll hear from us first.", eyebrow: `${label} Waitlist`, bodyHtml }),
    replyTo: SUPPORT_EMAIL,
  };
}

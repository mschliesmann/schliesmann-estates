// The welcome email. One source of truth, used in two places:
//   1. web/app/api/newsletter/route.js  — every new signup, automatically
//   2. web/scripts/send-welcome.mjs     — the one-time backfill to the list
//
// This is an email only. It is never published to the website and it is not
// an issue of Inside the Estates.
//
// Chrome comes from web/lib/email-shell.js so this matches the reservation
// emails from apis/booking/index.js. Only the copy lives here.
//
// Content rows (hero, icon rows, sign-off) come from web/lib/email-rows.js,
// shared with the waitlist email, so the two can never drift apart.
//
// NAMES: the headline greets by first name ("Welcome, Natalie.") and falls
// back to "Welcome." when the signup has none.
//
// REPLIES: both senders set reply_to to SUPPORT_EMAIL, so a reader who hits
// reply lands in the support inbox rather than the website@ From address.
// The body copy names that same address, so both routes end up in one place.
//
// Deliverability note: this one is sent through POST /emails as a
// transactional confirmation, not a broadcast, so it deliberately does NOT
// carry List-Unsubscribe headers. Those headers are the strongest "bulk
// marketing" signal Gmail reads, and they are only required of senders above
// 5,000 messages a day. The visible unsubscribe link in the footer still
// satisfies CAN-SPAM. The newsletter broadcast keeps its headers.

import { SITE, BRAND, emailDocument, escapeHtml, SUPPORT_EMAIL, GUEST_QUESTIONS_PHONE } from "./email-shell.js";
import { seasonHero, headline, iconRows, button, para, signOff } from "./email-rows.js";
import { buildUnsubscribeUrl } from "./newsletter-unsubscribe.js";

export const NEWSLETTER_NAME = "Inside the Estates";
export const WELCOME_SUBJECT = "Welcome to Inside the Estates";
const PREHEADER = "First look at calendar openings, seasonal packages and property updates.";

const INTRO = "Inside the Estates is how we keep our guests and friends in the loop.";
const INSTAGRAM = "https://www.instagram.com/schliesmannestates";
const FACEBOOK = "https://www.facebook.com/schliesmannestates";
const PS = "Every so often we ask subscribers to weigh in on property improvements and building designs. Your opinion shapes what we build next.";

export function buildWelcomeEmail({ email, firstName, siteBaseUrl = SITE } = {}) {
  const unsubscribeUrl = buildUnsubscribeUrl(email, siteBaseUrl);
  const first = String(firstName || "").trim();
  const link = (href, label) => `<a href="${href}" style="color:${BRAND.goldDeep};font-weight:500;text-decoration:underline">${label}</a>`;

  const bodyHtml = [
    seasonHero("summer"),
    headline(first ? `Welcome, ${escapeHtml(first)}.` : "Welcome.", INTRO),
    iconRows([
      ["calendar", "First look at calendar openings", "Subscribers hear before anyone else"],
      ["clean", "Seasonal packages and perks", "For future stays at Nick Lake Lodge"],
      ["camera", "New builds and property updates", `Follow along on ${link(INSTAGRAM, "Instagram")} and ${link(FACEBOOK, "Facebook")}`],
    ]),
    button(`${SITE}/nick-lake-lodge`, "Explore Nick Lake Lodge"),
    para(`<strong style="font-weight:500;color:${BRAND.forest}">P.S.</strong> ${PS}`, "26px 40px 0"),
    signOff({ line: "Cheers,", name: "Adam and Stephanie", role: "Your hosts", phone: false }),
  ].join("\n");

  const html = emailDocument({
    title: WELCOME_SUBJECT,
    preheader: PREHEADER,
    eyebrow: NEWSLETTER_NAME,
    bodyHtml,
    footerNoteHtml: `You're getting this because you signed up at schliesmannestates.com. <a href="${escapeHtml(
      unsubscribeUrl
    )}" style="color:${BRAND.goldMuted};text-decoration:underline">Unsubscribe</a>.`,
  });

  const text = [
    first ? `Welcome, ${first}.` : "Welcome.",
    "",
    INTRO,
    "",
    "- First look at calendar openings. Subscribers hear before anyone else.",
    "- Seasonal packages and perks for future stays at Nick Lake Lodge.",
    `- New builds and property updates. Follow along on Instagram (${INSTAGRAM}) and Facebook (${FACEBOOK}).`,
    "",
    `Explore Nick Lake Lodge: ${SITE}/nick-lake-lodge`,
    "",
    `P.S. ${PS}`,
    "",
    "Cheers,",
    "Adam and Stephanie, your hosts",
    "",
    `Questions? Reply to this email (${SUPPORT_EMAIL}) or text us at ${GUEST_QUESTIONS_PHONE}.`,
    "",
    `You're getting this because you signed up at schliesmannestates.com. Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n");

  return {
    subject: WELCOME_SUBJECT,
    html,
    text,
    unsubscribeUrl,
    // Replies land in the support inbox, not the website@ From address.
    replyTo: SUPPORT_EMAIL,
    // Intentionally empty. See the deliverability note at the top of this file.
    headers: {},
  };
}

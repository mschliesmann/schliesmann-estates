// Family Ice Fish & Feast Winter Getaway (Winter 2027; "Ice Fish & Feast" for short) switches.
//
// FISH_FEAST_HOMEPAGE (on since 2026-11-22): the gold Ice Fish & Feast banner
//   shows at the top of the homepage, the lodge page, the experience pages
//   and the about pages (components/FishFeastBanner.jsx, rendered by
//   app/layout.jsx), and the homepage shows the Ice Fish & Feast section right
//   under the hero video. Every Book Your Stay button goes to the season
//   picker, whose Winter card leads to /fish-and-feast.
//
// FISH_FEAST_LIVE (on since 2026-12-03, Adam's call): /fish-and-feast is
//   open to Google and in the sitemap. While false it is noindexed and left
//   out of the sitemap.
//
// Turn both off after March 15.
export const FISH_FEAST_HOMEPAGE = true;
export const FISH_FEAST_LIVE = true;

export const FISH_FEAST_PATH = "/fish-and-feast";

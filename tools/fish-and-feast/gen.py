# Generates two sections from template.html:
#   web/sections/fish-and-feast.html           the landing page (/fish-and-feast)
#   web/sections/fish-and-feast-weekends.html  pick your weekend (/fish-and-feast/weekends)
#   web/sections/summer-getaway.html           the hidden summer draft (/summer-getaway)
# In the template, <!--@main--> ... <!--@/main--> blocks (and /*@main*/ in the
# script) go only to the landing page; the @weekends ones only to the weekends
# page. The styles and everything unmarked go to both.
# Weekend data and every price live here so the static rows, the script's
# data and the per-night figures can't drift. Edit below (or the copy in
# template.html), then run from the repo root:
#   python3 tools/fish-and-feast/gen.py
import json, html, os, datetime, re
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.environ.get("FF_OUT") or os.path.join(HERE, "..", "..", "web", "sections", "fish-and-feast.html")

# Pricing, per winter-2027-pricing-logic.md (Nov 24, 2026).
REGULAR = 4495
HOLIDAY = 5495
CONFIG = {
  "regularPrice": REGULAR,
  "platesIncluded": 8,     # dinner plates in the package, applied to adults first
  "adultPlate": 175,       # each extra adult plate
  "kidPlate": 55,          # each extra kids' plate (under 12). Set by Adam 2026-12-04 (was $75).
  # All-Inclusive (an inquiry, never charged on the site): the estimate the
  # reserve pop-up shows. Set with Adam 2026-12-04 from the SE FINANCE sheet.
  "aiBase": 11463,         # 3 nights, up to 8 guests
  "aiMinNights": 2,
  "aiTwoNight": 8995,      # 2 nights, a round number set by Adam 2026-12-04 (the ladder gives $8,968)
  "aiNight": 2495,         # each night past 3
  "aiHoliday": 1000,       # flat, per stay, on a holiday weekend
  "aiAdult": 175,          # each adult past 8, per night
  "aiKid": 75,             # each kid past 8, per night
  "aiUpgrade": 600,        # one more dinner made 5-course, up to 8 guests
  "aiUpgradeAdult": 60,    # ...plus this for each adult past 8
  "extraNight": 750,
  # UTV rental machines. price = 3 days, day = 1 day. 3-day prices raised by
  # Adam 2026-12-05 (4-Seater $1,590, 6-Seater $1,850; the 5-Seater follows the 6). The reserve pop-up
  # recommends machines from this table and the booking service charges from
  # the same one (apis/booking/fish-feast.js), so they cannot disagree.
  "utv": [
    {"key": "four", "label": "4-Seater", "seats": 4, "price": 1590, "day": 1190},
    {"key": "five", "label": "5-Seater", "seats": 5, "price": 1850, "day": 1450},
    {"key": "six", "label": "6-Seater", "seats": 6, "price": 1850, "day": 1450},
  ],
  "fullValue": 6048,       # a regular 4-night weekend booked piece by piece (the struck-out figure): lodging $3,678 + private chef dinner for 8 at $215 a plate $1,720 + ice fishing $400 + grocery stocking $250 (Adam, 2026-12-06; was $7,502)
  # "Lodge alone on other booking sites" line (copy never names the site) = (4 nightly direct rates x airbnbMarkup) + cleaning.
  # Keep both in step with Hostaway. The page hides the line whenever the
  # result is not above the package price.
  "airbnbMarkup": 1.14,
  "cleaning": 395,
}

# key, title, dates, price, colour, events, arrival options.
# Colour is the row's accent: "" for a regular weekend, or gold, slate, rust,
# olive, earth (all brand colours) for a holiday weekend.
# Regular weekends have no title: the row shows only its dates.
# Each arrival option: check-in, check-out, text, nights. List the cheapest
# 4-night option first: the Airbnb comparison uses the first 4-night option.
# Event dates checked 2026-11-22: Super Bowl LXI is Sun Feb 14, 2027; the
# American Birkebeiner is Sat Feb 27, 2027; the Fat Bike Birkie is Sat Mar 13.
# A regular row lets the guest pick any check-in (Wed, Thu, Fri) with any
# check-out (Sun, Mon). 2, 3 and 4 nights are the package price. Wed to Mon is
# 5 nights: the 5th is CONFIG["extraNight"] on top.
def std(wed, thu, fri, sun, mon, wl, tl, fl, sl, ml):
    return [(wed, sun, "Wed %s to Sun %s" % (wl, sl), 4), (thu, mon, "Thu %s to Mon %s" % (tl, ml), 4),
            (wed, mon, "Wed %s to Mon %s" % (wl, ml), 5), (thu, sun, "Thu %s to Sun %s" % (tl, sl), 3),
            (fri, mon, "Fri %s to Mon %s" % (fl, ml), 3), (fri, sun, "Fri %s to Sun %s" % (fl, sl), 2)]

WEEKENDS = [
  ("ny",   "New Year's weekend",      "January 1 to 5",      HOLIDAY, "gold",  ["New Year's Day, Fri Jan 1"],
     [("2027-01-01","2027-01-05","Fri Jan 1 to Tue Jan 5",4), ("2027-01-01","2027-01-04","Fri Jan 1 to Mon Jan 4",3), ("2027-01-01","2027-01-03","Fri Jan 1 to Sun Jan 3",2)]),
  ("jan1", "",                        "January 6 to 11",     REGULAR, "",      [],
     std("2027-01-06","2027-01-07","2027-01-08","2027-01-10","2027-01-11","Jan 6","Jan 7","Jan 8","Jan 10","Jan 11")),
  ("mlk",  "MLK weekend",             "January 13 to 18",    HOLIDAY, "mlk", ["MLK Day, Mon Jan 18"],
     std("2027-01-13","2027-01-14","2027-01-15","2027-01-17","2027-01-18","Jan 13","Jan 14","Jan 15","Jan 17","Jan 18")),
  ("jan2", "",                        "January 20 to 25",    REGULAR, "",      [],
     std("2027-01-20","2027-01-21","2027-01-22","2027-01-24","2027-01-25","Jan 20","Jan 21","Jan 22","Jan 24","Jan 25")),
  ("jan3", "",                        "January 27 to February 1", REGULAR, "",      [],
     std("2027-01-27","2027-01-28","2027-01-29","2027-01-31","2027-02-01","Jan 27","Jan 28","Jan 29","Jan 31","Feb 1")),
  ("feb1", "",                        "February 3 to 8",      REGULAR, "",      [],
     std("2027-02-03","2027-02-04","2027-02-05","2027-02-07","2027-02-08","Feb 3","Feb 4","Feb 5","Feb 7","Feb 8")),
  ("pres", "Super Bowl & Valentine's weekend", "February 10 to 15",    HOLIDAY, "game",  ["Super Bowl Sunday, Sun Feb 14", "Valentine's Day, Sun Feb 14", "Presidents' Day, Mon Feb 15"],
     std("2027-02-10","2027-02-11","2027-02-12","2027-02-14","2027-02-15","Feb 10","Feb 11","Feb 12","Feb 14","Feb 15")),
  ("wb",   "Winter break weekend",    "February 17 to 22",    HOLIDAY, "snow", ["No school, just snow"],
     std("2027-02-17","2027-02-18","2027-02-19","2027-02-21","2027-02-22","Feb 17","Feb 18","Feb 19","Feb 21","Feb 22")),
  ("birk", "Birkie weekend",          "February 24 to March 1", HOLIDAY, "birk", ["American Birkebeiner, Sat Feb 27"],
     std("2027-02-24","2027-02-25","2027-02-26","2027-02-28","2027-03-01","Feb 24","Feb 25","Feb 26","Feb 28","Mar 1")),
  ("mar1", "",                        "March 3 to 8",      REGULAR, "",      [],
     std("2027-03-03","2027-03-04","2027-03-05","2027-03-07","2027-03-08","Mar 3","Mar 4","Mar 5","Mar 7","Mar 8")),
  ("mar2", "",                        "March 10 to 15",    REGULAR, "",      ["Fat Bike Birkie, Sat Mar 13"],
     std("2027-03-10","2027-03-11","2027-03-12","2027-03-14","2027-03-15","Mar 10","Mar 11","Mar 12","Mar 14","Mar 15")),
]

def money(n): return "${:,}".format(n)

# Themed weekends (Adam, 2026-12-04, second pass: no round stickers). Each
# themed row carries background artwork and, where it helps, one small mark
# by the title. Simple generic shapes only, never anyone's logo.
#   mlk : red, white and blue border all the way round, a small flag by the title
#   pres: light pink row, a heart on the top left corner, a football in the background
#   wb  : icy blue row with big white snowflakes in the background
#   birk: crossed skis and a pole in the background
FLAKE_D = "M12 2L12 22M20.7 7L3.3 17M20.7 17L3.3 7M12 5.7L10 3.5M12 5.7L14 3.5M17.5 8.8L18.4 6M17.5 8.8L20.4 9.5M17.5 15.1L20.4 14.5M17.5 15.1L18.4 18M12 18.3L14 20.5M12 18.3L10 20.5M6.5 15.2L5.6 18M6.5 15.2L3.6 14.5M6.5 8.8L3.6 9.5M6.5 8.8L5.6 6"
FLAG = ('<svg class="ff-flag" viewBox="0 0 30 20" aria-hidden="true"><rect width="30" height="20" fill="#fff"/>'
        '<g fill="#B3272B"><rect width="30" height="2.86"/><rect y="5.72" width="30" height="2.86"/><rect y="11.44" width="30" height="2.86"/><rect y="17.14" width="30" height="2.86"/></g>'
        '<rect width="13" height="11.4" fill="#2B4A7A"/><g fill="#fff"><circle cx="3" cy="3" r=".9"/><circle cx="6.5" cy="3" r=".9"/><circle cx="10" cy="3" r=".9"/><circle cx="4.7" cy="5.7" r=".9"/><circle cx="8.2" cy="5.7" r=".9"/><circle cx="3" cy="8.4" r=".9"/><circle cx="6.5" cy="8.4" r=".9"/><circle cx="10" cy="8.4" r=".9"/></g></svg>')
HEART = '<svg class="ff-wk-heart" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-8.5-5.2-8.5-11.6A4.9 4.9 0 0 1 12 6.6a4.9 4.9 0 0 1 8.500 2.800C20.500 15.800 12 21 12 21z"/></svg>'
BALL = ('<svg class="ff-art-ball" viewBox="0 0 220 120"><path d="M8 60C40 8 180 8 212 60 180 112 40 112 8 60z" fill="#7A4A2A"/>'
        '<g fill="none" stroke="#fff" stroke-width="5" stroke-linecap="round"><path d="M40 31c9 17 9 41 0 58M180 31c-9 17-9 41 0 58"/><path d="M78 60h64"/><path d="M86 50v20M102 50v20M118 50v20M134 50v20"/></g></svg>')
def flake(cls): return '<svg class="ff-art-flake %s" viewBox="0 0 24 24"><path d="%s"/></svg>' % (cls, FLAKE_D)
SKIS = ('<svg class="ff-art-skis" viewBox="0 0 200 200"><g fill="none" stroke="currentColor" stroke-linecap="round">'
        '<path stroke-width="9" d="M46 190L142 40q10-17 26-14"/><path stroke-width="9" d="M154 190L58 40q-10-17-26-14"/>'
        '<path stroke-width="13" stroke-linecap="butt" d="M83 132l10-16M117 132l-10-16"/>'
        '<path stroke-width="3.5" d="M74 12L112 186M68 14l12-3M126 12L88 186M120 11l12 3"/>'
        '<circle cx="109" cy="170" r="8" stroke-width="3.5"/><circle cx="91" cy="170" r="8" stroke-width="3.5"/></g></svg>')
ART = {
  "pres": BALL,
  "wb":   "".join(flake("f%d" % i) for i in range(1, 6)),
  "birk": SKIS,
}
MARK = {"mlk": FLAG}          # sits right after the title
CORNER = {"pres": HEART}      # pinned to the row's top left corner
def ordinal(n): return "%d%s" % (n, "th" if 10 <= n % 100 <= 20 else {1: "st", 2: "nd", 3: "rd"}.get(n % 10, "th"))
MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]
# "January 6th to January 11th" (and "Jan 6th to Jan 11th" for phones), from the row's first check-in and last check-out.
def date_range(opts, short=False):
    a = datetime.date.fromisoformat(min(o[0] for o in opts)); b = datetime.date.fromisoformat(max(o[1] for o in opts))
    name = lambda d: (MONTHS[d.month - 1][:3] if short else MONTHS[d.month - 1]) + " " + ordinal(d.day)
    return name(a) + " to " + name(b)

def arrive(opts):
    return "Tap your check-in day."

# Dates to highlight on each row's calendar (the holiday or event itself).
HOT = {"ny": ["2027-01-01"], "mlk": ["2027-01-18"], "pres": ["2027-02-14", "2027-02-15"],
       "birk": ["2027-02-27"], "mar2": ["2027-03-13"]}
DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]

# Weekends to show as sold out no matter what the calendar says.
SOLD = {"ny"}
# The winter lodging page skips its "Same dates, more included" box on these.
CONFIG["ffSold"] = sorted(SOLD)
MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

def calendar(key, opts, sold=None):
    sold = SOLD if sold is None else sold
    ins = set(o[0] for o in opts); outs = set(o[1] for o in opts)
    d = datetime.date.fromisoformat(min(ins)); end = datetime.date.fromisoformat(max(outs))
    cells = []
    while d <= end:
        iso = d.isoformat()
        cls = "ff-day" + (" is-hot" if iso in HOT.get(key, []) else "")
        tag = "In" if iso in ins else "Out" if iso in outs else ""
        last = " data-last" if d == end else ""
        if tag and key not in sold:
            what = "Check in" if tag == "In" else "Check out"
            cells.append('<button type="button" class="%s" data-d="%s" data-role="%s"%s aria-label="%s %s %s %d"><i>%s</i><b>%d</b><em>%s</em></button>'
                         % (cls, iso, tag.lower(), last, what, DOW[d.weekday()], MON[d.month - 1], d.day, DOW[d.weekday()], d.day, tag))
        else:
            cells.append('<span class="%s" data-d="%s"%s><i>%s</i><b>%d</b><em>%s</em></span>' % (cls, iso, last, DOW[d.weekday()], d.day, tag))
        d += datetime.timedelta(days=1)
    return '<div class="ff-cal">%s</div>' % "".join(cells)

def build(table, live=False, sold_set=None):
    """Rows and data for one page. live=True is a lodging page: the price
    cell is filled in the browser from the Hostaway calendar, and nothing is
    forced to sold out."""
    sold_set = (set() if live else SOLD) if sold_set is None else sold_set
    rows = []; data = []
    for key, title, dates, price, tone, events, opts in table:
        # Per night is always shown on the 4-night basis.
        per = '<span class="ff-wk-per">for 4 nights</span>'
        money_cell = ('<span class="ff-wk-price" data-ff-from>&nbsp;</span><span class="ff-wk-per" data-ff-from-note>Loading price</span>' if live
                      else '<span class="ff-wk-price">%s <small>a night</small></span>%s' % (money(round(price / 4)), per))
        ev = '\n            <span class="ff-wk-events">%s</span>' % "<br>".join(html.escape(e, quote=False) for e in events) if events else ""
        cls = "ff-wk ff-wk--%s" % tone if tone else "ff-wk"
        sold = key in sold_set
        if sold: cls += " is-booked"
        act = '<span class="ff-wk-booked">Sold out</span>' if sold else '<button class="ff-btn ff-btn--gold ff-wk-btn" type="button" data-choose="%s">Pick Dates</button>' % key
        art = ('          <span class="ff-wk-art" aria-hidden="true">%s</span>\n' % ART[key]) if key in ART else ""
        rows.append('''        <article class="%s" data-wk="%s">
    %s          <div class="ff-wk-main">
    %s            <span class="ff-wk-dates"><span class="ff-d-long">%s</span><span class="ff-d-short">%s</span></span>%s
              </div>
              <div class="ff-wk-info">
                %s
                <span class="ff-wk-arrive">%s</span>
              </div>
              <div class="ff-wk-money">%s</div>
              <div class="ff-wk-act">%s</div>
            </article>''' % (cls, key, art + CORNER.get(key, ""), ('            <span class="ff-wk-label">%s%s</span>\n' % (html.escape(title, quote=False), MARK.get(key, ""))) if title else "", date_range(opts), date_range(opts, True), ev, calendar(key, opts, sold_set), "Sold out" if sold else arrive(opts), money_cell, act))
        data.append({"key": key, "label": title, "dates": dates, "price": price, "sold": sold,
                     "options": [dict({"in": o[0], "out": o[1], "text": o[2], "nights": o[3]}, **({"ai": True} if len(o) > 4 and o[4] else {})) for o in opts]})
    return rows, data

tpl = open(os.path.join(HERE, "template.html"), encoding="utf-8").read()

# The landing page reuses the homepage's "Where your next family tradition
# begins" block and the guest reviews under it, copied from web/sections/home/
# on every run. The headline is the homepage's h1; here it becomes an h2 so the
# page keeps a single h1.
def home_proof():
    base = os.path.join(HERE, "..", "..", "web", "sections", "home")
    bridge = open(os.path.join(base, "bridge.html"), encoding="utf-8").read()
    assert bridge.count('<h1 class="se-bridge__headline">') == 1 and bridge.count("</h1>") == 1
    bridge = bridge.replace('<h1 class="se-bridge__headline">', '<h2 class="se-bridge__headline">').replace("</h1>", "</h2>")
    reviews = open(os.path.join(base, "guest-reviews.html"), encoding="utf-8").read()
    return bridge.strip() + "\n" + reviews.strip()
assert tpl.count("<!--HOME_PROOF-->") == 1
tpl = tpl.replace("<!--HOME_PROOF-->", home_proof())
# ── Summer 2027 weeks (Adam, 2026-12-05) ──
# Rows run Tuesday to Monday, April 27 to September 13. Check-in Tuesday,
# Wednesday or Thursday; check-out Sunday or Monday; 4 to 6 nights. Thursday to
# Sunday (3 nights) is for All-Inclusive only. Lodging is priced live from the
# Hostaway calendar, so the rows carry no price. Themed weeks are styled like
# the winter themed weekends and are not priced any differently.
SUMMER_THEMES = {
  "2027-04-27": ("opener", "Fishing opener week", ["Wisconsin fishing opener, Sat May 1"], ["2027-05-01"]),
  "2027-05-04": ("mom",    "Mother's Day week",   ["Mother's Day, Sun May 9"], ["2027-05-09"]),
  "2027-05-25": ("mem",    "Memorial Day week",   ["Memorial Day, Mon May 31"], ["2027-05-31"]),
  "2027-06-15": ("dad",    "Father's Day week",   ["Father's Day, Sun Jun 20"], ["2027-06-20"]),
  "2027-06-29": ("july",   "4th of July week",    ["Independence Day, Sun Jul 4"], ["2027-07-04"]),
  "2027-07-13": ("gill",   "Bluegill Fest week",  ["Birchwood Bluegill Festival, Jul 16 to 18"], ["2027-07-16", "2027-07-17", "2027-07-18"]),
  "2027-08-31": ("labor",  "Labor Day week",      ["Labor Day, Mon Sep 6"], ["2027-09-06"]),
}
def summer_weeks():
    out = []
    d = datetime.date(2027, 4, 27)
    one = datetime.timedelta(days=1)
    lab = lambda x: "%s %s %d" % (DOW[x.weekday()], MON[x.month - 1], x.day)
    while d <= datetime.date(2027, 9, 7):
        tue, wed, thu, sun, mon = d, d + one, d + 2 * one, d + 5 * one, d + 6 * one
        opt = lambda a, b, *ai: (a.isoformat(), b.isoformat(), "%s to %s" % (lab(a), lab(b)), (b - a).days) + ai
        opts = [opt(wed, sun), opt(thu, mon), opt(tue, sun), opt(wed, mon), opt(tue, mon), opt(thu, sun, True)]
        dates = "%s %d to %s%d" % (MONTHS[tue.month - 1], tue.day, "" if mon.month == tue.month else MONTHS[mon.month - 1] + " ", mon.day)
        theme = SUMMER_THEMES.get(tue.isoformat())
        key = theme[0] if theme else "s%02d%02d" % (tue.month, tue.day)
        if theme: HOT[key] = theme[3]
        out.append((key, theme[1] if theme else "", dates, 0, key if theme else "", theme[2] if theme else [], opts))
        d += 7 * one
    return out
SUMMER = summer_weeks()

# Summer themed artwork: simple generic shapes only, never anyone's logo.
#   opener: a bobber and line      mom  : three tulips
#   mem   : red, white and blue border, a flag by the title
#   dad   : a fish on the line     july : red, white and blue border, a flag, fireworks
#   gill  : a bluegill             labor: a campfire
BOBBER = ('<svg class="ff-art-bobber" viewBox="0 0 120 200"><path d="M60 0v70" fill="none" stroke="#5C6A58" stroke-width="3"/><circle cx="60" cy="110" r="42" fill="#fff" stroke="#5C6A58" stroke-width="3"/>'
          '<path d="M18 110a42 42 0 0 1 84 0z" fill="#B3272B"/><path d="M60 152v26" fill="none" stroke="#5C6A58" stroke-width="5" stroke-linecap="round"/></svg>')
TULIPS = ('<svg class="ff-art-tulips" viewBox="0 0 220 160"><g fill="none" stroke="#5E8A57" stroke-width="5" stroke-linecap="round"><path d="M50 156V78M110 156V58M170 156V78"/><path d="M50 130c-16-2-26-12-28-28M110 124c18-2 28-12 30-30M170 130c16-2 26-12 28-28"/></g>'
          '<g fill="#D9628A"><path d="M30 44c0 26 9 40 20 40s20-14 20-40l-10 12-10-18-10 18z"/><path d="M150 44c0 26 9 40 20 40s20-14 20-40l-10 12-10-18-10 18z"/></g><path fill="#E89AB4" d="M88 22c0 28 10 44 22 44s22-16 22-44l-11 13-11-20-11 20z"/></svg>')
BURST = '<g fill="none" stroke-linecap="round" stroke-width="6"><path d="M50 8v22M50 70v22M8 50h22M70 50h22M20 20l16 16M64 64l16 16M80 20L64 36M36 64L20 80"/></g>'
def burst(cls, color): return '<svg class="ff-art-burst %s" viewBox="0 0 100 100" stroke="%s">%s</svg>' % (cls, color, BURST)
FISH_D = "M6 60C40 14 110 6 160 30c16 8 28 18 36 30-8 12-20 22-36 30-50 24-120 16-154-30z"
HOOKED = ('<svg class="ff-art-hooked" viewBox="0 0 260 160"><path d="M150 0v34c0 14-8 20-18 20" fill="none" stroke="#5C6A58" stroke-width="3"/>'
          '<g transform="translate(10 40)"><path d="%s" fill="#6F8FA3"/><path d="M190 60l44-34v68z" fill="#6F8FA3"/><circle cx="42" cy="52" r="6" fill="#fff"/></g></svg>' % FISH_D)
BLUEGILL = ('<svg class="ff-art-gill" viewBox="0 0 260 180"><path d="M14 92C34 30 96 8 150 22c30 8 52 30 62 60 4 12-2 22-10 30-22 30-66 44-112 36C54 142 26 124 14 92z" fill="#4E8F86"/>'
            '<path d="M204 86l46-40v92z" fill="#4E8F86"/><path d="M92 20c16-14 46-18 70-8l-14 14z" fill="#3B766E"/><path d="M178 60c8 14 8 34-2 50-14-2-22-14-22-26s10-22 24-24z" fill="#1E3F5A"/>'
            '<path d="M60 124c26 16 70 18 108 6-30 30-84 26-108-6z" fill="#E0A13C"/><circle cx="54" cy="76" r="8" fill="#fff"/><circle cx="54" cy="76" r="3.5" fill="#1E271D"/></svg>')
FIRE = ('<svg class="ff-art-fire" viewBox="0 0 160 180"><path d="M80 10c8 30 44 44 44 86 0 30-20 50-44 50s-44-20-44-50c0-22 12-32 20-46 6 12 10 16 16 18-4-22 0-40 8-58z" fill="#E0813C"/>'
        '<path d="M80 76c6 16 22 24 22 42 0 14-10 24-22 24s-22-10-22-24c0-14 14-22 22-42z" fill="#F2C45A"/><g stroke="#3A2E24" stroke-width="12" stroke-linecap="round"><path d="M24 172l112-26M136 172L24 146"/></g></svg>')
ART.update({
  "opener": BOBBER, "mom": TULIPS, "dad": HOOKED, "gill": BLUEGILL, "labor": FIRE,
  "july": burst("b1", "#B3272B") + burst("b2", "#2B4A7A") + burst("b3", "#B3272B"),
})
MARK.update({"mem": FLAG, "july": FLAG})

# What the pop-up needs to know about each page. "ff" is Ice Fish & Feast. The two
# stay pages price lodging live by the direct rule: Hostaway nights x markup +
# cleaning, then `under` off the with-tax total, cleaning fee included and
# never itemized. Summer and winter both use it (Adam, 2026-12-05); it is
# recorded in the SE FINANCE sheet, Partner Rates tab. ("plain", the bare sum
# of the Hostaway nights, is still understood by the code but no page uses it.)
DIRECT_RULE = {"rule": "direct", "markup": 1.15, "cleaning": 395, "under": 225}
STAY_ADDONS = {"chefPlate": 215, "chefKidPlate": 65, "chefMin": 6, "chefMax": 16, "grocery": 250}
OFFERS = {
  "ff":     {"kind": "ff", "start": "2027-01-01", "end": "2027-03-16", "title": "Family Ice Fish & Feast Winter Getaway",
             "names": {"core": "Ice Fish & Feast Signature", "ai": "Ice Fish & Feast All-Inclusive"}},
  "winter": dict({"kind": "winter", "start": "2027-01-01", "end": "2027-03-16", "title": "Winter lodging at Nick Lake Lodge",
             "names": {"lodge": "Lodging"}, "minNights": 2, "iceFishing": 400}, **DIRECT_RULE, **STAY_ADDONS),
  "summer": dict({"kind": "summer", "start": "2027-04-27", "end": "2027-09-15", "title": "Family Fish & Feast Summer Getaway",
             "names": {"lodge": "Lodging only", "core": "Fish & Feast Signature", "ai": "Fish & Feast All-Inclusive"},
             "freeNight": True,
             "minNights": 4, "aiMin": 3, "sigAdd": 1995, "aiAdd3": 8795, "aiNight": 1700, "golf": 85}, **DIRECT_RULE, **STAY_ADDONS),
}

def render(rows, data, offer):
    return (tpl.replace("<!--WEEKEND_CARDS-->", "\n".join(rows))
               .replace("/*WEEKEND_DATA*/", json.dumps(data, separators=(",", ":")))
               .replace("/*CONFIG*/", json.dumps(CONFIG, separators=(",", ":")))
               .replace("/*OFFER*/", json.dumps(OFFERS[offer], separators=(",", ":"))))
OFFER_TAGS = ["o-ff", "o-winter", "o-summer", "o-stay"]
def variant(text, keep, season="winter", offer="ff"):
    drop = "weekends" if keep == "main" else "main"
    text = re.sub(r"[ \t]*<!--@%s-->.*?<!--@/%s-->\n?" % (drop, drop), "", text, flags=re.S)
    text = re.sub(r"[ \t]*/\*@%s\*/.*?/\*@/%s\*/\n?" % (drop, drop), "", text, flags=re.S)
    text = re.sub(r"[ \t]*<!--@/?%s-->\n?" % keep, "", text)
    text = re.sub(r"[ \t]*/\*@/?%s\*/\n?" % keep, "", text)
    # Season blocks on the landing page: <!--@winter--> ... <!--@/winter--> is
    # Ice Fish & Feast only, <!--@summer--> ... <!--@/summer--> the summer page only.
    other = "summer" if season == "winter" else "winter"
    text = re.sub(r"[ \t]*<!--@%s-->.*?<!--@/%s-->\n?" % (other, other), "", text, flags=re.S)
    text = re.sub(r"[ \t]*<!--@/?%s-->\n?" % season, "", text)
    # Offer blocks on the pick-your-dates pages: <!--@o-ff-->, <!--@o-winter-->,
    # <!--@o-summer-->, and <!--@o-stay--> for both lodging pages.
    on = {"o-" + offer} | ({"o-stay"} if offer != "ff" else set())
    for tag in OFFER_TAGS:
        if tag in on: text = re.sub(r"[ \t]*<!--@/?%s-->\n?" % tag, "", text)
        else: text = re.sub(r"[ \t]*<!--@%s-->.*?<!--@/%s-->\n?" % (tag, tag), "", text, flags=re.S)
    assert "<!--@" not in text and "/*@" not in text
    return text
rows, data = build(WEEKENDS)
out = render(rows, data, "ff")
WK_OUT = OUT.replace(".html", "-weekends.html")
SECTIONS = os.path.dirname(OUT)
SUMMER_OUT = os.path.join(SECTIONS, "summer-getaway.html")
open(OUT, "w", encoding="utf-8", newline="").write(variant(out, "main"))
open(WK_OUT, "w", encoding="utf-8", newline="").write(variant(out, "weekends"))
# The lodging pages: /book/winter (lodging only, the Ice Fish & Feast weekends at
# the live nightly rate) and /book/summer (lodging only, Fish & Feast Signature and
# Fish & Feast All-Inclusive on Tuesday to Monday weeks).
w_rows, w_data = build(WEEKENDS, live=True)
s_rows, s_data = build(SUMMER, live=True)
if not os.environ.get("FF_OUT"):
    # The summer landing page carries the summer weeks and offer so it can show live "Starting from" prices.
    open(SUMMER_OUT, "w", encoding="utf-8", newline="").write(variant(render(s_rows, s_data, "summer"), "main", "summer", "summer"))
    open(os.path.join(SECTIONS, "book-winter.html"), "w", encoding="utf-8", newline="").write(variant(render(w_rows, w_data, "winter"), "weekends", "winter", "winter"))
    open(os.path.join(SECTIONS, "book-summer.html"), "w", encoding="utf-8", newline="").write(variant(render(s_rows, s_data, "summer"), "weekends", "summer", "summer"))

# The site-wide banner (web/components/FishFeastBanner.jsx) counts the open
# weekends from this same table, against the live calendar.
if not os.environ.get("FF_OUT"):
    lite = [{"key": d["key"], "sold": d["sold"], "options": [[o["in"], o["out"]] for o in d["options"]]} for d in data]
    lite_path = os.path.join(HERE, "..", "..", "web", "lib", "fish-feast-weekends.json")
    open(lite_path, "w", encoding="utf-8", newline="").write(
        "[\n" + ",\n".join("  " + json.dumps(w, separators=(",", ":")) for w in lite) + "\n]\n")
    # The booking service prices a Ice Fish & Feast checkout from this same table
    # (apis/booking/fish-feast.js reads it). Generated, so the page and the
    # charge can never disagree.
    api_path = os.path.join(HERE, "..", "..", "apis", "booking", "fish-feast-data.js")
    api_cfg = {k: CONFIG[k] for k in ("regularPrice", "platesIncluded", "adultPlate", "kidPlate", "extraNight", "utv")}
    api_wk = [{"key": d["key"], "label": d["label"], "dates": d["dates"], "price": d["price"], "sold": d["sold"],
               "options": [[o["in"], o["out"], o["nights"]] for o in d["options"]]} for d in data]
    open(api_path, "w", encoding="utf-8", newline="").write(
        "// GENERATED by tools/fish-and-feast/gen.py. Do not edit by hand: change the\n"
        "// weekend table or CONFIG there and run it again.\n"
        "export const FISH_FEAST_CONFIG = Object.freeze(" + json.dumps(api_cfg) + ");\n\n"
        "export const FISH_FEAST_WEEKENDS = Object.freeze([\n"
        + ",\n".join("  " + json.dumps(w, separators=(",", ":")) for w in api_wk) + "\n]);\n")
    # The lodging pages are priced by apis/booking/stay.js from this file.
    def api_weeks(d_list):
        return [{"key": d["key"], "label": d["label"], "dates": d["dates"],
                 "options": [[o["in"], o["out"], o["nights"]] + ([True] if o.get("ai") else []) for o in d["options"]]} for d in d_list]
    def api_offer(name, d_list):
        cfg = {k: v for k, v in OFFERS[name].items() if k not in ("kind", "start", "end", "title", "names")}
        return ("  " + json.dumps(name) + ": Object.freeze({\n    ..." + json.dumps(cfg) + ",\n    weeks: Object.freeze([\n"
                + ",\n".join("      " + json.dumps(w, separators=(",", ":")) for w in api_weeks(d_list)) + "\n    ]),\n  })")
    stay_path = os.path.join(HERE, "..", "..", "apis", "booking", "stay-data.js")
    open(stay_path, "w", encoding="utf-8", newline="").write(
        "// GENERATED by tools/fish-and-feast/gen.py. Do not edit by hand: change the\n"
        "// week tables or OFFERS there and run it again.\n"
        "export const STAY_PLATES = Object.freeze(" + json.dumps({k: CONFIG[k] for k in ("platesIncluded", "adultPlate", "kidPlate")}) + ");\n\n"
        "export const STAY_OFFERS = Object.freeze({\n" + ",\n".join([api_offer("winter", w_data), api_offer("summer", s_data)]) + ",\n});\n")
print("weekends", len(rows), "winter lodging", len(w_rows), "summer weeks", len(s_rows), "bytes", len(out))

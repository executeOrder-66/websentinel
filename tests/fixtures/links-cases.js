// The link cases of Lesson 11.2.1 ("Link and Navigation Tests"), adapted
// (decision 0018 §4, step 1). Shared by links-page.html, which builds one
// group from its address (?group=<id>), and tests/links-page.test.js, which
// runs the real scanner and rules over the same definitions. Change them
// here and both follow.
//
// The case ids are the lesson's, so a row of docs/test-cases.md can be
// cited as "11.2.1 n05". Seven cases are added here (`added: true`): n12 to
// n14 and m3, since the lesson's opener cases are all same-origin, where
// our opener rule never fires; and c1 to c3, a name before a link's site
// (decision 0031). The lesson says such a link "cannot be a test page",
// since its guard refuses any user name before a host (Lesson 11.2.1 §4);
// ours allows one on a reserved host (decision 0018 §3).
//
// A group's `base` is the <base> element the page adds before its links
// ({ href } or { target }). `findings` is the popup's prediction, each
// finding's type, severity and count, and `score` its risk score.
//
// A case's `attrs` and `text` build an <a> (`tag: "button"` for the one
// case that isn't a link). `record` is what scanLinks() should hold for it.
// Its defaults: no query or fragment, no name before the site
// (`credentials`), `target` null, `rel` [], and the
// signal explicit-port, which every address with this lab's port trips
// (Lesson 11.1.1 §3). `click`, where given, predicts what the browser does:
// whether a new tab opens, and the line the landing page writes. Those
// predictions follow the lesson's Chromium 141 measurements and the HTML
// rules MDN gives. Brave's check on 2026-11-14 clicked 13 of them, n13, n14
// and m3 among them (which no measurement backed before), and every one
// held (docs/test-cases.md).
//
// Every address is this machine or a reserved name (decision 0018 §2), and
// every link lands on links-landing.html or a route of tests/serve.js.

// The popup's names for the findings these groups predict
// (popup/presentation.js; tests/links-page.test.js checks they agree).
const LINK_FINDING_LABELS = {
  "suspicious-url-structure": "Unusual link address",
  "new-tab-opener-access": "Link lets the new tab redirect this page"
};

const LINK_GROUPS = (() => {
  const LANDING = "http://localhost:8000/links-landing.html";
  const OTHER = "http://elsewhere.localhost:8001/links-landing.html";
  const PAGE = "http://localhost:8000/links-page.html";

  // The landing page's line: opener, the sender's relation, window name.
  const arrival = (opener, referrer, windowName = "") => ({ opener, referrer, windowName, type: "navigate", redirectCount: 0 });
  const sameTab = (referrer = "same-origin") => ({ newTab: false, arrival: arrival(false, referrer) });
  const newTab = (opener, referrer = "same-origin", windowName = "") => ({ newTab: true, arrival: arrival(opener, referrer, windowName) });

  return [
    {
      id: "internal",
      title: "Internal links (Lesson 11.2.1 §2)",
      note: "Fifteen links written in different ways. Each label says how the address is written, not where it goes.",
      base: null,
      findings: [],
      score: 0,
      cases: [
        { id: "i01", attrs: { href: "links-landing.html" }, text: "relative", record: { category: "same-origin", href: LANDING } },
        { id: "i02", attrs: { href: "./links-landing.html" }, text: "relative with a dot", record: { category: "same-origin", href: LANDING } },
        { id: "i03", attrs: { href: "/links-landing.html" }, text: "root-relative", record: { category: "same-origin", href: LANDING } },
        { id: "i04", attrs: { href: "sub/../links-landing.html" }, text: "relative with dot segments", record: { category: "same-origin", href: LANDING } },
        {
          id: "i05",
          attrs: { href: "links-landing.html?ref=QLAB#FLAB" },
          text: "relative with query and fragment",
          record: { category: "same-origin", href: LANDING, query: true, hash: true }
        },
        // The page's own address carries ?group=internal, so these three keep
        // a query the lesson's page didn't have.
        { id: "i06", attrs: { href: "#section" }, text: "fragment only", record: { category: "same-origin", href: PAGE, query: true, hash: true } },
        { id: "i07", attrs: { href: "" }, text: "empty address", record: { category: "same-origin", href: PAGE, query: true } },
        { id: "i08", attrs: { href: "?mode=1" }, text: "query only", record: { category: "same-origin", href: PAGE, query: true } },
        { id: "i09", attrs: { href: "//localhost:8000/links-landing.html" }, text: "protocol-relative", record: { category: "same-origin", href: LANDING } },
        { id: "i10", attrs: { href: LANDING }, text: "absolute", record: { category: "same-origin", href: LANDING } },
        { id: "i11", attrs: { href: "HTTP://LOCALHOST:8000/links-landing.html" }, text: "absolute, upper case", record: { category: "same-origin", href: LANDING } },
        {
          id: "i12",
          attrs: { href: "links-landing.html", target: "_self" },
          text: "relative, target _self",
          record: { category: "same-origin", href: LANDING, target: "_self" }
        },
        { id: "i13", attrs: { name: "anchor-only" }, text: "anchor with no href", record: { category: "invalid", href: null, signals: [] } },
        { id: "i14", attrs: { href: "links-landing.html" }, text: "", record: { category: "same-origin", href: LANDING } },
        // The lesson's scanner kept 100 characters of a label; ours keeps it
        // whole.
        {
          id: "i15",
          attrs: { href: "links-landing.html" },
          text: "This label is deliberately much longer than the hundred characters the scanner keeps, so the cut shows at the end of it.",
          record: { category: "same-origin", href: LANDING }
        }
      ]
    },
    {
      id: "base-href",
      title: "Internal-looking links under a base element (Lesson 11.2.1 §2)",
      note: "The page adds <base href=\"http://elsewhere.localhost:8001/\"> before these links, which moves the starting point of every relative address to another origin.",
      base: { href: "http://elsewhere.localhost:8001/" },
      findings: [],
      score: 0,
      cases: [
        { id: "b1", attrs: { href: "links-landing.html" }, text: "relative", record: { category: "cross-origin", href: OTHER }, click: sameTab("cross-origin") },
        { id: "b2", attrs: { href: "/links-landing.html" }, text: "root-relative", record: { category: "cross-origin", href: OTHER } },
        {
          id: "b3",
          attrs: { href: "#section" },
          text: "fragment only",
          record: { category: "cross-origin", href: "http://elsewhere.localhost:8001/", hash: true }
        },
        {
          id: "b4",
          attrs: { href: LANDING },
          text: "absolute, this page's own origin",
          record: { category: "same-origin", href: LANDING },
          click: sameTab()
        }
      ]
    },
    {
      id: "external",
      title: "External links (Lesson 11.2.1 §3)",
      note: "Nine links to other origins. Each label says what differs from this page.",
      base: null,
      findings: [{ type: "suspicious-url-structure", severity: "medium", count: 1 }],
      score: 25,
      cases: [
        { id: "e01", attrs: { href: OTHER }, text: "other host name and other port", record: { category: "cross-origin", href: OTHER }, click: sameTab("cross-origin") },
        // The lab's own numeric name and port: two signals, so a finding
        // (decision 0018 §2 kept 127.0.0.1 for exactly that signal).
        {
          id: "e02",
          attrs: { href: "http://127.0.0.1:8000/links-landing.html" },
          text: "same port, other host name",
          record: { category: "cross-origin", href: "http://127.0.0.1:8000/links-landing.html", signals: ["ip-address-hostname", "explicit-port"] },
          click: sameTab("cross-origin")
        },
        {
          id: "e03",
          attrs: { href: "http://localhost:8001/links-landing.html" },
          text: "same host name, other port",
          record: { category: "cross-origin", href: "http://localhost:8001/links-landing.html" },
          click: sameTab("cross-origin")
        },
        {
          id: "e04",
          attrs: { href: "https://localhost:8000/links-landing.html" },
          text: "same host name and port, other scheme",
          record: { category: "cross-origin", href: "https://localhost:8000/links-landing.html" }
        },
        { id: "e05", attrs: { href: "http://nowhere.invalid/" }, text: "reserved name that cannot be registered", record: { category: "cross-origin", href: "http://nowhere.invalid/", signals: [] } },
        { id: "e06", attrs: { href: "http://partner.test/offer" }, text: "reserved test name, no port", record: { category: "cross-origin", href: "http://partner.test/offer", signals: [] } },
        {
          id: "e07",
          attrs: { href: "http://elsewhere.localhost:8001/links-landing.html?token=QLAB#FLAB" },
          text: "other origin, with query and fragment",
          record: { category: "cross-origin", href: OTHER, query: true, hash: true }
        },
        // The label names this page's own origin; the address is another.
        // The mismatch rule reads only names under a real top-level domain,
        // and localhost isn't one, so nothing compares them.
        {
          id: "e08",
          attrs: { href: OTHER },
          text: "http://localhost:8000/links-landing.html",
          record: { category: "cross-origin", href: OTHER },
          click: sameTab("cross-origin")
        },
        {
          id: "e09",
          attrs: { href: "mailto:contact@partner.test" },
          text: "mail link",
          record: { category: "special-scheme", href: "mailto:contact@partner.test", signals: ["special-url-scheme"] }
        }
      ]
    },
    {
      id: "new-tab",
      title: "New-tab links (Lesson 11.2.1 §4)",
      note: "Thirteen links and one button that ask for a place to open in. n12 to n14 are added here: they go to another origin, where the opener rule applies.",
      base: null,
      findings: [{ type: "new-tab-opener-access", severity: "low", count: 3 }],
      score: 10,
      cases: [
        { id: "n01", attrs: { href: "links-landing.html", target: "_blank" }, text: "target _blank", record: { category: "same-origin", href: LANDING, target: "_blank" }, click: newTab(false) },
        {
          id: "n02",
          attrs: { href: "links-landing.html", target: "_blank", rel: "noopener" },
          text: "target _blank, rel noopener",
          record: { category: "same-origin", href: LANDING, target: "_blank", rel: ["noopener"] },
          click: newTab(false)
        },
        // Same-origin, so the opener rule doesn't fire: this page's origin
        // can already reach the new one.
        {
          id: "n03",
          attrs: { href: "links-landing.html", target: "_blank", rel: "opener" },
          text: "target _blank, rel opener",
          record: { category: "same-origin", href: LANDING, target: "_blank", rel: ["opener"] },
          click: newTab(true)
        },
        {
          id: "n04",
          attrs: { href: "links-landing.html", target: "_blank", rel: "noreferrer" },
          text: "target _blank, rel noreferrer",
          record: { category: "same-origin", href: LANDING, target: "_blank", rel: ["noreferrer"] },
          click: newTab(false, "none")
        },
        {
          id: "n05",
          attrs: { href: "links-landing.html", target: "lab-window" },
          text: "named target",
          record: { category: "same-origin", href: LANDING, target: "lab-window" },
          click: newTab(true, "same-origin", "lab-window")
        },
        { id: "n06", attrs: { href: "links-landing.html", target: "_self" }, text: "target _self", record: { category: "same-origin", href: LANDING, target: "_self" }, click: sameTab() },
        { id: "n07", attrs: { href: "links-landing.html", target: "_top" }, text: "target _top", record: { category: "same-origin", href: LANDING, target: "_top" }, click: sameTab() },
        {
          id: "n08",
          attrs: { href: "links-landing.html", target: "_BLANK" },
          text: "target _BLANK, upper case",
          record: { category: "same-origin", href: LANDING, target: "_BLANK" },
          click: newTab(false)
        },
        {
          id: "n09",
          attrs: { href: OTHER, target: "_blank" },
          text: "other origin, target _blank",
          record: { category: "cross-origin", href: OTHER, target: "_blank" },
          click: newTab(false, "cross-origin")
        },
        { id: "n10", attrs: { href: "links-landing.html" }, text: "no target", record: { category: "same-origin", href: LANDING }, click: sameTab() },
        // Not a link: scanLinks() reads <a> elements only, so no record.
        { id: "n11", tag: "button", attrs: { type: "button" }, text: "window.open, not a link", opens: "links-landing.html", record: null, click: newTab(true) },
        {
          id: "n12",
          added: true,
          attrs: { href: OTHER, target: "_blank", rel: "opener" },
          text: "other origin, target _blank, rel opener",
          record: { category: "cross-origin", href: OTHER, target: "_blank", rel: ["opener"] },
          click: newTab(true, "cross-origin")
        },
        // The rule matches only the exact "_blank" keyword.
        {
          id: "n13",
          added: true,
          attrs: { href: OTHER, target: "_BLANK", rel: "opener" },
          text: "other origin, target _BLANK, rel opener",
          record: { category: "cross-origin", href: OTHER, target: "_BLANK", rel: ["opener"] },
          click: newTab(true, "cross-origin")
        },
        // A named target keeps the opener with no rel at all (the lesson's
        // n05, measured same-origin).
        {
          id: "n14",
          added: true,
          attrs: { href: OTHER, target: "other-window" },
          text: "other origin, named target",
          record: { category: "cross-origin", href: OTHER, target: "other-window" },
          click: newTab(true, "cross-origin", "other-window")
        }
      ]
    },
    {
      id: "base-target",
      title: "New-tab links set by a base element (Lesson 11.2.1 §4)",
      note: "The page adds <base target=\"_blank\"> before these links, which gives every link without its own target a new tab. m3 is added here.",
      base: { target: "_blank" },
      findings: [{ type: "new-tab-opener-access", severity: "low", count: 1 }],
      score: 10,
      cases: [
        { id: "m1", attrs: { href: "links-landing.html" }, text: "no target attribute", record: { category: "same-origin", href: LANDING, effectiveTarget: "_blank" }, click: newTab(false) },
        { id: "m2", attrs: { href: "links-landing.html", target: "_self" }, text: "target _self", record: { category: "same-origin", href: LANDING, target: "_self" }, click: sameTab() },
        // The record holds the link's own target, none, so the opener rule
        // can't see the base's.
        {
          id: "m3",
          added: true,
          attrs: { href: OTHER, rel: "opener" },
          text: "other origin, no target attribute, rel opener",
          record: { category: "cross-origin", href: OTHER, rel: ["opener"], effectiveTarget: "_blank" },
          click: newTab(true, "cross-origin")
        }
      ]
    },
    {
      id: "credentials",
      title: "A name before a link's site (added, decision 0031)",
      note: "Three links whose address puts a user name, or a name and a password, before the site, ending in \"@\". The link goes to the site after the \"@\". The label says how the address is written; the name isn't shown.",
      base: null,
      findings: [{ type: "suspicious-url-structure", severity: "medium", count: 3 }],
      score: 25,
      cases: [
        {
          id: "c1",
          added: true,
          attrs: { href: "http://bank.example@elsewhere.localhost:8001/links-landing.html" },
          text: "a name before another site's address",
          record: { category: "cross-origin", href: OTHER, credentials: true },
          click: sameTab("cross-origin")
        },
        {
          id: "c2",
          added: true,
          attrs: { href: "http://bank.example:PLAB@elsewhere.localhost:8001/links-landing.html" },
          text: "a name and a password before another site's address",
          record: { category: "cross-origin", href: OTHER, credentials: true },
          click: sameTab("cross-origin")
        },
        {
          id: "c3",
          added: true,
          attrs: { href: "http://visitor@localhost:8000/links-landing.html" },
          text: "a name before this same site's address",
          record: { category: "same-origin", href: LANDING, credentials: true },
          click: sameTab()
        }
      ]
    },
    {
      id: "short",
      title: "Shortened address simulation (Lesson 11.2.1 §5)",
      note: "Five short-looking addresses served by tests/serve.js's fixed route table. Four are on go.localhost, one on this page's own host. No real shortening service is involved.",
      base: null,
      findings: [],
      score: 0,
      cases: [
        {
          id: "s1",
          attrs: { href: "http://go.localhost:8000/s/a1" },
          text: "short link A",
          record: { category: "cross-origin", href: "http://go.localhost:8000/s/a1" },
          click: { ...sameTab("cross-origin"), via: "one redirect, to elsewhere.localhost:8001" }
        },
        {
          id: "s2",
          attrs: { href: "http://go.localhost:8000/s/a2" },
          text: "short link B",
          record: { category: "cross-origin", href: "http://go.localhost:8000/s/a2" },
          click: { ...sameTab("same-origin"), via: "one redirect, back to this page's origin" }
        },
        {
          id: "s3",
          attrs: { href: "http://go.localhost:8000/s/a3" },
          text: "short link C",
          record: { category: "cross-origin", href: "http://go.localhost:8000/s/a3" },
          click: { ...sameTab("cross-origin"), via: "two redirects, the second on go.localhost, to elsewhere.localhost:8001" }
        },
        {
          id: "s4",
          attrs: { href: "http://go.localhost:8000/s/a5" },
          text: "short link D",
          record: { category: "cross-origin", href: "http://go.localhost:8000/s/a5" },
          click: { ...sameTab("cross-origin"), via: "no redirect: the landing page is served on go.localhost" }
        },
        {
          id: "s5",
          attrs: { href: "http://localhost:8000/s/a1" },
          text: "short link E",
          record: { category: "same-origin", href: "http://localhost:8000/s/a1" },
          click: { ...sameTab("cross-origin"), via: "one redirect, to elsewhere.localhost:8001" }
        }
      ]
    }
  ];
})();

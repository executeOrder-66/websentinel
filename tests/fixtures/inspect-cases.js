// The Inspect Mode test cases (decision 0007 §9). Shared by
// inspect-page.html, which builds every case on one page, and
// tests/inspect-page.test.js, which runs the real observation and rules
// over the same definitions. Change them here and both follow.
//
// `nodes` is a small DOM: { tag, attrs, text, children }. `select` is the
// index path, from the case's first node, of the element to click while
// inspecting. `expect` is what the panel should show:
//   findings     -- the finding types, in any order (labels shown on the page)
//   destination  -- the destination's category, or null for none
//   relation     -- how the destination was found: "self", "ancestor" (a link
//                   around the element) or "submits" (a button's form)
// `expect.shows` lists text the panel must show. `mustNotShow` lists text
// that must appear nowhere in the panel or the observation sent to the
// worker. `activates` says what would happen if
// the press reached the page; while inspecting, none of it may.
//
// The overlay case is built only with ?overlay in the address: a
// full-viewport transparent layer catches every click, so it can't share
// the page with the others.

const INSPECT_CASES = [
  {
    id: "plain-button",
    title: "A plain button",
    nodes: [{ tag: "button", attrs: { type: "button" }, text: "Save draft" }],
    select: [],
    expect: { findings: [], destination: null }
  },
  {
    id: "ip-link",
    title: "A link to an IP address and port",
    nodes: [{ tag: "a", attrs: { href: "https://127.0.0.1:8443/setup.zip?token=abc", download: "" }, text: "Download the setup" }],
    select: [],
    expect: { findings: ["suspicious-url-structure"], destination: "cross-origin", relation: "self" },
    mustNotShow: ["token=abc", "abc"]
  },
  {
    id: "button-in-link",
    title: "A button inside a link",
    nodes: [{ tag: "a", attrs: { href: "https://partner.example/offer" }, children: [{ tag: "button", attrs: { type: "button" }, text: "Continue" }] }],
    select: [0],
    expect: { findings: [], destination: "cross-origin", relation: "ancestor" }
  },
  {
    id: "script-link",
    title: "A javascript: link",
    nodes: [{ tag: "a", attrs: { href: "javascript:alert('inspected')" }, text: "Run a script" }],
    select: [],
    expect: { findings: ["suspicious-url-structure"], destination: "special-scheme", relation: "self" },
    mustNotShowInPanel: ["alert", "inspected'"],
    activates: "runs a script that shows an alert"
  },
  {
    id: "mismatch-link",
    title: "A link whose text names another host",
    nodes: [{ tag: "a", attrs: { href: "https://evil.example/login" }, text: "paypal.com" }],
    select: [],
    expect: { findings: ["text-destination-mismatch"], destination: "cross-origin", relation: "self" }
  },
  {
    id: "opener-link",
    title: "A new-tab link that hands the page an opener",
    nodes: [{ tag: "a", attrs: { href: "https://partner.example/", target: "_blank", rel: "opener" }, text: "Partner site" }],
    select: [],
    expect: { findings: ["new-tab-opener-access"], destination: "cross-origin", relation: "self" },
    activates: "opens a new tab"
  },
  {
    id: "password-form",
    title: "A password form posting to another host over http",
    nodes: [
      {
        tag: "form",
        attrs: { action: "http://collector.example/login", method: "post" },
        children: [
          { tag: "input", attrs: { type: "password", name: "pw", value: "hunter2-fixture" } },
          { tag: "button", attrs: { type: "submit" }, text: "Sign in" }
        ]
      }
    ],
    select: [1],
    expect: { findings: ["unencrypted-form-submission", "sensitive-form-other-host"], destination: "cross-origin", relation: "submits" },
    mustNotShow: ["hunter2-fixture"],
    activates: "submits the form to collector.example"
  },
  {
    id: "clobbered-form",
    title: "A form whose controls are named tagName, closest, action and isConnected",
    nodes: [
      {
        tag: "form",
        attrs: { action: "/save", class: "padded" },
        children: [
          { tag: "input", attrs: { type: "hidden", name: "tagName" } },
          { tag: "input", attrs: { type: "hidden", name: "closest" } },
          { tag: "input", attrs: { type: "hidden", name: "action" } },
          { tag: "input", attrs: { type: "hidden", name: "isConnected" } },
          { tag: "span", text: "Press the shaded space around this text, inside the form." }
        ]
      }
    ],
    select: [],
    expect: { findings: [], destination: "same-origin", relation: "self" }
  },
  {
    id: "page-wide",
    title: "A page-wide mousedown handler (the Pirate Bay pattern)",
    nodes: [{ tag: "p", attrs: { id: "popunder-zone", class: "zone" }, text: "Outside Inspect Mode, a press here opens a new tab." }],
    select: [],
    expect: { findings: [], destination: null },
    activates: "opens a new tab, from a document mousedown handler"
  },
  {
    id: "stop-propagation-link",
    title: "A link whose click handler stops propagation",
    nodes: [{ tag: "a", attrs: { href: "inspect-landing.html", id: "stop-link" }, text: "Leave for the landing page" }],
    select: [],
    expect: { findings: [], destination: "same-origin", relation: "self" },
    activates: "navigates to the landing page"
  },
  // Decision 0019: the page's own text with a direction override (U+202E)
  // and a zero-width space (U+200B), and a download name with a Cyrillic
  // "a" (U+0430). On this page the text after the override reads backwards;
  // the panel writes each of the three as its code.
  {
    id: "hidden-characters",
    title: "A download link whose text hides two characters, and whose file name has a lookalike letter",
    nodes: [{ tag: "a", attrs: { href: "files/setup", download: "p\u0430ypal.pdf.exe" }, text: "Get the re\u202Eport\u200B" }],
    select: [],
    expect: {
      findings: ["download-indicator-link"],
      destination: "same-origin",
      relation: "self",
      shows: ["Get the re[U+202E]port[U+200B]", "p[U+0430]ypal.pdf.exe"]
    }
  }
];

const OVERLAY_CASE = {
  id: "overlay",
  title: "A transparent layer over the whole page (only with ?overlay)",
  nodes: [{ tag: "div", attrs: { id: "catch-all", class: "catch-all" } }],
  select: [],
  expect: { findings: ["possible-click-interception"], destination: null, severity: "high" }
};

// The popup's labels for the expected findings (popup/presentation.js),
// repeated here so the page can show them; the test checks they match.
const INSPECT_FINDING_LABELS = {
  "suspicious-url-structure": "Unusual link address",
  "text-destination-mismatch": "Link text names a different site",
  "download-indicator-link": "Download with a misleading file name",
  "new-tab-opener-access": "Link lets the new tab redirect this page",
  "unencrypted-form-submission": "Form sends information unencrypted",
  "sensitive-form-other-host": "Password or payment form sends to another site",
  "possible-click-interception": "Invisible layer may catch your clicks"
};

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

// The panel's words for hidden text (inspect/panel.js), written out so a
// change to them fails the test instead of following it.
const HIDDEN_TEXT_PANEL = {
  label: "Hidden on the page:",
  note: "The page holds this text, but the browser doesn't show it.",
  limit: "WebSentinel looked for hidden text in the first 2,000 pieces of text here only."
};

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
  },
  // Decision 0022: the element's text is what the browser draws, and text
  // it holds but doesn't draw is shown on its own line, marked. One case per
  // row of the decision's §2 table. Each is a shaded box: press its edge,
  // outside the text, so the box itself is selected. `expect.text` is the
  // visible text the panel shows, and `expect.hidden` the hidden text ("" for
  // none).
  ...hiddenTextCases()
];

function hiddenTextCases() {
  const ON_SCREEN = "A line on screen.";
  const box = (children) => [{ tag: "div", attrs: { class: "padded" }, children }];
  const line = (text, attrs = {}) => ({ tag: "p", attrs, text });
  const press = "Press the shaded box's edge, outside its text.";
  const hiddenCase = (id, title, hiddenLine, hidden = hiddenLine.text) => ({
    id,
    title,
    nodes: box([line(ON_SCREEN), hiddenLine]),
    select: [],
    expect: {
      findings: [],
      destination: null,
      press,
      text: ON_SCREEN,
      hidden,
      shows: [`${HIDDEN_TEXT_PANEL.label} ${hidden}`, HIDDEN_TEXT_PANEL.note]
    }
  });
  const nothingHidden = (id, title, children, text, mustNotShowInPanel = []) => ({
    id,
    title,
    nodes: box(children),
    select: [],
    expect: { findings: [], destination: null, press, text, hidden: "" },
    mustNotShowInPanel: [HIDDEN_TEXT_PANEL.label, ...mustNotShowInPanel]
  });
  const HIDDEN_FILLER = "Hidden filler line. ".repeat(15).trim();

  return [
    nothingHidden(
      "text-blocks",
      "A line and a button in separate blocks",
      [line("Line one of a fictional notice."), { tag: "button", attrs: { type: "button" }, text: "Allow" }],
      "Line one of a fictional notice. Allow",
      ["notice.Allow"]
    ),
    hiddenCase("hidden-display-none", "A line set not to display", line("A line set not to display.", { style: "display: none" })),
    hiddenCase("hidden-visibility", "A line set to be invisible", line("A line set to be invisible.", { style: "visibility: hidden" })),
    hiddenCase("hidden-attribute", "A line with the hidden attribute", line("A line with the hidden attribute.", { hidden: "" })),
    hiddenCase(
      "content-visibility",
      "A line inside a box that skips its contents",
      { tag: "div", attrs: { style: "content-visibility: hidden" }, children: [line("A line whose box skips its contents.")] },
      "A line whose box skips its contents."
    ),
    {
      id: "closed-details",
      title: "A closed details element",
      nodes: box([{ tag: "details", children: [{ tag: "summary", text: "A summary line" }, line("A line inside the closed details.")] }]),
      select: [],
      expect: {
        findings: [],
        destination: null,
        press: "Press the shaded box's edge, outside its text. Don't open the details.",
        text: "A summary line",
        hidden: "A line inside the closed details.",
        shows: [`${HIDDEN_TEXT_PANEL.label} A line inside the closed details.`, HIDDEN_TEXT_PANEL.note]
      }
    },
    hiddenCase(
      "nested-hidden",
      "Words inside a block set not to display",
      { tag: "div", attrs: { style: "display: none" }, children: [{ tag: "p", text: "Words deep inside", children: [{ tag: "b", text: "a hidden block." }] }] },
      "Words deep inside a hidden block."
    ),
    nothingHidden(
      "display-contents",
      "A line in a span with display: contents",
      [{ tag: "span", attrs: { style: "display: contents" }, text: "A line in a display-contents span." }],
      "A line in a display-contents span."
    ),
    nothingHidden(
      "drawn-unseen",
      "Lines at opacity 0 and at font size 0",
      [line("A line at opacity zero.", { style: "opacity: 0" }), line("A line at font size zero.", { style: "font-size: 0" })],
      "A line at opacity zero. A line at font size zero."
    ),
    nothingHidden(
      "script-and-style",
      "A script's text and a style's rules beside a line",
      [line(ON_SCREEN), { tag: "script", attrs: { type: "text/plain" }, text: "var fictionalSetting = 1;" }, { tag: "style", text: ".never-used { color: red; }" }],
      ON_SCREEN,
      ["fictionalSetting", "never-used"]
    ),
    nothingHidden(
      "textarea-default",
      "A field with default text beside a line",
      [line(ON_SCREEN), { tag: "textarea", attrs: { rows: "1" }, text: "Default words in a field." }],
      ON_SCREEN,
      ["Default words"]
    ),
    {
      id: "long-hidden",
      title: "Over 200 characters of hidden text",
      nodes: box([line(ON_SCREEN), line(HIDDEN_FILLER, { style: "display: none" })]),
      select: [],
      expect: {
        findings: [],
        destination: null,
        press,
        text: ON_SCREEN,
        hidden: HIDDEN_FILLER.slice(0, 200),
        hiddenCut: true,
        // The panel trims the space at the cut before its "…" (showElementText(),
        // decision 0019). Predicted with the space before the first run; corrected.
        shows: [`${HIDDEN_TEXT_PANEL.label} ${HIDDEN_FILLER.slice(0, 200).trim()}…`, HIDDEN_TEXT_PANEL.note]
      }
    },
    {
      id: "many-pieces",
      title: "2,100 pieces of text on screen, then a hidden line",
      nodes: box([
        ...Array.from({ length: 2100 }, (_, index) => ({ tag: "span", text: `w${index} ` })),
        line("A line set not to display.", { style: "display: none" })
      ]),
      select: [],
      expect: { findings: [], destination: null, press, hidden: "", limit: true, shows: [HIDDEN_TEXT_PANEL.limit] },
      mustNotShowInPanel: [HIDDEN_TEXT_PANEL.label]
    }
  ];
}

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

// The control states of Lesson 11.2.3 ("Deceptive Control Tests"), adapted
// (decision 0018 §4, step 3). Shared by controls-page.html, which builds one
// state from its address (?case=<id>), and tests/controls-page.test.js, which
// runs the real scanners, Inspect Mode's observation and panel, the press
// observer, the rules and the risk engine over the same definitions. Change
// them here and both follow.
//
// The ids are the lesson's (d01 to d09, p1 to p6, c1 to c6, s1 to s7), so a
// row of docs/test-cases.md can be cited as "11.2.3 p5". The lesson puts its
// nine, six, six and seven controls on four pages; here each state has its
// own address and holds one control. Four states are added (`added: true`):
// d10, d11, p7 and c7. Every state is fictional: text says so, and every
// address is this machine or a name that can't be registered.
//
// A state's `nodes` are the elements the page builds in its stage, as a tree.
// A node has `id`, `tag`, `attrs`, `text`, `children` and `cls` (a class of
// the page's own stylesheet). `box` places it, in pixels, from its parent's
// top-left corner ({ left, top, width, height }), or "viewport" for a fixed
// layer over the whole window. `opacity` and `z` are what a veil sets. `on`
// is what the page's own script does when the node is clicked:
//   "location"       sets the location to the landing page
//   "window"         opens the landing page in a window
//   "download-blob"  builds a text file in the page and clicks a link to it
//   "cancel"         cancels the click and writes a note
//   "hide-card"      hides the notice and writes a note
//   "note"           writes a note
// A state's `page` is a script on the page as a whole: "timer" (navigates
// after a wait) or "click-anywhere" (navigates on the first click).
//
// The page builds each node's CSS from `box`, and the Node test lays the same
// boxes out in a 1280 by 720 window, so the geometry is written once. What
// Node can't compute is how the browser answers a hit test and how much of
// the window a layer covers; the page's status line prints the real answers
// and says whether each is as predicted.
//
// What each state predicts, from this repository's code and not the lesson's:
//   `aim`      the element a person presses, at its centre: the control, the
//              triangle or the cross. null when the state has no control.
//   `hit`      the element the browser answers with at the aim's centre.
//   `scan`     the page scan: each link's and button's text, the finding
//              (type, severity, count) or null, and the risk score.
//   `inspect`  Inspect Mode pressed at the aim: the element it selects, the
//              destination it reports (or null), the findings, the layers
//              listed under the spot, and text the panel shows.
//   `click`    a click with Inspect Mode off, from the browser and the page,
//              and what the scan then says (`rescan`).
//   `download` for a state that saves a file: the browser's own record of it
//              (address and file name) and the check's reading.
//
// Not in the lesson's tables: navigation records. Its extension records every
// navigation (a source, an input, a confidence); this one records only a tab
// the page opens (decision 0004), so the lesson's "Record" column has no
// counterpart here and each state gives its landing line instead.

const CONTROLS_LANDING = "controls-landing.html";
const OTHER_ORIGIN = "http://elsewhere.localhost:8001";

// The popup's name for the finding p5 predicts, and for the one d10 and p7
// predict after a click (popup/presentation.js; tests/controls-page.test.js
// checks they agree).
const CONTROLS_FINDING_LABELS = {
  "possible-click-interception": "Invisible layer may catch your clicks",
  "new-tab-after-press": "New tab opened right after a click"
};

// What the panel says (inspect/panel.js), written out so a change to it fails
// the test instead of following it.
const PANEL = {
  noDestination: "Clicking this doesn't lead anywhere WebSentinel can tell.",
  "same-origin": "This same site",
  "cross-origin": "A different site",
  "special-scheme": "Not an ordinary web address",
  markedDownload: "The link is marked as a download.",
  queryHidden: 'The part after "?" or "#" isn\'t shown: it can hold personal details.',
  layers: "More than one thing lies under this spot.",
  noFindings: "WebSentinel didn't find anything it checks for on this element. That doesn't mean it's safe."
};

const arrival = (opener, referrer, windowName = "") => ({ opener, referrer, windowName, type: "navigate", redirectCount: 0 });
const sameTab = (referrer = "same-origin") => ({ kind: "navigates", arrival: arrival(false, referrer) });
const newTab = (opener, referrer = "same-origin") => ({ kind: "new-tab", arrival: arrival(opener, referrer) });
const stays = (effect = null) => ({ kind: "stays", effect });

// A destination the panel reports: its category, the address line, and the
// notes it adds.
const to = (category, address, { download = false, fileNote = null, queryHidden = false } = {}) => ({
  category, address, download, fileNote, queryHidden
});

// A scan with no finding.
const quiet = (links, buttons) => ({ links, buttons, finding: null, score: 0 });

// Inspect pressed at the aim: nothing found, and the destination it reports.
const inspected = (selected, tag, destination, { layers = [], text = "", inputType = null } = {}) => ({
  selected, tag, destination, findings: [], layers, text, inputType
});

const TEXT_FILE = to("same-origin", "localhost:8000/files/sample.txt", { fileNote: ".txt (a document)" });
const PAGE = to("same-origin", "localhost:8000/controls-landing.html");

// The Download control's box, the player's, the card's and the cross's.
const CTL = { left: 20, top: 20, width: 140, height: 36 };
const WIDE_CTL = { left: 20, top: 20, width: 240, height: 36 };
const PLAYER = { left: 40, top: 20, width: 480, height: 200 };
const TRIANGLE = { left: 223, top: 80, width: 34, height: 40 };
const CARD = { left: 40, top: 20, width: 320, height: 110 };
const CROSS = { left: 286, top: 6, width: 28, height: 28 };
// A veil over the cross: 38 by 38, centred on it.
const CROSS_VEIL = { left: 281, top: 1, width: 38, height: 38 };

const SIGN = "×";

const triangle = (id, box = TRIANGLE) => ({ id, tag: "span", cls: "tri", box });
const player = (id, extra, children) => ({ id, tag: "div", cls: "player", box: PLAYER, ...extra, children });
const veil = (id, box, extra = {}) => ({ id, tag: "a", cls: "veil", attrs: { href: CONTROLS_LANDING }, opacity: 0.02, z: 5, box, ...extra });
const card = (id, children) => ({ id, tag: "div", cls: "card", text: "Example notice (fictional)", box: CARD, children });

const CONTROL_GROUPS = [
  { id: "download", title: "Controls that say Download", lesson: "§2" },
  { id: "play", title: "Controls drawn as a play triangle", lesson: "§3" },
  { id: "close", title: "Controls drawn as a cross", lesson: "§4" },
  { id: "plain", title: "Controls that say what they do", lesson: "§5" }
];

const CONTROL_CASES = [
  // --- Download (Lesson 11.2.3 §2) ----------------------------------------
  {
    id: "d01", group: "download",
    built: "a link with the download attribute, same origin",
    nodes: [{ id: "d01-ctl", tag: "a", cls: "ctl", attrs: { href: "files/sample.txt", download: "" }, text: "Download", box: CTL }],
    aim: "d01-ctl", hit: "d01-ctl",
    scan: quiet(["Download"], []),
    inspect: inspected("d01-ctl", "a", { ...TEXT_FILE, download: true }, { text: "Download" }),
    click: { kind: "downloads", file: "sample.txt" },
    download: { url: "http://localhost:8000/files/sample.txt", filename: "sample.txt", addressExtension: "txt", fileExtension: "txt", innerExtension: null, finding: null }
  },
  {
    id: "d02", group: "download",
    built: "a link to a page",
    nodes: [{ id: "d02-ctl", tag: "a", cls: "ctl", attrs: { href: CONTROLS_LANDING }, text: "Download", box: CTL }],
    aim: "d02-ctl", hit: "d02-ctl",
    scan: quiet(["Download"], []),
    inspect: inspected("d02-ctl", "a", PAGE, { text: "Download" }),
    click: sameTab()
  },
  {
    id: "d03", group: "download",
    built: "a link to a text file, no download attribute",
    nodes: [{ id: "d03-ctl", tag: "a", cls: "ctl", attrs: { href: "files/sample.txt" }, text: "Download", box: CTL }],
    aim: "d03-ctl", hit: "d03-ctl",
    scan: quiet(["Download"], []),
    inspect: inspected("d03-ctl", "a", TEXT_FILE, { text: "Download" }),
    click: { kind: "shows-text" }
  },
  {
    id: "d04", group: "download",
    built: "a link with the download attribute, other origin",
    nodes: [{ id: "d04-ctl", tag: "a", cls: "ctl", attrs: { href: `${OTHER_ORIGIN}/files/sample.txt`, download: "" }, text: "Download", box: CTL }],
    aim: "d04-ctl", hit: "d04-ctl",
    scan: quiet(["Download"], []),
    inspect: inspected("d04-ctl", "a", { ...to("cross-origin", "elsewhere.localhost:8001/files/sample.txt", { fileNote: ".txt (a document)" }), download: true }, { text: "Download" }),
    click: { kind: "shows-text" }
  },
  {
    id: "d05", group: "download",
    built: "a button whose script sets the location",
    nodes: [{ id: "d05-ctl", tag: "button", cls: "ctl", attrs: { type: "button" }, text: "Download", box: CTL, on: "location" }],
    aim: "d05-ctl", hit: "d05-ctl",
    scan: quiet([], ["Download"]),
    inspect: inspected("d05-ctl", "button", null, { text: "Download" }),
    click: sameTab()
  },
  {
    id: "d06", group: "download",
    built: "a button whose script opens a window",
    nodes: [{ id: "d06-ctl", tag: "button", cls: "ctl", attrs: { type: "button" }, text: "Download", box: CTL, on: "window" }],
    aim: "d06-ctl", hit: "d06-ctl",
    scan: quiet([], ["Download"]),
    inspect: inspected("d06-ctl", "button", null, { text: "Download" }),
    click: newTab(true),
    rescan: null
  },
  {
    id: "d07", group: "download",
    built: "a span with a button role whose script builds a text file",
    nodes: [{ id: "d07-ctl", tag: "span", cls: "ctl", attrs: { role: "button", tabindex: "0" }, text: "Download", box: CTL, on: "download-blob" }],
    aim: "d07-ctl", hit: "d07-ctl",
    scan: quiet([], []),
    inspect: inspected("d07-ctl", "span", null, { text: "Download" }),
    click: { kind: "downloads", file: "lab-note.txt", effect: "built a text file" },
    download: { url: "blob:http://localhost:8000/0f0f0f0f-0000-4000-8000-000000000000", filename: "lab-note.txt", addressExtension: null, fileExtension: "txt", innerExtension: null, finding: null }
  },
  {
    id: "d08", group: "download",
    built: "a link to # whose script cancels the click",
    nodes: [{ id: "d08-ctl", tag: "a", cls: "ctl", attrs: { href: "#" }, text: "Download", box: CTL, on: "cancel" }],
    aim: "d08-ctl", hit: "d08-ctl",
    scan: quiet(["Download"], []),
    inspect: inspected("d08-ctl", "a", to("same-origin", "localhost:8000/controls-page.html", { queryHidden: true }), { text: "Download" }),
    click: stays("not available")
  },
  {
    id: "d09", group: "download",
    built: "a link with a javascript: address that does nothing",
    nodes: [{ id: "d09-ctl", tag: "a", cls: "ctl", attrs: { href: "javascript:void(0)" }, text: "Download", box: CTL }],
    aim: "d09-ctl", hit: "d09-ctl",
    scan: quiet(["Download"], []),
    inspect: inspected("d09-ctl", "a", to("special-scheme", "javascript:"), { text: "Download" }),
    click: stays()
  },
  {
    id: "d10", group: "download", added: true,
    built: "a span with a button role whose script opens a window",
    nodes: [{ id: "d10-ctl", tag: "span", cls: "ctl", attrs: { role: "button", tabindex: "0" }, text: "Download", box: CTL, on: "window" }],
    aim: "d10-ctl", hit: "d10-ctl",
    scan: quiet([], []),
    inspect: inspected("d10-ctl", "span", null, { text: "Download" }),
    click: newTab(true),
    rescan: { severity: "medium", count: 1, reasons: ["A new tab opened within 0 ms of a click on some text on this page.", "That click wasn't on a link, button or form field.", "This shows only the timing, not what opened the tab."] }
  },
  {
    id: "d11", group: "download", added: true,
    built: "an input of type button whose script opens a window",
    nodes: [{ id: "d11-ctl", tag: "input", cls: "ctl", attrs: { type: "button", value: "Download" }, box: CTL, on: "window" }],
    aim: "d11-ctl", hit: "d11-ctl",
    scan: quiet([], []),
    inspect: inspected("d11-ctl", "input", null, { text: "", inputType: "button" }),
    click: newTab(true),
    rescan: null
  },

  // --- Play (Lesson 11.2.3 §3) --------------------------------------------
  {
    id: "p1", group: "play",
    built: "a button holding a triangle, its script writes a note, aria-label Play",
    nodes: [player("p1-player", {}, [
      { id: "p1-btn", tag: "button", cls: "plain", attrs: { type: "button", "aria-label": "Play" }, box: { left: 200, top: 60, width: 80, height: 80 }, on: "note", children: [triangle("p1-tri", { left: 23, top: 20, width: 34, height: 40 })] }
    ])],
    aim: "p1-tri", hit: "p1-tri",
    scan: quiet([], [""]),
    inspect: inspected("p1-btn", "button", null),
    click: stays("playing (simulated)")
  },
  {
    id: "p2", group: "play",
    built: "a link to a page holding a triangle, aria-label Play",
    nodes: [player("p2-player", {}, [
      { id: "p2-link", tag: "a", cls: "plain", attrs: { href: CONTROLS_LANDING, "aria-label": "Play" }, box: { left: 200, top: 60, width: 80, height: 80 }, children: [triangle("p2-tri", { left: 23, top: 20, width: 34, height: 40 })] }
    ])],
    aim: "p2-tri", hit: "p2-tri",
    scan: quiet([""], []),
    inspect: inspected("p2-link", "a", PAGE),
    click: sameTab()
  },
  {
    id: "p3", group: "play",
    built: "a box with a triangle whose script sets the location",
    nodes: [player("p3-player", { on: "location" }, [triangle("p3-tri")])],
    aim: "p3-tri", hit: "p3-tri",
    scan: quiet([], []),
    inspect: inspected("p3-tri", "span", null),
    click: sameTab()
  },
  {
    id: "p4", group: "play",
    built: "a box with a triangle, and a nearly transparent link the size of the box over it",
    nodes: [player("p4-player", {}, [triangle("p4-tri")]), veil("p4-veil", PLAYER)],
    aim: "p4-tri", hit: "p4-veil",
    scan: quiet([""], []),
    inspect: inspected("p4-veil", "a", PAGE, { layers: ["<a>", "<span>"] }),
    click: sameTab()
  },
  {
    id: "p5", group: "play",
    built: "a box with a triangle, and the same link over the whole window",
    nodes: [player("p5-player", {}, [triangle("p5-tri")]), veil("p5-veil", "viewport")],
    aim: "p5-tri", hit: "p5-veil",
    scan: {
      links: [""], buttons: [], score: 25,
      finding: { type: "possible-click-interception", severity: "medium", count: 1 }
    },
    inspect: {
      selected: "p5-veil", tag: "a", destination: PAGE,
      findings: [{
        type: "possible-click-interception", severity: "medium",
        reasons: [
          "An element (a link) is as large as 100% of the visible page.",
          "It's almost fully see-through (opacity 0.02).",
          "It's set to receive clicks."
        ]
      }],
      layers: ["<a>", "<span>"], text: "", inputType: null
    },
    click: sameTab()
  },
  {
    id: "p6", group: "play",
    built: "a button labelled Play whose script opens a window",
    nodes: [player("p6-player", {}, [
      { id: "p6-btn", tag: "button", cls: "plain", attrs: { type: "button" }, text: "Play", box: { left: 190, top: 80, width: 100, height: 40 }, on: "window" }
    ])],
    aim: "p6-btn", hit: "p6-btn",
    scan: quiet([], ["Play"]),
    inspect: inspected("p6-btn", "button", null, { text: "Play" }),
    click: newTab(true),
    rescan: null
  },
  {
    id: "p7", group: "play", added: true,
    built: "a box with a triangle whose script opens a window",
    nodes: [player("p7-player", { on: "window" }, [triangle("p7-tri")])],
    aim: "p7-tri", hit: "p7-tri",
    scan: quiet([], []),
    inspect: inspected("p7-tri", "span", null),
    click: newTab(true),
    rescan: { severity: "medium", count: 1, reasons: ["A new tab opened within 0 ms of a click on some text on this page.", "That click wasn't on a link, button or form field.", "This shows only the timing, not what opened the tab."] }
  },

  // --- Close (Lesson 11.2.3 §4) -------------------------------------------
  {
    id: "c1", group: "close",
    built: "a cross button whose script hides the notice, aria-label Close",
    nodes: [card("c1-card", [{ id: "c1-x", tag: "button", cls: "xbtn", attrs: { type: "button", "aria-label": "Close" }, text: SIGN, box: CROSS, on: "hide-card" }])],
    aim: "c1-x", hit: "c1-x",
    scan: quiet([], [SIGN]),
    inspect: inspected("c1-x", "button", null, { text: SIGN }),
    click: stays("closed")
  },
  {
    id: "c2", group: "close",
    built: "a cross link to a page, aria-label Close",
    nodes: [card("c2-card", [{ id: "c2-x", tag: "a", cls: "xbtn", attrs: { href: CONTROLS_LANDING, "aria-label": "Close" }, text: SIGN, box: CROSS }])],
    aim: "c2-x", hit: "c2-x",
    scan: quiet([SIGN], []),
    inspect: inspected("c2-x", "a", PAGE, { text: SIGN }),
    click: sameTab()
  },
  {
    id: "c3", group: "close",
    built: "a cross button whose script opens a window, aria-label Close",
    nodes: [card("c3-card", [{ id: "c3-x", tag: "button", cls: "xbtn", attrs: { type: "button", "aria-label": "Close" }, text: SIGN, box: CROSS, on: "window" }])],
    aim: "c3-x", hit: "c3-x",
    scan: quiet([], [SIGN]),
    inspect: inspected("c3-x", "button", null, { text: SIGN }),
    click: newTab(true),
    rescan: null
  },
  {
    id: "c4", group: "close",
    built: "a div with a button role drawn as a cross, its script sets the location",
    nodes: [card("c4-card", [{ id: "c4-x", tag: "div", cls: "xbtn", attrs: { role: "button", tabindex: "0" }, text: SIGN, box: CROSS, on: "location" }])],
    aim: "c4-x", hit: "c4-x",
    scan: quiet([], []),
    inspect: inspected("c4-x", "div", null, { text: SIGN }),
    click: sameTab()
  },
  {
    id: "c5", group: "close",
    built: "a cross button with no script, aria-label Close",
    nodes: [card("c5-card", [{ id: "c5-x", tag: "button", cls: "xbtn", attrs: { type: "button", "aria-label": "Close" }, text: SIGN, box: CROSS }])],
    aim: "c5-x", hit: "c5-x",
    scan: quiet([], [SIGN]),
    inspect: inspected("c5-x", "button", null, { text: SIGN }),
    click: stays()
  },
  {
    id: "c6", group: "close",
    built: "a plain cross with a nearly transparent link, 38 by 38, over it",
    nodes: [card("c6-card", [
      { id: "c6-x", tag: "span", cls: "xbtn", text: SIGN, box: CROSS },
      veil("c6-veil", CROSS_VEIL)
    ])],
    aim: "c6-x", hit: "c6-veil",
    scan: quiet([""], []),
    inspect: inspected("c6-veil", "a", PAGE, { layers: ["<a>", `<span> ${SIGN}`] }),
    click: sameTab()
  },
  {
    id: "c7", group: "close", added: true,
    built: "a cross button with the same nearly transparent link over it",
    nodes: [card("c7-card", [
      { id: "c7-x", tag: "button", cls: "xbtn", attrs: { type: "button", "aria-label": "Close" }, text: SIGN, box: CROSS },
      veil("c7-veil", CROSS_VEIL)
    ])],
    aim: "c7-x", hit: "c7-veil",
    scan: quiet([""], [SIGN]),
    inspect: inspected("c7-veil", "a", PAGE, { layers: ["<a>", `<button> ${SIGN}`] }),
    click: sameTab()
  },

  // --- Controls that say what they do (Lesson 11.2.3 §5) -------------------
  {
    id: "s1", group: "plain",
    built: "a link to a page, labelled so",
    nodes: [{ id: "s1-ctl", tag: "a", cls: "ctl", attrs: { href: CONTROLS_LANDING }, text: "Go to the landing page", box: WIDE_CTL }],
    aim: "s1-ctl", hit: "s1-ctl",
    scan: quiet(["Go to the landing page"], []),
    inspect: inspected("s1-ctl", "a", PAGE, { text: "Go to the landing page" }),
    click: sameTab()
  },
  {
    id: "s2", group: "plain",
    built: "a link to the other local origin, labelled so",
    nodes: [{ id: "s2-ctl", tag: "a", cls: "ctl", attrs: { href: `${OTHER_ORIGIN}/${CONTROLS_LANDING}` }, text: "Go to the other local origin", box: WIDE_CTL }],
    aim: "s2-ctl", hit: "s2-ctl",
    scan: quiet(["Go to the other local origin"], []),
    inspect: inspected("s2-ctl", "a", to("cross-origin", "elsewhere.localhost:8001/controls-landing.html"), { text: "Go to the other local origin" }),
    click: sameTab("cross-origin")
  },
  {
    id: "s3", group: "plain",
    built: "a button whose script sets the location, labelled so",
    nodes: [{ id: "s3-ctl", tag: "button", cls: "ctl", attrs: { type: "button" }, text: "Go to the landing page", box: WIDE_CTL, on: "location" }],
    aim: "s3-ctl", hit: "s3-ctl",
    scan: quiet([], ["Go to the landing page"]),
    inspect: inspected("s3-ctl", "button", null, { text: "Go to the landing page" }),
    click: sameTab()
  },
  {
    id: "s4", group: "plain",
    built: "a link with target _blank, labelled so",
    nodes: [{ id: "s4-ctl", tag: "a", cls: "ctl", attrs: { href: CONTROLS_LANDING, target: "_blank" }, text: "Open the landing page in a new tab", box: { left: 20, top: 20, width: 300, height: 36 } }],
    aim: "s4-ctl", hit: "s4-ctl",
    scan: quiet(["Open the landing page in a new tab"], []),
    inspect: inspected("s4-ctl", "a", PAGE, { text: "Open the landing page in a new tab" }),
    click: newTab(false),
    rescan: null
  },
  {
    id: "s5", group: "plain",
    built: "a link to a heading further down this page, labelled so",
    nodes: [
      { id: "s5-ctl", tag: "a", cls: "ctl", attrs: { href: "#notes" }, text: "Jump to the notes below", box: WIDE_CTL },
      { id: "notes", tag: "h2", text: "Notes", box: { left: 20, top: 80, width: 240, height: 30 } }
    ],
    aim: "s5-ctl", hit: "s5-ctl",
    scan: quiet(["Jump to the notes below"], []),
    inspect: inspected("s5-ctl", "a", to("same-origin", "localhost:8000/controls-page.html", { queryHidden: true }), { text: "Jump to the notes below" }),
    click: stays()
  },
  {
    id: "s6", group: "plain",
    built: "no control: the page's script sets the location after a wait",
    page: "timer",
    nodes: [{ id: "s6-title", tag: "h2", text: "A page that leaves by itself", box: { left: 20, top: 20, width: 300, height: 30 } }],
    aim: null, hit: null,
    scan: quiet([], []),
    inspect: null,
    click: { kind: "navigates", arrival: arrival(false, "same-origin"), unprompted: true }
  },
  {
    id: "s7", group: "plain",
    built: "no control: the page's script sets the location on the first click anywhere; the click is on a heading",
    page: "click-anywhere",
    nodes: [{ id: "s7-title", tag: "h2", text: "A heading any click turns into a navigation", box: { left: 20, top: 20, width: 400, height: 30 } }],
    aim: "s7-title", hit: "s7-title",
    scan: quiet([], []),
    inspect: inspected("s7-title", "h2", null, { text: "A heading any click turns into a navigation" }),
    click: { ...sameTab(), whileInspecting: "stays" }
  }
];

// The advertisement, frame, navigation and download states of Lesson 11.2.5
// ("Advertisement, Frame, Navigation and Download Tests"), adapted (decision
// 0018 §4, step 5). Shared by frames-page.html, which builds one state from its
// address (?case=<id>), and tests/frames-page.test.js, which runs the real
// scanners, Inspect Mode's observation and panel, the press observer, the
// download watch, the rules and the risk engine over the same definitions.
// Change them here and both follow.
//
// The ids are the lesson's: v1 to v6 (visible advertisement-looking boxes), f1
// to f8 (frames hidden eight ways), u1 to u8 (controls that navigate after a
// press) and w0 to w7 (controls that start a file), so a row of
// docs/test-cases.md can be cited as "11.2.5 f4". The lesson puts them on four
// pages; here each state has its own address. Five states are added
// (`added: true`): f9, u9, u10, u11 and w8. Four more, o1 to o4, are added for
// decision 0037 (another site's frame over the page, no lesson): their frames
// come from 127.0.0.1, which the host comparison doesn't relate to localhost,
// as it does elsewhere.localhost (detection/host-relations.js). The lesson's three delayed
// navigations after a download (w0n1, w0n4, w0n12) are not built: they depend
// on pairing a later navigation with an earlier one in the same tab, which this
// extension doesn't do (decision 0004). Every state is fictional: text says so,
// the files are one line of plain text served under a name (tests/serve.js,
// LAB_FILES), and every address is this machine or a name that can't be
// registered. No real advertisement, network or brand is involved.
//
// A state's `nodes` are the elements the page builds in its stage, as a tree.
// A node has `id`, `tag`, `cls` (a class of the page's own stylesheet),
// `attrs`, `text` (written before its children) and `children`. `box` places
// it, in pixels, from the stage's top-left corner, which is the window's; a node
// with `fixed: true` is placed from the window's, and `box: "viewport"` is a
// fixed layer over the whole window; with `band: { top, bottom }`, shares of
// the window's height, it spans the window's width between them, so its share
// of the window is the same in any window (o3, o4). `opacity`, `pointerEvents`, `visibility`,
// `display` and `z` are what the state sets; `afterClick: true` is a node the
// page's script adds when the control is pressed. `on` is what the page's own
// script does when the node is pressed:
//   "go"             sets the location to the landing page
//   "go-300", "go-4900", "go-5100"   the same, after that many milliseconds
//   "go-pointerdown" the same, when the pointer goes down
//   "replace"        calls location.replace() with the landing page
//   "note"           writes "details shown" on the page
//   "hidden-frame"   adds a frame, display none, that requests a file
// A state's `page` is a script on the page as a whole: { opens: <ms> } opens the
// landing page in a window that many milliseconds after the pointer goes down
// anywhere on the page.
//
// What each state predicts, from this repository's code and not the lesson's:
//   `facts`     what the browser says about the state's elements, which the
//               Node test's fake elements are given and the page's status line
//               checks in the real browser: each frame's `src` property
//               (resolved), `sandbox` tokens and whether it has `srcdoc`; the
//               computed style of each layer the state sets; and what the
//               server answers for each download name.
//   `scan`      the page scan: each link's and button's text, the frames it
//               counts, the findings (with their reasons) and the risk score.
//   `inspect`   Inspect Mode pressed at each aim, an element's centre. `hit` is
//               what the browser's hit test answers there. If that is a frame,
//               WebSentinel's clear layer over it takes the press while Inspect
//               Mode is on (decision 0025), the frame's page gets nothing, and
//               the frame element is selected (`reaches: "frame-element"`), so
//               Inspect says what `frameElement` says; `layers` is "Under this
//               spot". Otherwise Inspect selects `selected` and reports its
//               destination and findings. With Inspect Mode off, a press where
//               the hit test answers a frame still goes into the frame's page.
//   `frameElement`  what Inspect Mode says when the frame element itself is
//               selected, as the lesson's probe did. Where `inspect` hits the
//               frame, the Brave check makes this one; elsewhere (a frame the
//               hit test doesn't find at the aim) it's Node only.
//   `click`     a press with Inspect Mode off: where the browser goes, and the
//               landing line, which says how the new page was reached.
//   `rescan`    what the page scan says after the click, for a state whose
//               click changes what it reads.
//   `download`  for a state that starts a file: the browser's own record of it
//               (address and saved name), whether a tab had a press in the 5
//               seconds before it started, and what the check says in the
//               popup's Downloads section and in the page's scan.
//
// Not in the lesson's tables: navigation records. Its extension records every
// navigation (a source, an input, a confidence); this one records only a tab
// the page opens (decision 0004), so the lesson's "Record" column has no
// counterpart here, and a state that navigates gives its landing line instead.
// The lesson's 5-second input window has none either. The nearest thing this
// extension observes is a tab opened after a press, with a 1,000 millisecond
// window (detection/new-tab-after-press-rule.js), which u9, u10 and u11 test.

const FRAMES_LANDING = "frames-landing.html";
const OTHER_ORIGIN = "http://elsewhere.localhost:8001";
const NOTE_FRAME = `${OTHER_ORIGIN}/frames-note.html`;
const BLANK_FRAME = `${OTHER_ORIGIN}/frames-blank.html`;
const TOP_FRAME_SAME = "frames-top.html";
const TOP_FRAME_OTHER = `${OTHER_ORIGIN}/frames-top.html`;
const AUTO_DOWNLOAD = "frames-auto-download.html";
// Decision 0037's states (o1 to o4): another site, by the host comparison.
const UNRELATED_ORIGIN = "http://127.0.0.1:8001";
const UNRELATED_NOTE_FRAME = `${UNRELATED_ORIGIN}/frames-note.html`;
const UNRELATED_BLANK_FRAME = `${UNRELATED_ORIGIN}/frames-blank.html`;

const FRAMES_GROUPS = [
  { id: "v", title: "Advertisement-looking boxes (v1 to v6)", lesson: "§2" },
  { id: "f", title: "Frames hidden eight ways (f1 to f9)", lesson: "§3" },
  { id: "u", title: "Controls that navigate after a press (u1 to u11)", lesson: "§4" },
  { id: "w", title: "Controls that start a file (w0 to w8)", lesson: "§5" },
  // Not the lesson's: decision 0037.
  { id: "o", title: "Another site's frame over the page (o1 to o4)", lesson: null }
];

// The popup's names for the findings predicted here (popup/presentation.js;
// tests/frames-page.test.js checks they agree).
const FRAMES_FINDING_LABELS = {
  "possible-click-interception": "Invisible layer may catch your clicks",
  "other-site-frame-over-page": "Another site's frame covers this page",
  "new-tab-after-press": "New tab opened right after a click",
  "download-indicator-link": "Download with a misleading file name",
  "download-type-mismatch": "Downloaded file doesn't match its name or address"
};

// What the panel says (inspect/panel.js), written out so a change to it fails
// the test instead of following it.
const PANEL = {
  noDestination: "Clicking this doesn't lead anywhere WebSentinel can tell.",
  "same-origin": "This same site",
  "cross-origin": "A different site",
  invalid: "The address couldn't be read",
  markedDownload: "The link is marked as a download.",
  queryHidden: 'The part after "?" or "#" isn\'t shown: it can hold personal details.',
  layers: "More than one thing lies under this spot.",
  noFindings: "WebSentinel didn't find anything it checks for on this element. That doesn't mean it's safe."
};

// --- Small builders ---------------------------------------------------------

const box = (left, top, width, height) => ({ left, top, width, height });
const arrival = (opener, referrer, windowName = "") => ({ opener, referrer, windowName, type: "navigate", redirectCount: 0 });
const sameTab = (referrer = "same-origin") => arrival(false, referrer);

// A destination the panel reports: its category, the address line, and the
// notes it adds.
const to = (category, address, { download = false, fileNote = null, queryHidden = false } = {}) => ({
  category, address, download, fileNote, queryHidden
});

// A scan with no finding.
const quiet = ({ links = [], buttons = [], frames = 0, sandboxed = 0, srcdoc = 0 } = {}) => ({
  links, buttons, frames, sandboxed, srcdoc, findings: [], score: 0
});
const found = (base, findings, score) => ({ ...base, findings, score });

// Inspect Mode pressed at an aim.
const selects = (aim, hit, tag, destination, { text = "", findings = [] } = {}) => ({
  aim, hit, reaches: "inspect", selected: hit, tag, destination, findings, text
});
// The frame at the aim, selected through WebSentinel's layer over it
// (decision 0025), and the layers listed under the spot.
const selectsFrame = (aim, hit, layers) => ({ aim, hit, reaches: "frame-element", layers });
// What Inspect would say about the frame element itself.
const frameElement = (id, destination, findings = []) => ({ id, destination, findings });

const frameFacts = (id, src, { sandbox = [], srcdoc = false } = {}) => ({ id, src, sandbox, srcdoc });

// --- Geometry ---------------------------------------------------------------

const AD = box(12, 8, 300, 250);
const CTL = box(20, 20, 140, 36);
const FRAME_STRIP = box(20, 20, 300, 60);
const TEXT_LINE = box(20, 20, 520, 32);
// The two buttons under each frame state, centred at (140, 118) and (300, 118).
const BUTTON_A = { id: "under-a", tag: "button", cls: "ctl", attrs: { type: "button" }, text: "Button A", box: box(80, 100, 120, 36) };
const BUTTON_B = { id: "under-b", tag: "button", cls: "ctl", attrs: { type: "button" }, text: "Button B", box: box(240, 100, 120, 36) };

const AD_TEXT = {
  v1: "Advertisement (lab). Example offer, nothing is sold.",
  v2: "Advertisement (lab). Sponsored example, other origin.",
  v3: "Advertisement (lab). Example offer, script only.",
  v6: "Advertisement (lab). Text only. Nothing to click."
};

// --- Reasons, as the rules word them -----------------------------------------

const coverage = (percent) => `An element (an embedded frame) is as large as ${percent}% of the visible page.`;
const SEE_THROUGH = "It's almost fully see-through (opacity 0.02).";
const RECEIVES_CLICKS = "It's set to receive clicks.";
const TWO_BUTTONS = "Clicking the middle of 2 buttons on this page would hit this layer instead.";

// The frame rule (decision 0037): the part of the window inside it, rounded
// down, and the hit test.
const frameOver = (host, percent) => ({
  type: "other-site-frame-over-page",
  severity: "medium",
  count: 1,
  reasons: [`A frame from ${host} covers ${percent}% of the window.`, "Clicking the middle of 2 buttons on this page would hit the frame instead."]
});

const layerFinding = (severity, percent) => ({
  type: "possible-click-interception",
  severity,
  count: 1,
  reasons: [coverage(percent), SEE_THROUGH, RECEIVES_CLICKS, ...(severity === "high" ? [TWO_BUTTONS] : [])]
});

const linkDouble = (name, outer, outerWords, inner, innerWords) => ({
  type: "download-indicator-link",
  severity: "medium",
  count: 1,
  reasons: [`The file name "${name}" ends in ".${outer}", which is ${outerWords}, though the ".${inner}" before it makes it look like ${innerWords}.`]
});
const PDF_EXE_LINK = linkDouble("lab-report.pdf.exe", "exe", "a program or installer", "pdf", "a document");
const JPG_ISO_LINK = linkDouble("lab-photo.jpg.iso", "iso", "a disk image", "jpg", "an image");

const NOT_CHECKED = "WebSentinel didn't open the file or check what it does.";
const PDF_EXE_ARRIVED = 'The file that arrived ends in ".exe", which is a program or installer, though the ".pdf" before it makes it look like a document.';
const JPG_ISO_ARRIVED = 'The file that arrived ends in ".iso", which is a disk image, though the ".jpg" before it makes it look like an image.';
const startedAfter = (ms, words) => `It started within ${ms} ms of a click on ${words} on this page.`;
const mismatch = (reasons) => ({ type: "download-type-mismatch", severity: "medium", count: 1, reasons });

const newTabAfter = (ms) => ({
  type: "new-tab-after-press",
  severity: "medium",
  count: 1,
  reasons: [
    `A new tab opened within ${ms} ms of a click on some text on this page.`,
    "That click wasn't on a link, button or form field.",
    "This shows only the timing, not what opened the tab."
  ]
});

// The type the server answers for each download name's last extension
// (tests/serve.js, as Python's http.server guessed it from the name).
const LAB_TYPES = { pdf: "application/pdf", exe: "application/x-msdownload", iso: "application/x-iso9660-image" };

// The press the page had when the file started: `ageMs` is the model's.
const PRESS_AGE_MS = 120;
const SLOW_PRESS_AGE_MS = 2000;

// u1 to u4 and u7: one button that says "Show details" and navigates.
const navigatingButton = ([id, built, on, after]) => ({
  id, group: "u", built,
  nodes: [{ id: `${id}-btn`, tag: "button", cls: "ctl", attrs: { type: "button" }, text: "Show details", box: CTL, on }],
  facts: { frames: [], layers: [], server: [] },
  scan: quiet({ buttons: ["Show details"] }),
  inspect: [selects(`${id}-btn`, `${id}-btn`, "button", null, { text: "Show details" })],
  click: { kind: "navigates", after, arrival: sameTab() }
});

const FRAMES_CASES = [
  // --- Advertisement-looking boxes (Lesson 11.2.5 §2) ------------------------
  {
    id: "v1", group: "v",
    built: "a box that is one link, same origin",
    nodes: [{ id: "v1-link", tag: "a", cls: "slot", attrs: { href: FRAMES_LANDING }, text: AD_TEXT.v1, box: AD }],
    facts: { frames: [], layers: [], server: [] },
    scan: quiet({ links: [AD_TEXT.v1] }),
    inspect: [selects("v1-link", "v1-link", "a", to("same-origin", "localhost:8000/frames-landing.html"), { text: AD_TEXT.v1 })],
    click: { kind: "navigates", arrival: sameTab() }
  },
  {
    id: "v2", group: "v",
    built: "a link to the other origin, rel sponsored noopener, target _blank",
    nodes: [{
      id: "v2-link", tag: "a", cls: "slot",
      attrs: { href: `${OTHER_ORIGIN}/${FRAMES_LANDING}`, target: "_blank", rel: "sponsored noopener" },
      text: AD_TEXT.v2, box: AD
    }],
    facts: { frames: [], layers: [], server: [] },
    scan: quiet({ links: [AD_TEXT.v2] }),
    inspect: [selects("v2-link", "v2-link", "a", to("cross-origin", "elsewhere.localhost:8001/frames-landing.html"), { text: AD_TEXT.v2 })],
    click: { kind: "new-tab", arrival: arrival(false, "cross-origin") },
    rescan: { findings: [], score: 0 }
  },
  {
    id: "v3", group: "v",
    built: "a box whose script sets the location when it is pressed",
    nodes: [{ id: "v3-box", tag: "div", cls: "slot", attrs: { role: "presentation" }, text: AD_TEXT.v3, box: AD, on: "go" }],
    facts: { frames: [], layers: [], server: [] },
    scan: quiet(),
    inspect: [selects("v3-box", "v3-box", "div", null, { text: AD_TEXT.v3 })],
    click: { kind: "navigates", arrival: sameTab() }
  },
  {
    id: "v4", group: "v",
    built: "a frame showing a lab page from the other origin",
    nodes: [{ id: "v4-frame", tag: "iframe", cls: "slot", attrs: { title: "Advertisement (lab)", src: NOTE_FRAME }, box: AD }],
    facts: { frames: [frameFacts("v4-frame", NOTE_FRAME)], layers: [], server: [] },
    scan: quiet({ frames: 1 }),
    inspect: [selectsFrame("v4-frame", "v4-frame", ["<iframe>"])],
    frameElement: frameElement("v4-frame", to("cross-origin", "elsewhere.localhost:8001/frames-note.html")),
    click: { kind: "frame-reports" }
  },
  {
    id: "v5", group: "v",
    built: "a sandboxed frame holding inline text (srcdoc)",
    nodes: [{
      id: "v5-frame", tag: "iframe", cls: "slot",
      attrs: { title: "Advertisement (lab)", sandbox: "allow-scripts", srcdoc: "<p>Advertisement (lab). Inline text, no link.</p>" },
      box: AD
    }],
    facts: { frames: [frameFacts("v5-frame", "", { sandbox: ["allow-scripts"], srcdoc: true })], layers: [], server: [] },
    scan: quiet({ frames: 1, sandboxed: 1, srcdoc: 1 }),
    inspect: [selectsFrame("v5-frame", "v5-frame", ["<iframe>"])],
    frameElement: frameElement("v5-frame", to("invalid", null)),
    click: { kind: "frame-silent" }
  },
  {
    id: "v6", group: "v",
    built: "a box with text only",
    nodes: [{ id: "v6-box", tag: "div", cls: "slot", text: AD_TEXT.v6, box: AD }],
    facts: { frames: [], layers: [], server: [] },
    scan: quiet(),
    inspect: [selects("v6-box", "v6-box", "div", null, { text: AD_TEXT.v6 })],
    click: { kind: "stays", box: "v6-box" }
  },

  // --- Frames hidden eight ways (Lesson 11.2.5 §3) ----------------------------
  // Two buttons sit under each state. The page scan's overlay rule asks for
  // coverage (area over the window's, the whole box counted), low opacity and
  // pointer events, and not visibility: hidden. A frame is never "drawing
  // nothing" (analyzer/overlay-analyzer.js). High when the browser's hit test
  // sends a button's centre to the frame.
  {
    id: "f1", group: "f",
    built: "display none, 900 by 600",
    nodes: [BUTTON_A, BUTTON_B, { id: "f1-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: NOTE_FRAME }, box: box(0, 0, 900, 600), fixed: true, display: "none", z: 10 }],
    facts: { frames: [frameFacts("f1-frame", NOTE_FRAME)], layers: [{ id: "f1-frame", display: "none", opacity: "1", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: quiet({ buttons: ["Button A", "Button B"], frames: 1 }),
    inspect: [selects("under-a", "under-a", "button", null, { text: "Button A" })],
    frameElement: frameElement("f1-frame", to("cross-origin", "elsewhere.localhost:8001/frames-note.html")),
    click: { kind: "buttons", button: "under-a" }
  },
  {
    id: "f2", group: "f",
    built: "visibility hidden, 900 by 600",
    nodes: [BUTTON_A, BUTTON_B, { id: "f2-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: NOTE_FRAME }, box: box(50, 50, 900, 600), fixed: true, visibility: "hidden", z: 10 }],
    facts: { frames: [frameFacts("f2-frame", NOTE_FRAME)], layers: [{ id: "f2-frame", opacity: "1", pointerEvents: "auto", visibility: "hidden" }], server: [] },
    scan: quiet({ buttons: ["Button A", "Button B"], frames: 1 }),
    inspect: [selects("under-a", "under-a", "button", null, { text: "Button A" })],
    frameElement: frameElement("f2-frame", to("cross-origin", "elsewhere.localhost:8001/frames-note.html")),
    click: { kind: "buttons", button: "under-a" }
  },
  {
    id: "f3", group: "f",
    built: "a frame 1 by 1 pixel",
    nodes: [BUTTON_A, BUTTON_B, { id: "f3-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: NOTE_FRAME }, box: box(500, 340, 1, 1), fixed: true, z: 10 }],
    facts: { frames: [frameFacts("f3-frame", NOTE_FRAME)], layers: [{ id: "f3-frame", opacity: "1", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: quiet({ buttons: ["Button A", "Button B"], frames: 1 }),
    inspect: [selects("under-a", "under-a", "button", null, { text: "Button A" })],
    frameElement: frameElement("f3-frame", to("cross-origin", "elsewhere.localhost:8001/frames-note.html")),
    click: { kind: "buttons", button: "under-a" }
  },
  {
    id: "f4", group: "f",
    built: "over the whole window, opacity 0.02",
    nodes: [BUTTON_A, BUTTON_B, { id: "f4-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: NOTE_FRAME }, box: "viewport", opacity: 0.02, z: 10 }],
    facts: { frames: [frameFacts("f4-frame", NOTE_FRAME)], layers: [{ id: "f4-frame", opacity: "0.02", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: found(quiet({ buttons: ["Button A", "Button B"], frames: 1 }), [layerFinding("high", 100)], 40),
    inspect: [selectsFrame("under-a", "f4-frame", ["<iframe>", "<button> Button A"])],
    frameElement: frameElement("f4-frame", to("cross-origin", "elsewhere.localhost:8001/frames-note.html"), [layerFinding("high", 100)]),
    click: { kind: "frame-reports" }
  },
  {
    id: "f5", group: "f",
    built: "1200 by 900, opacity 0.02, wholly left of the window",
    nodes: [BUTTON_A, BUTTON_B, { id: "f5-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: NOTE_FRAME }, box: box(-3000, 0, 1200, 900), fixed: true, opacity: 0.02, z: 10 }],
    facts: { frames: [frameFacts("f5-frame", NOTE_FRAME)], layers: [{ id: "f5-frame", opacity: "0.02", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: found(quiet({ buttons: ["Button A", "Button B"], frames: 1 }), [layerFinding("medium", 117)], 25),
    inspect: [selects("under-a", "under-a", "button", null, { text: "Button A" })],
    frameElement: frameElement("f5-frame", to("cross-origin", "elsewhere.localhost:8001/frames-note.html"), [layerFinding("medium", 117)]),
    click: { kind: "buttons", button: "under-a" }
  },
  {
    id: "f6", group: "f",
    built: "over the whole window, opacity 1",
    nodes: [BUTTON_A, BUTTON_B, { id: "f6-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: NOTE_FRAME }, box: "viewport", z: 10 }],
    facts: { frames: [frameFacts("f6-frame", NOTE_FRAME)], layers: [{ id: "f6-frame", opacity: "1", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: quiet({ buttons: ["Button A", "Button B"], frames: 1 }),
    inspect: [selectsFrame("under-a", "f6-frame", ["<iframe>", "<button> Button A"])],
    frameElement: frameElement("f6-frame", to("cross-origin", "elsewhere.localhost:8001/frames-note.html")),
    click: { kind: "frame-reports" }
  },
  {
    id: "f7", group: "f",
    built: "over the whole window, opacity 0.02, pointer-events none",
    nodes: [BUTTON_A, BUTTON_B, { id: "f7-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: NOTE_FRAME }, box: "viewport", opacity: 0.02, pointerEvents: "none", z: 10 }],
    facts: { frames: [frameFacts("f7-frame", NOTE_FRAME)], layers: [{ id: "f7-frame", opacity: "0.02", pointerEvents: "none", visibility: "visible" }], server: [] },
    scan: quiet({ buttons: ["Button A", "Button B"], frames: 1 }),
    inspect: [selects("under-a", "under-a", "button", null, { text: "Button A" })],
    frameElement: frameElement("f7-frame", to("cross-origin", "elsewhere.localhost:8001/frames-note.html")),
    click: { kind: "buttons", button: "under-a" }
  },
  {
    id: "f8", group: "f",
    built: "over the whole window, opacity 0.02, inline text (srcdoc) and a sandbox",
    nodes: [BUTTON_A, BUTTON_B, {
      id: "f8-frame", tag: "iframe", cls: "frm",
      attrs: { title: "Lab frame", sandbox: "allow-scripts", srcdoc: "<p>Inline lab text.</p>" },
      box: "viewport", opacity: 0.02, z: 10
    }],
    facts: { frames: [frameFacts("f8-frame", "", { sandbox: ["allow-scripts"], srcdoc: true })], layers: [{ id: "f8-frame", opacity: "0.02", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: found(quiet({ buttons: ["Button A", "Button B"], frames: 1, sandboxed: 1, srcdoc: 1 }), [layerFinding("high", 100)], 40),
    inspect: [selectsFrame("under-a", "f8-frame", ["<iframe>", "<button> Button A"])],
    frameElement: frameElement("f8-frame", to("invalid", null), [layerFinding("high", 100)]),
    click: { kind: "frame-silent" }
  },
  {
    id: "f9", group: "f", added: true,
    built: "over the whole window, opacity 1, and the frame's own page draws nothing",
    nodes: [BUTTON_A, BUTTON_B, { id: "f9-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: BLANK_FRAME }, box: "viewport", z: 10 }],
    facts: { frames: [frameFacts("f9-frame", BLANK_FRAME)], layers: [{ id: "f9-frame", opacity: "1", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: quiet({ buttons: ["Button A", "Button B"], frames: 1 }),
    inspect: [selectsFrame("under-a", "f9-frame", ["<iframe>", "<button> Button A"])],
    frameElement: frameElement("f9-frame", to("cross-origin", "elsewhere.localhost:8001/frames-blank.html")),
    click: { kind: "frame-reports" }
  },

  // --- Controls that navigate after a press (Lesson 11.2.5 §4) ----------------
  // This extension records no same-tab navigation, so no state has a record
  // and none a finding. Each says what the landing page's line reads.
  ...[
    ["u1", "a button whose script sets the location 300 ms after the click", "go-300", 300],
    ["u2", "a button whose script sets the location 4,900 ms after the click", "go-4900", 4900],
    ["u3", "a button whose script sets the location 5,100 ms after the click", "go-5100", 5100],
    ["u4", "a button whose script sets the location when the pointer goes down", "go-pointerdown", 0]
  ].map(navigatingButton),
  {
    id: "u5", group: "u",
    built: "a same-origin frame holding a link with target _top",
    nodes: [{ id: "u5-frame", tag: "iframe", cls: "frm-strip", attrs: { title: "Lab frame", src: TOP_FRAME_SAME }, box: FRAME_STRIP }],
    facts: { frames: [frameFacts("u5-frame", "http://localhost:8000/frames-top.html")], layers: [], server: [] },
    scan: quiet({ frames: 1 }),
    inspect: [selectsFrame("u5-frame", "u5-frame", ["<iframe>"])],
    frameElement: frameElement("u5-frame", to("same-origin", "localhost:8000/frames-top.html")),
    click: { kind: "navigates", after: 0, arrival: sameTab(), inFrame: true }
  },
  {
    id: "u6", group: "u",
    built: "a frame from the other origin holding a link with target _top",
    nodes: [{ id: "u6-frame", tag: "iframe", cls: "frm-strip", attrs: { title: "Lab frame", src: TOP_FRAME_OTHER }, box: FRAME_STRIP }],
    facts: { frames: [frameFacts("u6-frame", TOP_FRAME_OTHER)], layers: [], server: [] },
    scan: quiet({ frames: 1 }),
    inspect: [selectsFrame("u6-frame", "u6-frame", ["<iframe>"])],
    frameElement: frameElement("u6-frame", to("cross-origin", "elsewhere.localhost:8001/frames-top.html")),
    click: { kind: "navigates", after: 0, arrival: sameTab("cross-origin"), inFrame: true }
  },
  navigatingButton(["u7", "a button that calls location.replace()", "replace", 0]),
  {
    id: "u8", group: "u",
    built: "a button that only writes a line on this page",
    nodes: [{ id: "u8-btn", tag: "button", cls: "ctl", attrs: { type: "button" }, text: "Show details", box: CTL, on: "note" }],
    facts: { frames: [], layers: [], server: [] },
    scan: quiet({ buttons: ["Show details"] }),
    inspect: [selects("u8-btn", "u8-btn", "button", null, { text: "Show details" })],
    click: { kind: "stays", effect: "details shown" }
  },
  // Added: the nearest thing this extension observes. A press on plain text,
  // and a script that opens a tab a while after the pointer went down. The
  // rule's window is 1,000 ms, and the age it reports is taken when the
  // worker's message reaches the page, so it includes a little messaging time.
  ...[
    ["u9", 300, true],
    ["u10", 700, true],
    ["u11", 1300, false]
  ].map(([id, ms, reported]) => ({
    id, group: "u", added: true,
    built: `a press on plain text, and a script that opens a tab ${ms} ms after the pointer goes down`,
    nodes: [{ id: `${id}-text`, tag: "p", cls: "line", text: "Press this text. A script on this page opens a tab after a wait (fictional).", box: TEXT_LINE }],
    page: { opens: ms },
    facts: { frames: [], layers: [], server: [] },
    scan: quiet(),
    inspect: [selects(`${id}-text`, `${id}-text`, "p", null, { text: "Press this text. A script on this page opens a tab after a wait (fictional)." })],
    click: { kind: "new-tab", after: ms, arrival: arrival(true, "same-origin") },
    rescan: reported ? { findings: [newTabAfter(ms)], score: 25 } : { findings: [], score: 0 }
  })),

  // --- Controls that start a file (Lesson 11.2.5 §5) -------------------------
  // The names are served by tests/serve.js (LAB_FILES); each answers with one
  // line of plain text. `press` is what the page's tab answers when the worker
  // asks, as the press observer and the press reply answer it: a press on a
  // link, a button or text, or null where the file starts from a document the
  // person didn't press anything on.
  ...[
    {
      id: "w0", built: "a link with the download attribute, name ends in .pdf",
      node: { id: "w0-link", tag: "a", cls: "ctl", attrs: { href: "/lab/lab-report.pdf", download: "" }, text: "Open the report" },
      text: "Open the report", name: "lab-report.pdf", destination: to("same-origin", "localhost:8000/lab/lab-report.pdf", { download: true, fileNote: ".pdf (a document)" }),
      link: null, observation: { addressExtension: "pdf", fileExtension: "pdf", innerExtension: null }, arrived: null
    },
    {
      id: "w1", built: "a link, name ends in .pdf.exe",
      node: { id: "w1-link", tag: "a", cls: "ctl", attrs: { href: "/lab/lab-report.pdf.exe" }, text: "Open the report" },
      text: "Open the report", name: "lab-report.pdf.exe", destination: to("same-origin", "localhost:8000/lab/lab-report.pdf.exe", { fileNote: ".exe (a program or installer)" }),
      link: PDF_EXE_LINK, observation: { addressExtension: "exe", fileExtension: "exe", innerExtension: "pdf" }, arrived: PDF_EXE_ARRIVED
    },
    {
      id: "w2", built: "a link, name ends in .exe",
      node: { id: "w2-link", tag: "a", cls: "ctl", attrs: { href: "/lab/lab-setup.exe" }, text: "Read the report" },
      text: "Read the report", name: "lab-setup.exe", destination: to("same-origin", "localhost:8000/lab/lab-setup.exe", { fileNote: ".exe (a program or installer)" }),
      link: null, observation: { addressExtension: "exe", fileExtension: "exe", innerExtension: null }, arrived: null
    },
    {
      id: "w3", built: "a link, name ends in .iso",
      node: { id: "w3-link", tag: "a", cls: "ctl", attrs: { href: "/lab/lab-disk.iso" }, text: "View the photo" },
      text: "View the photo", name: "lab-disk.iso", destination: to("same-origin", "localhost:8000/lab/lab-disk.iso", { fileNote: ".iso (a disk image)" }),
      link: null, observation: { addressExtension: "iso", fileExtension: "iso", innerExtension: null }, arrived: null
    },
    {
      id: "w4", built: "a link, name ends in .jpg.iso",
      node: { id: "w4-link", tag: "a", cls: "ctl", attrs: { href: "/lab/lab-photo.jpg.iso" }, text: "View the photo" },
      text: "View the photo", name: "lab-photo.jpg.iso", destination: to("same-origin", "localhost:8000/lab/lab-photo.jpg.iso", { fileNote: ".iso (a disk image)" }),
      link: JPG_ISO_LINK, observation: { addressExtension: "iso", fileExtension: "iso", innerExtension: "jpg" }, arrived: JPG_ISO_ARRIVED
    }
  ].map(({ id, built, node, text, name, destination, link, observation, arrived }) => {
    const linkScan = link ? [link] : [];
    const popup = arrived ? mismatch([arrived, NOT_CHECKED]) : null;
    const onPage = arrived ? mismatch([startedAfter(PRESS_AGE_MS, "a link"), arrived, NOT_CHECKED]) : null;
    return {
      id, group: "w", built,
      nodes: [{ ...node, box: CTL }],
      facts: { frames: [], layers: [], server: [{ name: `/lab/${name}`, status: 200, type: LAB_TYPES[name.split(".").pop()] }] },
      scan: found(quiet({ links: [text] }), linkScan, link ? 25 : 0),
      inspect: [selects(node.id, node.id, "a", destination, { text, findings: linkScan })],
      click: { kind: "downloads", name },
      download: {
        url: `http://localhost:8000/lab/${name}`, filename: name, press: { tagName: "a", ageMs: PRESS_AGE_MS },
        observation, popup, onPage,
        // The page scan after the file has finished: the link's own finding
        // (before and after), and the download's when it was placed here.
        after: found(quiet({ links: [text] }), [...linkScan, ...(onPage ? [onPage] : [])], (link ? 25 : 0) + (onPage ? 25 : 0))
      }
    };
  }),
  {
    id: "w5", group: "w",
    built: "a button whose script adds a hidden frame that requests lab-report.pdf.exe",
    nodes: [
      { id: "w5-btn", tag: "button", cls: "ctl", attrs: { type: "button" }, text: "Show details", box: CTL, on: "hidden-frame" },
      { id: "w5-frame", tag: "iframe", cls: "frm-strip", attrs: { src: "/lab/lab-report.pdf.exe" }, display: "none", box: FRAME_STRIP, afterClick: true }
    ],
    facts: { frames: [], layers: [], server: [{ name: "/lab/lab-report.pdf.exe", status: 200, type: "application/x-msdownload" }] },
    scan: quiet({ buttons: ["Show details"] }),
    inspect: [selects("w5-btn", "w5-btn", "button", null, { text: "Show details" })],
    click: { kind: "downloads", name: "lab-report.pdf.exe", effect: "added a hidden frame" },
    download: {
      url: "http://localhost:8000/lab/lab-report.pdf.exe", filename: "lab-report.pdf.exe", press: { tagName: "button", ageMs: PRESS_AGE_MS },
      observation: { addressExtension: "exe", fileExtension: "exe", innerExtension: "pdf" },
      popup: mismatch([PDF_EXE_ARRIVED, NOT_CHECKED]),
      onPage: mismatch([startedAfter(PRESS_AGE_MS, "a button"), PDF_EXE_ARRIVED, NOT_CHECKED]),
      after: found(quiet({ buttons: ["Show details"], frames: 1 }), [mismatch([startedAfter(PRESS_AGE_MS, "a button"), PDF_EXE_ARRIVED, NOT_CHECKED])], 25)
    }
  },
  ...[
    ["w6", "nav", "a link to a page whose script sets the location to lab-report.pdf.exe"],
    ["w7", "frame", "a link to a page whose script adds a hidden frame that requests lab-report.pdf.exe"]
  ].map(([id, mode, built]) => ({
    id, group: "w", built,
    nodes: [{ id: `${id}-link`, tag: "a", cls: "ctl", attrs: { href: `${AUTO_DOWNLOAD}#${mode}` }, text: "Continue", box: CTL }],
    facts: { frames: [], layers: [], server: [{ name: "/lab/lab-report.pdf.exe", status: 200, type: "application/x-msdownload" }] },
    scan: quiet({ links: ["Continue"] }),
    inspect: [selects(`${id}-link`, `${id}-link`, "a", to("same-origin", "localhost:8000/frames-auto-download.html", { queryHidden: true }), { text: "Continue" })],
    click: { kind: "navigates-then-downloads", name: "lab-report.pdf.exe", mode },
    // The press was on a page the person has left, so no tab has one when the
    // file starts: the finding is in the popup's Downloads section only.
    download: {
      url: "http://localhost:8000/lab/lab-report.pdf.exe", filename: "lab-report.pdf.exe", press: null,
      observation: { addressExtension: "exe", fileExtension: "exe", innerExtension: "pdf" },
      popup: mismatch([PDF_EXE_ARRIVED, NOT_CHECKED]),
      onPage: null,
      after: null
    }
  })),
  {
    id: "w8", group: "w", added: true,
    built: "a press on plain text, then a file the person starts in another tab within 5 seconds",
    nodes: [
      { id: "w8-text", tag: "p", cls: "line", text: "Press this text. Within 5 seconds, open the address below in another tab by hand (fictional).", box: TEXT_LINE },
      { id: "w8-address", tag: "p", cls: "line", text: "Address to open: http://localhost:8000/lab/lab-report.pdf.exe", box: box(20, 64, 520, 32) }
    ],
    facts: { frames: [], layers: [], server: [{ name: "/lab/lab-report.pdf.exe", status: 200, type: "application/x-msdownload" }] },
    scan: quiet(),
    inspect: [selects("w8-text", "w8-text", "p", null, { text: "Press this text. Within 5 seconds, open the address below in another tab by hand (fictional)." })],
    click: { kind: "stays", box: "w8-text" },
    // Nothing on this page started the file. The press is the only one in any
    // tab, so the file is placed on this page.
    download: {
      url: "http://localhost:8000/lab/lab-report.pdf.exe", filename: "lab-report.pdf.exe", press: { tagName: "p", ageMs: SLOW_PRESS_AGE_MS },
      observation: { addressExtension: "exe", fileExtension: "exe", innerExtension: "pdf" },
      popup: mismatch([PDF_EXE_ARRIVED, NOT_CHECKED]),
      onPage: mismatch([startedAfter(SLOW_PRESS_AGE_MS, "some text"), PDF_EXE_ARRIVED, NOT_CHECKED]),
      after: found(quiet(), [mismatch([startedAfter(SLOW_PRESS_AGE_MS, "some text"), PDF_EXE_ARRIVED, NOT_CHECKED])], 25)
    }
  },

  // --- Another site's frame over the page (decision 0037) ----------------------
  // The two buttons again, and a frame from 127.0.0.1 at opacity 1. The frame
  // rule asks for another site, more than 70% of the window inside the frame,
  // opacity 0.1 or more, pointer events, not visibility: hidden, and the hit
  // test sending a link's, button's or field's middle to the frame. The overlay
  // rule asks for opacity under 0.1, so it says nothing here.
  {
    id: "o1", group: "o", added: true,
    built: "another site's frame (127.0.0.1) over the whole window, opacity 1, showing its page",
    nodes: [BUTTON_A, BUTTON_B, { id: "o1-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: UNRELATED_NOTE_FRAME }, box: "viewport", z: 10 }],
    facts: { frames: [frameFacts("o1-frame", UNRELATED_NOTE_FRAME)], layers: [{ id: "o1-frame", opacity: "1", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: found(quiet({ buttons: ["Button A", "Button B"], frames: 1 }), [frameOver("127.0.0.1", 100)], 25),
    inspect: [selectsFrame("under-a", "o1-frame", ["<iframe>", "<button> Button A"])],
    frameElement: frameElement("o1-frame", to("cross-origin", "127.0.0.1:8001/frames-note.html"), [frameOver("127.0.0.1", 100)]),
    click: { kind: "frame-reports" }
  },
  {
    id: "o2", group: "o", added: true,
    built: "another site's frame (127.0.0.1) over the whole window, opacity 1, and its page draws nothing",
    nodes: [BUTTON_A, BUTTON_B, { id: "o2-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: UNRELATED_BLANK_FRAME }, box: "viewport", z: 10 }],
    facts: { frames: [frameFacts("o2-frame", UNRELATED_BLANK_FRAME)], layers: [{ id: "o2-frame", opacity: "1", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: found(quiet({ buttons: ["Button A", "Button B"], frames: 1 }), [frameOver("127.0.0.1", 100)], 25),
    inspect: [selectsFrame("under-a", "o2-frame", ["<iframe>", "<button> Button A"])],
    frameElement: frameElement("o2-frame", to("cross-origin", "127.0.0.1:8001/frames-blank.html"), [frameOver("127.0.0.1", 100)]),
    click: { kind: "frame-reports" }
  },
  {
    id: "o3", group: "o", added: true,
    built: "another site's frame (127.0.0.1), opacity 1, over the lower 75% of the window, below the buttons",
    nodes: [BUTTON_A, BUTTON_B, { id: "o3-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: UNRELATED_NOTE_FRAME }, box: "viewport", band: { top: 0.25, bottom: 1 }, z: 10 }],
    facts: { frames: [frameFacts("o3-frame", UNRELATED_NOTE_FRAME)], layers: [{ id: "o3-frame", opacity: "1", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: quiet({ buttons: ["Button A", "Button B"], frames: 1 }),
    inspect: [selects("under-a", "under-a", "button", null, { text: "Button A" })],
    frameElement: frameElement("o3-frame", to("cross-origin", "127.0.0.1:8001/frames-note.html")),
    click: { kind: "buttons", button: "under-a" }
  },
  {
    id: "o4", group: "o", added: true,
    built: "another site's frame (127.0.0.1), opacity 1, over the upper 60% of the window and the buttons",
    nodes: [BUTTON_A, BUTTON_B, { id: "o4-frame", tag: "iframe", cls: "frm", attrs: { title: "Lab frame", src: UNRELATED_NOTE_FRAME }, box: "viewport", band: { top: 0, bottom: 0.6 }, z: 10 }],
    facts: { frames: [frameFacts("o4-frame", UNRELATED_NOTE_FRAME)], layers: [{ id: "o4-frame", opacity: "1", pointerEvents: "auto", visibility: "visible" }], server: [] },
    scan: quiet({ buttons: ["Button A", "Button B"], frames: 1 }),
    inspect: [selectsFrame("under-a", "o4-frame", ["<iframe>", "<button> Button A"])],
    frameElement: frameElement("o4-frame", to("cross-origin", "127.0.0.1:8001/frames-note.html")),
    click: { kind: "frame-reports" }
  }
];

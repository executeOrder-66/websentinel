// The new-tab test cases (decision 0004 §3). Shared by new-tab-page.html,
// which builds one case at a time from its address (?case=<id>), and
// tests/new-tab-page.test.js, which runs the real observer and rule over
// the same definitions. Change them here and both follow.
//
// `handler` is what the page's own script does:
//   "document-mousedown" -- a mousedown listener on document that opens a
//                           tab on any press, the Pirate Bay pattern
//                           (docs/phases.md, 2026-10-12)
//   "document-keydown"   -- the same, on any key press
//   "button-click"       -- a click listener on the #opener button only
//   "forged"             -- 1 s after load, dispatches forged pointerdown
//                           and click events and then calls window.open()
//   null                 -- nothing; only the elements' own behaviour
//
// `elements` are added to the case's area in order. `parent` is another
// element's id (default: the case area); `shadow: true` puts the element
// in an open shadow root of its parent. `attrs` are attributes. A `form`'s
// `clobber` list adds a hidden <input name="..."> for each name, which a
// real form exposes as a property of itself (Lesson 10.11.1 §6). `base`
// sets a <base target> on the page.
//
// Each of `presses` is one thing to do on a freshly loaded page and the
// finding the popup should then show: "medium", "low" or "none". `how` is
// "press" (a plain left click), "middle", "modified" (Ctrl- or Cmd-click),
// "context-menu" (right-click, then "Open link in new tab"), "key" (any key
// with no field focused) or "wait" (press nothing). `opensTab` is whether a
// tab opens. The Node test can't press anything, so it builds each press's
// event from `how` and `on`, and sends the observer the worker's message
// when `opensTab` is true.
//
// Every tab the page opens goes to new-tab-landing.html on the same
// server, so nothing leaves localhost.

const NEW_TAB_CASES = [
  {
    id: "page-wide",
    title: "A page-wide mousedown handler",
    note: "The page opens a tab on a mousedown anywhere, the Pirate Bay pattern. What was pressed decides the finding.",
    handler: "document-mousedown",
    elements: [
      { id: "text", tag: "p", text: "Press this text." },
      { id: "same-tab-link", tag: "a", attrs: { href: "#same-tab" }, text: "A same-tab link (to #same-tab, on this page)" },
      { id: "opener", tag: "button", attrs: { type: "button" }, text: "A button" }
    ],
    presses: [
      { on: "text", how: "press", opensTab: true, expected: "medium" },
      { on: "same-tab-link", how: "press", opensTab: true, expected: "low" },
      { on: "opener", how: "press", opensTab: true, expected: "none", why: "a press on a form control is never reported, so a page-wide handler is missed here (decision 0004 §2)" }
    ]
  },
  {
    id: "key-anywhere",
    title: "A page-wide keydown handler",
    note: "The page opens a tab on any key press.",
    handler: "document-keydown",
    elements: [{ id: "text", tag: "p", text: "Click this text first, so the page has focus, then press a key such as the space bar." }],
    presses: [{ on: "body", how: "key", opensTab: true, expected: "medium" }]
  },
  {
    id: "button-opens",
    title: "A button that opens a tab",
    note: "Only the button opens a tab, from its click handler, like a share button or a sign-in popup.",
    handler: "button-click",
    elements: [
      { id: "opener", tag: "button", attrs: { type: "button" }, text: "Open a tab" },
      { id: "text", tag: "p", text: "Pressing this text does nothing." }
    ],
    presses: [
      { on: "opener", how: "press", opensTab: true, expected: "none" },
      { on: "text", how: "press", opensTab: false, expected: "none" }
    ]
  },
  {
    id: "blank-link",
    title: "A target=\"_blank\" link",
    note: "The browser opens the tab because the link asks it to.",
    handler: null,
    elements: [{ id: "link", tag: "a", attrs: { href: "new-tab-landing.html", target: "_blank" }, text: "A link with target=\"_blank\"" }],
    presses: [{ on: "link", how: "press", opensTab: true, expected: "none" }]
  },
  // Lesson 11.2.1 §4's n05 and n08 (decision 0018 §4, step 1): a named
  // target and an upper-case keyword both open a tab, and HTML matches
  // keywords without regard to case.
  {
    id: "named-target",
    title: "A link with a named target",
    note: "The link names a window (target=\"lab-window\"); with none of that name open, the browser opens a new tab.",
    handler: null,
    elements: [{ id: "link", tag: "a", attrs: { href: "new-tab-landing.html", target: "lab-window" }, text: "A link with target=\"lab-window\"" }],
    presses: [{ on: "link", how: "press", opensTab: true, expected: "none" }]
  },
  {
    id: "upper-blank",
    title: "A target=\"_BLANK\" link",
    note: "The keyword in upper case still opens a new tab.",
    handler: null,
    elements: [{ id: "link", tag: "a", attrs: { href: "new-tab-landing.html", target: "_BLANK" }, text: "A link with target=\"_BLANK\"" }],
    presses: [{ on: "link", how: "press", opensTab: true, expected: "none" }]
  },
  {
    id: "base-blank",
    title: "A link under <base target=\"_blank\">",
    note: "The link has no target of its own; the page's <base> element sends every link to a new tab.",
    handler: null,
    base: "_blank",
    elements: [{ id: "link", tag: "a", attrs: { href: "new-tab-landing.html" }, text: "A link with no target attribute" }],
    presses: [{ on: "link", how: "press", opensTab: true, expected: "none" }]
  },
  {
    id: "form-blank",
    title: "A form with target=\"_blank\"",
    note: "Submitting the form opens its destination in a new tab.",
    handler: null,
    elements: [
      { id: "form", tag: "form", attrs: { action: "new-tab-landing.html", target: "_blank" } },
      { id: "submit", tag: "button", parent: "form", attrs: { type: "submit" }, text: "Submit" }
    ],
    presses: [{ on: "submit", how: "press", opensTab: true, expected: "none" }]
  },
  {
    id: "shadow-blank",
    title: "A target=\"_blank\" link inside a shadow root",
    note: "The link is in an open shadow root. To a listener on the page, event.target is the shadow host; composedPath(), which WebSentinel reads, still starts at the link.",
    handler: null,
    elements: [
      { id: "host", tag: "div" },
      { id: "link", tag: "a", parent: "host", shadow: true, attrs: { href: "new-tab-landing.html", target: "_blank" }, text: "A link with target=\"_blank\", in a shadow root" }
    ],
    presses: [{ on: "link", how: "press", opensTab: true, expected: "none" }]
  },
  {
    id: "modified",
    title: "A plain link opened in a new tab by the person",
    note: "An ordinary link. A plain click would leave this page; open it in a new tab instead, each way below, reloading this page between them.",
    handler: null,
    elements: [{ id: "link", tag: "a", attrs: { href: "new-tab-landing.html" }, text: "An ordinary link" }],
    presses: [
      { on: "link", how: "middle", opensTab: true, expected: "none" },
      { on: "link", how: "modified", opensTab: true, expected: "none" },
      { on: "link", how: "context-menu", opensTab: true, expected: "none" }
    ]
  },
  {
    id: "clobber",
    title: "A page-wide handler and a clobbered form",
    note: "The press lands inside a form with controls named tagName, getAttribute, matches and target, which replace those members of the form.",
    handler: "document-mousedown",
    elements: [
      { id: "form", tag: "form", clobber: ["tagName", "getAttribute", "matches", "target"] },
      { id: "text", tag: "p", parent: "form", text: "Press this text, inside the form." }
    ],
    presses: [{ on: "text", how: "press", opensTab: true, expected: "medium" }]
  },
  {
    id: "forged",
    title: "Forged presses, then window.open()",
    note: "One second after loading, the page dispatches a forged pointerdown and click on the page and then calls window.open(). Press nothing.",
    handler: "forged",
    elements: [{ id: "text", tag: "p", text: "Don't press anything on this page. Wait two seconds, then scan." }],
    presses: [{ on: "body", how: "wait", opensTab: true, expected: "none", why: "the browser may block the tab, since no person pressed anything; either way nothing is reported" }]
  },
  {
    id: "none",
    title: "No handler",
    note: "Pressing the text opens nothing.",
    handler: null,
    elements: [{ id: "text", tag: "p", text: "Press this text." }],
    presses: [{ on: "text", how: "press", opensTab: false, expected: "none" }]
  }
];

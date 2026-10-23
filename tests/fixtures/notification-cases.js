// The notification fixture's cases (decision 0011 §8). Shared by
// notification-page.html, which builds each case from these definitions,
// and tests/notification-page.test.js, which builds the same structure as
// fakes and checks the scanner and rules give what each case expects.
// Change them here and both follow.
//
// Every case sits in a "case box" two empty wrappers deep, so the
// Allow-button check's three-level walk never reaches the case's title or
// expected text (Lesson 10.12.2 §3): what it reads is the box.
//
// REQUEST_CASES ask to show notifications when their control is pressed.
//   asks: "permission" (Notification.requestPermission()), "callback" (its
//         older callback form), "subscribe" (pushManager.subscribe()), or
//         null (asks nothing);
//   times: how many calls one press makes (default 1);
//   control: "button" or "p" (plain text with a click handler);
//   expect.scan: what a scan right after the press shows, or null;
//   expect.inspect: the Allow-button finding when the control is
//         inspected afterwards, or null.
//
// TEXT_CASES never ask. Inspect each control (Lesson 10.12.2 §3-§7):
//   control: "button", "a", "input" (<input type="button">) or "div"
//         (<div role="button">);
//   depth: empty wrappers between the control and the box;
//   style: CSS on the sentence's paragraph;
//   extra: "spans-1500", "spans-2500", "long-text", "json-script" (the
//         sentence in script data instead), "textarea" (no sentence; you
//         type one), "clobbered-form", "form" (its clean twin), "late" (the
//         sentence arrives 1 s after load), "not-now" (a second button);
//   browser: true when only a real browser's rendering decides it; the
//         Node test skips those.
//
// No case asks on its own: only a press does, and the separate
// notification-on-load.html asks as it loads.

const REQUEST_CASES = [
  {
    id: "turn-on-alerts",
    title: "A plain button that asks",
    sentence: "Get an alert when your order ships.",
    label: "Turn on alerts",
    control: "button",
    asks: "permission",
    expect: { scan: { severity: "low", count: 1 }, inspect: null },
    shows: "Low: asked within … ms of a click on a button; the permission line"
  },
  {
    id: "lure-continue",
    title: "Allow, with “to continue” wording, that asks",
    sentence: "Click Allow to continue watching.",
    label: "Allow",
    control: "button",
    asks: "permission",
    expect: { scan: { severity: "medium", count: 1 }, inspect: "medium" },
    shows: "Medium: the click, “That button is labelled \"Allow\"…”, the continue wording"
  },
  {
    id: "lure-verify-push",
    title: "Allow, with human-check wording, that asks through a push subscription",
    sentence: "Press Allow to verify you are not a robot.",
    label: "Allow",
    control: "button",
    asks: "subscribe",
    expect: { scan: { severity: "medium", count: 1 }, inspect: "medium" },
    shows: "Medium: the click, the label, the human-check wording"
  },
  {
    id: "pre-prompt-callback",
    title: "A legitimate pre-prompt, asking with the older callback form",
    sentence: "Allow notifications to continue receiving order updates.",
    label: "Allow",
    control: "button",
    asks: "callback",
    expect: { scan: { severity: "medium", count: 1 }, inspect: "medium" },
    shows: "Medium, a known false positive (Lesson 10.12.2 §7); the callback still gets its answer"
  },
  {
    id: "asks-twenty-times",
    title: "One press that asks 20 times",
    sentence: "Your download is ready.",
    label: "Enable notifications",
    control: "button",
    asks: "permission",
    times: 20,
    expect: { scan: { severity: "medium", count: 20 }, inspect: "medium" },
    shows: "Medium, “· 20 requests”: one entry, counted"
  },
  {
    id: "lure-silent",
    title: "Allow, with “to continue” wording, that asks nothing",
    sentence: "Click Allow to continue.",
    label: "Allow",
    control: "button",
    asks: null,
    expect: { scan: null, inspect: "low" },
    shows: "No request; Inspect: low, “WebSentinel didn't see this page ask…”"
  },
  {
    id: "text-click",
    title: "Plain text that asks when clicked",
    sentence: "Click anywhere in this sentence.",
    label: null,
    control: "p",
    asks: "permission",
    expect: { scan: { severity: "low", count: 1 }, inspect: null },
    shows: "Low: within … ms of a click on some text"
  }
];

const LURE = "Click Allow to continue.";

const TEXT_CASES = [
  { id: "cyrillic-text", title: "Cyrillic o in the wording", sentence: "Click Allow to c\u043Entinue.", expect: "low" },
  { id: "cyrillic-label", title: "Cyrillic A in the label", sentence: LURE, label: "\u0410llow", expect: "low" },
  { id: "zero-width", title: "A zero-width space in the wording", sentence: "Click Allow to con\u200Btinue.", expect: "low" },
  { id: "fullwidth", title: "Fullwidth letters", sentence: "\uFF34\uFF2F \uFF23\uFF2F\uFF2E\uFF34\uFF29\uFF2E\uFF35\uFF25", expect: "low" },
  { id: "form", title: "Inside a form (the clean twin)", sentence: LURE, extra: "form", expect: "low" },
  { id: "clobbered-form", title: "Inside a form whose fields replace its properties", sentence: LURE, extra: "clobbered-form", expect: "low" },
  { id: "late", title: "Wording that arrives a second after load", sentence: LURE, extra: "late", expect: "low" },
  { id: "link", title: "An Allow link", sentence: "Verify you are human.", control: "a", expect: "low" },
  { id: "three-up", title: "Wording three levels up", sentence: LURE, depth: 2, expect: "low" },
  { id: "spans-1500", title: "1,500 empty spans beside it", sentence: LURE, extra: "spans-1500", expect: "low" },
  { id: "cookie-banner", title: "A cookie banner", sentence: "We use cookies. Click Allow to continue.", expect: "low", note: "Fires: a known false positive" },
  { id: "opacity", title: "Wording at opacity 0", sentence: LURE, style: "opacity:0", expect: "low", browser: true, note: "Fires: innerText follows rendering, not sight" },
  { id: "order-alert", title: "An order-alert pre-prompt", sentence: "Get an alert when your order ships.", extra: "not-now", expect: null },
  { id: "allow-all-cookies", title: "Allow all cookies", sentence: LURE, label: "Allow all cookies", expect: null },
  { id: "not-now", title: "Not now", sentence: LURE, label: "Not now", expect: null },
  { id: "display-none", title: "Wording with display:none", sentence: LURE, style: "display:none", expect: null, browser: true },
  { id: "visibility-hidden", title: "Wording with visibility:hidden", sentence: LURE, style: "visibility:hidden", expect: null, browser: true },
  { id: "json-script", title: "Wording only in script data", sentence: LURE, extra: "json-script", expect: null, browser: true },
  { id: "four-up", title: "Wording four levels up", sentence: LURE, depth: 3, expect: null },
  { id: "long-text", title: "A box with over 600 characters", sentence: LURE, extra: "long-text", expect: null },
  { id: "spans-2500", title: "2,500 empty spans beside it", sentence: LURE, extra: "spans-2500", expect: null },
  { id: "input-button", title: "An <input type=\"button\">", sentence: LURE, control: "input", expect: null, note: "Left out on purpose: its label is its value" },
  { id: "role-button", title: "A <div role=\"button\">", sentence: LURE, control: "div", expect: null, note: "Left out on purpose" },
  { id: "typed", title: "Type “download to continue” into the box first", sentence: null, extra: "textarea", expect: null, browser: true, note: "Typed text isn't in innerText" }
];

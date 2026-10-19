// Detection rule: new-tab-after-press (decision 0004). A tab was opened
// from this page soon after a press on it, and the press wasn't one that
// asks the browser for a new tab. Takes one entry of the scan's `newTabs`
// list (scanner/new-tab-observer.js).
//
// Not in the course. Lesson 10.14.2 records presses and the tabs that
// follow but builds no rule, because its labels don't tell a page-wide
// handler from a link meant to open a new tab (its §1 and §9). What tells
// them apart here is what was pressed, which the observer records.
//
// Which presses produce nothing, and why (decision 0004 §2):
//
//   - Not the main button, or with a modifier held: middle-click,
//     Ctrl/Cmd-click, Shift-click, and a right-click whose menu offers
//     "Open link in new tab". The person may have asked for the tab.
//   - On a link, or a submit control, whose target isn't the same tab.
//     The browser opens a new tab for those itself.
//   - On any other form control. Sign-in popups and "open in new window"
//     buttons open tabs from buttons all the time. A page-wide handler
//     that happens to fire on a button is missed; that's the price.
//
// Of the rest: low after a press on a link that opens in the same tab,
// because <a href="#" onclick="window.open(…)"> share links are a common
// harmless pattern; medium after a press on nothing interactive, the
// Pirate Bay case (docs/phases.md, 2026-10-12). Both are judgments, to be
// revisited after real-site rescans.
//
// The reasons say "within N ms", an upper bound: the age is taken when the
// worker's message reaches the page, after the tab exists. And they say
// what isn't known: the timing isn't the cause (Lesson 10.14.2 §7,
// "Avoiding False Causation Claims": never "caused" or "because"). The
// finding doesn't use the new tab's address. Until decision 0009 the
// reasons also said WebSentinel doesn't see it; pop-up blocking now reads
// it to match the lists, so that sentence went. When WebSentinel closed
// the tab as a pop-up, a reason says so and names the list (decision 0009
// §5). The severity stays: the page still opened a tab after a press.
// CLAUDE.md hard boundary #4: "opens a new tab", never "pop-under" or
// "hijack".

import { createFinding } from "./create-finding.js";
import { getSeverityWeight } from "../risk/risk-engine.js";
import { describeElement } from "./element-words.js";
import { SUMMARY_LISTS } from "../blocking/summary.js";

const FINDING_TYPE = "new-tab-after-press";

// A press this recent counts. Lesson 10.14.2 §4 uses 5,000 ms for "recent"
// input and calls it a judgment; this rule's window is shorter so a press
// long before an unrelated tab (a bookmark opened in a new tab, say) is
// less likely to be paired. Includes messaging time. To be measured
// (decision 0004 §5).
export const NEW_TAB_PRESS_WINDOW_MS = 1000;

// Targets that keep a top-level navigation in this tab. HTML keywords are
// matched without regard to case. Any other target, "_blank" or a name,
// can open a new tab.
const SAME_TAB_TARGETS = new Set(["", "_self", "_parent", "_top"]);

function opensElsewhere(target) {
  return typeof target === "string" && !SAME_TAB_TARGETS.has(target.toLowerCase());
}

// The list's title for a closed tab, or null if the entry doesn't name a
// list WebSentinel has.
function closingList(entry) {
  const id = entry?.closed?.list;
  return SUMMARY_LISTS.find((list) => list.id === id)?.title ?? null;
}

function describePress(press) {
  return press.kind === "key" ? "a key press" : `a click on ${describeElement(press.tagName)}`;
}

export function detectNewTabAfterPress(entry) {
  const press = entry?.press;
  const ageMs = entry?.ageMs;

  if (!press || !Number.isFinite(ageMs) || ageMs < 0 || ageMs > NEW_TAB_PRESS_WINDOW_MS) {
    return null;
  }

  // Only a plain press counts: no modifier, and for a pointer, the main
  // button (MDN MouseEvent.button: 0 is the main button). Anything
  // unreadable counts as not plain, so a malformed entry reports nothing.
  const plain =
    press.modifiers === false &&
    ((press.kind === "pointer" && press.button === 0) || (press.kind === "key" && press.button === null));

  if (!plain || typeof press.tagName !== "string") {
    return null;
  }

  if (press.link !== null && typeof press.link?.target !== "string") {
    return null;
  }

  if (opensElsewhere(press.link?.target) || opensElsewhere(press.submitTarget) || press.control !== null) {
    return null;
  }

  const onLink = press.link !== null;
  const reasons = [
    `A new tab opened within ${ageMs} ms of ${describePress(press)} on this page.`,
    onLink ? "That click was on a link that opens in this same tab." : "That click wasn't on a link, button or form field.",
    "This shows only the timing, not what opened the tab."
  ];
  const list = closingList(entry);
  if (list !== null) {
    reasons.push(`WebSentinel closed that tab: its address is on ${list}'s pop-up list.`);
  }
  const severity = onLink ? "low" : "medium";

  return createFinding(FINDING_TYPE, severity, getSeverityWeight(severity), reasons);
}

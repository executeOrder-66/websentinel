// Tests for extension/detection/new-tab-after-press-rule.js (decision 0004
// §2): one test per row of the decision's table, the time window's
// boundaries, and malformed entries.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import {
  detectNewTabAfterPress,
  NEW_TAB_PRESS_WINDOW_MS
} from "../extension/detection/new-tab-after-press-rule.js";
import { collectFindings } from "../extension/detection/collect-findings.js";

// A plain main-button press on the Pirate Bay logo, 35 ms before the log
// entry.
function entry(press = {}, ageMs = 35) {
  return {
    press: {
      kind: "pointer",
      button: 0,
      modifiers: false,
      tagName: "img",
      link: null,
      control: null,
      submitTarget: null,
      ...press
    },
    ageMs
  };
}

test("a plain press on nothing interactive is a medium finding with its reasons", () => {
  assert.deepEqual(detectNewTabAfterPress(entry()), {
    type: "new-tab-after-press",
    severity: "medium",
    score: 25,
    reasons: [
      'A new tab opened within 35 ms of a click on an image on this page.',
      "That click wasn't on a link, button or form field.",
      "This shows only the timing, not what opened the tab."
    ],
    count: 1
  });
});

test("a key press is described as one, with the focused element", () => {
  const finding = detectNewTabAfterPress(entry({ kind: "key", button: null, tagName: "body" }));

  assert.equal(finding.severity, "medium");
  assert.equal(
    finding.reasons[0],
    'A new tab opened within 35 ms of a key press on this page.'
  );
});

test("a plain press on a link that opens in the same tab is a low finding", () => {
  for (const target of ["", "_self", "_parent", "_top", "_SELF"]) {
    const finding = detectNewTabAfterPress(entry({ tagName: "a", link: { target } }));

    assert.equal(finding?.severity, "low", JSON.stringify(target));
    assert.equal(finding.reasons[1], "That click was on a link that opens in this same tab.");
  }
});

test("a press the person may have meant to open a tab with produces nothing", () => {
  const cases = {
    "middle button": { button: 1 },
    "right button, then the menu's Open link in new tab": { button: 2 },
    "a modifier held (Ctrl/Cmd/Shift/Alt-click)": { modifiers: true },
    "a modified key press (Ctrl+Enter)": { kind: "key", button: null, modifiers: true }
  };

  for (const [name, press] of Object.entries(cases)) {
    assert.equal(detectNewTabAfterPress(entry({ tagName: "a", link: { target: "" }, ...press })), null, name);
  }
});

test("a press on a link or submit control that targets another tab produces nothing", () => {
  for (const target of ["_blank", "_BLANK", "results", "_unfencedTop"]) {
    assert.equal(detectNewTabAfterPress(entry({ tagName: "a", link: { target } })), null, `link ${target}`);
    assert.equal(
      detectNewTabAfterPress(entry({ tagName: "button", control: "button", submitTarget: target })),
      null,
      `submit ${target}`
    );
  }
});

test("a press on any other form control produces nothing", () => {
  for (const control of ["button", "input", "select", "textarea", "label", "summary", "option"]) {
    assert.equal(detectNewTabAfterPress(entry({ tagName: control, control })), null, control);
  }
  // A control inside a same-tab link still counts as a control.
  assert.equal(detectNewTabAfterPress(entry({ tagName: "span", control: "button", link: { target: "" } })), null);
});

test("the window is inclusive at its limit and nothing outside it counts", () => {
  assert.equal(NEW_TAB_PRESS_WINDOW_MS, 1000);
  assert.equal(detectNewTabAfterPress(entry({}, 0))?.severity, "medium");
  assert.equal(detectNewTabAfterPress(entry({}, NEW_TAB_PRESS_WINDOW_MS))?.severity, "medium");
  assert.equal(detectNewTabAfterPress(entry({}, NEW_TAB_PRESS_WINDOW_MS + 1)), null);
  assert.equal(detectNewTabAfterPress(entry({}, -1)), null);
});

test("a tab opened with no press recorded produces nothing", () => {
  assert.equal(detectNewTabAfterPress({ press: null, ageMs: null }), null);
});

test("malformed entries produce nothing rather than a guess", () => {
  const malformed = [
    undefined,
    null,
    {},
    entry({}, "35"),
    entry({}, Number.NaN),
    entry({ kind: "touch" }),
    entry({ kind: "key", button: 0 }),
    entry({ button: undefined }),
    entry({ modifiers: undefined }),
    entry({ tagName: null }),
    entry({ control: undefined }),
    entry({ link: undefined }),
    entry({ link: {} }),
    entry({ link: { target: 7 } })
  ];

  for (const value of malformed) {
    assert.equal(detectNewTabAfterPress(value), null, JSON.stringify(value));
  }
});

test("a scan's newTabs reach the rule, merged into one finding per page", () => {
  const findings = collectFindings({
    newTabs: [entry(), entry({ tagName: "a", link: { target: "" } }, 80), entry({ button: 2 }), { press: null, ageMs: null }]
  });

  assert.deepEqual(
    findings.map(({ type, severity, count }) => ({ type, severity, count })),
    [{ type: "new-tab-after-press", severity: "medium", count: 2 }]
  );
});

// Pop-up blocking (decision 0009 §5): when WebSentinel closed the tab, a
// reason says so and names the list. The severity doesn't change.
test("a tab WebSentinel closed as a pop-up says so, naming the list", () => {
  const closed = detectNewTabAfterPress({ ...entry(), closed: { list: "easylist" } });

  assert.equal(closed.severity, "medium");
  assert.deepEqual(closed.reasons.slice(2), [
    "This shows only the timing, not what opened the tab.",
    "WebSentinel closed that tab: its address is on EasyList's pop-up list."
  ]);

  for (const odd of [null, {}, { list: "unknown-list" }, { list: 3 }, "easylist"]) {
    assert.equal(detectNewTabAfterPress({ ...entry(), closed: odd }).reasons.length, 3, JSON.stringify(odd));
  }
  // A press the rule ignores still produces nothing, closed or not.
  assert.equal(detectNewTabAfterPress({ ...entry({ modifiers: true }), closed: { list: "easylist" } }), null);
});

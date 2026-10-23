// Tests for extension/detection/allow-pretext-rule.js (decision 0011 §6;
// Lesson 10.12.2 §5, "The Rule: Pairs Only").
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectAllowPretext } from "../extension/detection/allow-pretext-rule.js";
import { getSeverityWeight } from "../extension/risk/risk-engine.js";

const LURE = { tagName: "button", pretextLabels: ["continue-gate"], requestAfterPressMs: null };

test("an Allow button with pretext wording and no request seen is low, and says none was seen", () => {
  assert.deepEqual(detectAllowPretext(LURE, { notificationPermission: "default" }), {
    type: "notification-allow-pretext",
    severity: "low",
    score: getSeverityWeight("low"),
    reasons: [
      `It's a button labelled "Allow" or similar, such as "Turn on notifications".`,
      'Text near it says something like "to continue", "to watch" or "to unlock".',
      "This site doesn't have permission to show you notifications.",
      "WebSentinel didn't see this page ask to show notifications after it was pressed."
    ],
    count: 1
  });
});

test("a pair, never a phrase: no pretext label, no finding", () => {
  assert.equal(detectAllowPretext({ ...LURE, pretextLabels: [] }, {}), null);
  assert.equal(detectAllowPretext({ ...LURE, pretextLabels: ["cookie"] }, {}), null, "an unknown label is no label");
  for (const observation of [null, undefined, "button", { tagName: "button" }]) {
    assert.equal(detectAllowPretext(observation, {}), null, JSON.stringify(observation));
  }
});

test("a request within a second of a press on it makes it medium", () => {
  const finding = detectAllowPretext({ ...LURE, requestAfterPressMs: 12 }, { notificationPermission: "granted" });

  assert.equal(finding.severity, "medium");
  assert.equal(finding.score, getSeverityWeight("medium"));
  assert.deepEqual(finding.reasons.slice(2), [
    "When it was pressed earlier, this page asked to show you notifications within 12 ms.",
    "This site already has permission to show you notifications."
  ]);
});

test("a request later than the window is stated, and stays low", () => {
  const finding = detectAllowPretext({ ...LURE, requestAfterPressMs: 4200 }, {});
  assert.equal(finding.severity, "low");
  assert.deepEqual(finding.reasons.slice(2), ["When it was pressed earlier, this page asked to show you notifications 4.2 seconds later."]);
});

test("a link is named as a link, and each label has its own reason", () => {
  const finding = detectAllowPretext({ tagName: "a", pretextLabels: ["download", "verification"], requestAfterPressMs: null }, {});
  assert.deepEqual(finding.reasons.slice(0, 3), [
    `It's a link labelled "Allow" or similar, such as "Turn on notifications".`,
    "Text near it mentions downloading.",
    `Text near it mentions proving you're human (a CAPTCHA, "not a robot").`
  ]);
});

test("a malformed request time reads as none seen", () => {
  for (const requestAfterPressMs of [-5, "12", NaN, undefined]) {
    const finding = detectAllowPretext({ ...LURE, requestAfterPressMs }, {});
    assert.equal(finding.severity, "low", String(requestAfterPressMs));
    assert.match(finding.reasons.at(-1), /didn't see/);
  }
});

// Tests for extension/detection/notification-request-rule.js (decision 0011
// §4) and the wording it shares (detection/notification-words.js).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectNotificationRequest } from "../extension/detection/notification-request-rule.js";
import { NOTIFICATION_PRESS_WINDOW_MS, permissionReason } from "../extension/detection/notification-words.js";
import { getSeverityWeight } from "../extension/risk/risk-engine.js";

const ON_LOAD = { atMs: 2104, count: 1, press: null, ageMs: null, allowControl: null };
const afterPress = (fields = {}) => ({
  atMs: 5040,
  count: 1,
  press: { kind: "pointer", tagName: "button", control: "button" },
  ageMs: 40,
  allowControl: null,
  ...fields
});
const LURE = { tagName: "button", pretextLabels: ["continue-gate"] };

test("asking before any press is low, and says when", () => {
  const finding = detectNotificationRequest(ON_LOAD, { notificationPermission: "default" });

  assert.deepEqual(finding, {
    type: "notification-permission-request",
    severity: "low",
    score: getSeverityWeight("low"),
    reasons: [
      "This page asked to show you notifications 2.1 seconds after it opened.",
      "That was before any click or key press on it.",
      "This site doesn't have permission to show you notifications."
    ],
    count: 1
  });
});

test("count is how many calls the entry stands for", () => {
  assert.equal(detectNotificationRequest({ ...ON_LOAD, count: 5 }, {}).count, 5);
  for (const count of [0, -1, 1.5, "3", undefined]) {
    assert.equal(detectNotificationRequest({ ...ON_LOAD, count }, {}).count, 1, String(count));
  }
});

test("asking right after a click names what was clicked, as timing, not cause", () => {
  const { severity, reasons } = detectNotificationRequest(afterPress(), {});

  assert.equal(severity, "low");
  assert.deepEqual(reasons, ["This page asked to show you notifications within 40 ms of a click on a button."]);
  assert.doesNotMatch(reasons.join(" "), /because|caused/i);

  const onText = detectNotificationRequest(afterPress({ press: { kind: "pointer", tagName: "p", control: null } }), {});
  assert.match(onText.reasons[0], /a click on some text\.$/);

  const key = detectNotificationRequest(afterPress({ press: { kind: "key", tagName: "body", control: null } }), {});
  assert.match(key.reasons[0], /within 40 ms of a key press on this page\.$/);
});

test("right after a press on an Allow button with pretext wording is medium, with each fact", () => {
  const finding = detectNotificationRequest(afterPress({ allowControl: { tagName: "button", pretextLabels: ["verification", "continue-gate"] } }), {
    notificationPermission: "granted"
  });

  assert.equal(finding.severity, "medium");
  assert.equal(finding.score, getSeverityWeight("medium"));
  assert.deepEqual(finding.reasons, [
    "This page asked to show you notifications within 40 ms of a click on a button.",
    'That button is labelled "Allow" or similar.',
    `Text near it mentions proving you're human (a CAPTCHA, "not a robot").`,
    'Text near it says something like "to continue", "to watch" or "to unlock".',
    "This site already has permission to show you notifications."
  ]);
});

test("an Allow link, and a key press on an Allow control, are named as such", () => {
  const link = detectNotificationRequest(afterPress({ allowControl: { tagName: "a", pretextLabels: ["download"] } }), {});
  assert.match(link.reasons[0], /a click on a link\.$/);
  assert.equal(link.reasons[1], 'That link is labelled "Allow" or similar.');

  const key = detectNotificationRequest(afterPress({ press: { kind: "key", tagName: "button", control: "button" }, allowControl: LURE }), {});
  assert.match(key.reasons[0], /a key press on a button\.$/);
  assert.equal(key.severity, "medium");
});

test("an Allow button without pretext wording stays low", () => {
  const finding = detectNotificationRequest(afterPress({ allowControl: { tagName: "button", pretextLabels: [] } }), {});
  assert.equal(finding.severity, "low");
  assert.deepEqual(finding.reasons.slice(1), ['That button is labelled "Allow" or similar.']);
});

test("unknown labels are ignored", () => {
  const finding = detectNotificationRequest(afterPress({ allowControl: { tagName: "button", pretextLabels: ["cookie", "__proto__"] } }), {});
  assert.equal(finding.severity, "low");
});

test("the window ends at one second: later, it says how long after the last press, and stays low", () => {
  assert.equal(NOTIFICATION_PRESS_WINDOW_MS, 1000);
  assert.equal(detectNotificationRequest(afterPress({ ageMs: 1000, allowControl: LURE }), {}).severity, "medium");

  const late = detectNotificationRequest(afterPress({ ageMs: 1001, allowControl: LURE }), {});
  assert.equal(late.severity, "low");
  assert.deepEqual(late.reasons, ["This page asked to show you notifications 1.0 seconds after the last click on it."]);

  const lateKey = detectNotificationRequest(afterPress({ ageMs: 12000, press: { kind: "key", tagName: "body", control: null } }), {});
  assert.deepEqual(lateKey.reasons, ["This page asked to show you notifications 12.0 seconds after the last key press on it."]);
});

test("the permission line: two wordings, and none when unknown", () => {
  assert.equal(permissionReason("granted"), "This site already has permission to show you notifications.");
  assert.equal(permissionReason("denied"), "This site doesn't have permission to show you notifications.");
  assert.equal(permissionReason("default"), "This site doesn't have permission to show you notifications.");
  for (const value of [null, undefined, "", "prompt", 1]) {
    assert.equal(permissionReason(value), null, String(value));
  }
  assert.equal(detectNotificationRequest(ON_LOAD, {}).reasons.length, 2);
  assert.equal(detectNotificationRequest(ON_LOAD, undefined).reasons.length, 2);
});

test("malformed entries produce nothing, or are read defensively", () => {
  for (const entry of [null, undefined, "x", {}, { atMs: -1 }, { atMs: "5" }, { atMs: NaN }]) {
    assert.equal(detectNotificationRequest(entry, {}), null, JSON.stringify(entry));
  }
  // A press with no usable age reads as no press.
  assert.match(detectNotificationRequest(afterPress({ ageMs: "40" }), {}).reasons[1], /before any click/);
});

test("no reason judges the page", () => {
  const all = [
    detectNotificationRequest(ON_LOAD, { notificationPermission: "granted" }),
    detectNotificationRequest(afterPress({ allowControl: { tagName: "button", pretextLabels: ["download", "verification", "continue-gate"] } }), {})
  ].flatMap((finding) => finding.reasons);
  for (const reason of all) {
    assert.doesNotMatch(reason, /\b(malicious|dangerous|unsafe|safe|scam|trick|attack|spam)\b/i, reason);
  }
});

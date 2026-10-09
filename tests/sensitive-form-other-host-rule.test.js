// Unit tests for extension/detection/sensitive-form-other-host-rule.js.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSensitiveFormOtherHost } from "../extension/detection/sensitive-form-other-host-rule.js";

const PAGE = { page: { host: "www.site.example", protocol: "https:" } };

function form({ action, category = "cross-origin", hasPasswordField = true, method = "post" }) {
  return {
    action,
    method,
    target: "",
    controlCount: 2,
    hasPasswordField,
    destination: { category, isHttp: category !== "special-scheme", sameOrigin: category === "same-origin" }
  };
}

test("a password form posting to an unrelated host is medium and names both hosts", () => {
  const result = detectSensitiveFormOtherHost(form({ action: "https://collector.example/post" }), PAGE);

  assert.equal(result.type, "sensitive-form-other-host");
  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.deepEqual(result.reasons, [
    `The form declares a password field, and its action resolves to "collector.example", not to this page's host "www.site.example".`
  ]);
});

test("a form without a password field is not reported", () => {
  assert.equal(
    detectSensitiveFormOtherHost(form({ action: "https://collector.example/", hasPasswordField: false }), PAGE),
    null
  );
});

test("same-origin and related-host forms are not reported", () => {
  assert.equal(detectSensitiveFormOtherHost(form({ action: "https://www.site.example/login", category: "same-origin" }), PAGE), null);
  // www.site.example -> login.site.example: related once "www." is set aside.
  assert.equal(detectSensitiveFormOtherHost(form({ action: "https://login.site.example/session" }), PAGE), null);
  assert.equal(detectSensitiveFormOtherHost(form({ action: "https://site.example/session" }), PAGE), null);
});

test("the lookalike-suffix construction is still reported", () => {
  const result = detectSensitiveFormOtherHost(form({ action: "https://site.example.collector.example/" }), PAGE);

  assert.equal(result.severity, "medium");
});

// Recorded limitation: sibling subdomains need the public suffix list to
// tell apart from unrelated hosts, so they are reported.
test("sibling subdomains are reported -- a known source of findings on multi-host sites", () => {
  const shopPage = { page: { host: "shop.site.example", protocol: "https:" } };

  assert.notEqual(detectSensitiveFormOtherHost(form({ action: "https://login.site.example/" }), shopPage), null);
});

test("non-http destinations, dialog forms, and missing page context are skipped", () => {
  assert.equal(detectSensitiveFormOtherHost(form({ action: "javascript:void(0)", category: "special-scheme" }), PAGE), null);
  assert.equal(detectSensitiveFormOtherHost(form({ action: "https://collector.example/", method: "dialog" }), PAGE), null);
  assert.equal(detectSensitiveFormOtherHost(form({ action: "https://collector.example/" }), undefined), null);
  assert.equal(
    detectSensitiveFormOtherHost(form({ action: "https://collector.example/" }), { page: { host: "", protocol: "file:" } }),
    null
  );
  assert.equal(detectSensitiveFormOtherHost(undefined, PAGE), null);
});

function submitter(action, method = "post", category = "cross-origin") {
  return { action, method, destination: { category, isHttp: true, sameOrigin: category === "same-origin" } };
}

// The evasion formaction makes possible: the form's own action points home,
// the button sends it elsewhere.
test("a formaction to another host is reported even when the form's action is same-origin", () => {
  const result = detectSensitiveFormOtherHost(
    {
      ...form({ action: "https://www.site.example/login", category: "same-origin" }),
      submitters: [submitter("https://collector.example/post")]
    },
    PAGE
  );

  assert.equal(result.severity, "medium");
  assert.deepEqual(result.reasons, [
    `The form declares a password field, and one of its submit buttons sends it to "collector.example", not to this page's host "www.site.example".`
  ]);
});

test("button overrides to related hosts, or with formmethod=dialog, are not reported", () => {
  const sameSite = { ...form({ action: "https://www.site.example/login", category: "same-origin" }) };

  assert.equal(
    detectSensitiveFormOtherHost({ ...sameSite, submitters: [submitter("https://login.site.example/")] }, PAGE),
    null
  );
  assert.equal(
    detectSensitiveFormOtherHost({ ...sameSite, submitters: [submitter("https://collector.example/", "dialog")] }, PAGE),
    null
  );
});

// Lesson 10.11.3 §5: password, payment-card and one-time-code fields all
// trigger the finding (added 2026-10-09).
test("payment-card and one-time-code forms are reported, and the reason names what's declared", () => {
  const card = detectSensitiveFormOtherHost(
    { ...form({ action: "https://pay.example/charge", hasPasswordField: false }), hasPaymentCardField: true },
    PAGE
  );
  const code = detectSensitiveFormOtherHost(
    { ...form({ action: "https://verify.example/otp", hasPasswordField: false }), hasOneTimeCodeField: true },
    PAGE
  );
  const all = detectSensitiveFormOtherHost(
    { ...form({ action: "https://collector.example/" }), hasPaymentCardField: true, hasOneTimeCodeField: true },
    PAGE
  );

  assert.deepEqual(card.reasons, [
    `The form declares a payment-card field, and its action resolves to "pay.example", not to this page's host "www.site.example".`
  ]);
  assert.match(code.reasons[0], /^The form declares a one-time-code field, and its action resolves to "verify\.example"/);
  assert.match(
    all.reasons[0],
    /^The form declares a password field, a payment-card field and a one-time-code field, and its action/
  );
  assert.deepEqual([card.severity, code.severity, all.severity], ["medium", "medium", "medium"]);
});

test("email, username or phone fields alone don't trigger it", () => {
  assert.equal(
    detectSensitiveFormOtherHost(
      { ...form({ action: "https://newsletter.example/", hasPasswordField: false }), hasPaymentCardField: false, hasOneTimeCodeField: false },
      PAGE
    ),
    null
  );
});

// Unit tests for extension/detection/unencrypted-form-rule.js.
// Fixtures use scanForms()'s shape. Loopback exemptions follow MDN's
// Secure Contexts list of potentially trustworthy hosts (cited in the rule).
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectUnencryptedFormSubmission } from "../extension/detection/unencrypted-form-rule.js";

function form({ action, method = "post", hasPasswordField = false }) {
  return {
    action,
    method,
    target: "",
    controlCount: 2,
    hasPasswordField,
    destination: { category: "cross-origin", isHttp: true, sameOrigin: false }
  };
}

test("an https form produces no finding", () => {
  assert.equal(detectUnencryptedFormSubmission(form({ action: "https://login.example/session" })), null);
});

test("an http form without a password field is medium", () => {
  const result = detectUnencryptedFormSubmission(form({ action: "http://newsletter.example/subscribe" }));

  assert.equal(result.type, "unencrypted-form-submission");
  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.deepEqual(result.reasons, [
    "The form sends what's typed into it to newsletter.example over an unencrypted connection (http:)."
  ]);
});

test("an http form with a password field is high and says why", () => {
  const result = detectUnencryptedFormSubmission(
    form({ action: "http://login.example:8080/session", hasPasswordField: true })
  );

  assert.equal(result.severity, "high");
  assert.deepEqual(result.reasons, [
    "The form sends what's typed into it to login.example:8080 over an unencrypted connection (http:).",
    "The form has a field marked for a password."
  ]);
});

test("loopback destinations are exempt, as browsers treat them as secure", () => {
  for (const action of [
    "http://localhost:8000/login",
    "http://LOCALHOST/login",
    "http://localhost./login",
    "http://app.localhost/login",
    "http://127.0.0.1/login",
    "http://127.10.20.30:3000/login",
    "http://[::1]:8080/login"
  ]) {
    assert.equal(
      detectUnencryptedFormSubmission(form({ action, hasPasswordField: true })),
      null,
      `unexpected finding for ${action}`
    );
  }
});

test("hosts that merely resemble loopback are not exempt", () => {
  for (const action of ["http://localhost.example/login", "http://127.0.0.1.example/login", "http://128.0.0.1/login"]) {
    assert.notEqual(detectUnencryptedFormSubmission(form({ action })), null, `expected a finding for ${action}`);
  }
});

test("dialog forms submit nothing and are skipped", () => {
  assert.equal(
    detectUnencryptedFormSubmission(form({ action: "http://login.example/", method: "dialog", hasPasswordField: true })),
    null
  );
});

test("missing or unparseable actions are not a crash", () => {
  assert.equal(detectUnencryptedFormSubmission(form({ action: null })), null);
  assert.equal(detectUnencryptedFormSubmission(form({ action: "not a url" })), null);
  assert.equal(detectUnencryptedFormSubmission(undefined), null);
});

// Submit buttons can override the form's action or method (form-scanner.js
// records them as `submitters`); every submission is checked.
function submitter(action, method = "post") {
  const category = action.startsWith("http") ? "cross-origin" : "special-scheme";
  return { action, method, destination: { category, isHttp: category === "cross-origin", sameOrigin: false } };
}

test("an http formaction behind a harmless https action is reported, and says it's a button", () => {
  const result = detectUnencryptedFormSubmission({
    ...form({ action: "https://site.example/login", hasPasswordField: true }),
    submitters: [submitter("http://collector.example/post")]
  });

  assert.equal(result.severity, "high");
  assert.deepEqual(result.reasons, [
    "One of the form's buttons sends it to collector.example over an unencrypted connection (http:).",
    "The form has a field marked for a password."
  ]);
});

test("a button with formmethod=dialog sends nothing and is ignored", () => {
  assert.equal(
    detectUnencryptedFormSubmission({
      ...form({ action: "https://site.example/login" }),
      submitters: [submitter("http://collector.example/post", "dialog")]
    }),
    null
  );
});

// The per-submission method check cuts both ways: a dialog form whose button
// switches to post does transmit.
test("a dialog form whose button overrides the method to post is checked", () => {
  const result = detectUnencryptedFormSubmission({
    ...form({ action: "http://collector.example/post", method: "dialog" }),
    submitters: [submitter("http://collector.example/post", "post")]
  });

  assert.equal(result.severity, "medium");
});

test("the form's own http action and a button's are both listed, once each", () => {
  const result = detectUnencryptedFormSubmission({
    ...form({ action: "http://a.example/" }),
    submitters: [submitter("http://b.example/"), submitter("http://b.example/")]
  });

  assert.deepEqual(result.reasons, [
    "The form sends what's typed into it to a.example over an unencrypted connection (http:).",
    "One of the form's buttons sends it to b.example over an unencrypted connection (http:)."
  ]);
});

// Lesson 10.11.3 §4: "An http: page submitting to http: is not flagged,
// because the page's own transport is a separate question." Decided
// 2026-10-06; a password field is still reported on any page.
const httpPage = { page: { host: "site.example", protocol: "http:" } };
const httpsPage = { page: { host: "site.example", protocol: "https:" } };

test("on an http: page, an http form without a password field is not reported", () => {
  assert.equal(detectUnencryptedFormSubmission(form({ action: "http://newsletter.example/subscribe" }), httpPage), null);
});

test("on an https: page, an http form without a password field is medium", () => {
  assert.equal(
    detectUnencryptedFormSubmission(form({ action: "http://newsletter.example/subscribe" }), httpsPage).severity,
    "medium"
  );
});

test("an http password form is high on either kind of page", () => {
  const passwordForm = form({ action: "http://login.example/session", hasPasswordField: true });

  assert.equal(detectUnencryptedFormSubmission(passwordForm, httpPage).severity, "high");
  assert.equal(detectUnencryptedFormSubmission(passwordForm, httpsPage).severity, "high");
});

test("on an http: page, a button's http override without a password field is not reported either", () => {
  assert.equal(
    detectUnencryptedFormSubmission(
      { ...form({ action: "https://site.example/subscribe" }), submitters: [submitter("http://collector.example/post")] },
      httpPage
    ),
    null
  );
});

// Payment-card and one-time-code fields are treated like a password field
// (Lesson 10.11.3 §5; added 2026-10-09): HIGH, on any page.
test("a payment-card or one-time-code form over http is high on either kind of page", () => {
  const cardForm = { ...form({ action: "http://pay.example/charge" }), hasPaymentCardField: true };
  const codeForm = { ...form({ action: "http://verify.example/otp" }), hasOneTimeCodeField: true };

  for (const context of [httpPage, httpsPage]) {
    assert.equal(detectUnencryptedFormSubmission(cardForm, context).severity, "high");
    assert.equal(detectUnencryptedFormSubmission(codeForm, context).severity, "high");
  }
  assert.deepEqual(detectUnencryptedFormSubmission(cardForm, httpPage).reasons, [
    "The form sends what's typed into it to pay.example over an unencrypted connection (http:).",
    "The form has a field marked for a card number."
  ]);
  assert.equal(detectUnencryptedFormSubmission(codeForm, httpPage).reasons[1], "The form has a field marked for a one-time code.");
});

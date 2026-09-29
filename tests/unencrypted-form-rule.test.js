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
    "The form submits to newsletter.example over http:, which is not encrypted."
  ]);
});

test("an http form with a password field is high and says why", () => {
  const result = detectUnencryptedFormSubmission(
    form({ action: "http://login.example:8080/session", hasPasswordField: true })
  );

  assert.equal(result.severity, "high");
  assert.deepEqual(result.reasons, [
    "The form submits to login.example:8080 over http:, which is not encrypted.",
    "The form contains a password field."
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

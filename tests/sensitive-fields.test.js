// Unit tests for extension/detection/sensitive-fields.js.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { describeSensitiveFields } from "../extension/detection/sensitive-fields.js";

test("names each declared kind, joined the way a sentence reads", () => {
  assert.equal(describeSensitiveFields({ hasPasswordField: true }), "a field marked for a password");
  assert.equal(
    describeSensitiveFields({ hasPasswordField: true, hasOneTimeCodeField: true }),
    "a field marked for a password and a field marked for a one-time code"
  );
  assert.equal(
    describeSensitiveFields({ hasPasswordField: true, hasPaymentCardField: true, hasOneTimeCodeField: true }),
    "a field marked for a password, a field marked for a card number and a field marked for a one-time code"
  );
});

test("nothing declared, or no form, is null", () => {
  assert.equal(describeSensitiveFields({}), null);
  assert.equal(describeSensitiveFields({ hasPasswordField: false, hasPaymentCardField: false }), null);
  assert.equal(describeSensitiveFields(undefined), null);
});

// Only a real true counts: an observation from an older scanner, or a
// malformed one, must not name a field it doesn't have.
test("only boolean true counts as declared", () => {
  assert.equal(describeSensitiveFields({ hasPasswordField: "yes", hasPaymentCardField: 1 }), null);
});

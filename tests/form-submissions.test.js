// Unit tests for extension/detection/form-submissions.js.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { formSubmissions } from "../extension/detection/form-submissions.js";

const destination = { category: "cross-origin", isHttp: true, sameOrigin: false };

test("the form's own action comes first, then each overriding submitter", () => {
  const submissions = formSubmissions({
    action: "https://a.example/",
    method: "post",
    destination,
    submitters: [{ action: "https://b.example/", method: "get", destination }]
  });

  assert.deepEqual(
    submissions.map(({ action, viaSubmitButton }) => [action, viaSubmitButton]),
    [
      ["https://a.example/", false],
      ["https://b.example/", true]
    ]
  );
});

test("dialog submissions are dropped individually, not per form", () => {
  const submissions = formSubmissions({
    action: "https://a.example/",
    method: "dialog",
    destination,
    submitters: [
      { action: "https://b.example/", method: "post", destination },
      { action: "https://c.example/", method: "dialog", destination }
    ]
  });

  assert.deepEqual(submissions.map((submission) => submission.action), ["https://b.example/"]);
});

test("a form observation without submitters is just its own action", () => {
  assert.equal(formSubmissions({ action: "https://a.example/", method: "get", destination }).length, 1);
});

// Unit tests for extension/risk/risk-engine.js.
//
// Uses Node's built-in test runner (node:test) and assert module -- no npm
// dependency, consistent with the project's "no build step" scope
// (docs/architecture.md, CLAUDE.md's Style section). risk-engine.js is a
// pure function over plain data (Findings in, {score, contributions} out),
// with no DOM dependency, so it can be tested directly under Node without
// a browser -- this is exactly the case docs/architecture.md flagged as
// the first module worth unit-testing this way.
//
// Run with: node --test "tests/**/*.test.js"
//
// Cases mirror Lesson 10.5.2's own worked examples (§6, "Testing With
// Hand-Built Findings", and §8's stretch exercise)
// so a reviewer can check this file against the lesson directly.

import { test } from "node:test";
import assert from "node:assert/strict";
import { calculateRisk } from "../extension/risk/risk-engine.js";

test("no findings produces a score of 0", () => {
  const result = calculateRisk([]);

  assert.equal(result.score, 0);
  assert.deepEqual(result.contributions, []);
});

test("a single low-severity finding scores 10", () => {
  const result = calculateRisk([{ type: "example", severity: "low" }]);

  assert.equal(result.score, 10);
});

test("a single medium-severity finding scores 25", () => {
  const result = calculateRisk([{ type: "example", severity: "medium" }]);

  assert.equal(result.score, 25);
});

test("a single high-severity finding scores 40", () => {
  const result = calculateRisk([{ type: "example", severity: "high" }]);

  assert.equal(result.score, 40);
});

test("low + medium + high sums to 75", () => {
  const result = calculateRisk([
    { type: "a", severity: "low" },
    { type: "b", severity: "medium" },
    { type: "c", severity: "high" }
  ]);

  assert.equal(result.score, 75);
});

test("medium + high sums to 65", () => {
  const result = calculateRisk([
    { type: "a", severity: "medium" },
    { type: "b", severity: "high" }
  ]);

  assert.equal(result.score, 65);
});

test("score saturates at 100 rather than exceeding it", () => {
  // 3 x high = 120 raw, which must be capped at MAX_SCORE (Lesson 10.5.2 §3, "Weighting and Bounding").
  const result = calculateRisk([
    { type: "a", severity: "high" },
    { type: "b", severity: "high" },
    { type: "c", severity: "high" }
  ]);

  assert.equal(result.score, 100);
  // Saturation caps the score, but the underlying evidence must still be
  // visible -- three contributions, not a collapsed/lost total (§3, §4).
  assert.equal(result.contributions.length, 3);
});

test("an unrecognized severity contributes 0 instead of throwing", () => {
  // "An unexpected severity value should never produce a broken score,
  // just a zero contribution" (Lesson 10.5.2 §4).
  const result = calculateRisk([{ type: "malformed", severity: "critical" }]);

  assert.equal(result.score, 0);
  assert.equal(result.contributions[0].points, 0);
});

test("contributions preserve each finding's type, severity, and points", () => {
  const result = calculateRisk([
    { type: "suspicious-url", severity: "medium" },
    { type: "possible-click-interception", severity: "high" }
  ]);

  assert.deepEqual(result.contributions, [
    { type: "suspicious-url", severity: "medium", points: 25 },
    { type: "possible-click-interception", severity: "high", points: 40 }
  ]);
});

test("the score is deterministic for the same input", () => {
  const findings = [
    { type: "a", severity: "low" },
    { type: "b", severity: "high" }
  ];

  const first = calculateRisk(findings);
  const second = calculateRisk(findings);

  assert.equal(first.score, second.score);
});

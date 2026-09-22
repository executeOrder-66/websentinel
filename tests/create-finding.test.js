// Unit tests for extension/detection/create-finding.js.
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { createFinding } from "../extension/detection/create-finding.js";

test("createFinding assembles all four fields in the documented shape", () => {
  const finding = createFinding(
    "suspicious-destination",
    "high",
    40,
    ["Interaction destination is unexpected"]
  );

  assert.deepEqual(finding, {
    type: "suspicious-destination",
    severity: "high",
    score: 40,
    reasons: ["Interaction destination is unexpected"]
  });
});

test("createFinding preserves a multi-reason array in order", () => {
  const reasons = [
    "Interaction destination is unexpected",
    "Destination uses an unusual URL scheme",
    "Destination differs from the visible interaction context"
  ];

  const finding = createFinding("suspicious-destination", "high", 40, reasons);

  assert.deepEqual(finding.reasons, reasons);
});

test("createFinding does not add fields beyond type/severity/score/reasons", () => {
  const finding = createFinding("example", "low", 10, []);

  assert.deepEqual(Object.keys(finding).sort(), [
    "reasons",
    "score",
    "severity",
    "type"
  ]);
});

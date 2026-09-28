// Unit tests for extension/detection/create-finding.js.
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { createFinding } from "../extension/detection/create-finding.js";

test("createFinding assembles the documented shape", () => {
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
    reasons: ["Interaction destination is unexpected"],
    count: 1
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

test("createFinding does not add fields beyond the documented five", () => {
  const finding = createFinding("example", "low", 10, []);

  assert.deepEqual(Object.keys(finding).sort(), [
    "count",
    "reasons",
    "score",
    "severity",
    "type"
  ]);
});

// A rule examining one element should not have to think about counting --
// that only matters once aggregation merges findings.
test("count defaults to 1 when a rule does not pass one", () => {
  const finding = createFinding("example", "low", 10, []);

  assert.equal(finding.count, 1);
});

test("an explicit count is preserved for aggregated findings", () => {
  const finding = createFinding("example", "medium", 25, ["Some evidence"], 12);

  assert.equal(finding.count, 12);
});

// Unit tests for extension/detection/aggregate-findings.js.
//
// The behaviour under test is the fix for the saturation problem described
// in that module's header: per-element Findings collapse to one per type so
// a page with hundreds of matching links cannot pin the risk score at its
// cap. See docs/phases.md's 2026-09-29 smoke test for where that came from.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { aggregateFindings } from "../extension/detection/aggregate-findings.js";
import { createFinding } from "../extension/detection/create-finding.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

test("an empty finding list aggregates to an empty list", () => {
  assert.deepEqual(aggregateFindings([]), []);
});

test("a missing finding list is treated as empty, not a crash", () => {
  assert.deepEqual(aggregateFindings(undefined), []);
});

test("a single finding passes through with its count intact", () => {
  const result = aggregateFindings([
    createFinding("suspicious-url-structure", "low", 10, ["Evidence A"])
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].count, 1);
  assert.equal(result[0].severity, "low");
  assert.deepEqual(result[0].reasons, ["Evidence A"]);
});

test("same-type findings merge into one entry whose count sums", () => {
  const result = aggregateFindings([
    createFinding("suspicious-url-structure", "low", 10, ["Evidence A"]),
    createFinding("suspicious-url-structure", "low", 10, ["Evidence A"]),
    createFinding("suspicious-url-structure", "low", 10, ["Evidence A"])
  ]);

  assert.equal(result.length, 1);
  assert.equal(result[0].count, 3);
});

test("different types stay separate, in first-seen order", () => {
  const result = aggregateFindings([
    createFinding("type-b", "low", 10, ["B"]),
    createFinding("type-a", "low", 10, ["A"]),
    createFinding("type-b", "low", 10, ["B"])
  ]);

  assert.deepEqual(result.map((f) => f.type), ["type-b", "type-a"]);
  assert.deepEqual(result.map((f) => f.count), [2, 1]);
});

test("the merged severity is the highest seen, not the first or an average", () => {
  const result = aggregateFindings([
    createFinding("suspicious-url-structure", "low", 10, ["Weak"]),
    createFinding("suspicious-url-structure", "high", 40, ["Strong"]),
    createFinding("suspicious-url-structure", "low", 10, ["Weak"])
  ]);

  assert.equal(result[0].severity, "high");
  assert.equal(result[0].score, 40);
});

test("identical reasons are deduplicated but distinct evidence is kept", () => {
  const result = aggregateFindings([
    createFinding("suspicious-url-structure", "low", 10, [
      "The destination hostname is unusually long."
    ]),
    createFinding("suspicious-url-structure", "low", 10, [
      "The destination hostname is unusually long."
    ]),
    createFinding("suspicious-url-structure", "medium", 25, [
      "The destination hostname is unusually long.",
      "The address names a port (8080), which ordinary site addresses usually don't."
    ])
  ]);

  assert.deepEqual(result[0].reasons, [
    "The destination hostname is unusually long.",
    "The address names a port (8080), which ordinary site addresses usually don't."
  ]);
  assert.equal(result[0].count, 3);
});

test("an unrecognized severity ranks below a known one rather than throwing", () => {
  const result = aggregateFindings([
    createFinding("suspicious-url-structure", "low", 10, ["Known"]),
    createFinding("suspicious-url-structure", "not-a-severity", 0, ["Unknown"])
  ]);

  assert.equal(result[0].severity, "low");
  assert.equal(result[0].score, 10);
});

test("aggregating does not mutate the findings it was given", () => {
  const original = createFinding("suspicious-url-structure", "low", 10, ["A"]);
  const other = createFinding("suspicious-url-structure", "high", 40, ["B"]);

  aggregateFindings([original, other]);

  assert.deepEqual(original.reasons, ["A"]);
  assert.equal(original.count, 1);
  assert.equal(original.severity, "low");
});

// The point of the whole module: this is the case that used to saturate.
test("forty low-severity findings of one type score 10, not the capped 100", () => {
  const findings = Array.from({ length: 40 }, () =>
    createFinding("suspicious-url-structure", "low", 10, ["Evidence A"])
  );

  const aggregated = aggregateFindings(findings);
  const risk = calculateRisk(aggregated);

  assert.equal(calculateRisk(findings).score, 100, "precondition: unaggregated saturates");
  assert.equal(aggregated.length, 1);
  assert.equal(risk.score, 10);
  assert.equal(aggregated[0].count, 40);
});

test("distinct types still accumulate, so a genuinely busy page still scores higher", () => {
  const risk = calculateRisk(
    aggregateFindings([
      createFinding("type-a", "high", 40, ["A"]),
      createFinding("type-b", "medium", 25, ["B"]),
      createFinding("type-c", "low", 10, ["C"])
    ])
  );

  assert.equal(risk.score, 75);
});

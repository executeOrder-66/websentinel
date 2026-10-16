// Checks on tests/fixtures/hiding-benchmark.html, decision 0006 §6's cost
// measurement. The timing itself only means something in a browser; this
// checks the page measures what the decision says and tells the person
// which state it ran in.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const html = readFileSync(new URL("./fixtures/hiding-benchmark.html", import.meta.url), "utf8");
const indexedCss = readFileSync(new URL("../extension/blocking/hiding/generic-indexed.css", import.meta.url), "utf8");

test("the page times insert and restyle over repeated runs, after a warm-up, and reports medians", () => {
  assert.match(html, /const ELEMENTS = 5000;/);
  assert.match(html, /const RUNS = 15;/);
  assert.match(html, /oneRun\(\); \/\/ warm-up, not counted/);
  assert.match(html, /median\(values\)/);
});

// The probe tells a run with the stylesheets from one without; it only
// works if a generic rule names its class.
test("the probe's class is named by a generic hiding rule", () => {
  assert.match(html, /probe\.className = "ad-slot-container"/);
  assert.ok(indexedCss.includes("\n.ad-slot-container { display: none !important; }\n"));
});

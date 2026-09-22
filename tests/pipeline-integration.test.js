// Integration test for the composition background/service-worker.js
// performs: run the detection rule across every link observation, collect
// the Findings, then feed them to the risk engine.
//
// This does NOT import service-worker.js itself -- that file registers a
// chrome.runtime.onMessage listener at module load time, and there is no
// `chrome` global under plain Node, so importing it would throw. Mocking
// the chrome API is more machinery than this project's "no build step, no
// test framework" scope calls for, especially for what is otherwise a very
// short, direct loop (see service-worker.js's collectFindings()). Instead,
// this test re-creates that same composition using the real, already-unit-
// tested exports (detectSuspiciousUrlStructure, calculateRisk) against a
// realistic multi-link scan result, to check the two modules combine
// correctly -- something Phase 6's isolated unit tests, by design, don't
// cover on their own.
//
// The service worker's actual message-passing glue still needs a real-
// Chrome smoke test (see CLAUDE.md) -- this test covers the pure-data
// composition underneath it.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSuspiciousUrlStructure } from "../extension/detection/url-structure-rule.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

// Same composition as service-worker.js's collectFindings().
function collectFindings(observations) {
  const findings = [];

  for (const link of observations.links) {
    const finding = detectSuspiciousUrlStructure(link);

    if (finding) {
      findings.push(finding);
    }
  }

  return findings;
}

test("a page with no flagged links produces zero findings and a score of 0", () => {
  const observations = {
    elementCount: 12,
    links: [
      {
        text: "Home",
        url: { href: "https://example.com/", protocol: "https:", hostname: "example.com" },
        destination: { category: "same-origin", isHttp: true, sameOrigin: true },
        signals: []
      }
    ],
    buttons: [],
    forms: [],
    iframes: []
  };

  const findings = collectFindings(observations);
  const risk = calculateRisk(findings);

  assert.deepEqual(findings, []);
  assert.equal(risk.score, 0);
});

test("a page mixing a clean link, a weak-signal link, and a javascript: link scores correctly", () => {
  const observations = {
    elementCount: 40,
    links: [
      {
        text: "About",
        url: { href: "https://example.com/about", protocol: "https:", hostname: "example.com" },
        destination: { category: "same-origin", isHttp: true, sameOrigin: true },
        signals: []
      },
      {
        text: "Internal tool",
        url: { href: "https://192.0.2.10/", protocol: "https:", hostname: "192.0.2.10" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: [
          {
            type: "ip-address-hostname",
            reason: "The destination uses an IPv4 address as its hostname."
          }
        ]
      },
      {
        text: "Continue",
        url: { href: "javascript:alert(1)", protocol: "javascript:", hostname: "" },
        destination: { category: "special-scheme", isHttp: false, sameOrigin: false },
        signals: [
          {
            type: "special-url-scheme",
            reason: "The destination uses the javascript: scheme."
          }
        ]
      }
    ],
    buttons: [],
    forms: [],
    iframes: []
  };

  const findings = collectFindings(observations);
  const risk = calculateRisk(findings);

  // One finding per flagged link; the clean link contributes nothing.
  assert.equal(findings.length, 2);
  assert.deepEqual(
    findings.map((f) => f.severity),
    ["low", "high"]
  );

  // low (10) + high (40) = 50, well under the cap, so no saturation here.
  assert.equal(risk.score, 50);
  assert.equal(risk.contributions.length, 2);
});

test("enough flagged links saturate the risk score at 100", () => {
  const flaggedLink = {
    text: "Suspicious",
    url: { href: "javascript:alert(1)", protocol: "javascript:", hostname: "" },
    destination: { category: "special-scheme", isHttp: false, sameOrigin: false },
    signals: [
      { type: "special-url-scheme", reason: "The destination uses the javascript: scheme." }
    ]
  };

  const observations = {
    elementCount: 10,
    links: [flaggedLink, flaggedLink, flaggedLink],
    buttons: [],
    forms: [],
    iframes: []
  };

  const findings = collectFindings(observations);
  const risk = calculateRisk(findings);

  // 3 x high (40) = 120 raw, capped at 100 -- but all 3 findings must
  // still be visible, per Lesson 10.5.2's saturation rule.
  assert.equal(findings.length, 3);
  assert.equal(risk.score, 100);
  assert.equal(risk.contributions.length, 3);
});

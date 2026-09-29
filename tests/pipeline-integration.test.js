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
// tested exports (the detection rules, aggregateFindings, calculateRisk)
// against a realistic multi-link scan result, to check the modules combine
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
import { detectTextDestinationMismatch } from "../extension/detection/text-destination-mismatch-rule.js";
import { detectDownloadIndicator } from "../extension/detection/download-indicator-rule.js";
import { detectNewTabOpenerAccess } from "../extension/detection/new-tab-opener-rule.js";
import { aggregateFindings } from "../extension/detection/aggregate-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

// Same composition as service-worker.js's collectFindings(): every link
// rule over every link, then aggregate to one Finding per type before
// scoring. Kept in step with that file's LINK_RULES list by hand -- if a
// rule is added there and not here, this test stops covering the real
// composition, which is the whole reason it exists.
const LINK_RULES = [
  detectSuspiciousUrlStructure,
  detectTextDestinationMismatch,
  detectDownloadIndicator,
  detectNewTabOpenerAccess
];

function collectFindings(observations) {
  const findings = [];

  for (const link of observations.links) {
    for (const rule of LINK_RULES) {
      const finding = rule(link);

      if (finding) {
        findings.push(finding);
      }
    }
  }

  return aggregateFindings(findings);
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

  // Both flagged links trip the same rule, so they aggregate into one
  // Finding carrying the higher of the two severities and a count of 2.
  // The clean link contributes nothing.
  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, "high");
  assert.equal(findings[0].count, 2);
  assert.deepEqual(findings[0].reasons, [
    "The destination uses an IPv4 address as its hostname.",
    "The destination uses the javascript: scheme."
  ]);

  // 40, not the 50 this asserted before aggregation landed. Both findings
  // share a type, so the type contributes its weight once. Until a second
  // detection rule exists, that also means the whole pipeline can only
  // return 0, 10, 25, or 40 -- see docs/phases.md.
  assert.equal(risk.score, 40);
  assert.equal(risk.contributions.length, 1);
});

test("repeated instances of one pattern no longer saturate the score", () => {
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

  // Before aggregation this asserted 3 findings and a capped score of 100.
  // That was the saturation problem, not a feature: three identical
  // javascript: links and thirty of them both read as 100, and so did a
  // page with three genuinely different serious problems. Now the type
  // contributes 40 once, and the magnitude lives in `count` where it can
  // be read separately from the severity.
  assert.equal(findings.length, 1);
  assert.equal(findings[0].count, 3);
  assert.equal(risk.score, 40);
  assert.equal(risk.contributions.length, 1);
});

// Two rules, two types, one page -- the case aggregation was built for and
// the first one the pipeline can actually produce now that a second rule
// exists.
test("findings of different types accumulate while each type counts once", () => {
  const observations = {
    elementCount: 60,
    links: [
      {
        text: "Home",
        url: { href: "https://example.com/", protocol: "https:", hostname: "example.com" },
        destination: { category: "same-origin", isHttp: true, sameOrigin: true },
        signals: []
      },
      {
        text: "paypal.com",
        url: { href: "https://evil.example/a", protocol: "https:", hostname: "evil.example" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: []
      },
      {
        text: "chase.com",
        url: { href: "https://evil.example/b", protocol: "https:", hostname: "evil.example" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: []
      },
      {
        text: "Continue",
        url: { href: "javascript:alert(1)", protocol: "javascript:", hostname: "" },
        destination: { category: "special-scheme", isHttp: false, sameOrigin: false },
        signals: [
          { type: "special-url-scheme", reason: "The destination uses the javascript: scheme." }
        ]
      }
    ],
    buttons: [],
    forms: [],
    iframes: []
  };

  const findings = collectFindings(observations);
  const risk = calculateRisk(findings);

  const byType = Object.fromEntries(findings.map((f) => [f.type, f]));

  assert.equal(findings.length, 2);
  assert.equal(byType["text-destination-mismatch"].count, 2);
  assert.equal(byType["text-destination-mismatch"].severity, "medium");
  assert.equal(byType["text-destination-mismatch"].reasons.length, 2);
  assert.equal(byType["suspicious-url-structure"].count, 1);
  assert.equal(byType["suspicious-url-structure"].severity, "high");

  // medium (25) + high (40) = 65. The two mismatching links contribute 25
  // between them, not 25 each.
  assert.equal(risk.score, 65);
});

test("a link can trip both rules at once and be counted under each type", () => {
  const observations = {
    elementCount: 5,
    links: [
      {
        text: "paypal.com",
        url: { href: "https://192.0.2.10:8080/", protocol: "https:", hostname: "192.0.2.10" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: [
          { type: "ip-address-hostname", reason: "The destination uses an IPv4 address as its hostname." },
          { type: "explicit-port", reason: "The destination uses port 8080." }
        ]
      }
    ],
    buttons: [],
    forms: [],
    iframes: []
  };

  const findings = collectFindings(observations);

  assert.deepEqual(findings.map((f) => f.type).sort(), [
    "suspicious-url-structure",
    "text-destination-mismatch"
  ]);
  assert.equal(calculateRisk(findings).score, 50);
});

test("all three rule types can contribute on one page, each counted once", () => {
  const observations = {
    elementCount: 30,
    links: [
      {
        text: "paypal.com",
        url: { href: "https://evil.example/", protocol: "https:", hostname: "evil.example", pathname: "/" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: []
      },
      {
        text: "Get the installer",
        url: { href: "https://other.example/setup.exe", protocol: "https:", hostname: "other.example", pathname: "/setup.exe" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: [],
        hasDownloadAttribute: false,
        downloadFilename: null
      },
      {
        text: "Also the installer",
        url: { href: "https://other.example/setup2.exe", protocol: "https:", hostname: "other.example", pathname: "/setup2.exe" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: [],
        hasDownloadAttribute: false,
        downloadFilename: null
      },
      {
        text: "Continue",
        url: { href: "javascript:void(0)", protocol: "javascript:", hostname: "", pathname: "void(0)" },
        destination: { category: "special-scheme", isHttp: false, sameOrigin: false },
        signals: [{ type: "special-url-scheme", reason: "The destination uses the javascript: scheme." }]
      }
    ],
    buttons: [],
    forms: [],
    iframes: []
  };

  const findings = collectFindings(observations);
  const byType = Object.fromEntries(findings.map((f) => [f.type, f]));

  assert.equal(findings.length, 3);
  assert.equal(byType["download-indicator-link"].count, 2);
  assert.equal(byType["download-indicator-link"].severity, "medium");

  // high (40) + medium (25) + medium (25) = 90 -- the first page shape in
  // this suite where distinct types, not repetition, drive the score up.
  assert.equal(calculateRisk(findings).score, 90);
});

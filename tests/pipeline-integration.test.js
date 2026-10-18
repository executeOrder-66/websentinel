// Integration test for the composition the service worker performs: every
// detection rule across every link observation, aggregation to one Finding
// per type, then the risk engine.
//
// Imports the real collectFindings() from detection/collect-findings.js --
// the same function service-worker.js calls. Earlier revisions of this file
// kept a hand-written copy of that loop, because service-worker.js itself
// can't be imported under Node (it registers chrome.runtime listeners at
// load time). Moving the loop into detection/ removed the need for a copy
// that could silently drift.
//
// The message-passing glue in service-worker.js is still only covered by
// the browser smoke tests recorded in docs/phases.md.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { collectFindings } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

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

test("a page mixing a clean link, a single-signal link, and a code-running javascript: link scores correctly", () => {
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
            reason: "The link goes to a numeric address (192.0.2.10) instead of a named site."
          }
        ]
      },
      {
        text: "Continue",
        url: { href: "javascript:alert(1)", protocol: "javascript:", hostname: "", pathname: "alert(1)" },
        destination: { category: "special-scheme", isHttp: false, sameOrigin: false },
        signals: [
          {
            type: "special-url-scheme",
            reason: "The link isn't an ordinary web address: it starts with \"javascript:\"."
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

  // The lone IP-address signal no longer produces a finding (Lesson 10.5.1
  // §4; decided 2026-10-03), and the clean link contributes nothing. Only
  // the javascript: link that runs code remains.
  assert.equal(findings.length, 1);
  assert.equal(findings[0].severity, "high");
  assert.equal(findings[0].count, 1);
  assert.deepEqual(findings[0].reasons, [
    "The link isn't an ordinary web address: it starts with \"javascript:\".",
    "Clicking it would run code on this page instead of opening a page."
  ]);

  assert.equal(risk.score, 40);
  assert.equal(risk.contributions.length, 1);
});

test("repeated instances of one pattern no longer saturate the score", () => {
  const flaggedLink = {
    text: "Suspicious",
    url: { href: "javascript:alert(1)", protocol: "javascript:", hostname: "" },
    destination: { category: "special-scheme", isHttp: false, sameOrigin: false },
    signals: [
      { type: "special-url-scheme", reason: "The link isn't an ordinary web address: it starts with \"javascript:\"." }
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
          { type: "special-url-scheme", reason: "The link isn't an ordinary web address: it starts with \"javascript:\"." }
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
          { type: "ip-address-hostname", reason: "The link goes to a numeric address (192.0.2.10) instead of a named site." },
          { type: "explicit-port", reason: "The address names a port (8080), which ordinary site addresses usually don't." }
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
        text: "Your invoice",
        url: { href: "https://other.example/invoice.pdf.exe", protocol: "https:", hostname: "other.example", pathname: "/invoice.pdf.exe" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: [],
        hasDownloadAttribute: false,
        downloadFilename: null
      },
      {
        text: "Your photos",
        url: { href: "https://other.example/photos.zip.scr", protocol: "https:", hostname: "other.example", pathname: "/photos.zip.scr" },
        destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
        signals: [],
        hasDownloadAttribute: false,
        downloadFilename: null
      },
      {
        text: "Continue",
        url: { href: "javascript:alert(1)", protocol: "javascript:", hostname: "", pathname: "alert(1)" },
        destination: { category: "special-scheme", isHttp: false, sameOrigin: false },
        signals: [{ type: "special-url-scheme", reason: "The link isn't an ordinary web address: it starts with \"javascript:\"." }]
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

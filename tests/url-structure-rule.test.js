// Unit tests for extension/detection/url-structure-rule.js.
//
// Fixtures use the exact shape scanLinks() (extension/scanner/link-scanner.js)
// produces -- { text, url, destination, signals } -- rather than inventing a
// simplified test shape, so these tests exercise the same contract the real
// content script uses.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectSuspiciousUrlStructure } from "../extension/detection/url-structure-rule.js";

function link(overrides) {
  return {
    text: "Example link",
    url: { href: "https://example.com/", protocol: "https:", hostname: "example.com" },
    destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
    signals: [],
    ...overrides
  };
}

test("no signals produces no finding", () => {
  const result = detectSuspiciousUrlStructure(link({ signals: [] }));

  assert.equal(result, null);
});

test("a single weak signal produces a low-severity finding", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      url: { href: "https://192.0.2.10/", protocol: "https:", hostname: "192.0.2.10" },
      signals: [
        {
          type: "ip-address-hostname",
          reason: "The destination uses an IPv4 address as its hostname."
        }
      ]
    })
  );

  assert.equal(result.type, "suspicious-url-structure");
  assert.equal(result.severity, "low");
  assert.equal(result.score, 10);
  assert.deepEqual(result.reasons, [
    "The destination uses an IPv4 address as its hostname."
  ]);
});

test("two combined signals raise severity to medium", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      url: {
        href: "https://192.0.2.10:8443/",
        protocol: "https:",
        hostname: "192.0.2.10"
      },
      signals: [
        {
          type: "ip-address-hostname",
          reason: "The destination uses an IPv4 address as its hostname."
        },
        {
          type: "explicit-port",
          reason: "The destination uses port 8443."
        }
      ]
    })
  );

  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.equal(result.reasons.length, 2);
});

test("a javascript: destination is high severity even alone", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      url: {
        href: "javascript:alert(1)",
        protocol: "javascript:",
        hostname: ""
      },
      signals: [
        {
          type: "special-url-scheme",
          reason: "The destination uses the javascript: scheme."
        }
      ]
    })
  );

  assert.equal(result.severity, "high");
  assert.equal(result.score, 40);
});

test("a non-javascript special scheme (mailto:) alone is only low severity", () => {
  // Lesson 10.4.3 Sec. 19-20: javascript: is treated distinctly because it
  // executes code on navigation; mailto:/tel: are not given the same bump.
  const result = detectSuspiciousUrlStructure(
    link({
      url: { href: "mailto:security@example.com", protocol: "mailto:", hostname: "" },
      signals: [
        {
          type: "special-url-scheme",
          reason: "The destination uses the mailto: scheme."
        }
      ]
    })
  );

  assert.equal(result.severity, "low");
  assert.equal(result.score, 10);
});

test("reasons come directly from each signal's own reason text", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      signals: [
        { type: "long-hostname", reason: "The destination hostname is unusually long." },
        { type: "deep-hostname", reason: "The hostname contains 6 labels." }
      ]
    })
  );

  assert.deepEqual(result.reasons, [
    "The destination hostname is unusually long.",
    "The hostname contains 6 labels."
  ]);
});

test("a missing signals array is treated as no signals, not a crash", () => {
  const result = detectSuspiciousUrlStructure({ text: "No signals field", url: null, destination: null });

  assert.equal(result, null);
});

// Regression: the 2026-09-29 real-Chrome smoke test surfaced a false
// positive on youtube.com, where the only finding came from a link another
// installed extension had injected into the page. See docs/phases.md.
test("a chrome-extension: destination produces no finding", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      text: "Injected by another extension",
      url: {
        href: "chrome-extension://abcdefghijklmnopabcdefghijklmnop/panel.html",
        protocol: "chrome-extension:",
        hostname: "abcdefghijklmnopabcdefghijklmnop"
      },
      destination: { category: "special-scheme", isHttp: false, sameOrigin: false },
      signals: [
        {
          type: "special-scheme",
          reason: "The destination uses the chrome-extension: scheme."
        }
      ]
    })
  );

  assert.equal(result, null);
});

test("a chrome-extension: destination is suppressed even with several signals", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      url: {
        href: "chrome-extension://abcdefghijklmnopabcdefghijklmnop:8080/x",
        protocol: "chrome-extension:",
        hostname: "abcdefghijklmnopabcdefghijklmnop"
      },
      signals: [
        { type: "special-scheme", reason: "The destination uses the chrome-extension: scheme." },
        { type: "explicit-port", reason: "The destination uses port 8080." }
      ]
    })
  );

  assert.equal(result, null);
});

// Guards the boundary: suppression is keyed to chrome-extension: only, not
// to special schemes generally. A javascript: destination still escalates.
test("other special schemes are unaffected by the chrome-extension exclusion", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      url: { href: "javascript:void(0)", protocol: "javascript:", hostname: "" },
      signals: [
        {
          type: "special-scheme",
          reason: "The destination uses the javascript: scheme."
        }
      ]
    })
  );

  assert.equal(result.severity, "high");
  assert.equal(result.score, 40);
});

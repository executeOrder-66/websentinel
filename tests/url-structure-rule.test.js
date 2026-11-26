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

// Lesson 10.5.1 §4: "A rule that fires on one signal alone is usually a rule
// that will fire constantly on ordinary pages." Decided 2026-10-03.
test("a single weak signal produces no finding", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      url: { href: "https://192.0.2.10/", protocol: "https:", hostname: "192.0.2.10" },
      signals: [
        {
          type: "ip-address-hostname",
          reason: "The link goes to a numeric address (192.0.2.10) instead of a named site."
        }
      ]
    })
  );

  assert.equal(result, null);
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
          reason: "The link goes to a numeric address (192.0.2.10) instead of a named site."
        },
        {
          type: "explicit-port",
          reason: "The address names a port (8443), which ordinary site addresses usually don't."
        }
      ]
    })
  );

  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.equal(result.reasons.length, 2);
});

test("a javascript: destination that runs code is high severity even alone", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      url: {
        href: "javascript:alert(1)",
        protocol: "javascript:",
        hostname: "",
        pathname: "alert(1)",
        pathTruncated: false
      },
      signals: [
        {
          type: "special-url-scheme",
          reason: "The link isn't an ordinary web address: it starts with \"javascript:\"."
        }
      ]
    })
  );

  assert.equal(result.severity, "high");
  assert.equal(result.score, 40);
  assert.deepEqual(result.reasons, [
    "The link isn't an ordinary web address: it starts with \"javascript:\".",
    "Clicking it would run code on this page instead of opening a page."
  ]);
});

test("a non-javascript special scheme (mailto:) alone produces no finding", () => {
  // Lesson 10.4.3 §3: javascript: is treated distinctly because it
  // executes code on navigation; mailto:/tel: are not given the same bump.
  const result = detectSuspiciousUrlStructure(
    link({
      url: { href: "mailto:security@example.com", protocol: "mailto:", hostname: "" },
      signals: [
        {
          type: "special-url-scheme",
          reason: "The link isn't an ordinary web address: it starts with \"mailto:\"."
        }
      ]
    })
  );

  assert.equal(result, null);
});

test("reasons come directly from each signal's own reason text", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      signals: [
        { type: "long-hostname", reason: "The destination hostname is unusually long." },
        { type: "deep-hostname", reason: "The site name has 6 dot-separated parts." }
      ]
    })
  );

  assert.deepEqual(result.reasons, [
    "The destination hostname is unusually long.",
    "The site name has 6 dot-separated parts."
  ]);
});

test("a missing signals array is treated as no signals, not a crash", () => {
  const result = detectSuspiciousUrlStructure({ text: "No signals field", url: null, destination: null });

  assert.equal(result, null);
});

// Regression: the 2026-09-29 smoke test (in Brave) surfaced a false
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
          reason: "The link isn't an ordinary web address: it starts with \"chrome-extension:\"."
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
        { type: "special-scheme", reason: "The link isn't an ordinary web address: it starts with \"chrome-extension:\"." },
        { type: "explicit-port", reason: "The address names a port (8080), which ordinary site addresses usually don't." }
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
      url: { href: "javascript:alert(1)", protocol: "javascript:", hostname: "", pathname: "alert(1)" },
      signals: [
        {
          type: "special-scheme",
          reason: "The link isn't an ordinary web address: it starts with \"javascript:\"."
        }
      ]
    })
  );

  assert.equal(result.severity, "high");
  assert.equal(result.score, 40);
});

// javascript: URLs as the scanner stores them: `pathname` is the code, from
// the whole href, capped; `pathTruncated` says whether the cap cut it.
function scriptLink(pathname, extra = {}) {
  return link({
    url: { href: `javascript:${pathname}`, protocol: "javascript:", hostname: "", pathname, pathTruncated: false, ...extra },
    signals: [{ type: "special-url-scheme", reason: "The link isn't an ordinary web address: it starts with \"javascript:\"." }]
  });
}

test("placeholder javascript: links that run nothing produce no finding", () => {
  for (const code of ["void(0)", "void 0", "void(0);", ";", "", " void ( 0 ) ; ", "void%280%29"]) {
    assert.equal(detectSuspiciousUrlStructure(scriptLink(code)), null, `unexpected finding for javascript:${code}`);
  }
});

// The URL parser files "?0:alert(1)" under search even for javascript:, so a
// check on url.pathname alone would see only "void(0)". url-utils.js stores
// the whole code; this is what that protects.
test("code hidden after a placeholder is still code", () => {
  for (const code of ["void(0)?0:alert(1)", "void(0)%3Balert(1)", "void(0);alert(1)", "void(0)#x"]) {
    assert.equal(detectSuspiciousUrlStructure(scriptLink(code)).severity, "high", `missed javascript:${code}`);
  }
});

test("uncertain cases resolve toward code, never toward no finding", () => {
  // Cut at the length cap: "void(0)" padded with spaces could hide code past the cut.
  assert.equal(
    detectSuspiciousUrlStructure(scriptLink(`void(0)${" ".repeat(93)}`, { pathTruncated: true })).severity,
    "high"
  );
  // Percent-encoding that doesn't decode.
  assert.equal(detectSuspiciousUrlStructure(scriptLink("void(0)%E0%A4%A")).severity, "high");
  // No stored code at all.
  assert.equal(detectSuspiciousUrlStructure(scriptLink(undefined)).severity, "high");
});

test("only the agreed placeholder forms count -- void(null) is treated as code", () => {
  assert.equal(detectSuspiciousUrlStructure(scriptLink("void(null)")).severity, "high");
});

// Lesson 10.4.3 §5: "the number of signals fired says nothing reliable about
// risk" -- so three signals are not worse than two.
test("severity doesn't climb with signal count beyond two", () => {
  const result = detectSuspiciousUrlStructure(
    link({
      signals: [
        { type: "ip-address-hostname", reason: "The link goes to a numeric address (192.0.2.10) instead of a named site." },
        { type: "explicit-port", reason: "The address names a port (8080), which ordinary site addresses usually don't." },
        { type: "special-url-scheme", reason: "The link isn't an ordinary web address: it starts with \"http:\"." }
      ]
    })
  );

  assert.equal(result.severity, "medium");
});

// Decision 0031 (F4): a user name, or a name and password, before an
// http(s) link's site is reported on its own, at Medium. The scanner keeps
// only whether there was one (hasUrlCredentials), so no reason can hold it.
function namedLink({ hostname = "other.example", sameOrigin = false, signals = [], protocol = "https:", isHttp = true } = {}) {
  return link({
    url: { href: `${protocol}//${hostname}/`, protocol, hostname, hasUrlCredentials: true },
    destination: { category: sameOrigin ? "same-origin" : "cross-origin", isHttp, sameOrigin },
    signals
  });
}
const NAME_REASON = (host) =>
  `The address has a user name or password before the site's name, ending in "@". The link goes to ${host}, not to whatever comes before the "@".`;

test("a name before an http(s) link's site is reported alone, at medium, with a reason that names only the site", () => {
  const result = detectSuspiciousUrlStructure(namedLink());
  assert.equal(result.type, "suspicious-url-structure");
  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.deepEqual(result.reasons, [NAME_REASON("other.example")]);
});

test("a name before this same site's address is reported too", () => {
  const result = detectSuspiciousUrlStructure(namedLink({ hostname: "site.example", sameOrigin: true }));
  assert.equal(result?.severity, "medium");
  assert.deepEqual(result.reasons, [NAME_REASON("site.example")]);
});

test("a name with another signal gives one finding, the signal's reason first, still medium", () => {
  const port = { type: "explicit-port", reason: "The address names a port (8443), which ordinary site addresses usually don't." };
  const result = detectSuspiciousUrlStructure(namedLink({ signals: [port] }));
  assert.equal(result.severity, "medium");
  assert.deepEqual(result.reasons, [port.reason, NAME_REASON("other.example")]);

  const ip = { type: "ip-address-hostname", reason: "The link goes to a numeric address (192.0.2.10) instead of a named site." };
  assert.equal(detectSuspiciousUrlStructure(namedLink({ hostname: "192.0.2.10", signals: [port, ip] })).severity, "medium");
});

test("without a name, or on an address that isn't http(s), nothing changes", () => {
  assert.equal(detectSuspiciousUrlStructure(link({ url: { href: "https://other.example/", protocol: "https:", hostname: "other.example", hasUrlCredentials: false } })), null);
  assert.equal(detectSuspiciousUrlStructure(link({ url: { href: "https://other.example/", protocol: "https:", hostname: "other.example" } })), null);
  const ftp = namedLink({ protocol: "ftp:", isHttp: false });
  assert.equal(detectSuspiciousUrlStructure(ftp), null);
});

test("the name and password never reach the finding", () => {
  // The scanner drops them before a rule sees the link; a rule handed them
  // anyway doesn't repeat them.
  const leaky = namedLink();
  leaky.url.username = "MARKERNAME";
  leaky.url.password = "MARKERPASS";
  leaky.url.href = "https://MARKERNAME:MARKERPASS@other.example/";
  const text = JSON.stringify(detectSuspiciousUrlStructure(leaky));
  assert.ok(!text.includes("MARKERNAME") && !text.includes("MARKERPASS"), text);
});

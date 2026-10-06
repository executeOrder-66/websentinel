// Unit tests for extension/detection/text-destination-mismatch-rule.js.
//
// Fixtures use the shape scanLinks() produces -- { text, url, destination,
// signals } -- matching the convention in url-structure-rule.test.js.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectTextDestinationMismatch } from "../extension/detection/text-destination-mismatch-rule.js";

function link(text, hostname, overrides = {}) {
  return {
    text,
    url: {
      href: `https://${hostname}/`,
      protocol: "https:",
      hostname
    },
    destination: { category: "cross-origin", isHttp: true, sameOrigin: false },
    signals: [],
    ...overrides
  };
}

test("link text naming a different host produces a medium finding", () => {
  const result = detectTextDestinationMismatch(
    link("paypal.com", "account-verify.example")
  );

  assert.equal(result.type, "text-destination-mismatch");
  assert.equal(result.severity, "medium");
  assert.equal(result.score, 25);
  assert.deepEqual(result.reasons, [
    'The link text reads "paypal.com", but the destination host is "account-verify.example".'
  ]);
});

test("a full URL as link text is compared by its host", () => {
  const result = detectTextDestinationMismatch(
    link("https://paypal.com/login", "account-verify.example")
  );

  assert.equal(result.severity, "medium");
});

test("the classic lookalike suffix construction is still flagged", () => {
  const result = detectTextDestinationMismatch(
    link("paypal.com", "paypal.com.evil.example")
  );

  assert.notEqual(result, null);
  assert.deepEqual(result.reasons, [
    'The link text reads "paypal.com", but the destination host is "paypal.com.evil.example".'
  ]);
});

test("matching text and destination produce no finding", () => {
  assert.equal(detectTextDestinationMismatch(link("example.com", "example.com")), null);
});

test("a leading www. on either side is not a mismatch", () => {
  assert.equal(detectTextDestinationMismatch(link("www.example.com", "example.com")), null);
  assert.equal(detectTextDestinationMismatch(link("example.com", "www.example.com")), null);
});

test("a subdomain of the named host is not a mismatch, in either direction", () => {
  assert.equal(detectTextDestinationMismatch(link("google.com", "mail.google.com")), null);
  assert.equal(detectTextDestinationMismatch(link("mail.google.com", "google.com")), null);
});

test("ordinary link text is not treated as a host claim", () => {
  for (const text of ["Read more", "Click here", "Home", "Sign in", "", "   "]) {
    assert.equal(
      detectTextDestinationMismatch(link(text, "example.com")),
      null,
      `unexpected finding for text ${JSON.stringify(text)}`
    );
  }
});

// The rule is deliberately anchored to the whole text -- see the module
// header for why matching inside prose was rejected.
test("a host named inside a sentence is not flagged", () => {
  assert.equal(
    detectTextDestinationMismatch(link("Go to paypal.com to continue", "evil.example")),
    null
  );
});

test("filenames are not mistaken for hostnames", () => {
  for (const text of ["index.html", "report.pdf", "archive.zip", "styles.css"]) {
    assert.equal(
      detectTextDestinationMismatch(link(text, "example.com")),
      null,
      `unexpected finding for text ${JSON.stringify(text)}`
    );
  }
});

test("comparison is case-insensitive on both sides", () => {
  assert.equal(detectTextDestinationMismatch(link("EXAMPLE.COM", "example.com")), null);
});

test("surrounding whitespace in the link text is ignored", () => {
  const result = detectTextDestinationMismatch(link("\n  paypal.com  \n", "evil.example"));

  assert.equal(result.severity, "medium");
});

test("non-http destinations are left to the URL-structure rule", () => {
  const mailto = link("paypal.com", "", {
    url: { href: "mailto:a@b.example", protocol: "mailto:", hostname: "" }
  });
  const javascriptUrl = link("paypal.com", "", {
    url: { href: "javascript:void(0)", protocol: "javascript:", hostname: "" }
  });

  assert.equal(detectTextDestinationMismatch(mailto), null);
  assert.equal(detectTextDestinationMismatch(javascriptUrl), null);
});

test("a link with no parseable URL is not a crash", () => {
  assert.equal(
    detectTextDestinationMismatch({ text: "paypal.com", url: null, destination: null, signals: [] }),
    null
  );
  assert.equal(detectTextDestinationMismatch(undefined), null);
});

// Regression: the 2026-10-06 real-site scans (docs/phases.md) found yts.gg
// scoring 25/100 from quality tabs reading "720p.BluRay". Text names a host
// only if its final label is a real top-level domain.
test("text whose final label isn't a top-level domain is not a host claim", () => {
  for (const text of ["720p.BluRay", "1080p.BluRay", "Season.HDTV", "Movie.DVD", "Film.WEBRip"]) {
    assert.equal(detectTextDestinationMismatch(link(text, "yts.example")), null, text);
  }
});

test("real top-level domains, old and new, are still recognised", () => {
  for (const [text, claimed] of [
    ["paypal.app", "paypal.app"],
    ["bbc.co.uk", "bbc.co.uk"],
    ["mybank.bank", "mybank.bank"]
  ]) {
    assert.deepEqual(detectTextDestinationMismatch(link(text, "account-verify.example")).reasons, [
      `The link text reads "${claimed}", but the destination host is "account-verify.example".`
    ]);
  }
});

// "web" is a real TLD, so the TLD check alone let "1080p.WEB" through. A
// final label in capitals after lowercase letters isn't how a host is
// written (decided 2026-10-06).
test("a capitalised final label after lowercase text is not a host claim", () => {
  for (const text of ["1080p.WEB", "720p.WEB", "Socket.IO", "Monster.Film"]) {
    assert.equal(detectTextDestinationMismatch(link(text, "yts.example")), null, text);
  }
});

test("hosts written in brand case or all capitals are still host claims", () => {
  for (const text of ["PayPal.com", "PAYPAL.COM", "www.PAYPAL.COM", "https://PayPal.com/Login", "PAYPAL.COM/login"]) {
    assert.equal(detectTextDestinationMismatch(link(text, "account-verify.example"))?.severity, "medium", text);
  }
});

// The costs of the writing-convention check, pinned so changing them is a
// deliberate decision.
test("known costs: a capitalised ending after lowercase text is missed, even when it names a real site", () => {
  assert.equal(detectTextDestinationMismatch(link("paypal.COM", "account-verify.example")), null);
  assert.equal(detectTextDestinationMismatch(link("Amazon.Com", "account-verify.example")), null);
});

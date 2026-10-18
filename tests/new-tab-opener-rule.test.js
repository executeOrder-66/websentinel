// Unit tests for extension/detection/new-tab-opener-rule.js.
//
// The cases follow MDN's documented behaviour (cited in the rule's header):
// target="_blank" implies noopener, rel="opener" reverses that, and
// noreferrer has the same effect as noopener.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectNewTabOpenerAccess } from "../extension/detection/new-tab-opener-rule.js";

function link({ target = null, rel = [], sameOrigin = false, isHttp = true } = {}) {
  return {
    text: "Partner site",
    url: {
      href: "https://partner.example/",
      protocol: "https:",
      hostname: "partner.example",
      port: "",
      pathname: "/",
      hasQuery: false,
      hasHash: false
    },
    destination: {
      category: !isHttp ? "special-scheme" : sameOrigin ? "same-origin" : "cross-origin",
      isHttp,
      sameOrigin
    },
    signals: [],
    hasDownloadAttribute: false,
    downloadFilename: null,
    target,
    rel
  };
}

test("target=_blank with rel=opener to another origin is a low finding", () => {
  const result = detectNewTabOpenerAccess(link({ target: "_blank", rel: ["opener"] }));

  assert.equal(result.type, "new-tab-opener-access");
  assert.equal(result.severity, "low");
  assert.equal(result.score, 10);
  assert.equal(result.reasons.length, 1);
  assert.match(result.reasons[0], /opens partner\.example in a new tab and lets that site change what this tab shows\..*\(rel="opener"\)\.$/);
});

// The whole reason this rule is narrow: a plain new-tab link is protected
// by default and is not reported.
test("target=_blank alone produces no finding", () => {
  assert.equal(detectNewTabOpenerAccess(link({ target: "_blank" })), null);
});

test("explicit noopener or noreferrer produces no finding", () => {
  assert.equal(detectNewTabOpenerAccess(link({ target: "_blank", rel: ["noopener"] })), null);
  assert.equal(detectNewTabOpenerAccess(link({ target: "_blank", rel: ["noreferrer"] })), null);
});

// Precedence between conflicting tokens is not documented by MDN; the rule
// declines to fire rather than report an exposure that may not exist.
test("opener alongside noopener or noreferrer is not reported", () => {
  assert.equal(detectNewTabOpenerAccess(link({ target: "_blank", rel: ["opener", "noopener"] })), null);
  assert.equal(detectNewTabOpenerAccess(link({ target: "_blank", rel: ["noreferrer", "opener"] })), null);
});

test("other rel tokens alongside opener don't suppress it", () => {
  const result = detectNewTabOpenerAccess(link({ target: "_blank", rel: ["nofollow", "opener", "external"] }));

  assert.equal(result.severity, "low");
});

test("rel=opener without a new tab produces no finding", () => {
  assert.equal(detectNewTabOpenerAccess(link({ rel: ["opener"] })), null);
  assert.equal(detectNewTabOpenerAccess(link({ target: "_self", rel: ["opener"] })), null);
});

test("a same-origin destination gains nothing and is not reported", () => {
  assert.equal(detectNewTabOpenerAccess(link({ target: "_blank", rel: ["opener"], sameOrigin: true })), null);
});

test("non-http destinations are not reported", () => {
  assert.equal(detectNewTabOpenerAccess(link({ target: "_blank", rel: ["opener"], isHttp: false })), null);
});

// Documented gap: only the exact keyword MDN documents is matched.
test("named targets and non-lowercase _blank are not matched", () => {
  assert.equal(detectNewTabOpenerAccess(link({ target: "checkout", rel: ["opener"] })), null);
  assert.equal(detectNewTabOpenerAccess(link({ target: "_BLANK", rel: ["opener"] })), null);
});

test("an observation without target/rel fields is not a crash", () => {
  const legacy = link();
  delete legacy.target;
  delete legacy.rel;

  assert.equal(detectNewTabOpenerAccess(legacy), null);
  assert.equal(detectNewTabOpenerAccess({ ...link({ target: "_blank" }), rel: undefined }), null);
  assert.equal(detectNewTabOpenerAccess(undefined), null);
});

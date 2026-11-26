// Unit tests for extension/detection/new-tab-opener-rule.js.
//
// The cases follow MDN's documented behaviour (cited in the rule's header):
// target="_blank" implies noopener, rel="opener" reverses that, and
// noreferrer has the same effect as noopener. Since decision 0028 they
// follow the HTML Standard's "get an element's noopener" too: the _blank
// keyword in any case, the target a <base> element gives, and named
// windows, which keep the opener unless rel has noopener or noreferrer.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectNewTabOpenerAccess, openerAccessKind } from "../extension/detection/new-tab-opener-rule.js";

function link({ target = null, effectiveTarget = target, rel = [], sameOrigin = false, isHttp = true } = {}) {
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
    effectiveTarget,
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

// The HTML Standard's "get an element's noopener" settles it: noopener or
// noreferrer wins over opener (MDN doesn't say).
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

// Decision 0028 (the links fixture's n13): the keyword is matched ASCII
// case-insensitively, as the standard says.
test("_blank in any case, with rel=opener, is reported, and without it isn't", () => {
  for (const target of ["_BLANK", "_Blank"]) {
    const result = detectNewTabOpenerAccess(link({ target, rel: ["opener"] }));
    assert.equal(result?.severity, "low", target);
    assert.match(result.reasons[0], /in a new tab and lets that site change what this tab shows/);
    assert.equal(detectNewTabOpenerAccess(link({ target })), null, target);
  }
});

// Decision 0028 (m3): a link with no target of its own takes the page's
// <base target>, which the scanner records as effectiveTarget.
test("the target a <base> element gives counts", () => {
  const result = detectNewTabOpenerAccess(link({ target: null, effectiveTarget: "_blank", rel: ["opener"] }));
  assert.equal(result?.severity, "low");
  assert.equal(detectNewTabOpenerAccess(link({ target: null, effectiveTarget: "_blank" })), null);
  assert.equal(detectNewTabOpenerAccess(link({ target: "_self", effectiveTarget: "_self", rel: ["opener"] })), null);
});

// Decision 0028 (n14): a named window keeps the opener unless rel has
// noopener or noreferrer; the browsers' default covers only _blank.
test("a named window to another site is reported unless rel has noopener or noreferrer", () => {
  const result = detectNewTabOpenerAccess(link({ target: "other-window" }));
  assert.equal(result.type, "new-tab-opener-access");
  assert.equal(result.severity, "low");
  assert.deepEqual(result.reasons, [
    'The link opens partner.example in a window named "other-window", and that site can change what this tab shows. Browsers block this by default only for target="_blank" links, and this link has no rel="noopener".'
  ]);
  assert.equal(detectNewTabOpenerAccess(link({ target: "checkout", rel: ["opener"] }))?.severity, "low");
  assert.equal(detectNewTabOpenerAccess(link({ target: "other-window", rel: ["noopener"] })), null);
  assert.equal(detectNewTabOpenerAccess(link({ target: "other-window", rel: ["noreferrer"] })), null);
  assert.equal(detectNewTabOpenerAccess(link({ target: "other-window", sameOrigin: true })), null);
  assert.equal(detectNewTabOpenerAccess(link({ target: "other-window", isHttp: false })), null);
});

test("_self, _parent, _top and an empty target keep the link in this tab, in any case", () => {
  for (const target of ["", "_SELF", "_Parent", "_top", "_TOP"]) {
    assert.equal(detectNewTabOpenerAccess(link({ target, rel: ["opener"] })), null, JSON.stringify(target));
  }
});

// Only A to Z are folded: a lookalike letter outside ASCII leaves a name a
// name. U+212A KELVIN SIGN lowercases to "k" in JavaScript's toLowerCase().
test("a name that only looks like _blank is a named window", () => {
  const lookalike = `_blan${String.fromCodePoint(0x212a)}`;
  const result = detectNewTabOpenerAccess(link({ target: lookalike }));
  assert.match(result?.reasons[0] ?? "", /in a window named/);
});

test("an observation from before effectiveTarget uses its raw target", () => {
  const older = link({ target: "_blank", rel: ["opener"] });
  delete older.effectiveTarget;
  assert.equal(detectNewTabOpenerAccess(older)?.severity, "low");
});

test("an observation without target/rel fields is not a crash", () => {
  const legacy = link();
  delete legacy.target;
  delete legacy.effectiveTarget;
  delete legacy.rel;

  assert.equal(detectNewTabOpenerAccess(legacy), null);
  assert.equal(detectNewTabOpenerAccess({ ...link({ target: "_blank" }), rel: undefined }), null);
  assert.equal(detectNewTabOpenerAccess(undefined), null);
});

// Decision 0032 §3b: a link aimed at a frame on this page loads there, with
// no new window and no access back.
test("a link whose target names a frame on this page isn't reported", () => {
  assert.equal(detectNewTabOpenerAccess({ ...link({ target: "pay-frame" }), targetsFrame: true }), null);
  assert.equal(detectNewTabOpenerAccess({ ...link({ target: "pay-frame" }), targetsFrame: false })?.severity, "low");
});

test("openerAccessKind answers as the link rule always has", () => {
  assert.equal(openerAccessKind("_blank", ["opener"]), "blank");
  assert.equal(openerAccessKind("_BLANK", ["opener"]), "blank");
  assert.equal(openerAccessKind("_blank", []), null);
  assert.equal(openerAccessKind("pay-window", []), "named");
  assert.equal(openerAccessKind("pay-window", ["opener", "noopener"]), null);
  assert.equal(openerAccessKind("pay-window", ["noreferrer"]), null);
  for (const target of [null, undefined, "", "_self", "_PARENT", "_top"]) {
    assert.equal(openerAccessKind(target, ["opener"]), null, String(target));
  }
});

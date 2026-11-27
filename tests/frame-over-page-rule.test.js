// Unit tests for extension/detection/frame-over-page-rule.js (decision 0037,
// flag F9's frames). Each negative case changes one thing about a frame that
// is reported, at the edge where it stops being reported. The browser
// versions are tests/fixtures/frames-page.html's o1 to o4.
//
// Run with: node --test "tests/**/*.test.js"

import { test } from "node:test";
import assert from "node:assert/strict";
import { detectOtherSiteFrameOverPage, shareOfWindowCovered } from "../extension/detection/frame-over-page-rule.js";
import { detectClickInterception } from "../extension/detection/click-interception-rule.js";
import { collectFindings, FRAME_RULES } from "../extension/detection/collect-findings.js";
import { calculateRisk } from "../extension/risk/risk-engine.js";

const VIEWPORT = { width: 1280, height: 720 };
const CONTEXT = { page: { host: "news.example", protocol: "https:" }, viewport: VIEWPORT };

function frame(overrides = {}) {
  return {
    src: "https://consent.example/dialog",
    title: "Consent",
    sandbox: [],
    hasSrcdoc: false,
    rect: { left: 0, top: 0, width: 1280, height: 720 },
    opacity: "1",
    visibility: "visible",
    pointerEvents: "auto",
    coveredControls: ["button", "button", "a"],
    ...overrides
  };
}

const detect = (overrides, context = CONTEXT) => detectOtherSiteFrameOverPage(frame(overrides), context);

test("another site's frame over the whole window and this page's controls is a medium finding", () => {
  const result = detect({});

  assert.deepEqual(result, {
    type: "other-site-frame-over-page",
    severity: "medium",
    score: 25,
    count: 1,
    reasons: [
      "A frame from consent.example covers 100% of the window.",
      "Clicking the middle of 1 link and 2 buttons on this page would hit the frame instead."
    ]
  });
});

test("the frame rule is in the page scan's rule lists", () => {
  assert.deepEqual(FRAME_RULES, [detectOtherSiteFrameOverPage]);
  const findings = collectFindings({ ...CONTEXT, iframes: [frame()] });
  assert.deepEqual(findings.map(({ type, severity, count }) => [type, severity, count]), [["other-site-frame-over-page", "medium", 1]]);
  assert.equal(calculateRisk(findings).score, 25);
});

// §3a: more than 70% of the window, the overlay rule's threshold.
test("it covers more than 70% of the window: 70% exactly isn't reported, a little more is", () => {
  // 1280 by 504 is 70% of 1280 by 720 exactly.
  assert.equal(detect({ rect: { left: 0, top: 0, width: 1280, height: 504 } }), null);
  const over = detect({ rect: { left: 0, top: 0, width: 1280, height: 505 } });
  assert.equal(over.reasons[0], "A frame from consent.example covers 70% of the window.");
  assert.equal(detect({ rect: { left: 0, top: 0, width: 1280, height: 432 } }), null, "60%");
});

// §3a: counted inside the window, unlike the overlay rule's whole box.
test("only the part of the box inside the window counts", () => {
  // f5's frame: 1200 by 900, wholly left of the window.
  assert.equal(detect({ rect: { left: -3000, top: 0, width: 1200, height: 900 } }), null);
  // Half of a box twice the window's size lies inside it, filling it.
  const larger = detect({ rect: { left: -1280, top: -720, width: 2560, height: 1440 } });
  assert.equal(larger.reasons[0], "A frame from consent.example covers 100% of the window.");
  // A box the window's size, moved down by a third: two thirds inside.
  assert.equal(detect({ rect: { left: 0, top: 240, width: 1280, height: 720 } }), null);
  // Moved down by a quarter: 75% inside.
  assert.equal(detect({ rect: { left: 0, top: 180, width: 1280, height: 720 } }).reasons[0], "A frame from consent.example covers 75% of the window.");

  assert.equal(shareOfWindowCovered({ left: 1280, top: 0, width: 100, height: 100 }, VIEWPORT), 0, "just right of the window");
  assert.equal(shareOfWindowCovered({ left: 0, top: 0, width: 0, height: 0 }, VIEWPORT), 0, "a hidden frame's box");
  assert.equal(shareOfWindowCovered({ left: 0, top: 0, width: 640, height: 720 }, VIEWPORT), 0.5);
  assert.equal(shareOfWindowCovered(undefined, VIEWPORT), null);
  assert.equal(shareOfWindowCovered({ left: 0, top: 0, width: NaN, height: 1 }, VIEWPORT), null);
  assert.equal(shareOfWindowCovered({ left: 0, top: 0, width: 1, height: 1 }, { width: 0, height: 720 }), null);
});

test("the percentage is rounded down, never up", () => {
  // 1279 by 720 is 99.92% of the window.
  assert.equal(detect({ rect: { left: 0, top: 0, width: 1279, height: 720 } }).reasons[0], "A frame from consent.example covers 99% of the window.");
  // 1280 by 715.5 is 99.375%.
  assert.equal(detect({ rect: { left: 0, top: 4.5, width: 1280, height: 720 } }).reasons[0], "A frame from consent.example covers 99% of the window.");
});

// Below 0.1 it's the overlay rule's: no frame gets both.
test("opacity 0.1 is reported, just under it isn't, and the overlay rule takes that one", () => {
  assert.ok(detect({ opacity: "0.1" }));
  assert.equal(detect({ opacity: "0.09" }), null);
  assert.ok(detect({ opacity: "0.5" }), "half see-through is still seen");

  const overlay = { tagName: "iframe", opacity: "0.09", pointerEvents: "auto", visibility: "visible", rect: { left: 0, top: 0, width: 1280, height: 720 } };
  assert.equal(detectClickInterception(overlay, { viewport: VIEWPORT, hitTests: [{ tagName: "button", coveredBy: [0] }] }, 0).severity, "high");
  assert.equal(detectClickInterception({ ...overlay, opacity: "0.1" }, { viewport: VIEWPORT, hitTests: [{ tagName: "button", coveredBy: [0] }] }, 0), null);
});

test("an unreadable opacity counts for nothing", () => {
  for (const opacity of ["", " ", "abc", undefined, null, 1]) {
    assert.equal(detect({ opacity }), null, String(opacity));
  }
});

test("a frame hidden by visibility, or with pointer-events none, isn't reported", () => {
  assert.equal(detect({ visibility: "hidden" }), null);
  assert.equal(detect({ pointerEvents: "none" }), null);
  assert.ok(detect({ pointerEvents: "all" }));
});

// §3c: the browser's hit test has to send a control's click to the frame.
test("no control under the frame, by the hit test, means no finding", () => {
  assert.equal(detect({ coveredControls: [] }), null);
  assert.equal(detect({ coveredControls: undefined }), null);
  assert.equal(detect({ coveredControls: "button" }), null);
  assert.equal(detect({ coveredControls: ["div", "img"] }), null, "only links, buttons and fields count");
  assert.deepEqual(detect({ coveredControls: ["input", "select", "textarea", "a"] }).reasons[1], "Clicking the middle of 1 link and 3 form fields on this page would hit the frame instead.");
});

test("a frame on this site, a subdomain of it or its parent isn't another site", () => {
  for (const src of ["https://news.example/embed", "https://www.news.example/embed", "https://consent.news.example/dialog", "https://news.example:8443/x"]) {
    assert.equal(detect({ src }), null, src);
  }
  const fromSubdomain = { ...CONTEXT, page: { host: "live.news.example", protocol: "https:" } };
  assert.equal(detect({ src: "https://news.example/embed" }, fromSubdomain), null, "the page's parent");
  // A sibling subdomain isn't related without the public suffix list, as for forms.
  assert.ok(detect({ src: "https://shop.news.example/x" }, fromSubdomain));
  // A look-alike that ends with the page's name, but not at a dot.
  assert.equal(detect({ src: "https://fakenews.example/x" }).reasons[0], "A frame from fakenews.example covers 100% of the window.");
});

// Decision 0037 §5: the frames fixture's f6 and f9 use elsewhere.localhost,
// which this comparison counts as a subdomain of localhost.
test("elsewhere.localhost is related to localhost, and 127.0.0.1 isn't", () => {
  const lab = { ...CONTEXT, page: { host: "localhost:8000", protocol: "http:" } };
  assert.equal(detect({ src: "http://elsewhere.localhost:8001/frames-note.html" }, lab), null);
  assert.equal(detect({ src: "http://127.0.0.1:8001/frames-note.html" }, lab).reasons[0], "A frame from 127.0.0.1 covers 100% of the window.");
});

test("a frame the page writes itself isn't another site", () => {
  assert.equal(detect({ hasSrcdoc: true }), null, "srcdoc wins over src");
  assert.equal(detect({ hasSrcdoc: undefined }), null, "without knowing, no finding");
  for (const src of [null, "", "about:blank", "about:srcdoc", "data:text/html", "javascript:void(0)", "blob:https://consent.example/1", "not a url"]) {
    assert.equal(detect({ src }), null, String(src));
  }
});

test("without the page, or on a page with no host, there's nothing to compare", () => {
  assert.equal(detect({}, { viewport: VIEWPORT }), null);
  assert.equal(detect({}, { page: { host: "", protocol: "file:" }, viewport: VIEWPORT }), null);
  assert.equal(detect({}, { page: CONTEXT.page }), null, "no viewport");
  assert.equal(detectOtherSiteFrameOverPage(null, CONTEXT), null);
  assert.equal(detectOtherSiteFrameOverPage("frame", CONTEXT), null);
});

test("two such frames are one finding for two parts of the page", () => {
  const findings = collectFindings({
    ...CONTEXT,
    iframes: [frame(), frame({ src: "https://signin.example/", coveredControls: ["input"] }), frame({ visibility: "hidden" })]
  });
  assert.deepEqual(findings, [
    {
      type: "other-site-frame-over-page",
      severity: "medium",
      score: 25,
      count: 2,
      reasons: [
        "A frame from consent.example covers 100% of the window.",
        "Clicking the middle of 1 link and 2 buttons on this page would hit the frame instead.",
        "A frame from signin.example covers 100% of the window.",
        "Clicking the middle of 1 form field on this page would hit the frame instead."
      ]
    }
  ]);
});

// Hard boundary #4: the reasons name the address the frame was given, the
// share of the window and the hit test, nothing about what the frame shows.
test("the reasons don't say what the frame shows, and don't repeat its title", () => {
  const text = detect({ title: "SECRET title" }).reasons.join(" ");
  assert.doesNotMatch(text, /\b(safe|malicious|phishing|fake|dialog|ad|advert)/i);
  assert.equal(text.includes("SECRET"), false);
});

// Opacity isn't inherited: a frame inside a nearly transparent wrapper reads
// opacity 1 itself. The overlay rule reports the wrapper, which the hit test
// names too, and the frame rule the frame: two findings, each true of its
// own element (decision 0037's build notes).
test("a frame inside a nearly transparent wrapper: the overlay rule reports the wrapper, the frame rule the frame", () => {
  const whole = { left: 0, top: 0, width: 1280, height: 720 };
  const findings = collectFindings({
    ...CONTEXT,
    overlays: [
      { tagName: "div", opacity: "0.02", pointerEvents: "auto", visibility: "visible", rect: whole },
      { tagName: "iframe", opacity: "1", pointerEvents: "auto", visibility: "visible", rect: whole }
    ],
    hitTests: [{ tagName: "button", coveredBy: [1, 0] }],
    iframes: [frame({ coveredControls: ["button"] })]
  });
  assert.deepEqual(findings.map(({ type, severity }) => [type, severity]), [
    ["possible-click-interception", "high"],
    ["other-site-frame-over-page", "medium"]
  ]);
});
